import React, { useState, useEffect, useRef } from "react";
import { Board, Pin } from "../types";
import { Plus, Image as ImageIcon, Sparkles, Folder, Check, AtSign, X, FileText, Music, Video } from "lucide-react";
import { auth } from "../firebase_auth";
import { compressImage } from "../utils/imageCompressor";
import AttachmentSheet from "./AttachmentSheet";
import { formatMediaSize, saveMediaFile, uploadMediaFile, useResolvedMediaUrl } from "../utils/mediaStorage";

interface CreatePinViewProps {
  boards: Board[];
  taggableUsers?: any[];
  onCreatePin: (pinData: Omit<Pin, "id" | "authorId" | "authorName" | "authorAvatar" | "likesCount" | "likedBy" | "createdAt">, boardId?: string) => Promise<void>;
  onNavigateToTab: (tab: any) => void;
}

// Curated beautiful UHD image presets that represent high-fashion, high-architecture ideas!


const VIDEO_THUMBNAIL_FALLBACK = "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=800&q=80";

const createVideoThumbnail = (src: string): Promise<string> => new Promise((resolve, reject) => {
  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.playsInline = true;
  video.preload = "metadata";

  const cleanup = () => {
    video.removeAttribute("src");
    video.load();
  };

  const capture = () => {
    try {
      const width = video.videoWidth || 720;
      const height = video.videoHeight || 900;
      const canvas = document.createElement("canvas");
      canvas.width = Math.min(width, 900);
      canvas.height = Math.max(1, Math.round((canvas.width / width) * height));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const thumbnail = canvas.toDataURL("image/jpeg", 0.78);
      cleanup();
      resolve(thumbnail);
    } catch (error) {
      cleanup();
      reject(error);
    }
  };

  video.onerror = () => { cleanup(); reject(new Error("Video thumbnail could not be generated.")); };
  video.onloadeddata = () => {
    if (Number.isFinite(video.duration) && video.duration > 0.2) {
      video.currentTime = Math.min(0.2, video.duration / 3);
    } else {
      capture();
    }
  };
  video.onseeked = capture;
  video.src = src;
  video.load();
});

const TEXT_POST_PLACEHOLDER_IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1200' height='1200' viewBox='0 0 1200 1200'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop stop-color='%23fff1f2'/%3E%3Cstop offset='0.52' stop-color='%23ffffff'/%3E%3Cstop offset='1' stop-color='%23fee2e2'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='1200' height='1200' rx='96' fill='url(%23g)'/%3E%3Ctext x='600' y='570' text-anchor='middle' font-family='Arial,sans-serif' font-size='72' font-weight='800' fill='%23dc2626'%3EHi Photos%3C/text%3E%3Ctext x='600' y='655' text-anchor='middle' font-family='Arial,sans-serif' font-size='38' font-weight='600' fill='%239f1239'%3EText Post%3C/text%3E%3C/svg%3E";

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

