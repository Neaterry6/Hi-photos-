import React, { useState } from "react";
import { Bot, MessageCircle, Send, Sparkles, UserPlus, X } from "lucide-react";
import { db, doc, setDoc } from "../supabase";
import { UserProfile, Tab } from "../types";
import { realtimeSocket } from "../utils/realtimeSocket";
import { safeStorage } from "../utils/browserStorage";

interface AssistantMessage {
  id: string;
  role: "assistant" | "user";
  text: string;
}

interface FloatingAppAssistantProps {
  user: UserProfile | null;
  currentTheme: "white" | "dark" | "warm" | "ocean" | "forest" | "sunset" | "candy" | "midnight" | "royal";
  onNavigate: (tab: Tab) => void;
  onOpenAuth: () => void;
}

const getAssistantGuestId = () => {
  const existing = safeStorage.getItem("hi_photo_assistant_guest_id");
  if (existing) return existing;
  const next = `assistant_guest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  safeStorage.setItem("hi_photo_assistant_guest_id", next);
  return next;
};

export default function FloatingAppAssistant({ user, currentTheme, onNavigate, onOpenAuth }: FloatingAppAssistantProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi! I’m the Hi Photos assistant. I can explain the app, help you sign up, open app tools, or send a report to the admin."
    }
  ]);
  const isDark = currentTheme === "dark";

  const addAssistantMessage = (text: string) => {
    setMessages(prev => [...prev, { id: `assistant_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, role: "assistant", text }]);
  };

  const sendReportToAdmin = async (text: string) => {
    const threadId = user?.id || getAssistantGuestId();
    const message = {
      id: `support_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      threadId,
      senderId: user?.id || threadId,
      senderName: user?.username || user?.displayName || "Assistant guest",
      senderAvatar: user?.photoURL || "",
      senderRole: "user",
      text: `Assistant report/request: ${text}`,
      createdAt: new Date().toISOString(),
      status: "open"
    };
    realtimeSocket.emit("support:send", message);
    await setDoc(doc(db, "support_messages", message.id), message).catch((err) => {
      console.warn("Assistant report saved realtime/local because database write failed:", err);
    });
  };

  const respondToUser = async (text: string) => {
    const lower = text.toLowerCase();
    const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);

    if (lower.includes("report") || lower.includes("problem") || lower.includes("abuse") || lower.includes("bug")) {
      await sendReportToAdmin(text);
      addAssistantMessage("I sent your report to the Hi Photos admin inbox. You can also open Settings → Help center for live chat with the admin.");
      return;
    }

    if (lower.includes("sign") || lower.includes("account") || emailMatch) {
      if (emailMatch) await sendReportToAdmin(`Signup help requested for ${emailMatch[0]}. Message: ${text}`);
      onOpenAuth();
      addAssistantMessage(emailMatch
        ? `I found ${emailMatch[0]} and opened the signup/login panel. Choose Sign up, add your password, and the admin can see your signup help request if you need support.`
        : "I opened the signup/login panel. Choose Sign up to create a Hi Photos account, then complete your profile username, date of birth, gender, and location.");
      return;
    }

    if (lower.includes("create") || lower.includes("post") || lower.includes("upload")) {
      onNavigate(Tab.CREATE);
      addAssistantMessage("I opened Create. From there you can upload photos, videos, audio, or text posts and share them to the feed.");
      return;
    }

    if (lower.includes("profile")) {
      onNavigate(Tab.PROFILE);
      addAssistantMessage("I opened your profile. You can view posts, followers, profile links, and edit your account from Settings.");
      return;
    }

    if (lower.includes("message") || lower.includes("dm") || lower.includes("chat")) {
      onNavigate(Tab.CHATROOM);
      addAssistantMessage("I opened DMs and community chat. You can message creators and share posts directly.");
      return;
    }

    if (lower.includes("setting") || lower.includes("help") || lower.includes("privacy") || lower.includes("terms")) {
      onNavigate(Tab.SETTINGS);
      addAssistantMessage("I opened Settings. The Support section now has Hi Photos Help center, Terms of service, and Privacy policy pages inside the app.");
      return;
    }

    if (lower.includes("admin")) {
      onNavigate(Tab.ADMIN_DASHBOARD);
      addAssistantMessage("If your account has admin access, the Admin Dashboard opens with users, app stats, health checks, growth tools, and support replies.");
      return;
    }

    addAssistantMessage("Hi Photos lets you discover visual inspiration, create posts, save boards, chat with creators, use Pina AI, manage privacy/settings, and contact admins through Help center. Ask me to open Create, Profile, DMs, Settings, or report a problem.");
  };

  const send = async () => {
    const text = draft.trim();
    if (!text) return;
    setMessages(prev => [...prev, { id: `user_${Date.now()}`, role: "user", text }]);
    setDraft("");
    await respondToUser(text);
  };

  return (
    <div className="fixed bottom-20 right-4 z-90 sm:bottom-5">
      {open && (
        <div className={`mb-3 w-[calc(100vw-2rem)] max-w-sm rounded-3xl border shadow-2xl overflow-hidden ${isDark ? "bg-black border-neutral-800 text-white" : "bg-white border-gray-150 text-gray-900"}`}>
          <div className="px-4 py-3 bg-linear-to-r from-blue-600 to-purple-600 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"><Bot size={17} /></span>
              <div>
                <p className="text-xs font-black">Hi Photos Assistant</p>
                <p className="text-[9px] text-white/75">App guide, signup help, reports</p>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer" aria-label="Close assistant chat">
              <X size={15} />
            </button>
          </div>

          <div className="p-3 max-h-80 overflow-y-auto space-y-2">
            {messages.map((message) => (
              <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[84%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${message.role === "user" ? "bg-blue-600 text-white" : isDark ? "bg-neutral-900" : "bg-gray-100"}`}>
                  {message.text}
                </div>
              </div>
            ))}
          </div>

          <div className={`p-3 border-t ${isDark ? "border-neutral-850" : "border-gray-100"}`}>
            <div className="flex gap-2 mb-2 overflow-x-auto pb-1">
              <button onClick={() => { onOpenAuth(); addAssistantMessage("I opened signup/login for you."); }} className="shrink-0 px-3 py-1.5 rounded-full bg-emerald-500/10 text-emerald-600 text-[10px] font-bold inline-flex items-center gap-1"><UserPlus size={12} /> Signup</button>
              <button onClick={() => { onNavigate(Tab.CREATE); addAssistantMessage("Create is open."); }} className="shrink-0 px-3 py-1.5 rounded-full bg-blue-500/10 text-blue-600 text-[10px] font-bold">Create post</button>
              <button onClick={() => { onNavigate(Tab.SETTINGS); addAssistantMessage("Settings is open. Tap Help center for live support."); }} className="shrink-0 px-3 py-1.5 rounded-full bg-purple-500/10 text-purple-600 text-[10px] font-bold">Help</button>
            </div>
            <div className="flex gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") void send(); }}
                placeholder="Ask about Hi Photos..."
                className={`flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-hidden focus:ring-1 focus:ring-blue-500 ${isDark ? "bg-neutral-900 border-neutral-800 text-white" : "bg-gray-50 border-gray-150"}`}
              />
              <button onClick={send} className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center cursor-pointer"><Send size={14} /></button>
            </div>
          </div>
        </div>
      )}

      <button
        onClick={() => setOpen(prev => !prev)}
        className="w-14 h-14 rounded-full bg-linear-to-br from-blue-600 via-purple-600 to-pink-500 text-white shadow-2xl shadow-blue-900/25 flex items-center justify-center cursor-pointer hover:scale-105 active:scale-95 transition-transform border-2 border-white/70"
        aria-label="Open Hi Photos assistant"
        title="Hi Photos Assistant"
      >
        {open ? <X size={22} /> : <Sparkles size={23} />}
      </button>
    </div>
  );
}
