import { safeStorage } from "../utils/browserStorage";
import React, { useState, useEffect, useMemo, useRef } from "react";
const avatarPlaceholder = (name: string) => {
  const initial = (name || "H").trim().charAt(0).toUpperCase() || "H";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f43f5e"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><rect width="120" height="120" rx="60" fill="url(#g)"/><text x="60" y="76" text-anchor="middle" font-family="Arial,sans-serif" font-size="54" font-weight="700" fill="#fff">${initial}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
};

import GamesLobby from "./GamesLobby";
import { ChatMessage, UserProfile } from "../types";
import { 
  collection, 
  query, 
  orderBy, 
  limit, 
  onSnapshot, 
  addDoc, 
  doc,
  setDoc,
  where
} from "../firebase_auth";
import { auth, db } from "../firebase_auth";
import { realtimeSocket } from "../utils/realtimeSocket";
import { 
  Send, 
  Users, 
  MessageSquare, 
  ShieldCheck, 
  Image as ImageIcon, 
  Mic, 
  X, 
  Play, 
  Pause, 
  Volume2, 
  Search,
  Lock,
  Copy,
  Video,
  Plus,
  Moon,
  Sun,
  Phone,
  Info,
  Camera,
  Smile,
  ArrowLeft,
  Sparkles,
  LayoutTemplate,
  CalendarDays,
  UserCircle,
  SlidersHorizontal,
  Reply,
  Zap
} from "lucide-react";

interface CommunityChatroomProps {
  onNavigateToTab: (tab: any) => void;
  onViewUserProfile?: (userId: string, userName: string, userAvatar?: string) => void;
  directMessageTarget?: any | null;
  onResetDirectMessageTarget?: () => void;
  usersCatalog?: UserProfile[];
}

const DEMO_CHAT_USERS: any[] = [
  {
    id: "ai_assistant",
    displayName: "Hi AI Photo Bot",
    photoURL: "https://api.dicebear.com/7.x/bottts/svg?seed=HiAIPhotoBot&backgroundColor=7c3aed",
    bio: "Ask me for captions, filters, photo edits, and moodboard ideas.",
    createdAt: "2026-05-01T00:00:00.000Z"
  },
  {
    id: "luna_thorne",
    displayName: "Luna Thorne",
    photoURL: "https://api.dicebear.com/7.x/adventurer/svg?seed=Luna Thorne",
    bio: "Interior visual designer sharing dreamy room references.",
    createdAt: "2026-01-10T11:20:00.000Z"
  },
  {
    id: "atlas_vance",
    displayName: "Atlas Vance",
    photoURL: "https://api.dicebear.com/7.x/adventurer/svg?seed=Atlas Vance",
    bio: "Scandinavian aesthetics and high-contrast photo sets.",
    createdAt: "2026-02-15T09:00:00.000Z"
  },
  {
    id: "celia_dupont",
    displayName: "Célia Dupont",
    photoURL: "https://api.dicebear.com/7.x/adventurer/svg?seed=Celia Dupont",
    bio: "Parisian curator. Finding soul in shadows and memories.",
    createdAt: "2026-03-01T14:30:00.000Z"
  }
];

const initialLoungeMessages = (): ChatMessage[] => [
  {
    id: "lounge_init_1",
    text: "Hey everyone! Check out the new mid-century room layouts I just tagged. The teak texture is exceptionally beautiful.",
    senderId: "atlas_vance",
    senderName: "Atlas Vance",
    senderAvatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Atlas Vance",
    createdAt: new Date(Date.now() - 3600000 * 4).toISOString()
  },
  {
    id: "lounge_init_2",
    text: "Wow Atlas! The warm sandalwood color tone coordinates flawlessly with damp plaster styles.",
    senderId: "luna_thorne",
    senderName: "Luna Thorne",
    senderAvatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Luna Thorne",
    createdAt: new Date(Date.now() - 3600000 * 3.8).toISOString()
  },
  {
    id: "lounge_init_3",
    text: "Just shared a thumbnail for organic japandi kitchen spaces. Tell me what you think of the hanging pothos vibes!",
    senderId: "celia_dupont",
    senderName: "Célia Dupont",
    senderAvatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Celia Dupont",
    createdAt: new Date(Date.now() - 3600000 * 2).toISOString()
  }
];

export default function CommunityChatroom({ 
  onViewUserProfile,
  directMessageTarget = null,
  onResetDirectMessageTarget,
  usersCatalog = []
}: CommunityChatroomProps) {
  const user = auth?.currentUser;
  const currentUserProfile = usersCatalog.find((catalogUser) => catalogUser.id === user?.uid);
  const currentDisplayName = currentUserProfile?.username || currentUserProfile?.displayName || user?.displayName || (user?.email ? user.email.split("@")[0] : "User");
  const currentAvatar = currentUserProfile?.photoURL || user?.photoURL || (user?.uid ? `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}` : "");
  const [activeMode, setActiveMode] = useState<"groups" | "dms" | "games">("dms");
  const [theme, setTheme] = useState<"light" | "dark">(() => safeStorage.getItem("hi_photo_chat_theme") === "light" ? "light" : "dark");
  const isDark = theme === "dark";

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = safeStorage.getItem("hi_photo_lounge_messages");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (err) {
        console.warn("Failed parsing saved lounge messages:", err);
      }
    }
    return initialLoungeMessages();
  });
  const [newMessageText, setNewMessageText] = useState("");
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const [allUsers, setAllUsers] = useState<any[]>([]);
  const [selectedActiveUser, setSelectedActiveUser] = useState<any | null>(null);
  const [dmMessagesList, setDmMessagesList] = useState<any[]>([]);
  const [selectedUserSearch, setSelectedUserSearch] = useState("");
  const [inboxFilter, setInboxFilter] = useState<"all" | "recent" | "ai">("all");
  const [newDmText, setNewDmText] = useState("");
  const [dmAttachedImage, setDmAttachedImage] = useState<string | null>(null);
  const [dmAttachedVideo, setDmAttachedVideo] = useState<string | null>(null);
  const [dmAttachedDocument, setDmAttachedDocument] = useState<{ name: string; url: string; type: string } | null>(null);
  const [dmRecording, setDmRecording] = useState(false);
  const [dmRecordingSeconds, setDmRecordingSeconds] = useState(0);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [storyViewer, setStoryViewer] = useState<any | null>(null);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [collageOpen, setCollageOpen] = useState(false);
  const [collagePhotos, setCollagePhotos] = useState<string[]>([]);
  const [collageStyle, setCollageStyle] = useState<"grid" | "hero" | "strips">("grid");
  const [collagePreview, setCollagePreview] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState("");
  const [socketConnected, setSocketConnected] = useState(false);
  const [contactSyncBusy, setContactSyncBusy] = useState(false);
  const [loungeReplyTo, setLoungeReplyTo] = useState<{ id: string; authorName: string; text: string } | null>(null);
  const [dmReplyTo, setDmReplyTo] = useState<{ id: string; authorName: string; text: string } | null>(null);
  const [activeCall, setActiveCall] = useState<any | null>(null);
  const usersCatalogKey = usersCatalog.map((catalogUser) => `${catalogUser.id}:${catalogUser.username || catalogUser.displayName || ""}:${catalogUser.photoURL || ""}`).sort().join("|");
  const [blockedIds, setBlockedIds] = useState<string[]>(() => { try { return JSON.parse(safeStorage.getItem("hi_photo_blocked_users") || "[]"); } catch { return []; } });

  const chatEndRef = useRef<HTMLDivElement>(null);
  const dmEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dmMediaInputRef = useRef<HTMLInputElement>(null);
  const storyInputRef = useRef<HTMLInputElement>(null);
  const collageInputRef = useRef<HTMLInputElement>(null);
  const collageCanvasRef = useRef<HTMLCanvasElement>(null);
  const recordIntervalRef = useRef<any>(null);
  const dmRecordIntervalRef = useRef<any>(null);
  const swipeStartXRef = useRef<number | null>(null);

  const panel = isDark
    ? "bg-slate-950 border-slate-800 text-slate-100"
    : "bg-white border-gray-150 text-gray-900";
  const softPanel = isDark ? "bg-slate-900 border-slate-800" : "bg-gray-50 border-gray-150";
  const mutedText = isDark ? "text-slate-400" : "text-gray-400";
  const inputClass = isDark
    ? "bg-slate-900 border-slate-700 text-slate-100 placeholder-slate-500 focus:bg-slate-950 focus:ring-purple-500/40"
    : "bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400 focus:bg-white focus:ring-purple-500/40";

  const getBestKnownUser = (candidate: any) => {
    if (!candidate?.id) return candidate;
    const live = usersCatalog.find((item) => item.id === candidate.id);
    return live ? { ...candidate, ...live, displayName: live.username || live.displayName || candidate.displayName, photoURL: live.photoURL || candidate.photoURL } : candidate;
  };

  const readDmMessagesByChatId = (chatId: string) => {
    try {
      const parsed = JSON.parse(safeStorage.getItem(`hi_photo_dm_${chatId}`) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const readDmInbox = (userId: string) => {
    try {
      const parsed = JSON.parse(safeStorage.getItem(`hi_photo_dm_inbox_${userId}`) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const buildParticipantForUser = (message: any, ownerUserId: string) => {
    if (!message || !ownerUserId) return null;
    if (message.senderId === ownerUserId) {
      return message.receiverId ? {
        id: message.receiverId,
        displayName: getBestKnownUser({ id: message.receiverId, displayName: message.receiverName }).displayName || message.receiverName || "Hi Photos User",
        username: getBestKnownUser({ id: message.receiverId, displayName: message.receiverName }).username || message.receiverName || undefined,
        photoURL: getBestKnownUser({ id: message.receiverId, photoURL: message.receiverAvatar }).photoURL || message.receiverAvatar || "",
        createdAt: message.createdAt || new Date().toISOString()
      } : null;
    }
    if (message.receiverId === ownerUserId) {
      return message.senderId ? {
        id: message.senderId,
        displayName: getBestKnownUser({ id: message.senderId, displayName: message.senderName }).displayName || message.senderName || "Hi Photos User",
        username: getBestKnownUser({ id: message.senderId, displayName: message.senderName }).username || message.senderName || undefined,
        photoURL: getBestKnownUser({ id: message.senderId, photoURL: message.senderAvatar }).photoURL || message.senderAvatar || "",
        createdAt: message.createdAt || new Date().toISOString()
      } : null;
    }
    return null;
  };

  const writeDmInboxRecord = (ownerUserId: string, message: any) => {
    const participant = buildParticipantForUser(message, ownerUserId);
    if (!participant?.id || !message?.chatId) return;
    const key = `hi_photo_dm_inbox_${ownerUserId}`;
    const cached = readDmInbox(ownerUserId);
    const record = {
      ...participant,
      chatId: message.chatId,
      lastMessageId: message.id,
      lastMessageText: message.text || (message.attachedImage ? "📷 Photo" : message.attachedVideo ? "🎥 Video" : message.voiceDuration ? "🎤 Voice note" : "New message"),
      lastMessageAt: message.createdAt || new Date().toISOString(),
      lastSenderId: message.senderId
    };
    const next = [record, ...cached.filter((item) => item.id !== participant.id)]
      .sort((a, b) => (b.lastMessageAt || "").localeCompare(a.lastMessageAt || ""));
    safeStorage.setItem(key, JSON.stringify(next));
  };

  const buildUserFromDmMessage = (message: any) => {
    if (!user?.uid || !message) return null;
    if (message.senderId === user.uid) {
      return message.receiverId ? {
        id: message.receiverId,
        displayName: message.receiverName || "Hi Photos User",
        photoURL: message.receiverAvatar || "",
        createdAt: message.createdAt || new Date().toISOString()
      } : null;
    }
    if (message.receiverId === user.uid) {
      return message.senderId ? {
        id: message.senderId,
        displayName: message.senderName || "Hi Photos User",
        photoURL: message.senderAvatar || "",
        createdAt: message.createdAt || new Date().toISOString()
      } : null;
    }
    return null;
  };

  const rememberDmParticipant = (message: any) => {
    const participant = buildUserFromDmMessage(message);
    if (!participant?.id) return;
    setAllUsers(prev => prev.some(u => u.id === participant.id) ? prev : [participant, ...prev]);
  };

  const isMessageForCurrentUser = (message: any) => Boolean(
    user?.uid && message && (message.senderId === user.uid || message.receiverId === user.uid)
  );

  const mergeUniqueMessages = (items: any[]) => items
    .filter((message, index, arr) => message?.id && arr.findIndex(m => m.id === message.id) === index)
    .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));

  const storeDmMessage = (message: any) => {
    if (!message?.chatId || !message?.id) return;
    const key = `hi_photo_dm_${message.chatId}`;
    const cached = readDmMessagesByChatId(message.chatId);
    const next = [...cached.filter((item) => item.id !== message.id), message]
      .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
    safeStorage.setItem(key, JSON.stringify(next));
    if (message.senderId) writeDmInboxRecord(message.senderId, message);
    if (message.receiverId) writeDmInboxRecord(message.receiverId, message);
  };

  const upsertDmMessage = (message: any) => {
    if (!message?.id) return;
    storeDmMessage(message);
    setDmMessagesList(prev => {
      const next = [...prev.filter((item) => item.id !== message.id), message]
        .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
      return next;
    });
  };

  useEffect(() => {
    safeStorage.setItem("hi_photo_chat_theme", theme);
  }, [theme]);

  useEffect(() => {
    realtimeSocket.connect();
    const offConnected = realtimeSocket.on("socket:connected", () => {
      setSocketConnected(true);
      realtimeSocket.emit("join:lounge");
      if (user?.uid) realtimeSocket.emit("join:user", { userId: user.uid });
      if (selectedActiveUser && user?.uid) {
        realtimeSocket.emit("join:chat", { chatId: [user.uid, selectedActiveUser.id].sort().join("_") });
      }
    });
    const offDisconnected = realtimeSocket.on("socket:disconnected", () => setSocketConnected(false));
    const offLounge = realtimeSocket.on("lounge:message", (message) => {
      if (!message?.id) return;
      setMessages(prev => {
        const next = [...prev.filter((item) => item.id !== message.id), message]
          .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
        safeStorage.setItem("hi_photo_lounge_messages", JSON.stringify(next));
        return next;
      });
    });
    const offDm = realtimeSocket.on("dm:message", (message) => {
      if (!message?.id || !message?.chatId || !isMessageForCurrentUser(message)) return;
      storeDmMessage(message);
      rememberDmParticipant(message);
      const activeChatId = user && selectedActiveUser ? [user.uid, selectedActiveUser.id].sort().join("_") : "";
      if (message.chatId === activeChatId) upsertDmMessage(message);
    });
    return () => {
      offConnected();
      offDisconnected();
      offLounge();
      offDm();
    };
  }, [selectedActiveUser?.id, user?.uid]);

  useEffect(() => {
    if (!user?.uid || !selectedActiveUser) return;
    const chatId = [user.uid, selectedActiveUser.id].sort().join("_");
    realtimeSocket.emit("join:user", { userId: user.uid });
    realtimeSocket.emit("join:chat", { chatId });
    return () => realtimeSocket.emit("leave:chat", { chatId });
  }, [selectedActiveUser?.id, user?.uid]);

  useEffect(() => {
    if (directMessageTarget) {
      setActiveMode("dms");
      const hydratedTarget = getBestKnownUser(directMessageTarget);
      setAllUsers(prev => [hydratedTarget, ...prev.filter(u => u.id !== hydratedTarget.id)]);
      setSelectedActiveUser(hydratedTarget);
      onResetDirectMessageTarget?.();
    }
  }, [directMessageTarget, onResetDirectMessageTarget]);

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "hi_photo_lounge_messages" && e.newValue) {
        try {
          setMessages(JSON.parse(e.newValue));
        } catch (err) {
          console.warn("Storage cross-tab sync error:", err);
        }
      }
    };
    window.addEventListener("storage", handleStorageChange);

    if (activeMode !== "groups" || !db) {
      return () => window.removeEventListener("storage", handleStorageChange);
    }

    const q = query(collection(db, "chatroom"), orderBy("createdAt", "asc"), limit(80));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs: ChatMessage[] = [];
      snapshot.forEach((docSnap) => msgs.push({ id: docSnap.id, ...docSnap.data() } as ChatMessage));
      if (msgs.length > 0) {
        setMessages(msgs);
        safeStorage.setItem("hi_photo_lounge_messages", JSON.stringify(msgs));
      }
    }, (error) => {
      console.warn("Supabase connection: chatroom lounge offline mode.", error);
    });

    return () => {
      unsubscribe();
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [activeMode]);

  useEffect(() => {
    const getDmContacts = () => {
      try {
        const inbox = JSON.parse(safeStorage.getItem("hi_photo_dm_inbox_" + user?.uid) || "[]");
        return Array.isArray(inbox) ? inbox.map((item: any) => ({ id: item.id, displayName: item.displayName || item.lastSenderName, photoURL: item.photoURL })) : [];
      } catch { return []; }
    };

    const mergeChatUsers = (dbUsers: any[] = []) => {
      setAllUsers(prev => {
        const dmContacts = getDmContacts();
        const aiBot = { id: "ai_assistant", displayName: "Hi AI Photo Bot", photoURL: "https://api.dicebear.com/7.x/bottts/svg?seed=HiAIPhotoBot&backgroundColor=7c3aed", bio: "AI assistant" };
        const merged = [...dmContacts, aiBot, ...prev.filter(u => u.id !== aiBot.id)];
        return merged
          .filter((item, index, arr) => arr.findIndex(u => u.id === item.id) === index)
          .map(getBestKnownUser);
      });
    };

    mergeChatUsers();
    if (!db) return;
    const unsubscribe = onSnapshot(collection(db, "users"), (snapshot) => {
      const dbUsers: any[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        if (d.id && d.id !== user?.uid) dbUsers.push(d);
      });
      mergeChatUsers(dbUsers);
    }, (err) => console.warn("Error fetching live users:", err));
    return () => unsubscribe();
  }, [user?.uid, usersCatalogKey]);

  useEffect(() => {
    if (!user || !selectedActiveUser) {
      setDmMessagesList([]);
      return;
    }
    const chatId = [user.uid, selectedActiveUser.id].sort().join("_");
    const localDmKey = `hi_photo_dm_${chatId}`;
    try {
      const localMessages = JSON.parse(safeStorage.getItem(localDmKey) || "[]");
      if (Array.isArray(localMessages)) setDmMessagesList(localMessages);
    } catch {
      setDmMessagesList([]);
    }

    if (!db) return;
    const dmQuery = query(collection(db, "dms"), where("chatId", "==", chatId));
    const unsubscribe = onSnapshot(dmQuery, (snapshot) => {
      const msgs: any[] = [];
      snapshot.forEach((docSnap) => msgs.push({ id: docSnap.id, ...docSnap.data() }));
      setDmMessagesList(prev => {
        const merged = mergeUniqueMessages([...prev, ...msgs]);
        safeStorage.setItem(localDmKey, JSON.stringify(merged));
        return merged;
      });
    }, (err) => console.warn("Direct messages query failed:", err));

    return () => unsubscribe();
  }, [selectedActiveUser, user, usersCatalogKey]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, activeMode]);

  useEffect(() => {
    dmEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [dmMessagesList, selectedActiveUser]);

  useEffect(() => {
    if (recording) {
      recordIntervalRef.current = setInterval(() => setRecordingSeconds(s => s + 1), 1000);
    } else {
      if (recordIntervalRef.current) clearInterval(recordIntervalRef.current);
      setRecordingSeconds(0);
    }
    return () => recordIntervalRef.current && clearInterval(recordIntervalRef.current);
  }, [recording]);

  useEffect(() => {
    if (dmRecording) {
      dmRecordIntervalRef.current = setInterval(() => setDmRecordingSeconds(s => s + 1), 1000);
    } else {
      if (dmRecordIntervalRef.current) clearInterval(dmRecordIntervalRef.current);
      setDmRecordingSeconds(0);
    }
    return () => dmRecordIntervalRef.current && clearInterval(dmRecordIntervalRef.current);
  }, [dmRecording]);

  const fileToDataUrl = (file: File, onLoaded: (value: string) => void) => {
    const reader = new FileReader();
    reader.onloadend = () => onLoaded(reader.result as string);
    reader.readAsDataURL(file);
  };

  const getLocalDmMessages = (targetId: string) => {
    if (!user) return [];
    const chatId = [user.uid, targetId].sort().join("_");
    return readDmMessagesByChatId(chatId);
  };

  const conversationUsers = useMemo(() => {
    const byId = new Map<string, any>();
    allUsers.forEach((usr) => {
      if (usr?.id && usr.id !== user?.uid) byId.set(usr.id, usr);
    });

    if (user?.uid) {
      readDmInbox(user.uid).forEach((participant) => {
        if (participant?.id && !byId.has(participant.id)) byId.set(participant.id, participant);
      });

      safeStorage.keys()
        .filter((key) => key.startsWith("hi_photo_dm_") && key.includes(user.uid))
        .forEach((key) => {
          readDmMessagesByChatId(key.replace("hi_photo_dm_", "")).forEach((message) => {
            const participant = buildUserFromDmMessage(message);
            if (participant?.id && !byId.has(participant.id)) byId.set(participant.id, participant);
          });
        });
    }

    return Array.from(byId.values()).sort((a, b) => {
      const aLast = getLocalDmMessages(a.id).at(-1)?.createdAt || a.createdAt || "";
      const bLast = getLocalDmMessages(b.id).at(-1)?.createdAt || b.createdAt || "";
      return bLast.localeCompare(aLast);
    });
  }, [allUsers, dmMessagesList, user?.uid]);

  const filteredUsersList = useMemo(() => {
    const term = selectedUserSearch.toLowerCase();
    return conversationUsers.filter(u => {
      const matchesSearch = (u.displayName || "").toLowerCase().includes(term) ||
        (u.username || "").toLowerCase().includes(term) ||
        (u.location || "").toLowerCase().includes(term) ||
        (u.bio || "").toLowerCase().includes(term) ||
        (u.email || "").toLowerCase().includes(term) ||
        (u.id || "").toLowerCase().includes(term);
      const inbox = user?.uid ? readDmInbox(user.uid) : [];
      const isRecent = inbox.some((item: any) => item.id === u.id) || u.id === "ai_assistant";
      const matchesFilter = inboxFilter === "all" || (inboxFilter === "recent" && isRecent) || (inboxFilter === "ai" && u.id === "ai_assistant");
      return matchesSearch && matchesFilter;
    });
  }, [conversationUsers, selectedUserSearch, inboxFilter, user?.uid]);

  const getConversationPreview = (target: any) => {
    const localMessages = getLocalDmMessages(target.id);
    const last = localMessages[localMessages.length - 1];
    if (last?.text) return last.text;
    const inboxRecord = user?.uid ? readDmInbox(user.uid).find((item) => item.id === target.id) : null;
    if (inboxRecord?.lastMessageText) return inboxRecord.lastMessageText;
    if (target.id === "ai_assistant") return "Ask Hi AI for captions, filters, and fun edits.";
    return target.bio || "Tap to open this Hi Photos chat.";
  };

  const getConversationTime = (target: any) => {
    const localMessages = getLocalDmMessages(target.id);
    const last = localMessages[localMessages.length - 1];
    const inboxRecord = user?.uid ? readDmInbox(user.uid).find((item) => item.id === target.id) : null;
    const timestamp = last?.createdAt || inboxRecord?.lastMessageAt;
    if (!timestamp) return "New";
    return new Date(timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  };

  const isVerified = (usr: any) => usr.isVerified || usr.id === "admin" || usr.id === "ai_assistant" || usr.displayName?.toLowerCase().includes("akewusholaabdulbakri");
  const isBlocked = (targetId: string) => blockedIds.includes(targetId);
  const toggleBlockUser = (targetId: string) => {
    setBlockedIds(prev => {
      const next = prev.includes(targetId) ? prev.filter(id => id !== targetId) : [...prev, targetId];
      safeStorage.setItem("hi_photo_blocked_users", JSON.stringify(next));
      return next;
    });
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedMsgId(id);
      setTimeout(() => setCopiedMsgId(null), 1500);
    });
  };

  const toReplyPreviewText = (item: any) => {
    if (item.voiceDuration) return `Voice message • ${item.voiceDuration}`;
    if (item.attachedVideo && !item.text) return "Video attachment";
    if (item.attachedImage && !item.text) return "Photo attachment";
    return (item.text || "Message").replace(/\s+/g, " ").slice(0, 140);
  };

  const handleSelectReply = (item: any, scope: "dm" | "lounge") => {
    const replyPreview = {
      id: item.id,
      authorName: item.senderName || "Hi Photos user",
      text: toReplyPreviewText(item)
    };
    if (scope === "dm") setDmReplyTo(replyPreview);
    else setLoungeReplyTo(replyPreview);
  };

  const handleSwipeReply = (item: any, scope: "dm" | "lounge", clientX: number) => {
    if (swipeStartXRef.current === null) return;
    if (Math.abs(clientX - swipeStartXRef.current) > 48) {
      handleSelectReply(item, scope);
    }
    swipeStartXRef.current = null;
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) fileToDataUrl(file, setAttachedImage);
  };

  const handleDmMediaSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type.startsWith("video/")) fileToDataUrl(file, setDmAttachedVideo);
    else if (file.type.startsWith("image/")) fileToDataUrl(file, setDmAttachedImage);
    else fileToDataUrl(file, (url) => setDmAttachedDocument({ name: file.name, type: file.type || "document", url }));
  };

  const sendLoungeMessage = async (isVoice = false, voiceDuration?: string) => {
    if (!user || submitting) return;
    if (!newMessageText.trim() && !attachedImage && !isVoice) return;
    setSubmitting(true);

    let defaultText = newMessageText.trim();
    if (isVoice) defaultText = "🎤 [Sent a voice note]";
    else if (attachedImage && !defaultText) defaultText = "📷 [Uploaded an inspiration photo]";

    const payload: ChatMessage = {
      id: "msg_" + Math.random().toString(36).slice(2, 11),
      text: defaultText,
      senderId: user.uid,
      senderName: currentDisplayName || "Hi Photos user",
      senderAvatar: currentAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`,
      createdAt: new Date().toISOString(),
      attachedImage: attachedImage || undefined,
      voiceDuration,
      replyTo: loungeReplyTo || undefined
    };

    setNewMessageText("");
    setAttachedImage(null);
    setLoungeReplyTo(null);
    setMessages(prev => {
      const combined = [...prev, payload];
      safeStorage.setItem("hi_photo_lounge_messages", JSON.stringify(combined));
      return combined;
    });

    realtimeSocket.emit("lounge:send", payload);

    try {
      await addDoc(collection(db, "chatroom"), payload);
    } catch (err) {
      console.warn("Supabase writing offline or blocked; kept local message.", err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTriggerVoiceRecord = () => {
    if (recording) {
      setRecording(false);
      const minutes = Math.floor(recordingSeconds / 60);
      const secs = recordingSeconds % 60;
      sendLoungeMessage(true, `${minutes}:${secs < 10 ? "0" : ""}${secs}`);
    } else {
      setRecording(true);
    }
  };

  const sendDMMessageWithAttachments = async (text: string, attachedImg: string | null = null, attachedVid: string | null = null, voiceDuration?: string) => {
    if (!user || !selectedActiveUser) return;
    if (isBlocked(selectedActiveUser.id)) {
      setActionMessage(`Unblock ${selectedActiveUser.displayName || "this user"} before sending messages.`);
      return;
    }

    let defaultText = text.trim();
    if (voiceDuration) defaultText = "🎤 [Sent a voice note]";
    else if (attachedImg && !defaultText) defaultText = "📷 [Uploaded a photo reference]";
    else if (attachedVid && !defaultText) defaultText = "🎥 [Shared a video reference]";
    else if (dmAttachedDocument && !defaultText) defaultText = `📎 [Shared ${dmAttachedDocument.name}]`;

    if (!defaultText && !attachedImg && !attachedVid && !dmAttachedDocument) return;

    setNewDmText("");
    setDmAttachedImage(null);
    setDmAttachedVideo(null);
    const documentToSend = dmAttachedDocument;
    setDmAttachedDocument(null);
    setDmReplyTo(null);

    const hydratedReceiver = getBestKnownUser(selectedActiveUser);
    const chatId = [user.uid, hydratedReceiver.id].sort().join("_");
    const newMessageDocId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const payload: any = {
      id: newMessageDocId,
      chatId,
      senderId: user.uid,
      senderName: currentDisplayName || (user?.email ? user.email.split("@")[0] : "User"),
      senderAvatar: currentAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`,
      receiverId: hydratedReceiver.id,
      receiverName: hydratedReceiver.username || hydratedReceiver.displayName || "Hi Photos user",
      receiverAvatar: hydratedReceiver.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${hydratedReceiver.id}`,
      text: defaultText,
      createdAt: new Date().toISOString(),
      attachedImage: attachedImg || undefined,
      attachedVideo: attachedVid || undefined,
      attachedDocument: documentToSend || undefined,
      voiceDuration,
      replyTo: dmReplyTo || undefined
    };

    upsertDmMessage(payload);
    realtimeSocket.emit("dm:send", payload);

    try {
      await setDoc(doc(db, "dms", newMessageDocId), payload);
    } catch (err) {
      console.warn("DM saved locally because Supabase write is unavailable:", err);
    }

    const isChattingWithAI = selectedActiveUser.id === "ai_assistant";
    if (defaultText.toLowerCase().includes("@ai") || isChattingWithAI) {
      setTimeout(async () => {
        try {
          const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: payload.replyTo ? `Replying to ${payload.replyTo.authorName}: "${payload.replyTo.text}"\n\n${defaultText.replace(/@ai/ig, "").trim() || "Help me with this photo chat."}` : (defaultText.replace(/@ai/ig, "").trim() || "Help me with this photo chat."),
              uid: user.uid,
              attachedImage: attachedImg || undefined,
              systemInstruction: "You are Hi AI Photo Bot inside Hi Photos direct messages. Use Gemini vision to analyze any attached image and describe what is visible. If the user asks to generate/send/create an image, return an image generated through the configured FluxPro API. Give concise help with captions, filters, edits, photo ideas, and friendly chat."
            })
          });
          if (!response.ok) return;
          const resData = await response.json();
          const replyDocId = `msg_${Date.now()}_aiReply`;
          const aiReplyPayload = {
            id: replyDocId,
            chatId,
            senderId: "ai_assistant",
            senderName: "Hi AI Photo Bot",
            senderAvatar: "https://api.dicebear.com/7.x/bottts/svg?seed=HiAIPhotoBot&backgroundColor=7c3aed",
            receiverId: user.uid,
            receiverName: currentDisplayName || (user?.email ? user.email.split("@")[0] : "User"),
            receiverAvatar: currentAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`,
            text: resData.text,
            createdAt: new Date().toISOString(),
            attachedImage: resData.generatedImageUrl || undefined
          };
          upsertDmMessage(aiReplyPayload);
          realtimeSocket.emit("dm:send", aiReplyPayload);
          try {
            await setDoc(doc(db, "dms", replyDocId), aiReplyPayload);
          } catch (err) {
            console.warn("AI DM reply saved locally because Supabase is unavailable:", err);
          }
        } catch (err) {
          console.error("Failed to generate AI DM reply:", err);
        }
      }, 900);
    }
  };

  const handleTriggerDmVoiceRecord = () => {
    if (dmRecording) {
      setDmRecording(false);
      const minutes = Math.floor(dmRecordingSeconds / 60);
      const secs = dmRecordingSeconds % 60;
      sendDMMessageWithAttachments("", null, null, `${minutes}:${secs < 10 ? "0" : ""}${secs}`);
    } else {
      setDmRecording(true);
    }
  };

  const readStories = (): any[] => {
    try {
      const parsed = JSON.parse(safeStorage.getItem("hi_photo_stories") || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const writeStories = (stories: any[]) => {
    safeStorage.setItem("hi_photo_stories", JSON.stringify(stories));
  };

  const getStoriesForUser = (targetId: string) => readStories()
    .filter(story => story.authorId === targetId)
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));

  const openStoryViewer = (story: any) => {
    let nextStory = story;
    if (user && story.authorId !== user.uid) {
      const viewer = { id: user.uid, displayName: user.displayName || "Viewer", photoURL: user.photoURL || "", viewedAt: new Date().toISOString() };
      const stories = readStories().map((item) => {
        if (item.id !== story.id) return item;
        const viewers = Array.isArray(item.viewers) ? item.viewers : [];
        if (!viewers.some((v: any) => v.id === viewer.id)) {
          nextStory = { ...item, viewers: [viewer, ...viewers] };
          return nextStory;
        }
        nextStory = item;
        return item;
      });
      writeStories(stories);
    }
    setStoryViewer(nextStory);
  };

  const saveStory = (image: string, title = "Shared a new status") => {
    if (!user) {
      setActionMessage("Log in from Profile before uploading a story.");
      return;
    }
    const story = {
      id: `story_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      authorId: user.uid,
      authorName: currentDisplayName || user.displayName || (user?.email ? user.email.split("@")[0] : "User"),
      authorAvatar: user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`,
      imageUrl: image,
      title,
      createdAt: new Date().toISOString(),
      viewers: []
    };
    const next = [story, ...readStories()].slice(0, 80);
    writeStories(next);
    openStoryViewer(story);
    setActionMessage("Story posted. Tap your profile/status ring to view it again.");
  };

  const handleStoryUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => saveStory(reader.result as string, "Uploaded to story");
    reader.readAsDataURL(file);
    e.currentTarget.value = "";
  };

  const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

  const buildCollage = async (photos = collagePhotos, style = collageStyle) => {
    const canvas = collageCanvasRef.current;
    if (!canvas || photos.length === 0) return;
    canvas.width = 1080;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#f8f5ff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const images = await Promise.all(photos.slice(0, 4).map(loadImage));
    const gap = 24;
    const drawCover = (img: HTMLImageElement, x: number, y: number, w: number, h: number) => {
      const scale = Math.max(w / img.width, h / img.height);
      const sw = w / scale;
      const sh = h / scale;
      const sx = (img.width - sw) / 2;
      const sy = (img.height - sh) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 34);
      ctx.clip();
      ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
      ctx.restore();
    };
    if (style === "hero") {
      drawCover(images[0], gap, gap, 660, 1032);
      images.slice(1).forEach((img, i) => drawCover(img, 708, gap + i * 344, 348, 320));
    } else if (style === "strips") {
      images.forEach((img, i) => drawCover(img, gap + i * 264, gap, 240, 1032));
    } else {
      images.forEach((img, i) => drawCover(img, gap + (i % 2) * 528, gap + Math.floor(i / 2) * 528, 504, 504));
    }
    ctx.fillStyle = "rgba(124,58,237,0.9)";
    ctx.font = "700 34px sans-serif";
    ctx.fillText("Hi Photos Collage", 42, 1030);
    setCollagePreview(canvas.toDataURL("image/jpeg", 0.92));
  };

  const handleCollageFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    if (files.length === 0) return;
    Promise.all(files.map(file => new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(file);
    }))).then((photos) => {
      setCollagePhotos(photos);
      setCollageOpen(true);
      setTimeout(() => buildCollage(photos, collageStyle), 50);
    });
    e.currentTarget.value = "";
  };

  const postCollageToStory = () => {
    if (!collagePreview) return;
    saveStory(collagePreview, `Posted a ${collageStyle} collage`);
    setCollageOpen(false);
  };

  const getMemoryItems = () => [...readStories(), ...messages.filter(m => m.attachedImage).map(m => ({
    id: m.id,
    authorId: m.senderId,
    authorName: m.senderName,
    authorAvatar: m.senderAvatar,
    imageUrl: m.attachedImage,
    title: m.text || "Community memory",
    createdAt: m.createdAt
  }))]
    .filter(item => item.authorId === user?.uid)
    .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));

  const describeMemoryAge = (createdAt: string) => {
    const months = Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / (1000 * 60 * 60 * 24 * 30)));
    if (months >= 12) return `${Math.floor(months / 12)} year${Math.floor(months / 12) === 1 ? "" : "s"} ago`;
    if (months >= 1) return `${months} month${months === 1 ? "" : "s"} ago`;
    return "this month";
  };

  const handleProfileOrStatus = (usr: any) => {
    const stories = getStoriesForUser(usr.id);
    if (stories.length > 0) {
      const wantsStatus = window.confirm(`${usr.displayName || "This user"} has a status. Press OK to view status, or Cancel to open profile.`);
      if (wantsStatus) {
        openStoryViewer(stories[0]);
        return;
      }
    }
    onViewUserProfile?.(usr.id, usr.displayName || "Hi Photos User", usr.photoURL);
  };

  const openConversation = (usr: any) => {
    setSelectedActiveUser(getBestKnownUser(usr));
  };

  const renderThemeToggle = () => (
    <button
      type="button"
      onClick={() => setTheme(prev => prev === "dark" ? "light" : "dark")}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-bold transition-all cursor-pointer ${isDark ? "bg-slate-900 border-slate-700 text-amber-200 hover:bg-slate-800" : "bg-white border-gray-200 text-gray-700 hover:bg-gray-50"}`}
      title="Toggle light or dark chat mode"
    >
      {isDark ? <Sun size={13} /> : <Moon size={13} />}
      <span>{isDark ? "Light" : "Dark"}</span>
    </button>
  );

  const handleContactSync = async () => {
    const picker = (navigator as any).contacts;
    if (!picker || typeof picker.select !== "function") {
      setActionMessage("Contact picker is not supported by this browser. Try Chrome on Android, or search for friends by username.");
      return;
    }
    if (!user?.uid) {
      setActionMessage("Sign in before finding friends from your contacts.");
      return;
    }
    setContactSyncBusy(true);
    setActionMessage("");
    try {
      const contacts = await picker.select(["name", "tel", "email"], { multiple: true });
      const normalize = (value: string) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const contactNames = new Set<string>();
      const contactEmails = new Set<string>();
      for (const contact of contacts || []) {
        for (const name of contact.name || []) if (normalize(name)) contactNames.add(normalize(name));
        for (const email of contact.email || []) if (normalize(email)) contactEmails.add(normalize(email));
      }
      const matches = allUsers.filter((candidate: any) => candidate.id !== user.uid && (
        contactNames.has(normalize(candidate.displayName || candidate.username || "")) ||
        contactEmails.has(normalize(candidate.email || ""))
      ));
      if (matches.length) {
        setInboxFilter("all");
        setActionMessage(`Found ${matches.length} Hi Photos account(s) in your selected contacts. They are highlighted in your people list.`);
        setAllUsers(prev => [...matches, ...prev.filter((u: any) => !matches.some((m: any) => m.id === u.id))]);
      } else {
        setActionMessage("No matching Hi Photos accounts were found in the contacts you selected.");
      }
    } catch (error: any) {
      if (error?.name !== "AbortError") setActionMessage(error?.message || "Could not read the selected contacts.");
    } finally {
      setContactSyncBusy(false);
    }
  };

  const renderConversationList = () => {
    const recentUsers = filteredUsersList.filter((usr: any) => {
      const inbox = user?.uid ? readDmInbox(user.uid) : [];
      return inbox.some((item: any) => item.id === usr.id) || usr.id === "ai_assistant";
    });
    const recentIds = new Set(recentUsers.map((usr: any) => usr.id));
    const suggestedUsers = filteredUsersList.filter((usr: any) => !recentIds.has(usr.id));

    const personRow = (usr: any, suggested = false) => {
      const person = getBestKnownUser(usr);
      const active = selectedActiveUser?.id === usr.id;
      const preview = getConversationPreview(usr);
      return (
        <div key={usr.id} className={`group flex items-center gap-3 px-3 py-2.5 transition-colors ${active ? (isDark ? "bg-white/10" : "bg-slate-100") : (isDark ? "hover:bg-white/5" : "hover:bg-gray-50")}`}>
          <button type="button" onClick={() => handleProfileOrStatus(usr)} className="relative shrink-0" aria-label={`View ${person.displayName || "user"} profile`}>
            <img src={person.photoURL || avatarPlaceholder(person.displayName || "Hi Photos")} alt={person.displayName || "User"} referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = avatarPlaceholder(person.displayName || "Hi Photos"); }} className="h-12 w-12 rounded-full object-cover bg-neutral-800" />
            {getStoriesForUser(usr.id).length > 0 && <span className="absolute inset-0 rounded-full ring-2 ring-sky-400 ring-offset-2 ring-offset-black pointer-events-none" />}
          </button>
          <button type="button" onClick={() => openConversation(usr)} className="min-w-0 flex-1 text-left">
            <span className="flex items-center gap-1.5 min-w-0">
              <span className={`truncate text-[15px] font-medium ${isDark ? "text-white" : "text-gray-900"}`}>{person.username || person.displayName || "Hi Photos User"}</span>
              {isVerified(usr) && <ShieldCheck size={14} className="shrink-0 text-sky-500" />}
            </span>
            <span className={`mt-1 block truncate text-[13px] ${isDark ? "text-neutral-400" : "text-gray-500"}`}>{suggested ? (usr.id === "ai_assistant" ? "Ask Hi AI anything" : "You follow them") : preview}</span>
          </button>
          {suggested ? (
            <button type="button" onClick={() => openConversation(usr)} className="shrink-0 rounded-full bg-slate-600 px-4 py-2.5 text-[13px] font-bold text-white hover:bg-slate-500 active:scale-95">Chat</button>
          ) : (
            <button type="button" onClick={() => openConversation(usr)} className={`shrink-0 text-[11px] ${isDark ? "text-neutral-500" : "text-gray-400"}`}>{getConversationTime(usr)}</button>
          )}
        </div>
      );
    };

    return (
      <div className={`community-chat-shell flex h-full min-w-0 flex-col ${isDark ? "bg-black text-white" : "bg-white text-gray-900"}`}>
        <div className={`flex h-[64px] shrink-0 items-center justify-between border-b px-4 ${isDark ? "border-white/10" : "border-gray-100"}`}>
          <button type="button" onClick={() => user?.uid && onViewUserProfile?.(user.uid, currentDisplayName, currentAvatar)} className="h-10 w-10 overflow-hidden rounded-full bg-neutral-800" aria-label="Open your profile">
            <img src={currentAvatar || avatarPlaceholder(currentDisplayName)} alt="Your profile" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = avatarPlaceholder(currentDisplayName); }} className="h-full w-full object-cover" />
          </button>
          <h2 className="text-[18px] font-bold tracking-tight">Chat</h2>
          <select aria-label="Filter chats" value={inboxFilter} onChange={(e) => setInboxFilter(e.target.value)} className={`rounded-full border px-4 py-2 text-sm outline-none ${isDark ? "border-white/20 bg-black text-white" : "border-gray-200 bg-white text-gray-800"}`}>
            <option value="all">All</option><option value="recent">Recent</option><option value="ai">Hi AI</option>
          </select>
        </div>

        <div className="shrink-0 px-4 py-3">
          <div className={`flex items-center gap-3 rounded-full border px-4 py-3 ${isDark ? "border-white/10 bg-[#171717]" : "border-gray-200 bg-gray-100"}`}>
            <Search size={22} className={isDark ? "text-neutral-400" : "text-gray-500"} />
            <input type="search" placeholder="Search" value={selectedUserSearch} onChange={(e) => setSelectedUserSearch(e.target.value)} className={`w-full bg-transparent text-sm outline-none ${isDark ? "text-white placeholder-neutral-500" : "text-gray-900 placeholder-gray-500"}`} />
            {selectedUserSearch && <button type="button" onClick={() => setSelectedUserSearch("")} aria-label="Clear search"><X size={16}/></button>}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pb-5">
          {recentUsers.length > 0 && <section>
            {recentUsers.map((usr: any) => personRow(usr))}
          </section>}

          <section className="mt-4">
            <div className="flex items-center justify-between px-4 pb-3 pt-2">
              <h3 className="text-[15px] font-extrabold">Suggested</h3>
              <button type="button" onClick={() => setActionMessage("Suggestions are refreshed from the Hi Photos people directory.")} className={`text-xs ${isDark ? "text-neutral-400" : "text-gray-500"}`}>Snooze</button>
            </div>
            <div className={`mx-3 mb-3 flex items-center gap-2.5 rounded-xl px-3 py-2.5 ${isDark ? "bg-[#171717]" : "bg-gray-50"}`}>
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-white"><Users size={21}/></div>
              <div className="min-w-0 flex-1"><p className="text-sm font-bold">Find friends on Hi Photos</p><p className={`mt-1 text-xs ${isDark ? "text-neutral-400" : "text-gray-500"}`}>Discover people already sharing photos</p></div>
              <button type="button" disabled={contactSyncBusy} onClick={() => void handleContactSync()} className="rounded-full bg-white px-4 py-2 text-xs font-bold text-black disabled:opacity-60">{contactSyncBusy ? "Syncing…" : "Sync"}</button>
            </div>
            {suggestedUsers.map((usr: any) => personRow(usr, true))}
            {filteredUsersList.length === 0 && <p className={`px-6 py-12 text-center text-sm ${mutedText}`}>No people found. Try another search.</p>}
          </section>
          {actionMessage && <p className={`mx-4 mt-3 rounded-xl px-3 py-2 text-xs ${isDark ? "bg-white/10 text-neutral-300" : "bg-gray-100 text-gray-600"}`}>{actionMessage}</p>}
        </div>
      </div>
    );
  };

  const renderBubbleBody = (item: any, isMine: boolean, copyId: string, scope: "dm" | "lounge") => (
    <div className={`rounded-3xl px-4 py-3 text-xs leading-relaxed shadow-3xs min-w-0 max-w-full ${isMine ? "bg-linear-to-br from-sky-500 to-purple-600 text-white rounded-br-md" : isDark ? "bg-slate-900 text-slate-100 border border-slate-800 rounded-bl-md" : "bg-white text-gray-800 border border-gray-150 rounded-bl-md"}`}>
      {item.replyTo && (
        <div className={`mb-2 rounded-xl border-l-4 px-3 py-2 text-[10px] ${
          isMine ? "border-white/60 bg-white/15 text-white/85" : isDark ? "border-purple-400 bg-slate-950 text-slate-300" : "border-purple-500 bg-purple-50 text-purple-800"
        }`}>
          <p className="font-black uppercase tracking-wider">Replying to {item.replyTo.authorName}</p>
          <p className="mt-0.5 line-clamp-2 break-words opacity-85">{item.replyTo.text}</p>
        </div>
      )}
      {item.attachedImage && (
        <div className="mb-2 max-w-xs rounded-2xl overflow-hidden border border-white/10">
          <img src={item.attachedImage} alt="Chat attachment" className="w-full object-cover max-h-56" />
        </div>
      )}
      {item.attachedVideo && (
        <div className="mb-2 max-w-xs rounded-2xl overflow-hidden border border-white/10">
          <video src={item.attachedVideo} controls className="w-full max-h-56" />
        </div>
      )}
      {item.attachedDocument && (
        <a href={item.attachedDocument.url} download={item.attachedDocument.name} className={`mb-2 inline-flex max-w-xs items-center gap-2 rounded-2xl px-3 py-2 text-[11px] font-black ${isMine ? "bg-white/15 text-white" : "bg-blue-50 text-blue-700"}`}>📎 {item.attachedDocument.name}</a>
      )}
      {item.voiceDuration ? (
        <div className="flex items-center gap-3 py-1 min-w-[170px] max-w-full">
          <button
            type="button"
            onClick={() => setPlayingAudioId(playingAudioId === item.id ? null : item.id)}
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${isMine ? "bg-white/15 hover:bg-white/25" : "bg-purple-50 hover:bg-purple-100 text-purple-600"}`}
          >
            {playingAudioId === item.id ? <Pause size={13} fill="currentColor" /> : <Play size={13} className="translate-x-0.5" fill="currentColor" />}
          </button>
          <div className="grow min-w-0">
            <div className="flex items-end gap-0.5 h-4 mb-1 overflow-hidden">
              {[2, 5, 8, 4, 9, 3, 7, 5, 6, 4, 8, 2].map((x, idx) => (
                <span key={idx} style={{ height: playingAudioId === item.id ? `${x * 10}%` : "25%" }} className={`w-0.5 rounded-full transition-all ${isMine ? "bg-white/50" : "bg-purple-300"}`} />
              ))}
            </div>
            <p className={`text-[8px] font-mono ${isMine ? "text-white/75" : mutedText}`}>Audio Message • {item.voiceDuration}</p>
          </div>
          <Volume2 size={12} className="opacity-50 shrink-0" />
        </div>
      ) : (
        <p className="whitespace-pre-wrap break-words overflow-wrap-anywhere">{item.text}</p>
      )}
      <div className={`flex items-center justify-between gap-4 mt-2 border-t pt-1.5 text-[8px] ${isMine ? "border-white/15 text-white/75" : isDark ? "border-slate-800 text-slate-500" : "border-gray-100 text-gray-400"}`}>
        <button type="button" onClick={() => handleCopy(copyId, item.text || "")} className="flex items-center gap-1 hover:font-bold cursor-pointer">
          {copiedMsgId === copyId ? <span className="text-emerald-400">Copied!</span> : <><Copy size={8} /><span>Copy</span></>}
        </button>
        <button type="button" onClick={() => handleSelectReply(item, scope)} className="flex items-center gap-1 hover:font-bold cursor-pointer sm:opacity-0 sm:group-hover:opacity-100 transition-opacity" title="Reply to this message">
          <Reply size={8} />
          <span>Reply</span>
        </button>
        <span>{item.createdAt ? new Date(item.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "Now"}</span>
      </div>
    </div>
  );

  const renderDmChat = () => {
    if (!selectedActiveUser) {
      return (
        <div className={`h-full flex flex-col items-center justify-center p-8 text-center ${softPanel}`}>
          <MessageSquare size={36} className={mutedText} />
          <h3 className="mt-3 font-bold">Choose a conversation</h3>
          <p className={`mt-1 text-xs max-w-sm ${mutedText}`}>First pick someone from your Hi Photos messages list. Their chat tab opens here so you can text, send photos, or ask Hi AI.</p>
        </div>
      );
    }

    return (
      <div className={`flex-1 flex flex-col min-w-0 ${softPanel}`}>
        <div className={`p-3 border-b shrink-0 flex items-center justify-between gap-2 ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150"}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <button type="button" onClick={() => setSelectedActiveUser(null)} className={`lg:hidden p-2 rounded-full ${isDark ? "hover:bg-slate-800" : "hover:bg-gray-100"}`}>
              <ArrowLeft size={16} />
            </button>
            <button type="button" onClick={() => handleProfileOrStatus(selectedActiveUser)} className="shrink-0" title="View profile or status">
              <img src={getBestKnownUser(selectedActiveUser).photoURL || avatarPlaceholder(selectedActiveUser.displayName || "Hi Photos")} alt={selectedActiveUser.displayName} referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = avatarPlaceholder(selectedActiveUser.displayName || "Hi Photos"); }} className={`w-10 h-10 rounded-full border border-white/20 object-cover bg-white ${getStoriesForUser(selectedActiveUser.id).length ? "ring-2 ring-purple-500 ring-offset-2" : ""}`} />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="text-sm font-bold truncate">{getBestKnownUser(selectedActiveUser).username || getBestKnownUser(selectedActiveUser).displayName}</h3>
                {isVerified(selectedActiveUser) && <ShieldCheck size={14} className="text-blue-500 shrink-0" />}
              </div>
              <p className={`text-[10px] truncate max-w-[180px] sm:max-w-xs ${mutedText}`}>{selectedActiveUser.bio || "Photo-first conversation"}</p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button type="button" onClick={() => setActiveCall({ type: "voice", user: selectedActiveUser, startedAt: Date.now() })} className={`p-2 rounded-full cursor-pointer ${isDark ? "hover:bg-slate-800 text-slate-300" : "hover:bg-gray-100 text-gray-600"}`} title="Call"><Phone size={15} /></button>
            <button type="button" onClick={() => setActiveCall({ type: "video", user: selectedActiveUser, startedAt: Date.now() })} className={`p-2 rounded-full cursor-pointer ${isDark ? "hover:bg-slate-800 text-slate-300" : "hover:bg-gray-100 text-gray-600"}`} title="Video"><Video size={15} /></button>
            <button type="button" onClick={() => handleProfileOrStatus(selectedActiveUser)} className={`p-2 rounded-full cursor-pointer ${isDark ? "hover:bg-slate-800 text-slate-300" : "hover:bg-gray-100 text-gray-600"}`} title="Profile/status"><UserCircle size={15} /></button>
            <button type="button" onClick={() => setSettingsOpen(true)} className={`p-2 rounded-full cursor-pointer ${isDark ? "hover:bg-slate-800 text-slate-300" : "hover:bg-gray-100 text-gray-600"}`} title="DM settings"><SlidersHorizontal size={15} /></button>
            {renderThemeToggle()}
          </div>
        </div>

        <div className="grow overflow-y-auto p-4 md:p-5 space-y-3 flex flex-col min-h-0">
          {dmMessagesList.length === 0 ? (
            <div className="my-auto text-center flex flex-col items-center justify-center p-6 select-none">
              <MessageSquare size={30} className={mutedText} />
              <h4 className="text-sm font-bold mt-2">No messages yet</h4>
              <p className={`text-xs mt-1 max-w-xs leading-relaxed ${mutedText}`}>Start a photo-first chat with {selectedActiveUser.displayName}. Try a greeting, image, video, or “@ai caption this”.</p>
            </div>
          ) : dmMessagesList.map((m) => {
            const isSelf = m.senderId === user?.uid;
            return (
              <div
                key={m.id}
                onTouchStart={(e) => { swipeStartXRef.current = e.touches[0]?.clientX ?? null; }}
                onTouchEnd={(e) => handleSwipeReply(m, "dm", e.changedTouches[0]?.clientX ?? 0)}
                onPointerDown={(e) => { if (e.pointerType !== "mouse") swipeStartXRef.current = e.clientX; }}
                onPointerUp={(e) => { if (e.pointerType !== "mouse") handleSwipeReply(m, "dm", e.clientX); }}
                className={`group flex gap-2.5 max-w-[88%] sm:max-w-[78%] min-w-0 touch-pan-y ${isSelf ? "self-end flex-row-reverse" : "self-start"}`}
              >
                <img src={isSelf ? (currentAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user?.uid}`) : (getBestKnownUser(selectedActiveUser).photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${selectedActiveUser.id}`)} alt="Sender" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = avatarPlaceholder("Hi Photos"); }} className="w-7 h-7 rounded-full border border-white/20 shrink-0 object-cover bg-white self-end" />
                <div className="min-w-0">{renderBubbleBody(m, isSelf, m.id, "dm")}</div>
              </div>
            );
          })}
          <div ref={dmEndRef} />
        </div>

        {dmReplyTo && (
          <div className={`border-t px-4 py-2 flex items-center justify-between gap-3 shrink-0 ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150"}`}>
            <div className="min-w-0 border-l-4 border-purple-500 pl-3">
              <p className="text-[10px] font-black uppercase tracking-wider text-purple-600">Replying to {dmReplyTo.authorName}</p>
              <p className={`text-[10px] truncate ${mutedText}`}>{dmReplyTo.text}</p>
            </div>
            <button onClick={() => setDmReplyTo(null)} className={`p-1 rounded-full cursor-pointer ${isDark ? "hover:bg-slate-800" : "hover:bg-gray-100"}`} title="Cancel reply"><X size={14} /></button>
          </div>
        )}

        {(dmAttachedImage || dmAttachedVideo || dmAttachedDocument) && (
          <div className={`border-t px-4 py-2 flex items-center justify-between gap-4 shrink-0 ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150"}`}>
            <div className="flex items-center gap-2 min-w-0">
              {dmAttachedImage ? <img src={dmAttachedImage} alt="upload preview" className="w-11 h-11 object-cover rounded-xl border border-gray-200 shrink-0" /> : <div className="w-11 h-11 bg-black rounded-xl flex items-center justify-center shrink-0"><Video size={15} className="text-white" /></div>}
              <div className="min-w-0">
                <p className="text-[10px] font-bold truncate">{dmAttachedDocument ? dmAttachedDocument.name : dmAttachedImage ? "Photo selected" : "Video selected"}</p>
                <p className={`text-[8px] ${mutedText}`}>Press send to share safely.</p>
              </div>
            </div>
            <button onClick={() => { setDmAttachedImage(null); setDmAttachedVideo(null); setDmAttachedDocument(null); }} className={`p-1 rounded-full cursor-pointer ${isDark ? "hover:bg-slate-800" : "hover:bg-gray-100"}`}><X size={14} /></button>
          </div>
        )}

        <div className={`p-3 border-t shrink-0 ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150"}`}>
          {user ? (
            <form onSubmit={(e) => { e.preventDefault(); sendDMMessageWithAttachments(newDmText, dmAttachedImage, dmAttachedVideo); }} className="flex gap-2 items-end min-w-0">
              <button type="button" disabled={dmRecording} onClick={() => dmMediaInputRef.current?.click()} className={`p-3 rounded-2xl border cursor-pointer shrink-0 ${isDark ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700" : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"}`} title="Add image or video"><Plus size={15} /></button>
              <input type="file" ref={dmMediaInputRef} onChange={handleDmMediaSelect} accept="image/*,video/*,.pdf,.doc,.docx,.txt,.zip" className="hidden" />
              <button type="button" className={`hidden sm:flex p-3 rounded-2xl border cursor-pointer shrink-0 ${isDark ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700" : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"}`} title="Emoji"><Smile size={15} /></button>
              <button type="button" onClick={() => sendDMMessageWithAttachments("📍 Shared location: https://maps.google.com/?q=Current+location")} className={`hidden sm:flex p-3 rounded-2xl border cursor-pointer shrink-0 ${isDark ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700" : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"}`} title="Send location">📍</button>
              <button type="button" onClick={() => sendDMMessageWithAttachments("📊 Poll: What should we post next?\n1. Photos\n2. Reels\n3. Text update")} className={`hidden sm:flex p-3 rounded-2xl border cursor-pointer shrink-0 ${isDark ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700" : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"}`} title="Create poll">📊</button>
              <button type="button" onClick={() => sendDMMessageWithAttachments(`📅 Event: Photo hangout on ${new Date(Date.now() + 86400000).toLocaleString()}`)} className={`hidden sm:flex p-3 rounded-2xl border cursor-pointer shrink-0 ${isDark ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700" : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"}`} title="Add event">📅</button>
              <input type="text" required={!dmAttachedImage && !dmAttachedVideo && !dmAttachedDocument} disabled={dmRecording || isBlocked(selectedActiveUser.id)} placeholder={isBlocked(selectedActiveUser.id) ? "You blocked this user. Unblock in DM settings to chat." : dmRecording ? `Recording voice audio (${dmRecordingSeconds}s)...` : `Message ${selectedActiveUser.displayName || "creator"}...`} value={dmRecording ? "" : newDmText} onChange={(e) => setNewDmText(e.target.value)} className={`min-w-0 grow text-xs px-4 py-3 rounded-2xl border focus:outline-hidden focus:ring-2 ${dmRecording ? "bg-purple-50 border-purple-200 text-purple-700 italic animate-pulse" : inputClass}`} />
              <button type="button" onClick={handleTriggerDmVoiceRecord} className={`p-3 rounded-2xl border transition-all cursor-pointer shrink-0 ${dmRecording ? "bg-purple-600 text-white border-purple-600 animate-pulse" : isDark ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700" : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"}`} title={dmRecording ? "Stop & send audio" : "Voice note"}><Mic size={15} /></button>
              <button type="submit" disabled={isBlocked(selectedActiveUser.id) || dmRecording || (!newDmText.trim() && !dmAttachedImage && !dmAttachedVideo && !dmAttachedDocument)} className="p-3 bg-linear-to-br from-sky-500 to-purple-600 hover:from-sky-600 hover:to-purple-700 disabled:from-gray-300 disabled:to-gray-300 text-white rounded-2xl shadow-md transition-transform active:scale-95 shrink-0 cursor-pointer" title="Send"><Send size={15} /></button>
            </form>
          ) : (
            <div className={`rounded-2xl p-3 text-[11px] text-center ${isDark ? "bg-amber-500/10 text-amber-200 border border-amber-400/20" : "bg-amber-50 text-amber-800 border border-amber-100"}`}>Please log in or sign up inside the Profile section to send direct messages.</div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={`w-full flex-1 min-h-0 py-2 px-2 md:px-4 animate-fade-in flex flex-col bg-white ${isDark ? "text-slate-100" : "text-gray-900"}`}>
      <div className={`flex p-1 rounded-full mb-2 w-full max-w-sm mx-auto shadow-2xs gap-1 select-none shrink-0 ${isDark ? "bg-slate-900 border border-slate-800" : "bg-gray-100"}`}>
        <button onClick={() => setActiveMode("dms")} className={`flex-1 py-2 text-xs font-bold rounded-full transition-all cursor-pointer flex items-center justify-center gap-1.5 ${activeMode === "dms" ? isDark ? "bg-purple-600 text-white shadow-xs" : "bg-white text-gray-950 shadow-xs" : mutedText}`}>
          <MessageSquare size={14} />
          <span>Chats</span>
        </button>
        <button onClick={() => setActiveMode("groups")} className={`flex-1 py-2 text-xs font-bold rounded-full transition-all cursor-pointer flex items-center justify-center gap-1.5 ${activeMode === "groups" ? isDark ? "bg-purple-600 text-white shadow-xs" : "bg-white text-gray-950 shadow-xs" : mutedText}`}>
          <Users size={14} />
          <span>Community</span>
        </button>
        <button onClick={() => setActiveMode("games")} className={`flex-1 py-2 text-xs font-bold rounded-full transition-all cursor-pointer flex items-center justify-center gap-1.5 ${activeMode === "games" ? isDark ? "bg-purple-600 text-white shadow-xs" : "bg-white text-gray-950 shadow-xs" : mutedText}`}>
          <Zap size={14} />
          <span>Games</span>
        </button>
      </div>

      {activeMode === "games" ? (
        <GamesLobby user={user as any} currentTheme={isDark ? "dark" : "white"} dmContacts={allUsers.filter((u: any) => u.id && u.id !== "ai_assistant")} onBack={() => setActiveMode("dms")} />
      ) : activeMode === "dms" ? (
        <div className={`flex grow rounded-[22px] shadow-sm overflow-hidden border-[3px] border-white min-h-0 ${panel}`}>
          <div className={`${selectedActiveUser ? "hidden lg:flex" : "flex"} w-full lg:w-[360px] lg:max-w-[38%] border-r min-w-0 ${isDark ? "border-slate-800" : "border-gray-150"}`}>{renderConversationList()}</div>
          <div className={`${selectedActiveUser ? "flex" : "hidden lg:flex"} flex-1 min-w-0`}>{renderDmChat()}</div>
        </div>
      ) : (
        <div className={`flex flex-col grow border rounded-3xl overflow-hidden shadow-2xs min-h-0 ${panel}`}>
          <div className={`border-b p-4 flex items-center justify-between gap-3 shrink-0 ${isDark ? "border-slate-800 bg-slate-950" : "border-gray-100 bg-white"}`}>
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 bg-linear-to-br from-sky-500 to-purple-600 text-white rounded-full flex items-center justify-center font-bold text-sm shrink-0">💡</div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold leading-tight truncate">Community Photo Lounge</h2>
                <p className={`text-[10px] mt-0.5 truncate ${mutedText}`}>Share memories, photos, collages, and @ai caption ideas with creatives.</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className={`hidden sm:flex items-center gap-1.5 text-[8px] font-bold px-2 py-1 rounded-full border tracking-wider ${socketConnected ? "bg-green-50 text-green-700 border-green-100" : "bg-amber-50 text-amber-700 border-amber-100"}`}><span className={`w-1.5 h-1.5 rounded-full ${socketConnected ? "bg-green-500 animate-ping" : "bg-amber-500"}`} />{socketConnected ? "LIVE SOCKET" : "RECONNECTING"}</div>
              {renderThemeToggle()}
            </div>
          </div>

          <div className={`grow p-4 md:p-6 overflow-y-auto space-y-4 flex flex-col min-h-0 ${isDark ? "bg-slate-900" : "bg-gray-50"}`}>
            {messages.map((msg) => {
              const isMe = msg.senderId === user?.uid;
              return (
                <div
                  key={msg.id}
                  onTouchStart={(e) => { swipeStartXRef.current = e.touches[0]?.clientX ?? null; }}
                  onTouchEnd={(e) => handleSwipeReply(msg, "lounge", e.changedTouches[0]?.clientX ?? 0)}
                  onPointerDown={(e) => { if (e.pointerType !== "mouse") swipeStartXRef.current = e.clientX; }}
                  onPointerUp={(e) => { if (e.pointerType !== "mouse") handleSwipeReply(msg, "lounge", e.clientX); }}
                  className={`group flex gap-3 max-w-[88%] sm:max-w-[78%] min-w-0 touch-pan-y ${isMe ? "self-end flex-row-reverse" : "self-start"}`}
                >
                  <img src={msg.senderAvatar} alt={msg.senderName} onClick={() => onViewUserProfile?.(msg.senderId, msg.senderName, msg.senderAvatar)} className="w-8 h-8 rounded-full object-cover border border-white/20 shrink-0 self-end cursor-pointer hover:ring-2 hover:ring-purple-400" referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = avatarPlaceholder("Hi Photos"); }} />
                  <div className="min-w-0">
                    {!isMe && <span onClick={() => onViewUserProfile?.(msg.senderId, msg.senderName, msg.senderAvatar)} className={`text-[10px] font-bold ml-1 block mb-0.5 hover:text-purple-500 hover:underline cursor-pointer ${mutedText}`}>{msg.senderName}</span>}
                    {renderBubbleBody(msg, isMe, msg.id, "lounge")}
                  </div>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          {loungeReplyTo && (
            <div className={`border-t px-4 py-2 flex items-center justify-between gap-3 shrink-0 ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150"}`}>
              <div className="min-w-0 border-l-4 border-purple-500 pl-3">
                <p className="text-[10px] font-black uppercase tracking-wider text-purple-600">Replying to {loungeReplyTo.authorName}</p>
                <p className={`text-[10px] truncate ${mutedText}`}>{loungeReplyTo.text}</p>
              </div>
              <button onClick={() => setLoungeReplyTo(null)} className={`p-1 rounded-full cursor-pointer ${isDark ? "hover:bg-slate-800" : "hover:bg-gray-100"}`} title="Cancel reply"><X size={14} /></button>
            </div>
          )}

          {attachedImage && (
            <div className={`border-t px-4 py-2 flex items-center justify-between gap-4 shrink-0 ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150"}`}>
              <div className="flex items-center gap-2 min-w-0">
                <img src={attachedImage} alt="upload preview" className="w-11 h-11 object-cover rounded-xl border border-gray-200 shrink-0" />
                <div className="min-w-0"><p className="text-[10px] font-bold truncate">Photo selected</p><p className={`text-[8px] ${mutedText}`}>Press send to post in the lounge.</p></div>
              </div>
              <button onClick={() => setAttachedImage(null)} className={`p-1 rounded-full cursor-pointer ${isDark ? "hover:bg-slate-800" : "hover:bg-gray-100"}`}><X size={14} /></button>
            </div>
          )}

          <div className={`p-3 border-t shrink-0 ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150"}`}>
            {user ? (
              <form onSubmit={(e) => { e.preventDefault(); sendLoungeMessage(); }} className="flex gap-2 items-end min-w-0">
                <button type="button" disabled={recording} onClick={() => fileInputRef.current?.click()} className={`p-3 rounded-2xl border cursor-pointer shrink-0 ${isDark ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700" : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"}`}><ImageIcon size={15} /></button>
                <input type="file" ref={fileInputRef} onChange={handleImageSelect} accept="image/*" className="hidden" />
                <input type="text" disabled={recording} placeholder={recording ? `Recording voice (${recordingSeconds}s)...` : "Message Community Lounge or type @ai for captions..."} value={recording ? "" : newMessageText} onChange={(e) => setNewMessageText(e.target.value)} className={`min-w-0 grow text-xs px-4 py-3 rounded-2xl border focus:outline-hidden focus:ring-2 ${recording ? "bg-purple-50 border-purple-200 text-purple-700 italic animate-pulse" : inputClass}`} />
                <button type="button" onClick={handleTriggerVoiceRecord} className={`p-3 rounded-2xl border transition-all cursor-pointer shrink-0 ${recording ? "bg-purple-600 text-white border-purple-600 animate-pulse" : isDark ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700" : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"}`}><Mic size={15} /></button>
                <button type="submit" disabled={submitting || recording || (!newMessageText.trim() && !attachedImage)} className="p-3 bg-linear-to-br from-sky-500 to-purple-600 hover:from-sky-600 hover:to-purple-700 disabled:from-gray-300 disabled:to-gray-300 text-white rounded-2xl shadow-md transition-transform active:scale-95 shrink-0 cursor-pointer"><Send size={15} /></button>
              </form>
            ) : (
              <div className={`rounded-2xl p-3 text-[11px] text-center ${isDark ? "bg-amber-500/10 text-amber-200 border border-amber-400/20" : "bg-amber-50 text-amber-800 border border-amber-100"}`}>Create an account or log in from Profile to post messages in the Community Lounge.</div>
            )}
          </div>
        </div>
      )}

      <canvas ref={collageCanvasRef} className="hidden" />

      {storyViewer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-sm overflow-hidden rounded-3xl bg-black text-white shadow-2xl">
            <div className="flex items-center justify-between p-3">
              <div className="flex items-center gap-2 min-w-0">
                <img src={storyViewer.authorAvatar} alt={storyViewer.authorName} className="h-8 w-8 rounded-full object-cover bg-white" />
                <div className="min-w-0"><p className="truncate text-xs font-bold">{storyViewer.authorName}</p><p className="text-[9px] text-white/60">{new Date(storyViewer.createdAt).toLocaleString()}</p></div>
              </div>
              <button type="button" onClick={() => setStoryViewer(null)} className="rounded-full bg-white/10 p-2 hover:bg-white/20"><X size={16} /></button>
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

      {collageOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className={`w-full max-w-lg rounded-3xl border p-4 shadow-2xl ${isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-white border-gray-100 text-gray-900"}`}>
            <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-bold">Choose collage style</h3><button onClick={() => setCollageOpen(false)} className="rounded-full p-2 hover:bg-gray-100"><X size={16} /></button></div>
            <div className="mb-3 grid grid-cols-3 gap-2">
              {(["grid", "hero", "strips"] as const).map(style => (
                <button key={style} type="button" onClick={() => { setCollageStyle(style); buildCollage(collagePhotos, style); }} className={`rounded-2xl border px-3 py-2 text-xs font-bold capitalize ${collageStyle === style ? "border-purple-500 bg-purple-600 text-white" : isDark ? "border-slate-700 bg-slate-900" : "border-gray-200 bg-gray-50"}`}>{style}</button>
              ))}
            </div>
            {collagePreview && <img src={collagePreview} alt="Collage preview" className="mb-3 max-h-80 w-full rounded-2xl object-contain bg-gray-100" />}
            <div className="flex gap-2"><button type="button" onClick={() => collageInputRef.current?.click()} className="flex-1 rounded-2xl border px-4 py-2 text-xs font-bold">Pick other photos</button><button type="button" onClick={postCollageToStory} className="flex-1 rounded-2xl bg-purple-600 px-4 py-2 text-xs font-bold text-white">Post collage story</button></div>
          </div>
        </div>
      )}

      {memoryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className={`w-full max-w-lg rounded-3xl border p-4 shadow-2xl ${isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-white border-gray-100 text-gray-900"}`}>
            <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-bold">Your Hi Photos memories</h3><button onClick={() => setMemoryOpen(false)} className="rounded-full p-2 hover:bg-gray-100"><X size={16} /></button></div>
            <div className="max-h-[60vh] space-y-3 overflow-y-auto">
              {getMemoryItems().length === 0 ? <p className={`rounded-2xl p-5 text-center text-xs ${mutedText}`}>No uploaded photo memories yet. Upload a story or share an image in community chat.</p> : getMemoryItems().map(item => (
                <div key={item.id} className={`flex gap-3 rounded-2xl border p-2 ${isDark ? "border-slate-800 bg-slate-900" : "border-gray-100 bg-gray-50"}`}>
                  <img src={item.imageUrl} alt="Memory" className="h-20 w-20 rounded-xl object-cover" />
                  <div className="min-w-0"><p className="text-xs font-bold">{item.title}</p><p className={`mt-1 text-[10px] ${mutedText}`}>You uploaded this {describeMemoryAge(item.createdAt)} • {new Date(item.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeCall && (
        <div className="fixed inset-0 z-70 flex items-center justify-center bg-slate-950/95 p-4 text-white">
          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/10 p-6 text-center shadow-2xl backdrop-blur">
            <div className="mx-auto mb-4 flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-white/20 bg-black/30">
              {activeCall.type === "video" ? <Video size={34} /> : <Phone size={34} />}
            </div>
            <h3 className="text-lg font-black">{activeCall.type === "video" ? "Video" : "Voice"} call with {activeCall.user.displayName}</h3>
            <p className="mt-2 text-xs text-white/70">Secure Hi Photos call session is ready. This in-app call screen keeps the conversation full-page.</p>
            <div className="mt-5 flex justify-center gap-3">
              <button type="button" onClick={() => setActionMessage("Microphone toggled for this demo call.")} className="rounded-full bg-white/10 px-4 py-2 text-xs font-bold hover:bg-white/20">Mic</button>
              <button type="button" onClick={() => setActiveCall(null)} className="rounded-full bg-red-600 px-5 py-2 text-xs font-black text-white hover:bg-red-700">End call</button>
              {activeCall.type === "video" && <button type="button" onClick={() => setActionMessage("Camera toggled for this demo call.")} className="rounded-full bg-white/10 px-4 py-2 text-xs font-bold hover:bg-white/20">Camera</button>}
            </div>
          </div>
        </div>
      )}

      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className={`w-full max-w-sm rounded-3xl border p-4 shadow-2xl ${isDark ? "bg-slate-950 border-slate-800 text-white" : "bg-white border-gray-100 text-gray-900"}`}>
            <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-bold">DM settings</h3><button onClick={() => setSettingsOpen(false)} className="rounded-full p-2 hover:bg-gray-100"><X size={16} /></button></div>
            <div className="space-y-2 text-xs">
              <button onClick={() => setTheme(prev => prev === "dark" ? "light" : "dark")} className="w-full rounded-2xl border px-4 py-3 text-left font-bold">Toggle chat theme</button>
              <button onClick={() => { safeStorage.removeItem(selectedActiveUser && user ? `hi_photo_dm_${[user.uid, selectedActiveUser.id].sort().join("_")}` : ""); setDmMessagesList([]); }} className="w-full rounded-2xl border px-4 py-3 text-left font-bold">Clear this chat locally</button>
              <button onClick={() => selectedActiveUser && handleProfileOrStatus(selectedActiveUser)} className="w-full rounded-2xl border px-4 py-3 text-left font-bold">Open profile/status</button>
              {selectedActiveUser && <button onClick={() => toggleBlockUser(selectedActiveUser.id)} className="w-full rounded-2xl border px-4 py-3 text-left font-bold text-red-600">{isBlocked(selectedActiveUser.id) ? "Unblock this user" : "Block this user"}</button>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
