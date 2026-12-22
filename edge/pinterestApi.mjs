/**
 * Pinterest API client for the worker.
 *
 * Ported from the "Pinterest Scraper" toolkit (search, pins, boards, users,
 * downloads), which drives Pinterest's own web API: warm the cookies, read the
 * csrf token, then call /resource/<Name>/get/ with the headers the site sends.
 *
 * That is why this works where a plain fetch of the search page did not: the
 * search page is client-rendered, while the resource endpoint returns JSON as
 * long as the request looks like the site's own XHR.
 */

const BASE = 'https://www.pinterest.com';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const APP_VERSION = 'd9185c4';
const HANDLERS = {
  search: 'www/search/[q].js',
  pin: 'www/pin/[id].js',
  user: 'www/[username].js',
  board: 'www/[username]/[board].js',
};

// Cookies and csrf survive between requests; the module keeps them in memory and
// the caller can also cache them in KV, since an isolate does not live long.
let boot = { cookie: '', csrf: '', at: 0 };
const BOOT_TTL_MS = 30 * 60 * 1000;

function cookiePairs(setCookies) {
  return setCookies
    .map((c) => String(c).split(';')[0].trim())
    .filter((c) => c.includes('='))
    .join('; ');
}

/** Warm the session: cookies (including csrftoken) from the homepage. */
async function bootstrap(savedCookie = '') {
  if (savedCookie) {
    const csrf = (savedCookie.match(/csrftoken=([^;]+)/) || [])[1] || '';
    if (csrf) return { cookie: savedCookie, csrf };
  }
  if (boot.csrf && Date.now() - boot.at < BOOT_TTL_MS) return boot;

  const res = await fetch(BASE + '/', {
    headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' },
    redirect: 'follow',
    signal: AbortSignal.timeout(15000),
  });

  const setCookies =
    typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie') || ''];
  await res.body?.cancel();

  const cookie = cookiePairs(setCookies);
  const csrf = (cookie.match(/csrftoken=([^;]+)/) || [])[1] || '';
  boot = { cookie, csrf, at: Date.now() };
  return boot;
}

/** Call /resource/<name>/get/ and return the resource_response. */
async function resource(name, options, sourceUrl, handler, session) {
  const { cookie, csrf } = session;
  const payload = JSON.stringify({ options, context: {} });
  const url =
    `${BASE}/resource/${name}/get/` +
    `?source_url=${encodeURIComponent(sourceUrl)}` +
    `&data=${encodeURIComponent(payload)}`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': UA,
      Accept: 'application/json, text/javascript, */*, q=0.01',
      'Accept-Language': 'en-US,en;q=0.9',
      'X-Requested-With': 'XMLHttpRequest',
      'X-APP-VERSION': APP_VERSION,
      'X-Pinterest-AppState': 'active',
      'X-CSRFToken': csrf,
      'X-Pinterest-PWS-Handler': handler,
      Referer: BASE + '/',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    signal: AbortSignal.timeout(20000),
  });

  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${name}: ${text.slice(0, 160)}`);

  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`${name} returned non-JSON: ${text.slice(0, 120)}`);
  }
  const response = data?.resource_response || {};
  if (response.status && response.status !== 'success') {
    throw new Error(`${name} failed: ${response.error?.message || response.message || response.status}`);
  }
  return response;
}

/**
 * Search pins.
 *
 * @returns {Promise<{results: object[], bookmark: string|null}>}
 */
async function searchPins(query, { pageSize = 25, bookmark = null, savedCookie = '' } = {}) {
  const session = await bootstrap(savedCookie);
  const options = {
    query: String(query || ''),
    scope: 'pins',
    page_size: Math.max(1, Math.min(Number(pageSize) || 25, 100)),
    bookmarks: bookmark ? [bookmark] : [],
  };
  const response = await resource(
    'BaseSearchResource',
    options,
    `/search/pins/?q=${encodeURIComponent(String(query || ''))}`,
    HANDLERS.search,
    session,
  );
  const data = response.data || {};
  return {
    results: (data.results || []).filter(Boolean),
    bookmark: response.bookmark || null,
    cookie: session.cookie,
  };
}

/** One pin by id. */
async function pin(id, { savedCookie = '' } = {}) {
  const session = await bootstrap(savedCookie);
  const response = await resource(
    'PinResource',
    { id: String(id), field_set_key: 'detailed' },
    `/pin/${id}/`,
    HANDLERS.pin,
    session,
  );
  return response.data || null;
}

/**
 * A user's boards.
 *
 * Used by the Pinterest import: a board URL only carries the slug, and the
 * board id that BoardFeedResource needs comes from this list.
 */
async function userBoards(username, { pageSize = 50, savedCookie = '' } = {}) {
  const session = await bootstrap(savedCookie);
  const response = await resource(
    'BoardsResource',
    { username: String(username), page_size: pageSize, bookmarks: [] },
    `/${username}/`,
    HANDLERS.user,
    session,
  );
  return Array.isArray(response.data) ? response.data : [];
}

/** Pins on one board, given its numeric id. */
async function boardPins(username, board, boardId, { pageSize = 25, bookmark = null, savedCookie = '' } = {}) {
  const session = await bootstrap(savedCookie);
  const response = await resource(
    'BoardFeedResource',
    { board_id: String(boardId), page_size: pageSize, bookmarks: bookmark ? [bookmark] : [] },
    `/${username}/${board}/`,
    HANDLERS.board,
    session,
  );
  return { results: response.data || [], bookmark: response.bookmark || null };
}

export { searchPins, pin, userBoards, boardPins, bootstrap, resource, HANDLERS, UA };
