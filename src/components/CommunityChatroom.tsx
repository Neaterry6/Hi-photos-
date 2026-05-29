import React, { useState, useEffect, useMemo, useRef } from "react";
import { ChatMessage } from "../types";
import { 
  collection, 
  query, 
  orderBy, 
  limit, 
  onSnapshot, 
  addDoc, 
  doc,
  setDoc
} from "firebase/firestore";
import { auth, db } from "../firebase";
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
  Sparkles
} from "lucide-react";

interface CommunityChatroomProps {
  onNavigateToTab: (tab: any) => void;
  onViewUserProfile?: (userId: string, userName: string, userAvatar?: string) => void;
  directMessageTarget?: any | null;
  onResetDirectMessageTarget?: () => void;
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
  onResetDirectMessageTarget
}: CommunityChatroomProps) {
  const user = auth.currentUser;
  const [activeMode, setActiveMode] = useState<"groups" | "dms">("dms");
  const [theme, setTheme] = useState<"light" | "dark">(() => localStorage.getItem("hi_photo_chat_theme") === "dark" ? "dark" : "light");
  const isDark = theme === "dark";

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = localStorage.getItem("hi_photo_lounge_messages");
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

  const [allUsers, setAllUsers] = useState<any[]>(DEMO_CHAT_USERS);
  const [selectedActiveUser, setSelectedActiveUser] = useState<any | null>(null);
  const [dmMessagesList, setDmMessagesList] = useState<any[]>([]);
  const [selectedUserSearch, setSelectedUserSearch] = useState("");
  const [newDmText, setNewDmText] = useState("");
  const [dmAttachedImage, setDmAttachedImage] = useState<string | null>(null);
  const [dmAttachedVideo, setDmAttachedVideo] = useState<string | null>(null);
  const [dmRecording, setDmRecording] = useState(false);
  const [dmRecordingSeconds, setDmRecordingSeconds] = useState(0);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const dmEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dmMediaInputRef = useRef<HTMLInputElement>(null);
  const recordIntervalRef = useRef<any>(null);
  const dmRecordIntervalRef = useRef<any>(null);

  const panel = isDark
    ? "bg-slate-950 border-slate-800 text-slate-100"
    : "bg-white border-gray-150 text-gray-900";
  const softPanel = isDark ? "bg-slate-900 border-slate-800" : "bg-gray-50 border-gray-150";
  const mutedText = isDark ? "text-slate-400" : "text-gray-400";
  const inputClass = isDark
    ? "bg-slate-900 border-slate-700 text-slate-100 placeholder-slate-500 focus:bg-slate-950 focus:ring-purple-500/40"
    : "bg-gray-50 border-gray-200 text-gray-900 placeholder-gray-400 focus:bg-white focus:ring-purple-500/40";

  useEffect(() => {
    localStorage.setItem("hi_photo_chat_theme", theme);
  }, [theme]);

  useEffect(() => {
    if (directMessageTarget) {
      setActiveMode("dms");
      setAllUsers(prev => prev.some(u => u.id === directMessageTarget.id) ? prev : [directMessageTarget, ...prev]);
      setSelectedActiveUser(directMessageTarget);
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

    if (activeMode !== "groups") {
      return () => window.removeEventListener("storage", handleStorageChange);
    }

    const q = query(collection(db, "chatroom"), orderBy("createdAt", "asc"), limit(80));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs: ChatMessage[] = [];
      snapshot.forEach((docSnap) => msgs.push({ id: docSnap.id, ...docSnap.data() } as ChatMessage));
      if (msgs.length > 0) {
        setMessages(msgs);
        localStorage.setItem("hi_photo_lounge_messages", JSON.stringify(msgs));
      }
    }, (error) => {
      console.warn("Firestore connection: chatroom lounge offline mode.", error);
    });

    return () => {
      unsubscribe();
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [activeMode]);

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "users"), (snapshot) => {
      const dbUsers: any[] = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        if (d.id && d.id !== user?.uid) dbUsers.push(d);
      });
      setAllUsers(() => {
        const merged = [...dbUsers];
        DEMO_CHAT_USERS.forEach((demo) => {
          if (!merged.some(u => u.id === demo.id)) merged.push(demo);
        });
        return merged;
      });
    }, (err) => console.warn("Error fetching live users:", err));
    return () => unsubscribe();
  }, [user?.uid]);

  useEffect(() => {
    if (!user || !selectedActiveUser) {
      setDmMessagesList([]);
      return;
    }
    const chatId = [user.uid, selectedActiveUser.id].sort().join("_");
    const localDmKey = `hi_photo_dm_${chatId}`;
    try {
      const localMessages = JSON.parse(localStorage.getItem(localDmKey) || "[]");
      if (Array.isArray(localMessages)) setDmMessagesList(localMessages);
    } catch {
      setDmMessagesList([]);
    }

    const unsubscribe = onSnapshot(collection(db, "dms"), (snapshot) => {
      const msgs: any[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (data.chatId === chatId) msgs.push({ id: docSnap.id, ...data });
      });
      msgs.sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
      setDmMessagesList(prev => {
        const merged = [...prev, ...msgs]
          .filter((message, index, arr) => arr.findIndex(m => m.id === message.id) === index)
          .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
        localStorage.setItem(localDmKey, JSON.stringify(merged));
        return merged;
      });
    }, (err) => console.warn("Direct messages query failed:", err));

    return () => unsubscribe();
  }, [selectedActiveUser, user]);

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

  const filteredUsersList = useMemo(() => {
    const term = selectedUserSearch.toLowerCase();
    return allUsers.filter(u =>
      (u.displayName || "").toLowerCase().includes(term) ||
      (u.bio || "").toLowerCase().includes(term)
    );
  }, [allUsers, selectedUserSearch]);

  const getLocalDmMessages = (targetId: string) => {
    if (!user) return [];
    try {
      const chatId = [user.uid, targetId].sort().join("_");
      const parsed = JSON.parse(localStorage.getItem(`hi_photo_dm_${chatId}`) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const getConversationPreview = (target: any) => {
    const localMessages = getLocalDmMessages(target.id);
    const last = localMessages[localMessages.length - 1];
    if (last?.text) return last.text;
    if (target.id === "ai_assistant") return "Ask Hi AI for captions, filters, and fun edits.";
    return target.bio || "Tap to open this Hi Photos chat.";
  };

  const getConversationTime = (target: any) => {
    const localMessages = getLocalDmMessages(target.id);
    const last = localMessages[localMessages.length - 1];
    if (!last?.createdAt) return "New";
    return new Date(last.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  };

  const isVerified = (usr: any) => usr.isVerified || usr.id === "admin" || usr.id === "ai_assistant" || usr.displayName?.toLowerCase().includes("akewusholaabdulbakri");

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedMsgId(id);
      setTimeout(() => setCopiedMsgId(null), 1500);
    });
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) fileToDataUrl(file, setAttachedImage);
  };

  const handleDmMediaSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type.startsWith("video/")) fileToDataUrl(file, setDmAttachedVideo);
    else fileToDataUrl(file, setDmAttachedImage);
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
      senderName: user.displayName || "Anonymous Creator",
      senderAvatar: user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`,
      createdAt: new Date().toISOString(),
      attachedImage: attachedImage || undefined,
      voiceDuration
    };

    setNewMessageText("");
    setAttachedImage(null);
    setMessages(prev => {
      const combined = [...prev, payload];
      localStorage.setItem("hi_photo_lounge_messages", JSON.stringify(combined));
      return combined;
    });

    try {
      await addDoc(collection(db, "chatroom"), payload);
    } catch (err) {
      console.warn("Firestore writing offline or blocked; kept local message.", err);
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

    let defaultText = text.trim();
    if (voiceDuration) defaultText = "🎤 [Sent a voice note]";
    else if (attachedImg && !defaultText) defaultText = "📷 [Uploaded a photo reference]";
    else if (attachedVid && !defaultText) defaultText = "🎥 [Shared a video reference]";

    if (!defaultText && !attachedImg && !attachedVid) return;

    setNewDmText("");
    setDmAttachedImage(null);
    setDmAttachedVideo(null);

    const chatId = [user.uid, selectedActiveUser.id].sort().join("_");
    const newMessageDocId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const payload: any = {
      id: newMessageDocId,
      chatId,
      senderId: user.uid,
      senderName: user.displayName || "Explorer",
      senderAvatar: user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`,
      receiverId: selectedActiveUser.id,
      receiverName: selectedActiveUser.displayName || "Creator",
      receiverAvatar: selectedActiveUser.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${selectedActiveUser.id}`,
      text: defaultText,
      createdAt: new Date().toISOString(),
      attachedImage: attachedImg || undefined,
      attachedVideo: attachedVid || undefined,
      voiceDuration
    };

    setDmMessagesList(prev => {
      const next = [...prev, payload].sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
      localStorage.setItem(`hi_photo_dm_${chatId}`, JSON.stringify(next));
      return next;
    });

    try {
      await setDoc(doc(db, "dms", newMessageDocId), payload);
    } catch (err) {
      console.warn("DM saved locally because Firestore write is unavailable:", err);
    }

    const isChattingWithAI = selectedActiveUser.id === "ai_assistant";
    if (defaultText.toLowerCase().includes("@ai") || isChattingWithAI) {
      setTimeout(async () => {
        try {
          const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: defaultText.replace(/@ai/ig, "").trim() || "Help me with this photo chat.",
              uid: user.uid,
              systemInstruction: "You are Hi AI inside Hi Photos direct messages. Give concise help with captions, filters, edits, photo ideas, and friendly chat."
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
            receiverName: user.displayName || "Explorer",
            receiverAvatar: user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`,
            text: resData.text,
            createdAt: new Date().toISOString()
          };
          setDmMessagesList(prev => {
            const next = [...prev, aiReplyPayload].sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
            localStorage.setItem(`hi_photo_dm_${chatId}`, JSON.stringify(next));
            return next;
          });
          try {
            await setDoc(doc(db, "dms", replyDocId), aiReplyPayload);
          } catch (err) {
            console.warn("AI DM reply saved locally because Firestore is unavailable:", err);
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

  const openConversation = (usr: any) => {
    setSelectedActiveUser(usr);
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

  const renderConversationList = () => (
    <div className="flex flex-col h-full min-w-0">
      <div className={`p-4 border-b ${isDark ? "border-slate-800" : "border-gray-100"}`}>
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="font-display text-lg font-bold leading-none">Hi Photos</h2>
            <p className={`text-[10px] mt-1 ${mutedText}`}>Chats • Photos • Gallery memories</p>
          </div>
          {renderThemeToggle()}
        </div>
        <div className={`mb-3 rounded-2xl border px-3 py-2 text-[10px] ${isDark ? "bg-purple-500/10 border-purple-400/20 text-purple-100" : "bg-purple-50 border-purple-100 text-purple-700"}`}>
          Notifications are off. Tap to turn on.
        </div>
        <div className="relative">
          <input
            type="text"
            placeholder="Search Hi Photos or Ask AI"
            value={selectedUserSearch}
            onChange={(e) => setSelectedUserSearch(e.target.value)}
            className={`w-full pl-9 pr-3 py-2.5 rounded-2xl text-xs border focus:outline-hidden focus:ring-2 ${inputClass}`}
          />
          <Search size={14} className={`absolute left-3 top-3 ${mutedText}`} />
        </div>
      </div>

      <div className={`px-4 py-3 border-b ${isDark ? "border-slate-800" : "border-gray-100"}`}>
        <div className="flex gap-3 overflow-x-auto pb-1">
          {["Upload", "Collage", "Memory", "Hi AI"].map((label, index) => (
            <button key={label} type="button" className="shrink-0 text-center cursor-pointer group">
              <div className={`w-14 h-14 rounded-full p-[2px] bg-linear-to-br ${index === 0 ? "from-sky-400 to-purple-500" : "from-purple-400 to-pink-400"}`}>
                <div className={`w-full h-full rounded-full flex items-center justify-center border-2 ${isDark ? "bg-slate-950 border-slate-950" : "bg-white border-white"}`}>
                  {index === 0 ? <Camera size={18} className="text-purple-500" /> : index === 3 ? <Sparkles size={18} className="text-purple-500" /> : <ImageIcon size={18} className="text-purple-500" />}
                </div>
              </div>
              <span className={`mt-1 block text-[9px] font-bold ${mutedText} group-hover:text-purple-500`}>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grow overflow-y-auto p-3 space-y-2">
        {filteredUsersList.length === 0 ? (
          <div className={`p-6 text-center text-xs ${mutedText}`}>No chats found.</div>
        ) : filteredUsersList.map((usr) => {
          const active = selectedActiveUser?.id === usr.id;
          return (
            <button
              id={`user-dm-li-${usr.id}`}
              key={usr.id}
              type="button"
              onClick={() => openConversation(usr)}
              className={`w-full text-left p-3 rounded-3xl cursor-pointer transition-all flex items-center gap-3 border ${active ? "bg-purple-600 text-white border-purple-500 shadow-lg shadow-purple-500/20" : isDark ? "bg-slate-900/70 hover:bg-slate-800 border-slate-800" : "bg-white hover:bg-purple-50 border-gray-100"}`}
            >
              <div className="relative shrink-0">
                <img
                  src={usr.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${usr.id}`}
                  alt={usr.displayName}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full border border-white/20 object-cover bg-white"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-white" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h4 className="text-sm font-bold truncate">{usr.displayName || "Hi Photos User"}</h4>
                  {isVerified(usr) && <ShieldCheck size={13} className={active ? "text-white" : "text-blue-500"} />}
                </div>
                <p className={`text-[11px] truncate mt-0.5 ${active ? "text-white/80" : mutedText}`}>{getConversationPreview(usr)}</p>
              </div>
              <div className="shrink-0 text-right">
                <span className={`block text-[9px] font-mono ${active ? "text-white/70" : mutedText}`}>{getConversationTime(usr)}</span>
                {usr.id === "ai_assistant" && <span className="mt-2 inline-flex rounded-full bg-purple-500 px-2 py-0.5 text-[8px] font-bold text-white">AI</span>}
              </div>
            </button>
          );
        })}
      </div>

      <div className={`p-3 border-t text-[9px] font-mono flex items-center justify-center gap-1 ${isDark ? "border-slate-800 text-slate-500" : "border-gray-100 text-gray-400"}`}>
        <Lock size={10} />
        <span>SECURE HI PHOTOS DIRECT MESSAGES</span>
      </div>
    </div>
  );

  const renderBubbleBody = (item: any, isMine: boolean, copyId: string) => (
    <div className={`rounded-3xl px-4 py-3 text-xs leading-relaxed shadow-3xs min-w-0 max-w-full ${isMine ? "bg-linear-to-br from-sky-500 to-purple-600 text-white rounded-br-md" : isDark ? "bg-slate-900 text-slate-100 border border-slate-800 rounded-bl-md" : "bg-white text-gray-800 border border-gray-150 rounded-bl-md"}`}>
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
            <img src={selectedActiveUser.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${selectedActiveUser.id}`} alt={selectedActiveUser.displayName} referrerPolicy="no-referrer" className="w-10 h-10 rounded-full border border-white/20 object-cover bg-white shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h3 className="text-sm font-bold truncate">{selectedActiveUser.displayName}</h3>
                {isVerified(selectedActiveUser) && <ShieldCheck size={14} className="text-blue-500 shrink-0" />}
              </div>
              <p className={`text-[10px] truncate max-w-[180px] sm:max-w-xs ${mutedText}`}>{selectedActiveUser.bio || "Photo-first conversation"}</p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {[Phone, Video, Info].map((Icon, index) => (
              <button key={index} type="button" className={`p-2 rounded-full cursor-pointer ${isDark ? "hover:bg-slate-800 text-slate-300" : "hover:bg-gray-100 text-gray-600"}`}>
                <Icon size={15} />
              </button>
            ))}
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
              <div key={m.id} className={`flex gap-2.5 max-w-[88%] sm:max-w-[78%] min-w-0 ${isSelf ? "self-end flex-row-reverse" : "self-start"}`}>
                <img src={isSelf ? (user?.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user?.uid}`) : (selectedActiveUser.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${selectedActiveUser.id}`)} alt="Sender" referrerPolicy="no-referrer" className="w-7 h-7 rounded-full border border-white/20 shrink-0 object-cover bg-white self-end" />
                <div className="min-w-0">{renderBubbleBody(m, isSelf, m.id)}</div>
              </div>
            );
          })}
          <div ref={dmEndRef} />
        </div>

        {(dmAttachedImage || dmAttachedVideo) && (
          <div className={`border-t px-4 py-2 flex items-center justify-between gap-4 shrink-0 ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150"}`}>
            <div className="flex items-center gap-2 min-w-0">
              {dmAttachedImage ? <img src={dmAttachedImage} alt="upload preview" className="w-11 h-11 object-cover rounded-xl border border-gray-200 shrink-0" /> : <div className="w-11 h-11 bg-black rounded-xl flex items-center justify-center shrink-0"><Video size={15} className="text-white" /></div>}
              <div className="min-w-0">
                <p className="text-[10px] font-bold truncate">{dmAttachedImage ? "Photo selected" : "Video selected"}</p>
                <p className={`text-[8px] ${mutedText}`}>Press send to share safely.</p>
              </div>
            </div>
            <button onClick={() => { setDmAttachedImage(null); setDmAttachedVideo(null); }} className={`p-1 rounded-full cursor-pointer ${isDark ? "hover:bg-slate-800" : "hover:bg-gray-100"}`}><X size={14} /></button>
          </div>
        )}

        <div className={`p-3 border-t shrink-0 ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150"}`}>
          {user ? (
            <form onSubmit={(e) => { e.preventDefault(); sendDMMessageWithAttachments(newDmText, dmAttachedImage, dmAttachedVideo); }} className="flex gap-2 items-end min-w-0">
              <button type="button" disabled={dmRecording} onClick={() => dmMediaInputRef.current?.click()} className={`p-3 rounded-2xl border cursor-pointer shrink-0 ${isDark ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700" : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"}`} title="Add image or video"><Plus size={15} /></button>
              <input type="file" ref={dmMediaInputRef} onChange={handleDmMediaSelect} accept="image/*,video/*" className="hidden" />
              <button type="button" className={`hidden sm:flex p-3 rounded-2xl border cursor-pointer shrink-0 ${isDark ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700" : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"}`} title="Emoji"><Smile size={15} /></button>
              <input type="text" required={!dmAttachedImage && !dmAttachedVideo} disabled={dmRecording} placeholder={dmRecording ? `Recording voice audio (${dmRecordingSeconds}s)...` : `Message ${selectedActiveUser.displayName || "creator"}...`} value={dmRecording ? "" : newDmText} onChange={(e) => setNewDmText(e.target.value)} className={`min-w-0 grow text-xs px-4 py-3 rounded-2xl border focus:outline-hidden focus:ring-2 ${dmRecording ? "bg-purple-50 border-purple-200 text-purple-700 italic animate-pulse" : inputClass}`} />
              <button type="button" onClick={handleTriggerDmVoiceRecord} className={`p-3 rounded-2xl border transition-all cursor-pointer shrink-0 ${dmRecording ? "bg-purple-600 text-white border-purple-600 animate-pulse" : isDark ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700" : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"}`} title={dmRecording ? "Stop & send audio" : "Voice note"}><Mic size={15} /></button>
              <button type="submit" disabled={dmRecording || (!newDmText.trim() && !dmAttachedImage && !dmAttachedVideo)} className="p-3 bg-linear-to-br from-sky-500 to-purple-600 hover:from-sky-600 hover:to-purple-700 disabled:from-gray-300 disabled:to-gray-300 text-white rounded-2xl shadow-md transition-transform active:scale-95 shrink-0 cursor-pointer" title="Send"><Send size={15} /></button>
            </form>
          ) : (
            <div className={`rounded-2xl p-3 text-[11px] text-center ${isDark ? "bg-amber-500/10 text-amber-200 border border-amber-400/20" : "bg-amber-50 text-amber-800 border border-amber-100"}`}>Please log in or sign up inside the Profile section to send direct messages.</div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className={`w-full max-w-6xl mx-auto py-2 px-2 md:px-4 animate-fade-in flex flex-col h-[calc(100vh-130px)] min-h-[560px] ${isDark ? "text-slate-100" : "text-gray-900"}`}>
      <div className={`flex p-1.5 rounded-full mb-4 max-w-sm mx-auto shadow-2xs gap-1 select-none ${isDark ? "bg-slate-900 border border-slate-800" : "bg-gray-100"}`}>
        <button onClick={() => setActiveMode("dms")} className={`flex-1 py-2 text-xs font-bold rounded-full transition-all cursor-pointer flex items-center justify-center gap-1.5 ${activeMode === "dms" ? isDark ? "bg-purple-600 text-white shadow-xs" : "bg-white text-gray-950 shadow-xs" : mutedText}`}>
          <MessageSquare size={14} />
          <span>Chats</span>
        </button>
        <button onClick={() => setActiveMode("groups")} className={`flex-1 py-2 text-xs font-bold rounded-full transition-all cursor-pointer flex items-center justify-center gap-1.5 ${activeMode === "groups" ? isDark ? "bg-purple-600 text-white shadow-xs" : "bg-white text-gray-950 shadow-xs" : mutedText}`}>
          <Users size={14} />
          <span>Community</span>
        </button>
      </div>

      {activeMode === "dms" ? (
        <div className={`flex grow rounded-3xl shadow-2xs overflow-hidden border min-h-0 ${panel}`}>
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
              <div className="hidden sm:flex items-center gap-1.5 bg-green-50 text-green-700 text-[8px] font-bold px-2 py-1 rounded-full border border-green-100 tracking-wider"><span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-ping" />LIVE</div>
              {renderThemeToggle()}
            </div>
          </div>

          <div className={`grow p-4 md:p-6 overflow-y-auto space-y-4 flex flex-col min-h-0 ${isDark ? "bg-slate-900" : "bg-gray-50"}`}>
            {messages.map((msg) => {
              const isMe = msg.senderId === user?.uid;
              return (
                <div key={msg.id} className={`flex gap-3 max-w-[88%] sm:max-w-[78%] min-w-0 ${isMe ? "self-end flex-row-reverse" : "self-start"}`}>
                  <img src={msg.senderAvatar} alt={msg.senderName} onClick={() => onViewUserProfile?.(msg.senderId, msg.senderName, msg.senderAvatar)} className="w-8 h-8 rounded-full object-cover border border-white/20 shrink-0 self-end cursor-pointer hover:ring-2 hover:ring-purple-400" referrerPolicy="no-referrer" />
                  <div className="min-w-0">
                    {!isMe && <span onClick={() => onViewUserProfile?.(msg.senderId, msg.senderName, msg.senderAvatar)} className={`text-[10px] font-bold ml-1 block mb-0.5 hover:text-purple-500 hover:underline cursor-pointer ${mutedText}`}>{msg.senderName}</span>}
                    {renderBubbleBody(msg, isMe, msg.id)}
                  </div>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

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
    </div>
  );
}
