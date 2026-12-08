import type { Express, Request, Response } from "express";
import { load } from "cheerio";

const WTR = "https://wtr-lab.com";
const FLICK = "https://www.flickreels.net";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

async function requestText(url: string, init: RequestInit = {}) {
  const extraHeaders = Object.fromEntries(new Headers(init.headers).entries());
  const response = await fetch(url, { ...init, headers: {
    "user-agent": UA, "accept-language": "en-US,en;q=0.9", ...extraHeaders
  }, signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error(`Source returned HTTP ${response.status}`);
  return response.text();
}
async function requestJson(url: string, init: RequestInit = {}) {
  const extraHeaders = Object.fromEntries(new Headers(init.headers).entries());
  const response = await fetch(url, { ...init, headers: {
    "user-agent": UA, "accept": "application/json", "origin": WTR, "referer": WTR + "/en",
    ...extraHeaders
  }, signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error(`Novel service returned HTTP ${response.status}`);
  return response.json() as Promise<any>;
}
function pageProps(html: string) {
  const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!match) throw new Error("Novel catalogue data is not available");
  return JSON.parse(match[1])?.props?.pageProps || {};
}
function clean(value: unknown) {
  return String(value || "").replace(/%\{([^|}]+)\|[^}]+\}/g, "$1").replace(/\s+/g, " ").trim();
}
function status(code: any) { return code === 0 ? "Ongoing" : code === 1 ? "Completed" : code === 2 ? "Hiatus" : "Unknown"; }
function novelCard(item: any) {
  const rawId = item?.raw_id || item?.id;
  const data = item?.data || {};
  return {
    id: String(item?.id || rawId || ""), rawId: rawId || null, slug: item?.slug || null,
    title: clean(data.title || item?.title), author: clean(data.author || item?.author) || "Unknown author",
    cover: data.image || null, description: clean(data.description), rating: item?.rating ?? null,
    views: item?.view_count ?? item?.view ?? null, chapterCount: item?.chapter_count ?? item?.raw_chapter_count ?? 0,
    novelStatus: status(item?.status),
    url: rawId ? `${WTR}/en/novel/${rawId}/${item?.slug || "novel"}` : null
  };
}
function parseNovelTarget(target: string) {
  const raw = String(target || "").trim();
  const m = raw.match(/(?:\/novel\/)?(\d+)(?:\/([^/?#]+))?(?:\/chapter-(\d+))?/i);
  if (m) return { rawId: Number(m[1]), slug: m[2] || "x", chapter: m[3] ? Number(m[3]) : null };
  return { rawId: null, slug: raw.replace(/^\/+|\/+$/g, ""), chapter: null };
}
async function resolveNovel(target: string) {
  const parsed = parseNovelTarget(target);
  if (parsed.rawId) return parsed;
  if (!parsed.slug) throw new Error("A novel ID, slug, or URL is required");
  const found = await requestJson(WTR + "/api/search", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: parsed.slug.replace(/-/g, " ") }) });
  const list = Array.isArray(found?.data) ? found.data : [];
  const item = list.find((x: any) => x.slug === parsed.slug) || list[0];
  if (!item?.raw_id) throw new Error("Novel not found");
  return { rawId: Number(item.raw_id), slug: item.slug || parsed.slug, chapter: parsed.chapter };
}
function safeSourceUrl(input: string, allowed: string[]) {
  const url = new URL(input);
  if (url.protocol !== "https:" || !allowed.some(host => url.hostname === host || url.hostname.endsWith("." + host))) throw new Error("Unsupported source URL");
  return url.toString();
}

export function registerContentSourceRoutes(app: Express) {
  app.get("/api/novels/latest", async (req: Request, res: Response) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const orderBy = String(req.query.orderBy || "update").slice(0, 30);
      const html = await requestText(`${WTR}/en/novel-list?orderBy=${encodeURIComponent(orderBy)}&page=${page}`);
      const props = pageProps(html); const results = (props.series || []).map(novelCard);
      res.json({ status: true, page, orderBy, totalCatalog: props.count ?? null, results });
    } catch (e: any) { res.status(502).json({ status: false, error: e.message || "Could not load novels" }); }
  });
  app.get("/api/novels/ranking", async (req: Request, res: Response) => {
    try {
      const allowed = ["daily", "weekly", "monthly", "all"];
      const type = allowed.includes(String(req.query.type)) ? String(req.query.type) : "daily";
      const page = Math.max(1, Number(req.query.page) || 1);
      const props = pageProps(await requestText(`${WTR}/en/ranking/${type}?page=${page}`));
      res.json({ status: true, type, page, totalCatalog: props.count ?? null, results: (props.list || []).map(novelCard) });
    } catch (e: any) { res.status(502).json({ status: false, error: e.message || "Could not load rankings" }); }
  });
  app.get("/api/novels/search", async (req: Request, res: Response) => {
    try {
      const q = String(req.query.q || "").trim().slice(0, 120);
      if (!q) return res.status(400).json({ status: false, error: "Enter a search term" });
      const data = await requestJson(WTR + "/api/search", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: q }) });
      res.json({ status: true, query: q, results: (Array.isArray(data?.data) ? data.data : []).slice(0, 30).map(novelCard) });
    } catch (e: any) { res.status(502).json({ status: false, error: e.message || "Novel search failed" }); }
  });
  app.get("/api/novels/detail", async (req: Request, res: Response) => {
    try {
      const target = String(req.query.target || "");
      const found = await resolveNovel(target);
      const url = `${WTR}/en/novel/${found.rawId}/${encodeURIComponent(found.slug)}`;
      const html = await requestText(url); const $ = load(html); const props = pageProps(html);
      const serie = props.serie || {}; const sdata = serie.serie_data || {}; const meta = sdata.data || {};
      const rawId = Number(sdata.raw_id || found.rawId); const slug = sdata.slug || found.slug;
      const rawChapters = await requestJson(`${WTR}/api/chapters/${rawId}?start=1&end=100`);
      const chapters = (Array.isArray(rawChapters?.chapters) ? rawChapters.chapters : []).map((ch: any) => ({
        id: ch.id, order: ch.order, title: clean(ch.title || `Chapter ${ch.order}`), locked: Boolean(ch.locked),
        updatedAt: ch.updated_at || null, url: `${WTR}/en/novel/${rawId}/${slug}/chapter-${ch.order}`
      }));
      const genres = [...new Set($('a[href*="genre="]').map((_, el) => $(el).text().trim()).get().filter(Boolean))];
      res.json({ status: true, id: sdata.id || null, rawId, slug, title: clean(meta.title), author: clean(meta.author),
        cover: meta.image || $('meta[property="og:image"]').attr("content") || null,
        synopsis: clean(meta.description || $('meta[name="description"]').attr("content")), novelStatus: status(sdata.status),
        rating: sdata.rating ?? null, genres, totalChapters: sdata.chapter_count || chapters.length, chapters, url });
    } catch (e: any) { res.status(502).json({ status: false, error: e.message || "Could not load novel" }); }
  });
  app.get("/api/novels/read", async (req: Request, res: Response) => {
    try {
      const found = await resolveNovel(String(req.query.target || ""));
      const chapter = Math.max(1, Number(req.query.chapter || found.chapter || 1));
      const detailUrl = `${WTR}/en/novel/${found.rawId}/${encodeURIComponent(found.slug)}`;
      const result = await requestJson(WTR + "/api/reader/get", { method: "POST", headers: { "content-type": "application/json", referer: detailUrl + `/chapter-${chapter}` },
        body: JSON.stringify({ translate: "ai", language: "en", raw_id: found.rawId, chapter_no: chapter }) });
      if (!result?.success) {
        const message = result?.code === "CHAPTER_LOCKED" ? "This chapter is locked by the source." :
          result?.requireTurnstile ? "The source requires a human verification step." : result?.error || "Chapter is unavailable";
        return res.status(403).json({ status: false, error: message });
      }
      if (!result.content_url) return res.status(404).json({ status: false, error: "Chapter content is not available" });
      const payload = await requestJson(new URL(result.content_url, WTR).toString(), { headers: { referer: detailUrl + `/chapter-${chapter}` } });
      const inner = payload?.data?.data || {}; const terms = inner.glossary_data?.terms || [];
      const content = (Array.isArray(inner.body) ? inner.body : []).filter((line: any) => typeof line === "string" && !/^\s*\[(?:part:|image)/i.test(line))
        .map((line: string) => line.replace(/※(\d+)[⛬〓]/g, (full, idx) => terms[Number(idx)]?.[0] ? String(terms[Number(idx)][0]).replace(/_/g, "") : full).replace(/\s+/g, " ").trim()).filter(Boolean);
      res.json({ status: true, rawId: found.rawId, slug: found.slug, chapter, title: clean(result.chapter?.title || inner.title || `Chapter ${chapter}`),
        content: content.join("\n\n"), navigation: { prev: chapter > 1 ? chapter - 1 : null, next: chapter + 1 } });
    } catch (e: any) { res.status(502).json({ status: false, error: e.message || "Could not read chapter" }); }
  });

  app.get("/api/dramas/home", async (_req: Request, res: Response) => {
    try {
      const $ = load(await requestText(FLICK + "/id/"));
      const categories = $('a[href^="/id/classify/"]').map((_, el) => ({ name: $(el).text().trim(), url: new URL($(el).attr("href") || "", FLICK).toString() })).get().filter((x: any) => x.name);
      const dramas = $('a[href*="/id/drama/"],a[href*="/id/play/"]').map((_, el) => ({
        title: $(el).attr("title") || $(el).text().trim(), url: new URL($(el).attr("href") || "", FLICK).toString(),
        cover: $(el).find("img").attr("src") || $(el).find("img").attr("data-src") || null
      })).get().filter((x: any) => x.title && x.url);
      res.json({ status: true, categories, dramas });
    } catch (e: any) { res.status(502).json({ status: false, error: e.message || "Drama catalogue unavailable" }); }
  });
  app.get("/api/dramas/classify", async (req: Request, res: Response) => {
    try {
      const url = safeSourceUrl(String(req.query.url || FLICK + "/id/classify"), ["flickreels.net"]);
      const $ = load(await requestText(url));
      const dramas = $('a[href*="/id/drama/"],a[href*="/id/play/"]').map((_, el) => ({
        title: $(el).attr("title") || $(el).text().trim(), url: new URL($(el).attr("href") || "", FLICK).toString(),
        cover: $(el).find("img").attr("src") || $(el).find("img").attr("data-src") || null
      })).get().filter((x: any) => x.title && x.url);
      res.json({ status: true, dramas });
    } catch (e: any) { res.status(502).json({ status: false, error: e.message || "Drama category unavailable" }); }
  });
  app.get("/api/dramas/detail", async (req: Request, res: Response) => {
    try {
      const url = safeSourceUrl(String(req.query.url || ""), ["flickreels.net"]);
      const $ = load(await requestText(url));
      const title = $("h1").first().text().trim() || $("title").text().trim();
      const video = $("video source").first().attr("src") || $("video").first().attr("src") || $('meta[property="og:video"]').attr("content") || null;
      res.json({ status: true, title, description: $('meta[name="description"]').attr("content") || "",
        cover: $('meta[property="og:image"]').attr("content") || null, video: video ? new URL(video, url).toString() : null, url });
    } catch (e: any) { res.status(502).json({ status: false, error: e.message || "Drama details unavailable" }); }
  });
}
