import { safeStorage } from "../utils/browserStorage";
import React, { useState } from "react";
import { 
  ArrowLeft, 
  Share2, 
  ShieldCheck, 
  ImageIcon, 
  Camera,
  Check, 
  FolderHeart, 
  FileText, 
  Grid,
  MessageCircle,
  UserPlus,
  UserCheck,
  ExternalLink,
  Hand,
  X
} from "lucide-react";
import { UserProfile, Board, Pin } from "../types";
import BoardView from "./BoardView";
import { formatCompactCount } from "../utils/formatCounts";
const avatarPlaceholder = (name: string) => {
  const initial = (name || "H").trim().charAt(0).toUpperCase() || "H";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f43f5e"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#g)"/><text x="60" y="76" text-anchor="middle" font-family="Arial,sans-serif" font-size="54" font-weight="700" fill="#fff">${initial}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};



type FollowRelationship = {
  id?: string;
  followerId: string;
  followingId: string;
  createdAt?: string;
};

interface ProfileLayoutProps {
  user: UserProfile | null;
  viewingUserProfile: UserProfile | null;
  onNavigateBack: () => void;
  onEditProfileTrigger: () => void;
  boards: Board[];
  pinsCatalog: Pin[];
  onSelectPin: (pinId: string) => void;
  currentTheme: "white" | "dark" | "warm" | "ocean" | "forest" | "sunset" | "candy" | "midnight" | "royal";
  handleProfileImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  handleProfileCoverUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  updatingProfile: boolean;
  onCreateBoard: (name: string, description: string) => Promise<void>;
  onDeleteBoard: (boardId: string) => Promise<void>;
  
  // Follow and Direct Messaging props
  isFollowing?: boolean;
  onFollowToggle?: () => Promise<void>;
  onStartDirectChat?: (targetUser: UserProfile) => void;
  followerCount?: number;
  followingCount?: number;
  onPokeUser?: (targetUser: UserProfile) => void;
  profileShareUrl?: string;
  allUsersList?: UserProfile[];
  followsCatalog?: FollowRelationship[];
  onViewUserProfile?: (userId: string, userName: string, userAvatar?: string) => void;
}

