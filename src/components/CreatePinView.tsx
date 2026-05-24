import React, { useState } from "react";
import { Board, Pin } from "../types";
import { Plus, Image as ImageIcon, Sparkles, Folder, Check } from "lucide-react";
import { auth } from "../firebase";

interface CreatePinViewProps {
  boards: Board[];
  onCreatePin: (pinData: Omit<Pin, "id" | "authorId" | "authorName" | "authorAvatar" | "likesCount" | "likedBy" | "createdAt">, boardId?: string) => Promise<void>;
  onNavigateToTab: (tab: any) => void;
}

// Curated beautiful UHD image presets that represent high-fashion, high-architecture ideas!
const INSPIRATIONAL_PRESETS = [
  {
    title: "Brutalist Concrete Library Escalator",
    category: "Architecture",
    tags: "brutalism, concrete, library, geometry, shadow",
    imageUrl: "https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1600&q=90",
  },
  {
    title: "Sunset Over Paris Classic Balcony",
    category: "Travel & Nature",
    tags: "paris, sunset, balcony, wanderlust, travel",
    imageUrl: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1600&q=90",
  },
  {
    title: "Neo-Classical Archways in Seville",
    category: "Architecture",
    tags: "architecture, sevilla, arches, pastel, spain",
    imageUrl: "https://images.unsplash.com/photo-1558005530-a79588523c0b?auto=format&fit=crop&w=1600&q=90",
  },
  {
    title: "Boho Chic Attic Sunbed Interior",
    category: "Architecture",
    tags: "interior, boho, sunbed, wood, cozy, loft",
    imageUrl: "https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=1600&q=90",
  },
  {
    title: "Double Espresso on White Marble Grid",
    category: "Food & Coffee",
    tags: "coffee, espresso, minimal, aesthetic, flatlay",
    imageUrl: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1600&q=90",
  },
  {
    title: "Over-Sized Cardigan Autumn Aesthetic",
    category: "Style & Outfits",
    tags: "outfit, winter, cozy, cardigan, fashion, beige",
    imageUrl: "https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1600&q=90",
  }
];

