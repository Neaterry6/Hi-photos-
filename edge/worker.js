/**
 * Hi Photos API + app server.
 *
 * One Cloudflare Worker serves the static app and the JSON API:
 *
 *   /api/auth/*    signup, login, logout
 *   /api/me        profile and settings
 *   /api/pins      feed, search, create, like, save
 *   /api/boards    boards and their pins
 *   /api/chat      conversations between users
 *   /api/admin     owner dashboard: users, stats, moderation
 *   /api/discover  Pinterest search proxy (best effort)
 *   /media/:id     user uploads, served back with their real type
 *
 * State lives in KV (HI_KV): one JSON value per record, with index keys for the
 * lists, because KV cannot query. Passwords are PBKDF2 hashes and sessions are
 * random ids stored server-side, so a stolen cookie is the only thing that acts
 * as a user.
 */

import { searchPins as pinterestApiSearch, pin as pinterestApiPin, userBoards as pinterestUserBoards, boardPins as pinterestBoardPins } from './pinterestApi.mjs';

const SESSION_TTL = 60 * 60 * 24 * 30; // 30 days
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_VIDEO_BYTES = 12 * 1024 * 1024;
const PAGE_SIZE = 24;
const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

/* ---------------------------------------------------------------- helpers */

/*
 * Per-IP rate limiting and login lockout.
 *
 * A fixed window counter in KV: cheap, and good enough to stop someone looping
 * an endpoint. KV is eventually consistent, so a determined attacker on many
 * colos can overshoot slightly, but a naive loop is cut off immediately.
 */
const RATE_LIMITS = [
  // [path prefix, requests per window, window seconds]
  ['/api/main/auth/login', 12, 60],
  ['/api/auth/login', 12, 60],
  ['/api/auth/signup', 8, 60],
  ['/api/import/', 10, 60],
  ['/api/visual-search', 20, 60],
  ['/api/discover', 40, 60],
  ['/api/pins', 120, 60],
];

function clientIp(request) {
  // Cloudflare always sets this; the header is the fallback for local runs.
  return request.headers.get('cf-connecting-ip') || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
}

async function rateLimited(request, env, path) {
  const rule = RATE_LIMITS.find(([prefix]) => path.startsWith(prefix));
  if (!rule) return null;
  const [, perWindow, windowSeconds] = rule;

  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = `rl:${rule[0]}:${clientIp(request)}:${bucket}`;
  const used = Number(await env.HI_KV.get(key)) || 0;
  if (used >= perWindow) {
    const retryAfter = windowSeconds - Math.floor((Date.now() / 1000) % windowSeconds);
    return { retryAfter };
  }
  // TTL a little past the window so the counter outlives its bucket.
  await env.HI_KV.put(key, String(used + 1), { expirationTtl: windowSeconds + 10 });
  return null;
}

/*
 * A lock after repeated wrong passwords, per username.
 *
 * This matters more than the IP limit, since a password guesser can rotate
 * addresses but still has to hit the same account.
 */
const LOGIN_MAX_FAILS = 5;
const LOGIN_LOCK_SECONDS = 15 * 60;

async function loginLocked(env, username) {
  const rec = await kvGet(env, 'loginfail:' + username);
  if (!rec) return null;
  if (rec.lockedUntil && rec.lockedUntil > Date.now()) {
    return Math.ceil((rec.lockedUntil - Date.now()) / 1000);
  }
  return null;
}

async function recordLoginFail(env, username) {
  const rec = (await kvGet(env, 'loginfail:' + username)) || { fails: 0 };
  rec.fails += 1;
  rec.lastAt = Date.now();
  if (rec.fails >= LOGIN_MAX_FAILS) {
    rec.lockedUntil = Date.now() + LOGIN_LOCK_SECONDS * 1000;
    rec.fails = 0;
  }
  await kvPut(env, 'loginfail:' + username, rec, LOGIN_LOCK_SECONDS + 60);
  return rec;
}

async function clearLoginFail(env, username) {
  await kvDel(env, 'loginfail:' + username);
}


const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });

const fail = (message, status = 400) => json({ ok: false, error: message }, status);

const now = () => Date.now();

function randomId(bytes = 12) {
  const buf = crypto.getRandomValues(new Uint8Array(bytes));
  return [...buf].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const enc = new TextEncoder();

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Hash a password with PBKDF2-SHA256.
 *
 * Iterations are deliberately high enough to make offline guessing expensive
 * but low enough that a login stays fast on the Workers CPU budget.
 */
async function hashPassword(password, salt = randomId(16)) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' },
    key,
    256,
  );
  return { salt, hash: [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('') };
}

async function verifyPassword(password, salt, expected) {
  const { hash } = await hashPassword(password, salt);
  return hash === expected;
}

/*
 * Verify a Firebase ID token.
 *
 * These are Google-signed JWTs, and the generic tokeninfo endpoint refuses
 * them, which is why sign-in said "token not verified". The proper check is
 * the signature against Google's published keys for the project, plus the
 * claims that bind the token to THIS project and a live time window.
 */
const FIREBASE_KEYS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let firebaseKeys = { fetchedAt: 0, keys: [] };

async function readFirebaseKeys() {
  if (firebaseKeys.keys.length && Date.now() - firebaseKeys.fetchedAt < 60 * 60 * 1000) return firebaseKeys.keys;
  const res = await fetch(FIREBASE_KEYS_URL, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error('Could not fetch Google signing keys.');
  const data = await res.json();
  firebaseKeys = { fetchedAt: Date.now(), keys: data.keys || [] };
  return firebaseKeys.keys;
}

const b64urlToBytes = (part) => {
  const padded = part.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (part.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
};

async function verifyFirebaseToken(idToken, projectId) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw new Error('That token is malformed.');
  const [rawHeader, rawPayload, rawSig] = parts;

  const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(rawHeader)));
  const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(rawPayload)));

  // Claims first: cheap, and they catch a token from another project or an old one.
  if (payload.aud !== projectId) throw new Error('That token belongs to another project.');
  if (payload.iss !== 'https://securetoken.google.com/' + projectId) throw new Error('That token has the wrong issuer.');
  const nowSec = Math.floor(Date.now() / 1000);
  if (!(Number(payload.exp) > nowSec)) throw new Error('That sign-in has expired, try again.');
  if (Number(payload.iat) > nowSec + 60) throw new Error('That token is from the future.');
  if (!payload.sub) throw new Error('That token has no user.');

  const keys = await readFirebaseKeys();
  const jwk = keys.find((k) => k.kid === header.kid) || keys[0];
  if (!jwk) throw new Error('No Google signing key available.');

  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    b64urlToBytes(rawSig),
    enc.encode(rawHeader + '.' + rawPayload),
  );
  if (!valid) throw new Error('That token signature is not valid.');

  return payload;
}

