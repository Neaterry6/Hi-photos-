/**
 * Hi Photos client.
 *
 * A small no-build SPA: hash routing, one render function per view, and the
 * API in the worker for everything that has to persist. No framework, because
 * the whole app is a handful of views and a virtual DOM would be more code
 * than the views themselves.
 */

/* ------------------------------------------------------------------- icons */

/* ---------------------------------------------------------------- utilities */

// Views live in their own modules; this file keeps routing and behaviour.
import { landingPage } from './views/landing.mjs';
import { icon } from './icons.mjs';

const $ = (sel, root = document) => root.querySelector(sel);
const app = () => document.getElementById('app');

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function timeAgo(ms) {
  if (!ms) return '';
  const s = Math.floor((Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  if (s < 604800) return Math.floor(s / 86400) + 'd ago';
  return new Date(ms).toLocaleDateString();
}

function toast(text, bad = false) {
  const host = document.getElementById('toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast' + (bad ? ' bad' : '');
  el.textContent = text;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'include',
    headers: options.body ? { 'Content-Type': 'application/json' } : {},
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const type = res.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await res.json().catch(() => ({})) : null;
  if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
  return data;
}

function initials(name) {
  return String(name || '?').split(/[\s_-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

function avatar(user, cls = '') {
  const color = (user && user.avatarColor) || '#d32f27';
  const picture = user && user.avatar;
  // A real picture when there is one, otherwise the coloured initials.
  return picture
    ? `<span class="avatar ${cls}" style="background:${esc(color)};overflow:hidden;padding:0"><img src="${esc(picture)}" alt="" style="width:100%;height:100%;object-fit:cover" /></span>`
    : `<span class="avatar ${cls}" style="background:${esc(color)}">${esc(initials((user && (user.displayName || user.username)) || '?'))}</span>`;
}

/**
 * Average colour and aspect ratio of an image, read in the browser.
 *
 * Downscaled to 32px first: the average is the same, and reading a full photo
 * pixel by pixel would be slow on a phone.
 */
async function measureImage(file) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  const size = 32;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 16) continue;
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
    n += 1;
  }
  const hex = (v) => Math.round(v / Math.max(1, n)).toString(16).padStart(2, '0');
  bitmap.close?.();
  return { color: '#' + hex(r) + hex(g) + hex(b), ratio: bitmap.width / bitmap.height };
}

function go(path) {
  if (location.hash === '#' + path) render();
  else location.hash = path;
}

/* -------------------------------------------------------------------- state */

const state = {
  me: null,
  nextCursor: '',
  query: '',
  loadingMore: false,
  sentinel: null,
  // Result of the in-browser editor, used instead of the raw file on submit.
  pinDraft: null,
  pins: [],
  loadingPins: false,
  boardCache: {},
};

function applyTheme() {
  const theme = (state.me && state.me.settings && state.me.settings.theme) || localStorage.getItem('hi_theme') || 'system';
  const root = document.documentElement;
  if (theme === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', getComputedStyle(document.body).backgroundColor || '#faf8f3');
}

/* ------------------------------------------------------------------ chrome */

function topbar() {
  const me = state.me;
  return `
    <header class="topbar">
      <a class="brand" href="#/">
        <span class="brand-mark" aria-hidden="true">Hi</span>
        <span>
          <span class="word">Photos</span>
        </span>
      </a>
      ${me ? `<form class="searchbar" id="searchForm" role="search">
        ${icon('search', 18)}
        <input id="searchInput" type="search" placeholder="Search pictures, clips, ideas…" value="${esc(state.searchQuery || '')}" autocomplete="off" />
        <button type="button" id="visualBtn" class="vis-btn" title="Search by image" aria-label="Search by image">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="2.5" y="4" width="14" height="14" rx="2.5"/><circle cx="7" cy="9" r="1.6"/><path d="m16.5 13-3.2-3.2a1.6 1.6 0 0 0-2.2 0L5 16.5"/>
            <circle cx="17.5" cy="16.5" r="4"/><path d="m20.5 19.5 2 2"/>
          </svg>
        </button>
        <input type="file" id="visualFile" accept="image/*" hidden />
      </form>` : ''}
      <div class="topbar-actions">
        <button class="btn ghost icon" id="themeToggle" title="Light / dark" aria-label="Toggle theme">${icon('moon')}</button>
        ${me ? `
          <a class="btn ghost icon hide-mobile" href="#/chat" title="Messages">${icon('chat')}</a>
          <a class="btn ghost icon hide-mobile" href="#/new" title="Create a pin">${icon('plus')}</a>
          <a href="#/u/${esc(me.username)}" title="${esc(me.displayName)}">${avatar(me)}</a>
        ` : `
          <a class="btn ghost" href="#/login">Log in</a>
          <a class="btn primary" href="#/signup">Join</a>
        `}
      </div>
    </header>`;
}

function sidebar(active) {
  const me = state.me;
  const items = [
    ['/', 'home', 'Home'],
    ['/explore', 'search', 'Explore'],
    ['/chat', 'chat', 'Messages'],
    ['/boards', 'board', 'Boards'],
    ['/albums', 'image', 'Albums'],
    ['/reels', 'play', 'Reels'],
  ];
  if (me) items.push([`/u/${me.username}`, 'user', 'Profile'], ['/settings', 'settings', 'Settings']);
  if (me && me.isAdmin) items.push(['/admin', 'shield', 'Admin']);

  return `
    <aside class="sidebar">
      ${items.map(([href, ic, label]) => `
        <a class="nav-item ${active === href ? 'active' : ''}" href="#${href}">${icon(ic, 19)} ${label}</a>
      `).join('')}
      <div style="margin-top:auto">
        ${me
          ? `<button class="nav-item" id="logoutBtn">${icon('logout', 19)} Log out</button>`
          : `<a class="nav-item" href="#/login">${icon('user', 19)} Log in</a>`}
      </div>
    </aside>`;
}

function mobileTabs(active) {
  const tabs = [
    ['/', 'home', 'Home'],
    ['/explore', 'search', 'Explore'],
    ['/new', 'plus', 'Create'],
    ['/chat', 'chat', 'Messages'],
    [state.me ? `/u/${state.me.username}` : '/login', 'user', 'You'],
  ];
  return `<nav class="mobile-tabs">${tabs.map(([href, ic, label]) => `
    <button data-href="${href}" class="${active === href ? 'active' : ''}">${icon(ic, 22)}<span>${label}</span></button>
  `).join('')}</nav>`;
}

function layout(active, content) {
  return `
    ${topbar()}
    <div class="shell">
      ${sidebar(active)}
      <main class="main">${content}</main>
    </div>
    ${mobileTabs(active)}
    <button class="corner-visual" id="cornerVisual" title="Search by image" aria-label="Search by image">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="2.5" y="4" width="14" height="14" rx="2.5"/><circle cx="7" cy="9" r="1.6"/><path d="m16.5 13-3.2-3.2a1.6 1.6 0 0 0-2.2 0L5 16.5"/>
        <circle cx="17.5" cy="16.5" r="4"/><path d="m20.5 19.5 2 2"/>
      </svg>
    </button>`;
}

/* -------------------------------------------------------------------- pins */

// Counts images in one render pass; reset by the views before mapping pins.
let eagerCount = 0;

function pinCard(pin) {
  /*
   * Images are loaded eagerly at the top of the page and lazily below it, so
   * the first screen appears at once instead of filling in as you scroll.
   *
   * A failed image keeps its space (a paper placeholder) instead of being
   * removed: removing it left cards that were nothing but a title, which read
   * as a broken page. The aspect ratio is reserved too, so nothing jumps while
   * pictures arrive.
   */
  const eager = eagerCount < 12;
  const ratio = pin.width && pin.height ? (pin.width / pin.height) : 0.75;
  eagerCount += 1;
  const img = pin.image
    ? `<img src="${esc(pin.image)}" alt="${esc(pin.title || 'Pin')}"
         loading="${eager ? 'eager' : 'lazy'}" ${eager ? 'fetchpriority="high"' : ''} decoding="async"
         style="aspect-ratio:${ratio.toFixed(3)};object-fit:cover;background:var(--paper-2)"
         onerror="this.onerror=null;this.src='data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'200\' height=\'260\'><rect width=\'200\' height=\'260\' fill=\'#f3f0e7\'/><text x=\'100\' y=\'140\' text-anchor=\'middle\' font-size=\'40\' fill=\'#8a97b5\'>Hi</text></svg>')" />`
    : `<div style="aspect-ratio:${ratio.toFixed(3)};background:var(--paper-2);display:grid;place-items:center;color:var(--muted)">${icon('image', 30)}</div>`;
  return `
    <a class="pin" href="#/pin/${esc(pin.id)}" data-pin="${esc(pin.id)}">
      ${img}
      ${pin.video ? `<span class="pin-video">${icon('play', 11)} Clip</span>` : ''}
      <div class="pin-body">
        <p class="pin-title">${esc(pin.title || 'Untitled')}</p>
        <div class="pin-meta">
          ${pin.source === 'pinterest' ? 'Pinterest'
            : pin.source === 'openverse' ? 'Openverse'
            : pin.source === 'wikimedia' ? 'Wikimedia Commons'
            : pin.source === 'artic' ? 'Art Institute of Chicago'
            : pin.source === 'nasa' ? 'NASA'
            : pin.source === 'unsplash' ? 'Unsplash'
            : pin.createdByName ? esc(pin.createdByName) : 'Hi Photos'}
          ${pin.likes ? ` · ${icon('heart', 12)} ${pin.likes}` : ''}
        </div>
      </div>
    </a>`;
}

function skeletonGrid(n = 10) {
  return `<div class="masonry">${Array.from({ length: n }, (_, i) =>
    `<div class="skeleton" style="height:${140 + ((i * 53) % 180)}px;margin-bottom:16px"></div>`).join('')}</div>`;
}

async function loadPins(query = '') {
  state.loadingPins = true;
  state.query = query;
  try {
    const data = await api('/api/pins' + (query ? `?q=${encodeURIComponent(query)}` : ''));
    state.pins = data.pins || [];
    state.nextCursor = data.nextCursor || '';
  } catch (e) {
    state.pins = [];
    toast(e.message, true);
  } finally {
    state.loadingPins = false;
  }
}

/**
 * Append the next page.
 *
 * Runs when the end of the grid scrolls into view, which is what makes the feed
 * endless: the worker always has another page because its pool wraps.
 */
async function loadMorePins() {
  if (state.loadingMore || !state.nextCursor) return;
  state.loadingMore = true;
  try {
    const q = state.query ? `&q=${encodeURIComponent(state.query)}` : '';
    const data = await api(`/api/pins?cursor=${encodeURIComponent(state.nextCursor)}${q}`);
    const have = new Set(state.pins.map((p) => p.id));
    const fresh = (data.pins || []).filter((p) => !have.has(p.id));
    state.pins = [...state.pins, ...fresh];
    state.nextCursor = data.nextCursor || '';
    const host = document.querySelector('.masonry');
    if (host) host.insertAdjacentHTML('beforeend', fresh.map(pinCard).join(''));
    else render();
  } catch {
    // A failed page just means no more for now; scrolling retries.
  } finally {
    state.loadingMore = false;
  }
}

/** Watch for the end of the page and load more when it is reached. */
function watchForMore() {
  if (state.sentinel) {
    state.sentinel.disconnect();
    state.sentinel = null;
  }
  const grid = document.querySelector('.masonry');
  if (!grid || !state.nextCursor) return;
  const marker = document.createElement('div');
  marker.style.height = '1px';
  grid.after(marker);
  state.sentinel = new IntersectionObserver(
    (rows) => {
      if (rows.some((r) => r.isIntersecting)) loadMorePins();
    },
    { rootMargin: '600px 0px' },
  );
  state.sentinel.observe(marker);
}

/* ------------------------------------------------------------------- views */

async function viewHome() {
  await loadPins();
  const me = state.me;
  const content = `
    <div class="page-head">
      <h1>${me ? `Hi, ${esc((me.displayName || me.username).split(' ')[0])}.` : 'Hi there.'}</h1>
      <p>Pictures and clips worth keeping. <span class="hand">save what you like.</span></p>
    </div>
    <div class="chips">
      ${['minimal interior', 'nature', 'street photography', 'anime art', 'food', 'cars'].map((c) =>
        `<button class="chip" data-q="${esc(c)}">${esc(c)}</button>`).join('')}
    </div>
    ${state.loadingPins
      ? skeletonGrid()
      : state.pins.length
        ? `<div class="masonry">${(() => { eagerCount = 0; return state.pins.map(pinCard).join(''); })()}</div>`
        : `<div class="empty"><strong>Nothing here yet</strong>Make the first pin, or search for something.</div>`}
    <div id="categoryRows"></div>`;
  return layout('/', content);
}

async function viewExplore(query = '') {
  await loadPins(query);
  const content = `
    <div class="page-head">
      <h1>${query ? `Results for “${esc(query)}”` : 'Explore'}</h1>
      <p>${query ? 'Pulled from Pinterest, then from pins here when it has nothing.' : 'Search anything: interiors, fashion, art, clips.'}</p>
    </div>
    ${state.loadingPins
      ? skeletonGrid()
      : state.pins.length
        ? `<div class="masonry">${(() => { eagerCount = 0; return state.pins.map(pinCard).join(''); })()}</div>`
        : `<div class="empty"><strong>No matches</strong>Try another word.</div>`}`;
  return layout('/explore', content);
}

async function viewPin(id) {
  let pin = state.pins.find((p) => p.id === id);
  if (!pin) {
    try {
      const data = await api('/api/pins/' + id);
      pin = data.pin;
    } catch {
      pin = null;
    }
  }
  if (!pin) {
    return layout('/', `<div class="empty"><strong>Pin not found</strong>It may have been deleted.<br><br><a class="btn" href="#/">Back home</a></div>`);
  }
  const me = state.me;
  const media = pin.video
    ? `<video src="${esc(pin.video)}" poster="${esc(pin.image)}" controls playsinline></video>`
    : `<img src="${esc(pin.image)}" alt="${esc(pin.title)}" />`;

  return layout('/', `
    <div class="pin-page">
      <div class="pin-hero">
        <button class="pin-back" id="pinBack" aria-label="Back">${icon('chevron', 22)}</button>
        ${media}
        <button class="pin-lens" id="pinLens" aria-label="Find similar">${icon('camera', 20)}</button>
      </div>

      <div class="pin-bar">
        <button class="bar-btn ${pin.liked ? 'on' : ''}" data-like="${esc(pin.id)}" aria-label="Like">
          ${icon('heart', 22)}<span>${pin.likes || ''}</span>
        </button>
        <button class="bar-btn" id="commentsJump" aria-label="Comments">
          ${icon('chat', 22)}<span id="commentCount"></span>
        </button>
        <button class="bar-btn" id="copyPinLink" aria-label="Copy link">${icon('link', 22)}</button>
        <button class="bar-btn" id="pinMore" aria-label="More">${icon('menu', 22)}</button>
        ${me ? `<button class="save-btn" id="savePinBtn" data-id="${esc(pin.id)}">Save</button>`
             : `<a class="save-btn" href="#/login">Save</a>`}
      </div>

      <div class="pin-meta">
        <div class="pin-author">
          <span class="avatar sm" style="background:${esc(pin.authorColor || 'var(--ink)')}">${esc(initials(pin.author || pin.createdByName || 'Hi'))}</span>
          <span>${esc(pin.author || pin.createdByName || 'Hi Photos')}</span>
        </div>
        <h1 class="pin-title-lg">${esc(pin.title || 'Untitled')}</h1>
        ${pin.description ? `<p class="pin-desc">${esc(pin.description)}</p>` : ''}
        ${pin.link ? `<a class="visit-site" href="${esc(pin.link)}" target="_blank" rel="noopener">Visit site</a>` : ''}
        <div class="pin-sub-actions">
          ${me ? `<button class="btn small" id="albumPinBtn" data-id="${esc(pin.id)}">${icon('image', 14)} Album</button>` : ''}
          <a class="btn small" href="${esc(pin.image)}" target="_blank" rel="noopener" download>${icon('download', 14)} Image</a>
          ${me && (me.isAdmin || pin.createdBy === me.username) && pin.createdBy ? `<button class="btn small ghost" data-del-pin="${esc(pin.id)}">${icon('trash', 14)} Delete</button>` : ''}
        </div>
      </div>

      <section class="pin-comments" id="comments">
        <h2>Comments</h2>
        <div id="commentList" class="muted" style="font-size:14px">Loading…</div>
        ${me ? `<form id="commentForm" style="display:flex;gap:8px;margin-top:12px">
          <input class="input" id="commentInput" placeholder="Add a comment…" autocomplete="off" />
          <button class="btn primary icon" type="submit" aria-label="Post">${icon('send', 15)}</button>
        </form>` : `<p class="muted" style="margin-top:10px"><a href="#/login" style="color:var(--red);font-weight:800">Log in</a> to comment.</p>`}
      </section>

      <section class="more-explore">
        <h2>More to explore</h2>
        <div id="similarPins" class="explore-grid"><span class="muted">Finding similar pictures…</span></div>
      </section>
    </div>`);
}

async function viewNewPin() {
  if (!state.me) {
    go('/login');
    return '';
  }
  const boards = await api('/api/boards').then((d) => d.boards).catch(() => []);
  return layout('/', `
    <div class="page-head"><h1>Make a pin</h1><p>Upload a picture or drop a link. <span class="hand">it goes on your profile.</span></p></div>
    <div class="card" style="max-width:620px">
      <form id="pinForm">
        <div class="notice" style="margin-bottom:14px">
          You can crop, rotate, and adjust the picture before it is posted.
        </div>
        <label class="field"><span>Picture</span>
          <input class="input" type="file" id="pinFile" accept="image/*" />
        </label>
        <div style="display:flex;align-items:center;gap:10px;margin:-4px 0 12px;color:var(--muted);font-size:13px">or paste an image URL</div>
        <label class="field"><span>Image URL</span><input class="input" id="pinImageUrl" placeholder="https://…" /></label>
        <label class="field"><span>Title</span><input class="input" id="pinTitle" placeholder="What is it?" required /></label>
        <label class="field"><span>Description</span><textarea class="input" id="pinDesc" placeholder="Optional details…"></textarea></label>
        <label class="field"><span>Source link</span><input class="input" id="pinLink" placeholder="https://… (optional)" /></label>
        ${boards.length ? `<label class="field"><span>Also save to board</span>
          <select class="input" id="pinBoard">${boards.map((b) => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join('')}</select>
        </label>` : ''}
        <div style="display:flex;gap:10px">
          <button class="btn primary" type="submit">Publish pin</button>
          <a class="btn ghost" href="#/">Cancel</a>
        </div>
      </form>
    </div>`);
}

async function viewReels() {
  await loadPins();
  // Video first, then pictures, so the page is never empty on a fresh board.
  const rows = [...state.pins].sort((a, b) => Number(!!b.video) - Number(!!a.video));
  if (!rows.length) {
    return layout('/', `<div class="empty"><strong>Nothing to play</strong>Make a pin first.</div>`);
  }
  return layout('/', `
    <div class="page-head"><h1>Reels</h1><p>Swipe through clips and pictures.</p></div>
    <div class="reels">
      ${rows.slice(0, 30).map((p) => `
        <section class="reel">
          ${p.video
            ? `<video src="${esc(p.video)}" poster="${esc(p.image || '')}" muted loop playsinline controls preload="metadata"></video>`
            : `<img src="${esc(p.image)}" alt="${esc(p.title || '')}" loading="lazy" />`}
          <div class="reel-meta">
            <strong>${esc(p.title || 'Untitled')}</strong>
            <span>${p.source === 'pinterest' ? 'Pinterest' : esc(p.createdByName || 'Hi Photos')}</span>
          </div>
          <div class="reel-actions">
            <button class="round" data-like="${esc(p.id)}" aria-label="Like">${icon('heart', 20)}</button>
            <a class="round" href="#/pin/${esc(p.id)}" aria-label="Details">${icon('chevron', 20)}</a>
          </div>
        </section>`).join('')}
    </div>`);
}

async function viewBoards() {
  if (!state.me) {
    go('/login');
    return '';
  }
  const data = await api('/api/boards').catch(() => ({ boards: [] }));
  const boards = data.boards || [];
  return layout('/boards', `
    <div class="page-head" style="display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap">
      <div><h1>Your boards</h1><p>Collect pins the way you think.</p></div>
      <button class="btn primary" id="newBoardBtn">${icon('plus', 16)} New board</button>
    </div>
    ${boards.length ? `<div class="grid-cards">${boards.map((b) => `
      <a class="card" href="#/board/${esc(b.id)}" style="display:block">
        <div style="aspect-ratio:16/9;border-radius:12px;background:var(--paper-2);display:grid;place-items:center;color:var(--muted);margin-bottom:12px">${icon('board', 26)}</div>
        <h3>${esc(b.name)}</h3>
        <p class="muted" style="margin:0;font-size:13px">${b.pinCount} pin${b.pinCount === 1 ? '' : 's'}${b.private ? ' · private' : ''}</p>
      </a>`).join('')}</div>` : `<div class="empty"><strong>No boards yet</strong>Create one to start saving.</div>`}`);
}

async function viewAlbums() {
  if (!state.me) {
    go('/login');
    return '';
  }
  const data = await api('/api/albums').catch(() => ({ albums: [] }));
  const albums = data.albums || [];
  return layout('/boards', `
    <div class="page-head" style="display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap">
      <div><h1>Albums</h1><p>Hand-picked and ordered, separate from your boards.</p></div>
      <button class="btn primary" id="newAlbumBtn">${icon('plus', 16)} New album</button>
    </div>
    ${albums.length
      ? `<div class="grid-cards">${albums.map((a) => `
        <a class="card" href="#/album/${esc(a.id)}" style="display:block">
          <div style="aspect-ratio:4/3;border-radius:12px;background:var(--paper-2);display:grid;place-items:center;color:var(--muted);margin-bottom:12px;overflow:hidden">
            ${a.cover ? `<img src="/api/pins/${esc(a.cover)}" alt="" style="width:100%;height:100%;object-fit:cover" onerror="this.remove()" />` : icon('image', 26)}
          </div>
          <h3>${esc(a.name)}</h3>
          <p class="muted" style="margin:0;font-size:13px">${a.pinCount} pin${a.pinCount === 1 ? '' : 's'}${a.private ? ' · private' : ''}</p>
        </a>`).join('')}</div>`
      : `<div class="empty"><strong>No albums yet</strong>An album is for things you curate by hand.</div>`}`);
}

async function viewAlbum(id) {
  const data = await api('/api/albums/' + id).catch(() => null);
  if (!data) return layout('/', `<div class="empty"><strong>Album not found</strong></div>`);
  const mine = state.me && (state.me.username === data.album.owner || state.me.isAdmin);
  return layout('/boards', `
    <div class="page-head" style="display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap">
      <div>
        <h1>${esc(data.album.name)}</h1>
        <p>${esc(data.album.description || '')} <span class="muted">· ${data.pins.length} pins</span></p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn" id="exportAlbum">${icon('download', 16)} Export</button>
        ${mine ? `<button class="btn" id="deleteAlbum">${icon('trash', 16)} Delete album</button>` : ''}
      </div>
    </div>
    ${data.pins.length
      ? `<div class="masonry">${data.pins.map((pin) => `
          <div style="position:relative">
            ${pinCard(pin)}
            ${mine ? `<button class="btn small" style="position:absolute;top:8px;right:8px" data-rm-album="${esc(id)}" data-rm-pin="${esc(pin.id)}">Remove</button>` : ''}
          </div>`).join('')}</div>`
      : `<div class="empty"><strong>Empty album</strong>Open a pin and add it here.</div>`}`);
}

async function viewBoard(id) {
  const data = await api('/api/boards/' + id).catch(() => null);
  if (!data) return layout('/', `<div class="empty"><strong>Board not found</strong></div>`);
  return layout('/boards', `
    <div class="page-head">
      <h1>${esc(data.board.name)}</h1>
      <p>${esc(data.board.description || '')} <span class="muted">· ${data.pins.length} pins</span></p>
    </div>
    ${data.pins.length ? `<div class="masonry">${data.pins.map(pinCard).join('')}</div>`
      : `<div class="empty"><strong>Empty board</strong>Save a pin and pick this board.</div>`}`);
}

async function viewProfile(username, tab = "pins") {
  const data = await api('/api/users/' + encodeURIComponent(username)).catch(() => null);
  if (!data) return layout('/', `<div class="empty"><strong>No such person</strong></div>`);
  const u = data.user;
  const mine = state.me && state.me.username === u.username;
  return layout(`/u/${u.username}`, `
    <div class="profile-head">
      ${avatar(u, 'lg')}
      <div style="flex:1;min-width:220px">
        <h1>${esc(u.displayName)}</h1>
        <div class="muted">@${esc(u.username)} ${u.isAdmin ? '<span class="tag red">admin</span>' : ''}</div>
        ${u.bio ? `<p class="bio">${esc(u.bio)}</p>` : ''}
        <div class="profile-stats">
          <span><b>${u.pins}</b> pins</span>
          <span><b>${u.boards}</b> boards</span>
          <span id="followerCount"><b>${u.counts.followers || 0}</b> followers</span>
          <span><b>${u.counts.following || 0}</b> following</span>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${mine && state.me && state.me.isAdmin ? `<a class="btn" href="#/admin">${icon('shield', 16)} Admin</a>` : ''}
        ${mine
          ? `<a class="btn" href="#/settings">${icon('settings', 16)} Edit profile</a>
             <a class="btn primary" href="#/new">${icon('plus', 16)} New pin</a>`
          : state.me
            ? `<button class="btn ${u.viewerFollows ? '' : 'primary'}" id="followBtn" data-user="${esc(u.username)}" data-following="${u.viewerFollows ? '1' : '0'}">
                 ${u.viewerFollows ? icon('check', 16) + ' Following' : icon('plus', 16) + ' Follow'}
               </button>
               <button class="btn" data-message="${esc(u.username)}">${icon('chat', 16)} Message</button>`
            : `<a class="btn primary" href="#/login">Follow</a>`}
      </div>
    </div>
    <div class="tabstrip" role="tablist">
      ${['pins', 'boards', 'about'].map((t) => `<button role="tab" class="tablink ${tab === t ? 'active' : ''}" data-profile-tab="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
    </div>
    ${tab === 'pins'
      ? (data.pins.length
          ? `<div class="masonry">${data.pins.map(pinCard).join('')}</div>`
          : `<div class="empty"><strong>No pins yet</strong>${mine ? 'Make your first one.' : ''}</div>`)
      : tab === 'boards'
        ? `<div id="profileBoards"><div class="empty">Loading boards…</div></div>`
        : `<div class="card" style="max-width:640px">
            <h2>About @${esc(u.username)}</h2>
            <p class="soft">${esc(u.bio || 'No bio yet.')}</p>
            <hr class="rule" />
            <p class="muted" style="margin:0">Joined ${new Date(u.createdAt).toLocaleDateString()} · ${u.pins} pins · ${u.boards} boards</p>
          </div>`}`);
}

async function viewChat(convId) {
  if (!state.me) {
    go('/login');
    return '';
  }
  const data = await api('/api/chat/conversations').catch(() => ({ conversations: [] }));
  const convs = data.conversations || [];
  let conv = null;
  if (convId) {
    try {
      const r = await api('/api/chat/' + convId);
      conv = r.conversation;
    } catch {
      conv = null;
    }
  }

  const list = convs.length
    ? convs.map((c) => `
      <button class="conv-item ${c.id === convId ? 'active' : ''}" data-open-conv="${esc(c.id)}">
        ${avatar({ username: c.with, displayName: c.with }, 'sm')}
        <span style="min-width:0">
          <span class="t" style="display:block">${esc(c.with)}</span>
          <span class="s">${esc(c.lastText || 'Say hi')}</span>
        </span>
      </button>`).join('')
    : `<div style="padding:16px" class="muted">No conversations yet. Open someone's profile and tap Message.</div>`;

  const thread = conv
    ? `<div class="thread">
        <div class="thread-head">${avatar({ username: conv.participants.find((p) => p !== state.me.username) || 'x' }, 'sm')}
          ${esc(conv.participants.find((p) => p !== state.me.username) || 'Chat')}</div>
        <div class="thread-body" id="threadBody">
          ${conv.messages.length
            ? conv.messages.map((m) => `<div class="bubble ${m.from === state.me.username ? 'mine' : ''}">${esc(m.text)}<span class="at">${timeAgo(m.at)}</span></div>`).join('')
            : `<p class="muted" style="text-align:center">No messages yet. Say something.</p>`}
        </div>
        <form class="thread-foot" id="sendForm">
          <input class="input" id="msgInput" placeholder="Write a message…" autocomplete="off" />
          <button class="btn primary icon" type="submit" aria-label="Send">${icon('send', 16)}</button>
        </form>
      </div>`
    : `<div class="thread" style="align-items:center;justify-content:center;color:var(--muted);padding:30px">
        Pick a conversation.
      </div>`;

  return layout('/chat', `
    <div class="page-head"><h1>Messages</h1><p>Talk to other people on Hi Photos.</p></div>
    <div class="chat-layout">
      <div class="conv-list">${list}</div>
      ${thread}
    </div>`);
}

async function viewSettings() {
  if (!state.me) {
    go('/login');
    return '';
  }
  const me = state.me;
  const s = me.settings || {};
  return layout('/settings', `
    <div class="page-head"><h1>Settings</h1><p>Your profile, your theme, your account.</p></div>
    <div style="max-width:680px">
      <div class="card">
        <h2>Profile</h2>
        <form id="profileForm">
          <div style="display:flex;align-items:center;gap:14px;margin-bottom:14px">
            ${avatar(me, 'lg')}
            <div>
              <label class="btn small" style="cursor:pointer">
                ${icon('camera', 14)} Change picture
                <input type="file" id="avatarFile" accept="image/*" hidden />
              </label>
              <div class="muted" style="font-size:12px;margin-top:6px">JPG or PNG, up to 4 MB.</div>
            </div>
          </div>
          <label class="field"><span>Display name</span><input class="input" id="setName" value="${esc(me.displayName)}" /></label>
          <label class="field"><span>Bio</span><textarea class="input" id="setBio">${esc(me.bio || '')}</textarea></label>
          <label class="field"><span>Avatar colour</span>
            <input class="input" type="color" id="setColor" value="${esc(me.avatarColor || '#d32f27')}" style="height:46px;padding:6px" />
          </label>
          <button class="btn primary" type="submit">Save profile</button>
        </form>
      </div>

      <div class="card">
        <h2>Appearance</h2>
        <div class="chips" id="themeChips">
          ${['light', 'dark', 'system'].map((t) => `<button class="chip ${((s.theme || 'system') === t) ? 'active' : ''}" data-theme="${t}">${t}</button>`).join('')}
        </div>
        <p class="muted" style="margin:0">Paper in light mode, ink blue in dark.</p>
      </div>

      <div class="card">
        <h2>Password</h2>
        <form id="passwordForm">
          <label class="field"><span>Current password</span><input class="input" type="password" id="pwCurrent" autocomplete="current-password" /></label>
          <label class="field"><span>New password</span><input class="input" type="password" id="pwNext" autocomplete="new-password" /></label>
          <button class="btn" type="submit">Change password</button>
        </form>
      </div>

      <div class="card">
        <h2>Import from Pinterest</h2>
        <p class="soft" style="margin-top:0">Paste a public board URL and it becomes an album here.</p>
        <form id="importForm" style="display:flex;gap:8px;flex-wrap:wrap">
          <input class="input" id="importUrl" placeholder="https://pinterest.com/username/board-name/" style="flex:1;min-width:220px" />
          <button class="btn primary" type="submit">Import</button>
        </form>
      </div>

      <div class="card">
        <h2>Notifications</h2>
        <label style="display:flex;gap:10px;align-items:center;margin-bottom:10px;font-weight:700;color:var(--ink-soft)">
          <input type="checkbox" id="notifyFollows" ${((s.notify || {}).follows ?? true) ? 'checked' : ''} /> Tell me when someone follows me
        </label>
        <label style="display:flex;gap:10px;align-items:center;font-weight:700;color:var(--ink-soft)">
          <input type="checkbox" id="notifyMessages" ${((s.notify || {}).messages ?? true) ? 'checked' : ''} /> Tell me about new messages
        </label>
        <button class="btn" id="saveNotify" style="margin-top:14px">Save</button>
      </div>

      <div class="card">
        <h2>Session</h2>
        <button class="btn" id="logoutBtn2">${icon('logout', 16)} Log out</button>
        ${state.me.isAdmin ? `<a class="btn" href="#/admin" style="margin-left:8px">${icon('shield', 16)} Admin dashboard</a>` : ''}
        <hr class="rule" />
        <h3 style="color:var(--red)">Delete account</h3>
        <p class="muted" style="margin-top:0;font-size:13.5px">Removes your profile, pins and boards. This cannot be undone.</p>
        <button class="btn" id="deleteAccount" style="border-color:var(--red);color:var(--red)">${icon('trash', 14)} Delete my account</button>
      </div>
    </div>`);
}

async function viewAdmin() {
  if (!state.me) {
    go('/login');
    return '';
  }
  if (!state.me.isAdmin) {
    return layout('/', `<div class="empty"><strong>Admins only</strong>This area is for the owner.</div>`);
  }
  const [stats, users] = await Promise.all([
    api('/api/admin/stats').catch(() => ({ stats: {} })),
    api('/api/admin/users').catch(() => ({ users: [] })),
  ]);
  const st = stats.stats || {};
  return layout('/admin', `
    <div class="page-head"><h1>Admin</h1><p>Everyone on this Hi Photos, and what they have made.</p></div>
    <div class="stat-grid">
      <div class="stat"><div class="n">${st.users ?? 0}</div><div class="l">People</div></div>
      <div class="stat"><div class="n">${st.pins ?? 0}</div><div class="l">Pins</div></div>
      <div class="stat"><div class="n">${(users.users || []).filter((u) => u.banned).length}</div><div class="l">Banned</div></div>
      <div class="stat"><div class="n">${(users.users || []).filter((u) => u.isAdmin).length}</div><div class="l">Admins</div></div>
    </div>
    <div class="card">
      <h2>People</h2>
      <table class="table">
        <thead><tr><th>User</th><th>Pins</th><th>Joined</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${(users.users || []).map((u) => `
            <tr>
              <td><a href="#/u/${esc(u.username)}" style="font-weight:800">${esc(u.displayName)}</a><div class="muted" style="font-size:12px">@${esc(u.username)}</div></td>
              <td>${u.pins}</td>
              <td class="muted">${new Date(u.createdAt).toLocaleDateString()}</td>
              <td>${u.banned ? '<span class="tag red">banned</span>' : u.isAdmin ? '<span class="tag green">admin</span>' : '<span class="tag">member</span>'}</td>
              <td style="text-align:right;white-space:nowrap">
                <button class="btn small" data-admin="${esc(u.username)}" data-action="${u.banned ? 'unban' : 'ban'}">${u.banned ? 'Unban' : 'Ban'}</button>
                <button class="btn small" data-admin="${esc(u.username)}" data-action="${u.isAdmin ? 'removeAdmin' : 'makeAdmin'}">${u.isAdmin ? 'Remove admin' : 'Make admin'}</button>
              </td>
            </tr>`).join('') || '<tr><td colspan="5" class="muted">No users yet.</td></tr>'}
        </tbody>
      </table>
    </div>`);
}

function viewAuth(mode) {
  const isLogin = mode === 'login';
  return `
    ${topbar()}
    <div class="auth-wrap">
      <div class="auth-card">
        <h1>${isLogin ? 'Welcome back.' : 'Join Hi Photos.'}</h1>
        <p class="sub">${isLogin ? 'Log in to your pins and boards.' : 'A place for pictures you actually like.'}</p>
        <form id="authForm" data-mode="${mode}">
          <label class="field"><span>Username</span><input class="input" id="authUser" autocomplete="username" required minlength="3" /></label>
          ${isLogin ? '' : '<label class="field"><span>Display name</span><input class="input" id="authName" placeholder="How people see you" /></label>'}
          <label class="field"><span>Password</span><input class="input" type="password" id="authPass" autocomplete="${isLogin ? 'current-password' : 'new-password'}" required minlength="6" /></label>
          <button class="btn primary" type="submit" style="width:100%">${isLogin ? 'Log in' : 'Create account'}</button>
        </form>
        <div style="display:flex;align-items:center;gap:12px;margin:16px 0;color:var(--muted);font-size:13px">
          <span style="flex:1;height:1px;background:var(--line)"></span>or<span style="flex:1;height:1px;background:var(--line)"></span>
        </div>
        <button class="btn" type="button" id="googleBtn" style="width:100%">
          <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.6z"/>
            <path fill="#34A853" d="M12 24c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.4 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A12 12 0 0 0 12 24z"/>
            <path fill="#FBBC05" d="M5.6 14.7a7.2 7.2 0 0 1 0-4.6v-3H1.8a12 12 0 0 0 0 10.6z"/>
            <path fill="#EA4335" d="M12 4.8c1.7 0 3.2.6 4.4 1.7l3.2-3.2A12 12 0 0 0 1.8 7.1l3.8 3c.9-2.7 3.4-5.3 6.4-5.3z"/>
          </svg>
          Continue with Google
        </button>
        <p class="switch">${isLogin
          ? 'New here? <a href="#/signup">Create an account</a>'
          : 'Already have one? <a href="#/login">Log in</a>'}</p>
      </div>
    </div>`;
}

/* ------------------------------------------------------------------ router */

function parseRoute() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart] = hash.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  return { parts, query: new URLSearchParams(queryPart || '') };
}

async function render() {
  const { parts, query } = parseRoute();
  const [head, arg] = parts;

  let html;
  if (!head) html = state.me ? await viewHome() : landingPage();
  else if (head === 'explore') {
    state.searchQuery = query.get('q') || '';
    html = await viewExplore(state.searchQuery);
  } else if (head === 'pin') html = await viewPin(arg);
  else if (head === 'new') html = await viewNewPin();
  else if (head === 'reels') html = await viewReels();
  else if (head === 'boards') html = await viewBoards();
  else if (head === 'albums') html = await viewAlbums();
  else if (head === 'album') html = await viewAlbum(arg);
  else if (head === 'board') html = await viewBoard(arg);
  else if (head === 'u') html = await viewProfile(arg, query.get('tab') || 'pins');
  else if (head === 'chat') html = await viewChat(arg);
  else if (head === 'settings') html = await viewSettings();
  else if (head === 'admin') html = await viewAdmin();
  else if (head === 'get' || head === 'download' || head === 'welcome') html = landingPage();
  else if (head === 'login') html = viewAuth('login');
  else if (head === 'signup') html = viewAuth('signup');
  else html = await viewHome();

  app().innerHTML = html;
  window.scrollTo({ top: 0 });
  bind();
  watchForMore();
}

/* ------------------------------------------------------------------- events */

function bind() {
  document.querySelectorAll('.mobile-tabs button').forEach((btn) => {
    btn.addEventListener('click', () => go(btn.dataset.href));
  });

  $('#themeToggle')?.addEventListener('click', async () => {
    const current = document.documentElement.getAttribute('data-theme')
      || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    const next = current === 'dark' ? 'light' : 'dark';
    localStorage.setItem('hi_theme', next);
    document.documentElement.setAttribute('data-theme', next);
    if (state.me) {
      const r = await api('/api/me', { method: 'PATCH', body: { settings: { theme: next } } }).catch(() => null);
      if (r) state.me = r.user;
    }
  });

  // Search by picture: read the chosen image, measure it, and ask the worker
  // for pins with a similar colour and shape.
  $('#visualBtn')?.addEventListener('click', () => $('#visualFile')?.click());
  $('#cornerVisual')?.addEventListener('click', () => $('#visualFile')?.click());
  $('#visualFile')?.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const { color, ratio } = await measureImage(file);

      // The picture is uploaded first so the reverse image search can reach it
      // by URL, then both searches run off the same public address.
      let publicUrl = '';
      try {
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        publicUrl = (await api('/api/media', { method: 'POST', body: { image: dataUrl } })).url;
      } catch {
        publicUrl = '';
      }

      const data = await api('/api/visual-search', {
        method: 'POST',
        body: { color, ratio, imageUrl: publicUrl || undefined },
      });

      const webSearches = publicUrl
        ? [
            ['Google Lens', 'https://lens.google.com/uploadbyurl?url=' + encodeURIComponent(publicUrl)],
            ['Yandex', 'https://yandex.com/images/search?rpt=imageview&url=' + encodeURIComponent(publicUrl)],
            ['Bing', 'https://www.bing.com/images/searchbyimage/upload?cbir=sbi&imgurl=' + encodeURIComponent(publicUrl)],
          ]
        : [];

      state.pins = data.pins || [];
      state.searchQuery = '';
      app().innerHTML = layout('/explore', `
        <div class="page-head">
          <h1>Similar look</h1>
          <p>Matched on colour and shape from <strong>${esc(file.name)}</strong>${data.matched ? '' : ' — nothing close enough in here'}.</p>
        </div>
        <div style="display:flex;gap:12px;align-items:center;margin-bottom:14px;flex-wrap:wrap">
          <img src="${URL.createObjectURL(file)}" alt="" style="width:72px;height:72px;object-fit:cover;border-radius:12px;border:1px solid var(--line)" />
          <button class="btn" id="clearVisual">Clear</button>
        </div>
        ${(data.webImages || []).length ? `
          <h2 style="font-family:var(--font-display);font-size:19px;margin:0 0 10px">Look-alike pictures</h2>
          <div class="lookalike">
            ${(data.webImages || []).map((img) => `
              <figure title="${esc(img.title || '')}">
                <img src="${esc(img.image)}" alt="${esc(img.title || 'Similar picture')}" loading="lazy" />
              </figure>`).join('')}
          </div>` : ''}
        ${(data.web || []).length ? `
          <div class="card" style="margin-bottom:18px">
            <h2>Found on the web</h2>
            <p class="soft" style="margin-top:0">Pages that use this picture or one like it.</p>
            ${(data.web || []).map((site) => `
              <a href="${esc(site.url)}" target="_blank" rel="noopener" style="display:block;padding:10px 0;border-bottom:1px solid var(--line)">
                <strong style="color:var(--ink)">${esc(site.title || site.domain)}</strong>
                <div class="muted" style="font-size:13px">${esc(site.domain)}</div>
                ${site.description ? `<div class="soft" style="font-size:13px">${esc(site.description)}</div>` : ''}
              </a>`).join('')}
          </div>`
        : webSearches.length ? `
          <div class="card" style="margin-bottom:18px">
            <h2>Find this picture on the web</h2>
            <p class="soft" style="margin-top:0">No matches came back here, so open a reverse search yourself.</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              ${webSearches.map(([label, href]) => `<a class="btn" href="${href}" target="_blank" rel="noopener">${esc(label)}</a>`).join('')}
            </div>
          </div>` : ''}
        ${state.pins.length
          ? `<h2 style="font-family:var(--font-display);font-size:19px;margin:0 0 10px">In Hi Photos</h2>
             <div class="masonry">${(() => { eagerCount = 0; return state.pins.map(pinCard).join(''); })()}</div>`
          : `<div class="empty"><strong>No similar pins here</strong>Try the web search above.</div>`}`);
      bind();
      $('#clearVisual')?.addEventListener('click', () => go('/explore'));
    } catch (err) {
      // Searching costs upstream requests, so it needs an account.
      if (/sign in/i.test(err.message || '')) {
        toast('Sign in to search by image', true);
        go('/login');
        return;
      }
      toast(err.message, true);
    }
  });

  // No interception here: the button is a link to /hi-photos.apk, so it always
  // downloads the real APK. (Hijacking it for the PWA prompt made it look like
  // it just opened an install dialog.)
  $('#installBtn')?.addEventListener('click', () => {
    toast('Downloading the Android app');
  });

  $('#iosBtn')?.addEventListener('click', () => {
    const hint = $('#iosHint');
    if (hint) hint.hidden = !hint.hidden;
  });

  mountShowcase();

  const searchForm = $('#searchForm');
  if (searchForm) {
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = $('#searchInput').value.trim();
      go('/explore' + (q ? '?q=' + encodeURIComponent(q) : ''));
    });
  }

  document.querySelectorAll('.chip[data-q]').forEach((chip) => {
    chip.addEventListener('click', () => go('/explore?q=' + encodeURIComponent(chip.dataset.q)));
  });

  const logout = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    state.me = null;
    go('/');
  };
  $('#logoutBtn')?.addEventListener('click', logout);
  $('#logoutBtn2')?.addEventListener('click', logout);

  const authForm = $('#authForm');
  authForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const mode = authForm.dataset.mode;
    const username = $('#authUser').value.trim();
    const password = $('#authPass').value;
    const displayName = $('#authName')?.value.trim();
    const btn = authForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    try {
      const data = await api(`/api/auth/${mode === 'login' ? 'login' : 'signup'}`, {
        method: 'POST',
        body: { username, password, displayName },
      });
      state.me = data.user;
      applyTheme();
      toast(mode === 'login' ? 'Welcome back' : 'Welcome to Hi Photos');
      go('/');
    } catch (err) {
      toast(err.message, true);
      btn.disabled = false;
    }
  });

  // Firebase signs the user in on the client, then the worker verifies the
  // ID token before creating a session. The SDK is imported on demand so the
  // rest of the app still runs if it cannot load.
  $('#googleBtn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const [{ initializeApp }, authMod] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'),
      ]);
      const app = initializeApp({
        // Hi Photos' own Firebase project (xoxo-agent was another app's).
        apiKey: 'AIzaSyB43o-l_56M_pwSRryNh4Hg7_wd9PBQoUc',
        authDomain: 'hi-photos-9cc3d.firebaseapp.com',
        projectId: 'hi-photos-9cc3d',
        storageBucket: 'hi-photos-9cc3d.firebasestorage.app',
        messagingSenderId: '461695541613',
        appId: '1:461695541613:web:b25612d01a4fe79b3b3a64',
        measurementId: 'G-WMJY65TWHM',
      });
      const auth = authMod.getAuth(app);
      const provider = new authMod.GoogleAuthProvider();
      const cred = await authMod.signInWithPopup(auth, provider);
      const idToken = await cred.user.getIdToken();
      const data = await api('/api/auth/google', { method: 'POST', body: { idToken } });
      state.me = data.user;
      applyTheme();
      toast('Signed in as ' + data.user.displayName);
      go('/');
    } catch (err) {
      toast(err.message || 'Google sign-in failed', true);
      btn.disabled = false;
    }
  });

  $('#newBoardBtn')?.addEventListener('click', () => openBoardSheet());
  $('#newAlbumBtn')?.addEventListener('click', () => openAlbumSheet());
  $('#exportAlbum')?.addEventListener('click', () => {
    // A self-contained printable page: the album with its pins, styled with
    // the app's paper palette, so it saves as a PDF or shares as one file.
    const id = parseRoute().parts[1];
    api('/api/albums/' + id).then((d) => {
      const page = `<!doctype html><html><head><meta charset="utf-8" />
        <title>${esc(d.album.name)} · Hi Photos</title>
        <style>
          body { background:#faf8f3; color:#122040; font-family: Georgia, 'Times New Roman', serif; margin:0; padding:48px; }
          h1 { font-size:44px; margin:0 0 6px; letter-spacing:-.02em }
          .sub { color:#8a97b5; font-family: system-ui, sans-serif; font-size:13px; letter-spacing:.14em; text-transform:uppercase }
          .desc { color:#3c4a68; margin:10px 0 30px; max-width:60ch }
          .grid { columns: 3; column-gap: 14px }
          figure { break-inside: avoid; margin: 0 0 14px; border-radius: 10px; overflow: hidden; border:1px solid #e3ddcf; background:#fff }
          img { width:100%; display:block }
          figcaption { font-family: system-ui, sans-serif; font-size:11px; color:#3c4a68; padding:6px 8px }
          footer { margin-top:34px; border-top:1px solid #e3ddcf; padding-top:12px; color:#8a97b5; font-family: system-ui, sans-serif; font-size:12px }
          @media print { body { padding: 12mm } .grid { columns: 2 } }
        </style></head><body>
        <h1>${esc(d.album.name)}</h1>
        <div class="sub">${d.pins.length} pictures · Hi Photos</div>
        ${d.album.description ? `<p class="desc">${esc(d.album.description)}</p>` : ''}
        <div class="grid">
          ${d.pins.map((pin) => `<figure><img src="${esc(pin.image)}" alt="" />${pin.title ? `<figcaption>${esc(pin.title)}</figcaption>` : ''}</figure>`).join('')}
        </div>
        <footer>hiphotos.brokenvzn.de5.net · exported ${new Date().toLocaleDateString()}</footer>
        </body></html>`;
      const blob = new Blob([page], { type: 'text/html' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${String(d.album.name).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-album.html`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('Album exported. Open it and print to PDF.');
    }).catch((e) => toast(e.message, true));
  });

  $('#deleteAlbum')?.addEventListener('click', async () => {
    if (!confirm('Delete this album? The pins stay.')) return;
    await api('/api/albums/' + parseRoute().parts[1], { method: 'DELETE' }).catch((e) => toast(e.message, true));
    go('/albums');
  });
  document.querySelectorAll('[data-rm-album]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api(`/api/albums/${btn.dataset.rmAlbum}/pins/${btn.dataset.rmPin}`, { method: 'DELETE' });
        render();
      } catch (e) { toast(e.message, true); }
    });
  });
  $('#savePinBtn')?.addEventListener('click', (e) => openSaveSheet(e.currentTarget.dataset.id));
  $('#albumPinBtn')?.addEventListener('click', (e) => openAlbumSheet(e.currentTarget.dataset.id));
  $('#copyPinLink')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      toast('Link copied');
    } catch {
      toast('Could not copy', true);
    }
  });

  const similarHost = $('#similarPins');
  if (similarHost) {
    const pinId = location.hash.split('/')[2] || '';
    api('/api/pins/' + pinId + '/similar')
      .then((d) => {
        const rows = d.similar || [];
        similarHost.innerHTML = rows.length
          ? rows.map((r) => `
              <a class="explore-item" href="#/pin/${esc(r.id)}" title="${esc(r.title || '')}">
                <img src="${esc(r.image)}" alt="${esc(r.title || '')}" loading="lazy" />
                ${r.title ? `<span>${esc(r.title)}</span>` : ''}
              </a>`).join('')
          : '<span class="muted">Nothing similar yet.</span>';
      })
      .catch(() => { similarHost.innerHTML = '<span class="muted">Could not load.</span>'; });
  }

  $('#pinBack')?.addEventListener('click', () => (history.length > 1 ? history.back() : go('/')));
  $('#commentsJump')?.addEventListener('click', () => $('#comments')?.scrollIntoView({ behavior: 'smooth' }));

  const commentList = $('#commentList');
  if (commentList) {
    const pinId = location.hash.split('/')[2] || '';
    const paint = (rows) => {
      $('#commentCount').textContent = rows.length ? String(rows.length) : '';
      commentList.innerHTML = rows.length
        ? rows.map((c) => `<div style="padding:8px 0;border-bottom:1px solid var(--line)">
            <strong style="color:var(--ink)">${esc(c.authorName)}</strong>
            <span class="muted" style="font-size:12px"> · ${timeAgo(c.at)}</span>
            <div>${esc(c.text)}</div>
          </div>`).join('')
        : '<span>No comments yet. Be the first.</span>';
    };
    api('/api/pins/' + pinId + '/comments').then((d) => paint(d.comments || [])).catch(() => paint([]));
    $('#commentForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = $('#commentInput');
      const text = input.value.trim();
      if (!text) return;
      input.value = '';
      try {
        await api('/api/pins/' + pinId + '/comments', { method: 'POST', body: { text } });
        const d = await api('/api/pins/' + pinId + '/comments');
        paint(d.comments || []);
      } catch (err) {
        toast(err.message, true);
      }
    });
  }

  document.querySelectorAll('[data-like]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!state.me) return go('/login');
      try {
        const r = await api(`/api/pins/${btn.dataset.like}/like`, { method: 'POST' });
        btn.classList.toggle('on', r.liked);
        const count = btn.querySelector('span');
        if (count) count.textContent = r.likes || '';
        toast(r.liked ? 'Liked' : 'Unliked');
      } catch (e) { toast(e.message, true); }
    });
  });

  document.querySelectorAll('[data-del-pin]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Delete this pin?')) return;
      try {
        await api('/api/pins/' + btn.dataset.delPin, { method: 'DELETE' });
        toast('Pin deleted');
        go('/');
      } catch (e) {
        toast(e.message, true);
      }
    });
  });

  document.querySelectorAll('[data-open-conv]').forEach((btn) => {
    btn.addEventListener('click', () => go('/chat/' + btn.dataset.openConv));
  });
  const threadBody = $('#threadBody');
  if (threadBody) threadBody.scrollTop = threadBody.scrollHeight;

  $('#sendForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#msgInput');
    const text = input.value.trim();
    if (!text) return;
    const convId = parseRoute().parts[1];
    input.value = '';
    try {
      await api('/api/chat/' + convId, { method: 'POST', body: { text } });
      render();
    } catch (err) {
      toast(err.message, true);
      input.value = text;
    }
  });

  const categoryRows = $('#categoryRows');
  if (categoryRows) {
    api('/api/categories')
      .then((d) => {
        const categories = (d.categories || []).filter((c) => c.pins && c.pins.length);
        categoryRows.innerHTML = categories.map((c) => `
          <section class="cat-row">
            <div class="cat-head">
              <h2>${esc(c.name)}</h2>
              <a href="#/explore?q=${encodeURIComponent(c.name)}">See all</a>
            </div>
            <div class="cat-scroll">
              ${c.pins.map((p) => `
                <a class="cat-item" href="#/pin/${esc(p.id)}" title="${esc(p.title || c.name)}">
                  <img src="${esc(p.image)}" alt="${esc(p.title || c.name)}" loading="lazy" />
                </a>`).join('')}
            </div>
          </section>`).join('');
      })
      .catch(() => { categoryRows.innerHTML = ''; });
  }

  document.querySelectorAll('[data-profile-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const who = parseRoute().parts[1] || '';
      go(`/u/${who}?tab=${btn.dataset.profileTab}`);
    });
  });

  const profileBoards = $('#profileBoards');
  if (profileBoards) {
    const who = parseRoute().parts[1] || '';
    api('/api/boards?user=' + encodeURIComponent(who))
      .then((d) => {
        const boards = d.boards || [];
        profileBoards.innerHTML = boards.length
          ? `<div class="grid-cards">${boards.map((b) => `
              <a class="card" href="#/board/${esc(b.id)}" style="display:block">
                <h3>${esc(b.name)}</h3>
                <p class="muted" style="margin:0;font-size:13px">${b.pinCount} pin${b.pinCount === 1 ? '' : 's'}</p>
              </a>`).join('')}</div>`
          : `<div class="empty"><strong>No boards yet</strong></div>`;
      })
      .catch(() => { profileBoards.innerHTML = `<div class="empty">Could not load boards.</div>`; });
  }

  $('#followBtn')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const following = btn.dataset.following === '1';
    btn.disabled = true;
    try {
      const r = await api(`/api/users/${btn.dataset.user}/follow`, { method: following ? 'DELETE' : 'POST' });
      btn.dataset.following = r.following ? '1' : '0';
      btn.innerHTML = r.following ? icon('check', 16) + ' Following' : icon('plus', 16) + ' Follow';
      btn.classList.toggle('primary', !r.following);
      const count = $('#followerCount');
      if (count) count.innerHTML = `<b>${r.followers}</b> followers`;
      toast(r.following ? 'Following' : 'Unfollowed');
    } catch (err) {
      toast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  document.querySelectorAll('[data-message]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        const r = await api('/api/chat/start', { method: 'POST', body: { username: btn.dataset.message } });
        go('/chat/' + r.conversation.id);
      } catch (e) {
        toast(e.message, true);
      }
    });
  });

  document.querySelectorAll('[data-admin]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api('/api/admin/user', { method: 'POST', body: { username: btn.dataset.admin, action: btn.dataset.action } });
        toast('Updated ' + btn.dataset.admin);
        render();
      } catch (e) {
        toast(e.message, true);
      }
    });
  });

  const profileForm = $('#profileForm');
  profileForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await api('/api/me', {
        method: 'PATCH',
        body: { displayName: $('#setName').value, bio: $('#setBio').value, avatarColor: $('#setColor').value },
      });
      state.me = r.user;
      toast('Profile saved');
      render();
    } catch (err) {
      toast(err.message, true);
    }
  });

  document.querySelectorAll('#themeChips .chip').forEach((chip) => {
    chip.addEventListener('click', async () => {
      const theme = chip.dataset.theme;
      localStorage.setItem('hi_theme', theme);
      if (state.me) {
        const r = await api('/api/me', { method: 'PATCH', body: { settings: { theme } } }).catch(() => null);
        if (r) state.me = r.user;
      }
      applyTheme();
      render();
    });
  });

  const renderAgentKeys = (keys) => {
    const host = $('#agentKeyList');
    if (!host) return;
    host.innerHTML = keys.length
      ? keys.map((k) => `<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line)">
          <span><strong style="color:var(--ink)">${esc(k.label)}</strong> <span class="muted">${esc(k.prefix)}…</span></span>
          <button class="btn small ghost" data-revoke-key="${esc(k.id)}">Revoke</button>
        </div>`).join('')
      : '<span>No keys yet.</span>';
    host.querySelectorAll('[data-revoke-key]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api('/api/me/agent-keys/' + btn.dataset.revokeKey, { method: 'DELETE' });
          const d = await api('/api/me/agent-keys');
          renderAgentKeys(d.keys || []);
        } catch (e) { toast(e.message, true); }
      });
    });
  };

  if ($('#agentKeyList')) {
    api('/api/me/agent-keys').then((d) => renderAgentKeys(d.keys || [])).catch(() => {});
    $('#agentKeyForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = await api('/api/me/agent-keys', { method: 'POST', body: { label: $('#agentKeyLabel').value } });
        $('#agentKeyLabel').value = '';
        $('#newAgentKey').innerHTML = `<div class="notice" style="margin-top:12px">
          Copy this now, it will not be shown again:<br />
          <code style="word-break:break-all;font-size:13px">${esc(d.key)}</code>
        </div>`;
        const list = await api('/api/me/agent-keys');
        renderAgentKeys(list.keys || []);
      } catch (err) { toast(err.message, true); }
    });
  }

  $('#importForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    btn.textContent = 'Importing…';
    try {
      const d = await api('/api/import/pinterest', { method: 'POST', body: { url: $('#importUrl').value } });
      toast(`Imported ${d.album.pinCount} pins into “${d.album.name}”`);
      go('/album/' + d.album.id);
    } catch (err) {
      toast(err.message, true);
      btn.disabled = false;
      btn.textContent = 'Import';
    }
  });

  $('#avatarFile')?.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) return toast('Image too large (max 4 MB)', true);
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    try {
      const r = await api('/api/me/avatar', { method: 'POST', body: { image: dataUrl } });
      state.me = r.user;
      toast('Picture updated');
      render();
    } catch (err) {
      toast(err.message, true);
    }
  });

  $('#saveNotify')?.addEventListener('click', async () => {
    try {
      const r = await api('/api/me', {
        method: 'PATCH',
        body: { settings: { notify: { follows: $('#notifyFollows').checked, messages: $('#notifyMessages').checked } } },
      });
      state.me = r.user;
      toast('Saved');
    } catch (err) {
      toast(err.message, true);
    }
  });

  $('#deleteAccount')?.addEventListener('click', async () => {
    if (!confirm('Delete your account and everything in it?')) return;
    try {
      await api('/api/me', { method: 'DELETE' });
      state.me = null;
      toast('Account deleted');
      go('/');
    } catch (err) {
      toast(err.message, true);
    }
  });

  const passwordForm = $('#passwordForm');
  passwordForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/me/password', { method: 'POST', body: { current: $('#pwCurrent').value, next: $('#pwNext').value } });
      toast('Password changed');
      passwordForm.reset();
    } catch (err) {
      toast(err.message, true);
    }
  });

  $('#pinFile')?.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) return toast('Image too large (max 4 MB)', true);
    const edited = await openEditor(file);
    if (!edited) return;
    state.pinDraft = edited;
    // Show what will actually be posted.
    let preview = $('#pinPreview');
    if (!preview) {
      preview = document.createElement('div');
      preview.id = 'pinPreview';
      preview.style.cssText = 'margin:0 0 14px;display:flex;gap:12px;align-items:center';
      $('#pinFile')?.closest('form')?.prepend(preview);
    }
    preview.innerHTML = `<img src="${edited.dataUrl}" alt="" style="width:96px;height:96px;object-fit:cover;border-radius:12px;border:1px solid var(--line)" />
      <span class="soft" style="font-size:13.5px">Ready to post. Tap the picture to edit again.</span>`;
    preview.querySelector('img').addEventListener('click', async () => {
      const again = await openEditor(file);
      if (again) {
        state.pinDraft = again;
        preview.querySelector('img').src = again.dataUrl;
      }
    });
    toast('Picture ready');
  });

  const pinForm = $('#pinForm');
  pinForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fileInput = $('#pinFile');
    let image = '';
    let color = '';
    if (state.pinDraft) {
      image = state.pinDraft.dataUrl;
      color = state.pinDraft.color;
    } else if (fileInput.files && fileInput.files[0]) {
      const file = fileInput.files[0];
      if (file.size > 4 * 1024 * 1024) return toast('Image too large (max 4 MB)', true);
      const edited = await openEditor(file);
      if (!edited) return;
      image = edited.dataUrl;
      color = edited.color;
    }
    const imageUrl = $('#pinImageUrl').value.trim();
    if (!image && !imageUrl) return toast('Add a picture or an image URL', true);

    try {
      const r = await api('/api/pins', {
        method: 'POST',
        body: {
          title: $('#pinTitle').value.trim(),
          description: $('#pinDesc').value.trim(),
          image,
          color,
          imageUrl,
          link: $('#pinLink').value.trim(),
        },
      });
      const boardId = $('#pinBoard')?.value;
      if (boardId) await api(`/api/pins/${r.pin.id}/save`, { method: 'POST', body: { boardId } }).catch(() => {});
      toast('Pin published');
      go('/pin/' + r.pin.id);
    } catch (err) {
      toast(err.message, true);
    }
  });
}

/* ----------------------------------------------------------------- showcase */

/*
 * Two small pieces of life on the landing page, both fed by the real feed:
 *
 *  - a book whose cover opens and whose pages turn, showing a different picture
 *    each time (it is the app's own content, not stock art);
 *  - an album stack, where pictures sit on top of each other like prints in a
 *    sleeve, fanned out just enough that you can see there is more underneath.
 *
 * The pictures are fetched once; if the feed is empty the pieces simply keep
 * their paper placeholders, so the page never breaks.
 */
let showcaseTimer = null;

async function mountShowcase() {
  const book = $('#landingBook');
  const stack = $('#landingStack');
  if (!book && !stack) return;

  // One timer at a time, even after several renders.
  if (showcaseTimer) {
    clearInterval(showcaseTimer);
    showcaseTimer = null;
  }

  let pictures = [];
  try {
    const data = await api('/api/pins');
    pictures = (data.pins || []).map((p) => p.image).filter(Boolean);
  } catch {
    pictures = [];
  }

  // Only keep the ones that actually load: a dead URL showed as the browser's
  // broken-image glyph inside the preview card, which looks worse than nothing.
  const loads = (src) => new Promise((resolve) => {
    const probe = new Image();
    probe.onload = () => resolve(src);
    probe.onerror = () => resolve('');
    probe.src = src;
  });
  pictures = (await Promise.all(pictures.map(loads))).filter(Boolean).slice(0, 8);
  if (!pictures.length) return;

  if (book) {
    const pages = [...book.querySelectorAll('[data-page]')];
    pages.forEach((page, i) => {
      const img = page.querySelector('img');
      if (img) img.src = pictures[i % pictures.length];
    });

    let turn = 0;
    showcaseTimer = setInterval(() => {
      // Open the cover for the first few turns, then keep turning the pages.
      turn += 1;
      book.classList.add('open');
      pages.forEach((page, i) => {
        const isNext = i === turn % pages.length;
        page.classList.toggle('turning', isNext);
        if (isNext) {
          const img = page.querySelector('img');
          const next = pictures[(turn + i + 1) % pictures.length];
          setTimeout(() => {
            if (img) img.src = next;
            page.classList.remove('turning');
          }, 700);
        }
      });
    }, 2400);
  }

  // The app preview: the same pictures, so it shows the product instead of
  // nine empty grey boxes, which read as a broken card.
  document.querySelectorAll('[data-shot]').forEach((img, i) => {
    img.src = pictures[i % pictures.length];
  });

  if (stack) {
    stack.innerHTML = pictures
      .slice(0, 5)
      .map((src, i) => `<img src="${esc(src)}" alt="" style="--i:${i}" loading="lazy" />`)
      .join('');
  }
}

/* -------------------------------------------------------------------- editor */

/**
 * Edit a picture before it is posted.
 *
 * Canvas-based, so it works on the phone and in the browser with no library:
 * rotate, crop to a ratio, and adjust brightness, contrast and saturation, plus
 * a few one-tap looks. Returns the edited image as a data URL together with its
 * average colour, which is what makes the picture findable by visual search
 * later. Resolves null when the user cancels.
 */
function openEditor(file) {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.src = objectUrl;

    img.onload = () => {
      const state2 = { rotate: 0, ratio: 'original', brightness: 100, contrast: 100, saturation: 100, look: 'none' };
      const LOOKS = {
        none: 'none',
        warm: 'sepia(0.25) saturate(1.2)',
        cool: 'hue-rotate(-12deg) saturate(1.05)',
        mono: 'grayscale(1) contrast(1.05)',
        vivid: 'saturate(1.5) contrast(1.08)',
        soft: 'brightness(1.06) saturate(0.92) blur(0.4px)',
        noir: 'grayscale(1) contrast(1.35) brightness(0.95)',
      };
      const RATIOS = { original: null, '1:1': 1, '4:5': 0.8, '9:16': 9 / 16, '16:9': 16 / 9, '3:2': 1.5 };

      const wrap = openSheet(`
        <h2>Edit picture</h2>
        <p class="muted" style="margin-top:0">Crop, rotate and tune it. What you see is what gets posted.</p>
        <div style="display:grid;place-items:center;background:var(--paper-2);border-radius:14px;padding:10px;margin-bottom:14px">
          <canvas id="edCanvas" style="max-width:100%;max-height:46dvh;border-radius:8px"></canvas>
        </div>
        <div class="chips" id="ratioChips">
          ${Object.keys(RATIOS).map((r) => `<button type="button" class="chip ${r === 'original' ? 'active' : ''}" data-ratio="${r}">${r}</button>`).join('')}
        </div>
        <div class="chips" id="lookChips">
          ${Object.keys(LOOKS).map((l) => `<button type="button" class="chip ${l === 'none' ? 'active' : ''}" data-look="${l}">${l}</button>`).join('')}
        </div>
        <label class="field"><span>Brightness <b id="vB">100</b></span><input type="range" min="50" max="150" value="100" id="rB" style="width:100%" /></label>
        <label class="field"><span>Contrast <b id="vC">100</b></span><input type="range" min="50" max="150" value="100" id="rC" style="width:100%" /></label>
        <label class="field"><span>Saturation <b id="vS">100</b></span><input type="range" min="0" max="200" value="100" id="rS" style="width:100%" /></label>
        <div class="row" style="margin-bottom:14px">
          <button class="btn" type="button" id="edRotate">Rotate 90°</button>
          <button class="btn" type="button" id="edReset">Reset</button>
        </div>
        <div class="sheet-actions">
          <button class="btn ghost" type="button" id="edCancel">Cancel</button>
          <button class="btn primary" type="button" id="edUse">Use picture</button>
        </div>`);

      const canvas = document.getElementById('edCanvas');
      const ctx = canvas.getContext('2d');

      const draw = () => {
        const upright = state2.rotate % 180 !== 0;
        const srcW = upright ? img.height : img.width;
        const srcH = upright ? img.width : img.height;

        // Crop to the chosen ratio, centred, without upscaling beyond source.
        const want = RATIOS[state2.ratio];
        let cw = srcW;
        let ch = srcH;
        if (want) {
          if (srcW / srcH > want) {
            cw = srcH * want;
          } else {
            ch = srcW / want;
          }
        }
        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(cw, ch));
        canvas.width = Math.round(cw * scale);
        canvas.height = Math.round(ch * scale);

        ctx.save();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.filter = [
          `brightness(${state2.brightness}%)`,
          `contrast(${state2.contrast}%)`,
          `saturate(${state2.saturation}%)`,
          LOOKS[state2.look] === 'none' ? '' : LOOKS[state2.look],
        ].filter(Boolean).join(' ');
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((state2.rotate * Math.PI) / 180);
        ctx.drawImage(
          img,
          (img.width - cw) / 2, (img.height - ch) / 2, cw, ch,
          -(upright ? canvas.height : canvas.width) / 2,
          -(upright ? canvas.width : canvas.height) / 2,
          upright ? canvas.height : canvas.width,
          upright ? canvas.width : canvas.height,
        );
        ctx.restore();
      };

      draw();

      wrap.querySelectorAll('[data-ratio]').forEach((chip) => chip.addEventListener('click', () => {
        state2.ratio = chip.dataset.ratio;
        wrap.querySelectorAll('[data-ratio]').forEach((c) => c.classList.toggle('active', c === chip));
        draw();
      }));

      wrap.querySelectorAll('[data-look]').forEach((chip) => chip.addEventListener('click', () => {
        state2.look = chip.dataset.look;
        wrap.querySelectorAll('[data-look]').forEach((c) => c.classList.toggle('active', c === chip));
        draw();
      }));

      for (const [id, key] of [['rB', 'brightness'], ['rC', 'contrast'], ['rS', 'saturation']]) {
        document.getElementById(id).addEventListener('input', (e) => {
          state2[key] = Number(e.target.value);
          document.getElementById('v' + id[1]).textContent = e.target.value;
          draw();
        });
      }

      document.getElementById('edRotate').addEventListener('click', () => {
        state2.rotate = (state2.rotate + 90) % 360;
        draw();
      });

      document.getElementById('edReset').addEventListener('click', () => {
        Object.assign(state2, { rotate: 0, ratio: 'original', brightness: 100, contrast: 100, saturation: 100, look: 'none' });
        document.getElementById('rB').value = 100;
        document.getElementById('rC').value = 100;
        document.getElementById('rS').value = 100;
        draw();
      });

      document.getElementById('edCancel').addEventListener('click', () => {
        closeSheet();
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      });

      document.getElementById('edUse').addEventListener('click', () => {
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);

        // Average colour of the result, used by visual search.
        const small = document.createElement('canvas');
        small.width = 24;
        small.height = 24;
        const sctx = small.getContext('2d');
        sctx.drawImage(canvas, 0, 0, 24, 24);
        const { data } = sctx.getImageData(0, 0, 24, 24);
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          n += 1;
        }
        const hx = (v) => Math.round(v / Math.max(1, n)).toString(16).padStart(2, '0');
        const color = '#' + hx(r) + hx(g) + hx(b);

        state.pinDraft = { dataUrl, color };
        closeSheet();
        URL.revokeObjectURL(objectUrl);
        resolve(state.pinDraft);
      });
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      toast('That file is not a picture I can read', true);
      resolve(null);
    };
  });
}

/* ----------------------------------------------------------- command palette */

/*
 * Ctrl/Cmd+K: jump anywhere, or run an action, without hunting for a button.
 *
 * The list is built from the routes plus a few actions, filtered as you type,
 * and arrow keys and Enter work, so it is usable without a mouse.
 */
const PALETTE_ITEMS = [
  { label: 'Home', hint: 'Feed', run: () => go('/') },
  { label: 'Explore', hint: 'Browse and search', run: () => go('/explore') },
  { label: 'Reels', hint: 'Clips and pictures', run: () => go('/reels') },
  { label: 'Messages', hint: 'Chats', run: () => go('/chat') },
  { label: 'Boards', hint: 'Your collections', run: () => go('/boards') },
  { label: 'Albums', hint: 'Curated galleries', run: () => go('/albums') },
  { label: 'New pin', hint: 'Upload a picture', run: () => go('/new') },
  { label: 'Settings', hint: 'Profile, theme, keys', run: () => go('/settings') },
  { label: 'Your profile', hint: 'Your pins', run: () => go(state.me ? '/u/' + state.me.username : '/login') },
  { label: 'Toggle theme', hint: 'Light / dark', run: () => document.getElementById('themeToggle')?.click() },
  { label: 'Log out', hint: 'End this session', run: () => document.getElementById('logoutBtn')?.click() },
];

function openPalette() {
  if (document.getElementById('paletteWrap')) return;
  const wrap = document.createElement('div');
  wrap.className = 'sheet-backdrop';
  wrap.id = 'paletteWrap';
  wrap.innerHTML = `
    <div class="sheet" style="padding:0;overflow:hidden;max-width:520px" role="dialog" aria-modal="true" aria-label="Command palette">
      <input id="paletteInput" class="palette-input" placeholder="Search or jump to…" autocomplete="off" />
      <div id="paletteList" class="palette-list"></div>
    </div>`;
  document.body.appendChild(wrap);
  wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });

  const input = document.getElementById('paletteInput');
  const list = document.getElementById('paletteList');
  let active = 0;
  let items = PALETTE_ITEMS;

  const paint = () => {
    list.innerHTML = items.length
      ? items.map((it, i) => `<button class="palette-item ${i === active ? 'active' : ''}" data-i="${i}">
          <span>${esc(it.label)}</span><small>${esc(it.hint || '')}</small>
        </button>`).join('')
      : '<div style="padding:14px" class="muted">Nothing matches.</div>';
    list.querySelectorAll('[data-i]').forEach((btn) => {
      btn.addEventListener('click', () => {
        wrap.remove();
        items[Number(btn.dataset.i)].run();
      });
    });
  };

  input.addEventListener('input', () => {
    const q = input.value.toLowerCase().trim();
    items = PALETTE_ITEMS.filter((it) => !q || (it.label + ' ' + (it.hint || '')).toLowerCase().includes(q));
    active = 0;
    paint();
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { active = Math.min(active + 1, items.length - 1); paint(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { active = Math.max(active - 1, 0); paint(); e.preventDefault(); }
    else if (e.key === 'Enter' && items[active]) { wrap.remove(); items[active].run(); }
    else if (e.key === 'Escape') wrap.remove();
  });

  paint();
  input.focus();
}

/* -------------------------------------------------------------------- sheets */

function closeSheet() {
  document.querySelector('.sheet-backdrop')?.remove();
}

function openSheet(inner) {
  closeSheet();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-backdrop';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${inner}</div>`;
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) closeSheet();
  });
  document.body.appendChild(wrap);
  return wrap;
}

function openBoardSheet() {
  openSheet(`
    <h2>New board</h2>
    <p class="muted" style="margin-top:0">A name and, if you like, what it is for.</p>
    <form id="boardForm">
      <label class="field"><span>Name</span><input class="input" id="boardName" placeholder="e.g. Quiet interiors" required /></label>
      <label class="field"><span>Description</span><input class="input" id="boardDesc" placeholder="Optional" /></label>
      <label style="display:flex;gap:8px;align-items:center;margin-bottom:14px;font-weight:700;color:var(--ink-soft)">
        <input type="checkbox" id="boardPrivate" /> Private board
      </label>
      <div class="sheet-actions">
        <button class="btn ghost" type="button" id="cancelBoard">Cancel</button>
        <button class="btn primary" type="submit">Create</button>
      </div>
    </form>`);
  document.getElementById('cancelBoard').addEventListener('click', closeSheet);
  document.getElementById('boardForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/boards', {
        method: 'POST',
        body: { name: document.getElementById('boardName').value, description: document.getElementById('boardDesc').value, private: document.getElementById('boardPrivate').checked },
      });
      closeSheet();
      toast('Board created');
      render();
    } catch (err) {
      toast(err.message, true);
    }
  });
}

