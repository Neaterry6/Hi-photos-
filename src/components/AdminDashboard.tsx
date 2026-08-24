import React, { useState, useEffect } from "react";
import {
  ShieldCheck, Search, Users, UserMinus, UserCheck, BadgeCheck,
  TrendingUp, Image as ImageIcon, Folder, Check, AlertCircle, Clock,
  Settings as SettingsIcon, RefreshCw, LogOut, ArrowLeft, Heart,
  MessageCircle, UserPlus, Crown, Activity, Database, Eye, HardDrive,
  SlidersHorizontal, BarChart3, EyeOff, Trash2, Star, Zap, Globe,
  PieChart, Calendar
} from "lucide-react";
import { db, getStoredLocalAuthUsers } from "../supabase";
import { collection, getDocs, updateDoc, doc, query, limit, onSnapshot, setDoc, deleteDoc } from "../supabase";
import { UserProfile, Pin, Board, PinReport } from "../types";
import SupportChatBox from "./SupportChatBox";

const SUPER_ADMIN_EMAIL = "akewusholaabdulbakri101@gmail.com";
const isProtectedSuperAdmin = (targetUser: UserProfile) => (
  targetUser.isSuperAdmin ||
  targetUser.id === "admin" ||
  targetUser.email?.toLowerCase() === SUPER_ADMIN_EMAIL ||
  targetUser.displayName?.toLowerCase().includes("akewusholaabdulbakri")
);

interface AdminDashboardProps {
  currentTheme: "white" | "dark" | "warm" | "ocean" | "forest" | "sunset" | "candy" | "midnight" | "royal";
  onBackToFeed: () => void;
  pinsCatalog: Pin[];
  boards: Board[];
  currentUser: UserProfile | null;
  isSuperAdmin: boolean;
  onViewUserProfile?: (userId: string, userName: string, userAvatar?: string) => void;
  reports?: PinReport[];
  onResolveReport?: (id: string, status: PinReport["status"]) => void;
}

type AdminSection = "overview" | "users" | "content" | "boards" | "analytics" | "settings" | "moderation";