function parseCookies(request) {
  const raw = request.headers.get('Cookie') || '';
  const out = {};
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

function sessionCookie(sid, maxAge = SESSION_TTL) {
  return `hi_sid=${sid}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

const kvGet = async (env, key, fallback = null) => {
  try {
    const raw = await env.HI_KV.get(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const kvPut = (env, key, value, ttl) =>
  env.HI_KV.put(key, JSON.stringify(value), ttl ? { expirationTtl: ttl } : undefined);

const kvDel = (env, key) => env.HI_KV.delete(key);

/** Read-modify-write an index list (newest first). */
async function indexAdd(env, key, id, cap = 500) {
  const list = await kvGet(env, key, []);
  const next = [id, ...list.filter((x) => x !== id)].slice(0, cap);
  await kvPut(env, key, next);
  return next;
}

async function indexRemove(env, key, id) {
  const list = await kvGet(env, key, []);
  await kvPut(env, key, list.filter((x) => x !== id));
}

async function currentUser(request, env) {
  const sid = parseCookies(request).hi_sid;
  if (!sid) return null;
  const username = await kvGet(env, 'session:' + sid);
  if (!username) return null;
  const user = await kvGet(env, 'user:' + username);
  if (!user || user.banned) return null;
  return user;
}

const publicUser = (u) => ({
  username: u.username,
  displayName: u.displayName || u.username,
  bio: u.bio || '',
  avatarColor: u.avatarColor || '#d32f27',
  avatar: u.avatar || null,
  isAdmin: !!u.isAdmin,
  createdAt: u.createdAt,
  settings: u.settings || {},
  counts: u.counts || { pins: 0, boards: 0, followers: 0, following: 0 },
});

const publicPin = (p) => ({
  id: p.id,
  title: p.title,
  description: p.description || '',
  image: p.image,
  video: p.video || null,
  link: p.link || '',
  source: p.source || '',
  author: p.author || '',
  createdBy: p.createdBy || '',
  createdByName: p.createdByName || '',
  createdAt: p.createdAt,
  likes: p.likes || 0,
  saves: p.saves || 0,
  height: p.height || 0,
  width: p.width || 0,
  color: p.color || '',
  phash: p.phash || '',
});

/* ------------------------------------------------------- Pinterest source */

const PIN_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

/**
 * Boards the feed draws from.
 *
 * Pinterest's widget endpoint still serves public board pins as JSON, which is
 * the only Pinterest surface that answers without a login or a csrf token.
 * Search pages render client-side, so a query filters this pool by its titles
 * and descriptions instead of pretending to be a live search.
 */
// Only boards that actually answer. Checked directly: home-decor, fashion and
// beauty return pins; nature, cars, anime and food return 404 from the widget.
// Fashion and people first: this is a picture app, and the widget only serves
// these boards, so the order here is the order of the feed.
const SEED_BOARDS = [
  'pinterest/fashion',
  'pinterest/beauty',
  'pinterest/street-style',
  'pinterest/art',
  'pinterest/home-decor',
  'pinterest/animals',
  'pinterest/food',
  'pinterest/travel',
];

// Boards tried by name for a query before the default pool, so "humans" or
// "fashion" asks Pinterest for that board instead of filtering decor pins.
const QUERY_BOARDS = ['fashion', 'beauty', 'street-style', 'art', 'animals', 'food', 'travel', 'interior-design'];

/** Decode the entities Pinterest puts in titles (&amp;, &#39;, ...). */
function decodeEntities(text) {
  return String(text || '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim();
}

/** Normalise one widget pin into the shape the app uses. */
function fromWidgetPin(p) {
  // The widget is not consistent: images is usually an object of {url,width,
  // height}, but for some pins it is a plain url string, so accept both.
  const raw = p.images;
  const pick = (v) => (typeof v === 'string' ? v : (v && v.url) || '');
  const images = typeof raw === 'object' && raw ? raw : {};
  const image =
    pick(images.orig) ||
    pick(images['564x']) ||
    pick(images['237x']) ||
    pick(images['236x']) ||
    pick(raw) ||
    '';
  if (!image) return null;
  const creator = p.native_creator || {};
  return {
    sourceId: String(p.id || image.split('/').pop().split('.')[0]),
    image,
    video: p.is_video && p.embed ? null : null,
    color: String(p.dominant_color || '').slice(0, 9),
    title: decodeEntities(p.description || creator.title || p.domain || '').slice(0, 120),
    description: decodeEntities(p.description || '').slice(0, 300),
    link: p.link || (p.embed && p.embed.src) || '',
    author: (p.pinner && p.pinner.username) || creator.creator && creator.creator.username || '',
    width: (images['564x'] && images['564x'].width) || 0,
    height: (images['564x'] && images['564x'].height) || 0,
  };
}

/** Fetch one public Pinterest board's pins (cached in KV by the caller). */
async function pinterestBoard(board, limit = 50) {
  const clean = String(board || '').trim().replace(/^\/+/, '').replace(/\/+$/, '');
  if (!/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(clean)) return [];
  const res = await fetch(`https://widgets.pinterest.com/v3/pidgets/boards/${clean}/pins/`, {
    headers: { 'User-Agent': PIN_UA, Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) return [];
  const data = await res.json().catch(() => null);
  const pins = (data && data.data && data.data.pins) || [];
  return pins.map(fromWidgetPin).filter(Boolean).slice(0, limit);
}

/**
 * Turn a Pinterest API pin into the app's pin shape.
 *
 * The API is the site's own, so its objects are rich but inconsistent: an image
 * can be a nested object or a bare url, and a pin can be a video, an idea, or a
 * product with no images at all. Anything without a usable picture is dropped.
 */
function fromApiPin(p) {
  if (!p || typeof p !== 'object') return null;
  const images = p.images || {};
  const pick = (v) => (typeof v === 'string' ? v : (v && v.url) || '');
  const image =
    pick(images.orig) || pick(images['736x']) || pick(images['564x']) || pick(images['474x']) || pick(images['236x']);
  if (!image) return null;

  const videoList = (p.videos && p.videos.video_list) || {};
  const best = ['V_720P', 'V_480P', 'V_360P', 'V_HLSV4', 'V_HLSV3_WEB']
    .map((k) => videoList[k] && videoList[k].url)
    .find(Boolean);

  const title = decodeEntities(
    p.title || p.grid_title || p.closeup_unified_title || p.auto_alt_text ||
    (p.closeup_attribution && p.closeup_attribution.name) || p.description || '',
  );
  return {
    sourceId: String(p.id || ''),
    image,
    video: best || null,
    title: title.slice(0, 120),
    description: decodeEntities(p.description || '').slice(0, 300),
    link: p.link || (p.domain ? 'https://' + p.domain : ''),
    author: (p.pinner && p.pinner.username) || '',
    board: (p.board && p.board.name) || '',
    width: (images.orig && images.orig.width) || 0,
    height: (images.orig && images.orig.height) || 0,
  };
}

/** Live Pinterest search through its own API, with the session cached in KV. */
async function pinterestApiPins(query, limit = 30) {
  const savedCookie = (await kvGet(envRef, 'pin:cookie')) || '';
  try {
    const out = await pinterestApiSearch(query, { pageSize: limit, savedCookie });
    if (out.cookie && out.cookie !== savedCookie) await kvPut(envRef, 'pin:cookie', out.cookie, 60 * 60 * 24 * 7);
    return out.results.map(fromApiPin).filter(Boolean);
  } catch {
    // Any refusal here just means we use the board pool below.
    return [];
  }
}

/** The whole pool, then filtered by the query words when there is one. */
async function pinterestSearch(query, limit = 50) {
  const pool = [];
  const seen = new Set();

  // The query itself as a board, e.g. "dark anime" -> pinterest/dark-anime,
  // then the first word alone, which is the common case ("nature photos").
  const queryWords = String(query || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim();
  const wanted = [];
  if (queryWords) {
    wanted.push(queryWords.replace(/\s+/g, '-'));
    const first = queryWords.split(' ')[0];
    if (first.length > 2 && first !== queryWords) wanted.push(first);
    // Then any known board that mentions the query, since the exact slug
    // usually does not exist ("humans" is not a board, "street-style" is).
    for (const board of QUERY_BOARDS) {
      if (queryWords.split(' ').some((word) => board.includes(word) || word.includes(board.split('-')[0]))) {
        wanted.push(board);
      }
    }
  }
  for (const slug of wanted.slice(0, 2)) {
    const board = 'pinterest/' + slug;
    if (SEED_BOARDS.includes(board)) continue;
    const cached = await kvGet(envRef, 'pboard2:' + board);
    const pins = cached || (await pinterestBoard(board).catch(() => []));
    if (!pins.length) continue;
    if (!cached) await kvPut(envRef, 'pboard2:' + board, pins.map((pin) => ({
      ...pin,
      board: slug.replace(/-/g, ' '),
    })), 60 * 60 * 6);
    for (const pin of pins) {
      if (seen.has(pin.image)) continue;
      seen.add(pin.image);
      pool.push({ ...pin, board: slug.replace(/-/g, ' ') });
    }
  }

  for (const board of SEED_BOARDS) {
    const cached = await kvGet(envRef, 'pboard2:' + board);
    const pins = (cached || (await pinterestBoard(board))).map((pin) => ({
      ...pin,
      // The board name is the only topic label Pinterest gives us, and it is
      // what makes a query like "interior" match a pin whose title is empty.
      board: board.split('/')[1].replace(/-/g, ' '),
    }));
    if (!cached && pins.length >= 5) await kvPut(envRef, 'pboard2:' + board, pins, 60 * 60 * 6);
    for (const pin of pins) {
      if (seen.has(pin.image)) continue;
      seen.add(pin.image);
      pool.push(pin);
    }
  }

  const words = String(query || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  if (!words.length) return pool.slice(0, limit);

  // Real search first: the pool is only a few boards and cannot answer a query.
  const live = await pinterestApiPins(query, Math.min(limit, 50));
  if (live.length) return live;

  const scored = pool
    .map((pin) => {
      const hay = (pin.title + ' ' + pin.description + ' ' + pin.author + ' ' + (pin.board || '')).toLowerCase();
      return { pin, score: words.filter((w) => hay.includes(w)).length };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.pin);

  if (scored.length) return scored;

  // The pool is only a few boards, so a miss usually means "not in the pool",
  // not "no such thing". Ask a real image index instead of showing the pool.
  return openverseSearch(query, limit);
}

/**
 * Search real pictures for a query through Openverse.
 *
 * Pinterest's search endpoint refuses us (403), so the Pinterest pool is only
 * a handful of boards and most queries match nothing in it. Returning that
 * pool anyway is what made a "Cars" search show kitchen shelves. Openverse is
 * a keyless index of openly licensed images, so it answers the actual query.
 */
/**
 * More pictures for a query, from Wikimedia Commons.
 *
 * A backup for when Openverse answers with nothing (its rate limit is shared
 * and it does sometimes return an empty page). Commons is keyless, has a proper
 * search API, and returns image files with real thumbnails.
 */
async function commonsSearch(query, limit = 30) {
  const q = String(query || '').trim();
  if (!q) return [];
  const api = 'https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*'
    + '&generator=search&gsrnamespace=6&gsrlimit=' + Math.min(50, limit)
    + '&gsrsearch=' + encodeURIComponent(q.toLowerCase())
    + '&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=600';

  try {
    const res = await fetch(api, { headers: { 'User-Agent': 'hi-photos/1.0' }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values((data.query && data.query.pages) || {});
    return pages
      .map((page) => {
        const info = (page.imageinfo || [])[0];
        if (!info) return null;
        const meta = info.extmetadata || {};
        const strip = (v) => String((v && v.value) || '').replace(/<[^>]+>/g, '').trim();
        return {
          sourceId: String(page.pageid || ''),
          image: info.thumburl || info.url,
          full: info.url,
          video: null,
          title: strip(meta.ObjectName) || String(page.title || '').replace(/^File:/, ''),
          description: strip(meta.ImageDescription).slice(0, 300),
          link: info.descriptionurl || '',
          author: strip(meta.Artist).slice(0, 60),
          board: '',
          width: Number(info.width) || 0,
          height: Number(info.height) || 0,
          license: strip(meta.LicenseShortName),
          source: 'wikimedia',
        };
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Art and photography from the Art Institute of Chicago.
 *
 * IIIF serves every image at whatever size is asked for, so the grid can use a
 * small crop while the pin page shows the full picture. Keyless, and its
 * collection is broad (fashion plates, portraits, posters, photographs).
 */
async function articSearch(query, limit = 30) {
  const q = String(query || '').trim();
  if (!q) return [];
  const search = 'https://api.artic.edu/api/v1/artworks/search?q=' + encodeURIComponent(q.toLowerCase())
    + '&limit=' + Math.min(50, limit)
    + '&fields=id,title,image_id,artist_display,date_display,department_title,thumbnail';

  try {
    const res = await fetch(search, { headers: { 'User-Agent': 'hi-photos/1.0' }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return [];
    const data = await res.json();
    const iiif = (data.config && data.config.iiif_url) || 'https://www.artic.edu/iiif/2';
    return (data.data || [])
      .filter((row) => row.image_id)
      .map((row) => ({
        sourceId: String(row.id),
        image: iiif + '/' + row.image_id + '/full/600,/0/default.jpg',
        full: iiif + '/' + row.image_id + '/full/1686,/0/default.jpg',
        video: null,
        title: String(row.title || ''),
        description: String(row.artist_display || row.department_title || '').slice(0, 300),
        link: 'https://www.artic.edu/artworks/' + row.id,
        author: String(row.artist_display || '').split('\n')[0].slice(0, 60),
        board: '',
        width: Number(row.thumbnail && row.thumbnail.width) || 0,
        height: Number(row.thumbnail && row.thumbnail.height) || 0,
        license: 'Public domain (Art Institute of Chicago)',
        source: 'artic',
      }));
  } catch {
    return [];
  }
}

/** Pictures from NASA's image library, which is keyless and huge. */
/**
 * Unsplash, through its official API.
 *
 * api.unsplash.com needs an access key, which is supplied as the worker secret
 * UNSPLASH_ACCESS_KEY (never committed). Without it this returns [] and the
 * chain moves on, so the app works the same either way.
 */
async function unsplashSearch(query, limit = 30) {
  const key = (envRef && envRef.UNSPLASH_ACCESS_KEY) || '';
  const q = String(query || '').trim();
  if (!key || !q) return [];

  const url = 'https://api.unsplash.com/search/photos?per_page=' + Math.min(30, limit)
    + '&orientation=portrait&content_filter=high&query=' + encodeURIComponent(q);

  try {
    const res = await fetch(url, {
      headers: { Authorization: 'Client-ID ' + key, 'Accept-Version': 'v1' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data.results || []).map((r) => ({
      sourceId: String(r.id || ''),
      // The grid wants a small file and the pin page a big one, so both are kept.
      image: (r.urls && (r.urls.small || r.urls.regular)) || '',
      full: (r.urls && r.urls.full) || (r.urls && r.urls.regular) || '',
      video: null,
      title: String(r.alt_description || r.description || '').slice(0, 120),
      description: String(r.description || '').slice(0, 300),
      link: (r.links && r.links.html) || '',
      author: String((r.user && r.user.username) || '').slice(0, 60),
      board: '',
      width: Number(r.width) || 0,
      height: Number(r.height) || 0,
      license: 'Unsplash License',
      source: 'unsplash',
    })).filter((r) => r.image);
  } catch {
    return [];
  }
}

async function nasaSearch(query, limit = 30) {
  const q = String(query || '').trim();
  if (!q) return [];
  const url = 'https://images-api.nasa.gov/search?media_type=image&q=' + encodeURIComponent(q);

  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'hi-photos/1.0' }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return [];
    const data = await res.json();
    const items = (data.collection && data.collection.items) || [];
    return items
      .slice(0, Math.min(50, limit))
      .map((item) => {
        const d = (item.data || [])[0] || {};
        const thumb = (item.links || [])[0] && item.links[0].href;
        if (!thumb) return null;
        return {
          sourceId: String(d.nasa_id || ''),
          image: thumb,
          full: thumb,
          video: null,
          title: String(d.title || '').slice(0, 120),
          description: String(d.description || '').slice(0, 300),
          link: d.nasa_id ? 'https://images.nasa.gov/details/' + encodeURIComponent(d.nasa_id) : '',
          author: String(d.photographer || d.center || 'NASA').slice(0, 60),
          board: '',
          width: 0,
          height: 0,
          license: 'Public domain (NASA)',
          source: 'nasa',
        };
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function openverseSearch(query, limit = 30) {
  const q = String(query || '').trim();
  if (!q) return [];
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q.toLowerCase())}&page_size=${Math.min(50, limit)}`;

  const cached = await kvGet(envRef, 'overse:' + q.toLowerCase().slice(0, 80));
  if (cached) return cached;

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'hi-photos/1.0 (https://hiphotos.brokenvzn.de5.net)', Accept: 'application/json' },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const rows = (data.results || [])
      .filter((r) => r && (r.thumbnail || r.url) && !r.mature)
      .map((r) => ({
        sourceId: String(r.id || ''),
        image: r.thumbnail || r.url,
        full: r.url || '',
        video: null,
        title: decodeEntities(r.title || ''),
        description: '',
        link: r.foreign_landing_url || '',
        author: r.creator || '',
        board: '',
        width: Number(r.width) || 0,
        height: Number(r.height) || 0,
        license: r.license || '',
        source: 'openverse',
      }));
    if (rows.length) await kvPut(envRef, 'overse:' + q.toLowerCase().slice(0, 80), rows, 60 * 60 * 6);
    return rows;
  } catch {
    return [];
  }
}

/**
 * Where else this picture appears on the web.
 *
 * Yandex's image search answers a plain GET with a public image URL and embeds
 * its match list as JSON in the page, which is the only reverse search that
 * works without an API key or an upload. Google Lens accepts the URL too, but
 * renders its results client-side, so there is nothing to parse there.
 */
async function reverseImageLookup(imageUrl, limit = 16) {
  const text = await fetchReversePage(imageUrl);
  if (!text) return { sites: [], images: [] };
  return { sites: parseSites(text, limit), images: parseSimilarImages(text, 24) };
}

/** The Yandex page for an image URL, already unescaped, or '' on failure. */
async function fetchReversePage(imageUrl) {
  if (!/^https?:\/\//i.test(String(imageUrl || ''))) return '';
  const target = 'https://yandex.com/images/search?rpt=imageview&url=' + encodeURIComponent(imageUrl);
  try {
    const res = await fetch(target, {
      headers: {
        'User-Agent': PIN_UA,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return '';
    const page = await res.text();
    return page
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  } catch {
    return '';
  }
}

async function reverseImageSites(imageUrl, limit = 16) {
  if (!/^https?:\/\//i.test(String(imageUrl || ''))) return [];

  const target = 'https://yandex.com/images/search?rpt=imageview&url=' + encodeURIComponent(imageUrl);
  let page = '';
  try {
    const res = await fetch(target, {
      headers: {
        'User-Agent': PIN_UA,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return [];
    page = await res.text();
  } catch {
    return [];
  }

  // The page is HTML-escaped JSON; unescape then read cbirSites.
  const text = page
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

  const marker = text.indexOf('"cbirSites":');
  if (marker === -1) return [];
  const start = text.indexOf('{', marker);
  if (start === -1) return [];

  let depth = 0;
  let inStr = false;
  let esc = false;
  let end = -1;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  if (end === -1) return [];

  let sites = [];
  try {
    sites = JSON.parse(text.slice(start, end)).sites || [];
  } catch {
    // Field-by-field fallback if the blob is not quite valid JSON.
    const blob = text.slice(start, end);
    const titles = [...blob.matchAll(/"title":"(.*?)","description"/g)].map((m) => m[1]);
    const urls = [...blob.matchAll(/"url":"(https?:.*?)","domain"/g)].map((m) => m[1]);
    const domains = [...blob.matchAll(/"domain":"(.*?)"/g)].map((m) => m[1]);
    sites = titles.map((title, i) => ({ title, url: urls[i], domain: domains[i] }));
  }

  const out = [];
  const seen = new Set();
  for (const site of sites) {
    const domain = String(site.domain || '');
    if (!site.url || seen.has(domain)) continue;
    seen.add(domain);
    out.push({
      title: String(site.title || '').slice(0, 120),
      description: String(site.description || '').slice(0, 200),
      url: String(site.url).split('?utm_')[0],
      domain,
    });
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Pictures that look like the one searched, as image URLs.
 *
 * Yandex returns these under cbirSimilar.thumbs, and they are what makes the
 * result visual instead of a list of links. Its thumbnails come from Yandex's
 * own CDN, which is public, so they can be shown directly.
 */
function parseSimilarImages(text, limit = 24) {
  const marker = text.indexOf('"cbirSimilar"');
  if (marker === -1) return [];
  const thumbsAt = text.indexOf('"thumbs":[', marker);
  if (thumbsAt === -1) return [];

  const start = text.indexOf('[', thumbsAt);
  let depth = 0;
  let inStr = false;
  let esc = false;
  let end = -1;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  if (end === -1) return [];

  let rows = [];
  try {
    rows = JSON.parse(text.slice(start, end));
  } catch {
    return [];
  }

  return rows
    .map((r) => ({
      image: String(r.imageUrl || '').startsWith('//') ? 'https:' + r.imageUrl : String(r.imageUrl || ''),
      title: String(r.title || '').slice(0, 120),
      width: Number(r.width) || 0,
      height: Number(r.height) || 0,
    }))
    .filter((r) => r.image)
    .slice(0, limit);
}

// The Pinterest helpers run inside request handling, where `env` is in scope
// through this holder (set on each call), so they can use KV without every
// caller passing it around.
let envRef = null;

/* ------------------------------------------------------------------ uploads */

function detectImageType(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e) return 'image/png';
  if (bytes.slice(0, 3).toString() === 'GIF') return 'image/gif';
  if (bytes.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  // Video is identified by its container box, not by the browser's label.
  if (bytes.slice(4, 8).toString() === 'ftyp') return 'video/mp4';
  if (bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return 'video/webm';
  return '';
}

/** Store an upload in KV and return its public path. */
async function storeUpload(env, dataUrl, uid) {
  const m = String(dataUrl || '').match(/^data:([a-z0-9/+.-]+);base64,([\s\S]+)$/i);
  if (!m) return null;
  const declared = m[1].toLowerCase();
  const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
  const isVideo = declared.startsWith('video/');
  if (bytes.length > (isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) {
    throw new Error(isVideo ? 'That video is too large (max 12 MB).' : 'That image is too large (max 4 MB).');
  }
  const type = detectImageType(bytes) || (declared.startsWith('image/') || isVideo ? declared : '');
  if (!type) throw new Error('Only images and videos can be uploaded here.');

  const id = randomId(10);
  await env.HI_KV.put('media:' + id, bytes, { metadata: { type, uid } });
  return { id, url: '/media/' + id, type, bytes: bytes.length };
}

/* -------------------------------------------------------------------- pins */

async function listPins(env, ids) {
  const rows = await Promise.all((ids || []).map((id) => kvGet(env, 'pin:' + id)));
  return rows.filter(Boolean).map(publicPin);
}

async function feedPins(env, { q, cursor, viewer, debug = false }) {
  // A search goes to Pinterest first, so the feed reflects real content.
  if (q) {
    const cacheKey = 'psearch3:' + q.toLowerCase().slice(0, 80);
    let remote = await kvGet(env, cacheKey);
    if (!Array.isArray(remote) || !remote.length) {
      try {
        remote = await poolFor(env, q, 60);
      } catch {
        remote = [];
      }
      if (remote && remote.length) await kvPut(env, cacheKey, remote, 60 * 60 * 6);
    }
    if (Array.isArray(remote) && remote.length) {
      // (own pins are not part of a search result)
      // The cursor is a position in the pool. Past the end it wraps, so the
      // client can keep loading for ever and always gets new cards back.
      const offset = Number(cursor) || 0;
      const page = [];
      for (let i = 0; i < PAGE_SIZE; i += 1) {
        const pin = remote[(offset + i) % remote.length];
        page.push({
          ...pin,
          // Unique per position, so the client never sees a duplicate id.
          sourceId: String(pin.sourceId) + '-' + (offset + i),
        });
      }
      return page.map((p, i) => ({
        id: 'pt-' + (p.sourceId || (offset + i)),
        title: p.title || '',
        description: p.description || '',
        image: p.image,
        video: p.video,
        link: p.link,
        source: 'pinterest',
        author: p.author,
        createdBy: '',
        likes: 0,
        saves: 0,
        width: p.width,
        height: p.height,
      }));
    }
  }

  if (q) {
    // Searched, and neither Pinterest nor the pool had it: use the image index
    // rather than dropping to "your own pins", which is not what was asked for.
    let fromIndex = [];
    try {
      fromIndex = await openverseSearch(q, 40);
    } catch (e) {
      if (debug) return json({ ok: false, stage: 'openverse', error: String(e.message || e) });
    }
    if (fromIndex.length) return fromIndex;

    // Unsplash next: it is the best general-purpose source when the key is set.
    try {
      fromIndex = await unsplashSearch(q, 40);
    } catch {
      fromIndex = [];
    }
    if (fromIndex.length) return fromIndex;

    // Index came empty: ask Commons, then a plainer form of the word, since
    // Commons matches literal text ("humans" is sparse, "people" is not).
    // Commons matches literal text, so a topic word is retried in the words its
    // library actually uses ("humans" is sparse, "people" is not).
    const SYNONYMS = {
      humans: 'people', human: 'person',
      cars: 'car', car: 'automobile',
      bikes: 'bicycle', bike: 'bicycle',
      outfits: 'clothing', outfit: 'fashion',
      shoes: 'footwear', sneakers: 'sneakers',
      bags: 'handbag', bag: 'handbag',
      hair: 'hairstyle', hairstyles: 'haircut',
      cartoons: 'cartoon', anime: 'anime',
      clothing: 'fashion clothes',
      girls: 'woman', boys: 'man',
      phones: 'smartphone', phone: 'smartphone',
    };
    const word = q.toLowerCase().trim();
    const tried = [
      q,
      SYNONYMS[word],
      word.replace(/s$/, ''),
      word.split(' ').map((w) => SYNONYMS[w] || w).join(' '),
    ].filter(Boolean);
    try {
      for (const term of [...new Set(tried)]) {
        fromIndex = await commonsSearch(term, 40);
        if (fromIndex.length) break;
      }

      // Two more keyless sources, in case the first three are thin: a broad
      // art collection and NASA's library.
      if (!fromIndex.length) fromIndex = await articSearch(q, 40);
      // NASA is last: it is a space library and matches loosely, so it should
      // only answer when nothing more general did.
      if (!fromIndex.length) fromIndex = await nasaSearch(q, 40);
    } catch (e) {
      if (debug) return json({ ok: false, stage: 'commons', error: String(e.message || e) });
    }
    if (fromIndex.length) return fromIndex;

    if (debug) return json({ ok: false, stage: 'nothing', q });
  }

  if (q) {
    // Last resort for a search: the board pool, clearly marked as related. It
    // is never the viewer's own uploads, which is what a search used to fall
    // back to (a "Cars" search listing "Upload test").
    const fallbackPool = await pinterestSearch('', PAGE_SIZE * 2).catch(() => []);
    const offset = Number(cursor) || 0;
    return Array.from({ length: PAGE_SIZE }, (_, i) => {
      const pin = fallbackPool[(offset + i) % Math.max(1, fallbackPool.length)] || {};
      return {
        id: 'pt-' + (pin.sourceId || offset + i) + '-' + (offset + i),
        title: pin.title || '',
        description: pin.description || '',
        image: pin.image,
        video: pin.video || null,
        link: pin.link || '',
        related: true,
        source: 'pinterest',
        author: pin.author || '',
        createdBy: '',
        likes: 0,
        saves: 0,
        width: pin.width || 0,
        height: pin.height || 0,
      };
    }).filter((pin) => pin.image);
  }

  // Otherwise: this app's own pins first (newest), then the Pinterest pool so a
  // fresh install still has a full page to look at.
  const all = await kvGet(env, 'pins:all', []);
  const mine = viewer ? await kvGet(env, 'pins:user:' + viewer.username, []) : [];
  const ownIds = [...new Set([...mine, ...all])].slice(0, 120);
  const own = await listPins(env, ownIds);
  if (own.length >= PAGE_SIZE) return own;

  let pool = [];
  try {
    pool = await pinterestSearch('', PAGE_SIZE * 2);
  } catch {
    pool = [];
  }
  const seen = new Set(own.map((p) => p.image));
  const extra = pool
    .filter((p) => !seen.has(p.image))
    .map((p, i) => ({
      id: 'pt-' + (p.sourceId || i),
      title: p.title || '',
      description: p.description || '',
      image: p.image,
      video: p.video,
      link: p.link,
      related: !!p.related,
      source: 'pinterest',
      author: p.author || '',
      createdBy: '',
      createdByName: '',
      createdAt: 0,
      likes: 0,
      saves: 0,
      width: p.width,
      height: p.height,
    }));
  return [...own, ...extra].slice(0, 120);
}

/* ------------------------------------------------------------------ routing */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': url.origin,
          'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Allow-Credentials': 'true',
        },
      });
    }

    envRef = env;

    try {
      if (path.startsWith('/api/')) return await handleApi(request, env, url);
      if (path.startsWith('/media/')) return await handleMedia(env, path);
      return await serveStatic(request, env, path);
    } catch (e) {
      return fail(String((e && e.message) || 'Something went wrong'), 500);
    }
  },
};

async function handleApi(request, env, url) {
  const path = url.pathname;

  // One counter per IP per minute; the answer says when to come back.
  const limited = await rateLimited(request, env, path);
  if (limited) {
    return json(
      { ok: false, error: 'Too many requests. Try again in ' + limited.retryAfter + 's.' },
      429,
      { 'Retry-After': String(limited.retryAfter) },
    );
  }
  const method = request.method;
  const body = async () => {
    if (!['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) return {};
    try {
      return await request.json();
    } catch {
      return {};
    }
  };
  const me = await currentUser(request, env);

  /* ---------------------------------------------------------------- auth */

  if (path === '/api/auth/signup' && method === 'POST') {
    const { username, password, displayName } = await body();
    const name = String(username || '').trim().toLowerCase();
    if (!USERNAME_RE.test(name)) return fail('Username must be 3-20 characters: letters, numbers or underscore.');
    if (String(password || '').length < 6) return fail('Password must be at least 6 characters.');
    if (await kvGet(env, 'user:' + name)) return fail('That username is taken.', 409);

    const firstUser = !(await env.HI_KV.get('admin:seeded'));
    const { salt, hash } = await hashPassword(String(password));
    const user = {
      username: name,
      displayName: String(displayName || username || name).slice(0, 40),
      bio: '',
      avatarColor: ['#d32f27', '#122040', '#3c4a68', '#8a97b5', '#b3261f', '#4a74be'][Math.floor(Math.random() * 6)],
      salt,
      hash,
      isAdmin: firstUser,
      banned: false,
      createdAt: now(),
      settings: { theme: 'system', accent: '#d32f27' },
      counts: { pins: 0, boards: 0, followers: 0, following: 0 },
    };
    await kvPut(env, 'user:' + name, user);
    await indexAdd(env, 'users:index', name);
    if (firstUser) await env.HI_KV.put('admin:seeded', '1');

    const sid = randomId(24);
    await kvPut(env, 'session:' + sid, name, SESSION_TTL);
    return json({ ok: true, user: publicUser(user) }, 200, { 'Set-Cookie': sessionCookie(sid) });
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const { username, password } = await body();
    const name = String(username || '').trim().toLowerCase();

    // Lock first: after a run of wrong passwords the answer is the same for
    // every guess, so the lock cannot be used to find a real username.
    const lockedFor = await loginLocked(env, name);
    if (lockedFor) {
      return fail('Too many attempts. Try again in ' + Math.ceil(lockedFor / 60) + ' minutes.', 429);
    }

    const user = await kvGet(env, 'user:' + name);
    if (!user || user.banned) {
      await recordLoginFail(env, name);
      return fail('Wrong username or password.', 401);
    }
    if (!(await verifyPassword(String(password || ''), user.salt, user.hash))) {
      const rec = await recordLoginFail(env, name);
      const left = Math.max(0, LOGIN_MAX_FAILS - (rec.fails || 0));
      return fail('Wrong username or password.' + (left && left <= 2 ? ' ' + left + ' tries left before a 15 minute lock.' : ''), 401);
    }
    await clearLoginFail(env, name);
    const sid = randomId(24);
    await kvPut(env, 'session:' + sid, name, SESSION_TTL);
    return json({ ok: true, user: publicUser(user) }, 200, { 'Set-Cookie': sessionCookie(sid) });
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    const sid = parseCookies(request).hi_sid;
    if (sid) await kvDel(env, 'session:' + sid);
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
  }

  /* ------------------------------------------------------------------ me */

  if (path === '/api/me' && method === 'GET') {
    if (!me) return json({ ok: true, user: null });
    return json({ ok: true, user: publicUser(me) });
  }

  if (path === '/api/me' && method === 'PATCH') {
    if (!me) return fail('Sign in first.', 401);
    const patch = await body();
    if (patch.displayName !== undefined) me.displayName = String(patch.displayName).slice(0, 40);
    if (patch.bio !== undefined) me.bio = String(patch.bio).slice(0, 300);
    if (patch.avatarColor !== undefined && /^#[0-9a-f]{6}$/i.test(patch.avatarColor)) me.avatarColor = patch.avatarColor;
    if (patch.settings && typeof patch.settings === 'object') {
      me.settings = { ...(me.settings || {}), ...patch.settings };
    }
    await kvPut(env, 'user:' + me.username, me);
    return json({ ok: true, user: publicUser(me) });
  }

  // Avatar: the picture is stored like any upload, and only its path is kept.
  if (path === '/api/me/avatar' && method === 'POST') {
    if (!me) return fail('Sign in first.', 401);
    const { image } = await body();
    const stored = await storeUpload(env, image, me.username);
    if (!stored) return fail('Send an image as a data URL.');
    me.avatar = stored.url;
    await kvPut(env, 'user:' + me.username, me);
    return json({ ok: true, user: publicUser(me) });
  }

  // Delete account: the records go, and the session ends with them.
  if (path === '/api/me' && method === 'DELETE') {
    if (!me) return fail('Sign in first.', 401);
    const pinIds = await kvGet(env, 'pins:user:' + me.username, []);
    for (const id of pinIds) {
      await kvDel(env, 'pin:' + id);
      await indexRemove(env, 'pins:all', id);
    }
    await kvDel(env, 'pins:user:' + me.username);
    for (const boardId of await kvGet(env, 'boards:user:' + me.username, [])) await kvDel(env, 'board:' + boardId);
    await kvDel(env, 'boards:user:' + me.username);
    await kvDel(env, 'albums:user:' + me.username);
    await kvDel(env, 'following:' + me.username);
    await kvDel(env, 'followers:' + me.username);
    await indexRemove(env, 'users:index', me.username);
    await kvDel(env, 'user:' + me.username);
    const sid = parseCookies(request).hi_sid;
    if (sid) await kvDel(env, 'session:' + sid);
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
  }

  if (path === '/api/me/password' && method === 'POST') {
    if (!me) return fail('Sign in first.', 401);
    const { current, next } = await body();
    if (!(await verifyPassword(String(current || ''), me.salt, me.hash))) return fail('Current password is wrong.', 403);
    if (String(next || '').length < 6) return fail('New password must be at least 6 characters.');
    const { salt, hash } = await hashPassword(String(next));
    me.salt = salt;
    me.hash = hash;
    await kvPut(env, 'user:' + me.username, me);
    return json({ ok: true });
  }

  /* ---------------------------------------------------------------- pins */

  if (path === '/api/pins' && method === 'GET') {
    const cursor = url.searchParams.get('cursor') || '';
    const pins = await feedPins(env, {
      q: url.searchParams.get('q') || '',
      cursor,
      viewer: me,
      debug: url.searchParams.get('debug') === '1',
    });
    if (!Array.isArray(pins)) return json(pins);
    // Always another page: the pool wraps, so the feed never runs out.
    return json({ ok: true, pins, nextCursor: String((Number(cursor) || 0) + pins.length) });
  }

  if (path === '/api/pins' && method === 'POST') {
    if (!me) return fail('Sign in first.', 401);
    const data = await body();
    const title = String(data.title || '').trim().slice(0, 120);
    if (!title) return fail('Give the pin a title.');

    let image = String(data.imageUrl || '').trim();
    let video = String(data.videoUrl || '').trim() || null;
    if (data.image && String(data.image).startsWith('data:')) {
      const stored = await storeUpload(env, data.image, me.username);
      // A video upload also gets a poster frame from the client, so keep both.
      if (stored.type.startsWith('video/')) {
        video = stored.url;
        if (!image && data.poster && String(data.poster).startsWith('data:')) {
          image = (await storeUpload(env, data.poster, me.username)).url;
        }
      } else {
        image = stored.url;
      }
    }
    if (!image && !video) return fail('A pin needs an image or a video.');

    const pin = {
      id: randomId(8),
      title,
      description: String(data.description || '').slice(0, 500),
      image,
      video,
      link: String(data.link || '').trim().slice(0, 300),
      source: String(data.source || '').slice(0, 40),
      author: String(data.author || '').slice(0, 60),
      createdBy: me.username,
      createdByName: me.displayName || me.username,
      createdAt: now(),
      likes: 0,
      saves: 0,
      width: Number(data.width) || 0,
      height: Number(data.height) || 0,
      // Average colour and perceptual hash, both computed in the browser.
      color: /^#[0-9a-f]{6}$/i.test(String(data.color || '')) ? String(data.color) : '',
      phash: /^[0-9a-f]{1,16}$/i.test(String(data.phash || '')) ? String(data.phash).toLowerCase() : '',
    };
    await kvPut(env, 'pin:' + pin.id, pin);
    await indexAdd(env, 'pins:all', pin.id);
    await indexAdd(env, 'pins:user:' + me.username, pin.id);
    me.counts = me.counts || {};
    me.counts.pins = (me.counts.pins || 0) + 1;
    await kvPut(env, 'user:' + me.username, me);

    // A pin made from a Pinterest result keeps the original link as its source.
    return json({ ok: true, pin: publicPin(pin) });
  }

  /*
   * Pins that look like this one.
   *
   * Two signals, best first: a perceptual hash (64-bit average hash, computed
   * in the browser) compared by Hamming distance finds the same picture at
   * another size or crop; average colour plus aspect finds the same look when
   * no hash exists yet. Every answer says which one matched.
   */
  const similarMatch = path.match(/^\/api\/pins\/([a-z0-9-]+)\/similar$/i);
  if (similarMatch && method === 'GET') {
    const id = similarMatch[1];
    let pin = await kvGet(env, 'pin:' + id);
    if (!pin && id.startsWith('pt-')) {
      const wanted = id.slice(3);
      for (const board of SEED_BOARDS) {
        const rows = await kvGet(env, 'pboard2:' + board, []);
        const hit = (rows || []).find((r) => String(r.sourceId) === wanted);
        if (hit) { pin = { ...hit, id }; break; }
      }
    }
    if (!pin) return fail('Pin not found.', 404);

    const own = await listPins(env, await kvGet(env, 'pins:all', []));
    const pool = await pinterestSearch('', 120);
    const candidates = [
      ...own.filter((x) => x.id !== id).map((x) => ({ ...x, source: x.source || 'hi-photos' })),
      ...pool.map((x, i) => ({
        id: 'pt-' + (x.sourceId || i), title: x.title, image: x.image, video: x.video,
        color: x.color, phash: '', width: x.width, height: x.height, source: 'pinterest',
      })),
    ].filter((x) => x.id !== id && x.image);

    const bits = (hex) => (hex ? parseInt(hex, 16) : null);
    const hamming = (a, b) => {
      let v = (a ^ b) >>> 0;
      let n = 0;
      while (v) { v &= v - 1; n += 1; }
      return n;
    };
    const rgb = (hex) => {
      const h = String(hex || '').replace('#', '');
      return /^[0-9a-f]{6}$/i.test(h) ? [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) : null;
    };
    const colourGap = (a, b) => {
      const x = rgb(a), y = rgb(b);
      if (!x || !y) return null;
      return Math.sqrt((x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2);
    };

    const targetHash = bits(pin.phash);
    const targetRatio = pin.width && pin.height ? pin.width / pin.height : 0;

    const scored = candidates.map((c) => {
      const hash = bits(c.phash);
      if (targetHash !== null && hash !== null) {
        const d = hamming(targetHash, hash);
        // 64 bits: under 12 is the same picture, under 20 is very close.
        return { c, score: d <= 12 ? 100 - d : d <= 20 ? 60 - d / 2 : 0, by: 'phash' };
      }
      const gap = colourGap(pin.color, c.color);
      if (gap === null) return { c, score: 0, by: 'none' };
      // Ranked, not filtered: a strict cutoff threw away every pin when none
      // carried a stored colour, so any picture searched to "no similar pins".
      let score = Math.max(1, 120 - gap);
      if (targetRatio && c.width && c.height) score += Math.max(0, 25 - Math.abs(c.width / c.height - targetRatio) * 18);
      return { c, score, by: 'colour' };
    });

    const ranked = scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score);

    // Fill the rest from the same board, then anyone else, so the row under a
    // pin is never empty. matchedBy says which is which instead of pretending.
    const sameBoard = pin.board
      ? candidates.filter((c) => (c.board || '') === pin.board && !ranked.some((r) => r.c.id === c.id))
      : [];
    // Then pins whose title shares words with this one, which is a real signal
    // when neither side has a colour or hash to compare.
    const titleWords = new Set(String(pin.title || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3));
    const already = new Set([...ranked.map((r) => r.c.id), ...sameBoard.map((c) => c.id)]);
    const sameWords = titleWords.size
      ? candidates.filter((c) => !already.has(c.id)
          && String(c.title || '').toLowerCase().split(/[^a-z0-9]+/).some((w) => titleWords.has(w)))
      : [];
    for (const c of sameWords) already.add(c.id);
    const rest = candidates.filter((c) => !already.has(c.id));

    const matches = [
      ...ranked.map((x) => ({ c: x.c, by: x.by })),
      ...sameBoard.map((c) => ({ c, by: 'same board' })),
      ...sameWords.map((c) => ({ c, by: 'similar title' })),
      ...rest.map((c) => ({ c, by: 'popular' })),
    ]
      .slice(0, 24)
      .map((x) => ({ id: x.c.id, title: x.c.title || '', image: x.c.image, video: x.c.video || null, source: x.c.source, matchedBy: x.by }));

    return json({ ok: true, pinId: id, similar: matches });
  }

async function poolFor(env, query, want) {
  const first = await pinterestSearch(query, Math.max(want, 50));
  if (first.length >= want || !first.length) return first;

  // Pinterest answers per board, so a single pass can be short. Pull the
  // remaining boards and repeat the pool until the page is full, which is what
  // keeps the feed going instead of stopping after twenty pictures.
  const out = [...first];
  let guard = 0;
  while (out.length < want && guard < 4) {
    guard += 1;
    const extra = await pinterestSearch(query, Math.max(want, 50));
    for (const pin of extra) {
      if (out.length >= want) break;
      out.push({ ...pin, sourceId: String(pin.sourceId) + '-' + guard });
    }
    if (!extra.length) break;
  }
  return out;
}

  const pinMatch = path.match(/^\/api\/pins\/([a-z0-9-]+)(\/(like|save))?$/i);
  if (pinMatch) {
    const [, id, , action] = pinMatch;
    let pin = await kvGet(env, 'pin:' + id);
    if (!pin && id.startsWith('pt-')) {
      // A Pinterest result has no stored record, so it is found again in the
      // cached board pools. Without this, tapping one of the pins on the home
      // page opened "Pin not found".
      const wanted = id.slice(3);
      for (const board of SEED_BOARDS) {
        const rows = await kvGet(env, 'pboard2:' + board, []);
        const hit = (rows || []).find((r) => String(r.sourceId) === wanted);
        if (hit) {
          pin = { ...hit, id, source: 'pinterest', likes: 0, saves: 0, createdAt: 0 };
          break;
        }
      }

      // Search results come from the live API and are never written to those
      // pools, so a pin opened from search was "not found". Ask Pinterest for
      // it by id instead, which works for anything the id is real for.
      if (!pin) {
        try {
          const savedCookie = (await kvGet(env, 'pin:cookie')) || '';
          const raw = await pinterestApiPin(wanted, { savedCookie });
          const mapped = raw ? fromApiPin(raw) : null;
          if (mapped) pin = { ...mapped, id, source: 'pinterest', likes: 0, saves: 0, createdAt: 0 };
        } catch {
          // Fall through to the 404 below.
        }
      }
    }
    if (!pin) return fail('Pin not found.', 404);

    if (!action && method === 'GET') return json({ ok: true, pin: publicPin(pin) });

    if (!action && method === 'DELETE') {
      if (!me) return fail('Sign in first.', 401);
      if (pin.createdBy && pin.createdBy !== me.username && !me.isAdmin) return fail('That is not your pin.', 403);
      await kvDel(env, 'pin:' + id);
      await indexRemove(env, 'pins:all', id);
      if (pin.createdBy) await indexRemove(env, 'pins:user:' + pin.createdBy, id);
      return json({ ok: true });
    }

    if (action === 'like' && method === 'POST') {
      if (!me) return fail('Sign in first.', 401);
      const key = 'like:' + id + ':' + me.username;
      if (await kvGet(env, key)) {
        await kvDel(env, key);
        pin.likes = Math.max(0, (pin.likes || 0) - 1);
      } else {
        await kvPut(env, key, 1);
        pin.likes = (pin.likes || 0) + 1;
      }
      await kvPut(env, 'pin:' + id, pin);
      return json({ ok: true, likes: pin.likes, liked: !!(await kvGet(env, key)) });
    }

    if (action === 'save' && method === 'POST') {
      if (!me) return fail('Sign in first.', 401);
      const { boardId } = await body();
      const board = await kvGet(env, 'board:' + boardId);
      if (!board || board.owner !== me.username) return fail('Pick one of your own boards.', 403);
      if (!board.pinIds.includes(id)) {
        board.pinIds.unshift(id);
        board.updatedAt = now();
        await kvPut(env, 'board:' + boardId, board);
        pin.saves = (pin.saves || 0) + 1;
        await kvPut(env, 'pin:' + id, pin);
      }
      return json({ ok: true, board: { id: board.id, name: board.name, pinCount: board.pinIds.length } });
    }
  }

  /* -------------------------------------------------------------- boards */

  if (path === '/api/boards' && method === 'GET') {
    const who = url.searchParams.get('user') || (me && me.username) || '';
    const ids = who ? await kvGet(env, 'boards:user:' + who, []) : [];
    const boards = (await Promise.all(ids.map((id) => kvGet(env, 'board:' + id)))).filter(Boolean);
    return json({
      ok: true,
      boards: boards
        .filter((b) => !b.private || (me && (me.username === b.owner || me.isAdmin)))
        .map((b) => ({ id: b.id, name: b.name, description: b.description, private: b.private, pinCount: b.pinIds.length, cover: b.pinIds[0] ? '/api/pins/' + b.pinIds[0] : null, updatedAt: b.updatedAt })),
    });
  }

  if (path === '/api/boards' && method === 'POST') {
    if (!me) return fail('Sign in first.', 401);
    const { name, description, private: isPrivate } = await body();
    const title = String(name || '').trim().slice(0, 60);
    if (!title) return fail('Name the board.');
    const board = {
      id: randomId(8),
      owner: me.username,
      name: title,
      description: String(description || '').slice(0, 300),
      private: !!isPrivate,
      pinIds: [],
      createdAt: now(),
      updatedAt: now(),
    };
    await kvPut(env, 'board:' + board.id, board);
    await indexAdd(env, 'boards:user:' + me.username, board.id);
    me.counts = me.counts || {};
    me.counts.boards = (me.counts.boards || 0) + 1;
    await kvPut(env, 'user:' + me.username, me);
    return json({ ok: true, board: { id: board.id, name: board.name, pinCount: 0 } });
  }

  const boardMatch = path.match(/^\/api\/boards\/([a-z0-9]+)$/i);
  if (boardMatch) {
    const board = await kvGet(env, 'board:' + boardMatch[1]);
    if (!board) return fail('Board not found.', 404);
    if (board.private && !(me && (me.username === board.owner || me.isAdmin))) return fail('That board is private.', 403);

    if (method === 'GET') {
      return json({
        ok: true,
        board: { id: board.id, name: board.name, description: board.description, owner: board.owner, private: board.private },
        pins: await listPins(env, board.pinIds),
      });
    }
    if (method === 'DELETE') {
      if (!me) return fail('Sign in first.', 401);
      if (board.owner !== me.username && !me.isAdmin) return fail('That is not your board.', 403);
      await kvDel(env, 'board:' + board.id);
      await indexRemove(env, 'boards:user:' + board.owner, board.id);
      return json({ ok: true });
    }
  }

  /* ------------------------------------------------------- Pinterest import */

  /*
   * Import a public Pinterest board as an album.
   *
   * The board URL gives a username and a slug; the slug's numeric id comes from
   * the user's board list, then BoardFeedResource returns the pins. Each pin is
   * saved locally (capped) so the album still works if Pinterest changes.
   */
  if (path === '/api/import/pinterest' && method === 'POST') {
    if (!me) return fail('Sign in first.', 401);
    const { url: boardUrl, limit = 30 } = await body();
    const m = String(boardUrl || '').match(/pinterest\.[a-z.]+\/([A-Za-z0-9_-]+)\/([A-Za-z0-9_-]+)/i);
    if (!m) return fail('Send a board URL like https://pinterest.com/username/board-name/');
    const [, pUser, pBoard] = m;
    const max = Math.max(1, Math.min(Number(limit) || 30, 60));
    const savedCookie = (await kvGet(env, 'pin:cookie')) || '';

    let rows = [];
    try {
      const boards = await pinterestUserBoards(pUser, { savedCookie, pageSize: 100 });
      const hit = boards.find((b) => String(b.url_name || b.name || '').toLowerCase() === pBoard.toLowerCase());
      if (!hit) return fail('That board is not public, or does not exist.', 404);
      const feed = await pinterestBoardPins(pUser, pBoard, hit.id, { savedCookie, pageSize: max });
      rows = feed.results.map(fromApiPin).filter(Boolean).slice(0, max);
    } catch (e) {
      return fail('Pinterest refused the import: ' + String(e.message || e).slice(0, 160), 502);
    }
    if (!rows.length) return fail('That board has no importable pins.', 404);

    const album = {
      id: randomId(8),
      owner: me.username,
      name: pBoard.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      description: 'Imported from pinterest.com/' + pUser + '/' + pBoard,
      private: false,
      pinIds: [],
      cover: null,
      createdAt: now(),
      updatedAt: now(),
    };

    for (const row of rows) {
      const pin = {
        id: randomId(8),
        title: row.title || album.name,
        description: row.description || '',
        image: row.image,
        video: row.video || null,
        link: row.link || '',
        source: 'pinterest',
        author: row.author || '',
        createdBy: me.username,
        createdByName: me.displayName || me.username,
        createdAt: now(),
        likes: 0,
        saves: 0,
        width: row.width || 0,
        height: row.height || 0,
      };
      await kvPut(env, 'pin:' + pin.id, pin);
      await indexAdd(env, 'pins:all', pin.id);
      album.pinIds.push(pin.id);
    }
    album.cover = album.pinIds[0] || null;

    await kvPut(env, 'album:' + album.id, album);
    await indexAdd(env, 'albums:user:' + me.username, album.id);
    return json({ ok: true, album: { id: album.id, name: album.name, pinCount: album.pinIds.length } });
  }

  /* -------------------------------------------------------------- albums */

  /*
   * Albums are curated galleries, separate from boards.
   *
   * A board is where a pin is saved (one home per pin), an album is a
   * collection someone assembles by hand and orders deliberately, and a pin can
   * sit in many albums. That is why they are their own record rather than a
   * flag on a board.
   */
  if (path === '/api/albums' && method === 'GET') {
    const who = url.searchParams.get('user') || (me && me.username) || '';
    const ids = who ? await kvGet(env, 'albums:user:' + who, []) : [];
    const albums = (await Promise.all(ids.map((id) => kvGet(env, 'album:' + id)))).filter(Boolean);
    return json({
      ok: true,
      albums: albums
        .filter((a) => !a.private || (me && (me.username === a.owner || me.isAdmin)))
        .map((a) => ({
          id: a.id, name: a.name, description: a.description, owner: a.owner,
          private: a.private, pinCount: a.pinIds.length, cover: a.cover || a.pinIds[0] || null,
          updatedAt: a.updatedAt,
        })),
    });
  }

  if (path === '/api/albums' && method === 'POST') {
    if (!me) return fail('Sign in first.', 401);
    const { name, description, private: isPrivate } = await body();
    const title = String(name || '').trim().slice(0, 60);
    if (!title) return fail('Name the album.');
    const album = {
      id: randomId(8),
      owner: me.username,
      name: title,
      description: String(description || '').slice(0, 300),
      private: !!isPrivate,
      pinIds: [],
      cover: null,
      createdAt: now(),
      updatedAt: now(),
    };
    await kvPut(env, 'album:' + album.id, album);
    await indexAdd(env, 'albums:user:' + me.username, album.id);
    return json({ ok: true, album: { id: album.id, name: album.name, pinCount: 0 } });
  }

  const albumMatch = path.match(/^\/api\/albums\/([a-z0-9]+)(\/pins(?:\/([a-z0-9]+))?|\/reorder)?$/i);
  if (albumMatch) {
    const [, albumId, sub2, pinId] = albumMatch;
    const album = await kvGet(env, 'album:' + albumId);
    if (!album) return fail('Album not found.', 404);
    const canEdit = me && (album.owner === me.username || me.isAdmin);
    if (album.private && !canEdit) return fail('That album is private.', 403);

    if (!sub2 && method === 'GET') {
      return json({
        ok: true,
        album: { id: album.id, name: album.name, description: album.description, owner: album.owner, private: album.private },
        pins: await listPins(env, album.pinIds),
      });
    }

    if (!sub2 && method === 'PATCH') {
      if (!canEdit) return fail('That is not your album.', 403);
      const patch = await body();
      if (patch.name !== undefined) album.name = String(patch.name).slice(0, 60);
      if (patch.description !== undefined) album.description = String(patch.description).slice(0, 300);
      if (patch.private !== undefined) album.private = !!patch.private;
      if (patch.cover !== undefined) album.cover = patch.cover ? String(patch.cover) : null;
      album.updatedAt = now();
      await kvPut(env, 'album:' + album.id, album);
      return json({ ok: true, album: { id: album.id, name: album.name, private: album.private, cover: album.cover } });
    }

    if (!sub2 && method === 'DELETE') {
      if (!canEdit) return fail('That is not your album.', 403);
      await kvDel(env, 'album:' + album.id);
      await indexRemove(env, 'albums:user:' + album.owner, album.id);
      return json({ ok: true });
    }

    if (sub2 === '/reorder' && method === 'POST') {
      if (!canEdit) return fail('That is not your album.', 403);
      const { pinIds } = await body();
      const wanted = (Array.isArray(pinIds) ? pinIds : []).map(String).filter((id) => album.pinIds.includes(id));
      // Anything not named keeps its old order at the end, so a partial list
      // can never lose pins.
      album.pinIds = [...wanted, ...album.pinIds.filter((id) => !wanted.includes(id))];
      album.updatedAt = now();
      await kvPut(env, 'album:' + album.id, album);
      return json({ ok: true, pinIds: album.pinIds });
    }

    if (sub2 === '/pins' && method === 'POST') {
      if (!canEdit) return fail('That is not your album.', 403);
      const { pinId: addId } = await body();
      const id = String(addId || '');
      if (!(await kvGet(env, 'pin:' + id))) return fail('Pin not found.', 404);
      if (!album.pinIds.includes(id)) album.pinIds.push(id);
      album.cover = album.cover || id;
      album.updatedAt = now();
      await kvPut(env, 'album:' + album.id, album);
      return json({ ok: true, pinCount: album.pinIds.length });
    }

    if (sub2 && pinId && method === 'DELETE') {
      if (!canEdit) return fail('That is not your album.', 403);
      album.pinIds = album.pinIds.filter((id) => id !== pinId);
      if (album.cover === pinId) album.cover = album.pinIds[0] || null;
      album.updatedAt = now();
      await kvPut(env, 'album:' + album.id, album);
      return json({ ok: true, pinCount: album.pinIds.length });
    }
  }

  /*
   * Store one image and get a public URL back.
   *
   * Reverse image search engines (Google Lens, Yandex) accept a URL instead of
   * an upload, so the picture has to be reachable first. It goes through the
   * same KV store as every other upload, with a short retention.
   */
  if (path === '/api/media' && method === 'POST') {
    const { image } = await body();
    const stored = await storeUpload(env, image, (me && me.username) || 'anon');
    if (!stored) return fail('Send an image as a data URL.');
    return json({ ok: true, id: stored.id, url: url.origin + stored.url, type: stored.type, bytes: stored.bytes });
  }

  /* ------------------------------------------------------- visual search */

  /*
   * Find pins that look like a picture.
   *
   * There is no embedding model here, so this ranks on what can be measured
   * cheaply and honestly: the image's average colour and its shape. The browser
   * computes both from the file it was given, and this compares them with each
   * pin's dominant colour and aspect. It is called "similar look", not
   * "the same subject", because that is what it actually does.
   */
  if (path === '/api/visual-search' && method === 'POST') {
    const { color, ratio, imageUrl } = await body();
    const hex = String(color || '').replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(hex)) return fail('Send the image colour as a 6-digit hex value.');

    const target = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const wantRatio = Number(ratio) || 0;

    const pool = await pinterestSearch('', 120);
    const own = await listPins(env, await kvGet(env, 'pins:all', []));

    const rows = [...own.map((p) => ({ ...p, source: p.source || 'hi-photos' })), ...pool.map((p, i) => ({
      id: 'pt-' + (p.sourceId || i),
      title: p.title || '',
      description: p.description || '',
      image: p.image,
      video: p.video,
      source: 'pinterest',
      color: p.color || '',
      width: p.width || 0,
      height: p.height || 0,
    }))];

    const distance = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);

    const scored = rows
      .map((row) => {
        const c = String(row.color || '').replace('#', '');
        let score = 0;
        if (/^[0-9a-f]{6}$/i.test(c)) {
          const rgb = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16));
          score += Math.max(0, 60 - distance(target, rgb) / 3);
        }
        if (wantRatio && row.width && row.height) {
          const r = row.width / row.height;
          score += Math.max(0, 30 - Math.abs(r - wantRatio) * 20);
        }
        return { row, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 40)
      .map((x) => x.row);

    // The picture, if it has a public URL, is also looked up on the web so
    // the answer is not limited to what is stored in this app.
    let web = [];
    let webImages = [];
    try {
      if (imageUrl) {
        const reverse = await reverseImageLookup(String(imageUrl));
        web = reverse.sites;
        webImages = reverse.images;
      }
    } catch {
      web = [];
      webImages = [];
    }
    return json({ ok: true, pins: scored, matched: scored.length, web, webImages });
  }

  /* ---------------------------------------------------------------- chat */

  if (path === '/api/chat/conversations' && method === 'GET') {
    if (!me) return fail('Sign in first.', 401);
    const ids = await kvGet(env, 'convs:user:' + me.username, []);
    const convs = (await Promise.all(ids.map((id) => kvGet(env, 'conv:' + id)))).filter(Boolean);
    return json({
      ok: true,
      conversations: convs.map((c) => {
        const other = c.participants.find((p) => p !== me.username) || me.username;
        const last = c.messages[c.messages.length - 1];
        return { id: c.id, with: other, lastText: last ? last.text.slice(0, 80) : '', lastAt: last ? last.at : c.createdAt, unread: 0 };
      }),
    });
  }

  if (path === '/api/chat/start' && method === 'POST') {
    if (!me) return fail('Sign in first.', 401);
    const { username } = await body();
    const other = String(username || '').trim().toLowerCase();
    if (!other || other === me.username) return fail('Pick someone else.');
    if (!(await kvGet(env, 'user:' + other))) return fail('No such user.', 404);
    const id = [me.username, other].sort().join('--');
    let conv = await kvGet(env, 'conv:' + id);
    if (!conv) {
      conv = { id, participants: [me.username, other], messages: [], createdAt: now() };
      await kvPut(env, 'conv:' + id, conv);
      await indexAdd(env, 'convs:user:' + me.username, id);
      await indexAdd(env, 'convs:user:' + other, id);
    }
    return json({ ok: true, conversation: { id: conv.id, with: other } });
  }

  const convMatch = path.match(/^\/api\/chat\/([a-z0-9_-]+)$/i);
  if (convMatch) {
    if (!me) return fail('Sign in first.', 401);
    const conv = await kvGet(env, 'conv:' + convMatch[1]);
    if (!conv || !conv.participants.includes(me.username)) return fail('Conversation not found.', 404);

    if (method === 'GET') return json({ ok: true, conversation: conv });

    if (method === 'POST') {
      const { text } = await body();
      const message = String(text || '').trim().slice(0, 2000);
      if (!message) return fail('Type something.');
      conv.messages.push({ id: randomId(6), from: me.username, text: message, at: now() });
      conv.messages = conv.messages.slice(-200);
      await kvPut(env, 'conv:' + conv.id, conv);
      return json({ ok: true, message: conv.messages[conv.messages.length - 1] });
    }
  }

  /* --------------------------------------------------------------- users */

  /*
   * Following.
   *
   * One edge per pair (`follow:<from>:<to>`), plus a list on each side, so
   * "who follows me" and "who I follow" are both a single read. Counts live on
   * the user record and are updated in the same request.
   */
  const followMatch = path.match(/^\/api\/users\/([a-z0-9_]{3,20})\/(follow|followers|following)$/i);
  if (followMatch) {
    const targetName = followMatch[1].toLowerCase();
    const action = followMatch[2].toLowerCase();
    const target = await kvGet(env, 'user:' + targetName);
    if (!target) return fail('No such user.', 404);

    if (action === 'followers' && method === 'GET') {
      const names = await kvGet(env, 'followers:' + targetName, []);
      const rows = (await Promise.all(names.map((n) => kvGet(env, 'user:' + n)))).filter(Boolean);
      return json({ ok: true, users: rows.map(publicUser) });
    }

    if (action === 'following' && method === 'GET') {
      const names = await kvGet(env, 'following:' + targetName, []);
      const rows = (await Promise.all(names.map((n) => kvGet(env, 'user:' + n)))).filter(Boolean);
      return json({ ok: true, users: rows.map(publicUser) });
    }

    if (action === 'follow') {
      if (!me) return fail('Sign in first.', 401);
      if (me.username === targetName) return fail('You cannot follow yourself.');

      const edge = 'follow:' + me.username + ':' + targetName;

      if (method === 'POST') {
        if (!(await kvGet(env, edge))) {
          await kvPut(env, edge, { at: now() });
          await indexAdd(env, 'following:' + me.username, targetName, 5000);
          await indexAdd(env, 'followers:' + targetName, me.username, 5000);
          me.counts = me.counts || {};
          target.counts = target.counts || {};
          me.counts.following = (me.counts.following || 0) + 1;
          target.counts.followers = (target.counts.followers || 0) + 1;
          await kvPut(env, 'user:' + me.username, me);
          await kvPut(env, 'user:' + targetName, target);
          // A new follower is the kind of thing the followed person wants to know.
          await indexAdd(env, 'notifications:' + targetName, {
            type: 'follow',
            from: me.username,
            fromName: me.displayName || me.username,
            at: now(),
          }, 200);
        }
        return json({
          ok: true,
          following: true,
          followers: (target.counts && target.counts.followers) || 0,
          followingCount: (me.counts && me.counts.following) || 0,
        });
      }

      if (method === 'DELETE') {
        if (await kvGet(env, edge)) {
          await kvDel(env, edge);
          await indexRemove(env, 'following:' + me.username, targetName);
          await indexRemove(env, 'followers:' + targetName, me.username);
          me.counts = me.counts || {};
          target.counts = target.counts || {};
          me.counts.following = Math.max(0, (me.counts.following || 0) - 1);
          target.counts.followers = Math.max(0, (target.counts.followers || 0) - 1);
          await kvPut(env, 'user:' + me.username, me);
          await kvPut(env, 'user:' + targetName, target);
        }
        return json({
          ok: true,
          following: false,
          followers: (target.counts && target.counts.followers) || 0,
          followingCount: (me.counts && me.counts.following) || 0,
        });
      }
    }
  }

  const userMatch = path.match(/^\/api\/users\/([a-z0-9_]{3,20})$/i);
  if (userMatch && method === 'GET') {
    const user = await kvGet(env, 'user:' + userMatch[1].toLowerCase());
    if (!user) return fail('No such user.', 404);
    const viewerFollows = me ? !!(await kvGet(env, 'follow:' + me.username + ':' + user.username)) : false;
    const boardIds = await kvGet(env, 'boards:user:' + user.username, []);
    const pinIds = await kvGet(env, 'pins:user:' + user.username, []);
    return json({
      ok: true,
      user: { ...publicUser(user), boards: boardIds.length, pins: pinIds.length, viewerFollows },
      pins: await listPins(env, pinIds.slice(0, 30)),
    });
  }

  /* --------------------------------------------------------------- admin */

  if (path.startsWith('/api/admin/')) {
    if (!me || !me.isAdmin) return fail('Admins only.', 403);

    if (path === '/api/admin/stats' && method === 'GET') {
      const usernames = await kvGet(env, 'users:index', []);
      const pinIds = await kvGet(env, 'pins:all', []);
      return json({
        ok: true,
        stats: { users: usernames.length, pins: pinIds.length, online: 0, chats: 0 },
        recentPins: await listPins(env, pinIds.slice(0, 5)),
      });
    }

    if (path === '/api/admin/users' && method === 'GET') {
      const usernames = await kvGet(env, 'users:index', []);
      const users = (await Promise.all(usernames.map((u) => kvGet(env, 'user:' + u)))).filter(Boolean);
      return json({
        ok: true,
        users: users.map((u) => ({
          username: u.username,
          displayName: u.displayName,
          isAdmin: !!u.isAdmin,
          banned: !!u.banned,
          createdAt: u.createdAt,
          pins: (u.counts && u.counts.pins) || 0,
        })),
      });
    }

    if (path === '/api/admin/user' && method === 'POST') {
      const { username, action } = await body();
      const name = String(username || '').toLowerCase();
      const user = await kvGet(env, 'user:' + name);
      if (!user) return fail('No such user.', 404);
      if (action === 'ban') user.banned = true;
      else if (action === 'unban') user.banned = false;
      else if (action === 'makeAdmin') user.isAdmin = true;
      else if (action === 'removeAdmin') user.isAdmin = false;
      else return fail('Unknown action.');
      await kvPut(env, 'user:' + name, user);
      return json({ ok: true, user: { username: name, banned: !!user.banned, isAdmin: !!user.isAdmin } });
    }
  }

  /* ------------------------------------------------------------ discover */

  // Upstream search costs real requests, so it needs an account. The feed
  // itself stays public: it is a gallery.
  if ((path === '/api/discover' || path === '/api/visual-search') && !me) {
    return fail('Sign in to search.', 401);
  }

  if (path === '/api/discover' && method === 'GET') {
    const q = url.searchParams.get('q') || '';
    if (!q.trim()) return fail('q is required.');
    const cacheKey = 'psearch3:' + q.toLowerCase().slice(0, 80);
    const cached = await kvGet(env, cacheKey);
    if (cached) return json({ ok: true, pins: cached, cached: true });
    const pins = await pinterestSearch(q, 30);
    if (pins.length >= 5) await kvPut(env, cacheKey, pins, 60 * 60 * 6);
    return json({ ok: true, pins, cached: false });
  }

  /* --------------------------------------------------------------- misc */

  if (path === '/api/health') return json({ ok: true, service: 'hi-photos', time: now() });

  /* ---------------------------------------------------------- categories */

  /*
   * Categories for the browse rows.
   *
   * Pinterest's widget only gives us board pins, and the board name is the one
   * topic label it carries, so each board becomes a category with a few pins
   * from it. That is honest and cheap: no extra upstream calls beyond the
   * already-cached pools.
   */
  if (path === '/api/categories' && method === 'GET') {
    const cached = await kvGet(env, 'categories:v1');
    if (cached) return json({ ok: true, categories: cached, cached: true });

    const categories = [];
    for (const board of SEED_BOARDS) {
      const rows = await kvGet(env, 'pboard2:' + board, []);
      if (!rows || !rows.length) continue;
      const name = board.split('/')[1].replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      categories.push({
        name,
        cover: rows[0] && rows[0].image,
        pins: rows.slice(0, 12).map((r, i) => ({
          id: 'pt-' + (r.sourceId || i),
          title: r.title || '',
          image: r.image,
          video: r.video,
          source: 'pinterest',
        })),
      });
    }
    if (categories.length) await kvPut(env, 'categories:v1', categories, 60 * 60 * 6);
    return json({ ok: true, categories, cached: false });
  }

  /* ------------------------------------------------------ google sign-in */

  /*
   * Google sign-in with Firebase on the client.
   *
   * The app signs in with Firebase (Google provider) and posts the resulting
   * ID token here. It is verified against Google's own tokeninfo endpoint and
   * checked for this project's client id, so a made-up token cannot create a
   * session. Nothing secret is needed on the server for that check.
   */
  if (path === '/api/auth/google' && method === 'POST') {
    const { idToken } = await body();
    if (!idToken) return fail('Missing Google token.');

    let info;
    try {
      info = await verifyFirebaseToken(idToken, 'hi-photos-9cc3d');
    } catch (e) {
      // Say what actually failed, so the next attempt is diagnosable.
      return fail('Google sign-in failed: ' + (e.message || 'token could not be verified'), 401);
    }

    const email = String(info.email || '').toLowerCase();
    if (!email) return fail('That Google account has no email.', 401);

    const baseName = (email.split('@')[0] || 'user').replace(/[^a-z0-9_]/g, '').slice(0, 16) || 'user';
    let username = baseName;
    let user = await kvGet(env, 'user:' + username);
    // Same local name for different emails: take the provider's subject as a suffix.
    if (user && user.email !== email) {
      username = (baseName + '_' + String(info.sub || '').slice(-4)).slice(0, 20);
      user = await kvGet(env, 'user:' + username);
    }

    if (!user) {
      const firstUser = !(await env.HI_KV.get('admin:seeded'));
      user = {
        username,
        displayName: String(info.name || username).slice(0, 40),
        email,
        bio: '',
        avatarColor: '#d32f27',
        provider: 'google',
        isAdmin: firstUser,
        banned: false,
        createdAt: now(),
        settings: { theme: 'system', accent: '#d32f27' },
        counts: { pins: 0, boards: 0, followers: 0, following: 0 },
      };
      await kvPut(env, 'user:' + username, user);
      await indexAdd(env, 'users:index', username);
      if (firstUser) await env.HI_KV.put('admin:seeded', '1');
    }
    if (user.banned) return fail('This account is banned.', 403);

    const sid = randomId(24);
    await kvPut(env, 'session:' + sid, username, SESSION_TTL);
    return json({ ok: true, user: publicUser(user) }, 200, { 'Set-Cookie': sessionCookie(sid) });
  }

  /* ------------------------------------------------------------- comments */

  const commentMatch = path.match(/^\/api\/pins\/([a-z0-9]+)\/comments$/i);
  if (commentMatch) {
    const pinId = commentMatch[1];
    const listKey = 'comments:' + pinId;

    if (method === 'GET') {
      const ids = await kvGet(env, listKey, []);
      const rows = (await Promise.all(ids.map((id) => kvGet(env, 'comment:' + id)))).filter(Boolean);
      return json({ ok: true, comments: rows.slice(0, 50) });
    }

    if (method === 'POST') {
      if (!me) return fail('Sign in first.', 401);
      const { text } = await body();
      const message = String(text || '').trim().slice(0, 500);
      if (!message) return fail('Write something first.');
      const comment = {
        id: randomId(8),
        pinId,
        author: me.username,
        authorName: me.displayName || me.username,
        text: message,
        at: now(),
      };
      await kvPut(env, 'comment:' + comment.id, comment);
      await indexAdd(env, listKey, comment.id, 200);
      return json({ ok: true, comment });
    }
  }

  return fail('Not found.', 404);
}

async function handleMedia(env, path) {
  const id = path.replace('/media/', '').replace(/[^a-z0-9]/gi, '');
  const stored = await env.HI_KV.getWithMetadata('media:' + id, 'arrayBuffer');
  if (!stored || !stored.value) return new Response('Not found', { status: 404 });
  return new Response(stored.value, {
    headers: {
      'Content-Type': (stored.metadata && stored.metadata.type) || 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}

/**
 * Static files come from the ASSETS binding. Unknown paths fall back to the
 * app shell, because the client router owns /pin/:id and friends.
 */
async function serveStatic(request, env, path) {
  if (env.ASSETS) {
    // Exact-file asset handling: map the root and extensionless paths to
    // index.html ourselves so a real file like /google123.html is served
    // straight back (no 307 extension-strip redirect).
    const target = path === '/' ? '/index.html' : path;
    const asset = await env.ASSETS.fetch(new URL(target, request.url).toString());
    if (asset.status !== 404) return asset;
    const shell = await env.ASSETS.fetch(new URL('/index.html', request.url).toString());
    if (shell.status === 200) return shell;
    return asset;
  }
  return new Response('Not found', { status: 404 });
}