function openAlbumSheet(pinId) {
  openSheet(`
    <h2>${pinId ? 'Add to album' : 'New album'}</h2>
    <p class="muted" style="margin-top:0">${pinId ? 'Pick an album, or make one.' : 'Albums are your hand-picked collections.'}</p>
    <div id="albumChoices" style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px"><span class="muted">Loading…</span></div>
    <form id="albumForm">
      <label class="field"><span>Name</span><input class="input" id="albumName" placeholder="e.g. Night city" required /></label>
      <div class="sheet-actions">
        <button class="btn ghost" type="button" id="cancelAlbum">Close</button>
        <button class="btn primary" type="submit">Create album</button>
      </div>
    </form>`);

  document.getElementById('cancelAlbum').addEventListener('click', closeSheet);

  api('/api/albums')
    .then((d) => {
      const albums = d.albums || [];
      const host = document.getElementById('albumChoices');
      if (!host) return;
      host.innerHTML = albums.length
        ? albums.map((a) => `<button class="btn" style="justify-content:space-between" data-album="${esc(a.id)}">
            <span>${esc(a.name)}</span><span class="muted">${a.pinCount}</span></button>`).join('')
        : '<span class="muted">No albums yet.</span>';
      host.querySelectorAll('[data-album]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await api(`/api/albums/${btn.dataset.album}/pins`, { method: 'POST', body: { pinId } });
            closeSheet();
            toast('Added to album');
          } catch (e) { toast(e.message, true); }
        });
      });
    })
    .catch(() => {});

  document.getElementById('albumForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const r = await api('/api/albums', { method: 'POST', body: { name: document.getElementById('albumName').value } });
      if (pinId) await api(`/api/albums/${r.album.id}/pins`, { method: 'POST', body: { pinId } });
      closeSheet();
      toast('Album created');
    } catch (err) {
      toast(err.message, true);
    }
  });
}

