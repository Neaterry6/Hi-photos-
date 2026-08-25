import { safeStorage } from "../utils/browserStorage";
import React, { useState, useRef, useEffect } from "react";
import {
  Sparkles,
  Wand2,
  Download,
  Trash2,
  X,
  ChevronDown,
  Loader2,
  Image as ImageIcon,
  AlertCircle,
  Clock,
  CheckCircle2,
} from "lucide-react";

/* ─── Types ─── */
interface GeneratedImage {
  id: string;
  url: string;
  prompt: string;
  style: string;
  size: string;
  createdAt: number;
}

interface TemplateCard {
  emoji: string;
  title: string;
  prompt: string;
}

/* ─── Data ─── */
const TEMPLATES: TemplateCard[] = [
  { emoji: "📸", title: "Portrait", prompt: "Professional portrait photo of a young woman in golden hour sunlight, soft bokeh background, Canon 85mm f/1.4, cinematic color grading" },
  { emoji: "🎨", title: "Abstract Art", prompt: "Vibrant abstract painting with bold brushstrokes, flowing colors, modern art gallery style, acrylic on canvas" },
  { emoji: "🏔️", title: "Landscapes", prompt: "Majestic mountain landscape at sunrise, misty valleys, dramatic clouds, National Geographic photography style" },
  { emoji: "🏙️", title: "City Skyline", prompt: "Modern city skyline at night, neon lights reflecting on water, long exposure photography, cyberpunk aesthetic" },
  { emoji: "🍜", title: "Food", prompt: "Gourmet dish on dark slate plate, overhead shot, styled with herbs and sauce drizzle, moody lighting, Michelin star plating" },
  { emoji: "🐾", title: "Animals", prompt: "Majestic lion portrait, golden mane, intense eyes, wildlife photography, National Geographic style, bokeh background" },
  { emoji: "🌸", title: "Floral", prompt: "Macro photograph of dewy rose petals at sunrise, soft pink tones, dreamy bokeh, editorial photography" },
  { emoji: "🌊", title: "Ocean", prompt: "Dramatic ocean waves crashing against rocks, long exposure, moody blue tones, fine art seascape photography" },
  { emoji: "🎭", title: "Fantasy", prompt: "Ethereal fantasy character with glowing eyes, ornate armor, magical aura, digital painting, concept art style" },
  { emoji: "🏛️", title: "Architecture", prompt: "Modern minimalist architecture, clean white lines, dramatic shadows, golden hour, architectural photography" },
  { emoji: "🌙", title: "Night Sky", prompt: "Milky Way galaxy over desert landscape, astrophotography, long exposure, stars and nebulae visible" },
  { emoji: "👘", title: "Fashion", prompt: "High fashion editorial photo, model in avant-garde outfit, studio lighting, Vogue magazine style" },
  { emoji: "🎬", title: "Cinematic", prompt: "Cinematic movie still, dramatic lighting, film grain, anamorphic lens flare, moody atmosphere" },
  { emoji: "🌺", title: "Tropical", prompt: "Tropical beach at sunset, palm trees, turquoise water, golden sand, travel photography" },
  { emoji: "🤖", title: "Cyberpunk", prompt: "Cyberpunk portrait with neon lights, rain-soaked streets, futuristic city background, Blade Runner aesthetic" },
  { emoji: "🖌️", title: "Watercolor", prompt: "Soft watercolor painting, dreamy landscape, pastel colors, flowing wet-on-wet technique" },
  { emoji: "🎪", title: "Vintage", prompt: "Retro vintage travel poster, 1960s illustration style, bold typography, warm color palette" },
  { emoji: "🌲", title: "Forest", prompt: "Enchanted forest path with sunlight filtering through trees, moss-covered ground, magical atmosphere" },
  { emoji: "💎", title: "Luxury", prompt: "Macro photograph of precious gemstones, brilliant light refraction, sparkle effect, luxury product photography" },
  { emoji: "🖥️", title: "Digital Art", prompt: "Detailed digital art illustration, vibrant colors, professional concept art, trending on ArtStation" },
];

