import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, BookOpen, Search, Star, ChevronRight, LoaderCircle, Bookmark } from "lucide-react";

type Novel = { id: string; rawId?: number; slug?: string; title: string; author?: string; cover?: string | null; description?: string; synopsis?: string; rating?: number | null; chapterCount?: number; totalChapters?: number; novelStatus?: string; genres?: string[]; chapters?: { id?: string; order: number; title: string; locked: boolean }[] };
type Chapter = { chapter: number; title: string; content: string; navigation: { prev: number | null; next: number } };
type Props = { onBack?: () => void };

export default function NovelLibrary({ onBack }: Props) {
  const [mode, setMode] = useState<"latest" | "ranking" | "search">("latest");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Novel[]>([]);
  const [selected, setSelected] = useState<Novel | null>(null);
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [rank, setRank] = useState("daily");
  const [saved, setSaved] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem("hi-photos-saved-novels") || "[]"); } catch { return []; } });

  const loadList = useCallback(async (nextPage = 1) => {
    setLoading(true); setError("");
    try {
      const endpoint = mode === "search" ? `/api/novels/search?q=${encodeURIComponent(query)}` :
        mode === "ranking" ? `/api/novels/ranking?type=${rank}&page=${nextPage}` : `/api/novels/latest?page=${nextPage}`;
      const response = await fetch(endpoint); const data = await response.json();
      if (!response.ok || !data.status) throw new Error(data.error || "Unable to load novels");
      setItems(data.results || []); setPage(nextPage);
    } catch (e: any) { setError(e.message || "Unable to load novels"); setItems([]); }
    finally { setLoading(false); }
  }, [mode, query, rank]);

  useEffect(() => { if (mode !== "search" || query.trim()) void loadList(1); else setItems([]); }, [mode, rank, loadList]);
  const openNovel = async (novel: Novel) => {
    setLoading(true); setError(""); setChapter(null);
    try {
      const response = await fetch(`/api/novels/detail?target=${encodeURIComponent(novel.rawId ? String(novel.rawId) : novel.slug || novel.title)}`);
      const data = await response.json(); if (!response.ok || !data.status) throw new Error(data.error || "Could not open novel");
      setSelected(data);
    } catch (e: any) { setError(e.message || "Could not open novel"); }
    finally { setLoading(false); }
  };
  const readChapter = async (number: number) => {
    if (!selected) return;
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/novels/read?target=${encodeURIComponent(String(selected.rawId || selected.slug))}&chapter=${number}`);
      const data = await response.json(); if (!response.ok || !data.status) throw new Error(data.error || "Chapter unavailable");
      setChapter(data);
    } catch (e: any) { setError(e.message || "Chapter unavailable"); }
    finally { setLoading(false); }
  };
  const toggleSaved = () => {
    if (!selected) return;
    const next = saved.includes(String(selected.rawId)) ? saved.filter(id => id !== String(selected.rawId)) : [...saved, String(selected.rawId)];
    setSaved(next); localStorage.setItem("hi-photos-saved-novels", JSON.stringify(next));
  };

  return <section className="w-full max-w-6xl mx-auto px-4 py-5 pb-24 text-[var(--app-text,#171717)]">
    <header className="flex items-center gap-3 mb-5">
      {onBack && <button onClick={onBack} aria-label="Back" className="h-9 w-9 rounded-full border border-current/15 grid place-items-center"><ArrowLeft size={17}/></button>}
      <div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-rose-500">Read & discover</p><h1 className="text-2xl font-black">Novels</h1></div>
    </header>
    {chapter ? <div className="max-w-3xl mx-auto">
      <button onClick={() => setChapter(null)} className="text-sm font-semibold mb-4 flex items-center gap-2"><ArrowLeft size={16}/> Back to chapters</button>
      <h2 className="text-xl font-black mb-5">{chapter.title}</h2>
      <article className="whitespace-pre-wrap text-[15px] leading-8 tracking-[.01em]">{chapter.content}</article>
      <div className="flex justify-between mt-8 gap-3">{chapter.navigation.prev && <button onClick={() => readChapter(chapter.navigation.prev!)} className="rounded-xl border px-4 py-2 text-sm">Previous</button>}<button onClick={() => readChapter(chapter.navigation.next)} className="ml-auto rounded-xl bg-rose-600 text-white px-4 py-2 text-sm">Next chapter</button></div>
    </div> : selected ? <div>
      <button onClick={() => setSelected(null)} className="mb-4 text-sm font-semibold flex items-center gap-2"><ArrowLeft size={16}/> All novels</button>
      <div className="grid gap-5 sm:grid-cols-[150px_1fr]">
        <div className="aspect-[2/3] rounded-2xl overflow-hidden bg-neutral-200">{selected.cover && <img src={selected.cover} alt="" className="w-full h-full object-cover"/>}</div>
        <div><h2 className="text-2xl font-black">{selected.title}</h2><p className="mt-1 text-sm opacity-70">{selected.author} · {selected.novelStatus}</p><p className="mt-3 text-sm leading-6 opacity-85">{selected.synopsis}</p><div className="flex gap-3 items-center mt-3 text-xs opacity-70"><span>{selected.totalChapters || selected.chapters?.length || 0} chapters</span>{selected.rating && <span className="flex items-center gap-1"><Star size={13}/>{selected.rating}</span>}</div><button onClick={toggleSaved} className="mt-4 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm"><Bookmark size={15}/>{saved.includes(String(selected.rawId)) ? "Saved" : "Save novel"}</button></div>
      </div>
      <h3 className="font-bold mt-7 mb-3">Chapters</h3><div className="divide-y divide-current/10 border-y border-current/10">{(selected.chapters || []).map(ch => <button key={ch.id || ch.order} disabled={ch.locked} onClick={() => readChapter(ch.order)} className="w-full flex items-center justify-between py-3 text-left text-sm disabled:opacity-40"><span>{ch.title}</span><span className="text-xs opacity-60">{ch.locked ? "Locked" : "Read"} <ChevronRight size={14} className="inline"/></span></button>)}</div>
    </div> : <>
      <form onSubmit={e => { e.preventDefault(); setMode("search"); void loadList(1); }} className="flex gap-2 mb-4"><div className="flex-1 flex items-center gap-2 rounded-xl border border-current/15 px-3"><Search size={17}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search novels and authors" className="w-full py-3 bg-transparent outline-none text-sm"/></div><button className="rounded-xl bg-rose-600 text-white px-4 text-sm font-bold">Search</button></form>
      <div className="flex flex-wrap gap-2 mb-5">{(["latest","ranking","search"] as const).map(v => <button key={v} onClick={() => setMode(v)} className={`rounded-full px-4 py-2 text-xs font-bold capitalize ${mode===v ? "bg-neutral-900 text-white" : "border border-current/15"}`}>{v}</button>)}{mode==="ranking" && <select value={rank} onChange={e=>setRank(e.target.value)} className="rounded-full border border-current/15 px-3 text-xs bg-transparent"><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="all">All time</option></select>}</div>
      {error && <p className="mb-4 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-600">{error}</p>}
      {loading && <p className="py-8 text-center text-sm opacity-60"><LoaderCircle className="inline animate-spin mr-2" size={16}/>Loading novels…</p>}
      {!loading && <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">{items.map(n => <button key={n.id} onClick={() => openNovel(n)} className="text-left min-w-0"><div className="aspect-[2/3] rounded-xl overflow-hidden bg-neutral-200">{n.cover && <img src={n.cover} alt="" loading="lazy" className="w-full h-full object-cover"/>}</div><p className="font-bold text-sm mt-2 line-clamp-2">{n.title}</p><p className="text-xs opacity-60 mt-1 truncate">{n.author}</p><p className="text-[10px] opacity-55 mt-1">{n.novelStatus} · {n.chapterCount} ch.</p></button>)}</div>}
      {!loading && items.length===0 && !error && <p className="py-10 text-center text-sm opacity-55">No novels found.</p>}
      {mode!=="search" && <div className="flex justify-center gap-3 mt-6"><button disabled={page<=1} onClick={()=>void loadList(page-1)} className="rounded-xl border px-4 py-2 text-sm disabled:opacity-40">Previous</button><span className="py-2 text-xs opacity-60">Page {page}</span><button onClick={()=>void loadList(page+1)} className="rounded-xl border px-4 py-2 text-sm">Next</button></div>}
    </>}
  </section>;
}
