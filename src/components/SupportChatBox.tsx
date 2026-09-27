import React, { useEffect, useMemo, useState } from "react";
import { MessageCircle, RefreshCw, Send, ShieldCheck, UserCircle } from "lucide-react";
import { safeStorage } from "../utils/browserStorage";
import { collection, db, doc, onSnapshot, orderBy, query, setDoc, where } from "../firebase_auth";
import { UserProfile } from "../types";
import { realtimeSocket } from "../utils/realtimeSocket";

export interface SupportMessage {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  senderRole: "user" | "admin" | "bot";
  text: string;
  createdAt: string;
  status?: "open" | "answered";
}

interface SupportChatBoxProps {
  user: UserProfile | null;
  currentTheme: "white" | "dark" | "warm" | "ocean" | "forest" | "sunset" | "candy" | "midnight" | "royal";
  adminMode?: boolean;
  compact?: boolean;
  title?: string;
}

const SUPPORT_TABLE = "support_messages";

const getGuestThreadId = () => {
  const existing = safeStorage.getItem("hi_photo_guest_support_id");
  if (existing) return existing;
  const next = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  safeStorage.setItem("hi_photo_guest_support_id", next);
  return next;
};

const sortMessagesAsc = (items: SupportMessage[]) => (
  [...items].sort((a, b) => (a.createdAt || "").localeCompare(b.createdAt || ""))
);

