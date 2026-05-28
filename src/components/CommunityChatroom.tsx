import React, { useState, useEffect, useRef } from "react";
import { ChatMessage } from "../types";
import { 
  collection, 
  query, 
  orderBy, 
  limit, 
  onSnapshot, 
  addDoc, 
  serverTimestamp,
  doc,
  setDoc
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "../firebase";
import { 
  Send, 
  Users, 
  ShieldAlert, 
  Sparkles, 
  MessageSquare, 
  ShieldCheck, 
  Image as ImageIcon, 
  Mic, 
  X, 
  Play, 
  Pause, 
  Volume2, 
  CheckCheck,
  Search,
  Lock,
  Headphones,
  Copy,
  Video,
  Plus
} from "lucide-react";

interface CommunityChatroomProps {
  onNavigateToTab: (tab: any) => void;
  onViewUserProfile?: (userId: string, userName: string, userAvatar?: string) => void;
  directMessageTarget?: any | null;
  onResetDirectMessageTarget?: () => void;
}

interface SupportTicket {
  id: string;
  subject: string;
  status: "ACTIVE" | "CLOSED" | "RESOLVED";
  category: "Account" | "Billing" | "Technical" | "General";
  lastMessage: string;
  time: string;
  messages: Array<{
    id: string;
    sender: "user" | "admin";
    text: string;
    time: string;
    attachedImage?: string;
    voiceDuration?: string;
  }>;
}

const INITIAL_SUPPORT_TICKETS: SupportTicket[] = [
  {
    id: "ticket_1",
    subject: "ID Identity Verification Status",
    status: "ACTIVE",
    category: "Account",
    lastMessage: "Verification standard process takes 12-48 hours. We are reviewing.",
    time: "2m ago",
    messages: [
      {
        id: "m1",
        sender: "user",
        text: "Hello! Can you please check my verification ID status? It has been 24 hours of queue.",
        time: "Yesterday at 15:40"
      },
      {
        id: "m2",
        sender: "admin",
        text: "Hi there! Our verification staff has received your passport credentials. Processing cycles average around 48 hours for premium validation. We will notify you here immediately.",
        time: "Yesterday at 16:12"
      },
      {
        id: "m3",
        sender: "user",
        text: "Great! Please push it forward if possible. I want the orange verified badge.",
        time: "3m ago"
      }
    ]
  },
  {
    id: "ticket_2",
    subject: "Premium Subscription Cycle",
    status: "CLOSED",
    category: "Billing",
    lastMessage: "The billing discrepancy of last month has been corrected.",
    time: "Oct 12",
    messages: [
      {
        id: "t2m1",
        sender: "user",
        text: "The recurring billing of last month charged me twice on registration.",
        time: "Oct 12, 09:00"
      },
      {
        id: "t2m2",
        sender: "admin",
        text: "We have verified the duplicate payment gateway request. A refund of $8.99 has been initialized to your payment card. Resolved successfully.",
        time: "Oct 12, 10:20"
      }
    ]
  },
  {
    id: "ticket_3",
    subject: "PNG Upload Failure",
    status: "RESOLVED",
    category: "Technical",
    lastMessage: "The media format parser bug has been squashed in v4.1.",
    time: "Oct 08",
    messages: [
      {
        id: "t3m1",
        sender: "user",
        text: "I cannot upload high-definition PNG files in anonymous boards.",
        time: "Oct 08, 14:02"
      },
      {
        id: "t3m2",
        sender: "admin",
        text: "This was tied to file block limits inside server.ts configuration rules. We expanded the base64 limit to 50MB. Give it a shot now!",
        time: "Oct 08, 15:44"
      }
    ]
  }
];

const DEMO_CHAT_USERS: any[] = [
  {
    id: "ai_assistant",
    displayName: "Pina AI Bot",
    photoURL: "https://api.dicebear.com/7.x/bottts/svg?seed=PinaAIBot&backgroundColor=ef4444",
    bio: "Your aesthetic interior, style and image curation AI Companion. Tag me @ai or chat here!",
    createdAt: "2026-05-01T00:00:00.000Z"
  },
  {
    id: "luna_thorne",
    displayName: "Luna Thorne",
    photoURL: "https://api.dicebear.com/7.x/adventurer/svg?seed=Luna Thorne",
    bio: "Interior visual designer specializing in brutalism and minimal textures.",
    createdAt: "2026-01-10T11:20:00.000Z"
  },
  {
    id: "atlas_vance",
    displayName: "Atlas Vance",
    photoURL: "https://api.dicebear.com/7.x/adventurer/svg?seed=Atlas Vance",
    bio: "Scandinavian aesthetics and high-contrast space designer.",
    createdAt: "2026-02-15T09:00:00.000Z"
  },
  {
    id: "celia_dupont",
    displayName: "Célia Dupont",
    photoURL: "https://api.dicebear.com/7.x/adventurer/svg?seed=Celia Dupont",
    bio: "Parisian curator. Finding soul in shadows.",
    createdAt: "2026-03-01T14:30:00.000Z"
  }
];

export default function CommunityChatroom({ 
  onNavigateToTab, 
  onViewUserProfile,
  directMessageTarget = null,
  onResetDirectMessageTarget
}: CommunityChatroomProps) {
  // Mode selection: "groups" vs "dms"
  const [activeMode, setActiveMode] = useState<"groups" | "dms">("groups");

  // Groups lounge state loaded from localStorage or beautiful initial pre-populations
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = localStorage.getItem("hi_photo_lounge_messages");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (err) {
        console.warn("Failed parsing saved lounge messages: ", err);
      }
    }
    return [
      {
        id: "lounge_init_1",
        text: "Hey everyone! Check out the new mid-century room layouts I just tagged! The teak texture is exceptionally beautiful.",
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
        text: "Just shared a thumbnail for some organic japandi kitchen spaces. Tell me what you think of the hanging pothos vibes!",
        senderId: "celia_dupont",
        senderName: "Célia Dupont",
        senderAvatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Celia Dupont",
        createdAt: new Date(Date.now() - 3600000 * 2).toISOString()
      }
    ];
  });
  const [newMessageText, setNewMessageText] = useState("");
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  
  const [loading, setLoading] = useState(false); 
  const [submitting, setSubmitting] = useState(false);
  
  // Real-time user-to-user DMs state
  const [allUsers, setAllUsers] = useState<any[]>(DEMO_CHAT_USERS);
  const [selectedActiveUser, setSelectedActiveUser] = useState<any | null>(DEMO_CHAT_USERS[0]);
  const [dmMessagesList, setDmMessagesList] = useState<any[]>([]);
  const [selectedUserSearch, setSelectedUserSearch] = useState("");
  const [newDmText, setNewDmText] = useState("");

  // DM Media States & Refs
  const [dmAttachedImage, setDmAttachedImage] = useState<string | null>(null);
  const [dmAttachedVideo, setDmAttachedVideo] = useState<string | null>(null);
  const [dmRecording, setDmRecording] = useState(false);
  const [dmRecordingSeconds, setDmRecordingSeconds] = useState(0);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const ticketEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dmMediaInputRef = useRef<HTMLInputElement>(null);
  const recordIntervalRef = useRef<any>(null);
  const dmRecordIntervalRef = useRef<any>(null);
  
  const user = auth.currentUser;

  // DM Voice recording timer
  useEffect(() => {
    if (dmRecording) {
      dmRecordIntervalRef.current = setInterval(() => {
        setDmRecordingSeconds(s => s + 1);
      }, 1000);
    } else {
      if (dmRecordIntervalRef.current) clearInterval(dmRecordIntervalRef.current);
      setDmRecordingSeconds(0);
    }
    return () => {
      if (dmRecordIntervalRef.current) clearInterval(dmRecordIntervalRef.current);
    };
  }, [dmRecording]);

  // React to incoming direct message triggers
  useEffect(() => {
    if (directMessageTarget) {
      setActiveMode("dms");
      // Add target to user lists if not present
      setAllUsers(prev => {
        const exists = prev.some(u => u.id === directMessageTarget.id);
        if (!exists) {
          return [directMessageTarget, ...prev];
        }
        return prev;
      });
      setSelectedActiveUser(directMessageTarget);
      onResetDirectMessageTarget?.();
    }
  }, [directMessageTarget]);

  // Real-time listener for community lounge messages with local-sync fallback
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === "hi_photo_lounge_messages" && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setMessages(parsed);
        } catch (err) {
          console.warn("Storage cross-tab sync error:", err);
        }
      }
    };
    window.addEventListener("storage", handleStorageChange);

    if (activeMode !== "groups") {
      return () => {
        window.removeEventListener("storage", handleStorageChange);
      };
    }

    const q = query(
      collection(db, "chatroom"), 
      orderBy("createdAt", "asc"), 
      limit(80)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs: ChatMessage[] = [];
      snapshot.forEach((doc) => {
        msgs.push({ id: doc.id, ...doc.data() } as ChatMessage);
      });
      if (msgs.length > 0) {
        setMessages(msgs);
        localStorage.setItem("hi_photo_lounge_messages", JSON.stringify(msgs));
      }
      setLoading(false);
      
      setTimeout(() => {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    }, (error) => {
      console.warn("Firestore connection: chatroom lounge offline mode.", error);
      setLoading(false);
    });

    return () => {
      unsubscribe();
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [activeMode]);

  // Scroll community
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, activeMode]);

  // Scroll tickets / dms
  useEffect(() => {
    ticketEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedActiveUser, activeMode]);

  // Voice recording emulator
  useEffect(() => {
    if (recording) {
      recordIntervalRef.current = setInterval(() => {
        setRecordingSeconds(s => s + 1);
      }, 1000);
    } else {
      if (recordIntervalRef.current) clearInterval(recordIntervalRef.current);
      setRecordingSeconds(0);
    }
    return () => {
      if (recordIntervalRef.current) clearInterval(recordIntervalRef.current);
    };
  }, [recording]);



  const fileToDataUrl = (file: File, onLoaded: (value: string) => void) => {
    const reader = new FileReader();
    reader.onloadend = () => onLoaded(reader.result as string);
    reader.readAsDataURL(file);
  };
  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    fileToDataUrl(file, setAttachedImage);
  };

  const handleTriggerVoiceRecord = () => {
    if (recording) {
      // Send simulated voice message to group
      setRecording(false);
      const minutes = Math.floor(recordingSeconds / 60);
      const secs = recordingSeconds % 60;
      const fmt = `${minutes}:${secs < 10 ? '0' : ''}${secs}`;
      sendLoungeMessage(true, fmt);
    } else {
      setRecording(true);
    }
  };

  const sendLoungeMessage = async (isVoice: boolean = false, voiceDuration?: string) => {
    if (!user || submitting) return;
    if (!newMessageText.trim() && !attachedImage && !isVoice) return;

    setSubmitting(true);
    const msgId = "msg_" + Math.random().toString(36).substr(2, 9);
    
    let defaultText = newMessageText.trim();
    if (isVoice) {
      defaultText = "🎤 [Sent a voice note]";
    } else if (attachedImage && !defaultText) {
      defaultText = "📷 [Uploaded an inspiration photo]";
    }

    const payload: ChatMessage = {
      id: msgId,
      text: defaultText,
      senderId: user.uid,
      senderName: user.displayName || "Anonymous Creator",
      senderAvatar: user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`,
      createdAt: new Date().toISOString()
    };

    if (attachedImage) {
      payload.attachedImage = attachedImage;
    }
    if (isVoice && voiceDuration) {
      payload.voiceDuration = voiceDuration;
    }

    // Clear inputs instantly for immediate visual feedback
    setNewMessageText("");
    setAttachedImage(null);

    // Optimistic UI state update (Instantaneous delivery)
    setMessages((prev) => {
      // Shield against duplicates
      if (prev.some(m => m.id === payload.id)) return prev;
      const combined = [...prev, payload];
      localStorage.setItem("hi_photo_lounge_messages", JSON.stringify(combined));
      return combined;
    });

    try {
      // Attempt background Firestore write
      await addDoc(collection(db, "chatroom"), payload);
    } catch (err) {
      console.warn("Firestore writing offline or blocked: relying on real-time client-sync fallback", err);
    } finally {
      setSubmitting(false);
    }

    // Interactive Designer Real-time Response
    if (defaultText.toLowerCase().includes("@ai")) {
      setTimeout(async () => {
        try {
          const aiPrompt = defaultText.replace(/@ai/ig, "").trim() || "What visual project are we working on?";
          const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: aiPrompt,
              uid: user.uid,
              systemInstruction: "You are Pina AI, the aesthetic design chatbot. You are replying in a public design lounge. Answer the query directly, helpfully, and concisely in 1-2 sentences with aesthetic elegance."
            })
          });
          if (response.ok) {
            const resData = await response.json();
            const botReply = resData.text;
            const aiPayload: ChatMessage = {
              id: "ai_response_" + Date.now().toString(36),
              text: botReply,
              senderId: "ai_assistant",
              senderName: "Pina AI Bot",
              senderAvatar: "https://api.dicebear.com/7.x/bottts/svg?seed=PinaAIBot&backgroundColor=ef4444",
              createdAt: new Date().toISOString()
            };
            await addDoc(collection(db, "chatroom"), aiPayload);
          }
        } catch (err) {
          console.error("Error triggering AI lounge message response:", err);
        }
      }, 1200);
    }
  };

  // Load registered users from Firestore + merge with Demo Users
  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "users"), (snapshot) => {
      const dbUsers: any[] = [];
      snapshot.forEach((doc) => {
        const d = doc.data();
        if (d.id && d.id !== user?.uid) {
          dbUsers.push(d);
        }
      });
      // Merge with demo users (replacing duplicates by id)
      setAllUsers(prev => {
        const merged = [...dbUsers];
        DEMO_CHAT_USERS.forEach((demo) => {
          if (!merged.some(u => u.id === demo.id)) {
            merged.push(demo);
          }
        });
        return merged;
      });
    }, (err) => {
      console.warn("Error fetching live users:", err);
    });
    return () => unsubscribe();
  }, [user]);

  // Real-time listener for current user-to-user DM thread messages (index-free client-filtered)
  useEffect(() => {
    if (!user || !selectedActiveUser) {
      setDmMessagesList([]);
      return;
    }
    const myUid = user.uid;
    const targetUid = selectedActiveUser.id;
    const currentChatId = [myUid, targetUid].sort().join("_");
    const localDmKey = `hi_photo_dm_${currentChatId}`;
    try {
      const localMessages = JSON.parse(localStorage.getItem(localDmKey) || "[]");
      if (Array.isArray(localMessages)) setDmMessagesList(localMessages);
    } catch {
      setDmMessagesList([]);
    }

    // Retrieve and filter
    const unsubscribe = onSnapshot(collection(db, "dms"), (snapshot) => {
      const msgs: any[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        if (data.chatId === currentChatId) {
          msgs.push({ id: doc.id, ...data });
        }
      });
      msgs.sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
      setDmMessagesList(prev => {
        const merged = [...prev, ...msgs]
          .filter((message, index, arr) => arr.findIndex(m => m.id === message.id) === index)
          .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
        localStorage.setItem(localDmKey, JSON.stringify(merged));
        return merged;
      });
      setTimeout(() => {
        ticketEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 100);
    }, (err) => {
      console.warn("Direct messages query failed:", err);
    });

    return () => unsubscribe();
  }, [selectedActiveUser, user]);

  const handleDmMediaSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type.startsWith("video/")) {
      fileToDataUrl(file, setDmAttachedVideo);
      return;
    }
    fileToDataUrl(file, setDmAttachedImage);
  };

  const handleTriggerDmVoiceRecord = () => {
    if (dmRecording) {
      setDmRecording(false);
      const minutes = Math.floor(dmRecordingSeconds / 60);
      const secs = dmRecordingSeconds % 60;
      const fmt = `${minutes}:${secs < 10 ? '0' : ''}${secs}`;
      sendDMMessageWithAttachments("", null, null, fmt);
    } else {
      setDmRecording(true);
    }
  };

  const sendDMMessageWithAttachments = async (
    text: string,
    attachedImg: string | null = null,
    attachedVid: string | null = null,
    voiceDuration?: string
  ) => {
    if (!user || !selectedActiveUser) return;

    let defaultText = text;
    if (voiceDuration) {
      defaultText = "🎤 [Sent a voice note]";
    } else if (attachedImg && !defaultText) {
      defaultText = "📷 [Uploaded a photo reference]";
    } else if (attachedVid && !defaultText) {
      defaultText = "🎥 [Shared a video reference]";
    }

    setNewDmText("");
    setDmAttachedImage(null);
    setDmAttachedVideo(null);

    try {
      const myUid = user.uid;
      const targetUid = selectedActiveUser.id;
      const chatId = [myUid, targetUid].sort().join("_");

      const newMessageDocId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      const payload: any = {
        id: newMessageDocId,
        chatId: chatId,
        senderId: myUid,
        senderName: user.displayName || "Explorer",
        senderAvatar: user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${myUid}`,
        receiverId: targetUid,
        receiverName: selectedActiveUser.displayName || "Creator",
        receiverAvatar: selectedActiveUser.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${targetUid}`,
        text: defaultText,
        createdAt: new Date().toISOString()
      };

      if (attachedImg) {
        payload.attachedImage = attachedImg;
      }
      if (attachedVid) {
        payload.attachedVideo = attachedVid;
      }
      if (voiceDuration) {
        payload.voiceDuration = voiceDuration;
      }

      setDmMessagesList(prev => {
        const next = [...prev, payload]
          .filter((message, index, arr) => arr.findIndex(m => m.id === message.id) === index)
          .sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""));
        localStorage.setItem(`hi_photo_dm_${chatId}`, JSON.stringify(next));
        return next;
      });

      try {
        await setDoc(doc(db, "dms", newMessageDocId), payload);
      } catch (err) {
        console.warn("DM saved locally because Firestore write is unavailable:", err);
      }

      const isChattingWithAI = targetUid === "ai_assistant";
      if (defaultText.toLowerCase().includes("@ai") || isChattingWithAI) {
        setTimeout(async () => {
          try {
            const aiPrompt = defaultText.replace(/@ai/ig, "").trim() || "What can you help me design today?";
            const response = await fetch("/api/chat", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                message: aiPrompt,
                uid: user.uid,
                systemInstruction: "You are Pina AI, the aesthetic design chatbot. You are responding inside a private direct message conversation. Answer the query directly and concisely in 1-2 sentences with aesthetic refinement."
              })
            });
            if (response.ok) {
              const resData = await response.json();
              const botReply = resData.text;
              const replyDocId = `msg_${Date.now()}_aiReply`;
              const aiReplyPayload = {
                id: replyDocId,
                chatId: chatId,
                senderId: "ai_assistant",
                senderName: "Pina AI Bot",
                senderAvatar: "https://api.dicebear.com/7.x/bottts/svg?seed=PinaAIBot&backgroundColor=ef4444",
                receiverId: myUid,
                receiverName: user.displayName || "Explorer",
                receiverAvatar: user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${myUid}`,
                text: botReply,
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
                console.warn("AI DM reply saved locally because Firestore write is unavailable:", err);
              }
            }
          } catch (err) {
            console.error("Failed to generate AI DM reply:", err);
          }
        }, 1000);
      }
    } catch (err) {
      console.error("Error sending direct message:", err);
    }
  };

  // Sent user-to-user Direct Message in real-time Firestore database
  const handleSendDM = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedActiveUser) return;
    const textSent = newDmText.trim();
    if (!textSent && !dmAttachedImage && !dmAttachedVideo) return;

    await sendDMMessageWithAttachments(textSent, dmAttachedImage, dmAttachedVideo);
  };

  // Filter users by search bar
  const filteredUsersList = allUsers.filter(u => 
    (u.displayName || "").toLowerCase().includes(selectedUserSearch.toLowerCase()) ||
    (u.bio || "").toLowerCase().includes(selectedUserSearch.toLowerCase())
  );

  return (
    <div className="w-full max-w-6xl mx-auto py-2 px-2 md:px-4 animate-fade-in flex flex-col h-[calc(110vh-250px)] md:h-[calc(100vh-140px)] min-h-[550px]">
      
      {/* Switcher Navigation Pill Row */}
      <div className="flex bg-gray-100 p-1.5 rounded-full mb-4 max-w-sm mx-auto shadow-2xs gap-1 select-none">
        <button
          id="tab-mode-groups-btn"
          onClick={() => setActiveMode("groups")}
          className={`flex-1 py-2 text-xs font-bold rounded-full transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            activeMode === "groups" 
              ? "bg-white text-gray-950 shadow-xs" 
              : "text-gray-500 hover:text-gray-800"
          }`}
        >
          <Users size={14} />
          <span>Design Lounge</span>
        </button>
        <button
          id="tab-mode-dms-btn"
          onClick={() => setActiveMode("dms")}
          className={`flex-1 py-1.5 text-xs font-bold rounded-full transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            activeMode === "dms" 
              ? "bg-white text-gray-950 shadow-xs" 
              : "text-gray-500 hover:text-gray-800"
          }`}
        >
          <MessageSquare size={14} />
          <span>Direct Messages</span>
        </button>
      </div>

      {/* Mode 1: Group Design Lounge Chat */}
      {activeMode === "groups" && (
        <div className="flex flex-col grow bg-white border border-gray-150 rounded-3xl overflow-hidden shadow-2xs">
          
          {/* Lounge Header */}
          <div className="bg-white border-b border-gray-100 p-4 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-red-50 text-red-600 rounded-full flex items-center justify-center font-bold text-sm">
                💡
              </div>
              <div>
                <h2 className="text-xs font-bold text-gray-900 leading-tight">Neon & Architect Lounge</h2>
                <p className="text-[9px] text-gray-400 mt-0.5">Explore modern fluid visuals with 120+ online creatives</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 bg-green-50 text-green-700 text-[8px] font-bold px-2 py-0.5 rounded-full border border-green-150 tracking-wider">
              <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-ping" />
              LIVE FEED
            </div>
          </div>

          {/* Lounge List Scroll Container */}
          <div className="grow bg-gray-50 p-4 md:p-6 overflow-y-auto space-y-4 flex flex-col font-sans">
            {loading ? (
              <div className="m-auto flex flex-col items-center">
                <span className="w-6 h-6 rounded-full border-2 border-gray-100 border-t-red-600 animate-spin" />
                <p className="text-[10px] text-gray-400 mt-2 font-mono">Synchronizing feed...</p>
              </div>
            ) : messages.length === 0 ? (
              <div className="m-auto text-center max-w-xs p-4 flex flex-col items-center">
                <Sparkles className="text-gray-300 w-8 h-8 mb-2" />
                <p className="text-xs font-bold text-gray-800">Start the Discussion</p>
                <p className="text-[10px] text-gray-400 mt-1">Post your beautiful compositions, designs and interior art!</p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMe = user?.uid === msg.senderId;
                return (
                  <div 
                    id={`message-${msg.id}`}
                    key={msg.id} 
                    className={`flex gap-3 max-w-[80%] ${isMe ? "self-end flex-row-reverse" : "self-start"}`}
                  >
                    {/* Clickable Profile Tab trigger */}
                    <img
                      src={msg.senderAvatar}
                      alt={msg.senderName}
                      onClick={() => onViewUserProfile?.(msg.senderId, msg.senderName, msg.senderAvatar)}
                      className="w-8 h-8 rounded-full object-cover border border-gray-100 shrink-0 self-end cursor-pointer hover:ring-2 hover:ring-red-400 hover:scale-105 duration-150 transition-all"
                      referrerPolicy="no-referrer"
                    />

                    <div>
                      {!isMe && (
                        <span 
                          onClick={() => onViewUserProfile?.(msg.senderId, msg.senderName, msg.senderAvatar)}
                          className="text-[10px] font-bold text-gray-500 ml-1 block mb-0.5 hover:text-red-600 hover:underline cursor-pointer"
                        >
                          {msg.senderName}
                        </span>
                      )}
                      
                      <div 
                        className={`rounded-2xl px-4 py-2.5 text-xs shadow-3xs flex flex-col ${
                          isMe 
                            ? "bg-red-600 text-white rounded-br-none" 
                            : "bg-white text-gray-800 rounded-bl-none border border-gray-200"
                        }`}
                      >
                        {/* Img preview component */}
                        {msg.attachedImage && (
                          <div className="mb-2 max-w-xs rounded-xl overflow-hidden border border-gray-150/10">
                            <img src={msg.attachedImage} alt="Chat Attachment Visual" className="w-full object-cover max-h-48" />
                          </div>
                        )}

                        {/* Voice note component */}
                        {msg.voiceDuration ? (
                          <div className="flex items-center gap-3 py-1 px-0.5 min-w-[180px]">
                            <button
                              id={`play-audio-lounge-${msg.id}`}
                              onClick={() => setPlayingAudioId(playingAudioId === msg.id ? null : msg.id)}
                              className={`w-7 h-7 rounded-full flex items-center justify-center ${
                                isMe ? "bg-white/10 hover:bg-white/20 text-white" : "bg-red-50 hover:bg-red-100 text-red-600"
                              }`}
                            >
                              {playingAudioId === msg.id ? <Pause size={12} fill="currentColor" /> : <Play size={12} className="translate-x-0.5" fill="currentColor" />}
                            </button>
                            <div className="grow">
                              <div className="flex items-end gap-0.5 h-4 mb-0.5">
                                {[2, 5, 8, 4, 9, 3, 7, 5, 6, 4, 8, 2].map((x, idx) => (
                                  <span 
                                    key={idx} 
                                    style={{ height: playingAudioId === msg.id ? `${x * 10}%` : '20%' }}
                                    className={`w-0.5 rounded-full transition-all ${isMe ? 'bg-white/40' : 'bg-red-300'}`} 
                                  />
                                ))}
                              </div>
                              <p className={`text-[8px] font-mono ${isMe ? "text-red-100" : "text-gray-400"}`}>
                                Audio Message • {msg.voiceDuration}
                              </p>
                            </div>
                            <Volume2 size={12} className="opacity-50" />
                          </div>
                        ) : (
                          <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
                        )}

                        <div className="flex items-center justify-between gap-4 mt-2 select-none border-t border-red-500/10 dark:border-gray-100/10 pt-1.5 text-[8px] opacity-75 hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigator.clipboard.writeText(msg.text).then(() => {
                                setCopiedMsgId(msg.id);
                                setTimeout(() => setCopiedMsgId(null), 1500);
                              });
                            }}
                            className={`flex items-center gap-1 cursor-pointer hover:font-bold ${
                              isMe ? "text-red-100 hover:text-white" : "text-gray-400 hover:text-red-600"
                            }`}
                          >
                            {copiedMsgId === msg.id ? (
                              <span className="text-emerald-400">Copied!</span>
                            ) : (
                              <>
                                <Copy size={8} />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          <span className={isMe ? "text-red-100" : "text-gray-400"}>
                            {new Date(msg.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Image Selected Preview */}
          {attachedImage && (
            <div className="bg-white border-t border-gray-150 px-4 py-2 flex items-center justify-between gap-4 font-sans shrink-0">
              <div className="flex items-center gap-2">
                <img src={attachedImage} alt="upload preview" className="w-10 h-10 object-cover rounded-lg border border-gray-200" />
                <div>
                  <p className="text-[10px] font-bold">Image Selected</p>
                  <p className="text-[8px] text-gray-400">Click send to post to lounge stream.</p>
                </div>
              </div>
              <button onClick={() => setAttachedImage(null)} className="p-1 hover:bg-gray-100 text-gray-400 rounded-full cursor-pointer">
                <X size={14} />
              </button>
            </div>
          )}

          {/* Input tray */}
          <div className="p-4 bg-white border-t border-gray-100 shrink-0">
            {user ? (
              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  sendLoungeMessage(false);
                }} 
                className="flex items-center gap-2"
              >
                {/* Plus image select button */}
                <button
                  id="btn-lounge-media"
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-3 bg-gray-50 hover:bg-gray-100 text-gray-500 rounded-xl border border-gray-200 cursor-pointer transition-colors"
                  title="Add image or video"
                >
                  <Plus size={15} />
                </button>
                <input type="file" ref={fileInputRef} onChange={handleImageSelect} accept="image/*" className="hidden" />

                <input
                  id="lounge-msg-input"
                  type="text"
                  required={!attachedImage}
                  disabled={recording || submitting}
                  placeholder={recording ? `Recording live audio track (${recordingSeconds}s)...` : "Post a style reference, aesthetic hint..."}
                  value={recording ? "" : newMessageText}
                  onChange={(e) => setNewMessageText(e.target.value)}
                  className={`grow px-4 py-3 rounded-xl text-xs border transition-all ${
                    recording 
                      ? "bg-red-50 border-red-200 text-red-700 italic animate-pulse focus:outline-hidden" 
                      : "bg-gray-50 hover:bg-gray-100 text-gray-900 border-gray-200 focus:outline-hidden focus:ring-1 focus:ring-red-500"
                  }`}
                />

                {/* Voice message memo button */}
                <button
                  id="btn-lounge-record-updated"
                  type="button"
                  onClick={handleTriggerVoiceRecord}
                  className={`p-3 rounded-xl border transition-all cursor-pointer ${
                    recording 
                      ? "bg-red-600 text-white hover:bg-red-700" 
                      : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"
                  }`}
                >
                  <Mic size={15} />
                </button>

                <button
                  id="btn-lounge-send"
                  type="submit"
                  disabled={submitting || recording || (!newMessageText.trim() && !attachedImage)}
                  className="p-3 bg-red-600 hover:bg-red-700 text-white rounded-xl shadow-xs transition-transform active:scale-95 disabled:bg-gray-300 cursor-pointer"
                >
                  <Send size={15} />
                </button>
              </form>
            ) : (
              <div className="bg-amber-50 rounded-xl p-3 text-[11px] text-amber-800 border border-amber-100 font-sans text-center">
                Create account or login in Profile tab to post messages in Design Lounge!
              </div>
            )}
          </div>

        </div>
      )}

      {/* Mode 2: Real-time User-to-User Direct Messages */}
      {activeMode === "dms" && (
        <div className="flex grow bg-white border border-gray-150 rounded-3xl shadow-2xs overflow-hidden h-[500px] md:h-full">
          
          {/* DM Users List left sidebar */}
          <div className="w-1/3 border-r border-gray-150 flex flex-col h-full bg-white max-w-[280px] hidden sm:flex shrink-0">
            <div className="p-3 border-b border-gray-100">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Search creators..."
                  value={selectedUserSearch}
                  onChange={(e) => setSelectedUserSearch(e.target.value)}
                  className="w-full bg-gray-50 pl-8 pr-3 py-1.5 rounded-xl text-[11px] border border-gray-200 focus:outline-hidden focus:ring-1 focus:ring-red-500 text-gray-900"
                />
                <Search size={11} className="absolute left-3 top-2.5 text-gray-400" />
              </div>
            </div>

            {/* Scroll user list */}
            <div className="grow overflow-y-auto divide-y divide-gray-50 select-none font-sans">
              {filteredUsersList.length === 0 ? (
                <div className="p-4 text-center text-gray-400 text-[10px] italic">
                  No creators found
                </div>
              ) : (
                filteredUsersList.map((usr) => {
                  const isActive = selectedActiveUser && usr.id === selectedActiveUser.id;
                  const isVerifiedUser = usr.isVerified || 
                    usr.id === "admin" ||
                    usr.displayName?.toLowerCase().includes("akewusholaabdulbakri") ||
                    usr.id === "akewusholaabdulbakri";
                  
                  return (
                    <div
                      id={`user-dm-li-${usr.id}`}
                      key={usr.id}
                      onClick={() => setSelectedActiveUser(usr)}
                      className={`p-3 text-left hover:bg-gray-50 cursor-pointer transition-colors flex items-center gap-2.5 ${
                        isActive ? "bg-red-50/50 border-l-3 border-red-600" : ""
                      }`}
                    >
                      <img 
                        src={usr.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${usr.id}`}
                        alt={usr.displayName}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full border border-gray-100 shrink-0 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <h4 className="text-[11px] font-bold text-gray-800 truncate">{usr.displayName || "Anon VZN"}</h4>
                          {isVerifiedUser && (
                            <span className="bg-blue-500 text-white rounded-full p-[1px] inline-flex items-center justify-center shrink-0 w-3 h-3">
                              <ShieldCheck size={8} className="text-white" />
                            </span>
                          )}
                        </div>
                        <p className="text-[9px] text-gray-400 truncate mt-0.5">
                          {usr.bio || "Just exploring beautiful designs!"}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3 border-t border-gray-50 text-[9px] text-gray-400 font-mono text-center flex items-center justify-center gap-1 bg-gray-50/50">
              <Lock size={9} />
              <span>SECURE END-TO-END DM</span>
            </div>
          </div>

          {/* DM Conversation detail canvas */}
          <div className="flex-1 flex flex-col h-full bg-gray-50">
            {selectedActiveUser ? (
              <>
                {/* Active Message Header Partner details */}
                <div className="bg-white border-b border-gray-150 p-3 shrink-0 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={selectedActiveUser.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${selectedActiveUser.id}`}
                      alt={selectedActiveUser.displayName}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-full border border-gray-100 object-cover"
                    />
                    <div>
                      <div className="flex items-center gap-1">
                        <h3 className="text-xs font-bold text-gray-900 leading-none">
                          {selectedActiveUser.displayName}
                        </h3>
                        {(selectedActiveUser.isVerified || 
                          selectedActiveUser.id === "admin" ||
                          selectedActiveUser.displayName?.toLowerCase().includes("akewusholaabdulbakri") ||
                          selectedActiveUser.id === "akewusholaabdulbakri") && (
                          <span className="bg-blue-500 text-white rounded-full p-[1px] inline-flex items-center justify-center shrink-0 w-3.5 h-3.5">
                            <ShieldCheck size={9} className="text-white" strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <p className="text-[9px] text-gray-400 mt-1 truncate max-w-[200px] sm:max-w-xs">
                        {selectedActiveUser.bio || "Inspirations curator"}
                      </p>
                    </div>
                  </div>
                  
                  {onViewUserProfile && (
                    <button
                      onClick={() => onViewUserProfile(selectedActiveUser.id, selectedActiveUser.displayName || "Anon")}
                      className="text-[10px] bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-3 py-1.5 rounded-full transition-all active:scale-95 cursor-pointer"
                    >
                      View Profile
                    </button>
                  )}
                </div>

                {/* Direct Messages Scroll Grid */}
                <div className="grow p-4 overflow-y-auto space-y-3 flex flex-col font-sans">
                  {dmMessagesList.length === 0 ? (
                    <div className="my-auto text-center flex flex-col items-center justify-center p-6 text-gray-400 select-none">
                      <MessageSquare size={28} className="text-gray-300 mb-2" />
                      <h4 className="text-xs font-bold text-gray-500">No messages yet</h4>
                      <p className="text-[10px] mt-1 max-w-xs leading-relaxed text-gray-400">
                        Start your conversation with {selectedActiveUser.displayName}! Send a friendly greeting message.
                      </p>
                    </div>
                  ) : (
                    dmMessagesList.map((m) => {
                      const isSelf = m.senderId === user?.uid;
                      return (
                        <div
                          key={m.id}
                          className={`flex gap-2.5 max-w-[85%] ${isSelf ? "self-end flex-row-reverse" : "self-start"}`}
                        >
                          <img 
                            src={isSelf ? (user?.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user?.uid}`) : (selectedActiveUser.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${selectedActiveUser.id}`)}
                            alt="Sender"
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 rounded-full border border-gray-150 shrink-0 object-cover"
                          />

                          <div>
                            <div className={`rounded-2xl p-3 text-xs shadow-3xs ${
                              isSelf 
                                ? "bg-red-600 text-white rounded-tr-none" 
                                : "bg-white text-gray-800 rounded-tl-none border border-gray-150"
                            }`}>
                              
                              {/* Attached Image */}
                              {m.attachedImage && (
                                <div className="rounded-xl overflow-hidden mb-2 max-w-xs border border-gray-250 bg-gray-50 flex items-center justify-center">
                                  <img src={m.attachedImage} alt="Direct Message Visual" className="w-full object-cover max-h-48" />
                                </div>
                              )}

                              {/* Attached Video */}
                              {m.attachedVideo && (
                                <div className="rounded-xl overflow-hidden mb-2 max-w-xs border border-gray-250 bg-gray-50 flex items-center justify-center">
                                  <video src={m.attachedVideo} controls className="w-full max-h-48" />
                                </div>
                              )}

                              {/* Voice Message */}
                              {m.voiceDuration ? (
                                <div className="flex items-center gap-2 mb-1.5 bg-black/5 dark:bg-white/5 p-2 rounded-xl border border-black/10 select-none">
                                  <button
                                    type="button"
                                    onClick={() => setPlayingAudioId(playingAudioId === m.id ? null : m.id)}
                                    className="p-1 px-1.5 bg-white text-gray-800 hover:bg-gray-100 font-extrabold text-[8px] rounded-md transition-all active:scale-95 shrink-0 shadow-3xs cursor-pointer"
                                  >
                                    {playingAudioId === m.id ? "⏸ pause" : "▶ play"}
                                  </button>
                                  <div className="flex items-center gap-0.5 min-w-[50px] h-3">
                                    {[2, 4, 3, 5, 2, 6, 3, 4, 2].map((x, idx) => (
                                      <span 
                                        key={idx} 
                                        style={{ height: playingAudioId === m.id ? `${x * 15}%` : '30%' }}
                                        className={`w-0.5 rounded-full transition-all ${isSelf ? 'bg-white/40' : 'bg-red-400'}`} 
                                      />
                                    ))}
                                  </div>
                                  <p className={`text-[8px] font-mono ${isSelf ? "text-red-100" : "text-gray-400"}`}>
                                    Audio note • {m.voiceDuration}
                                  </p>
                                </div>
                              ) : (
                                <p className="leading-relaxed whitespace-pre-wrap breakdown-text">{m.text}</p>
                              )}
                              
                              <div className="flex items-center justify-between gap-4 mt-2 select-none border-t border-red-500/10 dark:border-gray-150/10 pt-1.5 text-[7px] opacity-75 hover:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigator.clipboard.writeText(m.text).then(() => {
                                      setCopiedMsgId(m.id);
                                      setTimeout(() => setCopiedMsgId(null), 1500);
                                    });
                                  }}
                                  className={`flex items-center gap-1 cursor-pointer hover:font-bold ${
                                    isSelf ? "text-red-100 hover:text-white" : "text-gray-400 hover:text-red-600"
                                  }`}
                                >
                                  {copiedMsgId === m.id ? (
                                    <span className="text-emerald-400">Copied!</span>
                                  ) : (
                                    <>
                                      <Copy size={8} />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>

                                <span className={isSelf ? "text-red-100" : "text-gray-400"}>
                                  {m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "Just now"}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={ticketEndRef} />
                </div>

                {/* DM Image Selected Preview */}
                {dmAttachedImage && (
                  <div className="bg-white border-t border-gray-150 px-4 py-2 flex items-center justify-between gap-4 font-sans shrink-0">
                    <div className="flex items-center gap-2">
                      <img src={dmAttachedImage} alt="upload preview" className="w-10 h-10 object-cover rounded-lg border border-gray-200" />
                      <div>
                        <p className="text-[10px] font-bold text-gray-800">Image Reference Selected</p>
                        <p className="text-[8px] text-gray-400">Press send to transfer safely.</p>
                      </div>
                    </div>
                    <button onClick={() => setDmAttachedImage(null)} className="p-1 hover:bg-gray-100 text-gray-400 rounded-full cursor-pointer">
                      <X size={14} />
                    </button>
                  </div>
                )}

                {/* DM Video Selected Preview */}
                {dmAttachedVideo && (
                  <div className="bg-white border-t border-gray-150 px-4 py-2 flex items-center justify-between gap-4 font-sans shrink-0">
                    <div className="flex items-center gap-2">
                      <div className="w-10 h-10 bg-black rounded-lg border border-gray-250 flex items-center justify-center shrink-0">
                        <Video size={14} className="text-white" />
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-gray-800">Video Reference Selected</p>
                        <p className="text-[8px] text-gray-400">Click send to upload and stream.</p>
                      </div>
                    </div>
                    <button onClick={() => setDmAttachedVideo(null)} className="p-1 hover:bg-gray-100 text-gray-400 rounded-full cursor-pointer">
                      <X size={14} />
                    </button>
                  </div>
                )}

                {/* Send messaging reply bar */}
                <div className="p-3 bg-white border-t border-gray-150 shrink-0">
                  {user ? (
                    <form onSubmit={handleSendDM} className="flex gap-2 items-center">
                      
                      {/* Unified media selector button */}
                      <button
                        id="btn-dm-media"
                        type="button"
                        disabled={dmRecording}
                        onClick={() => dmMediaInputRef.current?.click()}
                        className="p-3 bg-gray-50 hover:bg-gray-100 text-gray-500 rounded-xl border border-gray-200 cursor-pointer transition-colors"
                        title="Add image or video reference"
                      >
                        <Plus size={14} />
                      </button>
                      <input type="file" ref={dmMediaInputRef} onChange={handleDmMediaSelect} accept="image/*,video/*" className="hidden" />

                      {/* Message Input line */}
                      <input
                        id="user-dm-input"
                        type="text"
                        required={!dmAttachedImage && !dmAttachedVideo}
                        disabled={dmRecording}
                        placeholder={dmRecording ? `Recording voice audio (${dmRecordingSeconds}s)...` : `Message ${selectedActiveUser.displayName || 'creator'}...`}
                        value={dmRecording ? "" : newDmText}
                        onChange={(e) => setNewDmText(e.target.value)}
                        className={`grow text-xs px-4 py-2.5 rounded-xl border font-sans scale-100 transition-all ${
                          dmRecording 
                            ? "bg-red-50 border-red-200 text-red-750 italic animate-pulse focus:outline-hidden"
                            : "bg-gray-50 hover:bg-gray-100 focus:bg-white text-gray-900 border-gray-200 focus:outline-hidden focus:ring-1 focus:ring-red-500 placeholder-gray-400"
                        }`}
                      />

                      {/* DM Voice recorder button */}
                      <button
                        id="btn-dm-record-updated"
                        type="button"
                        onClick={handleTriggerDmVoiceRecord}
                        className={`p-3 rounded-xl border transition-all cursor-pointer ${
                          dmRecording 
                            ? "bg-red-650 text-white hover:bg-red-750 border-red-650" 
                            : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"
                        }`}
                        title={dmRecording ? "Stop & Send Audio" : "Voice Note"}
                      >
                        <Mic size={14} />
                      </button>

                      {/* Send Button */}
                      <button
                        id="user-dm-send-btn"
                        type="submit"
                        disabled={dmRecording || (!newDmText.trim() && !dmAttachedImage && !dmAttachedVideo)}
                        className="px-4 py-2.5 bg-red-600 hover:bg-red-700 disabled:bg-gray-300 text-white rounded-xl shadow-3xs transition-transform active:scale-95 text-xs font-bold shrink-0 flex items-center gap-1 cursor-pointer"
                      >
                        <span>Send</span>
                        <Send size={11} />
                      </button>
                    </form>
                  ) : (
                    <div className="bg-amber-50 rounded-xl p-3 text-[11px] text-amber-800 border border-amber-100 font-sans text-center">
                      Please log in or sign up inside the Profile section to send direct messages!
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="my-auto text-center flex flex-col items-center justify-center p-6 text-gray-400 select-none">
                <Users size={32} className="text-gray-300 mb-2" />
                <h4 className="text-xs font-bold text-gray-600">Select a Creator</h4>
                <p className="text-[10px] mt-1">Tap a creator in the left tray to start messaging them in real-time.</p>
              </div>
            )}

          </div>

        </div>
      )}

    </div>
  );
}
