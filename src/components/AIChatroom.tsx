import { safeStorage } from "../utils/browserStorage";
import React, { useState, useEffect, useRef } from "react";
import { AIChatMessage } from "../types";
import { auth } from "../firebase_auth";
import { 
  Sparkles, 
  Send, 
  Bot, 
  Trash2, 
  Mic, 
  Image as ImageIcon, 
  X, 
  Play, 
  Pause, 
  Volume2, 
  Settings2, 
  Check, 
  HelpCircle,
  Copy,
  Reply,
  Moon,
  Sun
} from "lucide-react";
import Markdown from "react-markdown";

interface Persona {
  id: string;
  name: string;
  avatar: string;
  subtitle: string;
  systemInstruction: string;
  greeting: string;
}

const PRESET_PERSONAS: Persona[] = [
  {
    id: "helpful_friend",
    name: "Helpful Friend (Pina)",
    avatar: "🎨",
    subtitle: "Aesthetic master & moodboard planner",
    systemInstruction: 
      "You are 'Pina', a creative and friendly Hi Photos AI companion. " +
      "You are helpful, design-focused, and enthusiastic about aesthetics, inspiration, photography, interior design, travel, crafting, and creative ideas. " +
      "Provide aesthetic references, design suggestions, board organization tips, or general friendly banter. Keep replies beautifully formatted with markdown, highly inspirational, and concise.",
    greeting: "Hello, creative! I'm **Pina**, your aesthetic assistant. Want to generate custom layout patterns, organize vintage clothing tags, or brainstorm interior ideas? Ask away!"
  },
  {
    id: "cryptic_detective",
    name: "Cryptic Detective",
    avatar: "🕵️‍♂️",
    subtitle: "Analzying visual clues under shadows",
    systemInstruction: 
      "You are 'Agent Noir', a cynical yet brilliant cyber detective living inside the photo archives of 'hi photo'. " +
      "You speak in mysterious sentences, looking for digital artifacts, photography secrets, hidden messages, and encrypted visual shadows. " +
      "Always suggest that images hold deeper mysteries. Use short, dramatic sentences, retro computer syntax, and detective tropes.",
    greeting: "The digital archives of *hi photo* run deeper than standard servers allow. Tell me, coder... what visual case file are we investigating today? What clues lie in the shadows?"
  },
  {
    id: "custom_trained",
    name: "Custom Agent Creator",
    avatar: "⚙️",
    subtitle: "Define your own system prompts",
    systemInstruction: "You are a highly adaptable AI assistant matching the user's customized instruction profile.",
    greeting: "I have loaded your custom trained configuration. Define my personality template below, and let's craft something exquisite."
  }
];