async function openSaveSheet(pinId) {
  const boards = await api('/api/boards').then((d) => d.boards).catch(() => []);
  if (!boards.length) {
    openBoardSheet();
    return;
  }
  openSheet(`
    <h2>Save to</h2>
    <p class="muted" style="margin-top:0">Pick a board.</p>
    <div style="display:flex;flex-direction:column;gap:8px">
      ${boards.map((b) => `<button class="btn" style="justify-content:space-between" data-save-board="${esc(b.id)}">
        <span>${esc(b.name)}</span><span class="muted">${b.pinCount}</span></button>`).join('')}
    </div>
    <div class="sheet-actions"><button class="btn ghost" id="closeSave">Close</button></div>`);
  document.getElementById('closeSave').addEventListener('click', closeSheet);
  document.querySelectorAll('[data-save-board]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await api(`/api/pins/${pinId}/save`, { method: 'POST', body: { boardId: btn.dataset.saveBoard } });
        closeSheet();
        toast('Saved');
      } catch (e) {
        toast(e.message, true);
      }
    });
  });
}

/* --------------------------------------------------------------------- boot */

async function boot() {
  applyTheme();

  // Keep the install prompt so "Get the app" can use it instead of instructions.
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.installPrompt = e;
  });

  // Offline support: the shell and saved media are cached by sw.js.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  try {
    const data = await api('/api/me');
    state.me = data.user;
  } catch {
    state.me = null;
  }
  applyTheme();

  /*
   * Inside the Android app there is no reason to show the marketing page: the
   * person already installed it. Send them straight to sign in (which links to
   * sign up) unless they have a session.
   */
  const native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  if (native && !state.me && !/^#\/(login|signup)/.test(location.hash)) {
    location.hash = '#/login';
    return;
  }

  await render();
}

window.addEventListener('hashchange', () => render().catch((e) => toast(e.message, true)));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeSheet();
  // Ctrl/Cmd+K opens the palette, and Escape inside it is handled by its input.
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openPalette();
  }
});
boot();
