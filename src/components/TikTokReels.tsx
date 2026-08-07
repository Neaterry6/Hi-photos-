import React, { useRef, useState, useEffect, useCallback } from "react";
import { Heart, MessageCircle, Share2, Bookmark, Music, Play, Pause, Volume2, VolumeX, MoreVertical, BadgeCheck, Film } from "lucide-react";
import { Pin } from "../types";

interface TikTokReelsProps {
  reels: Pin[];
  currentUserId?: string;
  onLike: (pinId: string) => void;
  onComment: (pinId: string) => void;
  onShare: (pinId: string) => void;
}

interface ReelItemProps {
  pin: Pin;
  isActive: boolean;
  currentUserId?: string;
  onLike: (pinId: string) => void;
  onComment: (pinId: string) => void;
  onShare: (pinId: string) => void;
}

function ReelItem({ pin, isActive, currentUserId, onLike, onComment, onShare }: ReelItemProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showPauseIcon, setShowPauseIcon] = useState(false);
  const pauseTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const isLiked = liked || pin.likedBy?.includes(currentUserId || "") || false;
  const likes = (pin.likesCount || 0) + (isLiked && !liked ? 0 : liked ? 1 : 0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (isActive) {
      video.currentTime = 0;
      const playPromise = video.play();
      if (playPromise) playPromise.catch(() => {});
      setPlaying(true);
    } else {
      video.pause();
      setPlaying(false);
    }
  }, [isActive]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
      setPlaying(true);
    } else {
      video.pause();
      setPlaying(false);
    }
    setShowPauseIcon(true);
    if (pauseTimeoutRef.current) clearTimeout(pauseTimeoutRef.current);
    pauseTimeoutRef.current = setTimeout(() => setShowPauseIcon(false), 800);
  }, []);

  const toggleMute = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  }, []);

  const handleLike = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setLiked(prev => !prev);
    onLike(pin.id);
  }, [pin.id, onLike]);

  return (
    <div className="relative w-full h-full snap-start snap-always bg-black overflow-hidden">
      {/* Video / Embed / Poster */}
      {pin.videoUrl ? (
        <video
          ref={videoRef}
          src={pin.videoUrl}
          poster={pin.imageUrl}
          muted={muted}
          loop
          playsInline
          preload="auto"
          onClick={togglePlay}
          className="absolute inset-0 w-full h-full object-cover cursor-pointer"
        />
      ) : pin.embedUrl ? (
        <iframe
          src={pin.embedUrl}
          title={pin.title || "Reel"}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 w-full h-full border-0 bg-black"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-950">
          <div className="text-center text-white">
            <Film size={48} className="mx-auto mb-3 text-red-500" />
            <p className="text-sm font-bold">{pin.title || "Video Reel"}</p>
            <p className="text-xs text-gray-400 mt-1">Tap to view on source</p>
          </div>
        </div>
      )}

      {/* Play/Pause overlay */}
      {showPauseIcon && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
          <div className="w-16 h-16 rounded-full bg-black/40 flex items-center justify-center animate-pulse">
            {playing ? <Play size={28} className="text-white ml-1" fill="white" /> : <Pause size={28} className="text-white" />}
          </div>
        </div>
      )}

      {/* Gradient overlay bottom */}
      <div className="absolute bottom-0 left-0 right-0 h-80 bg-gradient-to-t from-black via-black/60 to-transparent pointer-events-none z-10" />

      {/* Bottom info */}
      <div className="absolute bottom-4 left-4 right-20 z-20 text-white">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-9 h-9 rounded-full bg-white/20 overflow-hidden border-2 border-white/30">
            <img src={pin.authorAvatar || `https://api.dicebear.com/7.x/adventurer/svg?seed=${pin.authorId}`} className="w-full h-full object-cover" />
          </div>
          <div>
            <p className="text-sm font-black flex items-center gap-1">
              {pin.authorName || "Creator"}
              <BadgeCheck size={13} className="text-blue-400" />
            </p>
            <p className="text-[10px] text-white/60">{pin.sourcePlatform || "Hi Photos"}</p>
          </div>
        </div>
        {pin.title && <h3 className="text-sm font-black mb-1 line-clamp-2">{pin.title}</h3>}
        {pin.description && <p className="text-xs text-white/70 line-clamp-2 mb-2">{pin.description}</p>}
        {pin.tags && pin.tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {pin.tags.slice(0, 4).map(tag => (
              <span key={tag} className="text-[10px] font-bold text-white/60">#{tag}</span>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2">
          <Music size={11} className="text-white/50" />
          <div className="overflow-hidden">
            <p className="text-[10px] text-white/50 animate-marquee whitespace-nowrap">{pin.title || "Original audio"}</p>
          </div>
        </div>
      </div>

      {/* Right side buttons (TikTok style) */}
      <div className="absolute right-3 bottom-24 z-20 flex flex-col items-center gap-5">
        {/* Like */}
        <button onClick={handleLike} className="flex flex-col items-center gap-1 cursor-pointer">
          <div className={`w-11 h-11 rounded-full flex items-center justify-center transition-all ${isLiked ? "bg-red-500/20 scale-110" : "bg-white/10"}`}>
            <Heart size={22} className={isLiked ? "text-red-500 fill-red-500" : "text-white"} />
          </div>
          <span className="text-[10px] font-bold text-white">{likes > 1000 ? `${(likes/1000).toFixed(1)}K` : likes}</span>
        </button>

        {/* Comment */}
        <button onClick={() => onComment(pin.id)} className="flex flex-col items-center gap-1 cursor-pointer">
          <div className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center">
            <MessageCircle size={22} className="text-white" />
          </div>
          <span className="text-[10px] font-bold text-white">{pin.comments?.length || 0}</span>
        </button>

        {/* Bookmark */}
        <button onClick={() => setSaved(!saved)} className="flex flex-col items-center gap-1 cursor-pointer">
          <div className={`w-11 h-11 rounded-full flex items-center justify-center transition-all ${saved ? "bg-yellow-500/20" : "bg-white/10"}`}>
            <Bookmark size={22} className={saved ? "text-yellow-400 fill-yellow-400" : "text-white"} />
          </div>
          <span className="text-[10px] font-bold text-white">Save</span>
        </button>

        {/* Share */}
        <button onClick={() => onShare(pin.id)} className="flex flex-col items-center gap-1 cursor-pointer">
          <div className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center">
            <Share2 size={22} className="text-white" />
          </div>
          <span className="text-[10px] font-bold text-white">Share</span>
        </button>

        {/* More */}
        <button className="flex flex-col items-center gap-1 cursor-pointer">
          <div className="w-11 h-11 rounded-full bg-white/10 flex items-center justify-center">
            <MoreVertical size={22} className="text-white" />
          </div>
        </button>
      </div>

      {/* Mute button */}
      <button onClick={toggleMute} className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-black/40 flex items-center justify-center cursor-pointer">
        {muted ? <VolumeX size={16} className="text-white" /> : <Volume2 size={16} className="text-white" />}
      </button>
    </div>
  );
}

export default function TikTokReels({ reels, currentUserId, onLike, onComment, onShare }: TikTokReelsProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const handleScroll = () => {
      const scrollTop = container.scrollTop;
      const height = container.clientHeight;
      const newIndex = Math.round(scrollTop / height);
      if (newIndex !== activeIndex && newIndex >= 0 && newIndex < reels.length) {
        setActiveIndex(newIndex);
      }
    };
    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, [reels.length, activeIndex]);

  if (reels.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-black">
        <div className="text-center text-white">
          <Film size={48} className="mx-auto mb-4 text-red-500" />
          <h3 className="text-lg font-black mb-2">No Reels Yet</h3>
          <p className="text-sm text-gray-400">Add TikTok, Instagram, or Facebook reel links to start watching!</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full overflow-y-scroll snap-y snap-mandatory snap-proximity scrollbar-hide"
      style={{ scrollSnapType: "y mandatory" }}
    >
      {reels.map((pin, index) => (
        <div key={pin.id} className="w-full h-full snap-start snap-always" style={{ minHeight: "100vh" }}>
          <ReelItem
            pin={pin}
            isActive={index === activeIndex}
            currentUserId={currentUserId}
            onLike={onLike}
            onComment={onComment}
            onShare={onShare}
          />
        </div>
      ))}
    </div>
  );
}
