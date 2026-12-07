import { safeStorage } from "../utils/browserStorage";
import React, { useState } from "react";
const avatarPlaceholder = (name: string) => {
  const initial = (name || "H").trim().charAt(0).toUpperCase() || "H";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f43f5e"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#g)"/><text x="60" y="76" text-anchor="middle" font-family="Arial,sans-serif" font-size="54" font-weight="700" fill="#fff">${initial}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

import { 
  ChevronRight, 
  ArrowLeft, 
  Check, 
  User, 
  Lock, 
  Eye, 
  Settings as SettingsIcon, 
  Sliders, 
  Link2, 
  MessageSquare, 
  Bell, 
  ShieldCheck, 
  AlertTriangle, 
  Plus, 
  LockKeyhole, 
  LogOut, 
  HelpCircle, 
  FileText, 
  ShieldAlert,
  Info,
  Laptop,
  Camera,
  Upload,
  Send
} from "lucide-react";
import { UserProfile } from "../types";
import SupportChatBox from "./SupportChatBox";
// Icons used for future settings features

export type SettingsView = 
  | "main" 
  | "account_mgmt" 
  | "edit_profile" 
  | "visibility" 
  | "refine" 
  | "display" 
  | "link_pinterest" 
  | "social_perms" 
  | "notifications" 
  | "privacy_data" 
  | "reports_center" 
  | "help_center"
  | "terms_service"
  | "privacy_policy"
  | "add_account" 
  | "security";

// Helper to read stored accounts from localStorage
const readStoredAccounts = () => {
  try {
    const stored = JSON.parse(safeStorage.getItem("hi_photos_local_auth_accounts") || "{}");
    return Object.values(stored) as { email: string; displayName: string; photoURL: string; isAdmin?: boolean }[];
  } catch { return []; }
};

const switchAccount = (email: string) => {
  // Clear current session and reload to trigger auth modal
      window.location.reload();
};

interface SettingsPanelProps {
  user: UserProfile | null;
  currentTheme: "white" | "dark" | "warm" | "ocean" | "forest" | "sunset" | "candy" | "midnight" | "royal";
  setCurrentTheme: (theme: "white" | "dark" | "warm" | "ocean" | "forest" | "sunset" | "candy" | "midnight" | "royal") => void;
  gridDensity: "comfort" | "cozy";
  setGridDensity: (density: "comfort" | "cozy") => void;
  displayNameInput: string;
  setDisplayNameInput: (name: string) => void;
  bioInput: string;
  setBioInput: (bio: string) => void;
  updatingProfile: boolean;
  onUpdateProfile: (e: React.FormEvent) => Promise<void>;
  onSignOut: () => Promise<void>;
  onClearCachedSettings: () => void;
  onBackToFeed: () => void;
  onProfileImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
}

export default function SettingsPanel({
  user,
  currentTheme,
  setCurrentTheme,
  gridDensity,
  setGridDensity,
  displayNameInput,
  setDisplayNameInput,
  bioInput,
  setBioInput,
  updatingProfile,
  onUpdateProfile,
  onSignOut,
  onClearCachedSettings,
  onBackToFeed,
  onProfileImageUpload
}: SettingsPanelProps) {
  const [view, setView] = useState<SettingsView>("main");
  const [publicProfile, setPublicProfile] = useState(true);
  const [pinterestAccount, setPinterestAccount] = useState(() => {
    if (user?.id) return safeStorage.getItem(`hi_photo_pinterest_acc_${user.id}`) || user.pinterestUrl || "";
    return safeStorage.getItem("hi_photo_pinterest_acc") || "";
  });
  
  // Custom states for interactive simulation
  const [commentsToggle, setCommentsToggle] = useState(true);
  const [dmsToggle, setDmsToggle] = useState(true);
  const [emailNotifToggle, setEmailNotifToggle] = useState(true);
  const [pushNotifToggle, setPushNotifToggle] = useState(true);
  const [searchIndexToggle, setSearchIndexToggle] = useState(true);
  const [twoFactorToggle, setTwoFactorToggle] = useState(false);

  const handleSavePinterest = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = pinterestAccount.trim().replace(/^@/, "");
    if (user?.id) safeStorage.setItem(`hi_photo_pinterest_acc_${user.id}`, normalized);
    safeStorage.setItem("hi_photo_pinterest_acc", normalized);
    setPinterestAccount(normalized);
    setView("main");
    setView("main");
  };

  const currentEmail = user?.id ? `${user.id.substring(0, 8)}@gmail.com` : "akewusholaabdulbakri101@gmail.com";
  const userHandle = user?.displayName ? user.displayName.toLowerCase().replace(/\s+/g, "") : "akewusholaabdulbakri";

  const renderHeader = (title: string, onBack: () => void, subtitle?: string) => (
    <div className={`pb-4 mb-6 border-b ${
      currentTheme === "dark" ? "border-neutral-800" : "border-gray-150"
    }`}>
      <div className="flex items-center gap-4">
        <button
          onClick={onBack}
          aria-label="Back"
          className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
            currentTheme === "dark"
              ? "bg-neutral-850 hover:bg-neutral-800 text-white border border-neutral-700"
              : "bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-150"
          }`}
        >
          <ArrowLeft size={16} />
        </button>
        <div>
          <h2 className="text-lg font-bold tracking-tight">{title}</h2>
          {subtitle && (
            <p className="text-xs text-gray-400 mt-1 max-w-md">{subtitle}</p>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full max-w-xl mx-auto py-4 px-4 grow animate-fade-in font-sans">
      <div className={`border rounded-3xl p-5 md:p-6 shadow-3xs transition-all duration-300 ${
        currentTheme === "dark" 
          ? "bg-black border-neutral-850 text-white" 
          : "bg-white border-gray-150 text-gray-900"
      }`}>
        
        {/* VIEW 1: MAIN SETTINGS MENU (Matching User Screenshot 1) */}
        {view === "main" && (
          <div>
            {/* Centered header as seen in settings screenshot */}
            <div className={`flex items-center justify-between pb-4 mb-5 border-b ${
              currentTheme === "dark" ? "border-neutral-850" : "border-gray-100"
            }`}>
              <button
                onClick={onBackToFeed}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  currentTheme === "dark"
                    ? "bg-neutral-850 hover:bg-neutral-850 text-white border border-neutral-700"
                    : "bg-gray-100 hover:bg-gray-150 text-gray-800 border border-gray-150"
                }`}
                title="Back to Feed"
              >
                <ArrowLeft size={16} />
              </button>
              <h1 className="text-base font-bold text-center tracking-tight grow pr-9">Settings</h1>
            </div>

            <div className="space-y-6">
              {/* Account Section */}
              <div>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2.5">Account</h3>
                <div className="divide-y divide-gray-100/5 select-none">
                  <button
                    onClick={() => setView("edit_profile")}
                    className="w-full py-3.5 flex items-center justify-between text-left group hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Edit profile</span>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  <button
                    onClick={() => setView("account_mgmt")}
                    className="w-full py-3.5 flex items-center justify-between text-left group hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Account management</span>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  <button
                    onClick={() => setView("visibility")}
                    className="w-full py-3.5 flex items-center justify-between text-left group hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Profile visibility</span>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  <button
                    onClick={() => setView("refine")}
                    className="w-full py-3.5 flex items-center justify-between text-left group hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Refine your recommendations</span>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  <button
                    onClick={() => setView("display")}
                    className="w-full py-3.5 flex items-center justify-between text-left group hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Display settings</span>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  <button
                    onClick={() => setView("link_pinterest")}
                    className="w-full py-3.5 flex items-center justify-between text-left group hover:opacity-85"
                  >
                    <div className="flex flex-col">
                      <span className="font-medium text-sm">Link Pinterest account</span>
                      {pinterestAccount && (
                        <span className="text-[10px] text-red-500 font-bold mt-0.5">@{pinterestAccount} linked</span>
                      )}
                    </div>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  <button
                    onClick={() => setView("social_perms")}
                    className="w-full py-3.5 flex items-center justify-between text-left group hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Social permissions</span>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  <button
                    onClick={() => setView("notifications")}
                    className="w-full py-3.5 flex items-center justify-between text-left group hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Notifications</span>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  <button
                    onClick={() => setView("privacy_data")}
                    className="w-full py-3.5 flex items-center justify-between text-left group hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Privacy and data</span>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  <button
                    onClick={() => setView("reports_center")}
                    className="w-full py-3.5 flex items-center justify-between text-left group hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Reports and violations center</span>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>
                </div>
              </div>

              {/* Login Section */}
              <div>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2.5">Login</h3>
                <div className="divide-y divide-gray-100/5 select-none">
                  <button
                    onClick={() => setView("add_account")}
                    className="w-full py-3.5 flex items-center justify-between text-left hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Add account</span>
                    <Plus size={16} className="text-gray-400" />
                  </button>

                  <button
                    onClick={() => setView("security")}
                    className="w-full py-3.5 flex items-center justify-between text-left hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Security</span>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  <button
                    onClick={onSignOut}
                    className="w-full py-3.5 flex items-center justify-between text-left hover:opacity-85 text-red-500 font-medium"
                  >
                    <span>Log out</span>
                    <LogOut size={16} className="text-red-400" />
                  </button>
                </div>
              </div>

              {/* Support Section */}
              <div>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2.5">Support</h3>
                <div className="divide-y divide-gray-100/5 select-none">
                  <button
                    onClick={() => setView("help_center")}
                    className="w-full py-3.5 flex items-center justify-between text-left hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Help center</span>
                    <ChevronRight size={14} className="text-gray-400" />
                  </button>

                  <button
                    onClick={() => setView("terms_service")}
                    className="w-full py-3.5 flex items-center justify-between text-left hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Terms of service</span>
                    <ChevronRight size={14} className="text-gray-400" />
                  </button>

                  <button
                    onClick={() => setView("privacy_policy")}
                    className="w-full py-3.5 flex items-center justify-between text-left hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Privacy policy</span>
                    <ChevronRight size={14} className="text-gray-400" />
                  </button>
                </div>
              </div>

              {/* Diagnostic Tools Section */}
              <div className={`pt-4 border-t ${
                currentTheme === "dark" ? "border-neutral-850" : "border-gray-100"
              }`}>
                <button
                  onClick={onClearCachedSettings}
                  className="w-full py-2.5 text-center block text-[11px] font-bold text-red-600 bg-red-500/10 hover:bg-red-500/20 rounded-xl transition-colors cursor-pointer"
                >
                  Force clear diagnostic caches
                </button>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 2: ACCOUNT MANAGEMENT SUB-PAGE (Matching User Screenshot 3) */}
        {view === "account_mgmt" && (
          <div>
            {renderHeader(
              "Account management", 
              () => setView("main"), 
              "Make changes to your personal information or account type"
            )}

            <div className="space-y-6">
              <div>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Your account</h3>
                
                <div className="space-y-4">
                  <button 
                    onClick={() => setView("edit_profile")}
                    className="w-full py-3 flex items-center justify-between text-left hover:opacity-80"
                  >
                    <div className="flex flex-col">
                      <span className="font-semibold text-sm">Personal information</span>
                    </div>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  <div className="w-full py-3 flex items-start justify-between text-left">
                    <div className="flex flex-col pr-4">
                      <span className="font-semibold text-sm">Email</span>
                      <span className="text-xs text-gray-400 mt-1 truncate max-w-xs">{currentEmail}</span>
                      <div className="mt-1.5 flex">
                        <span className="bg-emerald-500/20 text-emerald-400 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-500/30 flex items-center gap-1 select-none">
                          <Check size={10} strokeWidth={3} />
                          Confirmed
                        </span>
                      </div>
                    </div>
                    <ChevronRight size={16} className="text-gray-400 self-center" />
                  </div>

                  <button 
                    onClick={() => setView("main")}
                    className="w-full py-3 flex items-start justify-between text-left hover:opacity-80"
                  >
                    <div className="flex flex-col">
                      <span className="font-semibold text-sm">Password</span>
                      <span className="text-xs text-gray-400 mt-1">Change password</span>
                    </div>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  <button 
                    onClick={() => setView("main")}
                    className="w-full py-3 flex items-start justify-between text-left hover:opacity-80"
                  >
                    <div className="flex flex-col">
                      <span className="font-semibold text-sm">Convert to a personal account</span>
                      <span className="text-xs text-gray-400 mt-1">Stop using business features</span>
                    </div>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  {/* Themes setting right inside Account Management */}
                  <div>
                    <span className="font-semibold text-sm block mb-2">Theme</span>
                    <div className="grid grid-cols-2 gap-2 mb-3">
                      <button
                        onClick={() => setCurrentTheme("white")}
                        className={`py-2 text-[11px] font-bold rounded-xl border transition-all ${
                          currentTheme === "white"
                            ? "bg-red-600 border-red-600 text-white"
                            : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                        }`}
                      >
                        ☀️ White Theme
                      </button>
                      <button
                        onClick={() => setCurrentTheme("dark")}
                        className={`py-2 text-[11px] font-bold rounded-xl border transition-all ${
                          currentTheme === "dark"
                            ? "bg-red-650 border-red-600 text-white"
                            : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                        }`}
                      >
                        🌙 Dark Theme
                      </button>
                    </div>
                    <span className="font-semibold text-sm block mb-2">Multi-theme styles</span>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                      <button
                        onClick={() => setCurrentTheme("warm")}
                        className={`py-2 text-[11px] font-bold rounded-xl border transition-all ${
                          currentTheme === "warm"
                            ? "bg-amber-600 border-amber-600 text-white"
                            : "bg-[#fcfbf9] hover:bg-[#faf6f0] text-amber-950 border-amber-200"
                        }`}
                      >
                        Studio Linen
                      </button>
                      <button
                        onClick={() => setCurrentTheme("ocean")}
                        className={`py-2 text-[11px] font-bold rounded-xl border transition-all ${
                          currentTheme === "ocean"
                            ? "bg-sky-600 border-sky-600 text-white"
                            : "bg-sky-50 hover:bg-sky-100 text-sky-900 border-sky-200"
                        }`}
                      >
                        Ocean Mist
                      </button>
                      <button
                        onClick={() => setCurrentTheme("forest")}
                        className={`py-2 text-[11px] font-bold rounded-xl border transition-all ${
                          currentTheme === "forest"
                            ? "bg-emerald-600 border-emerald-600 text-white"
                            : "bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border-emerald-200"
                        }`}
                      >
                        Forest Glow
                      </button>

                      <button
                        onClick={() => setCurrentTheme("candy")}
                        className={`py-2 text-[11px] font-bold rounded-xl border transition-all ${
                          currentTheme === "candy"
                            ? "bg-pink-600 border-pink-600 text-white"
                            : "bg-pink-50 hover:bg-pink-100 text-pink-900 border-pink-200"
                        }`}
                      >
                        Candy Bloom
                      </button>
                      <button
                        onClick={() => setCurrentTheme("midnight")}
                        className={`py-2 text-[11px] font-bold rounded-xl border transition-all ${
                          currentTheme === "midnight"
                            ? "bg-indigo-950 border-indigo-950 text-white"
                            : "bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border-indigo-200"
                        }`}
                      >
                        Midnight Pro
                      </button>
                      <button
                        onClick={() => setCurrentTheme("royal")}
                        className={`py-2 text-[11px] font-bold rounded-xl border transition-all ${
                          currentTheme === "royal"
                            ? "bg-violet-700 border-violet-700 text-white"
                            : "bg-violet-50 hover:bg-violet-100 text-violet-900 border-violet-200"
                        }`}
                      >
                        Royal Violet
                      </button>
                      <button
                        onClick={() => setCurrentTheme("sunset")}
                        className={`py-2 text-[11px] font-bold rounded-xl border transition-all ${
                          currentTheme === "sunset"
                            ? "bg-rose-600 border-rose-600 text-white"
                            : "bg-rose-50 hover:bg-rose-100 text-rose-900 border-rose-200"
                        }`}
                      >
                        Sunset Pop
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className={`pt-4 border-t ${
                currentTheme === "dark" ? "border-neutral-850" : "border-gray-100"
              }`}>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Deactivation and deletion</h3>
                
                <button 
                  onClick={() => setView("main")}
                  className="w-full py-3 flex items-start justify-between text-left hover:opacity-80 group"
                >
                  <div className="flex flex-col">
                    <span className="font-semibold text-sm text-red-500 group-hover:text-red-600 transition-colors">Deactivate your account</span>
                    <span className="text-xs text-gray-400 mt-1">Temporarily hide your profile, Pins and boards</span>
                  </div>
                  <ChevronRight size={16} className="text-gray-400" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 3: EDIT PROFILE MODULE */}
        {view === "edit_profile" && (
          <div>
            {renderHeader("Edit profile", () => setView("main"), "Manage your public facing builder attributes")}

            {/* Profile Avatar Photo File Loader (saves permanently) */}
            <div className="flex flex-col items-center mb-6 p-4 rounded-2xl bg-gray-500/5 select-none border border-gray-150/5 text-center">
              <div className="relative group/avatar mb-3.5">
                <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-red-500/10 relative shadow-sm shrink-0">
                  <img
                    src={user?.photoURL || avatarPlaceholder(user?.displayName || user?.username || "Hi Photos")}
                    alt={user?.displayName}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <label 
                  htmlFor="settings-avatar-uploader"
                  className="absolute inset-0 bg-black/60 rounded-full opacity-0 group-hover/avatar:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[10px] font-bold cursor-pointer"
                >
                  <Camera size={16} className="mb-0.5" />
                  <span>Upload File</span>
                </label>
              </div>
              <input 
                id="settings-avatar-uploader" 
                type="file" 
                accept="image/*"
                onChange={onProfileImageUpload}
                className="hidden" 
              />
              <button 
                type="button" 
                onClick={() => document.getElementById("settings-avatar-uploader")?.click()}
                className="px-3.5 py-1.5 bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold rounded-full cursor-pointer flex items-center gap-1 transition-transform active:scale-95 duration-150"
              >
                <Upload size={11} />
                <span>Choose Profile Photo</span>
              </button>
              <span className="text-[9px] text-gray-400 mt-1.5 leading-none block">
                Local JPG, PNG or GIF file. Saved permanently to database.
              </span>
            </div>

            <form onSubmit={async (e) => {
              await onUpdateProfile(e);
              setView("main");
            }} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase mb-1.5">
                  Public Username
                </label>
                <input
                  type="text"
                  required
                  disabled={Boolean(user?.profileDetailsLocked)}
                  value={user?.profileDetailsLocked && user.username ? user.username : displayNameInput}
                  onChange={(e) => setDisplayNameInput(e.target.value)}
                  className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-hidden focus:ring-1 focus:ring-red-500 ${
                    currentTheme === "dark" 
                      ? "bg-neutral-900 border-neutral-700 text-white" 
                      : "bg-white border-gray-200 text-gray-950"
                  }`}
                />
                {user?.profileDetailsLocked && (
                  <p className="mt-1 text-[10px] text-gray-400">Your username is locked after signup so other users always see and search the same name.</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase mb-1.5">
                  About Me / Bio
                </label>
                <textarea
                  rows={3}
                  value={bioInput}
                  onChange={(e) => setBioInput(e.target.value)}
                  placeholder="Tell us about yourself..."
                  className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-hidden focus:ring-1 focus:ring-red-500 resize-none ${
                    currentTheme === "dark" 
                      ? "bg-neutral-900 border-neutral-700 text-white" 
                      : "bg-white border-gray-200 text-gray-950"
                  }`}
                />
              </div>

              <button
                type="submit"
                disabled={updatingProfile}
                className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer transition-colors"
              >
                {updatingProfile ? "Updating Profile..." : "Save details"}
              </button>
            </form>
          </div>
        )}

        {/* VIEW 4: PROFILE VISIBILITY */}
        {view === "visibility" && (
          <div>
            {renderHeader("Profile visibility", () => setView("main"), "Control who sees your aesthetic dashboard")}

            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-500/5">
                <div>
                  <h4 className="font-semibold text-sm">Private Account</h4>
                  <p className="text-xs text-gray-400 mt-0.5">Only approved followers can view your boards and pins</p>
                </div>
                <input
                  type="checkbox"
                  checked={!publicProfile}
                  onChange={(e) => setPublicProfile(!e.target.checked)}
                  className="w-4 h-4 text-red-650 cursor-pointer accent-red-600"
                />
              </div>
              
              <button
                onClick={() => setView("main")}
                className="w-full py-2.5 bg-gray-900 hover:bg-black text-white font-bold text-xs rounded-xl cursor-pointer text-center"
              >
                Close View
              </button>
            </div>
          </div>
        )}

        {/* VIEW 5: REFINE RECOMMENDATIONS */}
        {view === "refine" && (
          <div>
            {renderHeader("Refine your recommendations", () => setView("main"), "Tune your primary UHD masonry algorithm")}

            <div className="space-y-4 text-xs">
              <p className="text-gray-400 leading-relaxed">
                hi photo leverages real-time local search counts to personalize your feed. Toggle your core categories interests:
              </p>
              
              <div className="grid grid-cols-2 gap-2">
                {["Architecture", "Style & Outfits", "Japandi Interiors", "Japandi Gardens", "Sports & Neymar", "Anime Art"].map((topic) => (
                  <button
                    key={topic}
                    onClick={() => setView("main")}
                    className="p-3 text-left bg-gray-500/5 rounded-xl border border-transparent hover:border-red-550 transition-colors"
                  >
                    <span className="font-bold block">{topic}</span>
                    <span className="text-[10px] text-gray-400 mt-1">Tap to booster</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* VIEW 6: DISPLAY SETTINGS */}
        {view === "display" && (
          <div>
            {renderHeader("Display settings", () => setView("main"), "Aesthetic feed spacing overrides")}

            <div className="space-y-6">
              <div>
                <span className="font-semibold text-sm block mb-2">Display Density</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => setGridDensity("comfort")}
                    className={`p-3 text-left rounded-xl border text-xs font-bold transition-all ${
                      gridDensity === "comfort"
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                    }`}
                  >
                    Comfort (2-4 Columns)
                  </button>
                  <button
                    onClick={() => setGridDensity("cozy")}
                    className={`p-3 text-left rounded-xl border text-xs font-bold transition-all ${
                      gridDensity === "cozy"
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                    }`}
                  >
                    Cozy (3-6 Columns)
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-500/5">
                <div>
                  <h4 className="font-semibold text-sm">Language</h4>
                  <p className="text-xs text-gray-400 mt-0.5">App interface language</p>
                </div>
                <select className="text-xs font-bold bg-transparent border border-gray-200 rounded-lg px-2 py-1 cursor-pointer">
                  <option>English</option>
                  <option>Spanish</option>
                  <option>French</option>
                </select>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-500/5">
                <div>
                  <h4 className="font-semibold text-sm">Reduced Motion</h4>
                  <p className="text-xs text-gray-400 mt-0.5">Minimize animations and transitions</p>
                </div>
                <input type="checkbox" className="w-4 h-4 cursor-pointer accent-red-600" />
              </div>
            </div>
          </div>
        )}

        {/* VIEW 7: LINK TO PINTEREST */}
        {view === "link_pinterest" && (
          <div>
            {renderHeader("Link Pinterest account", () => setView("main"), "Add your public Pinterest username or profile URL to your Hi Photos profile")}

            <form onSubmit={handleSavePinterest} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase mb-1.5">
                  Pinterest Username or Profile URL
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400 text-sm select-none">
                    pinterest.com/
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="yourusername or full URL"
                    value={pinterestAccount}
                    onChange={(e) => setPinterestAccount(e.target.value)}
                    className={`w-full pl-[92px] pr-4 py-2.5 rounded-xl border text-sm focus:outline-hidden focus:ring-1 focus:ring-red-500 font-mono ${
                      currentTheme === "dark" 
                        ? "bg-neutral-900 border-neutral-700 text-white" 
                        : "bg-white border-gray-200 text-gray-950"
                    }`}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer transition-colors"
              >
                Connect Pinterest Account
              </button>
            </form>
          </div>
        )}

        {/* VIEW 8: SOCIAL PERMISSIONS */}
        {view === "social_perms" && (
          <div>
            {renderHeader("Social permissions", () => setView("main"), "Moderate community interactions")}

            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-500/5">
                <div>
                  <h4 className="font-semibold text-sm">Allow Comments</h4>
                  <p className="text-xs text-gray-400 mt-0.5">Let other curators comment on your boards & updates</p>
                </div>
                <input
                  type="checkbox"
                  checked={commentsToggle}
                  onChange={(e) => setCommentsToggle(e.target.checked)}
                  className="w-4 h-4 cursor-pointer accent-red-600"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-500/5">
                <div>
                  <h4 className="font-semibold text-sm">Direct Messaging (DMs)</h4>
                  <p className="text-xs text-gray-400 mt-0.5">Enable private DM chats with general creators</p>
                </div>
                <input
                  type="checkbox"
                  checked={dmsToggle}
                  onChange={(e) => setDmsToggle(e.target.checked)}
                  className="w-4 h-4 cursor-pointer accent-red-600"
                />
              </div>

              <button
                onClick={() => setView("main")}
                className="w-full py-2.5 bg-gray-900 hover:bg-black text-white font-bold text-xs rounded-xl cursor-pointer text-center"
              >
                Save Permissions
              </button>
            </div>
          </div>
        )}

        {/* VIEW 9: NOTIFICATIONS */}
        {view === "notifications" && (
          <div>
            {renderHeader("Notifications", () => setView("main"), "Control when hi photo contacts you")}

            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-500/5">
                <div>
                  <h4 className="font-semibold text-sm">Email Notifications</h4>
                  <p className="text-xs text-gray-400 mt-0.5">Weekly recaps of new trending pins</p>
                </div>
                <input
                  type="checkbox"
                  checked={emailNotifToggle}
                  onChange={(e) => setEmailNotifToggle(e.target.checked)}
                  className="w-4 h-4 cursor-pointer accent-red-600"
                />
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-500/5">
                <div>
                  <h4 className="font-semibold text-sm">Application Notifications</h4>
                  <p className="text-xs text-gray-400 mt-0.5">In-app notifications when people comment or save your Pins</p>
                </div>
                <input
                  type="checkbox"
                  checked={pushNotifToggle}
                  onChange={(e) => setPushNotifToggle(e.target.checked)}
                  className="w-4 h-4 cursor-pointer accent-red-600"
                />
              </div>

              <button
                onClick={() => setView("main")}
                className="w-full py-2.5 bg-gray-900 hover:bg-black text-white font-bold text-xs rounded-xl cursor-pointer text-center"
              >
                Update Alerts
              </button>
            </div>
          </div>
        )}

        {/* VIEW 10: PRIVACY AND DATA */}
        {view === "privacy_data" && (
          <div>
            {renderHeader("Privacy and data", () => setView("main"), "Manage standard backup exports")}

            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-500/5">
                <div>
                  <h4 className="font-semibold text-sm">Search Engine Indexing</h4>
                  <p className="text-xs text-gray-400 mt-0.5">Allow public search engines like Google to index your boards</p>
                </div>
                <input
                  type="checkbox"
                  checked={searchIndexToggle}
                  onChange={(e) => setSearchIndexToggle(e.target.checked)}
                  className="w-4 h-4 cursor-pointer accent-red-600"
                />
              </div>

              <div className="p-3 bg-gray-500/5 rounded-xl flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-sm">Download your information</h4>
                  <span className="text-[10px] text-gray-400">Request a catalog ZIP copy of your created pins and board lists</span>
                </div>
                <button
                  onClick={() => setView("main")}
                  className="px-3 py-1.5 bg-gray-800 hover:bg-black text-white text-[11px] font-bold rounded-lg"
                >
                  Request Download
                </button>
              </div>

              <button
                onClick={() => setView("main")}
                className="w-full py-2.5 bg-gray-900 hover:bg-black text-white font-bold text-xs rounded-xl cursor-pointer text-center"
              >
                Close View
              </button>
            </div>
          </div>
        )}

        {/* SUPPORT: HELP CENTER */}
        {view === "help_center" && (
          <div>
            {renderHeader("Hi Photos Help center", () => setView("main"), "Get app help and live-chat with the Hi Photos admin team")}

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-blue-500/5 border border-blue-500/10">
                  <h4 className="text-sm font-bold flex items-center gap-2"><HelpCircle size={15} className="text-blue-500" /> How Hi Photos works</h4>
                  <p className="text-xs text-gray-400 mt-1">Discover inspiration, create media posts, save boards, follow profiles, chat in DMs, and use Pina AI.</p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/10">
                  <h4 className="text-sm font-bold flex items-center gap-2"><Send size={15} className="text-emerald-500" /> Contact admin</h4>
                  <p className="text-xs text-gray-400 mt-1">Send account issues, signup help, reports, safety requests, or feedback straight to the admin console.</p>
                </div>
              </div>

              <SupportChatBox user={user} currentTheme={currentTheme} title="Help center live chat" />
            </div>
          </div>
        )}

        {/* SUPPORT: TERMS OF SERVICE */}
        {view === "terms_service" && (
          <div>
            {renderHeader("Hi Photos Terms of service", () => setView("main"), "Plain-language rules for using this app")}

            <div className="space-y-4 text-sm leading-relaxed">
              <section className="p-4 rounded-2xl bg-gray-500/5">
                <h3 className="font-black mb-2">1. Your account</h3>
                <p className="text-gray-500 dark:text-gray-400">Use accurate signup details, keep your login secure, and do not impersonate another creator or admin.</p>
              </section>
              <section className="p-4 rounded-2xl bg-gray-500/5">
                <h3 className="font-black mb-2">2. Your content</h3>
                <p className="text-gray-500 dark:text-gray-400">Only upload media you own or have permission to share. Do not post harmful, abusive, illegal, or privacy-violating content.</p>
              </section>
              <section className="p-4 rounded-2xl bg-gray-500/5">
                <h3 className="font-black mb-2">3. Community behavior</h3>
                <p className="text-gray-500 dark:text-gray-400">Treat other users respectfully in comments, DMs, support chat, and community rooms. Reports can be reviewed by admins.</p>
              </section>
              <section className="p-4 rounded-2xl bg-gray-500/5">
                <h3 className="font-black mb-2">4. Admin actions</h3>
                <p className="text-gray-500 dark:text-gray-400">Admins may review reports, answer support requests, remove unsafe content, or limit accounts that break these rules.</p>
              </section>
            </div>
          </div>
        )}

        {/* SUPPORT: PRIVACY POLICY */}
        {view === "privacy_policy" && (
          <div>
            {renderHeader("Hi Photos Privacy policy", () => setView("main"), "How this app handles profile, post, chat, and support data")}

            <div className="space-y-4 text-sm leading-relaxed">
              <section className="p-4 rounded-2xl bg-gray-500/5">
                <h3 className="font-black mb-2">Information we use</h3>
                <p className="text-gray-500 dark:text-gray-400">Hi Photos stores your profile, posts, boards, follows, notifications, chat messages, and support requests so the app can work across sessions.</p>
              </section>
              <section className="p-4 rounded-2xl bg-gray-500/5">
                <h3 className="font-black mb-2">Support and reports</h3>
                <p className="text-gray-500 dark:text-gray-400">Messages sent through Help center or the floating assistant can be viewed by admins so they can reply, investigate reports, and improve safety.</p>
              </section>
              <section className="p-4 rounded-2xl bg-gray-500/5">
                <h3 className="font-black mb-2">Your controls</h3>
                <p className="text-gray-500 dark:text-gray-400">You can update profile details, manage notifications, request a data download, and contact admin support from this Settings page.</p>
              </section>
              <section className="p-4 rounded-2xl bg-gray-500/5">
                <h3 className="font-black mb-2">Local fallback</h3>
                <p className="text-gray-500 dark:text-gray-400">When cloud services are unavailable, Hi Photos may keep app data in browser storage so your experience continues offline.</p>
              </section>
            </div>
          </div>
        )}

        {/* VIEW 11: REPORTS AND VIOLATIONS CENTER */}
        {view === "reports_center" && (
          <div>
            {renderHeader("Reports and violations center", () => setView("main"), "View account status and trust scores")}

            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#e6fcf5] border border-emerald-100 text-emerald-850 text-xs flex items-start gap-2.5">
                <Check size={18} className="text-emerald-500 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold">No active community violations found</h4>
                  <p className="text-emerald-700/80 mt-1">Excellent! Your profile keeps a perfect standing. Thanks for contributing rich, clean aesthetics!</p>
                </div>
              </div>

              <div className="p-3 bg-gray-500/5 rounded-xl">
                <h4 className="font-semibold text-sm">Verification Status</h4>
                <p className="text-xs text-gray-400 mt-0.5">Verified creator: ✅ Badge active</p>
              </div>

              <button
                onClick={() => setView("main")}
                className="w-full py-2.5 bg-gray-900 hover:bg-black text-white font-bold text-xs rounded-xl cursor-pointer text-center"
              >
                Return to Settings
              </button>
            </div>
          </div>
        )}

        {/* VIEW 12: ADD / SWITCH ACCOUNT */}
        {view === "add_account" && (
          <div>
            {renderHeader("Account Switcher", () => setView("main"), "Add or switch between accounts")}

            <div className="space-y-4 text-xs font-sans">
              {/* Current account */}
              {user && (
                <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20">
                  <p className="text-[10px] font-bold uppercase text-blue-500 mb-1">Current Account</p>
                  <p className="font-bold text-sm">{user.displayName || user.username || user.email}</p>
                  <p className="text-[11px] text-gray-400">{user.email || "No email"}</p>
                </div>
              )}

              {/* Stored accounts */}
              {(() => {
                const stored = readStoredAccounts();
                if (stored.length <= 1) return (
                  <p className="text-[11px] text-gray-400">No other accounts stored. Sign up or log in with another email to add it.</p>
                );
                return stored.map((account) => (
                  <div
                    key={account.email}
                    onClick={() => switchAccount(account.email)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${
                      account.email === user?.email
                        ? "bg-blue-500/10 border-blue-500/20"
                        : "bg-gray-500/5 border-gray-100 hover:bg-gray-100"
                    }`}
                  >
                    <p className="font-bold text-sm">{account.displayName || account.email.split("@")[0]}</p>
                    <p className="text-[11px] text-gray-400">{account.email}</p>
                    {account.email === user?.email && <span className="text-[10px] text-blue-500 font-bold mt-1 inline-block">Active</span>}
                  </div>
                ));
              })()}

              <button
                onClick={() => { void onSignOut(); }}
                className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-xl cursor-pointer text-center"
              >
                Log out of all accounts
              </button>
            </div>
          </div>
        )}

        {/* VIEW 13: SECURITY */}
        {view === "security" && (
          <div>
            {renderHeader("Security", () => setView("main"), "Secure access protocols & logs")}

            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-500/5">
                <div>
                  <h4 className="font-semibold text-sm">Two-Factor Authentication (2FA)</h4>
                  <p className="text-xs text-gray-400 mt-0.5">Require multi-factor codes on unknown login attempts</p>
                </div>
                <input
                  type="checkbox"
                  checked={twoFactorToggle}
                  onChange={(e) => setTwoFactorToggle(e.target.checked)}
                  className="w-4 h-4 cursor-pointer accent-red-600"
                />
              </div>

              <div className="p-3 bg-gray-500/5 rounded-xl text-xs">
                <h4 className="font-semibold text-sm">Active Session Logs</h4>
                <div className="mt-2 space-y-1 text-[11px] text-gray-400">
                  <div className="flex items-center justify-between">
                    <span>Chrome / London, UK</span>
                    <span className="text-emerald-500 font-bold select-none">• Active now</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>iOS App / London, UK</span>
                    <span>Last active: 9 mins ago</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setView("main")}
                className="w-full py-2.5 bg-gray-900 hover:bg-black text-white font-bold text-xs rounded-xl cursor-pointer text-center"
              >
                Close Security Panel
              </button>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