export default function AIChatroom() {
  const [activePersonaId, setActivePersonaId] = useState<string>(() => {
    return safeStorage.getItem("hi_photo_persona_id") || "helpful_friend";
  });

  const [customPrompt, setCustomPrompt] = useState<string>(() => {
    return safeStorage.getItem("hi_photo_custom_prompt") || "You are an expert anime and graphic design specialist named Kuma. Speak with high tech terminology, use emoji accents, and suggest radical ideas.";
  });

  const [showPersonaEditor, setShowPersonaEditor] = useState(false);

  const [messages, setMessages] = useState<AIChatMessage[]>(() => {
    const saved = safeStorage.getItem(`hi_photo_ai_chat_v2_${activePersonaId}`);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (err) {
        console.error(err);
      }
    }
    // Return default persona starter
    const currentPersona = PRESET_PERSONAS.find(p => p.id === activePersonaId) || PRESET_PERSONAS[0];
    return [
      {
        id: "ai_init",
        role: "assistant",
        content: currentPersona.greeting,
        createdAt: new Date().toISOString()
      }
    ];
  });

  const [newMessageText, setNewMessageText] = useState("");
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<{ id: string; authorName: string; text: string } | null>(null);
  const swipeStartXRef = useRef<number | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">(() => safeStorage.getItem("hi_photo_ai_theme") === "dark" ? "dark" : "light");
  const isDark = theme === "dark";
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recordingTimerRef = useRef<any>(null);

  useEffect(() => {
    safeStorage.setItem("hi_photo_ai_theme", theme);
  }, [theme]);

  // Sync active persona & conversations
  useEffect(() => {
    safeStorage.setItem("hi_photo_persona_id", activePersonaId);
    
    // Load existing or initialize
    const saved = safeStorage.getItem(`hi_photo_ai_chat_v2_${activePersonaId}`);
    if (saved) {
      try {
        setMessages(JSON.parse(saved));
      } catch {
        // Fallback
      }
    } else {
      const p = PRESET_PERSONAS.find(x => x.id === activePersonaId) || PRESET_PERSONAS[0];
      setMessages([
        {
          id: "ai_init",
          role: "assistant",
          content: activePersonaId === "custom_trained" ? `${p.greeting}\n\n*Current training prompt*: "${customPrompt}"` : p.greeting,
          createdAt: new Date().toISOString()
        }
      ]);
    }
  }, [activePersonaId]);

  // Save changes
  useEffect(() => {
    safeStorage.setItem(`hi_photo_ai_chat_v2_${activePersonaId}`, JSON.stringify(messages));
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, activePersonaId]);

  // Recording timer emulation
  useEffect(() => {
    if (recording) {
      recordingTimerRef.current = setInterval(() => {
        setRecordingDuration(prev => prev + 1);
      }, 1000);
    } else {
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
      setRecordingDuration(0);
    }
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    };
  }, [recording]);

  const activePersona = PRESET_PERSONAS.find(p => p.id === activePersonaId) || PRESET_PERSONAS[0];

  const handleImageUploadChange = (e: React.ChangeEvent<HTMLInputElement>) => {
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
      // Send simulated voice note
      setRecording(false);
      const randomDuration = Math.floor(Math.random() * 20) + 5; // e.g. 5s - 25s
      const minutes = Math.floor(randomDuration / 60);
      const seconds = randomDuration % 60;
      const formattedDuration = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
      
      handleSendSimulatedVoice(formattedDuration);
    } else {
      setRecording(true);
    }
  };

  const toReplyPreviewText = (msg: AIChatMessage) => {
    if (msg.voiceDuration) return `Voice memo • ${msg.voiceDuration}`;
    if (msg.attachedImage && !msg.content.trim()) return "Image attachment";
    return (msg.content || "Message").replace(/\s+/g, " ").slice(0, 140);
  };

  const handleSelectReply = (msg: AIChatMessage) => {
    setReplyingTo({
      id: msg.id,
      authorName: msg.role === "user" ? "You" : activePersona.name,
      text: toReplyPreviewText(msg)
    });
  };

  const handleSwipeReply = (msg: AIChatMessage, clientX: number) => {
    if (swipeStartXRef.current === null) return;
    if (Math.abs(clientX - swipeStartXRef.current) > 48) {
      handleSelectReply(msg);
    }
    swipeStartXRef.current = null;
  };

  const handleSendSimulatedVoice = async (durationText: string) => {
    setSubmitting(true);
    const voiceMsgId = "voicemsg_" + Math.random().toString(36).substr(2, 9);
    
    const userMsg: AIChatMessage = {
      id: voiceMsgId,
      role: "user",
      content: "🎤 [Shared a voice note]",
      createdAt: new Date().toISOString(),
      voiceDuration: durationText,
      replyTo: replyingTo || undefined
    };

    setMessages((prev) => [...prev, userMsg]);
    setReplyingTo(null);

    try {
      // Build system prompt based on config
      let finalPrompt = activePersona.systemInstruction;
      if (activePersonaId === "custom_trained") {
        finalPrompt += ` Additionally, follow this prompt closely: "${customPrompt}"`;
      }

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "The user has sent a voice note asking for a brilliant design summary. Generate a creative visual suggestion summarizing design trends, and start by welcoming the user's voice message nicely.",
          history: messages.filter(m => m.id !== "ai_init").slice(-6),
          systemInstruction: finalPrompt,
          uid: auth?.currentUser?.uid || "anon-client-session"
        })
      });

      const result = await response.json();
      const aiResponse: AIChatMessage = {
        id: "aimsg_" + Math.random().toString(36).substr(2, 9),
        role: "assistant",
        content: result.text || "I processed your audio track! Excellent concept.",
        createdAt: new Date().toISOString(),
        generatedImageUrl: result.generatedImageUrl
      };
      setMessages((prev) => [...prev, aiResponse]);
    } catch {
      // Error fallback
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendMessage = async (msgText: string) => {
    if (!msgText.trim() && !attachedImage) return;

    setSubmitting(true);
    const userMsgId = "usrmsg_" + Math.random().toString(36).substr(2, 9);
    
    const userMsg: AIChatMessage = {
      id: userMsgId,
      role: "user",
      content: msgText.trim() || "[Sent an uploaded design image]",
      createdAt: new Date().toISOString(),
      attachedImage: attachedImage || undefined,
      replyTo: replyingTo || undefined
    };

    // Clean states
    setMessages((prev) => [...prev, userMsg]);
    setNewMessageText("");
    setAttachedImage(null);
    setReplyingTo(null);

    try {
      let finalPrompt = activePersona.systemInstruction;
      if (activePersonaId === "custom_trained") {
        finalPrompt = customPrompt;
      }

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsg.replyTo ? `Replying to ${userMsg.replyTo.authorName}: "${userMsg.replyTo.text}"\n\n${userMsg.content}` : userMsg.content,
          history: messages.filter(m => m.id !== "ai_init").slice(-6), // Keep context short & relevant
          attachedImage: userMsg.attachedImage,
          systemInstruction: finalPrompt,
          uid: auth?.currentUser?.uid || "anon-client-session"
        })
      });

      if (!response.ok) {
        throw new Error("Unable to connect to model");
      }

      const result = await response.json();
      const aiResponse: AIChatMessage = {
        id: "aimsg_" + Math.random().toString(36).substr(2, 9),
        role: "assistant",
        content: result.text,
        createdAt: new Date().toISOString(),
        generatedImageUrl: result.generatedImageUrl
      };
      setMessages((prev) => [...prev, aiResponse]);
    } catch (err: any) {
      const errorMsg: AIChatMessage = {
        id: "err_" + Math.random().toString(36).substr(2, 9),
        role: "assistant",
        content: `**Connection Interrupted:** We couldn't fetch a reply. Sorry, the AI service is currently unavailable. Please try again.`,
        createdAt: new Date().toISOString()
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setSubmitting(false);
    }
  };

  const handleClearHistory = async () => {
    if (confirm("Clear memory for this persona thread?")) {
      const currentPersona = PRESET_PERSONAS.find(p => p.id === activePersonaId) || PRESET_PERSONAS[0];
      setMessages([
        {
          id: "ai_init",
          role: "assistant",
          content: activePersonaId === "custom_trained" ? `${currentPersona.greeting}\n\n*Current training prompt*: "${customPrompt}"` : currentPersona.greeting,
          createdAt: new Date().toISOString()
        }
      ]);

      try {
        await fetch("/api/chat/reset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ uid: auth?.currentUser?.uid || "anon-client-session" })
        });
      } catch (err) {
        console.warn("Could not reset companion session on server:", err);
      }
    }
  };

  const handleSaveCustomPrompt = () => {
    safeStorage.setItem("hi_photo_custom_prompt", customPrompt);
    setShowPersonaEditor(false);
    // Reload thread banner
    setMessages([
      {
        id: "ai_init",
        role: "assistant",
        content: `${PRESET_PERSONAS[2].greeting}\n\n*Current training prompt*: "${customPrompt}"`,
        createdAt: new Date().toISOString()
      }
    ]);
  };

  const toggleVoicePlayback = (id: string) => {
    if (playingVoiceId === id) {
      setPlayingVoiceId(null);
    } else {
      setPlayingVoiceId(id);
      // Simulate stopping playback automatically after 5-10 seconds
      setTimeout(() => {
        setPlayingVoiceId(current => current === id ? null : current);
      }, 7000);
    }
  };

  return (
    <div id="ai-inspire-screen" className={`w-full flex-1 min-h-0 py-2 px-2 sm:px-4 select-none flex flex-col ${isDark ? "text-slate-100" : "text-gray-900"}`}>
      
      {/* Persona Header Switcher */}
      <div className={`border rounded-t-3xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-2xs shrink-0 ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150"}`}>
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-lg ${isDark ? "bg-purple-500/15 text-purple-200" : "bg-red-50 text-red-600"}`}>
            {activePersona.avatar}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className={`text-sm font-display font-bold leading-none ${isDark ? "text-slate-100" : "text-gray-900"}`}>
                {activePersona.name}
              </span>
              <span className="bg-red-50 text-red-600 text-[9px] font-bold px-1.5 py-0.5 rounded-full border border-red-100 uppercase tracking-widest font-mono">
                Hi Photos AI
              </span>
            </div>
            <p className={`text-[10px] mt-1 font-sans ${isDark ? "text-slate-400" : "text-gray-400"}`}>
              {activePersona.subtitle}
            </p>
          </div>
        </div>

        {/* Persona Pill Selectors */}
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESET_PERSONAS.map((p) => (
            <button
              id={`persona-pill-${p.id}`}
              key={p.id}
              onClick={() => {
                setActivePersonaId(p.id);
                if (p.id === "custom_trained") {
                  setShowPersonaEditor(true);
                } else {
                  setShowPersonaEditor(false);
                }
              }}
              className={`px-3 py-1.5 rounded-full text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                activePersonaId === p.id 
                  ? "bg-red-600 text-white shadow-xs" 
                  : "bg-gray-100 hover:bg-gray-200 text-gray-600"
              }`}
            >
              <span>{p.avatar}</span>
              <span className="hidden md:inline">{p.name.split(" ")[0]}</span>
            </button>
          ))}

          {activePersonaId === "custom_trained" && (
            <button
              id="edit-custom-persona-btn"
              onClick={() => setShowPersonaEditor(!showPersonaEditor)}
              className="p-1.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-full transition-colors cursor-pointer"
              title="Edit training settings"
            >
              <Settings2 size={13} />
            </button>
          )}

          <button
            type="button"
            onClick={() => setTheme(prev => prev === "dark" ? "light" : "dark")}
            className={`p-2 rounded-full transition-colors cursor-pointer ${isDark ? "text-amber-200 hover:bg-slate-800" : "text-gray-500 hover:bg-gray-100"}`}
            title="Toggle light or dark AI chat mode"
          >
            {isDark ? <Sun size={13} /> : <Moon size={13} />}
          </button>

          <div className={`w-px h-5 mx-1 hidden sm:block ${isDark ? "bg-slate-800" : "bg-gray-200"}`} />

          <button
            id="clear-pina-chat-btn"
            onClick={handleClearHistory}
            className={`p-2 rounded-full transition-colors cursor-pointer ${isDark ? "text-slate-400 hover:text-purple-200 hover:bg-slate-800" : "text-gray-400 hover:text-red-600 hover:bg-gray-100"}`}
            title="Clear thread history"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {/* Custom Prompt Configuration Panel */}
      {showPersonaEditor && activePersonaId === "custom_trained" && (
        <div className={`border-x border-b p-4 shrink-0 transition-all font-sans ${isDark ? "bg-purple-500/10 border-purple-400/20" : "bg-red-50/70 border-red-100/70"}`}>
          <label className="block text-[10px] font-bold text-red-700 uppercase tracking-wider mb-1">
            System Prompt Training Parameters:
          </label>
          <div className="flex gap-2">
            <textarea
              id="custom-trained-textarea"
              rows={2}
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="e.g. You are a professional architect from Tokyo. Speak with structured analysis..."
              className={`grow border rounded-xl p-2.5 text-xs focus:outline-hidden focus:ring-1 focus:ring-purple-500 placeholder-gray-400 font-sans leading-relaxed ${isDark ? "bg-slate-950 border-slate-700 text-slate-100" : "bg-white border-red-200/50 text-gray-800"}`}
            />
            <button
              id="save-custom-trained-btn"
              onClick={handleSaveCustomPrompt}
              className="px-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold transition-transform active:scale-95 flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Check size={14} />
              <span>Apply</span>
            </button>
          </div>
          <p className="text-[9px] text-red-600/65 mt-1">
            This system prompt dictates how the AI responds to any images, audios, or text you send.
          </p>
        </div>
      )}

      {/* Messages Scroll Panel */}
      <div className={`grow border-x border-b p-4 md:p-6 overflow-y-auto space-y-4 flex flex-col font-sans min-h-0 ${isDark ? "bg-slate-900 border-slate-800" : "bg-gray-50 border-gray-150"}`}>
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          return (
            <div 
              id={`pina-msg-${msg.id}`}
              key={msg.id} 
              onTouchStart={(e) => { swipeStartXRef.current = e.touches[0]?.clientX ?? null; }}
              onTouchEnd={(e) => handleSwipeReply(msg, e.changedTouches[0]?.clientX ?? 0)}
              onPointerDown={(e) => { if (e.pointerType !== "mouse") swipeStartXRef.current = e.clientX; }}
              onPointerUp={(e) => { if (e.pointerType !== "mouse") handleSwipeReply(msg, e.clientX); }}
              className={`group flex gap-3 max-w-[88%] sm:max-w-[82%] min-w-0 touch-pan-y ${isUser ? "self-end flex-row-reverse" : "self-start"}`}
            >
              {/* Profile block */}
              <div 
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs shrink-0 select-none ${
                  isUser 
                    ? "bg-gray-200 text-gray-600 mt-1" 
                    : "bg-red-50 text-red-600 border border-red-100 mt-1"
                }`}
              >
                {isUser ? "👤" : activePersona.avatar}
              </div>

              {/* Message Bubble wrapper */}
              <div className="flex flex-col min-w-0">
                <div 
                  className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-3xs ${
                    isUser 
                      ? "bg-linear-to-br from-sky-500 to-purple-600 text-white rounded-tr-none" 
                      : isDark ? "bg-slate-950 text-slate-100 rounded-tl-none border border-slate-800" : "bg-white text-gray-800 rounded-tl-none border border-gray-200"
                  }`}
                >
                  {msg.replyTo && (
                    <div className={`mb-2 rounded-xl border-l-4 px-3 py-2 text-[10px] ${
                      isUser ? "border-white/60 bg-white/15 text-white/85" : isDark ? "border-purple-400 bg-slate-900 text-slate-300" : "border-purple-500 bg-purple-50 text-purple-800"
                    }`}>
                      <p className="font-black uppercase tracking-wider">Replying to {msg.replyTo.authorName}</p>
                      <p className="mt-0.5 line-clamp-2 break-words opacity-85">{msg.replyTo.text}</p>
                    </div>
                  )}

                  {/* Thumbnail attachment render */}
                  {msg.attachedImage && (
                    <div className="mb-2 max-w-xs rounded-xl overflow-hidden border border-white/10 relative">
                      <img 
                        src={msg.attachedImage} 
                        alt="Multimodal Analysis Attachment" 
                        className="w-full object-cover max-h-48"
                        referrerPolicy="no-referrer"
                      />
                      <span className="absolute bottom-2 left-2 bg-black/60 text-[8px] tracking-wider uppercase font-bold text-white px-2 py-0.5 rounded-full">
                        Multimodal Clip
                      </span>
                    </div>
                  )}

                  {msg.generatedImageUrl && (
                    <div className="mb-3 max-w-sm overflow-hidden rounded-2xl border border-purple-200 bg-purple-50 p-2 text-purple-900">
                      <img src={msg.generatedImageUrl} alt="AI generated visual" className="max-h-80 w-full rounded-xl object-cover" referrerPolicy="no-referrer" />
                      <a href={msg.generatedImageUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex text-[10px] font-bold text-purple-700 hover:underline">Open generated image</a>
                    </div>
                  )}

                  {/* Voice note emulation bubble */}
                  {msg.voiceDuration ? (
                    <div className="flex items-center gap-3 py-1 px-1 min-w-[190px] text-xs font-sans">
                      <button
                        id={`play-voice-${msg.id}`}
                        type="button"
                        onClick={() => toggleVoicePlayback(msg.id)}
                        className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                          isUser ? "bg-white/10 hover:bg-white/20 text-white" : "bg-red-50 hover:bg-red-100 text-red-600"
                        }`}
                      >
                        {playingVoiceId === msg.id ? (
                          <Pause size={13} fill="currentColor" stroke="none" className="animate-pulse" />
                        ) : (
                          <Play size={13} fill="currentColor" stroke="none" className="translate-x-0.5" />
                        )}
                      </button>

                      <div className="grow">
                        {/* Audio equalizer wave bars */}
                        <div className="flex items-end gap-0.5 h-6">
                          {[3, 8, 5, 9, 2, 7, 4, 10, 6, 8, 3, 5, 8, 4].map((h, i) => (
                            <span 
                              key={i} 
                              style={{ height: playingVoiceId === msg.id ? `${h * 10}%` : '20%' }}
                              className={`w-0.5 rounded-full transition-all duration-300 ${isUser ? "bg-white/40" : "bg-red-200"} ${playingVoiceId === msg.id ? 'animate-pulse' : ''}`}
                            />
                          ))}
                        </div>
                        <p className={`text-[8px] font-mono mt-1 ${isUser ? 'text-gray-300' : 'text-gray-400'}`}>
                          Voice Memo • {msg.voiceDuration}
                        </p>
                      </div>

                      <Volume2 size={13} className={isUser ? "text-white/40" : "text-gray-300"} />
                    </div>
                  ) : (
                    <div className="markdown-body text-pretty font-sans break-words overflow-wrap-anywhere">
                      <Markdown>{msg.content}</Markdown>
                    </div>
                  )}

                  {/* Datetime indicator & Copy action */}
                  <div className="flex items-center justify-between gap-4 mt-2 select-none border-t border-red-500/10 dark:border-gray-100/10 pt-1.5 text-[8px] opacity-75 hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(msg.content).then(() => {
                          setCopiedMsgId(msg.id);
                          setTimeout(() => setCopiedMsgId(null), 1500);
                        });
                      }}
                      className={`flex items-center gap-1 cursor-pointer hover:font-bold ${
                        isUser ? "text-gray-400 hover:text-white" : "text-gray-400 hover:text-red-650"
                      }`}
                      title="Copy message content"
                    >
                      {copiedMsgId === msg.id ? (
                        <span className="text-emerald-400 font-bold">Copied!</span>
                      ) : (
                        <>
                          <Copy size={8} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSelectReply(msg)}
                      className={`flex items-center gap-1 cursor-pointer hover:font-bold sm:opacity-0 sm:group-hover:opacity-100 transition-opacity ${
                        isUser ? "text-gray-300 hover:text-white" : "text-gray-400 hover:text-purple-600"
                      }`}
                      title="Reply to this message"
                    >
                      <Reply size={8} />
                      <span>Reply</span>
                    </button>

                    <span className="text-gray-400">
                      {new Date(msg.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {submitting && (
          <div className="self-start flex gap-3 items-center">
            <div className="w-7 h-7 rounded-full bg-red-50 border border-red-100 flex items-center justify-center text-red-600 text-xs mt-1">
              {activePersona.avatar}
            </div>
            <div className={`border px-4 py-2.5 rounded-2xl rounded-tl-none text-xs flex gap-1.5 items-center ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-200"}`}>
              <span className="w-1.5 h-1.5 bg-red-600 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
              <span className="w-1.5 h-1.5 bg-red-600 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
              <span className="w-1.5 h-1.5 bg-red-600 rounded-full animate-bounce"></span>
              <span className="text-[10px] text-gray-400 font-mono ml-1">Analyzing inputs...</span>
            </div>
          </div>
        )}
        <div ref={scrollRef} />
      </div>

      {replyingTo && (
        <div className={`border-x px-4 py-2 flex items-center justify-between gap-3 shrink-0 font-sans ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150"}`}>
          <div className="min-w-0 border-l-4 border-purple-500 pl-3">
            <p className="text-[10px] font-black uppercase tracking-wider text-purple-600">Replying to {replyingTo.authorName}</p>
            <p className={`text-[10px] truncate ${isDark ? "text-slate-300" : "text-gray-500"}`}>{replyingTo.text}</p>
          </div>
          <button onClick={() => setReplyingTo(null)} className={`p-1 rounded-full cursor-pointer ${isDark ? "hover:bg-slate-800" : "hover:bg-gray-100"}`} title="Cancel reply"><X size={14} /></button>
        </div>
      )}

      {/* Floating attachment and recording indicator */}
      {attachedImage && (
        <div className={`border-x px-5 py-2 flex items-center justify-between gap-4 shrink-0 font-sans ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150"}`}>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-lg overflow-hidden border border-gray-200 bg-gray-50 shrink-0">
              <img src={attachedImage} alt="Attachment Thumbnail" className="w-full h-full object-cover" />
            </div>
            <div>
              <p className="text-[10px] font-bold text-gray-800">Selected Image Attachment</p>
              <p className="text-[8px] text-gray-400">Pina will analyze this photo on the next send.</p>
            </div>
          </div>
          <button
            id="clear-thumbnail-attach"
            onClick={() => setAttachedImage(null)}
            className="p-1 text-gray-400 hover:text-red-500 rounded-full hover:bg-gray-100 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Inputs tray bar with voice status */}
      <div className={`border-x border-b p-4 rounded-b-3xl shrink-0 ${isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150"}`}>
        <form 
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage(newMessageText);
          }} 
          className="flex items-center gap-2"
        >
          {/* File select button */}
          <button
            id="trigger-file-select-btn"
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`p-3 rounded-2xl transition-all border cursor-pointer shrink-0 ${isDark ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700" : "bg-gray-50 hover:bg-gray-100 text-gray-500 hover:text-red-500 border-gray-200"}`}
            title="Attach a beautiful 4K inspiration photo"
          >
            <ImageIcon size={15} />
          </button>
          
          <input
            id="ai-hidden-file-input"
            type="file"
            accept="image/*"
            ref={fileInputRef}
            onChange={handleImageUploadChange}
            className="hidden"
          />

          {/* Core message text box */}
          <div className="relative grow flex items-center">
            <input
              id="ai-message-input"
              type="text"
              required={!attachedImage}
              disabled={recording || submitting}
              placeholder={
                recording 
                  ? `Recording audio message... (${recordingDuration}s)` 
                  : "Ask Hi Photos AI (ask trends, palettes, or design grids)..."
              }
              value={recording ? "" : newMessageText}
              onChange={(e) => setNewMessageText(e.target.value)}
              className={`w-full text-xs px-4 py-3 rounded-2xl border transition-all ${
                recording 
                  ? "bg-purple-50 border-purple-200 italic text-purple-700 animate-pulse focus:outline-hidden" 
                  : isDark ? "bg-slate-900 focus:bg-slate-950 border-slate-700 text-slate-100 placeholder-slate-500 focus:outline-hidden focus:ring-1.5 focus:ring-purple-500/40" : "bg-gray-50 focus:bg-white border-gray-200 text-gray-900 focus:outline-hidden focus:ring-1.5 focus:ring-purple-600/30"
              }`}
            />
            
            {/* Recording flashing dot marker */}
            {recording && (
              <span className="absolute right-4 w-2 h-2 bg-red-600 rounded-full animate-ping" />
            )}
          </div>

          {/* Microphone button (Screenshot 5 / 7) */}
          <button
            id="ai-voice-btn"
            type="button"
            onClick={handleTriggerVoiceRecord}
            className={`p-3 rounded-2xl transition-all duration-300 border shrink-0 cursor-pointer ${
              recording 
                ? "bg-red-600 text-white hover:bg-red-700 border-transparent animate-pulse" 
                : isDark ? "bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700" : "bg-gray-50 hover:bg-gray-100 text-gray-500 border-gray-200"
            }`}
            title={recording ? "Tap to Stop & Send simulated voice memo" : "Record a Voice memo"}
          >
            <Mic size={15} />
          </button>

          {/* Sending action button */}
          <button
            id="ai-send-btn"
            type="submit"
            disabled={recording || submitting || (!newMessageText.trim() && !attachedImage)}
            className="p-3 bg-linear-to-br from-sky-500 to-purple-600 hover:from-sky-600 hover:to-purple-700 text-white rounded-2xl shadow-md disabled:from-gray-300 disabled:to-gray-300 transition-transform active:scale-95 cursor-pointer shrink-0"
          >
            <Send size={15} />
          </button>
        </form>
      </div>

    </div>
  );
}
