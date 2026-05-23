import React, { useEffect, useState } from "react";
import { 
  ChevronRight, 
  ArrowLeft, 
  ExternalLink, 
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
  Laptop
} from "lucide-react";
import { UserProfile } from "../types";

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
  | "add_account" 
  | "security";

interface SettingsPanelProps {
  user: UserProfile | null;
  currentTheme: "standard" | "cosmic" | "warm" | "ocean" | "sunset" | "forest";
  setCurrentTheme: (theme: "standard" | "cosmic" | "warm" | "ocean" | "sunset" | "forest") => void;
  gridDensity: "comfort" | "cozy";
  setGridDensity: (density: "comfort" | "cozy") => void;
  displayNameInput: string;
  setDisplayNameInput: (name: string) => void;
  bioInput: string;
  setBioInput: (bio: string) => void;
  updatingProfile: boolean;
  onUpdateProfile: (e: React.FormEvent) => Promise<void>;
  onProfileImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  onSignOut: () => Promise<void>;
  onClearCachedSettings: () => void;
  onBackToFeed: () => void;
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
  onProfileImageUpload,
  onSignOut,
  onClearCachedSettings,
  onBackToFeed
}: SettingsPanelProps) {
  const [view, setView] = useState<SettingsView>("main");
  const [publicProfile, setPublicProfile] = useState(true);
  const [pinterestAccount, setPinterestAccount] = useState(() => {
    return localStorage.getItem("hi_photo_pinterest_acc") || "";
  });
  
  // Custom states for interactive simulation
  const [commentsToggle, setCommentsToggle] = useState(() => localStorage.getItem("hi_photo_comments_toggle") !== "false");
  const [dmsToggle, setDmsToggle] = useState(() => localStorage.getItem("hi_photo_dms_toggle") !== "false");
  const [emailNotifToggle, setEmailNotifToggle] = useState(() => localStorage.getItem("hi_photo_email_notif") !== "false");
  const [pushNotifToggle, setPushNotifToggle] = useState(() => localStorage.getItem("hi_photo_push_notif") !== "false");
  const [searchIndexToggle, setSearchIndexToggle] = useState(() => localStorage.getItem("hi_photo_search_index") !== "false");
  const [twoFactorToggle, setTwoFactorToggle] = useState(() => localStorage.getItem("hi_photo_2fa") === "true");



  useEffect(() => { localStorage.setItem("hi_photo_comments_toggle", String(commentsToggle)); }, [commentsToggle]);
  useEffect(() => { localStorage.setItem("hi_photo_dms_toggle", String(dmsToggle)); }, [dmsToggle]);
  useEffect(() => { localStorage.setItem("hi_photo_email_notif", String(emailNotifToggle)); }, [emailNotifToggle]);
  useEffect(() => { localStorage.setItem("hi_photo_push_notif", String(pushNotifToggle)); }, [pushNotifToggle]);
  useEffect(() => { localStorage.setItem("hi_photo_search_index", String(searchIndexToggle)); }, [searchIndexToggle]);
  useEffect(() => { localStorage.setItem("hi_photo_2fa", String(twoFactorToggle)); }, [twoFactorToggle]);

  const handleSavePinterest = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem("hi_photo_pinterest_acc", pinterestAccount);
    alert("Linked with Hi Photos source successfully!");
    setView("main");
  };

  const currentEmail = user?.id ? `${user.id.substring(0, 8)}@gmail.com` : "akewusholaabdulbakri101@gmail.com";
  const userHandle = user?.displayName ? user.displayName.toLowerCase().replace(/\s+/g, "") : "akewusholaabdulbakri";

  const renderHeader = (title: string, onBack: () => void, subtitle?: string) => (
    <div className={`pb-4 mb-6 border-b ${
      currentTheme === "cosmic" ? "border-neutral-800" : "border-gray-150"
    }`}>
      <div className="flex items-center gap-4">
        <button
          onClick={onBack}
          aria-label="Back"
          className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
            currentTheme === "cosmic"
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
        currentTheme === "cosmic" 
          ? "bg-black border-neutral-850 text-white" 
          : "bg-white border-gray-150 text-gray-900"
      }`}>
        
        {/* VIEW 1: MAIN SETTINGS MENU (Matching User Screenshot 1) */}
        {view === "main" && (
          <div>
            {/* Centered header as seen in settings screenshot */}
            <div className={`flex items-center justify-between pb-4 mb-5 border-b ${
              currentTheme === "cosmic" ? "border-neutral-850" : "border-gray-100"
            }`}>
              <button
                onClick={onBackToFeed}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                  currentTheme === "cosmic"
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
                      <span className="font-medium text-sm">Link to Hi Photos Source</span>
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
                  <button
                    onClick={() => setCurrentTheme("warm")}
                    className={`p-3 text-left rounded-xl border text-xs font-bold transition-all ${
                      currentTheme === "warm"
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                    }`}
                  >
                    Warm Beige
                  </button>
                  <button
                    onClick={() => setCurrentTheme("ocean")}
                    className={`p-3 text-left rounded-xl border text-xs font-bold transition-all ${
                      currentTheme === "ocean"
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                    }`}
                  >
                    Ocean Blue
                  </button>
                  <button
                    onClick={() => setCurrentTheme("sunset")}
                    className={`p-3 text-left rounded-xl border text-xs font-bold transition-all ${
                      currentTheme === "sunset"
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                    }`}
                  >
                    Sunset Rose
                  </button>
                  <button
                    onClick={() => setCurrentTheme("forest")}
                    className={`p-3 text-left rounded-xl border text-xs font-bold transition-all ${
                      currentTheme === "forest"
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                    }`}
                  >
                    Forest Mint
                  </button>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2.5">Contact Developer</h3>
                <div className="rounded-2xl border border-gray-200/70 p-3 space-y-1.5 text-xs">
                  <p>Portfolio: <a className="text-red-600 font-semibold" href="https://portfolio-neaterry6s-projects.vercel.app/" target="_blank" rel="noreferrer">portfolio-neaterry6s-projects.vercel.app</a></p>
                  <p>Email: <a className="text-red-600 font-semibold" href="mailto:Akewusholaabdulbakri101@gmail.com">Akewusholaabdulbakri101@gmail.com</a></p>
                  <p>WhatsApp: <a className="text-red-600 font-semibold" href="https://wa.me/2348120478393" target="_blank" rel="noreferrer">+234 812 047 8393</a></p>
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
                  <a
                    href="https://help.pinterest.com/en"
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-3.5 flex items-center justify-between text-left hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Help center</span>
                    <ExternalLink size={14} className="text-gray-400" />
                  </a>

                  <a
                    href="https://policy.pinterest.com/en/terms-of-service"
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-3.5 flex items-center justify-between text-left hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Terms of service</span>
                    <ExternalLink size={14} className="text-gray-400" />
                  </a>

                  <a
                    href="https://policy.pinterest.com/en/privacy-policy"
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-3.5 flex items-center justify-between text-left hover:opacity-85"
                  >
                    <span className="font-medium text-sm">Privacy policy</span>
                    <ExternalLink size={14} className="text-gray-400" />
                  </a>
                </div>
              </div>

              {/* Diagnostic Tools Section */}
              <div className={`pt-4 border-t ${
                currentTheme === "cosmic" ? "border-neutral-850" : "border-gray-100"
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
                    onClick={() => alert("Personal information setup: Country default US, Gender Undefined")}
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
                    onClick={() => alert("Password reset trigger email sent to: " + currentEmail)}
                    className="w-full py-3 flex items-start justify-between text-left hover:opacity-80"
                  >
                    <div className="flex flex-col">
                      <span className="font-semibold text-sm">Password</span>
                      <span className="text-xs text-gray-400 mt-1">Change password</span>
                    </div>
                    <ChevronRight size={16} className="text-gray-400" />
                  </button>

                  <button 
                    onClick={() => alert("Already converted to active premium personal design account.")}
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
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        onClick={() => setCurrentTheme("standard")}
                        className={`py-2 text-[11px] font-bold rounded-xl border transition-all ${
                          currentTheme === "standard"
                            ? "bg-red-600 border-red-600 text-white"
                            : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                        }`}
                      >
                        Cream Light
                      </button>
                      <button
                        onClick={() => setCurrentTheme("cosmic")}
                        className={`py-2 text-[11px] font-bold rounded-xl border transition-all ${
                          currentTheme === "cosmic"
                            ? "bg-red-650 border-red-600 text-white"
                            : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                        }`}
                      >
                        Cosmic Dark
                      </button>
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
                    </div>
                  </div>
                </div>
              </div>

              <div className={`pt-4 border-t ${
                currentTheme === "cosmic" ? "border-neutral-850" : "border-gray-100"
              }`}>
                <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Deactivation and deletion</h3>
                
                <button 
                  onClick={() => alert("Profile deactivation panel activated. Hide Pins, boards, and custom portfolio successfully.")}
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

            <form onSubmit={async (e) => {
              await onUpdateProfile(e);
              setView("main");
            }} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase mb-1.5">
                  Profile Picture
                </label>
                <div className="flex items-center gap-3">
                  <img
                    src={user?.photoURL || "https://api.dicebear.com/7.x/adventurer/svg?seed=profile"}
                    alt="Profile"
                    className="w-14 h-14 rounded-full object-cover border border-gray-200"
                  />
                  <label className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-xs font-semibold cursor-pointer">
                    Upload Photo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void onProfileImageUpload(e)}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase mb-1.5">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={displayNameInput}
                  onChange={(e) => setDisplayNameInput(e.target.value)}
                  className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-hidden focus:ring-1 focus:ring-red-500 ${
                    currentTheme === "cosmic" 
                      ? "bg-neutral-900 border-neutral-700 text-white" 
                      : "bg-white border-gray-200 text-gray-950"
                  }`}
                />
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
                    currentTheme === "cosmic" 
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
              
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {["Architecture", "Style & Outfits", "Japandi Interiors", "Japandi Gardens", "Sports & Neymar", "Anime Art"].map((topic) => (
                  <button
                    key={topic}
                    onClick={() => alert(`Interest in "${topic}" increased!`)}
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
                <span className="font-semibold text-sm block mb-2">App Theme</span>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                  <button
                    onClick={() => setCurrentTheme("standard")}
                    className={`p-3 text-left rounded-xl border text-xs font-bold transition-all ${
                      currentTheme === "standard"
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                    }`}
                  >
                    White Mode
                  </button>
                  <button
                    onClick={() => setCurrentTheme("cosmic")}
                    className={`p-3 text-left rounded-xl border text-xs font-bold transition-all ${
                      currentTheme === "cosmic"
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                    }`}
                  >
                    Dark Mode
                  </button>
                  <button
                    onClick={() => setCurrentTheme("warm")}
                    className={`p-3 text-left rounded-xl border text-xs font-bold transition-all ${
                      currentTheme === "warm"
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                    }`}
                  >
                    Warm Beige
                  </button>
                  <button
                    onClick={() => setCurrentTheme("ocean")}
                    className={`p-3 text-left rounded-xl border text-xs font-bold transition-all ${
                      currentTheme === "ocean"
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                    }`}
                  >
                    Ocean Blue
                  </button>
                  <button
                    onClick={() => setCurrentTheme("sunset")}
                    className={`p-3 text-left rounded-xl border text-xs font-bold transition-all ${
                      currentTheme === "sunset"
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                    }`}
                  >
                    Sunset Rose
                  </button>
                  <button
                    onClick={() => setCurrentTheme("forest")}
                    className={`p-3 text-left rounded-xl border text-xs font-bold transition-all ${
                      currentTheme === "forest"
                        ? "bg-red-600 border-red-600 text-white"
                        : "bg-gray-50 hover:bg-gray-100 text-gray-700 border-gray-250"
                    }`}
                  >
                    Forest Mint
                  </button>
                </div>
              </div>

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
            </div>
          </div>
        )}

        {/* VIEW 7: LINK TO PINTEREST */}
        {view === "link_pinterest" && (
          <div>
            {renderHeader("Link to Hi Photos Source", () => setView("main"), "Sync assets from your real-world Pinterest curation board")}

            <form onSubmit={handleSavePinterest} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase mb-1.5">
                  Hi Photos source username or board URL
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400 text-sm select-none">
                    pinterest.com/
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="yourusername"
                    value={pinterestAccount}
                    onChange={(e) => setPinterestAccount(e.target.value)}
                    className={`w-full pl-[92px] pr-4 py-2.5 rounded-xl border text-sm focus:outline-hidden focus:ring-1 focus:ring-red-500 font-mono ${
                      currentTheme === "cosmic" 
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
                Connect Hi Photos Source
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
                  onClick={() => alert("Preparing download archive... link will be sent to confirmed email address.")}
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

        {/* VIEW 12: ADD ACCOUNT */}
        {view === "add_account" && (
          <div>
            {renderHeader("Add account", () => setView("main"), "Log into alternative creator profile accounts inline")}

            <div className="space-y-4 text-xs font-sans">
              <p className="text-gray-400 leading-relaxed">
                Connect and swap between multiple profiles seamlessly:
              </p>

              <button
                onClick={() => alert("Simulation: Redirecting to alternative authentication terminal")}
                className="w-full py-3 bg-red-600 hover:bg-red-700 text-white font-bold flex items-center justify-center gap-1.5 rounded-xl cursor-pointer"
              >
                <Plus size={16} />
                <span>Add an existing account</span>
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
