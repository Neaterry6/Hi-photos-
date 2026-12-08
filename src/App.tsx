import { safeStorage } from "./utils/browserStorage";
import React, { useState, useEffect, useRef, useContext } from "react";
import { onAuthChange, handleGoogleRedirectResult, isFirebaseReady, signOut, auth, db, setDoc, getDoc, doc, collection, query, orderBy, where, onSnapshot, updateDoc, deleteDoc, getDocs, limit, handleFirebaseError, OperationType, storage, storageRef, uploadBytes, getDownloadURL } from "./firebase_auth";
import { Pin, Board, Tab, UserProfile, SocialGroup, SocialGroupMessage } from "./types";
import { compressImage } from "./utils/imageCompressor";
import { INITIAL_PINS } from "./data";
import { generateInfinityPins } from "./utils/infinity";
import PinCard from "./components/PinCard";
import PinDetailModal from "./components/PinDetailModal";
import AuthModal from "./components/AuthModal";
import BoardView from "./components/BoardView";
import CreatePinView from "./components/CreatePinView";
import CommunityChatroom from "./components/CommunityChatroom";
import AIChatroom from "./components/AIChatroom";
import SettingsPanel from "./components/SettingsPanel";
import ProfileLayout from "./components/ProfileLayout";
import AdminDashboard from "./components/AdminDashboard";
import FloatingAppAssistant from "./components/FloatingAppAssistant";
import TikTokReels from "./components/TikTokReels";
import ReelsHub from "./components/ReelsHub";
import NovelLibrary from "./components/NovelLibrary";
import ImageGenerator from "./components/ImageGenerator";
import ImageEditor from "./components/ImageEditor";
import hiPhotoLogo from "./assets/images/hi_photo_logo_1779652786707.png";
import { realtimeSocket } from "./utils/realtimeSocket";
import { normalizePin } from "./utils/pinDisplay";

// Icons
import {
  Search,
  Home,
  BookOpen,
  Compass,
  FolderHeart,
    MessageSquare,
  Bot,
  User,
  LogOut,
  LogIn,
  Sparkles,
  RefreshCw,
  Plus,
  Settings,
  Grid,
  FileText,
  Bookmark,
  ChevronRight,
  ShieldCheck,
  ShieldAlert,
  Check,
  Image as ImageIcon,
  ArrowLeft,
  X,
  Info,
  Menu,
  Moon,
  Sun,
  Bell,
  BellOff,
  Share2,
  CalendarDays,
  Camera,
  Wand2,
  Palette,
  Film,
  Newspaper,
  Users,
  Crown,
  UserPlus,
  FileUp,
  Vote,
  MapPinned,
  Gamepad2,
  Heart,
  MessageCircle,
  Send
} from "lucide-react";

const MOBILE_BOTTOM_TABS = [
  { id: Tab.EXPLORE, label: "", icon: Home },
  { id: Tab.IMAGE_SEARCH, label: "", icon: Search },
  { id: Tab.REELS, label: "", icon: Compass },
  { id: Tab.CHATROOM, label: "", icon: MessageCircle },
  { id: Tab.PROFILE, label: "", icon: User }
];


const LOCAL_KEYS = {
  pins: "hi_photo_local_pins",
  boards: "hi_photo_local_boards",
  groups: "hi_photo_local_groups",
  follows: "hi_photo_local_follows",
  users: "hi_photo_local_users",
  notifications: "hi_photo_notifications",
  notificationEnabled: "hi_photo_notifications_enabled",
  externalReels: "hi_photo_external_reels"
};