export default function SupportChatBox({ user, currentTheme, adminMode = false, compact = false, title }: SupportChatBoxProps) {
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const isDark = currentTheme === "dark";
  const userThreadId = user?.id || getGuestThreadId();

  useEffect(() => {
    realtimeSocket.connect();
    if (!adminMode) realtimeSocket.emit("join:support", { threadId: userThreadId });
    if (adminMode) realtimeSocket.emit("join:support-admin", {});

    const offSupportMessage = realtimeSocket.on("support:message", (message: SupportMessage) => {
      if (!message?.id) return;
      if (!adminMode && message.threadId !== userThreadId) return;
      setMessages(prev => [message, ...prev.filter(item => item.id !== message.id)]);
    });

    return () => offSupportMessage();
  }, [adminMode, userThreadId]);

  useEffect(() => {
    const supportQuery = adminMode
      ? query(collection(db, SUPPORT_TABLE), orderBy("createdAt", "desc"))
      : query(collection(db, SUPPORT_TABLE), where("threadId", "==", userThreadId), orderBy("createdAt", "desc"));

    const unsubscribe = onSnapshot(supportQuery, (snapshot) => {
      const next: SupportMessage[] = [];
      snapshot.forEach((docSnap) => next.push({ id: docSnap.id, ...(docSnap.data() as SupportMessage) }));
      setMessages(next);
      if (adminMode && !selectedThreadId && next.length > 0) setSelectedThreadId(next[0].threadId);
    }, (err) => console.warn("Support chat listener offline:", err));

    return () => unsubscribe();
  }, [adminMode, selectedThreadId, userThreadId]);

  const threads = useMemo(() => {
    const grouped = new Map<string, SupportMessage[]>();
    messages.forEach((message) => {
      const list = grouped.get(message.threadId) || [];
      list.push(message);
      grouped.set(message.threadId, list);
    });
    return [...grouped.entries()].map(([threadId, threadMessages]) => {
      const sorted = sortMessagesAsc(threadMessages);
      const latest = sorted[sorted.length - 1];
      const firstUserMessage = sorted.find(item => item.senderRole === "user") || latest;
      return { threadId, messages: sorted, latest, firstUserMessage };
    }).sort((a, b) => (b.latest?.createdAt || "").localeCompare(a.latest?.createdAt || ""));
  }, [messages]);

  const activeThreadId = adminMode ? (selectedThreadId || threads[0]?.threadId || "") : userThreadId;
  const activeMessages = sortMessagesAsc(messages.filter(message => message.threadId === activeThreadId));

  const sendMessage = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    const message: SupportMessage = {
      id: `support_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      threadId: activeThreadId || userThreadId,
      senderId: adminMode ? (user?.id || "admin") : (user?.id || userThreadId),
      senderName: adminMode ? (user?.displayName || "Hi Photos Admin") : (user?.username || user?.displayName || "Guest user"),
      senderAvatar: user?.photoURL,
      senderRole: adminMode ? "admin" : "user",
      text,
      createdAt: new Date().toISOString(),
      status: adminMode ? "answered" : "open"
    };

    setMessages(prev => [message, ...prev.filter(item => item.id !== message.id)]);
    setDraft("");
    realtimeSocket.emit("support:send", message);
    try {
      await setDoc(doc(db, SUPPORT_TABLE, message.id), message);
    } catch (err) {
      console.warn("Support message saved locally/realtime because database write failed:", err);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className={`rounded-2xl border overflow-hidden ${isDark ? "bg-black border-neutral-800 text-white" : "bg-white border-gray-150 text-gray-900"}`}>
      <div className={`px-4 py-3 border-b flex items-center justify-between gap-3 ${isDark ? "border-neutral-850" : "border-gray-100"}`}>
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center">
            {adminMode ? <ShieldCheck size={16} /> : <MessageCircle size={16} />}
          </span>
          <div>
            <h3 className="text-xs font-black">{title || (adminMode ? "Admin support inbox" : "Live help chat")}</h3>
            <p className="text-[10px] text-gray-400">{adminMode ? `${threads.length} user conversation${threads.length === 1 ? "" : "s"}` : "Message the Hi Photos admin team"}</p>
          </div>
        </div>
        <span className="text-[8px] font-black uppercase rounded-full px-2 py-1 bg-emerald-500/10 text-emerald-500">Live</span>
      </div>

      <div className={`grid ${adminMode ? "grid-cols-1 md:grid-cols-[180px_1fr]" : "grid-cols-1"} ${compact ? "min-h-[320px]" : "min-h-[420px]"}`}>
        {adminMode && (
          <div className={`border-r max-h-[420px] overflow-y-auto ${isDark ? "border-neutral-850" : "border-gray-100"}`}>
            {threads.length === 0 ? (
              <p className="p-4 text-[11px] text-gray-400">No user support messages yet.</p>
            ) : threads.map((thread) => (
              <button
                key={thread.threadId}
                onClick={() => setSelectedThreadId(thread.threadId)}
                className={`w-full text-left p-3 border-b transition-colors ${isDark ? "border-neutral-850 hover:bg-neutral-900" : "border-gray-100 hover:bg-gray-50"} ${activeThreadId === thread.threadId ? "bg-blue-500/10" : ""}`}
              >
                <p className="text-[11px] font-bold truncate">{thread.firstUserMessage?.senderName || "Support user"}</p>
                <p className="text-[9px] text-gray-400 truncate mt-0.5">{thread.latest?.text || "Open conversation"}</p>
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col min-h-[320px]">
          <div className="flex-1 p-3 space-y-2 overflow-y-auto max-h-[420px]">
            {activeMessages.length === 0 ? (
              <div className="h-full min-h-[230px] flex flex-col items-center justify-center text-center text-gray-400 px-5">
                <UserCircle size={34} className="mb-2 opacity-70" />
                <p className="text-xs font-bold">Start a support conversation</p>
                <p className="text-[10px] mt-1">Ask for account help, report a problem, or request admin support.</p>
              </div>
            ) : activeMessages.map((message) => {
              const own = adminMode ? message.senderRole === "admin" : message.senderId === (user?.id || userThreadId);
              return (
                <div key={message.id} className={`flex ${own ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[82%] rounded-2xl px-3 py-2 ${own ? "bg-blue-600 text-white" : isDark ? "bg-neutral-900 text-white" : "bg-gray-100 text-gray-900"}`}>
                    <p className="text-[9px] font-black opacity-70 mb-1">{message.senderRole === "admin" ? "Admin" : message.senderName}</p>
                    <p className="text-xs leading-relaxed whitespace-pre-wrap">{message.text}</p>
                    <p className="text-[8px] opacity-60 mt-1">{message.createdAt ? new Date(message.createdAt).toLocaleString() : "Now"}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className={`p-3 border-t ${isDark ? "border-neutral-850" : "border-gray-100"}`}>
            <div className="flex items-end gap-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={adminMode ? "Reply as admin..." : "Type your message for the admin..."}
                className={`flex-1 min-h-10 max-h-24 resize-none rounded-xl border px-3 py-2 text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 ${isDark ? "bg-neutral-900 border-neutral-800 text-white" : "bg-gray-50 border-gray-150 text-gray-900"}`}
              />
              <button
                onClick={sendMessage}
                disabled={!draft.trim() || sending || (adminMode && !activeThreadId)}
                className="h-10 w-10 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-blue-900 text-white flex items-center justify-center cursor-pointer"
                title="Send support message"
              >
                {sending ? <RefreshCw size={14} className="animate-spin" /> : <Send size={14} />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