export default function CreatePinView({ boards, onCreatePin, onNavigateToTab }: CreatePinViewProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [category, setCategory] = useState("Architecture");
  const [tagsInput, setTagsInput] = useState("");
  const [targetBoardId, setTargetBoardId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // New Media & Upload States
  const [uploadMethod, setUploadMethod] = useState<"file" | "url">("file");
  const [mediaType, setMediaType] = useState<"image" | "video">("image");
  const [videoUrl, setVideoUrl] = useState("");

  const user = auth.currentUser;

  const handleApplyPreset = (preset: typeof INSPIRATIONAL_PRESETS[0]) => {
    setTitle(preset.title);
    setImageUrl(preset.imageUrl);
    setCategory(preset.category);
    setTagsInput(preset.tags);
    setMediaType("image");
    setVideoUrl("");
    setUploadMethod("url");
    setStatusMsg({
      type: "success",
      text: "Preset applied! You can customize the description before saving."
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isVideoFile = file.type.startsWith("video/");
    setMediaType(isVideoFile ? "video" : "image");

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64Str = reader.result as string;
      if (isVideoFile) {
        setVideoUrl(base64Str);
        // Default cover image for video reference
        setImageUrl("https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=800&q=80");
      } else {
        setImageUrl(base64Str);
        setVideoUrl("");
      }
      setStatusMsg({
        type: "success",
        text: `Successfully captured local ${isVideoFile ? "video track" : "photo assets"} "${file.name}" for instant deployment!`
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (!title.trim()) {
      setStatusMsg({ type: "error", text: "Please declare a valid title." });
      return;
    }

    if (mediaType === "image" && !imageUrl.trim()) {
      setStatusMsg({ type: "error", text: "Please enter a valid image content or URL path." });
      return;
    }

    if (mediaType === "video" && !videoUrl.trim()) {
      setStatusMsg({ type: "error", text: "Please enter a valid video content src link or upload a file." });
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);

    const tags = tagsInput
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length > 0);

    const pinPayload = {
      title: title.trim(),
      description: description.trim() || undefined,
      imageUrl: imageUrl.trim() || "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=800&q=80",
      category,
      tags,
      videoUrl: videoUrl.trim() || undefined,
      mediaType: mediaType
    };

    try {
      await onCreatePin(pinPayload, targetBoardId || undefined);
      setStatusMsg({
        type: "success",
        text: "Pin successfully created! Redirecting to explore..."
      });
      setTimeout(() => {
        onNavigateToTab("explore");
      }, 1500);
    } catch (err: any) {
      console.error(err);
      setStatusMsg({
        type: "error",
        text: err.message || "Failed to create pin. Check your credentials and database permissions."
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto py-6 px-4 animate-fade-in">
      <div className="mb-6">
        <h1 className="text-2xl font-display font-bold text-gray-900 tracking-tight">
          Create New Pin
        </h1>
        <p className="text-xs text-gray-400 mt-1 font-sans">
          Upload or reference high-resolution photography and video collections
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Core Creation Form (Left 2-cols) */}
        <div className="col-span-1 lg:col-span-2 bg-white rounded-3xl border border-gray-150 p-6 md:p-8">
          
          {/* Method Selector Tabs */}
          <div className="flex gap-2 mb-6 border-b border-gray-100 pb-4">
            <button
              type="button"
              onClick={() => {
                setUploadMethod("file");
                setImageUrl("");
                setVideoUrl("");
                setMediaType("image");
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                uploadMethod === "file"
                  ? "bg-red-600 text-white shadow-xs"
                  : "bg-gray-100 hover:bg-gray-150 text-gray-650"
              }`}
            >
              Upload Local File (Photo/Video)
            </button>
            <button
              type="button"
              onClick={() => {
                setUploadMethod("url");
                setImageUrl("");
                setVideoUrl("");
                setMediaType("image");
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                uploadMethod === "url"
                  ? "bg-red-600 text-white shadow-xs"
                  : "bg-gray-100 hover:bg-gray-150 text-gray-650"
              }`}
            >
              Use External URL Link
            </button>
          </div>

          {statusMsg && (
            <div 
              className={`mb-6 p-4 rounded-2xl text-xs font-sans border flex gap-1.5 leading-relaxed ${
                statusMsg.type === "success" 
                  ? "bg-emerald-50 text-emerald-800 border-emerald-100" 
                  : "bg-red-50 text-red-800 border-red-100"
              }`}
            >
              <div className="font-semibold">{statusMsg.type === "success" ? "✓ Done:" : "✕ Warning:"}</div>
              <p>{statusMsg.text}</p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            
            {/* Split row for preview and direct fields */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              
              {/* Preview Box */}
              <div className="col-span-1 md:col-span-1 flex flex-col justify-between items-center bg-gray-50 border border-dashed border-gray-200 rounded-3xl p-4 text-center min-h-[180px] md:h-full relative overflow-hidden group">
                {mediaType === "video" && videoUrl.trim() ? (
                  <video
                    src={videoUrl}
                    controls
                    className="w-full h-full object-cover rounded-xl"
                  />
                ) : imageUrl.trim() ? (
                  <>
                    <img 
                      src={imageUrl} 
                      alt="Aesthetic preview" 
                      className="w-full h-full object-cover rounded-xl"
                      onError={() => {
                        setStatusMsg({ type: "error", text: "Target Image URL could not be loaded. Please enter a valid photographic URL link." });
                      }}
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[10px] font-bold">
                      AESTHETIC PREVIEW
                    </div>
                  </>
                ) : (
                  <div className="my-auto flex flex-col items-center">
                    <ImageIcon className="text-gray-300 w-12 h-12 mb-2 animate-pulse" />
                    <span className="text-[11px] text-gray-400 font-sans">
                      Media Preview
                    </span>
                  </div>
                )}
              </div>

              {/* URL & Title inputs */}
              <div className="col-span-2 space-y-4">
                {uploadMethod === "file" ? (
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5 font-mono">
                      Drag & Drop or Click to Browse
                    </label>
                    <label className="flex flex-col justify-center items-center w-full px-4 py-8 rounded-2xl border-2 border-dashed border-gray-200 hover:border-red-500/40 hover:bg-neutral-50/50 cursor-pointer text-center group transition-colors">
                      <ImageIcon className="text-gray-400 w-8 h-8 mb-2 group-hover:text-red-500 transition-colors" />
                      <span className="text-xs font-semibold text-gray-700">Select any image or video file</span>
                      <span className="text-[10px] text-gray-450 mt-1">Supports JPG, PNG, WEBP, MP4, WebM</span>
                      <input
                        type="file"
                        accept="image/*,video/*"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setMediaType("image");
                          setVideoUrl("");
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          mediaType === "image"
                            ? "bg-neutral-850 text-white"
                            : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                        }`}
                      >
                        📷 Photo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMediaType("video");
                          setImageUrl("");
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          mediaType === "video"
                            ? "bg-neutral-850 text-white"
                            : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                        }`}
                      >
                        🎥 Video
                      </button>
                    </div>

                    {mediaType === "image" ? (
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                          Image URL
                        </label>
                        <input
                          id="pin-url-input"
                          type="url"
                          required
                          placeholder="https://images.unsplash.com/photo-..."
                          value={imageUrl}
                          onChange={(e) => setImageUrl(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-1.5 focus:ring-red-600/30 text-sm font-mono text-gray-700 bg-gray-50/50"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                          Video URL
                        </label>
                        <input
                          id="pin-video-url-input"
                          type="url"
                          required
                          placeholder="https://www.w3schools.com/html/mov_bbb.mp4"
                          value={videoUrl}
                          onChange={(e) => setVideoUrl(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-1.5 focus:ring-red-600/30 text-sm font-mono text-gray-700 bg-gray-50/50"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                    Pin Title
                  </label>
                  <input
                    id="pin-title-input"
                    type="text"
                    required
                    maxLength={100}
                    placeholder="Declare the name of this artwork/design..."
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-1.5 focus:ring-red-600/30 text-sm text-gray-900"
                  />
                </div>
              </div>

            </div>

            {/* Rest of descriptive details */}
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                  Pin Description (Optional)
                </label>
                <textarea
                  id="pin-desc-input"
                  rows={3}
                  maxLength={500}
                  placeholder="Explain what this photographic idea represents..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-1.5 focus:ring-red-600/30 text-sm text-gray-900 resize-none"
                />
              </div>

              {/* Inputs row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                    Category Type
                  </label>
                  <select
                    id="pin-category-select"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-1.5 focus:ring-red-600/30 text-sm text-gray-900 bg-white"
                  >
                    <option value="Architecture">Architecture</option>
                    <option value="Design & Art">Design & Art</option>
                    <option value="Travel & Nature">Travel & Nature</option>
                    <option value="Food & Coffee">Food & Coffee</option>
                    <option value="Style & Outfits">Style & Outfits</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                    Pin Tags (Comma Separated)
                  </label>
                  <input
                    id="pin-tags-input"
                    type="text"
                    placeholder="e.g. brutalism, modern, wood, vintage"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-1.5 focus:ring-red-600/30 text-sm text-gray-900"
                  />
                </div>
              </div>

              {/* Folder Board assignment row */}
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                  Save directly to Board
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-400">
                    <Folder size={14} />
                  </span>
                  <select
                    id="target-board-select"
                    value={targetBoardId}
                    onChange={(e) => setTargetBoardId(e.target.value)}
                    className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-1.5 focus:ring-red-600/30 text-sm text-gray-900 bg-white"
                  >
                    <option value="">-- No board (Post on global stream only) --</option>
                    {boards.map((b) => (
                      <option key={b.id} value={b.id}>
                        Save inside \"{b.name}\"
                      </option>
                    ))}
                  </select>
                </div>
                {boards.length === 0 && (
                  <span className="text-[10px] text-gray-400 pl-1 mt-1 block">
                    No folders created. Creating boards first in profile allows cataloging pins immediately.
                  </span>
                )}
              </div>

            </div>

            {/* Action buttons */}
            <div className="flex gap-2 justify-end pt-4 border-t border-gray-100">
              <button
                id="create-pin-submit-btn"
                type="submit"
                disabled={submitting || (!imageUrl.trim() && !videoUrl.trim()) || !title.trim()}
                className="px-8 py-3 bg-red-600 hover:bg-red-700 text-white font-bold text-sm rounded-full disabled:bg-gray-300 shadow-lg shadow-red-100 cursor-pointer transition-colors flex items-center justify-center gap-1.5"
              >
                {submitting ? (
                  <span className="inline-block w-4 h-4 rounded-full border-2 border-white/20 border-t-white animate-spin"></span>
                ) : (
                  <>
                    <Plus size={16} /> Create Pin
                  </>
                )}
              </button>
            </div>

          </form>
        </div>

        {/* Preset Gallery Sidebar (Right 1-col) */}
        <div className="col-span-1 space-y-6">
          <div className="bg-gray-50 border border-gray-150 rounded-3xl p-5">
            <h3 className="text-xs font-bold text-gray-900 uppercase tracking-widest mb-1.5 pl-0.5 flex items-center gap-1.5">
              <Sparkles size={14} className="text-red-500 fill-red-500/20" />
              <span>Aesthetic presets</span>
            </h3>
            <p className="text-[11px] text-gray-400 pl-0.5 font-sans mb-4">
              Select any curated 4K Unsplash reference to instantly seed files in 1 click!
            </p>

            <div className="space-y-3">
              {INSPIRATIONAL_PRESETS.map((preset, idx) => (
                <div
                  id={`preset-option-${idx}`}
                  key={idx}
                  onClick={() => handleApplyPreset(preset)}
                  className="group flex gap-3 p-2 bg-white rounded-2xl border border-gray-200/60 hover:border-red-500/60 hover:shadow-xs transition-all cursor-pointer"
                >
                  <img
                    src={preset.imageUrl}
                    alt={preset.title}
                    className="w-12 h-12 rounded-xl object-cover shrink-0"
                    referrerPolicy="no-referrer"
                  />
                  <div className="truncate grow flex flex-col justify-center">
                    <p className="text-xs font-bold text-gray-800 group-hover:text-red-600 transition-colors truncate">
                      {preset.title}
                    </p>
                    <span className="text-[9px] text-gray-400 block mt-0.5 font-mono">
                      {preset.category}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