export default function AdminDashboard({
  currentTheme, onBackToFeed, pinsCatalog, boards, currentUser, isSuperAdmin, onViewUserProfile, reports = [], onResolveReport
}: AdminDashboardProps) {
  const isDark = currentTheme === "dark" || currentTheme === "midnight" || currentTheme === "royal";
  const [activeSection, setActiveSection] = useState<AdminSection>("overview");
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const unsubscribe = onSnapshot(query(collection(db, "users"), limit(500)), (snap) => {
      const users: UserProfile[] = [];
      snap.forEach(d => users.push({ id: d.id, ...d.data() } as UserProfile));
      const localUsers = getStoredLocalAuthUsers().filter(lu => !users.some(u => u.id === lu.id));
      setUsersList([...users, ...localUsers as UserProfile[]]);
      setLoading(false);
    }, () => {
      setUsersList(getStoredLocalAuthUsers() as UserProfile[]);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const filteredUsers = usersList.filter(u => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (u.displayName || "").toLowerCase().includes(q) || (u.email || "").toLowerCase().includes(q) || (u.username || "").toLowerCase().includes(q) || (u.id || "").toLowerCase().includes(q);
  });

  const toggleAdmin = async (userId: string, current: boolean) => {
    if (!isSuperAdmin) return;
    setUpdatingUserId(userId);
    try { await updateDoc(doc(db, "users", userId), { isAdmin: !current }); setUsersList(prev => prev.map(u => u.id === userId ? { ...u, isAdmin: !current } : u)); } catch (e) { console.error(e); }
    setUpdatingUserId(null);
  };

  const toggleBan = async (userId: string, isBanned: boolean) => {
    if (!isSuperAdmin || isProtectedSuperAdmin(usersList.find(u => u.id === userId)!)) return;
    setUpdatingUserId(userId);
    try { await updateDoc(doc(db, "users", userId), { isBanned: !isBanned }); setUsersList(prev => prev.map(u => u.id === userId ? { ...u, isBanned: !isBanned } : u)); } catch (e) { console.error(e); }
    setUpdatingUserId(null);
  };

  const deleteUser = async (userId: string) => {
    if (!isSuperAdmin || isProtectedSuperAdmin(usersList.find(u => u.id === userId)!)) return;
    if (!confirm("Delete this user permanently?")) return;
    try { await deleteDoc(doc(db, "users", userId)); setUsersList(prev => prev.filter(u => u.id !== userId)); } catch (e) { console.error(e); }
  };

  const totalUsers = usersList.length;
  const totalPins = pinsCatalog.length;
  const totalBoards = boards.length;
  const adminCount = usersList.filter(u => u.isAdmin).length;
  const bannedCount = usersList.filter(u => (u as any).isBanned).length;
  const recentUsers = usersList.filter(u => { const c = new Date(u.createdAt || Date.now()); return c > new Date(Date.now() - 86400000); }).length;

  const categoryStats = pinsCatalog.reduce((acc, pin) => { const cat = pin.category || "Uncategorized"; acc[cat] = (acc[cat] || 0) + 1; return acc; }, {} as Record<string, number>);
  const topCategories = Object.entries(categoryStats).sort((a, b) => b[1] - a[1]).slice(0, 6);

  const panel = isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150";
  const textMuted = isDark ? "text-slate-400" : "text-gray-500";

  const sections: { id: AdminSection; label: string; icon: any }[] = [
    { id: "overview", label: "Overview", icon: BarChart3 },
    { id: "users", label: "Users", icon: Users },
    { id: "content", label: "Content", icon: ImageIcon },
    { id: "boards", label: "Boards", icon: Folder },
    { id: "analytics", label: "Analytics", icon: PieChart },
    { id: "settings", label: "Settings", icon: SettingsIcon },
  ];

  return (
    <div className={`w-full max-w-6xl mx-auto p-4 md:p-6 animate-fade-in ${isDark ? "text-slate-100" : "text-gray-900"}`}>
      <div className="flex items-center gap-3 mb-6">
        <button onClick={onBackToFeed} className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"><ArrowLeft size={20} /></button>
        <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-red-500 to-purple-600 flex items-center justify-center"><ShieldCheck size={20} className="text-white" /></div>
        <div><h1 className="text-lg font-black">Admin Dashboard</h1><p className={`text-xs ${textMuted}`}>Platform management & analytics</p></div>
        {isSuperAdmin && <span className="ml-auto px-2 py-1 rounded-full bg-red-500/10 text-red-500 text-[10px] font-bold">SUPER ADMIN</span>}
      </div>

      <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
        {sections.map(s => { const Icon = s.icon; return (
          <button key={s.id} onClick={() => setActiveSection(s.id)} className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${activeSection === s.id ? "bg-red-600 text-white shadow-sm" : isDark ? "bg-slate-800 text-slate-400 hover:bg-slate-700" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}><Icon size={14} /> {s.label}</button>
        );})}
      </div>

      {loading ? <div className="text-center py-20"><RefreshCw size={24} className="animate-spin mx-auto text-gray-400" /></div> : (
        <>
          {activeSection === "overview" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[{ label: "Total Users", value: totalUsers, icon: Users, color: "bg-blue-500", change: `+${recentUsers} today` },
                  { label: "Total Posts", value: totalPins, icon: ImageIcon, color: "bg-purple-500", change: `${topCategories.length} categories` },
                  { label: "Boards", value: totalBoards, icon: Folder, color: "bg-orange-500", change: "active" },
                  { label: "Admins", value: adminCount, icon: Crown, color: "bg-red-500", change: `${bannedCount} banned` }
                ].map((stat, i) => { const Icon = stat.icon; return (
                  <div key={i} className={`rounded-2xl border p-4 ${panel}`}>
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl ${stat.color} flex items-center justify-center`}><Icon size={18} className="text-white" /></div>
                      <div><p className={`text-[10px] font-bold uppercase tracking-wider ${textMuted}`}>{stat.label}</p><p className="text-xl font-black">{stat.value}</p><p className={`text-[10px] ${textMuted}`}>{stat.change}</p></div>
                    </div>
                  </div>
                );})}
              </div>
              <div className={`rounded-2xl border p-5 ${panel}`}>
                <h3 className="text-xs font-black mb-3 flex items-center gap-2"><Zap size={14} className="text-yellow-500" /> Quick Actions</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                  <button onClick={() => setActiveSection("users")} className="p-3 rounded-xl bg-blue-500/10 text-blue-500 text-xs font-bold text-center hover:bg-blue-500/20 transition cursor-pointer">Manage Users</button>
                  <button onClick={() => setActiveSection("content")} className="p-3 rounded-xl bg-purple-500/10 text-purple-500 text-xs font-bold text-center hover:bg-purple-500/20 transition cursor-pointer">Review Content</button>
                  <button onClick={() => setActiveSection("boards")} className="p-3 rounded-xl bg-orange-500/10 text-orange-500 text-xs font-bold text-center hover:bg-orange-500/20 transition cursor-pointer">Manage Boards</button>
                  <button onClick={() => setActiveSection("analytics")} className="p-3 rounded-xl bg-green-500/10 text-green-500 text-xs font-bold text-center hover:bg-green-500/20 transition cursor-pointer">View Analytics</button>
                </div>
              </div>
              <div className={`rounded-2xl border p-5 ${panel}`}>
                <h3 className="text-xs font-black mb-3 flex items-center gap-2"><PieChart size={14} className="text-purple-500" /> Top Categories</h3>
                <div className="space-y-2">{topCategories.map(([cat, count]) => { const pct = totalPins > 0 ? (count / totalPins) * 100 : 0; return (
                  <div key={cat} className="flex items-center gap-3"><span className="text-xs font-bold w-24 truncate">{cat}</span><div className="flex-1 h-2 bg-gray-200 dark:bg-slate-800 rounded-full overflow-hidden"><div className="h-full bg-gradient-to-r from-red-500 to-purple-500 rounded-full" style={{ width: `${pct}%` }} /></div><span className="text-[10px] font-bold text-gray-400 w-12 text-right">{count}</span></div>
                );})}</div>
              </div>
              <div className={`rounded-2xl border p-5 ${panel}`}>
                <h3 className="text-xs font-black mb-3 flex items-center gap-2"><Clock size={14} className="text-blue-500" /> Recent Users</h3>
                <div className="space-y-2">{usersList.slice(0, 5).map(u => (
                  <div key={u.id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-800 transition">
                    <img src={u.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${u.id}`} className="w-8 h-8 rounded-full" />
                    <div className="flex-1 min-w-0"><p className="text-xs font-bold truncate">{u.displayName || "User"}</p><p className={`text-[10px] ${textMuted} truncate`}>{u.email || u.id}</p></div>
                    {u.isAdmin && <Crown size={12} className="text-yellow-500 shrink-0" />}
                  </div>
                ))}</div>
              </div>
            </div>
          )}

          {activeSection === "users" && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="relative flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input type="text" placeholder="Search users..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-full pl-10 pr-4 py-2.5 rounded-xl border bg-white dark:bg-slate-900 text-sm border-gray-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-red-500/30" /></div>
                <span className={`text-xs font-bold ${textMuted} shrink-0`}>{filteredUsers.length} users</span>
              </div>
              <div className="space-y-2">{filteredUsers.map(u => (
                <div key={u.id} className={`flex items-center gap-3 p-3 rounded-2xl border ${panel} hover:shadow-sm transition`}>
                  <img src={u.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${u.id}`} className="w-10 h-10 rounded-full shrink-0" />
                  <div className="flex-1 min-w-0"><div className="flex items-center gap-2"><p className="text-sm font-bold truncate">{u.displayName || "User"}</p>{u.isAdmin && <span className="px-1.5 py-0.5 rounded-full bg-yellow-500/10 text-yellow-600 text-[9px] font-bold">ADMIN</span>}{(u as any).isBanned && <span className="px-1.5 py-0.5 rounded-full bg-red-500/10 text-red-500 text-[9px] font-bold">BANNED</span>}</div><p className={`text-[11px] ${textMuted} truncate`}>{u.email || u.id}</p></div>
                  <div className="flex items-center gap-1 shrink-0">
                    {onViewUserProfile && <button onClick={() => onViewUserProfile(u.id, u.displayName || "User", u.photoURL)} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer" title="View Profile"><Eye size={14} className="text-gray-400" /></button>}
                    {isSuperAdmin && !isProtectedSuperAdmin(u) && (<>
                      <button onClick={() => toggleAdmin(u.id, !!u.isAdmin)} disabled={updatingUserId === u.id} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer" title={u.isAdmin ? "Remove Admin" : "Make Admin"}>{u.isAdmin ? <UserMinus size={14} className="text-yellow-500" /> : <UserPlus size={14} className="text-green-500" />}</button>
                      <button onClick={() => toggleBan(u.id, !!(u as any).isBanned)} disabled={updatingUserId === u.id} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer" title={(u as any).isBanned ? "Unban" : "Ban"}><UserMinus size={14} className="text-red-500" /></button>
                      <button onClick={() => deleteUser(u.id)} disabled={updatingUserId === u.id} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-slate-800 transition cursor-pointer" title="Delete"><Trash2 size={14} className="text-red-400" /></button>
                    </>)}
                  </div>
                </div>
              ))}</div>
            </div>
          )}

    
      {activeSection === "moderation" && (
        <div className="space-y-3">
          <h3 className="text-sm font-black">Moderation queue</h3>
          {reports.length === 0 ? (
            <p className="text-xs text-gray-500">No open reports.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className={"rounded-2xl border p-3 " + (isDark ? "border-slate-700" : "border-gray-200")}>
                <p className="text-xs font-bold">{r.pinTitle || r.pinId}</p>
                <p className="text-[11px] text-gray-500">{r.reason} · {r.status} · by {r.reporterName || r.reporterId}</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" className="text-[10px] font-bold px-2 py-1 rounded-lg bg-green-600 text-white cursor-pointer" onClick={() => onResolveReport?.(r.id, "reviewed")}>Mark reviewed</button>
                  <button type="button" className="text-[10px] font-bold px-2 py-1 rounded-lg bg-gray-600 text-white cursor-pointer" onClick={() => onResolveReport?.(r.id, "dismissed")}>Dismiss</button>
                  <button type="button" className="text-[10px] font-bold px-2 py-1 rounded-lg bg-red-600 text-white cursor-pointer" onClick={() => onResolveReport?.(r.id, "removed")}>Remove</button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
      {activeSection === "content" && (
            <div className="space-y-4">
              <h3 className="text-sm font-black flex items-center gap-2"><ImageIcon size={16} /> Recent Posts ({pinsCatalog.length})</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{pinsCatalog.slice(0, 20).map(pin => (
                <div key={pin.id} className={`flex items-center gap-3 p-3 rounded-2xl border ${panel}`}>
                  <img src={pin.imageUrl} className="w-12 h-12 rounded-xl object-cover shrink-0" />
                  <div className="flex-1 min-w-0"><p className="text-xs font-bold truncate">{pin.title || "Untitled"}</p><p className={`text-[10px] ${textMuted}`}>{pin.authorName || "Unknown"} • {pin.category || "No category"}</p><div className="flex items-center gap-2 mt-1"><span className="text-[10px] flex items-center gap-0.5 text-red-400"><Heart size={10} /> {pin.likesCount || 0}</span><span className="text-[10px] flex items-center gap-0.5 text-blue-400"><MessageCircle size={10} /> {pin.comments?.length || 0}</span></div></div>
                </div>
              ))}</div>
            </div>
          )}

          {activeSection === "boards" && (
            <div className="space-y-4">
              <h3 className="text-sm font-black flex items-center gap-2"><Folder size={16} /> All Boards ({boards.length})</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">{boards.map(board => (
                <div key={board.id} className={`rounded-2xl border p-4 ${panel}`}>
                  <div className="flex items-center gap-2 mb-2"><Folder size={14} className="text-orange-500" /><p className="text-sm font-bold truncate">{board.name || "Untitled"}</p></div>
                  <p className={`text-[10px] ${textMuted}`}>{(board as any).pinIds?.length || 0} pins • by {board.ownerName || "Unknown"}</p>
                </div>
              ))}{boards.length === 0 && <div className="col-span-full text-center py-10 text-gray-400"><Folder size={32} className="mx-auto mb-2 opacity-50" /><p className="text-xs">No boards yet</p></div>}</div>
            </div>
          )}

          {activeSection === "analytics" && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[{ label: "Engagement", value: totalPins > 0 ? `${Math.round((pinsCatalog.reduce((a, p) => a + (p.likesCount || 0), 0) / totalPins) * 100) / 100}%` : "0%", icon: Activity, color: "text-green-500" },
                  { label: "Avg Likes", value: totalPins > 0 ? String(Math.round(pinsCatalog.reduce((a, p) => a + (p.likesCount || 0), 0) / totalPins)) : "0", icon: Heart, color: "text-red-500" },
                  { label: "Comments", value: String(pinsCatalog.reduce((a, p) => a + (p.comments?.length || 0), 0)), icon: MessageCircle, color: "text-blue-500" },
                  { label: "Media Posts", value: String(pinsCatalog.filter(p => p.mediaType !== "text").length), icon: Globe, color: "text-purple-500" }
                ].map((stat, i) => { const Icon = stat.icon; return (
                  <div key={i} className={`rounded-2xl border p-4 text-center ${panel}`}><Icon size={18} className={`mx-auto mb-2 ${stat.color}`} /><p className="text-xl font-black">{stat.value}</p><p className={`text-[10px] font-bold uppercase ${textMuted}`}>{stat.label}</p></div>
                );})}
              </div>
              <div className={`rounded-2xl border p-5 ${panel}`}>
                <h3 className="text-xs font-black mb-4">Content Distribution</h3>
                <div className="flex items-end gap-2 h-40">{topCategories.slice(0, 8).map(([cat, count], i) => {
                  const max = Math.max(...topCategories.map(c => c[1])); const h = max > 0 ? (count / max) * 100 : 0;
                  const colors = ["bg-red-500", "bg-blue-500", "bg-green-500", "bg-yellow-500", "bg-purple-500", "bg-pink-500", "bg-orange-500", "bg-cyan-500"];
                  return (<div key={cat} className="flex-1 flex flex-col items-center gap-1"><span className="text-[9px] font-bold">{count}</span><div className={`w-full rounded-t-lg ${colors[i % colors.length]}`} style={{ height: `${h}%`, minHeight: 4 }} /><span className="text-[8px] font-bold text-gray-400 truncate w-full text-center">{cat}</span></div>);
                })}</div>
              </div>
            </div>
          )}

          {activeSection === "settings" && (
            <div className="space-y-4">
              <SupportChatBox user={currentUser as any} currentTheme={currentTheme} />
              <div className={`rounded-2xl border p-5 ${panel}`}>
                <h3 className="text-xs font-black mb-3 flex items-center gap-2"><SettingsIcon size={14} /> Platform Info</h3>
                <div className="space-y-2 text-xs">
                  {["Total Users", "Total Posts", "Total Boards", "Admins", "Banned Users"].map((label, i) => {
                    const vals = [totalUsers, totalPins, totalBoards, adminCount, bannedCount];
                    return <div key={label} className="flex justify-between"><span className={textMuted}>{label}</span><span className="font-bold">{vals[i]}</span></div>;
                  })}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
