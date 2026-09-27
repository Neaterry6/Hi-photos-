import React, { useEffect, useRef, useState } from "react";
import { Pin, Board } from "../types";
import { Heart, Folder, Check, Download, ImageOff, Share2, FileText, Music, Volume2, VolumeX } from "lucide-react";
import { auth } from "../firebase_auth";
import { formatCompactCount } from "../utils/formatCounts";
import { useResolvedMediaUrl } from "../utils/mediaStorage";
import { getSafeDisplayName, getSafeInitial } from "../utils/pinDisplay";

interface PinCardProps {
  pin: Pin;
  onClick: () => void;
  boards: Board[];
  onSaveToBoard: (pinId: string, boardId: string) => Promise<void>;
  onLikeToggle?: (pinId: string) => Promise<void>;
  onViewUserProfile?: (userId: string, userName: string, userAvatar?: string) => void;
  onSharePin?: (pin: Pin) => void;
}

const getPinLikesTotal = (pin: Pin) => Math.max(pin.likedBy?.length || 0, pin.likesCount || 0);

export default function PinCard({ pin, onClick, boards, onSaveToBoard, onLikeToggle, onViewUserProfile, onSharePin }: PinCardProps) {
  const [showBoardDropdown, setShowBoardDropdown] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [videoInView, setVideoInView] = useState(false);
  const [videoMuted, setVideoMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const user = auth?.currentUser;
  const [imageFailed, setImageFailed] = useState(false);
  const fallbackImage = "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=900&q=80";
  const authorName = getSafeDisplayName(pin.authorName);
  const authorInitial = getSafeInitial(authorName);
  const resolvedImageUrl = useResolvedMediaUrl(pin.imageUrl);
  const resolvedVideoUrl = useResolvedMediaUrl(pin.videoUrl);
  const resolvedAudioUrl = useResolvedMediaUrl(pin.audioUrl);
  const shouldPlayVideo = Boolean(pin.mediaType === "video" && pin.videoUrl && (videoInView || hovered));

  useEffect(() => {
    if (pin.mediaType !== "video") return;
    const target = cardRef.current;
    if (!target || typeof IntersectionObserver === "undefined") {
      setVideoInView(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      setVideoInView(entry.isIntersecting && entry.intersectionRatio >= 0.45);
    }, { threshold: [0, 0.45, 0.7] });

    observer.observe(target);
    return () => observer.disconnect();
  }, [pin.id, pin.mediaType]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (shouldPlayVideo) {
      video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  }, [shouldPlayVideo, resolvedVideoUrl, pin.videoUrl]);

  // Check if liked by logged in user
  const isLiked = user ? pin.likedBy?.includes(user.uid) : false;

  // Find boards that already contain this pin
  const savedBoards = boards.filter(b => b.pinIds?.includes(pin.id));
  const isSavedAnywhere = savedBoards.length > 0;

  const handleSave = async (boardId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    await onSaveToBoard(pin.id, boardId);
    setShowBoardDropdown(false);
  };

  const handleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) return;
    if (onLikeToggle) {
      await onLikeToggle(pin.id);
    }
  };

  return (
    <div
      ref={cardRef}
      id={`pin-${pin.id}`}
      className="masonry-grid-item w-full relative group cursor-pointer animate-fade-in break-inside-avoid focus:outline-hidden focus-visible:ring-2 focus-visible:ring-red-650 focus-visible:ring-offset-2 rounded-3xl"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setShowBoardDropdown(false);
      }}
      tabIndex={0}
      role="button"
      aria-label={`Visual item: ${pin.title}`}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          const target = e.target as HTMLElement;
          if (target.closest("button") || target.closest("a") || target.closest("input")) return;
          e.preventDefault();
          onClick();
        }
      }}
    >
      {/* Absolute image container */}
      <div className="relative overflow-hidden rounded-3xl bg-gray-100 transition-all duration-300 shadow-xs hover:shadow-md border border-gray-100">
        {pin.mediaType === "text" ? (
          <div className="relative min-h-64 overflow-hidden bg-linear-to-br from-red-50 via-white to-rose-50 p-5 flex flex-col justify-between border border-red-100">
            <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-red-200/40 blur-2xl" />
            <div className="absolute -left-10 bottom-8 h-24 w-24 rounded-full bg-rose-200/40 blur-2xl" />
            <div className="relative z-10">
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-[9px] font-black uppercase tracking-widest text-red-600 shadow-xs">
                <FileText size={10} /> Text Post
              </div>
              <h3 className="text-lg font-black leading-tight text-gray-950 break-words line-clamp-4">{pin.title}</h3>
              {pin.description && (
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-gray-700 break-words line-clamp-8">
                  {pin.description}
                </p>
              )}
            </div>
          </div>
        ) : pin.mediaType === "video" && pin.videoUrl ? (
          <div className="relative w-full aspect-[4/5] overflow-hidden bg-black flex items-center justify-center">
            <video
              ref={videoRef}
              src={resolvedVideoUrl || pin.videoUrl}
              poster={imageFailed ? fallbackImage : (resolvedImageUrl || pin.imageUrl || fallbackImage)}
              muted={videoMuted}
              loop
              playsInline
              preload="metadata"
              className={`w-full h-full object-cover transition-transform duration-500 ${shouldPlayVideo ? "scale-[1.025]" : "scale-100"}`}
              onClick={(event) => event.stopPropagation()}
              onError={() => setImageFailed(true)}
            />
            <div className="absolute top-3 right-3 bg-red-600/90 text-[10px] font-sans font-black text-white px-2.5 py-1 rounded-full flex items-center gap-1 shadow-sm border border-white/20 pointer-events-none">
              <span>{shouldPlayVideo ? "▶" : "▣"}</span>
              <span>{shouldPlayVideo ? "PLAYING" : "VIDEO"}</span>
            </div>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setVideoMuted(prev => !prev);
              }}
              className="absolute bottom-3 left-3 z-30 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-md border border-white/20 hover:bg-black/80 transition-colors cursor-pointer"
              aria-label={videoMuted ? "Unmute video" : "Mute video"}
              title={videoMuted ? "Unmute video" : "Mute video"}
            >
              {videoMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
          </div>
        ) : pin.mediaType === "audio" && pin.audioUrl ? (
          <div className="relative min-h-64 overflow-hidden bg-linear-to-br from-purple-950 via-fuchsia-900 to-black p-5 flex flex-col justify-between text-white">
            <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-pink-500/30 blur-2xl" />
            <div className="absolute -left-8 bottom-8 h-28 w-28 rounded-full bg-purple-400/30 blur-2xl" />
            <div className="relative z-10">
              <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[9px] font-black uppercase tracking-widest text-white shadow-xs">
                <Music size={10} /> Audio
              </div>
              <h3 className="text-lg font-black leading-tight break-words line-clamp-4">{pin.title}</h3>
              {pin.description && <p className="mt-3 text-sm leading-relaxed text-white/80 line-clamp-5">{pin.description}</p>}
            </div>
            <audio src={resolvedAudioUrl || pin.audioUrl} controls className="relative z-10 mt-6 w-full" onClick={(e) => e.stopPropagation()} />
          </div>
        ) : (
          <div className="relative min-h-40 bg-gray-100">
            <img
              src={imageFailed ? fallbackImage : (resolvedImageUrl || pin.imageUrl || fallbackImage)}
              alt={pin.title}
              loading="lazy"
              className="w-full object-cover h-auto min-h-40 transition-transform duration-500 group-hover:scale-[1.025]"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
            />
            {imageFailed && (
              <div className="absolute inset-x-3 bottom-3 bg-white/90 text-gray-700 rounded-full px-3 py-1 text-[10px] font-bold flex items-center gap-1.5 shadow-sm">
                <ImageOff size={11} />
                <span>Showing clean fallback image</span>
              </div>
            )}
          </div>
        )}

        {/* Real-time Likes and Saves Counters (Persistent badge over image, hides on hover) */}
        <div className="absolute bottom-3 right-3 bg-black/70 backdrop-blur-md text-white text-[10px] font-sans font-bold px-2.5 py-1 rounded-full flex items-center gap-2 z-20 shadow-xs select-none pointer-events-none transition-all duration-350 group-hover:scale-90 group-hover:opacity-0 group-focus-within:scale-90 group-focus-within:opacity-0">
          <span className="flex items-center gap-1">
            <Heart size={10} className="text-red-500" fill="currentColor" />
            {formatCompactCount(getPinLikesTotal(pin))}
          </span>
          <span className="w-px h-2.5 bg-white/20"></span>
          <span className="flex items-center gap-1">
            <Check size={10} className="text-emerald-400" />
            {formatCompactCount(savedBoards.length)}
          </span>
        </div>

        {/* Hover / Overlay Sheet */}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 duration-250 flex flex-col justify-between p-4 z-10 transition-all">
          
          {/* Top Actions: Board Selection and Save */}
          <div className="flex items-center justify-between gap-1 relative">
            {/* Quick Board Selector Dropdown */}
            {user && (
              <div className="relative">
                <button
                  id={`board-select-${pin.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowBoardDropdown(!showBoardDropdown);
                  }}
                  className="bg-white/90 hover:bg-white text-gray-800 text-xs font-semibold py-2 px-3 rounded-full flex items-center gap-1 shadow-md transition-colors cursor-pointer"
                >
                  <Folder size={12} />
                  <span className="max-w-[70px] truncate">
                    {savedBoards.length > 0 ? savedBoards[0].name : "Select"}
                  </span>
                  <span className="text-[10px] text-gray-500">▼</span>
                </button>

                {showBoardDropdown && (
                  <div className="absolute top-9 left-0 w-44 bg-white rounded-2xl shadow-xl py-1.5 z-30 border border-gray-100 text-sm animate-fade-in">
                    <p className="text-[10px] font-bold text-gray-400 px-3 py-1 uppercase tracking-wider">
                      Save to board
                    </p>
                    {boards.length === 0 ? (
                      <p className="text-xs text-gray-500 px-3 py-2 italic">
                        No boards created. Create one in Profile tab!
                      </p>
                    ) : (
                      <div className="max-h-36 overflow-y-auto">
                        {boards.map((b) => {
                          const contains = b.pinIds?.includes(pin.id);
                          return (
                            <button
                              id={`board-option-${b.id}-${pin.id}`}
                              key={b.id}
                              onClick={(e) => handleSave(b.id, e)}
                              className="w-full text-left px-3 py-2 text-xs hover:bg-red-50 text-gray-800 flex items-center justify-between font-medium cursor-pointer"
                            >
                              <span className="truncate pr-2">{b.name}</span>
                              {contains && <Check size={12} className="text-red-500 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Red Fast-Save button */}
            {user && (
              <button
                id={`save-pin-fast-${pin.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (boards.length > 0) {
                    // Save to first board directly
                    handleSave(boards[0].id, e);
                  } else {
                    // Fallback to trigger dropdown
                    setShowBoardDropdown(true);
                  }
                }}
                className={`py-2 px-4 rounded-full text-xs font-bold transition-all shadow-md cursor-pointer ${
                  isSavedAnywhere
                    ? "bg-black text-white hover:bg-black/80"
                    : "bg-red-600 text-white hover:bg-red-700"
                }`}
              >
                {isSavedAnywhere ? "Saved" : "Save"}
              </button>
            )}
          </div>

          {/* Bottom Actions: Like count and Creator info */}
          <div className="flex items-center justify-between text-white mt-auto">
            {/* Creator info */}
            <div 
              className="flex items-center gap-2 max-w-[70%] cursor-pointer hover:opacity-85"
              onClick={(e) => {
                e.stopPropagation();
                if (onViewUserProfile) {
                  onViewUserProfile(pin.authorId, authorName, pin.authorAvatar);
                }
              }}
            >
              {pin.authorAvatar ? (
                <img
                  src={pin.authorAvatar}
                  alt={authorName}
                  className="w-6 h-6 rounded-full object-cover border border-white/20 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-6 h-6 rounded-full bg-red-500 flex items-center justify-center font-bold text-[10px] shrink-0">
                  {authorInitial}
                </div>
              )}
              <span className="text-xs font-medium truncate drop-shadow-sm">
                {authorName}
              </span>
            </div>

            {/* Action buttons list */}
            <div className="flex items-center gap-1.5 ml-auto">
              <button
                id={`share-card-pin-${pin.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSharePin?.(pin);
                }}
                title="Share Post"
                className="w-8 h-8 rounded-full flex items-center justify-center bg-white/20 text-white hover:bg-white/40 transition-colors cursor-pointer"
              >
                <Share2 size={13} />
              </button>

              <button
                id={`download-card-pin-${pin.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  const link = document.createElement("a");
                  link.href = pin.mediaType === "video" ? (resolvedVideoUrl || pin.videoUrl || pin.imageUrl) : pin.mediaType === "audio" ? (resolvedAudioUrl || pin.audioUrl || pin.imageUrl) : (resolvedImageUrl || pin.imageUrl);
                  link.target = "_blank";
                  link.download = `${pin.title || "hi-photos-post"}`;
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                }}
                title="Download Media"
                className="w-8 h-8 rounded-full flex items-center justify-center bg-white/20 text-white hover:bg-white/40 transition-colors cursor-pointer"
              >
                <Download size={13} />
              </button>

              {user && (
                <button
                  id={`like-pin-${pin.id}`}
                  onClick={handleLike}
                  className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    isLiked 
                      ? "bg-red-600 text-white shadow-md hover:bg-red-700" 
                      : "bg-white/20 text-white hover:bg-white/40"
                  }`}
                >
                  <Heart size={14} fill={isLiked ? "currentColor" : "none"} />
                </button>
              )}
            </div>
          </div>

        </div>
      </div>

      {/* Under-Card static description (Visible at all times like hi photos layout) */}
      <div className="mt-2 px-1 pb-1">
        <h3 className="text-xs font-semibold text-gray-800 line-clamp-1 leading-tight">
          {pin.title}
        </h3>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onViewUserProfile?.(pin.authorId, authorName, pin.authorAvatar);
          }}
          className="mt-1 flex max-w-full items-center gap-1.5 text-[10px] font-semibold text-gray-500 hover:text-red-600 transition-colors cursor-pointer"
          title={`View ${authorName}'s profile`}
        >
          {pin.authorAvatar ? (
            <img
              src={pin.authorAvatar}
              alt={authorName}
              className="h-4 w-4 rounded-full object-cover border border-gray-100 shrink-0"
              referrerPolicy="no-referrer"
            />
          ) : (
            <span className="h-4 w-4 rounded-full bg-red-500 text-white flex items-center justify-center text-[8px] font-bold shrink-0">
              {authorInitial}
            </span>
          )}
          <span className="truncate">{authorName}</span>
        </button>
        {pin.category && (
          <p className="text-[10px] font-medium text-gray-400 mt-0.5 uppercase tracking-wide">
            {pin.category}
          </p>
        )}
      </div>
    </div>
  );
}