export default function ProfileLayout({
  user,
  viewingUserProfile,
  onNavigateBack,
  onEditProfileTrigger,
  boards,
  pinsCatalog,
  onSelectPin,
  currentTheme,
  handleProfileImageUpload,
  handleProfileCoverUpload,
  updatingProfile,
  onCreateBoard,
  onDeleteBoard,
  
  isFollowing = false,
  onFollowToggle,
  onStartDirectChat,
  followerCount = 0,
  followingCount = 0,
  onPokeUser,
  profileShareUrl,
  allUsersList = [],
  followsCatalog = [],
  onViewUserProfile
}: ProfileLayoutProps) {
  const [profileSubTab, setProfileSubTab] = useState<"created" | "saved">("created");
  const [bioExpanded, setBioExpanded] = useState(false);
  const [storyViewer, setStoryViewer] = useState<any | null>(null);
  const [socialListType, setSocialListType] = useState<"followers" | "following" | null>(null);

  const activeProfile = viewingUserProfile || user;

  if (!activeProfile) {
    return (
      <div className="py-20 text-center flex flex-col items-center justify-center font-sans">
        <p className="font-bold text-gray-500 text-sm">Please sign in to view this profile workspace.</p>
        <button 
          onClick={onNavigateBack}
          className="mt-4 px-6 py-2 bg-red-650 cursor-pointer text-white rounded-full text-xs font-bold shadow-md"
        >
          Return to Feed
        </button>
      </div>
    );
  }

  // Derived attributes matching the exact screenshot look
  const cleanEmailPrefix = activeProfile.id?.substring(0, 8);
  const rawUsername = activeProfile.username
    ? activeProfile.username.replace(/^@+/, "")
    : activeProfile.displayName
      ? activeProfile.displayName.toLowerCase().replace(/\s+/g, "")
      : `user_${cleanEmailPrefix}`;
  const storedPinterest = typeof window !== "undefined" 
    ? safeStorage.getItem(`hi_photo_pinterest_acc_${activeProfile.id}`) || safeStorage.getItem("hi_photo_pinterest_acc") || ""
    : "";
  const pinterestHandle = (activeProfile.pinterestUrl || storedPinterest).trim().replace(/^@/, "");
  const pinterestHref = pinterestHandle.startsWith("http")
    ? pinterestHandle
    : `https://www.pinterest.com/${pinterestHandle.replace(/^pinterest\.com\//, "")}`;

  // Filter Pins (sorted chronological newest-first)
  const profileStories = (() => {
    try {
      const parsed = JSON.parse(safeStorage.getItem("hi_photo_stories") || "[]");
      return Array.isArray(parsed)
        ? parsed.filter((story: any) => story.authorId === activeProfile.id).sort((a: any, b: any) => (b.createdAt || "").localeCompare(a.createdAt || ""))
        : [];
    } catch {
      return [];
    }
  })();

  const createdPins = pinsCatalog
    .filter(p => p.authorId === activeProfile.id)
    .sort((a, b) => {
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return bTime - aTime;
    });

  const getUserById = (userId: string) => allUsersList.find((candidate) => candidate.id === userId);
  const getDisplayProfile = (userId: string): UserProfile => {
    const knownUser = getUserById(userId);
    if (knownUser) return knownUser;
    return {
      id: userId,
      displayName: "Hi Photos User",
      photoURL: `https://api.dicebear.com/7.x/adventurer/svg?seed=${userId}`,
      bio: "Hi Photos creator",
      createdAt: new Date().toISOString(),
    };
  };
  const uniqueRelationshipProfiles = (relationshipIds: string[]) => {
    const seen = new Set<string>();
    return relationshipIds
      .filter((userId) => {
        if (!userId || seen.has(userId)) return false;
        seen.add(userId);
        return true;
      })
      .map(getDisplayProfile);
  };
  const followerProfiles = uniqueRelationshipProfiles(
    followsCatalog
      .filter((follow) => follow.followingId === activeProfile.id)
      .map((follow) => follow.followerId)
  );
  const followingProfiles = uniqueRelationshipProfiles(
    followsCatalog
      .filter((follow) => follow.followerId === activeProfile.id)
      .map((follow) => follow.followingId)
  );
  const socialProfiles = socialListType === "followers" ? followerProfiles : followingProfiles;
  const socialTitle = socialListType === "followers" ? "Followers" : "Following";
  const socialEmptyText = socialListType === "followers"
    ? "No follower profiles are available yet."
    : "No followed profiles are available yet.";

  const handleOpenSocialProfile = (profile: UserProfile) => {
    setSocialListType(null);
    onViewUserProfile?.(profile.id, profile.displayName || "Hi Photos User", profile.photoURL);
  };

  const profileUrl = profileShareUrl || `${window.location.origin}${window.location.pathname}?userId=${encodeURIComponent(activeProfile.id)}`;

  const handleShareProfile = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(profileUrl);
      alert("Profile link copied. Anyone who opens it will land on this profile.");
    } else {
      alert(`Profile link: ${profileUrl}`);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto py-5 px-3 md:px-6 grow animate-fade-in font-sans">
      <div className={`border rounded-3xl overflow-hidden transition-all duration-300 shadow-3xs ${
        currentTheme === "dark" 
          ? "bg-black border-neutral-850 text-white" 
          : "bg-white border-gray-150 text-gray-900"
      }`}>
        
        {/* PROFILE HEADER (Matching User Screenshot 3) */}
        <div className="flex items-center justify-between pb-4 mb-6">
          <button
            onClick={onNavigateBack}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${
              currentTheme === "dark"
                ? "bg-neutral-850 hover:bg-neutral-800 text-white border border-neutral-700"
                : "bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-150"
            }`}
            title="Go Back"
          >
            <ArrowLeft size={16} />
          </button>

          <button
            onClick={handleShareProfile}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${
              currentTheme === "dark"
                ? "bg-neutral-850 hover:bg-neutral-800 text-white border border-neutral-700"
                : "bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-150"
            }`}
            title="Share Profile"
          >
            <Share2 size={16} />
          </button>
        </div>

        {/* X-style cover photo banner */}
        <div className="relative h-40 sm:h-52 overflow-hidden bg-gradient-to-br from-neutral-700 via-neutral-800 to-black">
          {activeProfile.coverURL ? <img src={activeProfile.coverURL} alt="Profile cover" className="h-full w-full object-cover" /> : <div className="h-full w-full bg-gradient-to-br from-neutral-700 via-neutral-800 to-black" />}
          {!viewingUserProfile && <label htmlFor="profile-cover-uploader-file" className="absolute bottom-3 right-3 inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/55 px-3 py-2 text-[11px] font-semibold text-white backdrop-blur cursor-pointer"><Camera size={14}/> Add cover</label>}
          <input id="profile-cover-uploader-file" type="file" accept="image/*" onChange={handleProfileCoverUpload} className="hidden" />
        </div>

        {/* PROFILE CARD CENTRAL CONTAINER */}
        <div className="flex flex-col items-center text-center px-5 md:px-8">
          
          {/* Avatar Profile Uploader */}
          <div className="relative group/avatar mb-4 -mt-16 self-start">
            <button
              type="button"
              onClick={() => profileStories[0] && setStoryViewer(profileStories[0])}
              title={profileStories.length ? "View latest story" : "No story yet"}
              className={`w-28 h-28 rounded-full overflow-hidden border-4 shrink-0 relative shadow-sm ${profileStories.length ? "ring-4 ring-purple-500 ring-offset-2" : ""} ${
              currentTheme === "dark" ? "border-black bg-neutral-900" : "border-white bg-gray-50"
            }`}>
              <img
                src={activeProfile.photoURL || avatarPlaceholder(activeProfile.displayName || activeProfile.username || "Hi Photos")}
                alt={activeProfile.displayName}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
                onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = avatarPlaceholder(activeProfile.displayName || activeProfile.username || "Hi Photos"); }}
              />
            </button>
            {profileStories.length > 0 && (
              <button type="button" onClick={() => setStoryViewer(profileStories[0])} className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-purple-600 px-3 py-1 text-[9px] font-bold text-white shadow-sm">View story</button>
            )}

            {/* Upload capability if viewing current logged in profile */}
            {!viewingUserProfile && (
              <label 
                className="absolute inset-0 bg-black/60 rounded-full opacity-0 group-hover/avatar:opacity-100 transition-opacity cursor-pointer flex flex-col items-center justify-center text-white text-[9px] font-bold text-center p-1.5"
                htmlFor="profile-avatar-uploader-file"
              >
                <ImageIcon size={14} className="mb-0.5" />
                <span>Change Image</span>
              </label>
            )}
            <input
              id="profile-avatar-uploader-file"
              type="file"
              accept="image/*"
              onChange={handleProfileImageUpload}
              className="hidden"
            />
          </div>

          {/* User Display Info & Badge */}
          {(() => {
            const isVerifiedAccount = 
              activeProfile.isVerified || 
              activeProfile.id === "admin" ||
              activeProfile.displayName?.toLowerCase().includes("akewusholaabdulbakri") ||
              activeProfile.id === "akewusholaabdulbakri";

            return (
              <div className="flex items-center gap-1.5 justify-center mb-1">
                <h1 className="text-2xl font-display font-extrabold tracking-tight leading-none text-center">
                  {activeProfile.displayName || "Anon VZN"}
                </h1>
                {isVerifiedAccount && (
                  <span className="bg-blue-500 text-white rounded-full p-0.5 inline-flex items-center justify-center shrink-0 w-5 h-5 shadow-xs" title="Verified Creator Badge">
                    <Check size={10} strokeWidth={4} className="text-white" />
                  </span>
                )}
              </div>
            );
          })()}

          {/* Username reference (hi-photos/username signature format) */}
          <div className="mt-1 mb-3">
            <button type="button" onClick={handleShareProfile} className="text-xs font-bold tracking-wider font-mono text-red-650 bg-red-500/10 dark:bg-red-500/15 border border-red-500/20 px-3 py-1 rounded-full inline-flex items-center gap-1 hover:scale-103 transition-transform cursor-pointer">
              <span>hi-photos/</span>
              <span className="font-extrabold">{rawUsername}</span>
            </button>
          </div>

          {/* Stats count row from Pinterest ui */}
          <div className="mb-4 flex items-center justify-center gap-2 text-xs text-gray-400 font-semibold select-none">
            <button
              type="button"
              onClick={() => setSocialListType("followers")}
              className="rounded-full px-2 py-1 hover:bg-red-500/10 hover:text-red-650 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer transition-colors"
              aria-label="Show followers"
            >
              <span className="font-black text-gray-700 dark:text-gray-200">{formatCompactCount(followerCount)}</span> {followerCount === 1 ? "follower" : "followers"}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setSocialListType("following")}
              className="rounded-full px-2 py-1 hover:bg-red-500/10 hover:text-red-650 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-red-500 cursor-pointer transition-colors"
              aria-label="Show following"
            >
              <span className="font-black text-gray-700 dark:text-gray-200">{formatCompactCount(followingCount)}</span> following
            </button>
          </div>

          {/* Bio line with expander */}
          <div className="max-w-md text-xs text-gray-400 leading-relaxed mb-5">
            {activeProfile.bio ? (
              <div>
                <span className={bioExpanded ? "block" : "line-clamp-2"}>
                  {activeProfile.bio}
                </span>
                {activeProfile.bio.length > 80 && (
                  <button 
                    onClick={() => setBioExpanded(!bioExpanded)}
                    className="text-gray-900 dark:text-gray-100 font-bold ml-1 hover:underline cursor-pointer"
                  >
                    {bioExpanded ? "less" : "more"}
                  </button>
                )}
              </div>
            ) : (
              <span>About this account... <strong className="cursor-pointer" onClick={() => alert("This curator searches design inspirations on hi photo.")}>more</strong></span>
            )}
          </div>

          {pinterestHandle && (
            <a
              href={pinterestHref}
              target="_blank"
              rel="noreferrer"
              className="mb-5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-600 text-white text-[11px] font-extrabold shadow-sm hover:bg-red-700 transition-colors"
            >
              <ExternalLink size={12} />
              <span>Linked Pinterest</span>
            </a>
          )}

          {/* Action trigger: Edit profile OR Follow + Message */}
          {!viewingUserProfile ? (
            <button
              id="profile-edit-btn"
              onClick={onEditProfileTrigger}
              className={`px-6 py-2.5 text-xs font-bold rounded-full transition-transform active:scale-95 cursor-pointer mb-8 relative ${
                currentTheme === "dark"
                  ? "bg-neutral-850 hover:bg-neutral-800 text-white border border-neutral-700"
                  : "bg-gray-100 hover:bg-gray-150 text-gray-800 border border-gray-150"
              }`}
            >
              Edit profile
            </button>
          ) : (
            <div className="flex flex-wrap justify-center gap-3 mb-8">
              {/* Follow Button */}
              <button
                id="profile-follow-btn"
                onClick={onFollowToggle}
                className={`px-6 py-2.5 text-xs font-bold rounded-full transition-transform active:scale-95 cursor-pointer flex items-center gap-1.5 ${
                  isFollowing
                    ? "bg-gray-200 text-gray-800 hover:bg-gray-300"
                    : "bg-red-600 text-white hover:bg-red-700 shadow-sm"
                }`}
              >
                {isFollowing ? (
                  <>
                    <UserCheck size={14} />
                    <span>Following</span>
                  </>
                ) : (
                  <>
                    <UserPlus size={14} />
                    <span>Follow</span>
                  </>
                )}
              </button>


              <button
                id="profile-poke-btn"
                onClick={() => onPokeUser?.(viewingUserProfile)}
                className="px-6 py-2.5 text-xs font-bold rounded-full transition-transform active:scale-95 cursor-pointer flex items-center gap-1.5 bg-amber-100 text-amber-800 hover:bg-amber-200 border border-amber-200"
              >
                <Hand size={14} />
                <span>Poke</span>
              </button>

              {/* Message Button */}
              <button
                id="profile-message-btn"
                onClick={() => onStartDirectChat?.(viewingUserProfile)}
                className={`px-6 py-2.5 text-xs font-bold rounded-full transition-transform active:scale-95 cursor-pointer flex items-center gap-1.5 ${
                  currentTheme === "dark"
                    ? "bg-neutral-850 hover:bg-neutral-800 text-white border border-neutral-700"
                    : "bg-gray-100 hover:bg-gray-150 text-gray-800 border border-gray-150"
                }`}
              >
                <MessageCircle size={14} />
                <span>Message</span>
              </button>
            </div>
          )}
        </div>

        {/* TABS SELECTOR SYSTEM (Screenshot 3 Created / Saved tabs) */}
        <div className="pb-10">
          <div className={`flex justify-center border-b mb-6 focus:outline-hidden ${
            currentTheme === "dark" ? "border-neutral-850" : "border-gray-100"
          }`}>
            <div className="flex gap-8 relative">
              <button
                onClick={() => setProfileSubTab("created")}
                className={`pb-3 text-xs font-bold transition-all relative cursor-pointer ${
                  profileSubTab === "created" 
                    ? "text-red-650" 
                    : "text-gray-400 hover:text-gray-600"
                }`}
              >
                Created
                {profileSubTab === "created" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-red-650 rounded-full animate-pulse" />
                )}
              </button>

              <button
                onClick={() => setProfileSubTab("saved")}
                className={`pb-3 text-xs font-bold transition-all relative cursor-pointer ${
                  profileSubTab === "saved" 
                    ? "text-red-650" 
                    : "text-gray-400 hover:text-gray-600"
                }`}
              >
                Saved
                {profileSubTab === "saved" && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-red-650 rounded-full animate-pulse" />
                )}
              </button>
            </div>
          </div>

          {/* SUB-TABS VIEWER AREA */}
          <div className="animate-fade-in">
            {profileSubTab === "created" && (
              <div>
                {createdPins.length === 0 ? (
                  <div className="text-center py-12 bg-gray-500/5 rounded-2xl border border-dashed border-gray-100/5 px-4">
                    <p className="text-xs text-gray-400 italic">No custom pin uploads yet.</p>
                    <p className="text-[10px] text-gray-500 mt-1">Pins you create/upload on the app appear here under your portfolio.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {createdPins.map(pin => (
                      <div 
                        id={`p-created-${pin.id}`}
                        key={pin.id} 
                        onClick={() => onSelectPin(pin.id)}
                        className={`group cursor-zoom-in text-left p-2 rounded-2xl border hover:shadow-2xs transition-all relative ${
                          currentTheme === "dark" 
                            ? "bg-neutral-900 border-neutral-800"
                            : "bg-gray-50 border-gray-150"
                        }`}
                      >
                        <div className="aspect-[4/5] rounded-xl overflow-hidden bg-gray-200 mb-1.5">
                          <img
                            src={pin.imageUrl || "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=900&q=80"}
                            alt={pin.title}
                            className="w-full h-full object-cover group-hover:scale-103 duration-300 transition-transform"
                            referrerPolicy="no-referrer"
                            onError={(e) => { (e.currentTarget as HTMLImageElement).src = "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=900&q=80"; }}
                          />
                        </div>
                        <h4 className="text-[11px] font-bold truncate leading-none">{pin.title}</h4>
                        <span className="text-[8px] text-gray-400 block mt-0.5 truncate uppercase tracking-widest font-mono">{pin.category}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {profileSubTab === "saved" && (
              <div>
                <BoardView
                  boards={boards}
                  pinsCatalog={pinsCatalog}
                  onCreateBoard={onCreateBoard}
                  onDeleteBoard={onDeleteBoard}
                  onSelectPin={onSelectPin}
                />
              </div>
            )}
          </div>
        </div>

      </div>
      {socialListType && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="profile-social-list-title">
          <div className={`w-full max-w-md overflow-hidden rounded-3xl shadow-2xl border ${
            currentTheme === "dark"
              ? "bg-neutral-950 border-neutral-800 text-white"
              : "bg-white border-gray-150 text-gray-950"
          }`}>
            <div className={`flex items-center justify-between border-b p-4 ${currentTheme === "dark" ? "border-neutral-800" : "border-gray-100"}`}>
              <div>
                <h3 id="profile-social-list-title" className="text-sm font-black tracking-tight">{socialTitle}</h3>
                <p className="mt-0.5 text-[10px] font-semibold text-gray-400">Tap a person to view their profile.</p>
              </div>
              <button
                type="button"
                onClick={() => setSocialListType(null)}
                className={`rounded-full p-2 transition-colors cursor-pointer ${currentTheme === "dark" ? "bg-neutral-900 hover:bg-neutral-800" : "bg-gray-100 hover:bg-gray-200"}`}
                aria-label="Close social list"
              >
                <X size={16} />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-3">
              {socialProfiles.length === 0 ? (
                <div className={`rounded-2xl border border-dashed p-6 text-center ${currentTheme === "dark" ? "border-neutral-800 bg-neutral-900/70" : "border-gray-150 bg-gray-50"}`}>
                  <p className="text-xs font-bold text-gray-500">{socialEmptyText}</p>
                  <p className="mt-1 text-[10px] text-gray-400">Real follow connections will show here as soon as people follow each other.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {socialProfiles.map((profile) => (
                    <button
                      key={`${socialListType}-${profile.id}`}
                      type="button"
                      onClick={() => handleOpenSocialProfile(profile)}
                      className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left transition-all cursor-pointer hover:scale-[1.01] ${
                        currentTheme === "dark"
                          ? "hover:bg-neutral-900 border border-neutral-900"
                          : "hover:bg-red-50 border border-transparent hover:border-red-100"
                      }`}
                    >
                      <img
                        src={profile.photoURL || avatarPlaceholder(profile.displayName || "Hi Photos")}
                        alt={profile.displayName || "Hi Photos User"}
                        className="h-11 w-11 rounded-full object-cover border border-white/60 bg-gray-100 shadow-xs"
                        referrerPolicy="no-referrer"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).src = `https://api.dicebear.com/7.x/adventurer/svg?seed=${profile.id}`; }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-black">{profile.displayName || "Hi Photos User"}</p>
                        <p className="truncate text-[10px] font-semibold text-gray-400">hi-photos/{(profile.displayName || profile.id).toLowerCase().replace(/\s+/g, "")}</p>
                      </div>
                      <ExternalLink size={14} className="shrink-0 text-red-500" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {storyViewer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm overflow-hidden rounded-3xl bg-black text-white shadow-2xl">
            <div className="flex items-center justify-between p-3">
              <div className="flex items-center gap-2 min-w-0">
                <img src={storyViewer.authorAvatar} alt={storyViewer.authorName} className="h-8 w-8 rounded-full object-cover bg-white" />
                <div className="min-w-0"><p className="truncate text-xs font-bold">{storyViewer.authorName}</p><p className="text-[9px] text-white/60">{new Date(storyViewer.createdAt).toLocaleString()}</p></div>
              </div>
              <button type="button" onClick={() => setStoryViewer(null)} className="rounded-full bg-white/10 p-2 hover:bg-white/20">×</button>
            </div>
            <img src={storyViewer.imageUrl} alt="Story status" className="max-h-[70vh] w-full object-contain bg-black" />
            <p className="p-3 text-center text-xs font-semibold">{storyViewer.title}</p>
            {Array.isArray(storyViewer.viewers) && storyViewer.viewers.length > 0 && (
              <div className="border-t border-white/10 p-3 text-[10px] text-white/70">
                <p className="mb-1 font-bold text-white">Viewed by {storyViewer.viewers.length}</p>
                <div className="max-h-24 overflow-y-auto space-y-1">{storyViewer.viewers.map((viewer: any) => <p key={viewer.id}>• {viewer.displayName || viewer.id}</p>)}</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
