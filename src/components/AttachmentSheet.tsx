import React from "react";
import { X, Image, Camera, MapPin, Contact, FileText, CalendarDays, Sparkles, Mic, Vote } from "lucide-react";

interface AttachmentSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (type: string) => void;
}

const attachments = [
  { id: "gallery", label: "Gallery", icon: Image, color: "bg-purple-500", accept: "image/*,video/*" },
  { id: "camera", label: "Camera", icon: Camera, color: "bg-pink-500", accept: "image/*", capture: "environment" },
  { id: "document", label: "Document", icon: FileText, color: "bg-blue-500", accept: ".pdf,.doc,.docx,.txt,.zip" },
  { id: "audio", label: "Audio", icon: Mic, color: "bg-orange-500", accept: "audio/*" },
  { id: "location", label: "Location", icon: MapPin, color: "bg-green-500" },
  { id: "contact", label: "Contact", icon: Contact, color: "bg-cyan-500" },
  { id: "poll", label: "Poll", icon: Vote, color: "bg-yellow-500" },
  { id: "event", label: "Event", icon: CalendarDays, color: "bg-red-500" },
  { id: "ai", label: "AI Image", icon: Sparkles, color: "bg-violet-500" },
];

export default function AttachmentSheet({ isOpen, onClose, onSelect }: AttachmentSheetProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" onClick={onClose}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      
      {/* Sheet */}
      <div 
        className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl p-6 pb-8 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Handle */}
        <div className="w-10 h-1 bg-gray-300 dark:bg-slate-700 rounded-full mx-auto mb-4" />
        
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-sm font-black text-gray-900 dark:text-white">Share to</h3>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors cursor-pointer">
            <X size={18} className="text-gray-500" />
          </button>
        </div>

        {/* Grid */}
        <div className="grid grid-cols-4 gap-4">
          {attachments.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelect(item.id);
                  onClose();
                }}
                className="flex flex-col items-center gap-2 group cursor-pointer"
              >
                <div className={`w-14 h-14 rounded-full ${item.color} flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform`}>
                  <Icon size={22} className="text-white" />
                </div>
                <span className="text-[10px] font-semibold text-gray-600 dark:text-gray-400">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
