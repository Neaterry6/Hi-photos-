import { useState, useRef } from "react";
import {
  Upload,
  Wand2,
  Download,
  Loader2,
  X,
  Sparkles,
  Palette,
  Eraser,
  Paintbrush,
  Sliders,
  Type,
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
} from "lucide-react";

interface EditResult {
  url: string;
  revisedPrompt: string;
}

const EDIT_TYPES = [
  { id: "enhance", label: "Enhance", icon: Sliders, description: "Sharpen, boost contrast & colors" },
  { id: "style", label: "Restyle", icon: Palette, description: "Apply a new artistic style" },
  { id: "remove", label: "Remove Object", icon: Eraser, description: "Erase unwanted elements" },
  { id: "background", label: "Change BG", icon: Paintbrush, description: "Swap the background" },
  { id: "color", label: "Color Adjust", icon: Sparkles, description: "Tweak tones & mood" },
  { id: "custom", label: "Custom", icon: Type, description: "Free-form editing prompt" },
];

const STYLE_PRESETS = [
  "Cinematic film look",
  "Soft pastel dreamy",
  "Dark moody noir",
  "Bright vibrant pop",
  "Vintage retro 70s",
  "Neon cyberpunk",
  "Watercolor painting",
  "Oil painting masterpiece",
  "Pencil sketch drawing",
  "Anime style",
];

