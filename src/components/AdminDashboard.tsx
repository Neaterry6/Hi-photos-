import React, { useState, useEffect } from "react";
import { 
  ShieldCheck, 
  Search, 
  Users, 
  UserMinus, 
  UserCheck, 
  BadgeCheck, 
  TrendingUp, 
  Image as ImageIcon, 
  Folder, 
  Check, 
  AlertCircle,
  Clock,
  Settings as SettingsIcon,
  RefreshCw,
  LogOut,
  ArrowLeft
} from "lucide-react";
import { db } from "../firebase";
import { collection, getDocs, updateDoc, doc, query, limit, onSnapshot } from "firebase/firestore";
import { UserProfile, Pin, Board } from "../types";

interface AdminDashboardProps {
  currentTheme: "standard" | "cosmic" | "warm";
  onBackToFeed: () => void;
  pinsCatalog: Pin[];
  boards: Board[];
}

export default function AdminDashboard({
  currentTheme,
  onBackToFeed,
  pinsCatalog,
  boards
}: AdminDashboardProps) {
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  // Dynamic real-time sync of all system users
  useEffect(() => {
    setLoading(true);
    const q = collection(db, "users");
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: UserProfile[] = [];
      snapshot.forEach((doc) => {
        const u = doc.data() as UserProfile;
        list.push({ ...u, id: doc.id });
      });
      // Sort users by name/joining
      list.sort((a,b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      setUsersList(list);
      setLoading(false);
    }, (error) => {
      console.error("Firestore users snapshot error:", error);
      // Fallback local memory list
      setUsersList([
        {
          id: "admin",
          displayName: "Abdulbakri Admin (Hi Photos)",
          bio: "Platform Administrator and visual director.",
          photoURL: "https://api.dicebear.com/7.x/adventurer/svg?seed=admin",
          createdAt: new Date().toISOString(),
          isAdmin: true,
          isVerified: true
        }
      ]);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleToggleVerification = async (targetUser: UserProfile) => {
    setUpdatingUserId(targetUser.id);
    const newStatus = !targetUser.isVerified;
    try {
      const userRef = doc(db, "users", targetUser.id);
      await updateDoc(userRef, {
        isVerified: newStatus
      });
    } catch (err: any) {
      console.error("Failed to update user verification:", err.message);
      alert("Error: " + err.message);
    } finally {
      setUpdatingUserId(null);
    }
  };

  const filteredUsers = usersList.filter(u => 
    u.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    u.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalUsersCount = usersList.length;
  const verifiedUsersCount = usersList.filter(u => u.isVerified || u.id === "admin" || u.id?.toLowerCase().includes("akewusholaabdulbakri")).length;

  return (
    <div className="w-full max-w-4xl mx-auto py-5 px-3 md:px-6 grow animate-fade-in font-sans">
      <div className={`border rounded-3xl p-5 md:p-8 transition-all duration-300 shadow-3xs ${
        currentTheme === "cosmic" 
          ? "bg-black border-neutral-850 text-white" 
          : "bg-white border-gray-150 text-gray-900"
      }`}>
        
        {/* HEADER */}
        <div className="flex items-center justify-between pb-4 mb-6 border-b border-gray-100/10">
          <div className="flex items-center gap-3">
            <button
              onClick={onBackToFeed}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                currentTheme === "cosmic"
                  ? "bg-neutral-850 hover:bg-neutral-800 text-white border border-neutral-700"
                  : "bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-150"
              }`}
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <h1 className="text-xl font-display font-extrabold tracking-tight flex items-center gap-2">
                <span className="text-blue-500">🛡️</span> Admin verification Lounge
              </h1>
              <p className="text-xs text-gray-400 mt-1">Manage user status, badges, and high-definition curation rules</p>
            </div>
          </div>
          <span className="bg-blue-600/10 text-blue-500 border border-blue-600/25 text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-widest font-mono">
            System Overseer Access
          </span>
        </div>

        {/* METRICS PANEL */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8 select-none">
          <div className="bg-blue-500/5 border border-blue-500/10 rounded-2xl p-4 text-left">
            <span className="text-[10px] font-bold text-blue-400 uppercase tracking-wider block mb-1">Total Users</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold">{totalUsersCount}</span>
              <span className="text-xs text-gray-400">members</span>
            </div>
          </div>

          <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-2xl p-4 text-left">
            <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block mb-1">Verified Badges</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold">{verifiedUsersCount}</span>
              <span className="text-xs text-gray-400">accounts</span>
            </div>
          </div>

          <div className="bg-amber-500/5 border border-amber-500/10 rounded-2xl p-4 text-left">
            <span className="text-[10px] font-bold text-amber-500 uppercase tracking-wider block mb-1">Custom Pins</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold">{pinsCatalog.length}</span>
              <span className="text-xs text-gray-400">saved</span>
            </div>
          </div>

          <div className="bg-fuchsia-500/5 border border-fuchsia-500/10 rounded-2xl p-4 text-left">
            <span className="text-[10px] font-bold text-fuchsia-400 uppercase tracking-wider block mb-1">Aesthetic Boards</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold">{boards.length}</span>
              <span className="text-xs text-gray-400">folders</span>
            </div>
          </div>
        </div>

        {/* SEARCH BAR */}
        <div className="relative mb-6">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400 pointer-events-none">
            <Search size={14} />
          </span>
          <input
            type="text"
            placeholder="Search accounts by display name or uid reference..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`w-full pl-9.5 pr-4 py-2.5 text-xs rounded-xl border focus:outline-hidden focus:ring-1 focus:ring-blue-500 transition-all ${
              currentTheme === "cosmic" 
                ? "bg-neutral-900 border-neutral-800 text-white" 
                : "bg-gray-50 border-gray-150 text-gray-900"
            }`}
          />
        </div>

        {/* USERS LIST TABLE */}
        {loading ? (
          <div className="py-12 text-center flex flex-col items-center justify-center">
            <RefreshCw size={24} className="text-blue-500 animate-spin mb-2" />
            <span className="text-xs text-gray-400">Gathering system users list...</span>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="text-center py-10 bg-gray-500/5 rounded-2xl border border-dashed border-gray-150/10">
            <p className="text-xs text-gray-400 italic">No users matching search filters found.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-gray-100/10">
            <div className={`overflow-x-auto ${currentTheme === "cosmic" ? "bg-neutral-950" : "bg-gray-50/50"}`}>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className={`border-b ${currentTheme === "cosmic" ? "border-neutral-850" : "border-gray-100"} text-gray-400 font-mono text-[9px] uppercase tracking-wider`}>
                    <th className="py-3 px-4">User profile details</th>
                    <th className="py-3 px-4 hidden md:table-cell">Account ID/UID</th>
                    <th className="py-3 px-4 text-center">Status Badge</th>
                    <th className="py-3 px-4 text-right">Verification actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100/5">
                  {filteredUsers.map((u) => {
                    const isVerified = u.isVerified || u.id === "admin" || u.displayName?.toLowerCase().includes("akewusholaabdulbakri");
                    return (
                      <tr 
                        id={`user-row-${u.id}`}
                        key={u.id} 
                        className={`transition-colors ${
                          currentTheme === "cosmic" 
                            ? "hover:bg-neutral-900/60" 
                            : "hover:bg-gray-100/60"
                        }`}
                      >
                        {/* USER DETAILS */}
                        <td className="py-3.5 px-4 flex items-center gap-3">
                          <img 
                            src={u.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${u.id}`} 
                            alt={u.displayName} 
                            className="w-8 h-8 rounded-full border border-gray-200/50 object-cover shrink-0"
                            referrerPolicy="no-referrer"
                          />
                          <div>
                            <div className="flex items-center gap-1">
                              <span className="font-bold text-sm">{u.displayName}</span>
                              {isVerified && (
                                <span className="bg-blue-600 text-white rounded-full p-0.5 inline-flex items-center justify-center shrink-0 w-4 h-4 shadow-sm" title="Blue Premium Badge">
                                  <Check size={9} strokeWidth={4} />
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-gray-400 block mt-0.5">Joined: {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "Pending"}</span>
                          </div>
                        </td>

                        {/* ID */}
                        <td className="py-3.5 px-4 font-mono text-[10px] text-gray-400 hidden md:table-cell">
                          {u.id.substring(0, 16)}...
                        </td>

                        {/* VERIFICATION BADGE */}
                        <td className="py-3.5 px-4 text-center">
                          {isVerified ? (
                            <span className="bg-blue-500/10 text-blue-500 px-2.5 py-1 rounded-full text-[9px] font-bold font-mono tracking-wide uppercase border border-blue-500/15">
                              Verified
                            </span>
                          ) : (
                            <span className="bg-gray-400/10 text-gray-400 px-2.5 py-1 rounded-full text-[9px] font-bold font-mono tracking-wide uppercase">
                              Standard
                            </span>
                          )}
                        </td>

                        {/* TOGGLE VERIFICATION BUTTON */}
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => handleToggleVerification(u)}
                            disabled={updatingUserId === u.id || u.id === "admin" || u.displayName?.toLowerCase().includes("akewusholaabdulbakri")}
                            className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                              isVerified 
                                ? "bg-red-500/10 text-red-500 hover:bg-red-500/20" 
                                : "bg-blue-500/10 text-blue-500 hover:bg-blue-500/20"
                            } disabled:opacity-50`}
                          >
                            {updatingUserId === u.id ? (
                              <RefreshCw size={11} className="animate-spin inline mr-1" />
                            ) : isVerified ? (
                              <span>Unverify Account</span>
                            ) : (
                              <span>Verify Account</span>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
        
      </div>
    </div>
  );
}
