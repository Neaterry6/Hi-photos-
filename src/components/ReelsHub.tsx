import React, { useEffect, useState } from "react";
import { ArrowLeft, Clapperboard, Film, LoaderCircle, Play, Users } from "lucide-react";
import TikTokReels from "./TikTokReels";
import { Pin } from "../types";

type Drama = { title: string; url: string; cover?: string | null };
type DramaDetail = Drama & { description?: string; video?: string | null };
type Props = { reels: Pin[]; currentUserId?: string; onLike: (id: string) => void; onComment: (id: string) => void; onShare: (id: string) => void };

export default function ReelsHub(props: Props) {
  const [tab, setTab] = useState<"community" | "dramas">("community");
  const [categories, setCategories] = useState<{name:string;url:string}[]>([]);
  const [dramas, setDramas] = useState<Drama[]>([]);
  const [selected, setSelected] = useState<DramaDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadHome = async () => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/dramas/home");
      const data = await response.json();
      if (!response.ok || !data.status) throw new Error(data.error || "Drama catalogue unavailable");
      setCategories(data.categories || []); setDramas(data.dramas || []);
    } catch (e:any) { setError(e.message || "Drama catalogue unavailable"); }
    finally { setBusy(false); }
  };
  useEffect(() => { void loadHome(); }, []);

  const loadCategory = async (url: string) => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/dramas/classify?url=" + encodeURIComponent(url));
      const data = await response.json();
      if (!response.ok || !data.status) throw new Error(data.error || "Could not load this category");
      setDramas(data.dramas || []);
    } catch (e:any) { setError(e.message || "Could not load category"); }
    finally { setBusy(false); }
  };
  const openDrama = async (drama: Drama) => {
    setBusy(true); setError("");
    try {
      const response = await fetch("/api/dramas/detail?url=" + encodeURIComponent(drama.url));
      const data = await response.json();
      if (!response.ok || !data.status) throw new Error(data.error || "Could not open drama");
      setSelected({ ...drama, ...data });
    } catch (e:any) { setError(e.message || "Could not open drama"); }
    finally { setBusy(false); }
  };

  return <div className="w-full h-full min-h-0 bg-black text-white relative">
    <div className="absolute z-30 top-3 left-1/2 -translate-x-1/2 flex gap-1 rounded-full bg-black/55 border border-white/15 p-1 backdrop-blur">
      <button onClick={()=>{setTab("community");setSelected(null);}} className={`rounded-full px-4 py-2 text-xs font-bold flex items-center gap-2 ${tab==="community"?"bg-white text-black":"text-white"}`}><Users size={14}/>Community</button>
      <button onClick={()=>{setTab("dramas");setSelected(null);}} className={`rounded-full px-4 py-2 text-xs font-bold flex items-center gap-2 ${tab==="dramas"?"bg-white text-black":"text-white"}`}><Clapperboard size={14}/>Short dramas</button>
    </div>
    {tab==="community" ? <TikTokReels {...props}/> : selected ? <div className="absolute inset-0 overflow-y-auto bg-neutral-950">
      <button onClick={()=>setSelected(null)} className="sticky top-0 z-20 flex items-center gap-2 bg-black/70 px-4 py-4 text-sm font-bold backdrop-blur"><ArrowLeft size={17}/> Back to dramas</button>
      <div className="max-w-3xl mx-auto p-4 pt-2">
        <div className="aspect-video bg-black rounded-2xl overflow-hidden">{selected.video ? <video src={selected.video} poster={selected.cover || undefined} controls playsInline className="w-full h-full object-contain"/> : selected.cover ? <img src={selected.cover} alt="" className="w-full h-full object-contain"/> : <div className="h-full grid place-items-center text-white/60"><Film size={36}/></div>}</div>
        <h2 className="font-black text-xl mt-4">{selected.title}</h2><p className="text-sm text-white/65 mt-2">{selected.description}</p>
        {!selected.video && <a href={selected.url} target="_blank" rel="noreferrer" className="inline-flex mt-4 rounded-full bg-white text-black px-4 py-2 text-sm font-bold">Watch on source</a>}
      </div>
    </div> : <div className="absolute inset-0 overflow-y-auto pt-20 px-4 pb-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-4"><div><p className="text-[10px] uppercase tracking-[.2em] text-rose-400 font-bold">Drama catalogue</p><h2 className="text-2xl font-black">Short dramas</h2></div><button onClick={()=>void loadHome()} className="text-xs font-bold rounded-full border border-white/20 px-3 py-2">Refresh</button></div>
        <div className="flex gap-2 overflow-x-auto pb-4">{categories.map(c=><button key={c.url} onClick={()=>void loadCategory(c.url)} className="shrink-0 rounded-full border border-white/20 px-3 py-2 text-xs">{c.name}</button>)}</div>
        {error && <p className="rounded-xl bg-rose-500/15 p-3 text-sm text-rose-200">{error}</p>}
        {busy && <p className="py-8 text-center text-sm text-white/60"><LoaderCircle size={16} className="inline animate-spin mr-2"/>Loading catalogue…</p>}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">{dramas.map((d,i)=><button key={d.url || i} onClick={()=>void openDrama(d)} className="text-left"><div className="aspect-[3/4] rounded-xl overflow-hidden bg-white/10 relative">{d.cover && <img src={d.cover} alt="" loading="lazy" className="w-full h-full object-cover"/>}<span className="absolute bottom-2 right-2 rounded-full bg-black/60 p-2"><Play size={15} fill="white"/></span></div><p className="mt-2 text-sm font-bold line-clamp-2">{d.title}</p></button>)}</div>
        {!busy && dramas.length===0 && !error && <p className="py-10 text-center text-sm text-white/55">No dramas found in this category.</p>}
      </div>
    </div>}
  </div>;
}