export default function ImageEditor() {
  const [sourceImage, setSourceImage] = useState<string | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [editType, setEditType] = useState("enhance");
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<EditResult | null>(null);
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("Image must be under 10MB");
      return;
    }
    setSourceFile(file);
    const reader = new FileReader();
    reader.onload = (e) => setSourceImage(e.target?.result as string);
    reader.readAsDataURL(file);
    setError("");
    setResult(null);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const handleEdit = async () => {
    if (!sourceImage || !prompt.trim()) return;
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/image-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrl: sourceImage,
          prompt: prompt.trim(),
          editType,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Editing failed");
        return;
      }
      setResult({ url: data.url, revisedPrompt: data.revisedPrompt });
    } catch (err: any) {
      setError(err.message || "Editing failed");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (url: string) => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `hi-photo-edit-${Date.now()}.png`;
      a.click();
    } catch {
      window.open(url, "_blank");
    }
  };

  const reset = () => {
    setSourceImage(null);
    setSourceFile(null);
    setPrompt("");
    setResult(null);
    setError("");
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-lg mx-auto px-4 py-6 pb-24">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-bold flex items-center gap-2">
              <Wand2 className="w-5 h-5 text-purple-400" />
              Image Editor
            </h1>
            <p className="text-xs text-neutral-500 mt-0.5">Upload, edit, transform</p>
          </div>
          {(sourceImage || result) && (
            <button onClick={reset} className="text-xs text-neutral-500 hover:text-white flex items-center gap-1">
              <X className="w-3 h-3" /> Reset
            </button>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center gap-2 text-sm text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {/* Upload Area */}
        {!sourceImage && (
          <div
            className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all ${
              dragOver
                ? "border-purple-400 bg-purple-400/5"
                : "border-neutral-700 hover:border-neutral-500 bg-neutral-900/50"
            }`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="w-10 h-10 text-neutral-600 mx-auto mb-3" />
            <p className="text-sm font-medium text-neutral-400">Drop an image or tap to select</p>
            <p className="text-xs text-neutral-600 mt-1">JPG, PNG, WebP — up to 10MB</p>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
              }}
            />
          </div>
        )}

        {/* Source Image + Edit Controls */}
        {sourceImage && !result && (
          <div className="space-y-4">
            {/* Preview */}
            <div className="relative rounded-2xl overflow-hidden border border-neutral-800 bg-neutral-900">
              <img src={sourceImage} alt="Source" className="w-full max-h-80 object-contain" />
              <button
                onClick={reset}
                className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 backdrop-blur-sm text-white hover:bg-black/80"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Edit Type Selector */}
            <div>
              <p className="text-xs font-semibold text-neutral-400 mb-2">Edit Type</p>
              <div className="grid grid-cols-3 gap-2">
                {EDIT_TYPES.map((et) => {
                  const Icon = et.icon;
                  return (
                    <button
                      key={et.id}
                      onClick={() => setEditType(et.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all ${
                        editType === et.id
                          ? "border-purple-500 bg-purple-500/10"
                          : "border-neutral-800 bg-neutral-900 hover:border-neutral-600"
                      }`}
                    >
                      <Icon className={`w-4 h-4 mb-1 ${editType === et.id ? "text-purple-400" : "text-neutral-500"}`} />
                      <p className={`text-xs font-medium ${editType === et.id ? "text-purple-300" : "text-neutral-400"}`}>
                        {et.label}
                      </p>
                      <p className="text-[9px] text-neutral-600 mt-0.5">{et.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Style Presets (only for style/custom) */}
            {(editType === "style" || editType === "custom" || editType === "background") && (
              <div>
                <p className="text-xs font-semibold text-neutral-400 mb-2">Quick Presets</p>
                <div className="flex flex-wrap gap-1.5">
                  {STYLE_PRESETS.map((s) => (
                    <button
                      key={s}
                      onClick={() => setPrompt(s)}
                      className="px-2.5 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-[10px] text-neutral-400 hover:border-purple-500/50 hover:text-purple-300 transition-all"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Prompt Input */}
            <div>
              <p className="text-xs font-semibold text-neutral-400 mb-2">
                {editType === "enhance" ? "Enhancement notes (optional)" :
                 editType === "style" ? "Describe the style" :
                 editType === "remove" ? "What to remove?" :
                 editType === "background" ? "New background description" :
                 editType === "color" ? "Color adjustments" :
                 "Describe what to do"}
              </p>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  editType === "enhance" ? "e.g. boost warmth, sharpen details..." :
                  editType === "remove" ? "e.g. the person on the left, the watermark..." :
                  editType === "background" ? "e.g. sunset beach with palm trees..." :
                  editType === "color" ? "e.g. warmer tones, more saturation..." :
                  "Describe the edit you want..."
                }
                rows={3}
                className="w-full px-3 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-sm text-white placeholder-neutral-600 focus:border-purple-500 focus:outline-none resize-none"
              />
            </div>

            {/* Edit Button */}
            <button
              onClick={handleEdit}
              disabled={loading || (editType !== "enhance" && !prompt.trim())}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 text-sm font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 hover:brightness-110 transition-all"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Editing...
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  Edit Image
                </>
              )}
            </button>
          </div>
        )}

        {/* Result */}
        {result && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-green-400">
              <CheckCircle2 className="w-4 h-4" />
              Edit complete!
            </div>

            {/* Result Image */}
            <div className="relative rounded-2xl overflow-hidden border border-neutral-800 bg-neutral-900">
              <img src={result.url} alt="Edited" className="w-full max-h-96 object-contain" />
            </div>

            {/* Source vs Result */}
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl overflow-hidden border border-neutral-800">
                <p className="text-[10px] text-neutral-600 text-center py-1 bg-neutral-900">Original</p>
                <img src={sourceImage} alt="Original" className="w-full h-28 object-cover" />
              </div>
              <div className="rounded-xl overflow-hidden border border-purple-500/30">
                <p className="text-[10px] text-purple-400 text-center py-1 bg-neutral-900">Edited</p>
                <img src={result.url} alt="Edited" className="w-full h-28 object-cover" />
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2">
              <button
                onClick={() => handleDownload(result.url)}
                className="flex-1 py-2.5 rounded-xl bg-white text-black text-sm font-semibold flex items-center justify-center gap-2 hover:bg-neutral-200 transition-colors"
              >
                <Download className="w-4 h-4" />
                Download
              </button>
              <button
                onClick={reset}
                className="flex-1 py-2.5 rounded-xl bg-neutral-900 border border-neutral-800 text-sm font-semibold text-neutral-300 flex items-center justify-center gap-2 hover:border-neutral-600 transition-colors"
              >
                <ImageIcon className="w-4 h-4" />
                Edit Another
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