export default function CreatePinView({ boards, taggableUsers = [], onCreatePin, onNavigateToTab }: CreatePinViewProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [category, setCategory] = useState("Architecture");
  const [tagsInput, setTagsInput] = useState("");
  const [targetBoardId, setTargetBoardId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [taggedUsers, setTaggedUsers] = useState<any[]>([]);


  const mentionSearch = (() => {
    const match = description.match(/@([\w .-]{0,24})$/);
    return match ? match[1].toLowerCase().trim() : null;
  })();
  const mentionSuggestions = mentionSearch === null ? [] : taggableUsers
    .filter((u) => !taggedUsers.some(t => t.id === u.id))
    .filter((u) => (u.displayName || u.id || "").toLowerCase().includes(mentionSearch))
    .slice(0, 6);

  const addTaggedUser = (selected: any) => {
    setTaggedUsers(prev => prev.some(u => u.id === selected.id) ? prev : [...prev, selected]);
    const label = `@${(selected.displayName || selected.id || "user").replace(/\s+/g, "")}`;
    setDescription(prev => prev.replace(/@[\w .-]{0,24}$/, label + " "));
  };

  // New Media & Upload States
  const [uploadMethod, setUploadMethod] = useState<"file" | "url">("file");
  const [attachmentSheetOpen, setAttachmentSheetOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mediaType, setMediaType] = useState<"image" | "video" | "audio" | "text">("text");
  const formRef = useRef<HTMLFormElement>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const [processingMedia, setProcessingMedia] = useState(false);
  const resolvedImageUrl = useResolvedMediaUrl(imageUrl);
  const resolvedVideoUrl = useResolvedMediaUrl(videoUrl);
  const resolvedAudioUrl = useResolvedMediaUrl(audioUrl);

  // ✂ Image Cropping States
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [cropAspect, setCropAspect] = useState<number>(2/3); // 2:3 Pin Ratio default
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);

  // Drawing the Crop canvas
  const drawCropCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas || !imageRef.current) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = imageRef.current;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    const cw = canvas.width;
    const ch = canvas.height;
    const imgRatio = img.width / img.height;
    
    let drawWidth = cw * zoom;
    let drawHeight = (cw / imgRatio) * zoom;
    
    let x = (cw - drawWidth) / 2 + panX;
    let y = (ch - drawHeight) / 2 + panY;
    
    ctx.drawImage(img, x, y, drawWidth, drawHeight);

    // Bounding Crop Box Mask
    let cropW = 260;
    let cropH = cropW / cropAspect;
    if (cropH > ch - 40) {
      cropH = ch - 40;
      cropW = cropH * cropAspect;
    }
    
    const cropX = (cw - cropW) / 2;
    const cropY = (ch - cropH) / 2;

    // Dim out elements outside crop boundaries
    ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
    ctx.fillRect(0, 0, cw, cropY);
    ctx.fillRect(0, cropY + cropH, cw, ch - (cropY + cropH));
    ctx.fillRect(0, cropY, cropX, cropH);
    ctx.fillRect(cropX + cropW, cropY, cw - (cropX + cropW), cropH);

    // Stroke border
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cropX, cropY, cropW, cropH);
    
    // Aesthetic brackets
    ctx.fillStyle = "#ff2233";
    ctx.fillRect(cropX - 2, cropY - 2, 10, 3);
    ctx.fillRect(cropX - 2, cropY - 2, 3, 10);
    ctx.fillRect(cropX + cropW - 8, cropY - 2, 10, 3);
    ctx.fillRect(cropX + cropW - 1, cropY - 2, 3, 10);
    ctx.fillRect(cropX - 2, cropY + cropH - 1, 10, 3);
    ctx.fillRect(cropX - 2, cropY + cropH - 8, 3, 10);
    ctx.fillRect(cropX + cropW - 8, cropY + cropH - 1, 10, 3);
    ctx.fillRect(cropX + cropW - 1, cropY + cropH - 8, 3, 10);
  };

  useEffect(() => {
    if (!cropModalOpen || !resolvedImageUrl) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = resolvedImageUrl;
    img.onload = () => {
      imageRef.current = img;
      drawCropCanvas();
    };
  }, [cropModalOpen, resolvedImageUrl, zoom, panX, panY, cropAspect]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - panX, y: e.clientY - panY });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDragging) return;
    setPanX(e.clientX - dragStart.x);
    setPanY(e.clientY - dragStart.y);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 1) {
      setIsDragging(true);
      const touch = e.touches[0];
      setDragStart({ x: touch.clientX - panX, y: touch.clientY - panY });
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDragging || e.touches.length !== 1) return;
    const touch = e.touches[0];
    setPanX(touch.clientX - dragStart.x);
    setPanY(touch.clientY - dragStart.y);
  };

  const handleApplyCrop = () => {
    const canvas = canvasRef.current;
    if (!canvas || !imageRef.current) return;
    const cw = canvas.width;
    const ch = canvas.height;
    
    let cropW = 260;
    let cropH = cropW / cropAspect;
    if (cropH > ch - 40) {
      cropH = ch - 40;
      cropW = cropH * cropAspect;
    }
    
    const cropX = (cw - cropW) / 2;
    const cropY = (ch - cropH) / 2;

    const resultCanvas = document.createElement("canvas");
    resultCanvas.width = 600;
    resultCanvas.height = 600 / cropAspect;
    const rCtx = resultCanvas.getContext("2d");
    if (!rCtx) return;

    const cropImageData = canvas.getContext("2d")?.getImageData(cropX, cropY, cropW, cropH);
    if (cropImageData) {
      const tempCanvas = document.createElement("canvas");
      tempCanvas.width = cropW;
      tempCanvas.height = cropH;
      tempCanvas.getContext("2d")?.putImageData(cropImageData, 0, 0);
      
      rCtx.imageSmoothingEnabled = true;
      rCtx.imageSmoothingQuality = "high";
      rCtx.drawImage(tempCanvas, 0, 0, resultCanvas.width, resultCanvas.height);
    }

    const croppedBase64 = resultCanvas.toDataURL("image/jpeg", 0.85);
    setImageUrl(croppedBase64);
    setCropModalOpen(false);

    setStatusMsg({
      type: "success",
      text: "Succesfully cropped and frame-adjusted your pin image reference!"
    });
  };

  const user = auth?.currentUser;

  const handleApplyPreset = (preset: typeof INSPIRATIONAL_PRESETS[0]) => {
    setTitle(preset.title);
    setImageUrl(preset.imageUrl);
    setCategory(preset.category);
    setTagsInput(preset.tags);
    setMediaType("image");
    setVideoUrl("");
    setAudioUrl("");
    setUploadMethod("url");
    setStatusMsg({
      type: "success",
      text: "Preset applied! You can customize the description before saving."
    });
  };

  const handleAttachmentSelect = (type: string) => {
    switch (type) {
      case "gallery":
        setUploadMethod("file");
        setMediaType("image");
        // Trigger the hidden file input for gallery
        if (fileInputRef.current) fileInputRef.current.click();
        break;
      case "camera":
        setUploadMethod("file");
        setMediaType("image");
        // Trigger the hidden file input for camera
        if (fileInputRef.current) {
          fileInputRef.current.setAttribute("capture", "environment");
          fileInputRef.current.click();
        }
        break;
      case "document":
        setUploadMethod("file");
        setMediaType("image"); // Will handle doc separately
        if (fileInputRef.current) {
          fileInputRef.current.setAttribute("accept", ".pdf,.doc,.docx,.txt,.zip");
          fileInputRef.current.click();
        }
        break;
      case "audio":
        setUploadMethod("file");
        setMediaType("audio");
        if (fileInputRef.current) {
          fileInputRef.current.setAttribute("accept", "audio/*");
          fileInputRef.current.click();
        }
        break;
      case "ai":
        setUploadMethod("url");
        setMediaType("image");
        setStatusMsg({ type: "success", text: "Paste an AI-generated image URL below." });
        break;
      case "poll":
        setMediaType("text");
        setUploadMethod("url");
        setStatusMsg({ type: "success", text: "Create a poll-style post using the text editor below." });
        break;
      case "location":
      case "contact":
      case "event":
        setMediaType("text");
        setUploadMethod("url");
        setStatusMsg({ type: "success", text: `Type your ${type} info in the description below.` });
        break;
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isVideoFile = file.type.startsWith("video/");
    const isAudioFile = file.type.startsWith("audio/");
    const isImageFile = file.type.startsWith("image/");

    if (!isVideoFile && !isAudioFile && !isImageFile) {
      setStatusMsg({ type: "error", text: "Please choose a photo, video, or audio file." });
      e.target.value = "";
      return;
    }

    const nextMediaType = isVideoFile ? "video" : isAudioFile ? "audio" : "image";
    setProcessingMedia(true);
    setMediaType(nextMediaType);
    setStatusMsg({
      type: "success",
      text: `Uploading "${file.name}" (${formatMediaSize(file.size)}) into large-file media storage...`
    });

    try {
      let localMediaUrl = "";
      try {
        localMediaUrl = await uploadMediaFile(file);
      } catch (uploadError) {
        console.warn("Server media upload failed; falling back to browser storage:", uploadError);
        localMediaUrl = await saveMediaFile(file);
      }

      if (isVideoFile) {
        setVideoUrl(localMediaUrl);
        setAudioUrl("");
        try {
          const objectUrl = URL.createObjectURL(file);
          const thumbnail = await createVideoThumbnail(objectUrl);
          URL.revokeObjectURL(objectUrl);
          setImageUrl(thumbnail);
        } catch (thumbnailError) {
          console.warn("Video thumbnail generation failed; using fallback poster:", thumbnailError);
          setImageUrl(VIDEO_THUMBNAIL_FALLBACK);
        }
      } else if (isAudioFile) {
        setAudioUrl(localMediaUrl);
        setVideoUrl("");
        setImageUrl("https://images.unsplash.com/photo-1511379938547-c1f69419868d?auto=format&fit=crop&w=800&q=80");
      } else {
        setImageUrl(localMediaUrl);
        setVideoUrl("");
        setAudioUrl("");
      }

      setStatusMsg({
        type: "success",
        text: `${nextMediaType === "image" ? "Photo" : nextMediaType === "video" ? "Video" : "Audio"} ready: "${file.name}" (${formatMediaSize(file.size)}). Large files are stored outside the post document so they are not blocked by database size limits.`
      });
    } catch (err) {
      console.error(err);
      if (!isImageFile) {
        setStatusMsg({ type: "error", text: err instanceof Error ? err.message : "Could not store this large media file." });
        setProcessingMedia(false);
        return;
      }

      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64Str = reader.result as string;
        try {
          const compressedBase64 = await compressImage(base64Str, 1000, 1000, 0.7);
          setImageUrl(compressedBase64);
          setVideoUrl("");
          setAudioUrl("");
          setStatusMsg({ type: "success", text: `Photo ready "${file.name}" using compressed fallback storage.` });
        } catch {
          setStatusMsg({ type: "error", text: "Could not process this photo. Please try a different file." });
        } finally {
          setProcessingMedia(false);
        }
      };
      reader.onerror = () => {
        setStatusMsg({ type: "error", text: "Error reading the uploaded file." });
        setProcessingMedia(false);
      };
      reader.readAsDataURL(file);
      return;
    } finally {
      setProcessingMedia(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const postTitle = title.trim() || description.trim().split(/\s+/).slice(0, 8).join(" ") || "Untitled post";

    if (mediaType === "image" && !imageUrl.trim()) {
      setStatusMsg({ type: "error", text: "Please upload a photo or paste an image URL." });
      return;
    }

    if (mediaType === "video" && !videoUrl.trim()) {
      setStatusMsg({ type: "error", text: "Please upload a video or paste a video URL." });
      return;
    }

    if (mediaType === "audio" && !audioUrl.trim()) {
      setStatusMsg({ type: "error", text: "Please upload an audio file or paste an audio URL." });
      return;
    }

    if (mediaType === "text" && !description.trim()) {
      setStatusMsg({ type: "error", text: "Please write your post in the text box." });
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);

    const tags = tagsInput
      .split(",")
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length > 0);

    let thumbnailUrl = imageUrl.trim();
    if (mediaType === "video" && !thumbnailUrl && videoUrl.trim()) {
      try {
        thumbnailUrl = await createVideoThumbnail(resolvedVideoUrl || videoUrl.trim());
      } catch (thumbnailError) {
        console.warn("Could not generate thumbnail for linked video; using fallback poster:", thumbnailError);
        thumbnailUrl = VIDEO_THUMBNAIL_FALLBACK;
      }
    }

    const pinPayload = {
      title: postTitle,
      description: description.trim() || "",
      imageUrl: mediaType === "text" ? TEXT_POST_PLACEHOLDER_IMAGE : (thumbnailUrl || VIDEO_THUMBNAIL_FALLBACK),
      category,
      tags,
      videoUrl: videoUrl.trim() || "",
      audioUrl: audioUrl.trim() || "",
      mediaType: mediaType,
      taggedUserIds: taggedUsers.map((u) => u.id),
      taggedUsers: taggedUsers.map((u) => ({ id: u.id, displayName: u.displayName || "Hi Photos User", photoURL: u.photoURL }))
    };

    try {
      await onCreatePin(pinPayload, targetBoardId || undefined);
      setStatusMsg({
        type: "success",
        text: mediaType === "text" ? "Text post created! Taking you to Explore..." : "Post created! Taking you to Explore..."
      });
      setTimeout(() => {
        onNavigateToTab("explore");
      }, 1500);
    } catch (err: any) {
      console.error(err);
      setStatusMsg({
        type: "error",
        text: err.message || "Could not create the post. Please check your account and try again."
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="x-compose w-full max-w-3xl mx-auto min-h-full bg-black text-white animate-fade-in">
      <div className="x-compose-topbar">
        <button type="button" aria-label="Close composer" onClick={() => onNavigateToTab("explore")} className="x-compose-close"><X size={25}/></button>
        <button type="button" onClick={() => formRef.current?.requestSubmit()} disabled={submitting || processingMedia || (!description.trim() && mediaType === "text")} className="x-compose-post">{submitting ? "Posting…" : "Post"}</button>
      </div>

      <div className="x-compose-author">
        <img src={user?.photoURL || "https://api.dicebear.com/7.x/initials/svg?seed=Hi%20Photos"} alt="Your profile" className="h-11 w-11 rounded-full object-cover shrink-0" referrerPolicy="no-referrer" />
        <span className="sr-only">Create a post</span>
      </div>

      <div className="x-compose-steps mb-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          "1. Choose upload, link, or text",
          "2. Add a clear title",
          "3. Tap Create to share"
        ].map((step) => (
          <div key={step} className="flex items-center gap-2 rounded-2xl border border-red-100 bg-red-50/60 px-4 py-3 text-xs font-bold text-red-700">
            <Check size={14} className="shrink-0" />
            <span>{step}</span>
          </div>
        ))}
      </div>

      <div className="x-compose-layout grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Core Creation Form (Left 2-cols) */}
        <div className="x-compose-card col-span-1 lg:col-span-2 bg-black rounded-none border-0 p-3 md:p-5">
          
          {/* Method Selector Tabs */}
          <div className="x-compose-methods flex gap-2 mb-6 border-b border-gray-100 pb-4">
            <button
              type="button"
              onClick={() => setAttachmentSheetOpen(true)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                uploadMethod === "file" && mediaType !== "text"
                  ? "bg-red-600 text-white shadow-xs"
                  : "bg-gray-100 hover:bg-gray-150 text-gray-650"
              }`}
            >
              📎 Upload
            </button>
            <button
              type="button"
              onClick={() => {
                setUploadMethod("url");
                setImageUrl("");
                setVideoUrl("");
                setAudioUrl("");
                setMediaType("image");
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                uploadMethod === "url" && mediaType !== "text"
                  ? "bg-red-600 text-white shadow-xs"
                  : "bg-gray-100 hover:bg-gray-150 text-gray-650"
              }`}
            >
              Paste a link
            </button>
            <button
              type="button"
              onClick={() => {
                setUploadMethod("url");
                setImageUrl("");
                setVideoUrl("");
                setAudioUrl("");
                setMediaType("text");
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                mediaType === "text"
                  ? "bg-red-600 text-white shadow-xs"
                  : "bg-gray-100 hover:bg-gray-150 text-gray-650"
              }`}
            >
              Write text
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

          <form ref={formRef} onSubmit={handleSubmit} className="space-y-4 x-compose-form">
            
            {/* Split row for preview and direct fields */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                         {/* Preview Box */}
              <div className="x-compose-preview col-span-1 md:col-span-1 flex flex-col justify-between items-center bg-gray-50 border border-dashed border-gray-200 rounded-3xl p-4 text-center min-h-[180px] md:h-full relative overflow-hidden group">
                {processingMedia && (
                  <div className="absolute inset-0 bg-white/95 backdrop-blur-xs flex flex-col items-center justify-center p-4 z-10 animate-fade-in">
                    <div className="relative w-12 h-12 flex items-center justify-center">
                      <span className="absolute w-12 h-12 rounded-full border-4 border-red-150 border-t-red-600 animate-spin"></span>
                      <Sparkles className="text-red-500 animate-pulse w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-bold text-gray-800 mt-4 block">Optimizing Media</span>
                    <span className="text-[9px] text-gray-400 mt-1 block leading-tight">Uploading and optimizing videos with FFmpeg...</span>
                    
                    {/* Progress Bar Animation */}
                    <div className="w-24 bg-gray-100 h-1 rounded-full overflow-hidden mt-3">
                      <div className="bg-red-650 h-full w-2/3 rounded-full animate-pulse"></div>
                    </div>
                  </div>
                )}

                {mediaType === "text" ? (
                  <div className="my-auto w-full rounded-3xl border border-red-100 bg-linear-to-br from-red-50 via-white to-rose-50 p-5 text-left shadow-inner">
                    <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[9px] font-black uppercase tracking-widest text-red-600 shadow-xs">
                      <FileText size={11} /> Text Post
                    </div>
                    <h3 className="text-lg font-black leading-tight text-gray-950 break-words">
                      {title.trim() || "Your text post title"}
                    </h3>
                    <p className="mt-3 line-clamp-6 whitespace-pre-wrap text-xs leading-relaxed text-gray-600 break-words">
                      {description.trim() || "Write words, thoughts, quotes, updates, or announcements. They will appear on the feed as a styled card."}
                    </p>
                  </div>
                ) : mediaType === "video" && resolvedVideoUrl.trim() ? (
                  <video
                    src={resolvedVideoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-cover rounded-xl"
                  />
                ) : mediaType === "audio" && resolvedAudioUrl.trim() ? (
                  <div className="my-auto w-full rounded-3xl border border-purple-100 bg-linear-to-br from-purple-50 via-white to-pink-50 p-5 text-center shadow-inner">
                    <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-purple-600 text-white shadow-lg">
                      <Music size={24} />
                    </div>
                    <p className="mb-3 text-xs font-black uppercase tracking-widest text-purple-700">Audio upload ready</p>
                    <audio src={resolvedAudioUrl} controls className="w-full" />
                  </div>
                ) : imageUrl.trim() ? (
                  <div className="relative w-full h-full flex flex-col justify-between items-center bg-gray-50">
                    <div className="w-full relative group grow max-h-[140px] overflow-hidden rounded-xl bg-gray-105 mb-2">
                      <img 
                        src={resolvedImageUrl || imageUrl}
                        alt="Aesthetic preview" 
                        className="w-full h-full object-cover rounded-xl"
                        onError={() => {
                          setStatusMsg({ type: "error", text: "Target Photo link could not be loaded. Please enter a valid photographic URL link." });
                        }}
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-black/65 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[9px] font-bold">
                        AESTHETIC PREVIEW
                      </div>
                    </div>
                    <button
                      id="crop-image-trigger-btn"
                      type="button"
                      onClick={() => {
                        setCropModalOpen(true);
                        setZoom(1);
                        setPanX(0);
                        setPanY(0);
                      }}
                      className="w-full py-2 bg-black hover:bg-neutral-800 text-white rounded-xl text-[10px] font-bold uppercase tracking-widest transition-colors cursor-pointer"
                    >
                      ✂ Crop photo
                    </button>
                  </div>
                ) : (
                  <div className="my-auto flex flex-col items-center">
                    <ImageIcon className="text-gray-300 w-12 h-12 mb-2 animate-pulse" />
                    <span className="text-[11px] text-gray-400 font-sans">
                      Preview appears here
                    </span>
                  </div>
                )}
              </div>
 
              {/* URL & Title inputs */}
              <div className="x-compose-fields col-span-2 space-y-4">
                {mediaType === "text" ? (
                  <div className="rounded-2xl border border-red-100 bg-red-50/70 p-4 text-xs text-red-800">
                    <p className="font-black uppercase tracking-wider">Text post</p>
                    <p className="mt-1 leading-relaxed">Just add a title and write your message below. It will appear as a clean card in Explore.</p>
                  </div>
                ) : uploadMethod === "file" ? (
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5 font-mono">
                      Choose a file
                    </label>
                    <label className={`flex flex-col justify-center items-center w-full px-4 py-8 rounded-2xl border-2 border-dashed border-gray-200 cursor-pointer text-center group transition-colors ${
                      processingMedia ? "bg-red-500/5 border-red-300 pointer-events-none" : "hover:border-red-500/40 hover:bg-neutral-50/50"
                    }`}>
                      <div className="relative">
                        <ImageIcon className={`text-gray-400 w-8 h-8 mb-2 transition-colors ${processingMedia ? "text-red-500 animate-bounce" : "group-hover:text-red-500"}`} />
                        {processingMedia && (
                          <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-red-600"></span>
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-gray-700">
                        {processingMedia ? "Uploading & optimizing media..." : "Tap to upload from your device"}
                      </span>
                      <span className="text-[10px] text-gray-450 mt-1">Large videos are optimized to playable MP4 when the server has FFmpeg.</span>
                      <input
                        type="file"
                        accept="image/*,video/*,audio/*"
                        onChange={handleFileChange}
                        className="hidden"
                        disabled={processingMedia}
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
                          setAudioUrl("");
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
                          setAudioUrl("");
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          mediaType === "video"
                            ? "bg-neutral-850 text-white"
                            : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                        }`}
                      >
                        🎥 Video
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMediaType("audio");
                          setImageUrl("");
                          setVideoUrl("");
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                          mediaType === "audio"
                            ? "bg-neutral-850 text-white"
                            : "bg-gray-100 text-gray-500 hover:bg-gray-200"
                        }`}
                      >
                        🎵 Audio
                      </button>
                    </div>

                    {mediaType === "image" ? (
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                          Photo link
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
                    ) : mediaType === "video" ? (
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                          Video link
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
                    ) : (
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                          Audio link
                        </label>
                        <input
                          id="pin-audio-url-input"
                          type="url"
                          required
                          placeholder="https://example.com/audio.mp3"
                          value={audioUrl}
                          onChange={(e) => setAudioUrl(e.target.value)}
                          className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-1.5 focus:ring-red-600/30 text-sm font-mono text-gray-700 bg-gray-50/50"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                    Title
                  </label>
                  <input
                    id="pin-title-input"
                    type="text"
                    required
                    maxLength={100}
                    placeholder="Example: My cozy room idea"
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
                  {mediaType === "text" ? "Write your post" : "Description (optional)"}
                </label>
                <div className="relative">
                  <textarea
                    id="pin-desc-input"
                    rows={mediaType === "text" ? 8 : 3}
                    maxLength={mediaType === "text" ? 950 : 500}
                    placeholder={mediaType === "text" ? "What’s happening?" : "Add a caption..."}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="x-compose-textarea w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-1.5 focus:ring-red-600/30 text-sm text-gray-900 resize-none"
                  />
                  {mentionSuggestions.length > 0 && (
                    <div className="absolute z-20 left-2 right-2 top-full mt-1 rounded-2xl border border-red-100 bg-white shadow-xl overflow-hidden">
                      {mentionSuggestions.map((candidate) => (
                        <button key={candidate.id} type="button" onClick={() => addTaggedUser(candidate)} className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-red-50 text-xs">
                          <img src={candidate.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${candidate.id}`} alt={candidate.displayName} className="w-7 h-7 rounded-full object-cover" />
                          <span className="font-bold">{candidate.displayName || "Hi Photos User"}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {taggedUsers.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {taggedUsers.map((tagged) => (
                      <button key={tagged.id} type="button" onClick={() => setTaggedUsers(prev => prev.filter(u => u.id !== tagged.id))} className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-bold text-red-700 border border-red-100">
                        <AtSign size={10} />{tagged.displayName || "User"}<X size={10} />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Inputs row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                    Category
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
                    Tags (optional)
                  </label>
                  <input
                    id="pin-tags-input"
                    type="text"
                    placeholder="e.g. cozy, room, travel"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-1.5 focus:ring-red-600/30 text-sm text-gray-900"
                  />
                </div>
              </div>

              {/* Folder Board assignment row */}
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                  Save to a board (optional)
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
                    <option value="">No board — post to Explore</option>
                    {boards.map((b) => (
                      <option key={b.id} value={b.id}>
                        Save inside \"{b.name}\"
                      </option>
                    ))}
                  </select>
                </div>
                {boards.length === 0 && (
                  <span className="text-[10px] text-gray-400 pl-1 mt-1 block">
                    You can create boards later from your profile.
                  </span>
                )}
              </div>

            </div>

            {/* Action buttons */}
            <div className="flex gap-2 justify-end pt-4 border-t border-gray-100">
              <button
                id="create-pin-submit-btn"
                type="submit"
                disabled={submitting || !title.trim() || (mediaType === "text" ? !description.trim() : mediaType === "audio" ? !audioUrl.trim() : (!imageUrl.trim() && !videoUrl.trim()))}
                className="px-8 py-3 bg-red-600 hover:bg-red-700 text-white font-bold text-sm rounded-full disabled:bg-gray-300 shadow-lg shadow-red-100 cursor-pointer transition-colors flex items-center justify-center gap-1.5"
              >
                {submitting ? (
                  <span className="inline-block w-4 h-4 rounded-full border-2 border-white/20 border-t-white animate-spin"></span>
                ) : (
                  <>
                    <Plus size={16} /> {mediaType === "text" ? "Post text" : "Create post"}
                  </>
                )}
              </button>
            </div>

            <div className="x-compose-reply"><span className="x-compose-globe">◎</span><span>Everyone can reply</span></div>
            <div className="x-compose-toolbar">
              <button type="button" aria-label="Add photo or video" onClick={() => setAttachmentSheetOpen(true)}><ImageIcon size={22}/></button>
              <button type="button" aria-label="Add video" onClick={() => { setMediaType("video"); setUploadMethod("file"); setAttachmentSheetOpen(true); }}><Video size={22}/></button>
              <button type="button" aria-label="Write text post" onClick={() => { setMediaType("text"); setUploadMethod("file"); }}><FileText size={21}/></button>
              <span className="x-compose-spacer"/>
              <span className="x-compose-char">{description.length}/950</span>
              <button type="button" className="x-compose-plus" onClick={() => setAttachmentSheetOpen(true)} aria-label="More media options"><Plus size={18}/></button>
            </div>
          </form>
        </div>

        {/* Preset Gallery Sidebar (Right 1-col) */}
        <div className="x-compose-presets col-span-1 space-y-6">
          <div className="bg-gray-50 border border-gray-150 rounded-3xl p-5">
            <h3 className="text-xs font-bold text-gray-900 uppercase tracking-widest mb-1.5 pl-0.5 flex items-center gap-1.5">
              <Sparkles size={14} className="text-red-500 fill-red-500/20" />
              <span>Examples</span>
            </h3>
            <p className="text-[11px] text-gray-400 pl-0.5 font-sans mb-4">
              Need a starting point? Pick one example, then edit the title or description.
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

      {/* ✂ INTERACTIVE PHOTO CROP MODAL OVERLAY */}
      {cropModalOpen && imageUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center p-4">
          <div className="bg-white text-gray-900 rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-gray-100 animate-scale-in flex flex-col items-center text-center">
            
            <div className="w-full flex items-center justify-between pb-3 border-b border-gray-100 mb-4">
              <div className="text-left">
                <h3 className="text-sm font-bold text-gray-900 tracking-tight">Adjust & Crop Pin Image</h3>
                <p className="text-[10px] text-gray-400 mt-0.5">Drag direct on the image to pan. Use Zoom slider to adjust.</p>
              </div>
              <button
                type="button"
                onClick={() => setCropModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 font-bold text-xs cursor-pointer"
              >
                ✕ Cancel
              </button>
            </div>

            {/* Interactive Crop Stage Canvas */}
            <div className="relative bg-neutral-900 rounded-2xl overflow-hidden cursor-move border border-neutral-800 shadow-inner">
              <canvas
                ref={canvasRef}
                width={400}
                height={350}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleMouseUp}
                className="block max-w-full h-auto"
              />
            </div>

            {/* Controls panel */}
            <div className="w-full mt-4 space-y-4">
              
              {/* Zoom slider */}
              <div className="space-y-1 text-left">
                <div className="flex items-center justify-between text-[10px] font-bold text-gray-500 uppercase font-mono">
                  <span>Zoom Scale</span>
                  <span>{zoom.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="3"
                  step="0.05"
                  value={zoom}
                  onChange={(e) => setZoom(parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-gray-100 rounded-lg appearance-none cursor-pointer accent-red-600"
                />
              </div>

              {/* Aspect ratio selectors */}
              <div className="space-y-1.5 text-left">
                <span className="block text-[10px] font-bold text-gray-500 uppercase font-mono">Aspect Ratio Preset</span>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { label: "2:3 (Pinterest standard)", value: 2/3 },
                    { label: "1:1 (Square Grid)", value: 1/1 },
                    { label: "4:5 (Cozy frame)", value: 4/5 },
                  ].map((aspect) => (
                    <button
                      key={aspect.label}
                      type="button"
                      onClick={() => {
                        setCropAspect(aspect.value);
                        setPanX(0); // reset offset
                        setPanY(0);
                      }}
                      className={`grow py-1.5 px-2.5 rounded-xl text-[10px] font-bold transition-all border cursor-pointer ${
                        Math.abs(cropAspect - aspect.value) < 0.01
                          ? "bg-black text-white border-black"
                          : "bg-gray-50 hover:bg-gray-100 text-gray-650 border-gray-200"
                      }`}
                    >
                      {aspect.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 pt-4 border-t border-gray-100 justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPanX(0);
                    setPanY(0);
                  }}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold rounded-full cursor-pointer transition-colors"
                >
                  Reset Layout
                </button>
                <button
                  type="button"
                  onClick={handleApplyCrop}
                  className="px-6 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-full cursor-pointer transition-colors shadow-sm"
                >
                  Apply & Crop
                </button>
              </div>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}