const STYLES = [
  "Realistic",
  "Digital Art",
  "Oil Painting",
  "Watercolor",
  "Anime",
  "3D Render",
  "Pop Art",
  "Pixel Art",
];

const SIZES = [
  { label: "Square", value: "1024x1024", icon: "⬜" },
  { label: "Landscape", value: "1536x1024", icon: "🖥️" },
  { label: "Portrait", value: "1024x1536", icon: "📱" },
];

const STORAGE_KEY = "hi_photo_generated_gallery";

function loadGallery(): GeneratedImage[] {
  try {
    return JSON.parse(safeStorage.getItem(STORAGE_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveGallery(images: GeneratedImage[]) {
  safeStorage.setItem(STORAGE_KEY, JSON.stringify(images));
}

/* ─── Toast ─── */
function Toast({
  message,
  type,
  onClose,
}: {
  message: string;
  type: "error" | "success";
  onClose: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(onClose, 4000);
    return () => clearTimeout(t);
  }, [onClose]);

  return (
    <div
      className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-2xl text-sm font-medium backdrop-blur-xl border
        ${type === "error"
          ? "bg-red-950/90 border-red-800/50 text-red-200"
          : "bg-emerald-950/90 border-emerald-800/50 text-emerald-200"
        }`}
      style={{ animation: "fadeIn 0.3s ease" }}
    >
      {type === "error" ? (
        <AlertCircle className="w-4 h-4 shrink-0" />
      ) : (
        <CheckCircle2 className="w-4 h-4 shrink-0" />
      )}
      <span className="max-w-[260px] truncate">{message}</span>
      <button onClick={onClose} className="ml-2 opacity-60 hover:opacity-100">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

/* ─── Main Component ─── */
export default function ImageGenerator() {
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState("Realistic");
  const [size, setSize] = useState("1024x1024");
  const [loading, setLoading] = useState(false);
  const [gallery, setGallery] = useState<GeneratedImage[]>(loadGallery);
  const [preview, setPreview] = useState<GeneratedImage | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "error" | "success" } | null>(null);
  const [styleOpen, setStyleOpen] = useState(false);
  const [templateFilter, setTemplateFilter] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const styleRef = useRef<HTMLDivElement>(null);

  // Close style dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (styleRef.current && !styleRef.current.contains(e.target as Node)) {
        setStyleOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const showToast = (message: string, type: "error" | "success") => {
    setToast({ message, type });
  };

  const handleTemplateClick = (template: TemplateCard) => {
    setPrompt(template.prompt);
    textareaRef.current?.focus();
  };

  const handleGenerate = async () => {
    if (!prompt.trim()) {
      showToast("Enter a prompt first", "error");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/image-gen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: prompt.trim(), style, size }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Server error ${res.status}`);
      }

      const data = await res.json();
      const newImage: GeneratedImage = {
        id: crypto.randomUUID(),
        url: data.url,
        prompt: data.revisedPrompt || prompt.trim(),
        style,
        size,
        createdAt: Date.now(),
      };

      const updated = [newImage, ...gallery];
      setGallery(updated);
      saveGallery(updated);
      setPreview(newImage);
      showToast("Image generated!", "success");
    } catch (err: any) {
      showToast(err.message || "Generation failed", "error");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (imageUrl: string, filename: string) => {
    try {
      const res = await fetch(imageUrl);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Fallback: open in new tab
      window.open(imageUrl, "_blank");
    }
  };

  const handleDeleteGalleryItem = (id: string) => {
    const updated = gallery.filter((img) => img.id !== id);
    setGallery(updated);
    saveGallery(updated);
    if (preview?.id === id) setPreview(null);
  };

  const filteredTemplates = templateFilter
    ? TEMPLATES.filter(
        (t) =>
          t.title.toLowerCase().includes(templateFilter.toLowerCase()) ||
          t.prompt.toLowerCase().includes(templateFilter.toLowerCase())
      )
    : TEMPLATES;

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white">
      <style>{`
        @keyframes fadeIn { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
        @keyframes shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
        @keyframes spin { to { transform: rotate(360deg); } }
        .img-gen-shimmer {
          background: linear-gradient(90deg, #1a1a1a 25%, #2a2a2a 50%, #1a1a1a 75%);
          background-size: 200% 100%;
          animation: shimmer 1.5s ease-in-out infinite;
        }
      `}</style>

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      <div className="max-w-[600px] mx-auto px-4 py-6 space-y-5">
        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#E11D48] to-[#9F1239] flex items-center justify-center shadow-lg shadow-rose-500/20">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight font-[family-name:var(--font-display)]">
              Image Generator
            </h1>
            <p className="text-xs text-neutral-500">
              Create stunning AI images from text
            </p>
          </div>
        </div>

        {/* Prompt Input */}
        <div className="relative">
          <textarea
            ref={textareaRef}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe what you want to create..."
            rows={3}
            className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-3 text-sm text-neutral-100 placeholder:text-neutral-600 focus:outline-none focus:border-[#E11D48]/50 focus:ring-1 focus:ring-[#E11D48]/30 resize-none transition-all"
          />
          {prompt && (
            <button
              onClick={() => setPrompt("")}
              className="absolute top-2.5 right-2.5 p-1 rounded-lg bg-neutral-800/80 hover:bg-neutral-700 text-neutral-500 hover:text-neutral-300 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Style & Size Row */}
        <div className="flex gap-3">
          {/* Style Dropdown */}
          <div ref={styleRef} className="relative flex-1">
            <button
              onClick={() => setStyleOpen(!styleOpen)}
              className="w-full flex items-center justify-between gap-2 bg-neutral-900 border border-neutral-800 rounded-xl px-3 py-2.5 text-sm text-neutral-200 hover:border-neutral-700 transition-colors"
            >
              <span className="flex items-center gap-2">
                <span className="text-neutral-500 text-xs">Style</span>
                <span className="font-medium">{style}</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-neutral-500 transition-transform ${styleOpen ? "rotate-180" : ""}`}
              />
            </button>
            {styleOpen && (
              <div className="absolute top-full mt-1 left-0 right-0 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl z-30 overflow-hidden">
                {STYLES.map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      setStyle(s);
                      setStyleOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                      s === style
                        ? "bg-[#E11D48]/15 text-[#E11D48] font-medium"
                        : "text-neutral-300 hover:bg-neutral-800"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Size Selector */}
          <div className="flex gap-1.5 bg-neutral-900 border border-neutral-800 rounded-xl p-1">
            {SIZES.map((s) => (
              <button
                key={s.value}
                onClick={() => setSize(s.value)}
                title={s.label}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  size === s.value
                    ? "bg-[#E11D48] text-white shadow-lg shadow-rose-500/25"
                    : "text-neutral-500 hover:text-neutral-300 hover:bg-neutral-800"
                }`}
              >
                {s.label.charAt(0)}
              </button>
            ))}
          </div>
        </div>

        {/* Size labels */}
        <div className="flex gap-3 -mt-3">
          <div className="flex-1" />
          <div className="flex gap-1.5 px-1">
            {SIZES.map((s) => (
              <span
                key={s.value}
                className={`text-[10px] w-9 text-center ${
                  size === s.value ? "text-[#E11D48]" : "text-transparent"
                }`}
              >
                {s.value.split("x")[0]}px
              </span>
            ))}
          </div>
        </div>

        {/* Generate Button */}
        <button
          onClick={handleGenerate}
          disabled={loading || !prompt.trim()}
          className="w-full py-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-gradient-to-r from-[#E11D48] to-[#BE123C] hover:from-[#F43F5E] hover:to-[#E11D48] text-white shadow-lg shadow-rose-500/20 active:scale-[0.98]"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Generating...
            </>
          ) : (
            <>
              <Wand2 className="w-4 h-4" />
              Generate Image
            </>
          )}
        </button>

        {/* Preview Area */}
        {(loading || preview) && (
          <div
            className="rounded-2xl overflow-hidden border border-neutral-800 bg-neutral-900"
            style={{ animation: "fadeIn 0.4s ease" }}
          >
            {loading ? (
              <div className="aspect-square img-gen-shimmer flex items-center justify-center">
                <div className="flex flex-col items-center gap-3">
                  <Loader2 className="w-8 h-8 text-[#E11D48] animate-spin" />
                  <p className="text-xs text-neutral-500">Creating your image...</p>
                </div>
              </div>
            ) : preview ? (
              <div className="relative group">
                <img
                  src={preview.url}
                  alt={preview.prompt}
                  className="w-full object-contain max-h-[500px] bg-black"
                />
                {/* Overlay actions */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-3">
                  <div className="flex items-center gap-2 w-full">
                    <span className="text-xs text-neutral-300 flex-1 truncate">
                      {preview.prompt}
                    </span>
                    <button
                      onClick={() =>
                        handleDownload(
                          preview.url,
                          `hi-photo-${preview.id.slice(0, 8)}.png`
                        )
                      }
                      className="p-2 rounded-lg bg-white/10 backdrop-blur-sm hover:bg-white/20 text-white transition-colors"
                      title="Download"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {/* Style badge */}
                <div className="absolute top-3 left-3 flex gap-1.5">
                  <span className="px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-sm text-[10px] text-neutral-300 border border-white/10">
                    {preview.style}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-sm text-[10px] text-neutral-300 border border-white/10">
                    {preview.size}
                  </span>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Templates Section */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-neutral-300">
              Quick Templates
            </h2>
            <div className="relative">
              <input
                value={templateFilter}
                onChange={(e) => setTemplateFilter(e.target.value)}
                placeholder="Filter..."
                className="bg-neutral-900 border border-neutral-800 rounded-lg px-2.5 py-1 text-xs text-neutral-300 placeholder:text-neutral-600 focus:outline-none focus:border-[#E11D48]/40 w-24 transition-colors"
              />
              {templateFilter && (
                <button
                  onClick={() => setTemplateFilter("")}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-neutral-600 hover:text-neutral-400"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
            {filteredTemplates.map((t) => (
              <button
                key={t.title}
                onClick={() => handleTemplateClick(t)}
                className="group flex flex-col items-center gap-1.5 p-3 rounded-xl border border-neutral-800/60 bg-neutral-900/50 hover:bg-neutral-800/50 hover:border-[#E11D48]/30 transition-all active:scale-95"
              >
                <span className="text-xl group-hover:scale-110 transition-transform">
                  {t.emoji}
                </span>
                <span className="text-[11px] font-medium text-neutral-400 group-hover:text-neutral-200 transition-colors leading-tight text-center">
                  {t.title}
                </span>
              </button>
            ))}
          </div>
          {filteredTemplates.length === 0 && (
            <p className="text-xs text-neutral-600 text-center py-4">
              No matching templates
            </p>
          )}
        </div>

        {/* Gallery */}
        {gallery.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-neutral-300 flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-neutral-500" />
                Recent Generations
              </h2>
              <span className="text-[10px] text-neutral-600">{gallery.length} images</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {gallery.map((img) => (
                <div
                  key={img.id}
                  className="relative group rounded-xl overflow-hidden border border-neutral-800/60 bg-neutral-900 aspect-square cursor-pointer"
                  onClick={() => setPreview(img)}
                >
                  <img
                    src={img.url}
                    alt={img.prompt}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                  {/* Hover overlay */}
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDownload(
                          img.url,
                          `hi-photo-${img.id.slice(0, 8)}.png`
                        );
                      }}
                      className="p-1.5 rounded-lg bg-white/15 backdrop-blur-sm hover:bg-white/25 text-white transition-colors"
                      title="Download"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteGalleryItem(img.id);
                      }}
                      className="p-1.5 rounded-lg bg-white/15 backdrop-blur-sm hover:bg-red-500/40 text-white transition-colors"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {/* Style dot */}
                  <div className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-sm text-[9px] text-neutral-400 opacity-0 group-hover:opacity-100 transition-opacity">
                    {img.style}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Empty gallery state */}
        {gallery.length === 0 && !loading && !preview && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="w-16 h-16 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mb-3">
              <ImageIcon className="w-7 h-7 text-neutral-700" />
            </div>
            <p className="text-sm text-neutral-500 font-medium">No images yet</p>
            <p className="text-xs text-neutral-700 mt-1">
              Pick a template or write a prompt to get started
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
