import React, { useState, useEffect, useRef } from "react";
import { ChatMessage } from "../types";
import { 
  collection, 
  query, 
  orderBy, 
  limit, 
  onSnapshot, 
  addDoc, 
  serverTimestamp 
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
  Headphones
} from "lucide-react";

interface CommunityChatroomProps {
  onNavigateToTab: (tab: any) => void;
  onViewUserProfile?: (userId: string, userName: string, userAvatar?: string) => void;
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

export default function CommunityChatroom({ onNavigateToTab, onViewUserProfile }: CommunityChatroomProps) {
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
    return [];
  });
  const [newMessageText, setNewMessageText] = useState("");
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  
  const [loading, setLoading] = useState(false); // set to false since we pre-fill fallback messages instantly
  const [submitting, setSubmitting] = useState(false);
  const [aiReplying, setAiReplying] = useState(false);
  
  // DMs / Ticket support state
  const [tickets, setTickets] = useState<SupportTicket[]>(() => {
    const saved = localStorage.getItem("hi_photo_tickets");
    if (saved) {
      try { return JSON.parse(saved); } catch { return INITIAL_SUPPORT_TICKETS; }
    }
    return INITIAL_SUPPORT_TICKETS;
  });
  const [selectedTicketId, setSelectedTicketId] = useState<string>("ticket_1");
  const [newDmText, setNewDmText] = useState("");
  const [supportSearch, setSupportSearch] = useState("");

  const chatEndRef = useRef<HTMLDivElement>(null);
  const ticketEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recordIntervalRef = useRef<any>(null);
  
  const user = auth.currentUser;

  const getAiReply = async (prompt: string) => {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: prompt,
        uid: user?.uid || "anon-client-session"
      })
    });
    if (!response.ok) {
      throw new Error("AI request failed");
    }
    const data = await response.json();
    return typeof data?.text === "string" ? data.text : "I couldn't generate a reply right now.";
  };

  const stripAiMention = (text: string) => text.replace(/@ai\b/gi, "").trim();

  // Persist tickets
  useEffect(() => {
    localStorage.setItem("hi_photo_tickets", JSON.stringify(tickets));
  }, [tickets]);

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

  // Scroll tickets
  useEffect(() => {
    ticketEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedTicketId, activeMode]);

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

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      setAttachedImage(reader.result as string);
    };
    reader.readAsDataURL(file);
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
    const shouldTagAi = /@ai\b/i.test(defaultText);
    const aiPrompt = stripAiMention(defaultText);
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

    if (shouldTagAi) {
      setAiReplying(true);
      try {
        const aiText = await getAiReply(aiPrompt || "Say hello to the group and ask how you can help.");
        const aiMessage: ChatMessage = {
          id: "ai_group_" + Math.random().toString(36).substr(2, 9),
          text: aiText,
          senderId: "ai-assistant",
          senderName: "@ai",
          senderAvatar: "https://api.dicebear.com/7.x/bottts/svg?seed=hi-photo-ai",
          createdAt: new Date().toISOString()
        };
        setMessages((prev) => {
          const combined = [...prev, aiMessage];
          localStorage.setItem("hi_photo_lounge_messages", JSON.stringify(combined));
          return combined;
        });
        await addDoc(collection(db, "chatroom"), aiMessage);
      } catch (err) {
        console.warn("Failed to get AI group reply:", err);
      } finally {
        setAiReplying(false);
      }
    }

    // Disabled auto-generated replies to keep chat fully real-time/user-generated
    /* setTimeout(() => {
      const designPartners = [
        { name: "Luna Thorne", avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Luna Thorne" },
        { name: "Atlas Vance", avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Atlas Vance" },
        { name: "Célia Dupont", avatar: "https://api.dicebear.com/7.x/adventurer/svg?seed=Celia Dupont" }
      ];
      
      const partner = designPartners[Math.floor(Math.random() * designPartners.length)];
      
      const ideasFeedback = [
        `That spatial direction is incredibly cohesive! Love how the negative space balances that visual flow.`,
        `Amazing texture contrast! Pair it with muted sandstone wood tones for a perfect cozy ambiance.`,
        `Beautiful accent tracing! This fits the minimalist moodboard exceptionally well. Definitely saving this layout!`,
        `Really strong grid lines! The light eucalyptus colors coordinate perfectly. Keep sharing!`,
        `Excellent visual! This corresponds so well to our Japandi/Scandinavian inspiration guides.`
      ];
      
      const phrase = ideasFeedback[Math.floor(Math.random() * ideasFeedback.length)];
      
      const assistantComment: ChatMessage = {
        id: "lounge_auto_" + Math.random().toString(36).substr(2, 9),
        text: phrase,
        senderId: "partner_" + partner.name.replace(/\s+/g, ""),
        senderName: partner.name,
        senderAvatar: partner.avatar,
        createdAt: new Date().toISOString()
      };

      setMessages((prev) => {
        const combined = [...prev, assistantComment];
        localStorage.setItem("hi_photo_lounge_messages", JSON.stringify(combined));
        return combined;
      });
    }, 1200); */
  };

  // Ticket submission action
  const handleSendTicketMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDmText.trim()) return;
    const shouldTagAi = /@ai\b/i.test(newDmText);
    const aiPrompt = stripAiMention(newDmText);

    const newMsg = {
      id: "dm_" + Math.random().toString(36).substr(2, 9),
      sender: "user" as const,
      text: newDmText.trim(),
      time: "Just now"
    };

    setTickets(prev => prev.map((t) => {
      if (t.id === selectedTicketId) {
        return {
          ...t,
          lastMessage: newMsg.text,
          time: "Just now",
          messages: [...t.messages, newMsg]
        };
      }
      return t;
    }));

    setNewDmText("");

    if (shouldTagAi) {
      setAiReplying(true);
      try {
        const aiText = await getAiReply(aiPrompt || "Say hello to the group and ask how you can help.");
        const aiReply = {
          id: "dm_ai_" + Math.random().toString(36).substr(2, 9),
          sender: "admin" as const,
          text: aiText,
          time: "Just now"
        };
        setTickets(prev => prev.map((t) => {
          if (t.id === selectedTicketId) {
            return {
              ...t,
              lastMessage: aiReply.text,
              time: "Just now",
              messages: [...t.messages, aiReply]
            };
          }
          return t;
        }));
      } catch (err) {
        console.warn("Failed to get AI DM reply:", err);
      } finally {
        setAiReplying(false);
      }
      return;
    }

    // Simulate Admin replies automatically for non-AI mentions
    setTimeout(() => {
      const adminReply = {
        id: "dm_admin_" + Math.random().toString(36).substr(2, 9),
        sender: "admin" as const,
        text: "Understood. Our billing & verification logs are being updated with high priority. We will notify you on this ticket stream as soon as verification completes. Thank you for your patience!",
        time: "Just now"
      };
      
      setTickets(prev => prev.map((t) => {
        if (t.id === selectedTicketId) {
          return {
            ...t,
            lastMessage: adminReply.text,
            time: "Just now",
            messages: [...t.messages, adminReply]
          };
        }
        return t;
      }));
    }, 2500);
  };

  // Filter support list
  const filteredTickets = tickets.filter(t => 
    t.subject.toLowerCase().includes(supportSearch.toLowerCase()) || 
    t.category.toLowerCase().includes(supportSearch.toLowerCase())
  );

  const selectedTicket = tickets.find(t => t.id === selectedTicketId) || tickets[0];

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

                        <span className={`text-[8px] font-mono mt-1 text-right select-none ${isMe ? "text-red-100" : "text-gray-400"}`}>
                          {new Date(msg.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                        </span>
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
                  id="btn-lounge-image"
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-3 bg-gray-50 hover:bg-gray-100 text-gray-500 rounded-xl border border-gray-200 cursor-pointer transition-colors"
                >
                  <ImageIcon size={15} />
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
                  id="btn-lounge-record"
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

      {/* Mode 2: DMs / Administration Ticket Support */}
      {activeMode === "dms" && (
        <div className="flex grow bg-white border border-gray-150 rounded-3xl shadow-2xs overflow-hidden">
          
          {/* Ticket support left sidebar */}
          <div className="w-1/3 border-r border-gray-150 flex flex-col h-full bg-white max-w-[280px] hidden sm:flex shrink-0">
            <div className="p-3 border-b border-gray-100">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Filter tickets..."
                  value={supportSearch}
                  onChange={(e) => setSupportSearch(e.target.value)}
                  className="w-full bg-gray-50 pl-8 pr-3 py-1.5 rounded-xl text-[11px] border border-gray-200 focus:outline-hidden focus:ring-1 focus:ring-red-500"
                />
                <Search size={11} className="absolute left-3 top-2.5 text-gray-400" />
              </div>
            </div>

            {/* Scroll lists */}
            <div className="grow overflow-y-auto divide-y divide-gray-100 select-none font-sans">
              {filteredTickets.map((tc) => {
                const isActive = tc.id === selectedTicketId;
                return (
                  <div
                    id={`ticket-li-${tc.id}`}
                    key={tc.id}
                    onClick={() => setSelectedTicketId(tc.id)}
                    className={`p-3 text-left hover:bg-gray-50 cursor-pointer transition-colors ${
                      isActive ? "bg-red-50/50 border-l-3 border-red-600" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                        tc.status === "ACTIVE" 
                          ? "bg-green-50 text-green-700 border border-green-150" 
                          : tc.status === "RESOLVED"
                          ? "bg-blue-50 text-blue-700 border border-blue-150"
                          : "bg-gray-100 text-gray-600"
                      }`}>
                        {tc.status}
                      </span>
                      <span className="text-[8px] text-gray-400 font-mono">{tc.time}</span>
                    </div>
                    <h4 className="text-[11px] font-bold text-gray-800 truncate">{tc.subject}</h4>
                    <p className="text-[9px] text-gray-400 mt-0.5 truncate">{tc.lastMessage}</p>
                  </div>
                );
              })}
            </div>

            <div className="p-3 border-t border-gray-50 text-[9px] text-gray-400 font-mono text-center flex items-center justify-center gap-1 bg-gray-50/50">
              <Lock size={9} />
              <span>TLS ENCRYPTED DM CHANNEL</span>
            </div>
          </div>

          {/* Ticket Messages conversation detail canvas */}
          <div className="flex-1 flex flex-col h-full bg-gray-50">
            {/* Admin Header */}
            <div className="bg-white border-b border-gray-150 p-4 shrink-0 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-red-600 text-white flex items-center justify-center select-none font-bold text-xs shadow-xs">
                  🛡️
                </div>
                <div>
                  <h3 className="text-xs font-bold text-gray-900 leading-none">Admin Support</h3>
                  <p className="text-[9px] text-green-600 mt-1 font-sans flex items-center gap-1 font-bold">
                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
                    SYSTEM ONLINE • REPLIES IN 5M
                  </p>
                </div>
              </div>
              <span className="text-[10px] bg-gray-100 text-gray-500 font-bold font-mono px-2 py-0.5 rounded-full">
                {selectedTicket.category} Ticket
              </span>
            </div>

            {/* Conversation Messages Grid */}
            <div className="grow p-4 overflow-y-auto space-y-3 flex flex-col font-sans">
              <div className="text-center my-2 select-none">
                <span className="text-[9px] bg-gray-200/50 text-gray-500 py-1 px-3 rounded-full font-mono">
                  Ticket initiated on database references
                </span>
              </div>

              {selectedTicket.messages.map((m) => {
                const isAdmin = m.sender === "admin";
                return (
                  <div
                    key={m.id}
                    className={`flex gap-2.5 max-w-[85%] ${isAdmin ? "self-start" : "self-end flex-row-reverse"}`}
                  >
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs shrink-0 select-none ${
                      isAdmin ? "bg-red-600 text-white" : "bg-gray-300 text-gray-700"
                    }`}>
                      {isAdmin ? "🛡️" : "👤"}
                    </div>

                    <div>
                      <div className={`rounded-xl p-3 text-xs shadow-3xs ${
                        isAdmin 
                          ? "bg-white text-gray-800 rounded-tl-none border border-gray-200" 
                          : "bg-red-600 text-white rounded-tr-none"
                      }`}>
                        <p className="leading-relaxed whitespace-pre-wrap">{m.text}</p>
                        <span className={`text-[8px] font-mono mt-1.5 block text-right ${
                          isAdmin ? "text-gray-400" : "text-red-100"
                        }`}>
                          {m.time}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={ticketEndRef} />
            </div>

            {/* Input reply form */}
            <div className="p-3 bg-white border-t border-gray-150 shrink-0">
              {selectedTicket.status === "CLOSED" ? (
                <div className="bg-gray-100 border border-gray-200 text-gray-500 rounded-xl p-3.5 text-center text-[10px] font-semibold italic flex items-center justify-center gap-2">
                  <Lock size={12} />
                  <span>This thread has been resolved and closed from further messaging logs.</span>
                </div>
              ) : user ? (
                <form onSubmit={handleSendTicketMessage} className="flex gap-2">
                  <input
                    id="ticket-msg-input"
                    type="text"
                    required
                    placeholder="Enter support query or message to administrator..."
                    value={newDmText}
                    onChange={(e) => setNewDmText(e.target.value)}
                    className="grow bg-gray-50 hover:bg-gray-100 focus:bg-white text-xs px-4.5 py-3 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-1 focus:ring-red-500 placeholder-gray-400 text-gray-900 font-sans"
                  />
                  <button
                    id="ticket-send-btn"
                    type="submit"
                    className="px-4.5 bg-red-600 hover:bg-red-700 text-white rounded-xl shadow-md transition-transform active:scale-95 text-xs font-bold shrink-0 flex items-center gap-1 cursor-pointer"
                  >
                    <span>Reply</span>
                    <Send size={11} />
                  </button>
                </form>
              ) : (
                <div className="bg-amber-50 rounded-xl p-3 text-[11px] text-amber-800 border border-amber-100 font-sans text-center">
                  Login in Profile tab to reply to this DM thread!
                </div>
              )}
            </div>

          </div>

        </div>
      )}

    </div>
  );
}