const makeAvatarPlaceholder = (name: string) => {
  const initial = (name || "H").trim().charAt(0).toUpperCase() || "H";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f43f5e"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#g)"/><text x="60" y="76" text-anchor="middle" font-family="Arial,sans-serif" font-size="54" font-weight="700" fill="#fff">${initial}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

const NOTIFICATION_BOARD_TYPES = new Set(["like", "comment", "poke", "join"]);
const isNotificationBoardType = (type?: string) => Boolean(type && NOTIFICATION_BOARD_TYPES.has(type));
const isNotificationBoardItem = (item: any) => isNotificationBoardType(item?.type);

const readLocalArray = <T,>(key: string): T[] => {
  try {
    const parsed = JSON.parse(safeStorage.getItem(key) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeLocalArray = <T,>(key: string, value: T[]) => {
  safeStorage.setItem(key, JSON.stringify(value));
};

const mergeById = <T extends { id: string }>(primary: T[], secondary: T[]): T[] => {
  const seen = new Set<string>();
  return [...primary, ...secondary].filter((item) => {
    if (!item?.id || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
};
/**
 * Accounts registered in this browser.
 *
 * Sign-up writes to `hi_photos_local_auth_accounts` -- an object keyed by email
 * holding whatever profile fields the account was created with -- so a locally
 * registered user still shows up in search, in profile lookups and in the
 * "who wrote this" byline without waiting for a Firestore `users` document.
 *
 * This reader was referenced in three places but never defined, so the app
 * threw `getFirebaseAuthUsers is not defined` while mounting and fell straight
 * into the crash screen instead of rendering the feed. Returning an empty list
 * for a missing or malformed store is deliberate: a browser with no local
 * accounts is the normal case, not an error.
 */
const getFirebaseAuthUsers = (): UserProfile[] => {
  try {
    const raw = safeStorage.getItem("hi_photos_local_auth_accounts");
    if (!raw) return [];
    const stored = JSON.parse(raw);
    if (!stored || typeof stored !== "object") return [];

    const entries: [string, any][] = Array.isArray(stored)
      ? stored.map((value: any, i: number) => [String(i), value])
      : Object.entries(stored as Record<string, any>);

    return entries.reduce<UserProfile[]>((acc, [key, value]) => {
      if (!value || typeof value !== "object") return acc;

      const email = typeof value.email === "string" ? value.email : key;
      const displayName =
        (typeof value.displayName === "string" && value.displayName.trim()) ||
        (typeof value.username === "string" && value.username.trim()) ||
        (email.split("@")[0] || "Hi Photos user");

      const id = value.uid || value.id || email;
      if (!id) return acc;

      acc.push({
        id: String(id),
        email,
        displayName,
        username: value.username || displayName,
        usernameLower: String(value.username || displayName).toLowerCase(),
        photoURL: value.photoURL || value.avatar || "",
        bio: typeof value.bio === "string" ? value.bio : "",
        isAdmin: Boolean(value.isAdmin),
        createdAt: value.createdAt || new Date().toISOString(),
      });
      return acc;
    }, []);
  } catch {
    return [];
  }
};


const EXTENDED_CATEGORIES = [
  "All",
  "Architecture",
  "Design & Art",
  "Travel & Nature",
  "Food & Coffee",
  "Style & Outfits",
  "Wallpapers & Art",
  "Nail Art Ideas",
  "Neymar & Sports",
  "Tom's Icon & Anime"
];

export default function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authDismissed, setAuthDismissed] = useState(false);
  // Google sign-in can come back as a full page redirect. Until that result is
  // consumed we do not know whether the visitor is signed in, so the signed-out
  // UI (and the auth modal) must stay closed.
  const [redirectChecked, setRedirectChecked] = useState(!isFirebaseReady());

  // Tab Navigation state
  const [activeTab, setActiveTab] = useState<Tab>(Tab.EXPLORE);
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);

  useEffect(() => {
    const handleResize = () => {
      const isDesktop = window.innerWidth >= 1024;
      setSidebarOpen(isDesktop);
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Supabase & local pins state
  const [dbPins, setDbPins] = useState<Pin[]>([]);
  const [profilePins, setProfilePins] = useState<Pin[]>([]);
  const [localPins, setLocalPins] = useState<Pin[]>(() => readLocalArray<Pin>(LOCAL_KEYS.pins));
  const [dbBoards, setDbBoards] = useState<Board[]>([]);
  const [localBoards, setLocalBoards] = useState<Board[]>(() => readLocalArray<Board>(LOCAL_KEYS.boards));
  const [groups, setGroups] = useState<SocialGroup[]>(() => readLocalArray<SocialGroup>(LOCAL_KEYS.groups));
  const [groupNameInput, setGroupNameInput] = useState("");
  const [groupDescriptionInput, setGroupDescriptionInput] = useState("");
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([]);
  const [shareTargetGroupId, setShareTargetGroupId] = useState("");
  const [activeGroupId, setActiveGroupId] = useState("");
  const [groupMessageInput, setGroupMessageInput] = useState("");
  const [groupReplyTo, setGroupReplyTo] = useState<SocialGroupMessage["replyTo"] | null>(null);
  const [groupPollQuestion, setGroupPollQuestion] = useState("");
  const [groupPollOptions, setGroupPollOptions] = useState("Yes, No");
  const [groupEventTitle, setGroupEventTitle] = useState("");
  const [groupEventDate, setGroupEventDate] = useState("");

  // Live API Search and Feed Engine
  const [apiPins, setApiPins] = useState<Pin[]>([]);
  const [apiReels, setApiReels] = useState<Pin[]>([]);
  const [externalReels, setExternalReels] = useState<Pin[]>(() => readLocalArray<Pin>(LOCAL_KEYS.externalReels));
  const [reelProxyUrl, setReelProxyUrl] = useState("");
  const [reelProxyLoading, setReelProxyLoading] = useState(false);
  const [apiLoading, setApiLoading] = useState(false);

  // Search and categories state
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [visualSearchOpen, setVisualSearchOpen] = useState(false);
  const [visualSearchPreview, setVisualSearchPreview] = useState("");
  const [visualSearchHint, setVisualSearchHint] = useState("");
  const [visualSearchSummary, setVisualSearchSummary] = useState("");

  // Subtle toast notification state
  const [toast, setToast] = useState<{ message: string; show: boolean }>({ message: "", show: false });
  const showToast = (message: string) => {
    setToast({ message, show: true });
    setTimeout(() => setToast(prev => ({ ...prev, show: false })), 3000);
  };
  const runVisualSearch = async (file?: File | null, sketchHint = visualSearchHint) => {
    const hint = sketchHint.trim();
    const terms = [hint];

    if (file) {
      const reader = new FileReader();
      const preview = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      setVisualSearchPreview(preview);

      const fileWords = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
      terms.push(fileWords);

      const colorWord = await new Promise<string>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");
          canvas.width = 1;
          canvas.height = 1;
          if (!ctx) return resolve("");
          ctx.drawImage(img, 0, 0, 1, 1);
          const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          if (max - min < 28) return resolve(r < 90 ? "black monochrome" : r > 205 ? "white minimalist" : "neutral beige gray");
          if (r === max && g > 120) return resolve("warm golden orange red");
          if (r === max) return resolve("red pink fashion");
          if (g === max) return resolve("green nature interior");
          return resolve("blue ocean sky modern");
        };
        img.onerror = () => resolve("");
        img.src = preview;
      });
      terms.push(colorWord);
      setApiLoading(true);
      try {
        const response = await fetch("/api/reverse-image-search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image: preview })
        });
        const data = response.ok ? await response.json() : null;
        if (Array.isArray(data?.pins) && data.pins.length > 0) {
          setApiPins(data.pins.map(normalizePin));
          if (typeof data.query === "string" && data.query.trim()) terms.push(data.query);
          setVisualSearchSummary(`Google Lens-style search analyzed ${file.name}, found keywords “${data.query || colorWord || "visual match"}”, and fetched ${data.pins.length} related images.`);
        } else {
          setVisualSearchSummary(`Visual Search 2.0 analyzed ${file.name}. Matches are ranked using filename clues, dominant color, tags, titles, and descriptions.`);
        }
      } catch (error) {
        console.warn("Reverse image search unavailable, using local visual matching:", error);
        setVisualSearchSummary(`Visual Search 2.0 analyzed ${file.name}. Live reverse search is unavailable, so local color/style matching is active.`);
      } finally {
        setApiLoading(false);
      }
    } else {
      setVisualSearchSummary("Sketch/text visual search is active. Add a phrase like ‘dark academia Lagos apartment’ or ‘red Ankara street style’. ");
    }

    const queryText = terms.filter(Boolean).join(" ").trim() || "visual inspiration aesthetic";
    setSearchQuery(queryText);
    setActiveCategory("All");
    setVisualSearchOpen(true);
    setActiveTab(Tab.IMAGE_SEARCH);
  };

  const applySmartFeatureSearch = (queryText: string, summary: string) => {
    setVisualSearchSummary(summary);
    setSearchQuery(queryText);
    setActiveCategory("All");
    setVisualSearchOpen(true);
    setActiveTab(Tab.IMAGE_SEARCH);
  };


  const saveLocalNotification = (item: any) => {
    if (!isNotificationBoardItem(item)) return;
    setNotifications(prev => {
      const next = [item, ...prev.filter(n => n.id !== item.id)].filter(isNotificationBoardItem).slice(0, 80);
      writeLocalArray(LOCAL_KEYS.notifications, next);
      return next;
    });
  };

  const createNotification = async (targetUserId: string, payload: any) => {
    if (!targetUserId || targetUserId === user?.id || !isNotificationBoardType(payload?.type)) return;
    const notification = {
      id: payload.id || `notif_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      targetUserId,
      actorId: user?.id || payload.actorId || "system",
      actorName: user?.username || user?.displayName || payload.actorName || "Hi Photos",
      actorAvatar: user?.photoURL || payload.actorAvatar || "",
      read: false,
      createdAt: new Date().toISOString(),
      ...payload
    };
    saveLocalNotification(notification);
    realtimeSocket.emit("notification:send", notification);
    try {
      await setDoc(doc(db, "notifications", notification.id), notification);
    } catch (err) {
      console.warn("Notification kept locally because Supabase is unavailable:", err);
    }
  };

  const notifyUsersAboutNewJoin = async (newProfile: UserProfile) => {
    const actorName = newProfile.username || newProfile.displayName || "A new creator";
    const actorAvatar = newProfile.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${newProfile.id}`;
    const knownUsers = allUsersList;
    const targets = knownUsers.filter((knownUser) => knownUser.id && knownUser.id !== newProfile.id);

    await Promise.all(targets.map(async (target) => {
      const notification = {
        id: `notif_join_${newProfile.id}_${target.id}`,
        targetUserId: target.id,
        actorId: newProfile.id,
        actorName,
        actorAvatar,
        type: "join",
        title: `${actorName} just joined Hi Photos`,
        message: `Tap to view @${newProfile.username || newProfile.displayName || "this creator"}'s profile.`,
        profileUserId: newProfile.id,
        read: false,
        createdAt: new Date().toISOString()
      };
      realtimeSocket.emit("notification:send", notification);
      try {
        await setDoc(doc(db, "notifications", notification.id), notification);
      } catch (err) {
        console.warn("New-user notification kept realtime/local because Supabase is unavailable:", err);
      }
    }));
  };

  const markNotificationsRead = () => {
    setNotifications(prev => {
      const next = prev.filter(isNotificationBoardItem).map(n => n.targetUserId === user?.id ? { ...n, read: true } : n);
      writeLocalArray(LOCAL_KEYS.notifications, next);
      return next;
    });
  };

  // Detailed Modal pinpoint
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);
  const [sharePinId, setSharePinId] = useState<string | null>(null);
  const [shareTargetUserId, setShareTargetUserId] = useState("");

  // Direct Messaging target user state
  const [dmTargetUser, setDmTargetUser] = useState<UserProfile | null>(null);
  const [notifications, setNotifications] = useState<any[]>(() => readLocalArray<any>(LOCAL_KEYS.notifications).filter(isNotificationBoardItem));
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsEnabled, setNotificationsEnabled] = useState(() => safeStorage.getItem(LOCAL_KEYS.notificationEnabled) !== "false");
  const visibleNotifications = notifications.filter(n => isNotificationBoardItem(n) && n.targetUserId === user?.id);
  const unreadNotificationCount = visibleNotifications.filter(n => !n.read).length;

  // Follow states and tallies
  const [followsCatalog, setFollowsCatalog] = useState<any[]>([]);
  const [localFollows, setLocalFollows] = useState<any[]>(() => readLocalArray<any>(LOCAL_KEYS.follows));
  const [followingIds, setFollowingIds] = useState<string[]>([]);

  // Profile Edit fields
  const [bioInput, setBioInput] = useState("");
  const [displayNameInput, setDisplayNameInput] = useState("");
  const [updatingProfile, setUpdatingProfile] = useState(false);
  const [completionUsername, setCompletionUsername] = useState("");
  const [completionDateOfBirth, setCompletionDateOfBirth] = useState("");
  const [completionGender, setCompletionGender] = useState("");
  const [completionLocation, setCompletionLocation] = useState("");
  const [savingProfileCompletion, setSavingProfileCompletion] = useState(false);
  const [showProfileCompletion, setShowProfileCompletion] = useState(false);

  // View OTHER User Profiles
  const [viewingUserProfile, setViewingUserProfile] = useState<UserProfile | null>(null);
  const [allUsersList, setAllUsersList] = useState<UserProfile[]>([]);

  // Dynamic Infinite Scroll engine state
  const [infinityPins, setInfinityPins] = useState<Pin[]>([]);
  const [infinityOffset, setInfinityOffset] = useState(15);
  const [loadingMore, setLoadingMore] = useState(false);

  // Sentinel ref for automated infinite scroll observer
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // Bottom drawer "Add a Pin or board" (Screenshot 2)
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);

  // Custom Settings configuration states (Screenshot 5 / 7 details)
  const [currentTheme, setCurrentTheme] = useState<"white" | "dark" | "warm" | "ocean" | "forest" | "sunset" | "candy" | "midnight" | "royal">(() => {
    return (safeStorage.getItem("hi_photo_theme") as any) || "white";
  });
  const [gridDensity, setGridDensity] = useState<"comfort" | "cozy">(() => {
    return (safeStorage.getItem("hi_photo_grid_density") as any) || "comfort";
  });

  const uploadImageToImgbb = async (rawImage: string): Promise<string> => {
    if (!rawImage.startsWith("data:image/")) return rawImage;
    const currentFirebaseUser = auth?.currentUser;
    if (!storage || !currentFirebaseUser) throw new Error("Firebase Storage is not available. Please sign in again.");

    const response = await fetch(rawImage);
    const blob = await response.blob();
    const extension = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
    const path = `users/${currentFirebaseUser.uid}/uploads/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
    const fileRef = storageRef(storage, path);
    await uploadBytes(fileRef, blob, { contentType: blob.type || "image/jpeg" });
    return getDownloadURL(fileRef);
  };

  const normalizeUsername = (value: string) => value.trim().replace(/^@+/, "").replace(/\s+/g, "_").replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 28);
  const normalizeUserSearchQuery = (value: string) => value.toLowerCase().trim().replace(/^@+/, "");
  const isProfileIdentityComplete = (profile: UserProfile | null) => {
    if (!profile) return false;
    return !!profile.profileCompletedAt || !!profile.profileDetailsLocked;
  };

  const extractProfileUserIdFromSearch = (value: string) => {
    const rawValue = value.trim();
    if (!rawValue) return null;

    try {
      const urlObj = new URL(rawValue.startsWith("http") ? rawValue : `http://localhost/${rawValue.replace(/^\?/, "")}`);
      const queryIdentifier = urlObj.searchParams.get("username") || urlObj.searchParams.get("profile") || urlObj.searchParams.get("user") || urlObj.searchParams.get("userid") || urlObj.searchParams.get("userId") || urlObj.searchParams.get("profileUserId");
      if (queryIdentifier) return queryIdentifier;
      const profilePathMatch = urlObj.pathname.match(/\/(?:profile|user)\/([^/?#]+)/i) || urlObj.pathname.match(/\/@([^/?#]+)/i);
      return profilePathMatch ? decodeURIComponent(profilePathMatch[1]) : null;
    } catch {
      return null;
    }
  };

  // Find searched users based on query parameters (username, bio, id, email, or pasted profile link query)
  const getSearchedUsers = (usersCatalog: UserProfile[]) => {
    if (!searchQuery.trim()) return [];

    const queryLower = normalizeUserSearchQuery(searchQuery);
    const urlProfileIdentifier = extractProfileUserIdFromSearch(searchQuery);

    const registeredUserIds = new Set(allUsersList.map(u => u.id));
    const compactQuery = queryLower.replace(/\s+/g, "");
    const shouldShowAllUsers = ["user", "users", "people", "person", "creator", "creators", "profile", "profiles"].includes(compactQuery);

    return usersCatalog
      .filter(u => {
        const userId = (u.id || "").toLowerCase();
        const displayName = (u.displayName || "").toLowerCase();
        const compactDisplayName = displayName.replace(/\s+/g, "");
        const bio = (u.bio || "").toLowerCase();
        const username = (u.username || "").toLowerCase();
        const compactUsername = username.replace(/\s+/g, "");
        const location = (u.location || "").toLowerCase();
        const email = (u.email || "").toLowerCase();

        if (urlProfileIdentifier) {
          const normalizedProfileIdentifier = normalizeUsername(urlProfileIdentifier).toLowerCase();
          if (userId === urlProfileIdentifier.toLowerCase() || username === normalizedProfileIdentifier || compactUsername === normalizedProfileIdentifier || compactDisplayName === normalizedProfileIdentifier) {
            return true;
          }
        }

        if (shouldShowAllUsers) {
          return true;
        }

        return (
          displayName.includes(queryLower) ||
          compactDisplayName.includes(compactQuery) ||
          username.includes(queryLower) ||
          compactUsername.includes(compactQuery) ||
          location.includes(queryLower) ||
          bio.includes(queryLower) ||
          userId.includes(queryLower) ||
          email === queryLower
        );
      })
      .sort((a, b) => Number(registeredUserIds.has(b.id)) - Number(registeredUserIds.has(a.id)));
  };

  // Sync auth state & direct user to homepage upon login/signup
  useEffect(() => {
    if (!auth) {
      setAuthChecking(false);
      return;
    }
    let initialAuth = true;
    const unsubscribe = onAuthChange(async (firebaseUser) => {
      setAuthChecking(true);
      if (firebaseUser) {
        // Render a valid Firebase session immediately; Firestore profile data is
        // supplemental and must not keep the login screen in a loading state.
        const fallbackProfile: UserProfile = {
          id: firebaseUser.uid,
          displayName: firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "Hi Photos Creator",
          username: firebaseUser.displayName || firebaseUser.email?.split("@")[0],
          photoURL: firebaseUser.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${firebaseUser.uid}`,
          bio: "Just exploring beautiful inspirations on hi photo.",
          email: firebaseUser.email || undefined,
          emailVerified: firebaseUser.emailVerified,
          authProvider: firebaseUser.providerData?.[0]?.providerId || "email",
          lastLoginAt: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          isAdmin: firebaseUser.email?.toLowerCase() === "akewusholaabdulbakri101@gmail.com",
          isSuperAdmin: firebaseUser.email?.toLowerCase() === "akewusholaabdulbakri101@gmail.com",
          isVerified: firebaseUser.email?.toLowerCase() === "akewusholaabdulbakri101@gmail.com"
        };
        setUser(fallbackProfile);
        setAllUsersList(prev => mergeById([fallbackProfile], prev));
        setBioInput(fallbackProfile.bio || "");
        setDisplayNameInput(fallbackProfile.displayName || "");
        setActiveTab(Tab.EXPLORE);
        setAuthChecking(false);

        if (!db) {
          writeLocalArray(LOCAL_KEYS.users, mergeById([fallbackProfile], readLocalArray<UserProfile>(LOCAL_KEYS.users)));
          initialAuth = false;
          return;
        }

        const userDocRef = doc(db, "users", firebaseUser.uid);
        try {
          const docSnap = await Promise.race([
            getDoc(userDocRef),
            new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error("Profile lookup timed out")), 5000))
          ]);
          let currentUserProfile: UserProfile;
          let accountWasJustCreated = false;
          if (docSnap.exists()) {
            currentUserProfile = { ...(docSnap.data() as UserProfile), id: firebaseUser.uid };

            // Keep admin-visible account login details current without exposing passwords.
            currentUserProfile = {
              ...currentUserProfile,
              email: firebaseUser.email || currentUserProfile.email,
              emailVerified: firebaseUser.emailVerified,
              authProvider: firebaseUser.providerData?.[0]?.providerId || currentUserProfile.authProvider || "email",
              lastLoginAt: new Date().toISOString()
            };

            // Auto-recovery for pre-existing oversized profile photos (keeps Supabase rows small)
            if (currentUserProfile.photoURL && currentUserProfile.photoURL.startsWith("data:image/") && currentUserProfile.photoURL.length > 150000) {
              try {
                const legacyPhoto = currentUserProfile.photoURL;
                const shrunkenPhoto = await compressImage(legacyPhoto, 120, 120, 0.6);
                currentUserProfile.photoURL = shrunkenPhoto;
                // Save it back to drop database doc size under limit
                await setDoc(userDocRef, currentUserProfile);
                console.log("Successfully shrunken pre-existing oversized user photoURL!");
              } catch (recovErr) {
                console.error("Auto-recovery compression failure:", recovErr);
              }
            }
          } else {
            currentUserProfile = {
              id: firebaseUser.uid,
              displayName: firebaseUser.displayName || "Creations Explorer",
              username: firebaseUser.displayName || undefined,
              usernameLower: firebaseUser.displayName?.toLowerCase(),
              profileDetailsLocked: true,
              photoURL: firebaseUser.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${firebaseUser.uid}`,
              bio: "Just exploring beautiful inspirations on hi photo.",
              email: firebaseUser.email || undefined,
              emailVerified: firebaseUser.emailVerified,
              authProvider: firebaseUser.providerData?.[0]?.providerId || "email",
              lastLoginAt: new Date().toISOString(),
              createdAt: new Date().toISOString()
            };
            await setDoc(userDocRef, currentUserProfile);
            accountWasJustCreated = true;
          }

          try {
            await setDoc(userDocRef, {
              email: firebaseUser.email || currentUserProfile.email || "",
              emailVerified: firebaseUser.emailVerified,
              authProvider: firebaseUser.providerData?.[0]?.providerId || currentUserProfile.authProvider || "email",
              lastLoginAt: currentUserProfile.lastLoginAt || new Date().toISOString()
            }, { merge: true });
          } catch (loginAuditErr) {
            console.warn("Non-fatal: could not update login details for admin console:", loginAuditErr);
          }

          // Auto-escalate the platform owner as the super admin account.
          const isAdminEmail = firebaseUser.email?.toLowerCase() === "akewusholaabdulbakri101@gmail.com";
          if (isAdminEmail && (!currentUserProfile.isAdmin || !currentUserProfile.isSuperAdmin || !currentUserProfile.isVerified || !currentUserProfile.followerBoost)) {
            currentUserProfile = {
              ...currentUserProfile,
              isAdmin: true,
              isSuperAdmin: true,
              isVerified: true,
              followerBoost: Math.max(currentUserProfile.followerBoost || 0, 15000)
            };
            try {
              await setDoc(userDocRef, currentUserProfile, { merge: true });
            } catch (escalateErr) {
              console.error("Non-fatal: Error writing admin escalation status:", escalateErr);
            }
          }

          setUser(currentUserProfile);
          setAllUsersList(prev => mergeById([currentUserProfile], prev));
          if (accountWasJustCreated) {
            setShowProfileCompletion(true);
            void notifyUsersAboutNewJoin(currentUserProfile);
          }
          const storedUsers = readLocalArray<UserProfile>(LOCAL_KEYS.users);
          writeLocalArray(LOCAL_KEYS.users, mergeById([currentUserProfile], storedUsers));
          setBioInput(currentUserProfile.bio || "");
          setDisplayNameInput(currentUserProfile.displayName || "");
          setCompletionUsername(currentUserProfile.username || currentUserProfile.displayName || "");
          setCompletionDateOfBirth(currentUserProfile.dateOfBirth || "");
          setCompletionGender(currentUserProfile.gender || "");
          setCompletionLocation(currentUserProfile.location || "");
          if (!initialAuth) {
            showToast(`Welcome to hi photo, ${currentUserProfile.displayName || "creator"}!`);
          }

          // Redirect user to homepage (Tab.EXPLORE) after login/signup
          setActiveTab(Tab.EXPLORE);
        } catch (err) {
          console.error("Error fetching user profile:", err);
          const fallbackProfile: UserProfile = {
            id: firebaseUser.uid,
            displayName: firebaseUser.displayName || firebaseUser.email?.split("@")[0] || "Hi Photos Creator",
            username: firebaseUser.displayName || firebaseUser.email?.split("@")[0],
            photoURL: firebaseUser.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${firebaseUser.uid}`,
            bio: "Just exploring beautiful inspirations on hi photo.",
            email: firebaseUser.email || undefined,
            emailVerified: firebaseUser.emailVerified,
            authProvider: firebaseUser.providerData?.[0]?.providerId || "email",
            lastLoginAt: new Date().toISOString(),
            createdAt: new Date().toISOString(),
            isAdmin: firebaseUser.email?.toLowerCase() === "akewusholaabdulbakri101@gmail.com",
            isSuperAdmin: firebaseUser.email?.toLowerCase() === "akewusholaabdulbakri101@gmail.com",
            isVerified: firebaseUser.email?.toLowerCase() === "akewusholaabdulbakri101@gmail.com"
          };
          setUser(fallbackProfile);
          setAllUsersList(prev => mergeById([fallbackProfile], prev));
          writeLocalArray(LOCAL_KEYS.users, mergeById([fallbackProfile], readLocalArray<UserProfile>(LOCAL_KEYS.users)));
          setBioInput(fallbackProfile.bio || "");
          setDisplayNameInput(fallbackProfile.displayName || "");
          setActiveTab(Tab.EXPLORE);
        }
      } else {
        setUser(null);
      }
      setAuthChecking(false);
      initialAuth = false;
    });

    return () => unsubscribe();
  }, []);

  // Resolve a pending Google redirect before anything decides the user is signed
  // out. Skipping this is what sent freshly signed-in Google users straight back
  // to the login screen: the page reloaded, auth briefly reported null, and the
  // auth modal reopened over a session that was actually valid.
  useEffect(() => {
    if (!isFirebaseReady()) {
      setRedirectChecked(true);
      return;
    }
    let cancelled = false;
    handleGoogleRedirectResult()
      .catch((err) => console.warn("Google redirect handling failed:", err))
      .finally(() => {
        if (!cancelled) setRedirectChecked(true);
      });
    return () => { cancelled = true; };
  }, []);

  // Never leave the auth modal sitting on top of a signed-in session.
  useEffect(() => {
    if (user) setAuthModalOpen(false);
  }, [user]);

  // Auto-show auth modal for unauthenticated users on first load
  useEffect(() => {
    if (redirectChecked && !authChecking && !user && !authDismissed) {
      setAuthModalOpen(true);
    }
  }, [redirectChecked, authChecking, user, authDismissed]);

  // Handle auth modal close with dismiss tracking
  const handleCloseAuth = () => {
    setAuthModalOpen(false);
    setAuthDismissed(true);
  };

  // Fetch and sync all registered users for global user searches.
  // This merges DB profiles, cached profile snapshots, and local-auth signups so search can surface every app user.
  useEffect(() => {
    const readEveryKnownUser = () => mergeById(
      readLocalArray<UserProfile>(LOCAL_KEYS.users),
      getFirebaseAuthUsers() as UserProfile[]
    );

    setAllUsersList(prev => mergeById(prev, readEveryKnownUser()));
    if (!db) return;
    const unsubscribe = onSnapshot(collection(db, "users"), (snapshot) => {
      const users: UserProfile[] = [];
      snapshot.forEach((doc) => {
        users.push({ ...(doc.data() as UserProfile), id: doc.id });
      });
      setAllUsersList(prev => mergeById(users, mergeById(prev, readEveryKnownUser())));
    }, (err) => {
      console.warn("Error fetching live users catalog for global searching:", err);
      setAllUsersList(prev => mergeById(prev, readEveryKnownUser()));
    });
    return () => unsubscribe();
  }, []);

  // Keep the signed-in profile current when an admin changes roles or badges from the console.
  useEffect(() => {
    if (!user?.id) return;
    const liveProfile = allUsersList.find(u => u.id === user.id);
    if (!liveProfile) return;

    const roleOrBadgeChanged = liveProfile.isAdmin !== user.isAdmin ||
      liveProfile.isSuperAdmin !== user.isSuperAdmin ||
      liveProfile.isVerified !== user.isVerified ||
      liveProfile.followerBoost !== user.followerBoost ||
      liveProfile.followingBoost !== user.followingBoost;

    if (roleOrBadgeChanged) {
      setUser(prev => prev ? { ...prev, ...liveProfile } : liveProfile);
    }
  }, [allUsersList, user?.id, user?.isAdmin, user?.isSuperAdmin, user?.isVerified, user?.followerBoost, user?.followingBoost]);

  // Sync follows relationships in real-time with local-storage fallback
  useEffect(() => {
    const applyFollowState = (remoteItems: any[]) => {
      const mergedFollows = mergeById(remoteItems, localFollows);
      setFollowsCatalog(mergedFollows);
      setFollowingIds(mergedFollows.filter(f => user && f.followerId === user.id && f.followingId).map(f => f.followingId));
    };

    applyFollowState([]);
    if (!db) return;
    const unsubscribe = onSnapshot(collection(db, "follows"), (snapshot) => {
      const items: any[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        items.push({ id: doc.id, ...data });
      });
      applyFollowState(items);
    }, (err) => {
      console.warn("Follows listener offline/blocked:", err);
      applyFollowState([]);
    });
    return () => unsubscribe();
  }, [user, localFollows]);

  // Sync image theme & layout persistence
  useEffect(() => {
    safeStorage.setItem("hi_photo_theme", currentTheme);
  }, [currentTheme]);

  useEffect(() => {
    safeStorage.setItem("hi_photo_grid_density", gridDensity);
  }, [gridDensity]);


  useEffect(() => {
    writeLocalArray(LOCAL_KEYS.pins, localPins);
  }, [localPins]);

  useEffect(() => {
    writeLocalArray(LOCAL_KEYS.boards, localBoards);
  }, [localBoards]);

  useEffect(() => {
    writeLocalArray(LOCAL_KEYS.follows, localFollows);
  }, [localFollows]);


  useEffect(() => {
    safeStorage.setItem(LOCAL_KEYS.notificationEnabled, notificationsEnabled ? "true" : "false");
  }, [notificationsEnabled]);

  useEffect(() => {
    if (!user) return;
    const localItems = readLocalArray<any>(LOCAL_KEYS.notifications).filter(n => isNotificationBoardItem(n) && n.targetUserId === user.id);
    setNotifications(prev => mergeById(prev, localItems));
    if (!db) return;
    const unsubscribe = onSnapshot(query(collection(db, "notifications"), where("targetUserId", "==", user.id), orderBy("createdAt", "desc")), (snapshot) => {
      const items: any[] = [];
      snapshot.forEach((docSnap) => items.push({ id: docSnap.id, ...docSnap.data() }));
      setNotifications(prev => {
        const next = mergeById(items.filter(isNotificationBoardItem), prev.filter(isNotificationBoardItem)).slice(0, 80);
        writeLocalArray(LOCAL_KEYS.notifications, next);
        return next;
      });
    }, (err) => console.warn("Notifications listener offline:", err));
    return () => unsubscribe();
  }, [user]);

  useEffect(() => {
    realtimeSocket.connect();
    const offConnected = realtimeSocket.on("socket:connected", () => {
      if (user?.id) realtimeSocket.emit("join:user", { userId: user.id });
    });
    const offNotification = realtimeSocket.on("notification:new", (notification) => {
      if (!notification?.id || notification.targetUserId !== user?.id || !isNotificationBoardItem(notification)) return;
      saveLocalNotification(notification);
      if (notificationsEnabled) {
        showToast(notification.title || "New notification");
      }
    });
    const offPin = realtimeSocket.on("pin:new", (pin: Pin) => {
      if (!pin?.id) return;
      setDbPins(prev => [pin, ...prev.filter(p => p.id !== pin.id)]);
      setLocalPins(prev => [pin, ...prev.filter(p => p.id !== pin.id)]);
      if (pin.authorId !== user?.id) {
        showToast(`${pin.authorName || "A creator"} posted: ${pin.title}`);
      }
    });
    if (user?.id) realtimeSocket.emit("join:user", { userId: user.id });
    return () => {
      offConnected();
      offNotification();
      offPin();
    };
  }, [notificationsEnabled, user?.id]);

  const boards = mergeById(localBoards, dbBoards);

  // Sync selectedPinId with URL query parameter for sharing and deep linking
  // Navigation history stack — fixes phone back button / Android swipe-to-go-back
  type NavState = { activeTab?: Tab; selectedPinId?: string | null; viewingUserProfile?: UserProfile | null };
  const navStackRef = useRef<NavState[]>([{ activeTab: Tab.EXPLORE }]);

  const pushNavState = (state: NavState) => {
    const prev = navStackRef.current[navStackRef.current.length - 1];
    const isSame = prev?.activeTab === state.activeTab && prev?.selectedPinId === state.selectedPinId && prev?.viewingUserProfile === state.viewingUserProfile;
    if (!isSame) {
      navStackRef.current.push(state);
      window.history.pushState({ nav: navStackRef.current.length - 1 }, "");
    }
  };

  useEffect(() => { pushNavState({ activeTab, selectedPinId, viewingUserProfile }); }, [activeTab, selectedPinId, viewingUserProfile]);

  // Extract pinId from URL on initial mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pinIdParam = params.get("pinId");
    if (pinIdParam) setSelectedPinId(pinIdParam);
  }, []);

  // Handle popstate (back button / Android swipe-to-go-back)
  useEffect(() => {
    const handlePopState = (e: PopStateEvent) => {
      const idx = e.state?.nav ?? 0;
      const target = navStackRef.current[idx];
      if (target) {
        if (target.activeTab !== undefined) setActiveTab(target.activeTab);
        if (target.selectedPinId !== undefined) setSelectedPinId(target.selectedPinId);
        if (target.viewingUserProfile !== undefined) setViewingUserProfile(target.viewingUserProfile);
      }
      // Keep stack trimmed to avoid memory bloat
      navStackRef.current = navStackRef.current.slice(0, idx + 2);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Subscribe to public uploaded pins stream
  useEffect(() => {
    if (!db) return;
    const q = query(collection(db, "pins"), orderBy("createdAt", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const pinsList: Pin[] = [];
      snapshot.forEach((doc) => {
        pinsList.push({ id: doc.id, ...doc.data() } as Pin);
      });
      setDbPins(pinsList);
      setLocalPins(prev => mergeById(pinsList, prev));
    }, (error) => {
      console.warn("Supabase connection: local profile mode activated for pins feed details.", error);
    });

    return () => unsubscribe();
  }, []);

  // Keep the open profile hydrated with every post by that creator, even if the global feed snapshot is delayed.
  useEffect(() => {
    const activeProfileId = viewingUserProfile?.id || (activeTab === Tab.PROFILE ? user?.id : "");
    if (!activeProfileId) {
      setProfilePins([]);
      return;
    }

    if (!db) { setProfilePins([]); return; }
    const q = query(collection(db, "pins"), where("authorId", "==", activeProfileId));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const pinsList: Pin[] = [];
      snapshot.forEach((doc) => pinsList.push({ id: doc.id, ...doc.data() } as Pin));
      pinsList.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      setProfilePins(pinsList);
    }, (error) => {
      console.warn("Profile posts listener offline; using cached/global posts for this profile.", error);
      setProfilePins([]);
    });

    return () => unsubscribe();
  }, [activeTab, viewingUserProfile?.id, user?.id]);

  // Subscribe to boards
  useEffect(() => {
    if (!user) {
      setDbBoards([]);
      return;
    }

    if (!db) return;
    const q = query(collection(db, "boards"), where("ownerId", "==", user.id));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const boardsList: Board[] = [];
      snapshot.forEach((doc) => {
        boardsList.push({ id: doc.id, ...doc.data() } as Board);
      });
      setDbBoards(boardsList);
    }, (error) => {
      console.warn("Supabase connection: offline mode activated for boards list.", error);
    });

    return () => unsubscribe();
  }, [user]);

  // Live Pinterest Search & Feed Fetching Engine
  useEffect(() => {
    let active = true;
    const cleanQuery = searchQuery.trim();

    const fetchLivePinterestData = async () => {
      setApiLoading(true);
      try {
        if (cleanQuery) {
          // Fetch live search results
          const response = await fetch(`/api/pinterest/search?q=${encodeURIComponent(cleanQuery)}`);
          if (!response.ok) throw new Error("Search API responded with an error");
          const data = await response.json();
          if (active && data && Array.isArray(data.pins)) {
            setApiPins(data.pins);
          }
        } else {
          // Fetch dynamic feed based on activeCategory
          const response = await fetch(`/api/pinterest/feed?category=${encodeURIComponent(activeCategory)}`);
          if (!response.ok) throw new Error("Feed API responded with an error");
          const data = await response.json();
          if (active && data && Array.isArray(data.pins)) {
            setApiPins(data.pins);
          }
        }
      } catch (err) {
        console.warn("Express server offline, fallback to client-side filters:", err);
        if (active) {
          if (cleanQuery) {
            // Local client-side search filtering over initial pins catalog
            const filtered = INITIAL_PINS.filter(p =>
              (p.title || "").toLowerCase().includes(cleanQuery.toLowerCase()) ||
              (p.description || "").toLowerCase().includes(cleanQuery.toLowerCase()) ||
              (p.category || "").toLowerCase().includes(cleanQuery.toLowerCase()) ||
              p.tags?.some(t => t.toLowerCase().includes(cleanQuery.toLowerCase()))
            );
            setApiPins(filtered);
          } else {
            // Local client-side category filtering
            if (activeCategory === "All") {
              setApiPins(INITIAL_PINS);
            } else {
              const filtered = INITIAL_PINS.filter(p =>
                (p.category || "").toLowerCase() === activeCategory.toLowerCase()
              );
              setApiPins(filtered);
            }
          }
        }
      } finally {
        if (active) setApiLoading(false);
      }
    };

    // Debounce query inputs or execute instantly if category changes
    const fetchDelay = cleanQuery ? 500 : 0;
    const delayTimer = setTimeout(() => {
      fetchLivePinterestData();
    }, fetchDelay);

    return () => {
      active = false;
      clearTimeout(delayTimer);
    };
  }, [searchQuery, activeCategory]);


  // Fetch standalone reels for the Reels page, separate from in-app user posts.
  useEffect(() => {
    let active = true;
    const fetchReels = async () => {
      try {
        const response = await fetch("/api/reels");
        if (!response.ok) throw new Error("Reels API responded with an error");
        const data = await response.json();
        if (active && Array.isArray(data?.reels)) {
          setApiReels(data.reels.map(normalizePin));
        }
      } catch (err) {
        console.warn("Reels API unavailable; showing app-posted reels only:", err);
        if (active) setApiReels([]);
      }
    };
    void fetchReels();
    return () => { active = false; };
  }, []);

  // Trigger base dynamic unending pins load on category/filters change
  useEffect(() => {
    // Force reset infinity buffer
    const list = generateInfinityPins(activeCategory, 15, 0);
    setInfinityPins(list);
    setInfinityOffset(15);
  }, [activeCategory]);

  // Infinite Scroll Trigger
  const handleLoadMoreInfinity = () => {
    if (loadingMore) return;
    setLoadingMore(true);
    setTimeout(() => {
      const extra = generateInfinityPins(activeCategory, 15, infinityOffset);
      setInfinityPins(prev => [...prev, ...extra]);
      setInfinityOffset(prev => prev + 15);
      setLoadingMore(false);
    }, 850);
  };

  // Automated Infinite Scroll intersection observer hook
  useEffect(() => {
    if (activeTab !== Tab.EXPLORE) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingMore) {
          handleLoadMoreInfinity();
        }
      },
      { rootMargin: "300px" }
    );

    const currentSentinel = sentinelRef.current;
    if (currentSentinel) {
      observer.observe(currentSentinel);
    }

    return () => {
      if (currentSentinel) {
        observer.unobserve(currentSentinel);
      }
    };
  }, [activeTab, activeCategory, loadingMore, infinityOffset, sentinelRef]);

  // Combine database-loaded pins with live API Pinterest pins & pre-defined pins
  const dbPinIds = new Set(dbPins.map((p) => p.id));
  const localPinIds = new Set(localPins.map((p) => p.id));
  const profilePinIds = new Set([...dbPins, ...localPins, ...profilePins].map((p) => p.id));
  const apiPinIds = new Set(apiPins.map((p) => p.id));

  const pinsCatalog: Pin[] = [
    ...dbPins,
    ...localPins.filter((p) => !dbPinIds.has(p.id)),
    ...profilePins.filter((p) => !dbPinIds.has(p.id) && !localPinIds.has(p.id)),
    ...apiPins.filter((p) => !profilePinIds.has(p.id)),
    ...INITIAL_PINS.filter((p) => !profilePinIds.has(p.id) && !apiPinIds.has(p.id)),
    ...infinityPins.filter((ip) => !profilePinIds.has(ip.id) && !apiPinIds.has(ip.id) && !INITIAL_PINS.some(p => p.id === ip.id))
  ].map(normalizePin);

  const pinAuthorProfiles: UserProfile[] = pinsCatalog
    .filter(pin => pin.authorId && pin.authorName)
    .map(pin => ({
      id: pin.authorId,
      displayName: pin.authorName,
      photoURL: pin.authorAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${pin.authorId}`,
      bio: "Creator on hi photo. Tap through to view their shared visual profile.",
      createdAt: pin.createdAt || new Date().toISOString()
    }));
  const discoverableUsers = mergeById(allUsersList, pinAuthorProfiles);
  const appUserIds = new Set(allUsersList.map(u => u.id));
  const appFirstDiscoverableUsers = [...discoverableUsers].sort((a, b) => Number(appUserIds.has(b.id)) - Number(appUserIds.has(a.id)));
  const matchedUsers = getSearchedUsers(appFirstDiscoverableUsers);
  const selectedSharePin = sharePinId ? pinsCatalog.find((pin) => pin.id === sharePinId) || null : null;
  const reelsCatalog = mergeById(
    pinsCatalog.filter(pin => pin.isPublic !== false && (pin.mediaType === "video" || !!pin.videoUrl || !!pin.embedUrl) && (pin.videoUrl || pin.embedUrl || pin.sourceUrl)),
    mergeById(
      externalReels.filter(pin => pin.mediaType === "video" && (pin.videoUrl || pin.embedUrl || pin.sourceUrl)),
      apiReels.filter(pin => pin.mediaType === "video" && (pin.videoUrl || pin.embedUrl || pin.sourceUrl))
    )
  );


  const handleAddProxyReel = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const sourceUrl = reelProxyUrl.trim();
    if (!sourceUrl) return;

    setReelProxyLoading(true);
    try {
      const response = await fetch("/api/reel-proxy/resolve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: sourceUrl })
      });
      const payload = await response.json();
      if (!response.ok || !payload?.reel) {
        throw new Error(payload?.error || "Could not resolve that reel link.");
      }

      const reel = normalizePin(payload.reel);
      setExternalReels((current) => {
        const next = mergeById([reel], current);
        writeLocalArray(LOCAL_KEYS.externalReels, next);
        return next;
      });
      setReelProxyUrl("");
      showToast(`${payload.reel.sourcePlatform || "External"} reel added to the watch feed.`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not add that reel link.");
    } finally {
      setReelProxyLoading(false);
    }
  };

  const isSuperAdmin = !!(user && (
    user.isSuperAdmin ||
    user.id === "admin" ||
    user.email?.toLowerCase() === "akewusholaabdulbakri101@gmail.com" ||
    auth?.currentUser?.email?.toLowerCase() === "akewusholaabdulbakri101@gmail.com" ||
    user.displayName?.toLowerCase().includes("akewusholaabdulbakri")
  ));

  const isUserAdmin = !!(user && (
    isSuperAdmin ||
    user.isAdmin
  ));

  // Search & Filtration
  const filteredPins = pinsCatalog.filter((pin) => {
    const cleanQuery = searchQuery.toLowerCase().trim();
    if (!cleanQuery) {
      return activeCategory === "All" || pin.category === activeCategory;
    }

    const searchableText = [pin.title, pin.description, pin.category, ...(pin.tags || []), ...(pin.palette || [])]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    const queryTokens = cleanQuery.split(/[^a-z0-9#]+/i).filter(token => token.length > 2);
    const directMatch = searchableText.includes(cleanQuery);
    const tokenMatch = queryTokens.some(token => searchableText.includes(token));

    return directMatch || tokenMatch;
  });

  const visualMatchedPins = (apiPins.length > 0 ? apiPins : filteredPins).map(normalizePin);

  // Action: Toggle likes
  const handleLikeToggle = async (pinId: string) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    const pin = pinsCatalog.find((p) => p.id === pinId);
    if (!pin) return;

    const docRef = doc(db, "pins", pinId);
    const likes = pin.likedBy || [];
    const isLiked = likes.includes(user.id);
    const updatedLikedBy = isLiked
      ? likes.filter((uid) => uid !== user.id)
      : [...likes, user.id];

    setLocalPins(prev => {
      const exists = prev.some(p => p.id === pinId);
      const nextPin = { ...pin, likedBy: updatedLikedBy, likesCount: Math.max(pin.likesCount || 0, updatedLikedBy.length) };
      return exists ? prev.map(p => p.id === pinId ? nextPin : p) : [nextPin, ...prev];
    });

    try {
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) {
        await setDoc(docRef, {
          id: pin.id || pinId,
          title: pin.title || "",
          description: pin.description || "",
          imageUrl: pin.imageUrl || "",
          category: pin.category || "All",
          tags: pin.tags || [],
          videoUrl: pin.videoUrl || "",
          audioUrl: pin.audioUrl || "",
          mediaType: pin.mediaType || "image",
          authorId: pin.authorId || user.id,
          authorName: pin.authorName || "Anonymous Creator",
          authorAvatar: pin.authorAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${pin.id}`,
          likesCount: Math.max(pin.likesCount || 0, updatedLikedBy.length),
          likedBy: updatedLikedBy,
          createdAt: pin.createdAt || new Date().toISOString(),
          taggedUserIds: pin.taggedUserIds || [],
          taggedUsers: pin.taggedUsers || [],
          commentBoostCount: pin.commentBoostCount || 0
        });
      } else {
        await updateDoc(docRef, {
          likedBy: updatedLikedBy,
          likesCount: Math.max(pin.likesCount || 0, updatedLikedBy.length)
        });
      }
    } catch (err) {
      handleFirebaseError(err, OperationType.WRITE, `pins/${pinId}`);
    }

    if (!isLiked && pin.authorId && pin.authorId !== user.id) {
      await createNotification(pin.authorId, {
        id: `notif_like_${pin.id}_${user.id}`,
        type: "like",
        title: `${user.displayName || "Someone"} liked your post`,
        message: pin.title,
        pinId: pin.id
      });
    }
  };

  // Action: Save Pin inside custom board folder
  const handleSaveToBoard = async (pinId: string, boardId: string) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    const board = boards.find((b) => b.id === boardId);
    if (!board) return;

    const boardRef = doc(db, "boards", boardId);
    const pinIds = board.pinIds || [];
    const exists = pinIds.includes(pinId);
    const updatedPinIds = exists
      ? pinIds.filter((id) => id !== pinId)
      : [...pinIds, pinId];

    setLocalBoards(prev => {
      const hasBoard = prev.some(b => b.id === boardId);
      const nextBoard = { ...board, pinIds: updatedPinIds, pinCount: updatedPinIds.length };
      return hasBoard ? prev.map(b => b.id === boardId ? nextBoard : b) : [nextBoard, ...prev];
    });

    try {
      await updateDoc(boardRef, {
        pinIds: updatedPinIds,
        pinCount: updatedPinIds.length
      });

      // Show dynamic user-curated toast
      if (!exists) {
        showToast(`Successfully saved to board "${board.name}"!`);
      } else {
        showToast(`Removed from board "${board.name}".`);
      }

      // satisfying security rule structure of authorId == user.id
      const pinRef = doc(db, "pins", pinId);
      const pinSnap = await getDoc(pinRef);
      if (!pinSnap.exists()) {
        const pin = pinsCatalog.find((p) => p.id === pinId);
        if (pin) {
          await setDoc(pinRef, {
            id: pin.id || pinId,
            title: pin.title || "",
            description: pin.description || "",
            imageUrl: pin.imageUrl || "",
            category: pin.category || "All",
            tags: pin.tags || [],
            videoUrl: pin.videoUrl || "",
            audioUrl: pin.audioUrl || "",
            mediaType: pin.mediaType || "image",
            authorId: pin.authorId || user.id,
            authorName: pin.authorName || "Anonymous Creator",
            authorAvatar: pin.authorAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${pin.id}`,
            likesCount: pin.likesCount || 0,
            likedBy: pin.likedBy || [],
            createdAt: pin.createdAt || new Date().toISOString(),
            taggedUserIds: pin.taggedUserIds || [],
            taggedUsers: pin.taggedUsers || [],
            commentBoostCount: pin.commentBoostCount || 0
          });
        }
      }
    } catch (err) {
      handleFirebaseError(err, OperationType.WRITE, `boards/${boardId}`);
    }
  };

  const getPinShareUrl = (pinId: string) => `${window.location.origin}${window.location.pathname}?pinId=${pinId}`;

  const getPinShareText = (pin: Pin) => {
    const kind = pin.mediaType === "text" ? "text post" : pin.mediaType === "video" ? "video post" : pin.mediaType === "audio" ? "audio post" : "photo post";
    const summary = pin.description ? `\n\n${pin.description.slice(0, 240)}${pin.description.length > 240 ? "…" : ""}` : "";
    return `Shared a Hi Photos ${kind}: ${pin.title}${summary}\n${getPinShareUrl(pin.id)}`;
  };

  const openShareSheet = (pin: Pin) => {
    setSharePinId(pin.id);
    setShareTargetUserId(appFirstDiscoverableUsers.find(u => u.id !== user?.id)?.id || "");
  };

  const handleShareToCommunity = async (pin: Pin) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    const message = {
      id: `share_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      text: getPinShareText(pin),
      senderId: user.id,
      senderName: user.username || user.displayName || "Anonymous Creator",
      senderAvatar: user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.id}`,
      createdAt: new Date().toISOString()
    };

    try {
      const saved = JSON.parse(safeStorage.getItem("hi_photo_lounge_messages") || "[]");
      const next = Array.isArray(saved) ? [...saved, message] : [message];
      safeStorage.setItem("hi_photo_lounge_messages", JSON.stringify(next));
    } catch {
      safeStorage.setItem("hi_photo_lounge_messages", JSON.stringify([message]));
    }

    realtimeSocket.emit("lounge:send", message);

    try {
      await setDoc(doc(db, "chatroom", message.id), message);
    } catch (err) {
      console.warn("Shared to local Community because Supabase is unavailable:", err);
    }

    showToast("Shared post to Community Lounge.");
    setSharePinId(null);
  };

  const handleShareToDirectMessage = async (pin: Pin, targetUserId: string) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }

    const targetUser = appFirstDiscoverableUsers.find(u => u.id === targetUserId);
    if (!targetUser) {
      showToast("Choose a user to send this post to.");
      return;
    }

    const chatId = [user.id, targetUser.id].sort().join("_");
    const messageId = `share_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const message = {
      id: messageId,
      chatId,
      senderId: user.id,
      senderName: user.username || user.displayName || "Explorer",
      senderAvatar: user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.id}`,
      receiverId: targetUser.id,
      receiverName: targetUser.username || targetUser.displayName || "Creator",
      receiverAvatar: targetUser.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${targetUser.id}`,
      text: getPinShareText(pin),
      createdAt: new Date().toISOString()
    };

    try {
      const localKey = `hi_photo_dm_${chatId}`;
      const saved = JSON.parse(safeStorage.getItem(localKey) || "[]");
      const next = Array.isArray(saved) ? [...saved, message] : [message];
      safeStorage.setItem(localKey, JSON.stringify(next));
    } catch {
      safeStorage.setItem(`hi_photo_dm_${chatId}`, JSON.stringify([message]));
    }

    realtimeSocket.emit("dm:send", message);

    try {
      await setDoc(doc(db, "dms", messageId), message);
    } catch (err) {
      console.warn("Shared to local DM because Supabase is unavailable:", err);
    }

    showToast(`Shared post to ${targetUser.displayName || "this user"}. It is now in their DM inbox.`);
    setSharePinId(null);
  };


  const handleShareToGroup = async (pin: Pin, groupId: string) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const targetGroup = groups.find(group => group.id === groupId);
    if (!targetGroup) {
      showToast("Choose a group to share this post into.");
      return;
    }
    if (!targetGroup.memberIds.includes(user.id)) {
      showToast("You must be a group member to share posts there.");
      return;
    }
    const nextGroups = groups.map(group => group.id === groupId ? { ...group, sharedPinIds: [pin.id, ...group.sharedPinIds.filter(id => id !== pin.id)] } : group);
    setGroups(nextGroups);
    writeLocalArray(LOCAL_KEYS.groups, nextGroups);
    try {
      await setDoc(doc(db, "groups", groupId), nextGroups.find(group => group.id === groupId), { merge: true });
    } catch (err) {
      console.warn("Group share saved locally because Supabase is unavailable:", err);
    }
    showToast(`Shared ${pin.mediaType === "video" ? "video" : pin.mediaType === "text" ? "text post" : "pin"} to ${targetGroup.name}.`);
    setSharePinId(null);
  };

  const handleNativeSharePin = async (pin: Pin) => {
    const shareUrl = getPinShareUrl(pin.id);
    const shareData = {
      title: `Hi Photos • ${pin.title}`,
      text: `Hi Photos shared by @${user?.username || user?.displayName || pin.authorName || "creator"}: ${pin.description ? `${pin.title}\n\n${pin.description}` : pin.title}`,
      url: shareUrl
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
        showToast("Opened your device share sheet.");
      } else {
        await navigator.clipboard.writeText(`${shareData.text}\n${shareUrl}`);
        showToast("Share link copied for social apps.");
      }
    } catch (err) {
      console.warn("Native share failed:", err);
    }
  };

  // Action: Create customized Pin from uploader
  const handleCreatePin = async (
    pinData: Omit<Pin, "id" | "authorId" | "authorName" | "authorAvatar" | "likesCount" | "likedBy" | "createdAt">,
    boardId?: string
  ) => {
    if (!user) return;

    const pinId = "pin_" + Math.random().toString(36).substr(2, 9);

    // Deconstruct fields with secure defaults to avoid passing undefined values to Supabase
    const {
      title = "",
      description = "",
      imageUrl = "",
      category = "Architecture",
      tags = [],
      videoUrl = "",
      audioUrl = "",
      mediaType = "image",
      taggedUserIds = [],
      taggedUsers = []
    } = pinData as any;

    // Ensure the profile picture copy is small and compressed to prevent size limits
    let rawAvatar = user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.id}`;
    if (rawAvatar.startsWith("data:image/")) {
      try {
        rawAvatar = await compressImage(rawAvatar, 120, 120, 0.6);
      } catch (e) {
        console.error("Failed to compress author avatar for PIN document size preservation:", e);
      }
    }

    // Ensure the pin's imageUrl is small and compressed to prevent document size limit issues
    let rawImageUrl = imageUrl.trim() || "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=800&q=80";
    if (rawImageUrl.startsWith("data:image/")) {
      try {
        rawImageUrl = await compressImage(rawImageUrl, 900, 900, 0.7);
      } catch (e) {
        console.error("Failed to compress pin image for PIN document size preservation:", e);
      }
    }

    const newPin: Pin = {
      id: pinId,
      title: title.trim(),
      description: description ? description.trim() : "",
      imageUrl: rawImageUrl,
      category: category || "Architecture",
      tags: Array.isArray(tags) ? tags : [],
      videoUrl: videoUrl ? videoUrl.trim() : "",
      audioUrl: audioUrl ? audioUrl.trim() : "",
      mediaType: mediaType || "image",
      authorId: user.id,
      authorName: user.username || user.displayName || "Creations Explorer",
      authorAvatar: rawAvatar,
      likesCount: 0,
      likedBy: [],
      createdAt: new Date().toISOString(),
      isPublic: true,
      circulatedAt: new Date().toISOString(),
      taggedUserIds,
      taggedUsers
    };

    setLocalPins(prev => [newPin, ...prev.filter(p => p.id !== pinId)]);
    setDbPins(prev => [newPin, ...prev.filter(p => p.id !== pinId)]);
    realtimeSocket.emit("pin:publish", newPin);
    showToast("Post created and shared live to everyone in the app.");
    if (boardId) {
      await handleSaveToBoard(pinId, boardId);
    }


    try {
      await setDoc(doc(db, "pins", pinId), newPin);
    } catch (err) {
      handleFirebaseError(err, OperationType.CREATE, `pins/${pinId}`);
    }
  };


  const handleCreateGroup = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const cleanName = groupNameInput.trim();
    if (!cleanName) {
      showToast("Add a group name first.");
      return;
    }
    const memberProfiles = appFirstDiscoverableUsers.filter((candidate) => groupMemberIds.includes(candidate.id));
    const ownerMember = {
      userId: user.id,
      displayName: user.username || user.displayName || "Group Admin",
      photoURL: user.photoURL,
      role: "admin" as const,
      joinedAt: new Date().toISOString()
    };
    const newGroup: SocialGroup = {
      id: `grp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: cleanName,
      description: groupDescriptionInput.trim(),
      ownerId: user.id,
      admins: [user.id],
      memberIds: [user.id, ...memberProfiles.map((member) => member.id)],
      members: [ownerMember, ...memberProfiles.map((member) => ({
        userId: member.id,
        displayName: member.username || member.displayName || "Creator",
        photoURL: member.photoURL,
        role: "member" as const,
        joinedAt: new Date().toISOString()
      }))],
      sharedPinIds: [],
      createdAt: new Date().toISOString()
    };
    const nextGroups = [newGroup, ...groups];
    setGroups(nextGroups);
    writeLocalArray(LOCAL_KEYS.groups, nextGroups);
    setGroupNameInput("");
    setGroupDescriptionInput("");
    setGroupMemberIds([]);
    setShareTargetGroupId(newGroup.id);
    try {
      await setDoc(doc(db, "groups", newGroup.id), newGroup);
    } catch (err) {
      console.warn("Group saved locally because Supabase is unavailable:", err);
    }
    showToast(`Created ${cleanName} with WhatsApp-style admin controls.`);
  };

  const handleToggleGroupAdmin = (groupId: string, memberId: string) => {
    if (!user) return;
    setGroups(prev => {
      const next = prev.map(group => {
        if (group.id !== groupId || !group.admins.includes(user.id) || group.ownerId === memberId) return group;
        const isAdmin = group.admins.includes(memberId);
        return {
          ...group,
          admins: isAdmin ? group.admins.filter(id => id !== memberId) : [...group.admins, memberId],
          members: group.members.map(member => member.userId === memberId ? { ...member, role: (isAdmin ? "member" : "admin") as "admin" | "member" } : member)
        };
      });
      writeLocalArray(LOCAL_KEYS.groups, next);
      return next;
    });
  };

  const handleRemoveGroupMember = (groupId: string, memberId: string) => {
    if (!user) return;
    setGroups(prev => {
      const next = prev.map(group => {
        if (group.id !== groupId || !group.admins.includes(user.id) || group.ownerId === memberId) return group;
        return { ...group, memberIds: group.memberIds.filter(id => id !== memberId), admins: group.admins.filter(id => id !== memberId), members: group.members.filter(member => member.userId !== memberId) };
      });
      writeLocalArray(LOCAL_KEYS.groups, next);
      return next;
    });
  };


  const persistGroups = (nextGroups: SocialGroup[]) => {
    setGroups(nextGroups);
    writeLocalArray(LOCAL_KEYS.groups, nextGroups);
  };

  const updateGroupMessages = (groupId: string, updater: (messages: SocialGroupMessage[]) => SocialGroupMessage[]) => {
    const nextGroups = groups.map(group => group.id === groupId ? { ...group, messages: updater(group.messages || []) } : group);
    persistGroups(nextGroups);
  };

  const handleSendGroupMessage = (groupId: string, extra?: Partial<SocialGroupMessage>) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    const activeGroup = groups.find(group => group.id === groupId);
    if (!activeGroup || !activeGroup.memberIds.includes(user.id)) return;
    const text = (extra?.text ?? groupMessageInput).trim();
    if (!text && !extra?.document && !extra?.poll && !extra?.event && !extra?.location) return;
    const message: SocialGroupMessage = {
      id: `gmsg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      senderId: user.id,
      senderName: user.username || user.displayName || "Group member",
      text,
      createdAt: new Date().toISOString(),
      replyTo: groupReplyTo || undefined,
      reactions: {},
      ...extra
    };
    updateGroupMessages(groupId, messages => [...messages, message]);
    setGroupMessageInput("");
    setGroupReplyTo(null);
  };

  const handleReactToGroupMessage = (groupId: string, messageId: string, emoji: string) => {
    if (!user) return;
    updateGroupMessages(groupId, messages => messages.map(message => {
      if (message.id !== messageId) return message;
      const reactions = { ...(message.reactions || {}) };
      const current = new Set(reactions[emoji] || []);
      current.has(user.id) ? current.delete(user.id) : current.add(user.id);
      reactions[emoji] = Array.from(current);
      return { ...message, reactions };
    }));
  };

  const handleGroupDocumentUpload = (groupId: string, file?: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => handleSendGroupMessage(groupId, {
      text: `📎 ${file.name}`,
      document: { name: file.name, type: file.type || "document", url: String(reader.result || "") }
    });
    reader.readAsDataURL(file);
  };

  const handleCreateGroupPoll = (groupId: string) => {
    const question = groupPollQuestion.trim();
    const options = groupPollOptions.split(",").map(option => option.trim()).filter(Boolean).slice(0, 6);
    if (!question || options.length < 2) {
      showToast("Add a poll question and at least two comma-separated options.");
      return;
    }
    handleSendGroupMessage(groupId, { text: `📊 Poll: ${question}`, poll: { question, options, votes: {} } });
    setGroupPollQuestion("");
    setGroupPollOptions("Yes, No");
  };

  const handleVoteGroupPoll = (groupId: string, messageId: string, option: string) => {
    if (!user) return;
    updateGroupMessages(groupId, messages => messages.map(message => message.id === messageId && message.poll ? { ...message, poll: { ...message.poll, votes: { ...message.poll.votes, [user.id]: option } } } : message));
  };

  const handleCreateGroupEvent = (groupId: string) => {
    if (!groupEventTitle.trim() || !groupEventDate) {
      showToast("Add an event title and date.");
      return;
    }
    handleSendGroupMessage(groupId, { text: `📅 Event: ${groupEventTitle}`, event: { title: groupEventTitle.trim(), date: groupEventDate } });
    setGroupEventTitle("");
    setGroupEventDate("");
  };

  const handleSendGroupLocation = (groupId: string) => {
    handleSendGroupMessage(groupId, { text: "📍 Shared a location", location: { label: "Current / chosen location", url: "https://maps.google.com/?q=Current+location" } });
  };

  const handleStartGroupGame = (groupId: string) => {
    handleSendGroupMessage(groupId, { text: "🎮 Game started: Quick Photo Challenge — first member to post a red object wins this round!" });
  };

  // Action: Create folder board
  const handleCreateBoard = async (name: string, description: string) => {
    if (!user) return;

    const boardId = "brd_" + Math.random().toString(36).substr(2, 9);
    const newBoard: Board = {
      id: boardId,
      name,
      description: description || "",
      ownerId: user.id,
      pinCount: 0,
      pinIds: [],
      createdAt: new Date().toISOString()
    };

    setLocalBoards(prev => [newBoard, ...prev]);
    showToast(`Board "${name}" created locally.`);

    try {
      await setDoc(doc(db, "boards", boardId), newBoard);
    } catch (err) {
      handleFirebaseError(err, OperationType.CREATE, `boards/${boardId}`);
    }
  };

  // Action: Delete board
  const handleDeleteBoard = async (boardId: string) => {
    setLocalBoards(prev => prev.filter(b => b.id !== boardId));
    try {
      await deleteDoc(doc(db, "boards", boardId));
    } catch (err) {
      handleFirebaseError(err, OperationType.DELETE, `boards/${boardId}`);
    }
  };

  // Persist profile media in Firebase Storage (with a Firestore-safe compressed fallback).
  const persistProfileImage = async (file: File, field: "photoURL" | "coverURL") => {
    if (!user) return;
    if (!file.type.startsWith("image/")) { alert("Please choose an image file."); return; }
    setUpdatingProfile(true);
    try {
      const reader = new FileReader();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(reader.error || new Error("Could not read image."));
        reader.readAsDataURL(file);
      });
      const compressed = field === "photoURL"
        ? await compressImage(dataUrl, 400, 400, 0.78)
        : await compressImage(dataUrl, 1600, 650, 0.78);
      let savedUrl = compressed;
      try {
        const blob = await (await fetch(compressed)).blob();
        const mediaRef = storageRef(storage, `profile-media/${user.id}/${field}-${Date.now()}.jpg`);
        const uploaded = await uploadBytes(mediaRef, blob, { contentType: "image/jpeg" });
        savedUrl = await getDownloadURL(uploaded.ref);
      } catch (storageError) {
        console.warn("Profile Storage upload unavailable; saving compressed image to profile document:", storageError);
      }
      const updatedAt = new Date().toISOString();
      const refreshed = { ...user, [field]: savedUrl, updatedAt } as UserProfile;
      await setDoc(doc(db, "users", user.id), { [field]: savedUrl, updatedAt }, { merge: true });
      setUser(refreshed);
      setAllUsersList(prev => mergeById([refreshed], prev));
      writeLocalArray(LOCAL_KEYS.users, mergeById([refreshed], readLocalArray<UserProfile>(LOCAL_KEYS.users)));
      showToast(field === "photoURL" ? "Profile photo saved." : "Cover photo saved.");
    } catch (err) {
      console.error(`Profile ${field} upload failed:`, err);
      alert("Could not save that image. Please try another photo.");
    } finally {
      setUpdatingProfile(false);
    }
  };

  const handleProfileImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await persistProfileImage(file, "photoURL");
    e.target.value = "";
  };

  const handleProfileCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) await persistProfileImage(file, "coverURL");
    e.target.value = "";
  };

  // Action: Toggle follow relationship in Supabase
  const handleFollowToggle = async (targetId: string) => {
    if (!user) {
      alert("Please sign in or create an account to follow creators!");
      return;
    }
    const docId = `follow_${user.id}_${targetId}`;
    const followDocRef = doc(db, "follows", docId);
    const currentlyFollowing = followingIds.includes(targetId);

    setLocalFollows(prev => currentlyFollowing
      ? prev.filter(f => !(f.followerId === user.id && f.followingId === targetId))
      : [{ id: docId, followerId: user.id, followingId: targetId, createdAt: new Date().toISOString() }, ...prev.filter(f => f.id !== docId)]
    );
    try {
      if (currentlyFollowing) {
        await deleteDoc(followDocRef);
      } else {
        await setDoc(followDocRef, {
          id: docId,
          followerId: user.id,
          followingId: targetId,
          createdAt: new Date().toISOString()
        });
        showToast(`You are now following ${allUsersList.find(u => u.id === targetId)?.displayName || "this creator"}.`);
      }
    } catch (err) {
      console.error("Error toggling follow:", err);
    }
  };

  // Action: Launch user direct chat messaging
  const handleStartDirectChat = (targetUser: UserProfile) => {
    setViewingUserProfile(null);
    setDmTargetUser(targetUser);
    setActiveTab(Tab.CHATROOM);
    showToast(`Opening DM with ${targetUser.displayName || "this creator"}`);
  };

  const handleOpenDmInbox = () => {
    setViewingUserProfile(null);
    setDmTargetUser(null);
    setActiveTab(Tab.CHATROOM);
    showToast("Opening your DM inbox");
  };


  const handlePokeUser = async (targetUser: UserProfile) => {
    if (!user) {
      setAuthModalOpen(true);
      return;
    }
    await createNotification(targetUser.id, {
      id: `notif_poke_${user.id}_${targetUser.id}_${Date.now()}`,
      type: "poke",
      title: `${user.displayName || "Someone"} poked you 👋`,
      message: "Tap to poke back or open their profile.",
      profileUserId: user.id
    });
    showToast(`You poked ${targetUser.displayName || "this user"}`);
  };

  // Action: Update Bio text
  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setUpdatingProfile(true);
    const userDocRef = doc(db, "users", user.id);
    const lockedPublicName = user.profileDetailsLocked && user.username ? user.username : (displayNameInput.trim() || user.displayName);
    const updatedProfile = {
      ...user,
      displayName: lockedPublicName,
      username: user.username || lockedPublicName,
      usernameLower: (user.username || lockedPublicName).toLowerCase(),
      bio: bioInput.trim(),
      pinterestUrl: user.pinterestUrl || safeStorage.getItem(`hi_photo_pinterest_acc_${user.id}`) || safeStorage.getItem("hi_photo_pinterest_acc") || ""
    };

    try {
      await updateDoc(userDocRef, {
        displayName: updatedProfile.displayName,
        username: updatedProfile.username,
        usernameLower: updatedProfile.usernameLower,
        bio: updatedProfile.bio,
        pinterestUrl: updatedProfile.pinterestUrl
      });
      setUser(updatedProfile);
      setAllUsersList(prev => mergeById([updatedProfile], prev));
      writeLocalArray(LOCAL_KEYS.users, mergeById([updatedProfile], readLocalArray<UserProfile>(LOCAL_KEYS.users)));
      alert("Bio parameters stored successfully!");
    } catch (err) {
      handleFirebaseError(err, OperationType.WRITE, `users/${user.id}`);
    } finally {
      setUpdatingProfile(false);
    }
  };

  const handleCompleteRequiredProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const username = normalizeUsername(completionUsername || user.username || user.displayName || "");
    if (!username || !completionDateOfBirth || !completionGender || !completionLocation.trim()) {
      showToast("Please complete username, date of birth, gender, and location before continuing.");
      return;
    }

    const now = new Date().toISOString();
    const lockedProfile: UserProfile = {
      ...user,
      displayName: username,
      username,
      usernameLower: username.toLowerCase(),
      dateOfBirth: completionDateOfBirth,
      gender: completionGender,
      location: completionLocation.trim(),
      profileCompletedAt: user.profileCompletedAt || now,
      profileDetailsLocked: true
    };

    setSavingProfileCompletion(true);
    try {
      await setDoc(doc(db, "users", user.id), lockedProfile, { merge: true });
      await setDoc(doc(db, "usernames", username.toLowerCase()), {
        id: username.toLowerCase(),
        username,
        userId: user.id,
        createdAt: lockedProfile.profileCompletedAt
      }, { merge: true });
      await setDoc(doc(db, "users", user.id, "private", "info"), {
        email: user.email || "",
        emailVerified: user.emailVerified,
        dateOfBirth: completionDateOfBirth,
        gender: completionGender,
        location: completionLocation.trim(),
        updatedAt: now
      }, { merge: true });
      setUser(lockedProfile);
      setDisplayNameInput(username);
      setCompletionUsername(username);
      setAllUsersList(prev => mergeById([lockedProfile], prev));
      writeLocalArray(LOCAL_KEYS.users, mergeById([lockedProfile], readLocalArray<UserProfile>(LOCAL_KEYS.users)));
      setViewingUserProfile(null);
      setActiveTab(Tab.PROFILE);
      showToast("Profile details saved and locked. Opening your profile now.");
    } catch (err) {
      handleFirebaseError(err, OperationType.WRITE, `users/${user.id}`);
      setUser(lockedProfile);
      setDisplayNameInput(username);
      setCompletionUsername(username);
      setAllUsersList(prev => mergeById([lockedProfile], prev));
      writeLocalArray(LOCAL_KEYS.users, mergeById([lockedProfile], readLocalArray<UserProfile>(LOCAL_KEYS.users)));
      setViewingUserProfile(null);
      setActiveTab(Tab.PROFILE);
      showToast("Profile details saved locally. Opening your profile now.");
    } finally {
      setSavingProfileCompletion(false);
    }
  };

  const handleSignOut = async () => {
    if (confirm("Disconnect session?")) {
      // Sign out both the app facade and Firebase so a persisted Google
      // session cannot immediately restore the user after logout.
      await signOut();
      setUser(null);
      setViewingUserProfile(null);
      setActiveTab(Tab.EXPLORE);
    }
  };

  const getPublicAppBaseUrl = () => {
    const configuredUrl = (import.meta.env.VITE_PUBLIC_APP_URL || import.meta.env.VITE_APP_URL || "").trim();
    const baseUrl = configuredUrl || window.location.origin;
    return baseUrl.replace(/\/+$/, "");
  };

  const getProfileSlug = (profile?: UserProfile | null) => {
    const publicName = profile?.username || profile?.displayName || profile?.id || "";
    return normalizeUsername(publicName) || profile?.id || "profile";
  };

  const getProfileShareUrl = (profile?: UserProfile | null) => {
    return `${getPublicAppBaseUrl()}/user/${encodeURIComponent(getProfileSlug(profile))}`;
  };

  const getProfileIdentifierFromUrl = () => {
    const url = new URL(window.location.href);
    const pathMatch = url.pathname.match(/\/(?:user|profile)\/([^/?#]+)/i) || url.pathname.match(/\/@([^/?#]+)/i);
    const pathIdentifier = pathMatch ? decodeURIComponent(pathMatch[1]) : "";
    // Prefer path identifier (clean URL), fall back to query params for backward compat
    return pathIdentifier ||
      url.searchParams.get("profileUserId") ||
      url.searchParams.get("userId") ||
      url.searchParams.get("userid") ||
      url.searchParams.get("username") ||
      url.searchParams.get("profile") ||
      url.searchParams.get("user") ||
      "";
  };

  const setProfileUrlParam = (profile: UserProfile | { id: string; username?: string; displayName?: string }) => {
    const url = new URL(window.location.href);
    url.pathname = `/user/${encodeURIComponent(getProfileSlug(profile as UserProfile))}`;
    // Clean URL — remove all profile query params
    url.searchParams.delete("profileUserId");
    url.searchParams.delete("userId");
    url.searchParams.delete("userid");
    url.searchParams.delete("username");
    url.searchParams.delete("profile");
    url.searchParams.delete("user");
    window.history.replaceState({}, "", url.toString());
  };

  const clearProfileUrlParam = () => {
    const url = new URL(window.location.href);
    const hasProfilePath = /\/(?:user|profile)\/[^/?#]+/i.test(url.pathname) || /\/@[^/?#]+/i.test(url.pathname);
    const hasProfileQuery = url.searchParams.has("userId") || url.searchParams.has("userid") || url.searchParams.has("profileUserId") || url.searchParams.has("username") || url.searchParams.has("profile") || url.searchParams.has("user");
    if (!hasProfilePath && !hasProfileQuery) return;
    if (hasProfilePath) url.pathname = "/";
    url.searchParams.delete("userId");
    url.searchParams.delete("userid");
    url.searchParams.delete("profileUserId");
    url.searchParams.delete("username");
    url.searchParams.delete("profile");
    url.searchParams.delete("user");
    window.history.replaceState({}, "", url.toString());
  };

  const resolveProfileIdentifier = async (identifier: string): Promise<UserProfile | null> => {
    const cleanIdentifier = decodeURIComponent(identifier || "").trim().replace(/^@+/, "");
    if (!cleanIdentifier) return null;
    const normalizedIdentifier = normalizeUsername(cleanIdentifier).toLowerCase();
    const localUsers = mergeById(allUsersList, mergeById(readLocalArray<UserProfile>(LOCAL_KEYS.users), getFirebaseAuthUsers() as UserProfile[]));
    const cachedUser = localUsers.find((candidate) => {
      const usernameLower = (candidate.usernameLower || candidate.username || "").toLowerCase();
      const displaySlug = normalizeUsername(candidate.displayName || "").toLowerCase();
      return candidate.id === cleanIdentifier ||
        candidate.id.toLowerCase() === cleanIdentifier.toLowerCase() ||
        usernameLower === normalizedIdentifier ||
        displaySlug === normalizedIdentifier;
    });
    if (cachedUser) return cachedUser;

    try {
      const usernameSnap = await getDoc(doc(db, "usernames", normalizedIdentifier));
      if (usernameSnap.exists()) {
        const usernameRow = usernameSnap.data() as { userId?: string };
        if (usernameRow?.userId) {
          const userSnap = await getDoc(doc(db, "users", usernameRow.userId));
          if (userSnap.exists()) return { id: userSnap.id || usernameRow.userId, ...(userSnap.data() as UserProfile) };
          return { id: usernameRow.userId, username: cleanIdentifier, displayName: cleanIdentifier, createdAt: new Date().toISOString() };
        }
      }
    } catch (err) {
      console.warn("Username registry lookup failed; trying users collection:", err);
    }

    try {
      const usersSnap = await getDocs(query(collection(db, "users"), where("usernameLower", "==", normalizedIdentifier), limit(1)));
      let matchedUser: UserProfile | null = null;
      usersSnap.forEach((docSnap) => {
        if (!matchedUser) matchedUser = { id: docSnap.id, ...(docSnap.data() as UserProfile) };
      });
      if (matchedUser) return matchedUser;
    } catch (err) {
      console.warn("Username profile lookup failed; opening fallback profile:", err);
    }

    return null;
  };

  // Access user account lookup handler
  const handleViewUserProfile = async (userId: string, userName: string, userAvatar?: string) => {
    const localKnownUsers = mergeById(allUsersList, mergeById(readLocalArray<UserProfile>(LOCAL_KEYS.users), getFirebaseAuthUsers() as UserProfile[]));
    const cachedUser = localKnownUsers.find(u => u.id === userId);
    const authoredPin = pinsCatalog.find(pin => pin.authorId === userId);
    setProfileUrlParam(cachedUser || { id: userId, username: cachedUser?.username, displayName: cachedUser?.username || cachedUser?.displayName || userName || authoredPin?.authorName });

    const fallbackProfile: UserProfile = {
      id: userId,
      ...cachedUser,
      displayName: cachedUser?.displayName || cachedUser?.username || userName || authoredPin?.authorName || "Aesthetic Creator",
      username: cachedUser?.username,
      usernameLower: cachedUser?.usernameLower,
      photoURL: cachedUser?.photoURL || userAvatar || authoredPin?.authorAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${userId}`,
      bio: cachedUser?.bio || "Design aesthetics curator on hi photo. Sharing visual high-definition art concepts.",
      createdAt: cachedUser?.createdAt || authoredPin?.createdAt || new Date().toISOString(),
      isVerified: cachedUser?.isVerified,
      isAdmin: cachedUser?.isAdmin,
      followerBoost: cachedUser?.followerBoost,
      followingBoost: cachedUser?.followingBoost
    };

    if (user && userId === user.id) {
      setViewingUserProfile(null);
      setActiveTab(Tab.PROFILE);
      return;
    }

    // Open the best-known profile immediately so Supabase latency or permissions never block navigation.
    setViewingUserProfile(fallbackProfile);
    setActiveTab(Tab.PROFILE);
    setAuthChecking(true);

    try {
      const snap = await getDoc(doc(db, "users", userId));
      if (snap.exists()) {
        const liveProfile = { id: snap.id, ...(snap.data() as UserProfile) };
        setProfileUrlParam(liveProfile);
        setViewingUserProfile(liveProfile);
        setAllUsersList(prev => mergeById([liveProfile], prev));
        writeLocalArray(LOCAL_KEYS.users, mergeById([liveProfile], readLocalArray<UserProfile>(LOCAL_KEYS.users)));
      }
    } catch (err) {
      console.warn("Opening cached profile because the live profile lookup failed:", err);
    } finally {
      setAuthChecking(false);
    }
  };

  useEffect(() => {
    const openProfileFromUrl = () => {
      const profileIdentifier = getProfileIdentifierFromUrl();
      if (!profileIdentifier) return;
      const cachedProfile = appFirstDiscoverableUsers.find((candidate) => {
        const usernameLower = (candidate.usernameLower || candidate.username || "").toLowerCase();
        const displaySlug = normalizeUsername(candidate.displayName || "").toLowerCase();
        const normalizedIdentifier = normalizeUsername(profileIdentifier).toLowerCase();
        return candidate.id === profileIdentifier ||
          candidate.id.toLowerCase() === profileIdentifier.toLowerCase() ||
          usernameLower === normalizedIdentifier ||
          displaySlug === normalizedIdentifier;
      });

      if (cachedProfile) {
        handleViewUserProfile(cachedProfile.id, cachedProfile.displayName || cachedProfile.username || "Aesthetic Creator", cachedProfile.photoURL);
        return;
      }

      void resolveProfileIdentifier(profileIdentifier).then((resolvedProfile) => {
        if (resolvedProfile) {
          handleViewUserProfile(resolvedProfile.id, resolvedProfile.displayName || resolvedProfile.username || "Aesthetic Creator", resolvedProfile.photoURL);
        } else {
          handleViewUserProfile(profileIdentifier, profileIdentifier, undefined);
        }
      });
    };
    openProfileFromUrl();
    window.addEventListener("popstate", openProfileFromUrl);
    return () => window.removeEventListener("popstate", openProfileFromUrl);
  }, [appFirstDiscoverableUsers.length, user?.id]);

  const handleClearCachedSettings = () => {
    if (confirm("Flush local search histories and chat threads?")) {
      safeStorage.removeItem("pintrest_ai_chat_history");
      safeStorage.removeItem("hi_photo_tickets");
      safeStorage.removeItem("hi_photo_persona_id");
      alert("App caches cleared successfully!");
      window.location.reload();
    }
  };

  // Theme application class mapping
  const getThemeClass = () => {
    if (currentTheme === "candy") return "bg-pink-50 text-pink-950 theme-candy";
    if (currentTheme === "midnight") return "bg-indigo-950 text-indigo-50 theme-midnight";
    if (currentTheme === "royal") return "bg-violet-50 text-violet-950 theme-royal";
    if (currentTheme === "dark") return "bg-neutral-900 text-gray-100 theme-dark";
    if (currentTheme === "warm") return "bg-[#faf8f5] text-amber-950 theme-warm";
    if (currentTheme === "ocean") return "bg-sky-50 text-sky-950 theme-ocean";
    if (currentTheme === "forest") return "bg-emerald-50 text-emerald-950 theme-forest";
    if (currentTheme === "sunset") return "bg-rose-50 text-rose-950 theme-sunset";
    return "bg-white text-gray-900";
  };

  const getHeaderClass = () => {
    if (currentTheme === "candy") return "bg-pink-100/95 border-pink-200 text-pink-950";
    if (currentTheme === "midnight") return "bg-indigo-950/95 border-indigo-800 text-indigo-50";
    if (currentTheme === "royal") return "bg-violet-100/95 border-violet-200 text-violet-950";
    if (currentTheme === "dark") return "bg-neutral-950/95 border-neutral-800 text-white";
    if (currentTheme === "warm") return "bg-[#f4efe8]/95 border-amber-200/50 text-amber-950";
    if (currentTheme === "ocean") return "bg-sky-100/95 border-sky-200 text-sky-950";
    if (currentTheme === "forest") return "bg-emerald-100/95 border-emerald-200 text-emerald-950";
    if (currentTheme === "sunset") return "bg-rose-100/95 border-rose-200 text-rose-950";
    return "bg-white/95 border-gray-150 text-gray-950";
  };

  return (
    <div
      id="pinterest-root"
      className={`min-h-screen flex flex-col font-sans transition-colors duration-300 antialiased ${getThemeClass()}`}
    >

      {/* 1. BRAND DYNAMIC HEADER (Sidebar Enabled Layout) */}
      <header className={`sticky top-0 backdrop-blur-md border-b z-30 px-3 md:px-6 py-3 shrink-0 flex items-center justify-between gap-4 transition-colors duration-300 ${getHeaderClass()}`}>

        {/* Left Side: Sidebar Toggle & App Brand Logo */}
        <div className="flex items-center gap-2 md:gap-3 shrink-0">
          <button
            id="sidebar-toggle-btn"
            onClick={() => setSidebarOpen(prev => !prev)}
            className={`p-2 rounded-full cursor-pointer transition-colors ${
              currentTheme === "dark"
                ? "hover:bg-neutral-800 text-gray-300 hover:text-white"
                : currentTheme === "warm"
                ? "hover:bg-amber-100 text-amber-900"
                : "hover:bg-gray-100 text-gray-600 hover:text-gray-900"
            }`}
            title="Toggle Navigation Menu"
          >
            <Menu size={18} />
          </button>

          <div
            onClick={() => {
              setViewingUserProfile(null);
              setActiveTab(Tab.EXPLORE);
              setActiveCategory("All");
              setSearchQuery("");
            }}
            className="flex items-center gap-2 cursor-pointer shrink-0"
          >
            {/* CAMERA LENS ICON */}
            <div className="w-8 h-8 rounded-full overflow-hidden border border-red-500/10 shadow-xs ring-1 ring-red-500/20 bg-white p-0.5 flex items-center justify-center">
              <img
                src={hiPhotoLogo}
                alt="hi photo logo"
                className="w-full h-full object-cover scale-110"
                onError={(e) => {
                  (e.target as any).style.display = 'none';
                }}
              />
            </div>
            <span className="font-display text-sm md:text-base font-extrabold tracking-tight bg-linear-to-r from-red-600 to-orange-500 bg-clip-text text-transparent hidden sm:inline">
              hi photo
            </span>
          </div>
        </div>

        {/* Middle: Global Search Box (Desktop view only) */}
        <div className="grow min-w-0 max-w-sm relative hidden lg:block">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400 pointer-events-none">
            <Search size={13} />
          </span>
          <input
            id="global-search-input"
            type="text"
            placeholder="Search beautiful vibes..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setActiveTab(Tab.EXPLORE);
            }}
            className={`w-full pl-9 pr-8 py-2 text-xs rounded-full border border-transparent transition-all focus:outline-hidden ${
              currentTheme === "dark"
                ? "bg-neutral-800 text-white focus:bg-neutral-700"
                : "bg-gray-100 text-gray-900 focus:bg-white focus:border-gray-250"
            }`}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-2 text-gray-400 hover:text-gray-600 text-xs cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>

        {/* Right Side: Tab shortcuts on mobile + Avatar / Auth trigger */}
        <div className="flex items-center gap-1.5 md:gap-3 shrink-0 ml-auto overflow-visible">

          {/* Mobile Specific Micro Tab Shortcuts (Taps trigger direct route shifts) */}
          <div className="hidden">
            <button
              onClick={() => {
                setViewingUserProfile(null);
                setActiveTab(Tab.EXPLORE);
              }}
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                activeTab === Tab.EXPLORE
                  ? "text-red-500 bg-red-500/10"
                  : "hover:text-red-500 active:scale-90"
              }`}
              title="Feed Explorer"
            >
              <Compass size={16} />
            </button>
            <button
              onClick={() => {
                setViewingUserProfile(null);
                setActiveTab(Tab.CREATE);
              }}
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                activeTab === Tab.CREATE
                  ? "text-red-500 bg-red-500/10"
                  : "hover:text-red-500 active:scale-90"
              }`}
              title="Create Inspo"
            >
              <Plus size={16} />
            </button>
            <button
              onClick={() => {
                setViewingUserProfile(null);
                handleOpenDmInbox();
              }}
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                activeTab === Tab.CHATROOM
                  ? "text-red-500 bg-red-500/10"
                  : "hover:text-red-500 active:scale-90"
              }`}
              title="Open DMs"
            >
              <MessageSquare size={16} />
            </button>
            <button
              onClick={() => {
                setViewingUserProfile(null);
                setActiveTab(Tab.AI_INSPIRE);
              }}
              className={`p-2 rounded-full transition-colors cursor-pointer ${
                activeTab === Tab.AI_INSPIRE
                  ? "text-red-500 bg-red-500/10"
                  : "hover:text-red-500 active:scale-90"
              }`}
              title="hi photo ai (Pina)"
            >
              <Bot size={16} />
            </button>
          </div>

          <div className="relative">
            <button
              id="navbar-notifications-btn"
              type="button"
              onClick={() => { setNotificationsOpen(prev => !prev); markNotificationsRead(); }}
              className={`h-9 px-3 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                notificationsEnabled
                  ? currentTheme === "dark" ? "bg-neutral-850 text-white border-neutral-700 hover:bg-neutral-800" : "bg-white text-gray-800 border-gray-200 hover:bg-gray-50"
                  : "bg-gray-100 text-gray-400 border-gray-200"
              }`}
              title="Notifications"
              aria-label="Notifications"
            >
              {notificationsEnabled ? <Bell size={15} /> : <BellOff size={15} />}
              {unreadNotificationCount > 0 && <span className="absolute -top-1 -right-1 min-w-4 h-4 rounded-full bg-red-600 text-white text-[9px] leading-4 text-center font-black">{unreadNotificationCount}</span>}
            </button>
            {notificationsOpen && (
              <div className="fixed inset-x-3 top-16 z-80 w-auto max-h-[calc(100vh-5rem)] rounded-3xl border border-gray-150 bg-white text-gray-900 shadow-2xl overflow-hidden sm:absolute sm:inset-x-auto sm:right-0 sm:top-11 sm:w-80 sm:max-w-[calc(100vw-1rem)]">
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                  <div>
                    <p className="text-xs font-black">Notifications</p>
                    <p className="text-[9px] text-gray-400">Likes, comments, pokes, and new user joins</p>
                  </div>
                  <button onClick={() => setNotificationsEnabled(v => !v)} className="rounded-full bg-gray-100 px-2.5 py-1 text-[9px] font-bold">{notificationsEnabled ? "On" : "Off"}</button>
                </div>
                <div className="max-h-[calc(100vh-10rem)] overflow-y-auto p-2 sm:max-h-96">
                  {!notificationsEnabled ? (
                    <p className="p-4 text-center text-xs text-gray-400">Notifications are turned off.</p>
                  ) : visibleNotifications.length === 0 ? (
                    <p className="p-4 text-center text-xs text-gray-400">No likes, comments, pokes, or joins yet.</p>
                  ) : visibleNotifications.map((item) => (
                    <button key={item.id} onClick={() => {
                      setNotificationsOpen(false);
                      if (item.type === "like" && item.pinId) {
                        if (item.actorId) handleViewUserProfile(item.actorId, item.actorName, item.actorAvatar);
                        setSelectedPinId(item.pinId);
                      } else if (item.pinId) {
                        setSelectedPinId(item.pinId);
                      } else if (item.profileUserId) {
                        handleViewUserProfile(item.profileUserId, item.actorName, item.actorAvatar);
                      }
                    }} className="w-full text-left rounded-2xl p-3 hover:bg-gray-50 flex gap-2 border border-transparent hover:border-gray-100">
                      <img src={item.actorAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${item.actorId}`} alt={item.actorName} className="w-9 h-9 rounded-full object-cover bg-gray-100 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold truncate">{item.title}</p>
                        <p className="text-[10px] text-gray-500 line-clamp-2">{item.message}</p>
                        <p className="mt-1 text-[8px] font-mono text-gray-400">{item.createdAt ? new Date(item.createdAt).toLocaleString() : "Now"}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            id="navbar-dm-btn"
            type="button"
            onClick={handleOpenDmInbox}
            className={`h-9 px-3 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              activeTab === Tab.CHATROOM
                ? "bg-linear-to-r from-sky-500 to-purple-600 text-white border-purple-500 shadow-sm"
                : currentTheme === "dark"
                  ? "bg-neutral-850 text-white border-neutral-700 hover:bg-neutral-800"
                  : "bg-white text-gray-800 border-gray-200 hover:bg-gray-50"
            }`}
            title="Open DMs"
            aria-label="Open DMs"
          >
            <MessageSquare size={15} />
            <span className="hidden sm:inline">DMs</span>
          </button>

          <button
            id="theme-toggle-btn"
            type="button"
            onClick={() => setCurrentTheme(currentTheme === "dark" ? "white" : "dark")}
            className={`h-9 px-3 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              currentTheme === "dark"
                ? "bg-white text-gray-950 border-white hover:bg-gray-100"
                : "bg-gray-950 text-white border-gray-900 hover:bg-gray-800"
            }`}
            title={currentTheme === "dark" ? "Switch to white mode" : "Switch to dark mode"}
            aria-label={currentTheme === "dark" ? "Switch to white mode" : "Switch to dark mode"}
          >
            {currentTheme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            <span className="hidden sm:inline">{currentTheme === "dark" ? "White" : "Dark"}</span>
          </button>

          {/* Profile Auth state action */}
          <div className="flex items-center gap-2">
            {authChecking ? (
              <span className="w-5 h-5 rounded-full border-2 border-gray-150 border-t-red-600 animate-spin shrink-0" />
            ) : user ? (
              <div className="flex items-center gap-1.5">
                <button
                  id="navbar-profile-btn"
                  onClick={() => {
                    setViewingUserProfile(null);
                    setActiveTab(Tab.PROFILE);
                  }}
                  className={`w-8.5 h-8.5 rounded-full overflow-hidden border transition-all cursor-pointer shrink-0 ${
                    activeTab === Tab.PROFILE && !viewingUserProfile ? "ring-2 ring-red-500 border-white" : "border-gray-150"
                  }`}
                  title="Your Profile"
                >
                  <img
                    src={user.photoURL || makeAvatarPlaceholder(user.displayName || user.username || "Hi Photos")}
                    alt={user.displayName}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                    onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = makeAvatarPlaceholder(user.displayName || user.username || "Hi Photos"); }}
                  />
                </button>

                <button
                  id="signout-launcher"
                  onClick={handleSignOut}
                  className="p-1.5 text-gray-400 hover:text-red-500 rounded-full hover:bg-gray-150 transition-colors cursor-pointer hidden md:block"
                  title="Sign Out"
                >
                  <LogOut size={13} />
                </button>
              </div>
            ) : (
              <button
                id="signup-launcher-btn"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center justify-center min-w-[72px] px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-full border border-red-600 shadow-md shadow-red-100 transition-all duration-150 active:scale-95 cursor-pointer shrink-0 opacity-100 visible relative z-10"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

      </header>

      {/* MOBILE ONLY SEARCH BAR */}
      <div className="p-3 border-b border-gray-150 block lg:hidden bg-gray-50/50">
        <div className="relative">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400 pointer-events-none">
            <Search size={13} />
          </span>
          <input
            id="global-search-mobile-input"
            type="text"
            placeholder="Search tags, style, aesthetic, interior..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setActiveTab(Tab.EXPLORE);
            }}
            className="w-full pl-9 pr-8 py-2 bg-white text-xs rounded-xl border border-gray-200 focus:outline-hidden text-gray-900"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3.5 top-2 text-gray-400 text-sm"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* 2. DYNAMIC WORKSPACE WITH INTEGRATED RESPONSIVE SIDEBAR */}
      <div
        className="flex grow relative min-h-0 w-full overflow-hidden"
        onTouchStart={(e) => {
          const touch = e.touches[0];
          (window as any)._swipeStartX = touch?.clientX ?? 0;
          (window as any)._swipeStartY = touch?.clientY ?? 0;
        }}
        onTouchEnd={(e) => {
          const touch = e.changedTouches[0];
          if (!touch) return;
          const dx = touch.clientX - ((window as any)._swipeStartX || 0);
          const dy = touch.clientY - ((window as any)._swipeStartY || 0);
          if (Math.abs(dx) > Math.abs(dy) && dx > 50 && !sidebarOpen) {
            setSidebarOpen(true);
          }
          if (Math.abs(dx) > Math.abs(dy) && dx < -50 && sidebarOpen && window.innerWidth < 1024) {
            setSidebarOpen(false);
          }
        }}
      >

        {/* RESPONSIVE FLOATING SIDEBAR OVERLAY FOR MOBILE VIEW */}
        {sidebarOpen && (
          <div
            id="mobile-sidebar-backdrop"
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/45 backdrop-blur-xs z-40 lg:hidden transition-opacity duration-300"
          />
        )}

        {/* INTEGRATED SIDEBAR */}
        <aside
          id="app-sidebar-nav"
          className={`shrink-0 z-45 transition-all duration-300 ease-in-out fixed inset-y-0 left-0 lg:static ${
            sidebarOpen ? "w-64 translate-x-0" : "w-0 -translate-x-full lg:translate-x-0 lg:w-16"
          } flex flex-col border-r h-full overflow-hidden ${
            currentTheme === "dark"
              ? "bg-neutral-950 border-neutral-800 text-white"
              : currentTheme === "warm"
              ? "bg-[#faf8f5] border-amber-200/50 text-amber-950"
              : "bg-white border-gray-150 text-gray-950"
          }`}
        >
          {/* Sidebar interior menu */}
          <div className="flex flex-col h-full py-5 px-3 w-64 overflow-y-auto">

            {/* Nav list */}
            <div className="space-y-1 grow">
              {[
                { id: Tab.EXPLORE, label: "Feed Explorer", icon: Compass, show: true },
                { id: Tab.BOARDS, label: "Boards Folder", icon: FolderHeart, show: !!user },
                { id: Tab.REELS, label: "Reels", icon: Film, show: true },
                { id: Tab.NOVELS, label: "Novels", icon: BookOpen, show: true },
                { id: Tab.GROUPS, label: "Groups", icon: Users, show: !!user },
                { id: Tab.CHATROOM, label: "DMs / Chats", icon: MessageSquare, show: true },
                { id: Tab.AI_INSPIRE, label: "hi photo ai", icon: Bot, show: true },
                { id: Tab.IMAGE_GEN, label: "Image Gen", icon: ImageIcon, show: true },
                { id: Tab.IMAGE_EDITOR, label: "Image Edit", icon: Wand2, show: true },
                { id: Tab.CREATE, label: "New", icon: Plus, show: true },
                { id: Tab.SETTINGS, label: "Design Settings", icon: Settings, show: true },
                { id: Tab.ABOUT, label: "About App", icon: Info, show: true },
                { id: Tab.ADMIN_DASHBOARD, label: "Admin Console", icon: ShieldAlert, show: isUserAdmin, highlight: true }
              ]
              .filter(item => item.show)
              .map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      if (item.id === Tab.CHATROOM) {
                        handleOpenDmInbox();
                      } else {
                        setViewingUserProfile(null);
                        setActiveTab(item.id);
                      }
                      if (window.innerWidth < 1024) {
                        setSidebarOpen(false);
                      }
                    }}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-3 transition-all cursor-pointer ${
                      sidebarOpen ? "justify-start" : "justify-start lg:justify-center"
                    } ${
                      isActive
                        ? item.highlight
                          ? "bg-blue-600 text-white shadow-md shadow-blue-500/10"
                          : "bg-red-650 text-white shadow-md shadow-red-500/10"
                        : item.highlight
                        ? "text-blue-500 hover:bg-blue-50"
                        : currentTheme === "dark"
                        ? "text-gray-400 hover:text-white hover:bg-neutral-900"
                        : currentTheme === "warm"
                        ? "text-amber-900 hover:bg-amber-100/50"
                        : "text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <Icon size={16} className="shrink-0" />
                    <span className={`transition-opacity duration-200 ${sidebarOpen ? "opacity-100" : "opacity-0 lg:hidden"}`}>
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Sidebar user container if open */}
            {sidebarOpen && user && (
              <div className="mt-auto border-t border-gray-100/10 pt-4 flex items-center justify-between">
                <div className="flex items-center gap-2 overflow-hidden">
                  <img
                    src={user.photoURL || makeAvatarPlaceholder(user.displayName || user.username || "Hi Photos")}
                    alt={user.displayName}
                    className="w-7 h-7 rounded-full object-cover shrink-0"
                    referrerPolicy="no-referrer"
                    onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = makeAvatarPlaceholder(user.displayName || user.username || "Hi Photos"); }}
                  />
                  <div className="text-left overflow-hidden">
                    <p className="text-[11px] font-bold truncate">{user.displayName}</p>
                    <p className="text-[9px] text-gray-400 truncate">Creator Profile</p>
                  </div>
                </div>
                <button
                  onClick={handleSignOut}
                  className="p-1.5 text-gray-400 hover:text-red-500 rounded-full hover:bg-gray-100/10 transition-colors cursor-pointer"
                  title="Sign Out"
                >
                  <LogOut size={13} />
                </button>
              </div>
            )}

            {sidebarOpen && !user && (
              <div className="mt-auto border-t border-gray-100/10 pt-4">
                <button
                  onClick={() => setAuthModalOpen(true)}
                  className="w-full py-2.5 bg-red-650 hover:bg-red-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors"
                >
                  Sign In / Register
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* CORE CANVAS WORKSPACE */}
        <main className="grow flex flex-col min-w-0 min-h-0 overflow-y-auto pb-20 lg:pb-0">
        {activeTab === Tab.EXPLORE && (
          <div className="w-full max-w-7xl mx-auto py-5 px-3 md:px-6 grow animate-fade-in flex flex-col">

            {/* Extended dynamic category pills selector list */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-5 scrollbar-none select-none">
              {EXTENDED_CATEGORIES.map((category) => (
                <button
                  id={`ctg-pill-${category.replace(/\s+/g, "-")}`}
                  key={category}
                  onClick={() => {
                    setActiveCategory(category);
                    setSearchQuery("");
                  }}
                  className={`px-4 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    activeCategory === category
                      ? "bg-red-600 text-white shadow-xs"
                      : "bg-gray-100 hover:bg-gray-150 text-gray-600"
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>

            {/* MATCHED CREATORS / USERS SEARCH SECTION */}
            {searchQuery && matchedUsers.length > 0 && (
              <div className="bg-red-50/45 rounded-3xl p-5 mb-6 border border-red-100/60 font-sans">
                <div className="flex items-center justify-between mb-3 select-none">
                  <div className="flex items-center gap-2">
                    <span className="text-[12px] font-bold text-gray-800 tracking-tight uppercase font-sans">Matched Creative Profiles</span>
                    <span className="bg-red-100 text-red-650 text-[9px] font-extrabold px-2 py-0.5 rounded-full font-mono">
                      {matchedUsers.length} FOUND
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                  {matchedUsers.map((creator) => {
                    const isVerifiedUser = creator.isVerified ||
                      creator.id === "admin" ||
                      creator.displayName?.toLowerCase().includes("akewusholaabdulbakri") ||
                      creator.id === "akewusholaabdulbakri";

                    return (
                      <div
                        id={`searched-userCard-${creator.id}`}
                        key={creator.id}
                        onClick={() => handleViewUserProfile(creator.id, creator.displayName || "Explorer")}
                        className="bg-white hover:bg-gray-50 border border-gray-150 rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer duration-200 hover:-translate-y-0.5 hover:shadow-xs text-left"
                      >
                        <img
                          src={creator.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${creator.id}`}
                          alt={creator.displayName}
                          className="w-10 h-10 rounded-full border border-gray-100 object-cover shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <h4 className="text-[11px] font-bold text-gray-800 truncate leading-tight">
                              {creator.displayName || "Aesthetic Creator"}
                            </h4>
                            {isVerifiedUser && (
                              <span className="bg-blue-500 text-white rounded-full p-[1.5px] inline-flex items-center justify-center shrink-0 w-3 h-3">
                                <ShieldCheck size={8} className="text-white" strokeWidth={3} />
                              </span>
                            )}
                          </div>
                          <p className="text-[9px] text-gray-400 truncate mt-0.5">
                            {creator.bio || "Inspirational aesthetics enthusiast"}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5">
                            <span className="text-[8px] bg-gray-100 hover:bg-gray-150 text-gray-500 hover:text-black font-semibold px-1.5 py-0.5 rounded-md duration-75">
                              View Profile
                            </span>
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleStartDirectChat(creator);
                              }}
                              className="inline-flex items-center gap-1 text-[8px] bg-linear-to-r from-sky-500 to-purple-600 hover:from-sky-600 hover:to-purple-700 text-white font-extrabold px-2 py-0.5 rounded-md duration-75 shadow-3xs"
                              title={`DM ${creator.displayName || "creator"}`}
                            >
                              <MessageSquare size={9} />
                              <span>DM</span>
                            </button>
                            <span className="text-[8px] font-mono text-gray-400 truncate">
                              @{creator.id.substring(0, 8)}...
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Live Search & Feed Load State */}
            {apiLoading && (
              <div id="live-pinterest-loader" className="w-full flex items-center justify-center gap-2 mb-5 py-2 bg-red-50 text-red-700 text-[10px] font-semibold font-mono rounded-full border border-red-100/40 animate-pulse tracking-wide select-none">
                <RefreshCw size={11} className="animate-spin" />
                <span>RETRIEVING LIVE HI PHOTOS AESTHETICS ENGINE RESOURCE...</span>
              </div>
            )}

            {/* Empty search matches fallback */}
            {filteredPins.length === 0 ? (
              <div className="m-auto text-center py-20 flex flex-col items-center">
                <Search size={38} className="text-gray-300 mb-3" />
                <h3 className="font-semibold text-gray-800 text-xs">No visual matches under category</h3>
                <p className="text-[10px] text-gray-400 mt-1 max-w-xs font-sans">
                  Try other tabs or expand categories to reveal gorgeous dynamic 4K UHD imagery grids.
                </p>
                <button
                  id="reset-search-btn"
                  onClick={() => {
                    setSearchQuery("");
                    setActiveCategory("All");
                  }}
                  className="mt-6 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold rounded-xl transition-colors cursor-pointer border border-gray-250"
                >
                  Reset visual parameters
                </button>
              </div>
            ) : (
              /* Hi Photos Responsive Grid system (Custom comfort / cozy setting supporting ultra-wide) */
              <div className="grow">
                <div
                  className={`gap-4 ${
                    gridDensity === "cozy"
                      ? "columns-3 sm:columns-4 md:columns-5 lg:columns-6 xl:columns-7 2xl:columns-8"
                      : "columns-2 sm:columns-3 md:columns-4 lg:columns-5 xl:columns-6 2xl:columns-7"
                  }`}
                >
                  {filteredPins.map((pin, index) => (
                    <div
                      key={pin.id}
                      className="break-inside-avoid mb-4"
                    >
                      <PinCard
                        pin={pin}
                        onClick={() => setSelectedPinId(pin.id)}
                        boards={boards}
                        onSaveToBoard={handleSaveToBoard}
                        onLikeToggle={handleLikeToggle}
                        onViewUserProfile={handleViewUserProfile}
                        onSharePin={openShareSheet}
                      />
                    </div>
                  ))}
                </div>

                {/* --- AUTOMATED UNENDING IMAGES DYNAMIC LOADER (Sentinel Observer) --- */}
                <div className="mt-8 py-6 border-t border-gray-100 flex flex-col items-center justify-center font-sans">
                  <p className="text-[10px] uppercase font-bold text-gray-400 tracking-widest font-mono mb-2">
                    Endless stream activated (auto-loading as you scroll)
                  </p>
                  <div className="flex items-center gap-2 text-xs font-semibold text-red-600">
                    {loadingMore ? (
                      <>
                        <RefreshCw size={14} className="animate-spin text-red-600" />
                        <span>Rendering UHD reference slots...</span>
                      </>
                    ) : (
                      <>
                        <span className="w-1.5 h-1.5 bg-red-600 rounded-full animate-ping" />
                        <span className="text-gray-400 text-[11px] font-sans">Scroll down to discover continuous inspirations</span>
                      </>
                    )}
                  </div>
                  {/* Invisible loader element monitored by intersection observer */}
                  <div ref={sentinelRef} className="h-4 w-full mt-4" />
                </div>

              </div>
            )}
          </div>
        )}

        {activeTab === Tab.IMAGE_SEARCH && (
          <div className="w-full max-w-7xl mx-auto py-5 px-3 md:px-6 grow animate-fade-in flex flex-col">
            <button type="button" onClick={() => setActiveTab(Tab.EXPLORE)} className="mb-4 inline-flex w-fit items-center gap-2 rounded-full bg-gray-100 px-4 py-2 text-xs font-black text-gray-700 hover:bg-gray-200">
              <ArrowLeft size={14} /> Back to feed
            </button>
            <div className="rounded-[2rem] border border-red-100 bg-linear-to-br from-red-50 via-white to-purple-50 p-4 md:p-6 shadow-xs">
              <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.22em] text-red-600">Visual Search 2.0</p>
                  <h2 className="mt-1 text-2xl font-black text-gray-950">Search by image in its own tab</h2>
                  <p className="mt-1 max-w-2xl text-xs font-semibold text-gray-500">Upload a photo or describe a sketch. Hi Photos fetches live reverse-image matches when available and falls back to local color, tag, title, and description matching.</p>
                </div>
                <button type="button" onClick={() => setVisualSearchOpen(v => !v)} className="shrink-0 rounded-full bg-gray-950 px-4 py-2 text-[11px] font-black text-white shadow-lg cursor-pointer inline-flex items-center gap-1.5">
                  <Camera size={14} /> {visualSearchOpen ? "Hide uploader" : "Open uploader"}
                </button>
              </div>

              {(visualSearchOpen || !visualSearchPreview) && (
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-[150px_1fr] gap-4 items-start">
                  <label className="h-40 rounded-3xl border-2 border-dashed border-red-200 bg-white flex items-center justify-center overflow-hidden cursor-pointer text-center text-[11px] font-bold text-gray-500">
                    {visualSearchPreview ? <img src={visualSearchPreview} alt="Visual search upload preview" className="w-full h-full object-cover" /> : <span><ImageIcon size={28} className="mx-auto mb-2 text-red-500" />Upload image</span>}
                    <input type="file" accept="image/*" className="hidden" onChange={(event) => void runVisualSearch(event.target.files?.[0])} />
                  </label>
                  <div className="space-y-3">
                    <input value={visualSearchHint} onChange={(event) => setVisualSearchHint(event.target.value)} placeholder="Sketch idea: dark academia Lagos apartment, Ankara street style..." className="w-full rounded-2xl border border-gray-200 bg-white px-4 py-3 text-xs text-gray-900 focus:outline-hidden focus:ring-2 focus:ring-red-500/30" />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => void runVisualSearch(null)} className="rounded-full bg-red-600 px-4 py-2.5 text-[10px] font-black text-white cursor-pointer inline-flex items-center gap-1"><Search size={12}/>Search sketch</button>
                      <button type="button" onClick={() => applySmartFeatureSearch("dark academia Lagos apartment interior moody wood books", "AI Style Board Generator drafted a search-board for dark academia Lagos apartment ideas.")} className="rounded-full bg-purple-600 px-4 py-2.5 text-[10px] font-black text-white cursor-pointer inline-flex items-center gap-1"><Wand2 size={12}/>AI board</button>
                      <button type="button" onClick={() => applySmartFeatureSearch("red pink ankara street style fashion", "Color Hunt is filtering pins by a red/pink palette and wearable fashion cues.")} className="rounded-full bg-pink-600 px-4 py-2.5 text-[10px] font-black text-white cursor-pointer inline-flex items-center gap-1"><Palette size={12}/>Color hunt</button>
                    </div>
                    {visualSearchSummary && <p className="rounded-2xl bg-white/80 px-3 py-2 text-[10px] font-semibold text-gray-600 border border-gray-100">{visualSearchSummary}</p>}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400">Similar image results</p>
                <h3 className="text-lg font-black text-gray-950">{visualMatchedPins.length} matches found</h3>
              </div>
              {apiLoading && <RefreshCw size={18} className="animate-spin text-red-600" />}
            </div>

            <div className="mt-4 grow">
              {visualMatchedPins.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-gray-200 bg-white p-10 text-center text-xs font-bold text-gray-400">Upload an image to fetch and display similar images.</div>
              ) : (
                <div className="columns-2 sm:columns-3 md:columns-4 lg:columns-5 xl:columns-6 gap-4">
                  {visualMatchedPins.map((pin) => (
                    <div key={pin.id} className="break-inside-avoid mb-4">
                      <PinCard pin={pin} onClick={() => setSelectedPinId(pin.id)} boards={boards} onSaveToBoard={handleSaveToBoard} onLikeToggle={handleLikeToggle} onViewUserProfile={handleViewUserProfile} onSharePin={openShareSheet} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}


        {activeTab === Tab.REELS && (
          <div className="w-full h-full bg-black relative" style={{ height: "100vh", maxHeight: "100vh" }}>
            <ReelsHub
              reels={reelsCatalog}
              currentUserId={user?.id}
              onLike={(id) => void handleLikeToggle(id)}
              onComment={(id) => setSelectedPinId(id)}
              onShare={(id) => { const pin = reelsCatalog.find(p => p.id === id); if (pin) openShareSheet(pin); }}
            />
          </div>
        )}

        {activeTab === Tab.NOVELS && <NovelLibrary onBack={() => setActiveTab(Tab.EXPLORE)} />}

        {activeTab === Tab.GROUPS && (
          <div className="w-full max-w-6xl mx-auto px-4 py-5 grow animate-fade-in">
            <div className="mb-5">
              <p className="text-[10px] font-black uppercase tracking-[0.22em] text-red-600">Groups</p>
              <h2 className="text-2xl font-black text-gray-950">Create groups and share posts</h2>
              <p className="text-xs font-semibold text-gray-500">Admins can promote members, remove members, and moderate shared pins, videos, and text posts.</p>
            </div>
            <form onSubmit={handleCreateGroup} className="mb-6 rounded-3xl border border-gray-100 bg-white p-4 shadow-xs grid gap-3 md:grid-cols-[1fr_1fr_auto]">
              <input value={groupNameInput} onChange={(e) => setGroupNameInput(e.target.value)} placeholder="Group name" className="rounded-2xl border border-gray-200 px-4 py-3 text-sm font-bold" />
              <input value={groupDescriptionInput} onChange={(e) => setGroupDescriptionInput(e.target.value)} placeholder="Group description" className="rounded-2xl border border-gray-200 px-4 py-3 text-sm font-bold" />
              <button className="rounded-2xl bg-red-600 px-5 py-3 text-sm font-black text-white inline-flex items-center gap-2 justify-center"><UserPlus size={16}/>Create</button>
              <div className="md:col-span-3 flex flex-wrap gap-2">
                {appFirstDiscoverableUsers.filter(candidate => candidate.id !== user?.id).slice(0, 12).map(candidate => (
                  <label key={candidate.id} className={`rounded-full border px-3 py-1.5 text-[11px] font-bold cursor-pointer ${groupMemberIds.includes(candidate.id) ? "border-red-500 bg-red-50 text-red-700" : "border-gray-200 text-gray-500"}`}>
                    <input type="checkbox" className="sr-only" checked={groupMemberIds.includes(candidate.id)} onChange={() => setGroupMemberIds(prev => prev.includes(candidate.id) ? prev.filter(id => id !== candidate.id) : [...prev, candidate.id])}/>
                    {candidate.displayName || candidate.id}
                  </label>
                ))}
              </div>
            </form>
            <div className="grid gap-4 md:grid-cols-2">
              {groups.map(group => {
                const canAdmin = group.admins.includes(user?.id || "");
                return <div key={group.id} className="rounded-3xl border border-gray-100 bg-white p-4 shadow-xs">
                  <div className="flex items-start justify-between gap-3"><div><h3 className="font-black text-gray-950 flex items-center gap-2"><Users size={18}/>{group.name}</h3><p className="text-xs text-gray-500">{group.description || "No description"}</p></div>{canAdmin && <span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-black text-amber-700 inline-flex gap-1"><Crown size={11}/>Admin</span>}</div>
                  <div className="mt-3 space-y-2">{group.members.map(member => <div key={member.userId} className="flex items-center justify-between rounded-2xl bg-gray-50 px-3 py-2 text-xs"><span className="font-bold">{member.displayName} {member.role === "admin" ? "• admin" : ""}</span>{canAdmin && member.userId !== group.ownerId && <span className="flex gap-2"><button onClick={() => handleToggleGroupAdmin(group.id, member.userId)} className="text-blue-600 font-black">{member.role === "admin" ? "Demote" : "Promote"}</button><button onClick={() => handleRemoveGroupMember(group.id, member.userId)} className="text-red-600 font-black">Remove</button></span>}</div>)}</div>
                  <div className="mt-3 border-t border-gray-100 pt-3"><p className="text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">Shared posts</p>{group.sharedPinIds.length === 0 ? <p className="text-xs font-semibold text-gray-400">No posts shared yet.</p> : <div className="flex flex-wrap gap-2">{group.sharedPinIds.slice(0,6).map(id => { const pin = pinsCatalog.find(p => p.id === id); return pin ? <button key={id} onClick={() => setSelectedPinId(id)} className="rounded-full bg-red-50 px-3 py-1 text-[11px] font-bold text-red-700">{pin.mediaType === "video" ? "🎬" : pin.mediaType === "text" ? "📝" : "📌"} {pin.title.slice(0,24)}</button> : null;})}</div>}</div>
                </div>;
              })}
            </div>
            {groups.length > 0 && (
              <div className="mt-6 rounded-[2rem] border border-gray-100 bg-white p-4 shadow-xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <div><p className="text-[10px] font-black uppercase tracking-widest text-red-600">Group chat</p><h3 className="text-lg font-black text-gray-950">Reply, tag, react, plan and play</h3></div>
                  <select value={activeGroupId || groups[0]?.id || ""} onChange={(e) => setActiveGroupId(e.target.value)} className="rounded-2xl border border-gray-200 px-3 py-2 text-xs font-bold">
                    {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
                  </select>
                </div>
                {(() => {
                  const chatGroup = groups.find(group => group.id === (activeGroupId || groups[0]?.id));
                  if (!chatGroup) return null;
                  return <div>
                    <div className="max-h-96 overflow-y-auto rounded-3xl bg-gray-50 p-3 space-y-3">
                      {(chatGroup.messages || []).length === 0 ? <p className="p-6 text-center text-xs font-bold text-gray-400">No group messages yet. Start with a reply, @username tag, poll, event, location, document, or game.</p> : (chatGroup.messages || []).map(message => (
                        <div key={message.id} className={`rounded-3xl border p-3 ${message.senderId === user?.id ? "ml-auto max-w-[86%] border-red-100 bg-red-50" : "mr-auto max-w-[86%] border-gray-100 bg-white"}`}>
                          <div className="mb-1 flex items-center justify-between gap-3"><span className="text-[11px] font-black text-gray-900">@{message.senderName.replace(/\s+/g, "")}</span><span className="text-[9px] font-mono text-gray-400">{new Date(message.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span></div>
                          {message.replyTo && <div className="mb-2 rounded-2xl border-l-4 border-purple-500 bg-purple-50 px-3 py-2 text-[10px] font-bold text-purple-800">Replying to {message.replyTo.authorName}: {message.replyTo.text}</div>}
                          <p className="whitespace-pre-wrap break-words text-xs font-semibold text-gray-700">{message.text.split(/(@[\w.-]+)/g).map((part, idx) => part.startsWith("@") ? <span key={idx} className="font-black text-red-600">{part}</span> : part)}</p>
                          {message.document && <a href={message.document.url} download={message.document.name} className="mt-2 inline-flex items-center gap-2 rounded-2xl bg-white px-3 py-2 text-[11px] font-black text-blue-700 border"><FileUp size={13}/>{message.document.name}</a>}
                          {message.poll && <div className="mt-2 rounded-2xl bg-white p-3 border"><p className="text-xs font-black"><Vote size={13} className="inline mr-1"/>{message.poll.question}</p><div className="mt-2 grid gap-1">{message.poll.options.map(option => { const votes = Object.values(message.poll?.votes || {}).filter(v => v === option).length; return <button key={option} onClick={() => handleVoteGroupPoll(chatGroup.id, message.id, option)} className="rounded-xl bg-gray-50 px-3 py-2 text-left text-[11px] font-bold hover:bg-red-50">{option} • {votes} vote{votes === 1 ? "" : "s"}</button>; })}</div></div>}
                          {message.event && <div className="mt-2 rounded-2xl bg-amber-50 p-3 text-[11px] font-bold text-amber-800"><CalendarDays size={13} className="inline mr-1"/>{message.event.title} — {new Date(message.event.date).toLocaleString()}</div>}
                          {message.location && <a href={message.location.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-2 rounded-2xl bg-emerald-50 px-3 py-2 text-[11px] font-black text-emerald-700"><MapPinned size={13}/>{message.location.label}</a>}
                          <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-gray-100 pt-2 text-[10px] font-black text-gray-500"><button onClick={() => setGroupReplyTo({ id: message.id, authorName: message.senderName, text: message.text })}>Reply</button>{["❤️","😂","🔥","👍"].map(emoji => <button key={emoji} onClick={() => handleReactToGroupMessage(chatGroup.id, message.id, emoji)}>{emoji} {(message.reactions?.[emoji] || []).length || ""}</button>)}</div>
                        </div>
                      ))}
                    </div>
                    {groupReplyTo && <div className="mt-3 flex items-center justify-between rounded-2xl border border-purple-100 bg-purple-50 px-3 py-2 text-xs"><span><b>Replying to {groupReplyTo.authorName}:</b> {groupReplyTo.text}</span><button onClick={() => setGroupReplyTo(null)}><X size={14}/></button></div>}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <input value={groupMessageInput} onChange={(e) => setGroupMessageInput(e.target.value)} placeholder="Message group, tag @username..." className="min-w-[220px] grow rounded-2xl border border-gray-200 px-4 py-3 text-xs font-bold" />
                      <button onClick={() => handleSendGroupMessage(chatGroup.id)} className="rounded-2xl bg-red-600 px-4 py-3 text-xs font-black text-white"><Send size={14}/></button>
                      <label className="rounded-2xl border border-gray-200 px-4 py-3 text-xs font-black cursor-pointer inline-flex items-center gap-1"><FileUp size={14}/>Doc<input type="file" className="hidden" onChange={(e) => handleGroupDocumentUpload(chatGroup.id, e.target.files?.[0])}/></label>
                      <button onClick={() => handleSendGroupLocation(chatGroup.id)} className="rounded-2xl border border-gray-200 px-4 py-3 text-xs font-black inline-flex items-center gap-1"><MapPinned size={14}/>Location</button>
                      <button onClick={() => handleStartGroupGame(chatGroup.id)} className="rounded-2xl border border-gray-200 px-4 py-3 text-xs font-black inline-flex items-center gap-1"><Gamepad2 size={14}/>Game</button>
                    </div>
                    <div className="mt-3 grid gap-2 md:grid-cols-[1fr_1fr_auto]"><input value={groupPollQuestion} onChange={(e) => setGroupPollQuestion(e.target.value)} placeholder="Poll question" className="rounded-2xl border border-gray-200 px-4 py-2 text-xs font-bold"/><input value={groupPollOptions} onChange={(e) => setGroupPollOptions(e.target.value)} placeholder="Options: Yes, No" className="rounded-2xl border border-gray-200 px-4 py-2 text-xs font-bold"/><button onClick={() => handleCreateGroupPoll(chatGroup.id)} className="rounded-2xl bg-purple-600 px-4 py-2 text-xs font-black text-white">Make poll</button></div>
                    <div className="mt-3 grid gap-2 md:grid-cols-[1fr_1fr_auto]"><input value={groupEventTitle} onChange={(e) => setGroupEventTitle(e.target.value)} placeholder="Event title" className="rounded-2xl border border-gray-200 px-4 py-2 text-xs font-bold"/><input type="datetime-local" value={groupEventDate} onChange={(e) => setGroupEventDate(e.target.value)} className="rounded-2xl border border-gray-200 px-4 py-2 text-xs font-bold"/><button onClick={() => handleCreateGroupEvent(chatGroup.id)} className="rounded-2xl bg-amber-500 px-4 py-2 text-xs font-black text-white">Add event</button></div>
                  </div>;
                })()}
              </div>
            )}
          </div>
        )}

        {/* PROFILE Tab rendering BOTH current user AND click-through creator profiles */}
        {activeTab === Tab.PROFILE && (
          <ProfileLayout
            user={user}
            viewingUserProfile={viewingUserProfile}
            onNavigateBack={() => {
              clearProfileUrlParam();
              if (viewingUserProfile) {
                setViewingUserProfile(null);
              } else {
                setActiveTab(Tab.EXPLORE);
              }
            }}
            onEditProfileTrigger={() => setActiveTab(Tab.SETTINGS)}
            boards={boards}
            pinsCatalog={pinsCatalog}
            onSelectPin={(pinId) => setSelectedPinId(pinId)}
            currentTheme={currentTheme}
            handleProfileImageUpload={handleProfileImageUpload}
            handleProfileCoverUpload={handleProfileCoverUpload}
            updatingProfile={updatingProfile}
            onCreateBoard={handleCreateBoard}
            onDeleteBoard={handleDeleteBoard}
            profileShareUrl={getProfileShareUrl(viewingUserProfile || user)}

            isFollowing={viewingUserProfile ? followingIds.includes(viewingUserProfile.id) : false}
            onFollowToggle={async () => {
              if (viewingUserProfile) {
                await handleFollowToggle(viewingUserProfile.id);
              }
            }}
            onStartDirectChat={handleStartDirectChat}
            onPokeUser={handlePokeUser}
            followerCount={(viewingUserProfile ? Math.max(followsCatalog.filter(f => f.followingId === viewingUserProfile.id).length, viewingUserProfile.followerBoost || 0) : Math.max(followsCatalog.filter(f => f.followingId === user?.id).length, user?.followerBoost || 0))}
            followingCount={(viewingUserProfile ? Math.max(followsCatalog.filter(f => f.followerId === viewingUserProfile.id).length, viewingUserProfile.followingBoost || 0) : Math.max(followsCatalog.filter(f => f.followerId === user?.id).length, user?.followingBoost || 0))}
            allUsersList={allUsersList}
            followsCatalog={followsCatalog}
            onViewUserProfile={handleViewUserProfile}
          />
        )}

        {/* Boards directory view */}
        {activeTab === Tab.BOARDS && (
          <div className="w-full">
            <div className="w-full max-w-6xl mx-auto px-4 pt-4 shrink-0 font-sans">
              <button
                id="boards-back-btn"
                onClick={() => setActiveTab(Tab.EXPLORE)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 hover:text-black text-xs font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer border border-gray-150 hover:scale-[1.02] active:scale-95 duration-200 shadow-3xs"
              >
                <ArrowLeft size={13} strokeWidth={2.5} />
                <span>Back to Feed</span>
              </button>
            </div>
            <BoardView
              boards={boards}
              pinsCatalog={pinsCatalog}
              onCreateBoard={handleCreateBoard}
              onDeleteBoard={handleDeleteBoard}
              onSelectPin={(pinId) => setSelectedPinId(pinId)}
            />
          </div>
        )}

        {/* Pin Creator view */}
        {activeTab === Tab.CREATE && (
          <div className="w-full">
            <div className="w-full max-w-2xl mx-auto px-4 pt-4 shrink-0 font-sans">
              <button
                id="create-back-btn"
                onClick={() => setActiveTab(Tab.EXPLORE)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 hover:text-black text-xs font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer border border-gray-150 hover:scale-[1.02] active:scale-95 duration-200 shadow-3xs"
              >
                <ArrowLeft size={13} strokeWidth={2.5} />
                <span>Back to Feed</span>
              </button>
            </div>
            <CreatePinView
              boards={boards}
              taggableUsers={allUsersList.filter(u => u.id !== user?.id && (followingIds.includes(u.id) || followsCatalog.some(f => f.followerId === u.id && f.followingId === user?.id)))}
              onCreatePin={handleCreatePin}
              onNavigateToTab={(tab) => {
                setActiveTab(tab);
                setActiveCategory("All");
              }}
            />
          </div>
        )}

        {/* Live Community chatroom lounge */}
        {activeTab === Tab.CHATROOM && (
          <div className="fixed inset-0 z-60 bg-white text-gray-900 flex flex-col overflow-hidden">
            <div className="w-full px-3 sm:px-4 pt-3 shrink-0 font-sans">
              <button
                id="chatroom-back-btn"
                onClick={() => setActiveTab(Tab.EXPLORE)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 hover:text-black text-xs font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer border border-gray-150 hover:scale-[1.02] active:scale-95 duration-200 shadow-3xs hover:border-gray-350"
              >
                <ArrowLeft size={13} strokeWidth={2.5} />
                <span>Back to Feed</span>
              </button>
            </div>
            <CommunityChatroom
              onNavigateToTab={(tab) => setActiveTab(tab)}
              onViewUserProfile={handleViewUserProfile}
              directMessageTarget={dmTargetUser}
              onResetDirectMessageTarget={() => setDmTargetUser(null)}
              usersCatalog={appFirstDiscoverableUsers}
            />
          </div>
        )}

        {/* Inspirational AI Assistant "Pina" */}
        {activeTab === Tab.AI_INSPIRE && (
          <div className="fixed inset-0 z-60 bg-white text-gray-900 flex flex-col overflow-hidden">
            <div className="w-full px-3 sm:px-4 pt-3 shrink-0 font-sans bg-transparent">
              <button
                id="ai-back-btn"
                onClick={() => setActiveTab(Tab.EXPLORE)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 hover:text-black text-xs font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer border border-gray-150 hover:scale-[1.02] active:scale-95 duration-200 shadow-3xs"
              >
                <ArrowLeft size={13} strokeWidth={2.5} />
                <span>Back to Feed</span>
              </button>
            </div>
            <AIChatroom />
          </div>
        )}

        {/* Image Generation Tab */}
        {activeTab === Tab.IMAGE_EDITOR && (
        <ImageEditor />
      )}

      {activeTab === Tab.IMAGE_GEN && (
          <div className="fixed inset-0 z-60 bg-white text-gray-900 flex flex-col overflow-hidden">
            <div className="w-full px-3 sm:px-4 pt-3 shrink-0 font-sans bg-transparent">
              <button
                onClick={() => setActiveTab(Tab.EXPLORE)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 hover:text-black text-xs font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer border border-gray-150 hover:scale-[1.02] active:scale-95 duration-200 shadow-3xs"
              >
                <ArrowLeft size={13} strokeWidth={2.5} />
                <span>Back to Feed</span>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <ImageGenerator />
            </div>
          </div>
        )}

        {/* 2E. DETAILED SETTINGS TAB PANEL (Screenshot 5 / 7 details) */}
        {activeTab === Tab.SETTINGS && (
          <SettingsPanel
            user={user}
            currentTheme={currentTheme}
            setCurrentTheme={setCurrentTheme}
            gridDensity={gridDensity}
            setGridDensity={setGridDensity}
            displayNameInput={displayNameInput}
            setDisplayNameInput={setDisplayNameInput}
            bioInput={bioInput}
            setBioInput={setBioInput}
            updatingProfile={updatingProfile}
            onUpdateProfile={handleUpdateProfile}
            onSignOut={handleSignOut}
            onClearCachedSettings={handleClearCachedSettings}
            onBackToFeed={() => setActiveTab(Tab.EXPLORE)}
            onProfileImageUpload={handleProfileImageUpload}
          />
        )}

        {/* ABOUT & DEV PORTAL TAB PANEL */}
        {activeTab === Tab.ABOUT && (
          <div className="w-full max-w-6xl mx-auto px-4 py-8 font-sans">
            {/* Action Bar Header */}
            <div className="flex items-center justify-between pb-6 mb-8 border-b border-gray-100">
              <div>
                <h1 className="text-xl font-display font-extrabold tracking-tight text-gray-950">
                  About Hi Photos
                </h1>
                <p className="text-[11px] text-gray-400 mt-1">
                  Exquisite Visual Collections & Developer Connection Portals
                </p>
              </div>

              <button
                id="about-back-btn"
                onClick={() => setActiveTab(Tab.EXPLORE)}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 hover:text-black text-xs font-bold rounded-full flex items-center gap-1.5 transition-all cursor-pointer border border-gray-150 hover:scale-[1.02] active:scale-95 duration-250 shadow-3xs"
              >
                <ArrowLeft size={13} strokeWidth={2.5} />
                <span>Back to Feed</span>
              </button>
            </div>

            {/* Grid Bento Content */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Column: Platform info (cols-5) */}
              <div className={`lg:col-span-5 p-6 rounded-3xl border shadow-4xs ${
                currentTheme === "dark"
                  ? "bg-neutral-900 border-neutral-800 text-white"
                  : "bg-white border-gray-100 text-gray-950"
              }`}>
                <div className="flex items-center gap-2.5 mb-5">
                  <div className="w-8 h-8 rounded-full bg-red-650 flex items-center justify-center text-white text-xs font-extrabold shadow-xs">
                    HP
                  </div>
                  <div>
                    <h2 className="text-sm font-display font-black uppercase tracking-wider bg-linear-to-r from-red-600 to-orange-500 bg-clip-text text-transparent">
                      hi photo
                    </h2>
                    <p className="text-[9px] text-gray-400 uppercase font-bold tracking-widest leading-none mt-0.5">
                      Visual Curation Sandbox
                    </p>
                  </div>
                </div>

                <p className="text-xs text-gray-500 leading-relaxed font-sans mb-4">
                  Hi Photos is a high-fidelity visual exploration and sandbox social platform built to discover aesthetic interior items, structural Japandi kitchen layouts, Scandinavian architectural masterpieces, and modern concept interior designs.
                </p>

                <p className="text-xs text-gray-500 leading-relaxed font-sans mb-5">
                  Save visual items directly to personalized board folders, communicate in public lounge chatrooms or private direct channels, and run design iterations using our customized chat assistant <strong>Pina AI</strong>.
                </p>

                <div className="space-y-3 pt-3 border-t border-dashed border-gray-100">
                  <h3 className="text-[10px] uppercase font-bold text-gray-400 tracking-wider">
                    Core Capabilities
                  </h3>

                  <div className="flex gap-2.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1.5 shrink-0"></div>
                    <div>
                      <span className="text-[11px] font-bold block">UHD Responsive Masonry Columns</span>
                      <span className="text-[10px] text-gray-400">Optimized column alignments fitting from standard mobile widths to ultra-wide desktop displays cleanly.</span>
                    </div>
                  </div>

                  <div className="flex gap-2.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0"></div>
                    <div>
                      <span className="text-[11px] font-bold block">Intuitive Folder Boards</span>
                      <span className="text-[10px] text-gray-400">Quick-save indicators, real-time counters, and customizable directory folders to bookmark inspirations.</span>
                    </div>
                  </div>

                  <div className="flex gap-2.5">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0"></div>
                    <div>
                      <span className="text-[11px] font-bold block">Interactive Real-time Chats & Pina AI</span>
                      <span className="text-[10px] text-gray-400">Seamless communication rooms paired with server-side smart AI modeling support.</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Meet the Dev Akewushola Abdulbakri Temitope (cols-7) */}
              <div className={`lg:col-span-7 p-6 rounded-3xl border shadow-4xs ${
                currentTheme === "dark"
                  ? "bg-neutral-900 border-neutral-800 text-white"
                  : "bg-white border-gray-100 text-gray-950"
              }`}>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 mb-5 border-b border-gray-100">
                  <div>
                    <span className="text-[9px] uppercase font-bold px-2 py-0.5 rounded-md bg-red-100 text-red-700 tracking-wide font-mono select-none">
                      Lead Architect
                    </span>
                    <h2 className="text-base font-display font-black text-gray-950 tracking-tight mt-1">
                      Akewushola Abdulbakri Temitope
                    </h2>
                    <p className="text-[11px] text-gray-400 font-mono mt-0.5">
                      Ibadan, Nigeria • akewusholaabdulbakri101@gmail.com
                    </p>
                  </div>

                  <div className="flex items-center gap-1 bg-gray-50 px-2.5 py-1.5 rounded-xl border border-gray-150 font-mono text-[9px] text-gray-500">
                    <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-ping"></div>
                    <span>BUILD.WRITE.SING</span>
                  </div>
                </div>

                <div className="space-y-4 font-sans text-xs text-gray-500">
                  <div>
                    <h3 className="text-[11px] font-bold text-gray-900 uppercase tracking-wide flex items-center gap-1.5 mb-1">
                      <span>The Dev Profile</span>
                    </h3>
                    <p className="leading-relaxed">
                      Multi-stack Engineer with 3+ years of professional experience architecting distributed networks, computer-based testing (CBT) infrastructures serving thousands of active concurrent sessions, and AI-driven platforms. Creative developer focused on high-scale server performance (Rust, Python) as well as gorgeous product interfaces (React, Next).
                    </p>
                  </div>

                  <div>
                    <h3 className="text-[11px] font-bold text-gray-900 uppercase tracking-wide flex items-center gap-1.5 mb-1 font-mono text-[10px]">
                      <span>Collective & Creative Identity</span>
                    </h3>
                    <p className="leading-relaxed">
                      Beyond code, I recording rhythmic sonics and release tracks under the <strong>BNLSquad Collective</strong>. My ink work explores abstract human sentiment and philosophy in the digital modern era.
                    </p>
                  </div>
                </div>

                {/* Broadcasting Matrix Portals */}
                <div className="mt-6 pt-5 border-t border-dashed border-gray-100">
                  <h3 className="text-[10px] uppercase font-bold text-gray-400 tracking-wider mb-3">
                    Broadcasting Portals & Connect Matrix
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* Spotify/Onerpm */}
                    <a
                      href="https://onerpm.link/843186549150"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-2xl bg-gray-50 hover:bg-red-50 border border-gray-150 transition-all flex flex-col justify-between group cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-800 uppercase tracking-wide">Sound Catalogue</span>
                        <span className="text-[8px] bg-red-600 text-white rounded-md px-1 ml-1 scale-95 uppercase font-mono group-hover:scale-100 transition-transform">LISTEN</span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-500 truncate mt-1">onerpm.link/BNLSquad</span>
                      <span className="text-[10px] text-gray-450 mt-1 leading-tight font-sans">BNLSquad rhythmic sound narratives.</span>
                    </a>

                    {/* GitHub */}
                    <a
                      href="https://github.com/Neaterry6"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-2xl bg-gray-50 hover:bg-neutral-100 border border-gray-150 transition-all flex flex-col justify-between group cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-800 uppercase tracking-wide">Code Sandbox</span>
                        <span className="text-gray-400 text-xs">🐙</span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-500 truncate mt-1">github.com/Neaterry6</span>
                      <span className="text-[10px] text-gray-455 mt-1 leading-tight font-sans">Explore open source repositories on GitHub.</span>
                    </a>

                    {/* Tech Whatsapp */}
                    <a
                      href="https://whatsapp.com/channel/0029VbBHmTuJ3jv2aotR312I"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-2xl bg-gray-50 hover:bg-emerald-50 border border-gray-150 transition-all flex flex-col justify-between group cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-800 uppercase tracking-wide">Tech & Vision Updates</span>
                        <span className="text-[8px] bg-emerald-600 text-white rounded-md px-1.5 font-bold scale-95 group-hover:scale-100 transition-transform font-mono">CHANNEL</span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-500 truncate mt-1">WhatsApp Tech Ecosystem</span>
                      <span className="text-[10px] text-gray-455 mt-1 leading-tight font-sans">Engineering architectures and updates.</span>
                    </a>

                    {/* BNLSquad WhatsApp */}
                    <a
                      href="https://whatsapp.com/channel/0029Vb759ty9MF96IIUKjb1p"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-2xl bg-gray-50 hover:bg-blue-50 border border-gray-150 transition-all flex flex-col justify-between group cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-800 uppercase tracking-wide font-mono text-[9px]">BNLSquad Music Updates</span>
                        <span className="text-[8px] bg-blue-600 text-white rounded-md px-1.5 font-bold scale-95 group-hover:scale-100 transition-transform font-mono">CHANNEL</span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-500 truncate mt-1">WhatsApp Music Ecosystem</span>
                      <span className="text-[10px] text-gray-455 mt-1 leading-tight font-sans">Direct portal for news and releases.</span>
                    </a>

                    {/* The Writer's collective channel */}
                    <a
                      href="https://whatsapp.com/channel/0029VbC0RTJ0G0XgfMN6II41"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3 rounded-2xl bg-gray-50 hover:bg-orange-50 border border-gray-150 transition-all flex flex-col justify-between group cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-800 uppercase tracking-wide">Writer's Collective</span>
                        <span className="text-[8px] bg-orange-600 text-white rounded-md px-1.5 font-bold font-mono">COLLECTIVE</span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-500 truncate mt-1">The Ink Space</span>
                      <span className="text-[10px] text-gray-455 mt-1 leading-tight font-sans">Reflections, narrative records and abstract ink.</span>
                    </a>

                    {/* Contact Mail */}
                    <a
                      href="mailto:akewusholaabdulbakri101@gmail.com"
                      className="p-3 rounded-2xl bg-gray-50 hover:bg-purple-50 border border-gray-150 transition-all flex flex-col justify-between group cursor-pointer"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold text-gray-800 uppercase tracking-wide">Developer Inbound</span>
                        <span className="text-gray-400 text-[10px]">✉️</span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-500 truncate mt-1">akewusholaabdulbakri101</span>
                      <span className="text-[10px] text-gray-455 mt-1 leading-tight font-sans">Hire or coordinate new concept integrations.</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ADMIN DASHBOARD TAB PANEL */}
        {activeTab === Tab.ADMIN_DASHBOARD && (
          <AdminDashboard
            currentTheme={currentTheme}
            onBackToFeed={() => setActiveTab(Tab.EXPLORE)}
            pinsCatalog={pinsCatalog}
            boards={boards}
            currentUser={user}
            isSuperAdmin={isSuperAdmin}
            onViewUserProfile={handleViewUserProfile}
          />
        )}
      </main>
      </div>

      {/* --- ADD FLOATING ACTION OVERLAY (Screenshot 2: Add a Pin or board) --- */}
      {user && (
        <div className="fixed bottom-6 right-6 z-35 font-sans">
          <button
            id="floating-drawer-toggle-btn"
            onClick={() => setAddDrawerOpen(!addDrawerOpen)}
            className="w-12 h-12 bg-red-600 hover:bg-red-700 text-white rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer hover:rotate-90 duration-300"
            title="Create a gorgeous Pin or board folder"
          >
            <Plus size={22} strokeWidth={2.5} />
          </button>

          {/* Screenshot 2 Modal Sheet Slide-up simulation drawer */}
          {addDrawerOpen && (
            <div className="absolute right-0 bottom-14 w-60 bg-white rounded-2xl p-4 shadow-2xl border border-gray-100 z-40 text-left scale-100 transition-all font-sans animate-fade-in text-gray-900">
              <div className="flex items-center justify-between mb-3.5 pb-2 border-b border-gray-100">
                <span className="text-[10px] uppercase font-extrabold text-gray-400 tracking-wider font-mono">
                  Aesthetic tools
                </span>
                <button onClick={() => setAddDrawerOpen(false)} className="text-gray-400 hover:text-red-500 cursor-pointer">
                  <X size={13} />
                </button>
              </div>

              <div className="space-y-1 text-xs">
                <button
                  id="drawer-create-website-pin"
                  onClick={() => {
                    setAddDrawerOpen(false);
                    setActiveTab(Tab.CREATE);
                  }}
                  className="w-full text-left py-2 px-2.5 hover:bg-red-50 text-gray-800 rounded-lg flex items-center gap-2 font-bold transition-all cursor-pointer"
                >
                  <span className="text-sm">🌐</span>
                  <span>Create Website Pin</span>
                </button>

                <button
                  id="drawer-create-photo-pin"
                  onClick={() => {
                    setAddDrawerOpen(false);
                    setActiveTab(Tab.CREATE);
                  }}
                  className="w-full text-left py-2 px-2.5 hover:bg-red-50 text-gray-800 rounded-lg flex items-center gap-2 font-bold transition-all cursor-pointer"
                >
                  <span className="text-sm">📷</span>
                  <span>Create Photo Pin</span>
                </button>

                <button
                  id="drawer-create-board"
                  onClick={() => {
                    setAddDrawerOpen(false);
                    setActiveTab(Tab.BOARDS);
                    const promptName = prompt("Enter folder Board name:");
                    if (promptName?.trim()) {
                      handleCreateBoard(promptName.trim(), "Custom visual inspiration folder");
                    }
                  }}
                  className="w-full text-left py-2 px-2.5 hover:bg-red-50 text-gray-800 rounded-lg flex items-center gap-2 font-bold transition-all cursor-pointer"
                >
                  <span className="text-sm">📁</span>
                  <span>Create Folder Board</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. MAIN MODAL OVERLAYS */}

      {/* Profile Completion Screen — shown after first signup */}
      {showProfileCompletion && user && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xl" />
          <div
            className="relative w-full max-w-[420px] bg-white rounded-[2rem] shadow-[0_25px_80px_-12px_rgba(0,0,0,0.35)] overflow-hidden animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="relative bg-gradient-to-br from-[#E11D48] via-[#BE123C] to-[#9F1239] px-8 pt-10 pb-14 text-center overflow-hidden">
              <div className="absolute -top-20 -right-20 w-48 h-48 bg-white/5 rounded-full" />
              <div className="absolute -bottom-16 -left-16 w-40 h-40 bg-white/5 rounded-full" />
              <div className="relative">
                <div className="w-16 h-16 mx-auto mb-4 bg-white rounded-2xl shadow-xl flex items-center justify-center overflow-hidden">
                  <img
                    src={user.photoURL || hiPhotoLogo}
                    alt="Profile"
                    className="w-full h-full object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).src = hiPhotoLogo; }}
                  />
                </div>
                <h2 className="text-[1.5rem] font-black text-white tracking-tight">Complete your profile</h2>
                <p className="text-white/60 text-[13px] mt-1 font-medium">Just a few details to get you started</p>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleCompleteRequiredProfile} className="px-7 py-6 -mt-6 relative bg-white rounded-t-[2rem] space-y-4">
              {/* Display Name / Username */}
              <div>
                <label className="block text-[11px] font-bold text-gray-400 mb-1.5 uppercase tracking-[0.1em]">Username</label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-300">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                  </div>
                  <input
                    type="text"
                    required
                    value={completionUsername}
                    onChange={(e) => setCompletionUsername(e.target.value)}
                    placeholder="Choose a unique username"
                    className="w-full pl-10 pr-4 py-3 bg-gray-50/80 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#E11D48]/20 focus:border-[#E11D48] transition-all placeholder:text-gray-300"
                  />
                </div>
              </div>

              {/* Date of Birth */}
              <div>
                <label className="block text-[11px] font-bold text-gray-400 mb-1.5 uppercase tracking-[0.1em]">Date of birth</label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-300">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                  </div>
                  <input
                    type="date"
                    required
                    value={completionDateOfBirth}
                    onChange={(e) => setCompletionDateOfBirth(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-gray-50/80 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#E11D48]/20 focus:border-[#E11D48] transition-all placeholder:text-gray-300"
                  />
                </div>
              </div>

              {/* Gender */}
              <div>
                <label className="block text-[11px] font-bold text-gray-400 mb-1.5 uppercase tracking-[0.1em]">Gender</label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-300">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a10 10 0 0 1 0 20"/></svg>
                  </div>
                  <select
                    required
                    value={completionGender}
                    onChange={(e) => setCompletionGender(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 bg-gray-50/80 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#E11D48]/20 focus:border-[#E11D48] transition-all appearance-none"
                  >
                    <option value="">Select gender</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="non-binary">Non-binary</option>
                    <option value="prefer-not-to-say">Prefer not to say</option>
                  </select>
                </div>
              </div>

              {/* Location */}
              <div>
                <label className="block text-[11px] font-bold text-gray-400 mb-1.5 uppercase tracking-[0.1em]">Location</label>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-300">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                  </div>
                  <input
                    type="text"
                    required
                    value={completionLocation}
                    onChange={(e) => setCompletionLocation(e.target.value)}
                    placeholder="City, Country"
                    className="w-full pl-10 pr-4 py-3 bg-gray-50/80 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#E11D48]/20 focus:border-[#E11D48] transition-all placeholder:text-gray-300"
                  />
                </div>
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={savingProfileCompletion}
                className="w-full py-3.5 bg-gradient-to-r from-[#E11D48] to-[#BE123C] hover:from-[#BE123C] hover:to-[#9F1239] disabled:opacity-50 text-white rounded-xl font-bold text-[14px] shadow-lg shadow-rose-500/20 hover:shadow-xl hover:shadow-rose-500/30 active:scale-[0.98] transition-all cursor-pointer"
              >
                {savingProfileCompletion ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="animate-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
                    Saving...
                  </span>
                ) : "Save & Continue"}
              </button>

              <p className="text-center text-[10px] text-gray-300 pb-1">These details help personalize your experience</p>
            </form>
          </div>
        </div>
      )}

      {/* Auth Panel modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={handleCloseAuth}
      />

      {/* Share Post modal */}
      {selectedSharePin && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl border border-gray-100 overflow-hidden animate-scale-in">
            <div className="p-5 border-b border-gray-100 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-widest text-red-600">Share post</p>
                <h3 className="text-lg font-black text-gray-950 truncate">{selectedSharePin.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSharePinId(null)}
                className="p-2 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 cursor-pointer"
                title="Close share"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-3xl border border-red-100 bg-linear-to-br from-red-50 via-white to-rose-50 p-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-red-600 mb-2">Preview</p>
                <p className="text-sm font-bold text-gray-950 break-words">{selectedSharePin.title}</p>
                {selectedSharePin.description && (
                  <p className="mt-2 text-xs leading-relaxed text-gray-600 line-clamp-3 break-words">{selectedSharePin.description}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleShareToCommunity(selectedSharePin)}
                className="w-full rounded-2xl bg-purple-600 hover:bg-purple-700 text-white p-3 text-left flex items-center gap-3 font-bold cursor-pointer shadow-sm"
              >
                <MessageSquare size={18} />
                <span>Share to Community Lounge / Groups</span>
              </button>

              <div className="rounded-2xl border border-gray-150 p-3">
                <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">Share to group</label>
                <div className="flex gap-2">
                  <select value={shareTargetGroupId} onChange={(e) => setShareTargetGroupId(e.target.value)} className="min-w-0 grow rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-800 focus:outline-hidden focus:ring-2 focus:ring-red-500/20">
                    <option value="">Choose a group...</option>
                    {groups.filter(group => group.memberIds.includes(user?.id || "")).map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                  </select>
                  <button type="button" onClick={() => handleShareToGroup(selectedSharePin, shareTargetGroupId)} disabled={!shareTargetGroupId} className="rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 text-white px-4 py-2 text-xs font-black cursor-pointer">Share</button>
                </div>
              </div>

              <div className="rounded-2xl border border-gray-150 p-3">
                <label className="block text-[10px] font-black uppercase tracking-widest text-gray-400 mb-2">Send to user DM</label>
                <div className="flex gap-2">
                  <select
                    value={shareTargetUserId}
                    onChange={(e) => setShareTargetUserId(e.target.value)}
                    className="min-w-0 grow rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-800 focus:outline-hidden focus:ring-2 focus:ring-red-500/20"
                  >
                    <option value="">Choose a creator...</option>
                    {appFirstDiscoverableUsers.filter(u => u.id !== user?.id).map((target) => (
                      <option key={target.id} value={target.id}>
                        {target.displayName || target.id}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => selectedSharePin && handleShareToDirectMessage(selectedSharePin, shareTargetUserId)}
                    disabled={!shareTargetUserId}
                    className="rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-gray-300 text-white px-4 py-2 text-xs font-black cursor-pointer"
                  >
                    Send
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleNativeSharePin(selectedSharePin)}
                className="w-full rounded-2xl bg-gray-950 hover:bg-black text-white p-3 text-left flex items-center gap-3 font-bold cursor-pointer"
              >
                <Share2 size={18} />
                <span>Share to other apps / copy social link</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pin details inspect modal */}
      {selectedPinId && (
        <PinDetailModal
          pinId={selectedPinId}
          pinsCatalog={pinsCatalog}
          boards={boards}
          onClose={() => setSelectedPinId(null)}
          onSaveToBoard={handleSaveToBoard}
          onLikeToggle={handleLikeToggle}
          onSelectPin={(nextId) => {
            setSelectedPinId(nextId);
          }}
          onSelectTag={(tag) => {
            setSearchQuery(tag);
            setActiveCategory("All");
            setActiveTab(Tab.EXPLORE);
            setSelectedPinId(null);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onViewUserProfile={(authorId, authorName, authorAvatar) => {
            handleViewUserProfile(authorId, authorName, authorAvatar);
            setSelectedPinId(null);
          }}
          onSharePin={openShareSheet}
          onNotifyUser={(targetUserId, payload) => createNotification(targetUserId, payload)}
          currentUserProfile={user}
          usersCatalog={allUsersList}
        />
      )}

      {/* Floating image search launcher - opens Visual Search 2.0 in its own tab */}
      <button
        onClick={() => {
          setViewingUserProfile(null);
          setVisualSearchOpen(true);
          setActiveTab(Tab.IMAGE_SEARCH);
        }}
        className="fixed bottom-56 right-4 z-80 w-12 h-12 rounded-full bg-gradient-to-br from-blue-600 to-purple-600 text-white shadow-xl flex items-center justify-center cursor-pointer hover:scale-110 transition-transform"
        title="Find similar images"
      >
        <Search size={18} />
      </button>
      {(!user || isProfileIdentityComplete(user)) && <FloatingAppAssistant
        user={user}
        currentTheme={currentTheme}
        onNavigate={(tab) => {
          setViewingUserProfile(null);
          setActiveTab(tab);
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
      />}

      {user && activeTab !== Tab.CREATE && (
        <button
          type="button"
          aria-label="Create a post"
          title="Create post"
          onClick={() => { setViewingUserProfile(null); setActiveTab(Tab.CREATE); }}
          className="fixed z-[60] right-5 bottom-[calc(5.7rem+env(safe-area-inset-bottom,0px))] lg:bottom-8 h-14 w-14 rounded-full bg-[#1d9bf0] text-white shadow-xl shadow-black/30 grid place-items-center hover:brightness-110 active:scale-95 transition"
        >
          <Plus size={27} strokeWidth={2.2} />
        </button>
      )}

      {/* MOBILE BOTTOM TAB NAVIGATION */}
      <nav id="mobile-tab-bar" className="fixed bottom-0 inset-x-0 z-50 lg:hidden bg-black/95 border-t border-white/10 backdrop-blur-xl">
        <div className="grid grid-cols-5 px-3 pb-2 pt-1.5">
          {MOBILE_BOTTOM_TABS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id && !(item.id === Tab.PROFILE && viewingUserProfile);
            return (
              <button
                key={item.id}
                onClick={() => {
                  if (!user && item.id !== Tab.EXPLORE && item.id !== Tab.AI_INSPIRE) {
                    setAuthModalOpen(true);
                    return;
                  }
                  setViewingUserProfile(null);
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center justify-center gap-0 py-2.5 rounded-full transition-all duration-200 ${
                  isActive ? "text-white" : "text-neutral-500 hover:text-neutral-300"
                }`}
              >
                <Icon size={23} strokeWidth={isActive ? 2.5 : 1.8} />
              </button>
            );
          })}
        </div>
      </nav>

      {/* Dynamic Slide-Up Toast Notification for actions */}
      <div
        id="toast-notification-banner"
        className={`fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-55 transform transition-all duration-300 pointer-events-none flex items-center justify-center ${
          toast.show ? "translate-y-0 opacity-100 scale-100 font-sans" : "translate-y-4 opacity-0 scale-90"
        }`}
      >
        <div className="bg-neutral-900/80 backdrop-blur-xl border border-white/10 text-white shadow-[0_18px_50px_rgba(20,14,40,.35)] rounded-full px-5 py-2.5 flex items-center gap-2.5 text-xs font-semibold tracking-wide select-none">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0"></div>
          <span>{toast.message}</span>
        </div>
      </div>

      {/* Brand footer */}
      <footer id="brand-footer" className="py-5 text-center mt-auto shrink-0 text-[9px] text-gray-400 font-mono flex items-center justify-center gap-2 select-none">
        <span>hi photo Official Engine</span>
        <span>•</span>
        <span>UHD 4K Explorations</span>
        <span>•</span>
        <span>Hi Photos Platform</span>
      </footer>

    </div>
  );
}
