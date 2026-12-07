import { safeStorage } from "../utils/browserStorage";
import React, { useState, useEffect } from "react";
import { Pin, PinComment, Board, UserProfile } from "../types";
import { 
  collection, 
  query, 
  orderBy, 
  onSnapshot, 
  addDoc, 
  doc, 
  getDoc,
  deleteDoc,
  updateDoc
} from "../firebase_auth";
import { auth, db, handleFirebaseError, OperationType } from "../firebase_auth";
import { formatCompactCount } from "../utils/formatCounts";
import { useResolvedMediaUrl } from "../utils/mediaStorage";
import { getSafeDisplayName, getSafeInitial } from "../utils/pinDisplay";
import { Heart, Send, Check, Download, ArrowLeft, Trash2, Share2, Flag, ShieldAlert, ImageOff, AtSign, FileText, Music } from "lucide-react";

interface PinDetailModalProps {
  pinId: string;
  pinsCatalog: Pin[];
  boards: Board[];
  onClose: () => void;
  onSaveToBoard: (pinId: string, boardId: string) => Promise<void>;
  onLikeToggle: (pinId: string) => Promise<void>;
  onSelectPin: (pinId: string) => void;
  onSelectTag?: (tag: string) => void;
  onViewUserProfile?: (userId: string, userName: string, userAvatar?: string) => void;
  onSharePin?: (pin: Pin) => void;
  onNotifyUser?: (targetUserId: string, payload: any) => void | Promise<void>;
  currentUserProfile?: UserProfile | null;
  usersCatalog?: UserProfile[];
}

export default function PinDetailModal({
  pinId,
  pinsCatalog,
  boards,
  onClose,
  onSaveToBoard,
  onLikeToggle,
  onSelectPin,
  onSelectTag,
  onViewUserProfile,
  onSharePin,
  onNotifyUser,
  currentUserProfile,
  usersCatalog = []
}: PinDetailModalProps) {
  const [comments, setComments] = useState<PinComment[]>([]);
  const [newCommentText, setNewCommentText] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);
  const [boardDropdownOpen, setBoardDropdownOpen] = useState(false);
  const [commentToDelete, setCommentToDelete] = useState<string | null>(null);
  const user = auth?.currentUser;
  const [imageFailed, setImageFailed] = useState(false);
  const fallbackImage = "https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1200&q=80";

  // New state variables for clipboard copying, sorting related pins, and reporting pins
  const [copied, setCopied] = useState(false);
  const [relatedSortBy, setRelatedSortBy] = useState<"default" | "newest" | "liked">("default");
  const [isReportingOpen, setIsReportingOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Inappropriate Content");
  const [reportDetails, setReportDetails] = useState("");
  const [submittingReport, setSubmittingReport] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [isSaveAnimating, setIsSaveAnimating] = useState(false);

  // Retrieve current active Pin from the catalog
  const pin = pinsCatalog.find((p) => p.id === pinId);
  const resolvedImageUrl = useResolvedMediaUrl(pin?.imageUrl);
  const resolvedVideoUrl = useResolvedMediaUrl(pin?.videoUrl);
  const resolvedAudioUrl = useResolvedMediaUrl(pin?.audioUrl);

  // Load comments in real-time
  useEffect(() => {
    if (!pinId) return;

    const localKey = `hi_photo_pin_comments_${pinId}`;
    try {
      const localComments = JSON.parse(safeStorage.getItem(localKey) || "[]");
      if (Array.isArray(localComments)) setComments(localComments);
    } catch {
      setComments([]);
    }

    const path = `pins/${pinId}/comments`;
    if (!db) return;
    const q = query(collection(db, "pins", pinId, "comments"), orderBy("createdAt", "desc"));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const loaded: PinComment[] = [];
      snapshot.forEach((doc) => {
        loaded.push({ id: doc.id, ...doc.data() } as PinComment);
      });
      setComments(prev => {
        const merged = [...loaded, ...prev].filter((comment, index, arr) => arr.findIndex(c => c.id === comment.id) === index);
        safeStorage.setItem(localKey, JSON.stringify(merged));
        return merged;
      });
    }, (error) => {
      console.warn("Supabase connection: comments offline mode.", error);
    });

    return () => unsubscribe();
  }, [pinId]);

  if (!pin) return null;

  // Derive "More Like This" (Related Pins by theme category, tags, or joint title terms)
  const getRelatedPins = () => {
    const activeTags = pin.tags?.map(t => t.toLowerCase()) || [];
    const titleKeywords = pin.title?.toLowerCase()
      .replace(/[^\w\s]/g, '')
      .split(/\s+/)
      .filter(w => w.length > 3) || [];

    const matches = pinsCatalog.filter((p) => {
      if (p.id === pin.id) return false;
      
      const categoryMatch = p.category && pin.category && p.category.toLowerCase() === pin.category.toLowerCase();
      const pTags = p.tags?.map(t => t.toLowerCase()) || [];
      const tagMatch = pTags.some(t => activeTags.includes(t));
      const pTitle = p.title?.toLowerCase() || "";
      const keywordMatch = titleKeywords.some(kw => pTitle.includes(kw));

      return categoryMatch || tagMatch || keywordMatch;
    });

    if (matches.length < 8) {
      const remaining = pinsCatalog.filter(
        (p) => p.id !== pin.id && !matches.some((m) => m.id === p.id)
      );
      const sortedRemaining = [...remaining].sort((a, b) => {
        const aCat = a.category === pin.category ? 1 : 0;
        const bCat = b.category === pin.category ? 1 : 0;
        return bCat - aCat;
      });
      return [...matches, ...sortedRemaining].slice(0, 8);
    }

    return matches.slice(0, 8);
  };

  const relatedPins = getRelatedPins();
  const authorName = getSafeDisplayName(pin.authorName);
  const authorInitial = getSafeInitial(authorName);
  const likesTotal = Math.max(pin.likedBy?.length || 0, pin.likesCount || 0);
  const commentsTotal = comments.length + (pin.commentBoostCount || 0);
  const getCommentAuthorProfile = (comment: PinComment) => usersCatalog.find(u => u.id === comment.userId);
  const getCommentAuthorName = (comment: PinComment) => getSafeDisplayName(getCommentAuthorProfile(comment)?.displayName || comment.userName, "Hi Photos user");
  const getCommentAuthorAvatar = (comment: PinComment) => getCommentAuthorProfile(comment)?.photoURL || comment.userAvatar;

  // Dynamically sort the related pins based on selected filter ("default", "newest" or "liked")
  const sortedRelatedPins = [...relatedPins].sort((a, b) => {
    if (relatedSortBy === "newest") {
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    } else if (relatedSortBy === "liked") {
      const aLikes = Math.max(a.likedBy?.length || 0, a.likesCount || 0);
      const bLikes = Math.max(b.likedBy?.length || 0, b.likesCount || 0);
      return bLikes - aLikes;
    }
    return 0; // Maintain natural default order
  });

  const isLiked = user ? pin.likedBy?.includes(user.uid) : false;
  const savedBoards = boards.filter(b => b.pinIds?.includes(pin.id));
  const isSavedAnywhere = savedBoards.length > 0;

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !newCommentText.trim()) return;

    setSubmittingComment(true);
    const commentId = "cmt_" + Math.random().toString(36).substr(2, 9);
    const path = `pins/${pinId}/comments`;
    const commentPayload = {
      id: commentId,
      userId: user.uid,
      userName: currentUserProfile?.displayName || user.displayName || user.email?.split("@")[0] || "Hi Photos user",
      userAvatar: currentUserProfile?.photoURL || user.photoURL || `https://api.dicebear.com/7.x/adventurer/svg?seed=${user.uid}`,
      text: newCommentText.trim(),
      createdAt: new Date().toISOString()
    };

    setComments(prev => {
      const next = [commentPayload, ...prev];
      safeStorage.setItem(`hi_photo_pin_comments_${pinId}`, JSON.stringify(next));
      return next;
    });
    setNewCommentText("");

    try {
      await addDoc(collection(db, "pins", pin.id, "comments"), commentPayload);
      await onNotifyUser?.(pin.authorId, {
        id: `notif_comment_${pin.id}_${commentId}`,
        type: "comment",
        title: `${commentPayload.userName} commented on your post`,
        message: commentPayload.text,
        pinId: pin.id
      });
    } catch (err) {
      handleFirebaseError(err, OperationType.CREATE, path);
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleDeleteComment = async (commentDocId: string) => {
    const path = `pins/${pinId}/comments/${commentDocId}`;
    setComments(prev => {
      const next = prev.filter(comment => comment.id !== commentDocId);
      safeStorage.setItem(`hi_photo_pin_comments_${pinId}`, JSON.stringify(next));
      return next;
    });
    try {
      await deleteDoc(doc(db, "pins", pin.id, "comments", commentDocId));
    } catch (err) {
      handleFirebaseError(err, OperationType.DELETE, path);
    }
  };

  const handleSaveToBoard = async (boardId: string) => {
    await onSaveToBoard(pin.id, boardId);
    setBoardDropdownOpen(false);
    setIsSaveAnimating(true);
    setTimeout(() => setIsSaveAnimating(false), 1500);
  };

  const handleDownload = () => {
    // Elegant download simulation/link opening
    const link = document.createElement("a");
    link.href = pin.mediaType === "video" ? (resolvedVideoUrl || pin.videoUrl || pin.imageUrl) : pin.mediaType === "audio" ? (resolvedAudioUrl || pin.audioUrl || pin.imageUrl) : (resolvedImageUrl || pin.imageUrl);
    link.target = "_blank";
    link.download = `${pin.title || "hi-photos-post"}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShare = () => {
    if (onSharePin) {
      onSharePin(pin);
      return;
    }

    const pinNumber = pinsCatalog ? pinsCatalog.findIndex((p: any) => p.id === pin.id) + 1 : 1;
    const shareUrl = `${window.location.origin}${window.location.pathname}?pinId=${pin.id}`;
    navigator.clipboard.writeText(`Hi Photos Pin ${pinNumber} — ${shareUrl}`).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(err => {
      console.error("Clipboard copy failed:", err);
    });
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setSubmittingReport(true);
    const reportId = "rep_" + Math.random().toString(36).substring(2, 9);
    const reportPayload = {
      id: reportId,
      pinId: pin.id,
      pinTitle: pin.title,
      reporterId: user.uid,
      reporterName: user.displayName || "Anonymous Reporter",
      reason: reportReason + (reportDetails.trim() ? `: ${reportDetails.trim()}` : ""),
      createdAt: new Date().toISOString()
    };

    try {
      await addDoc(collection(db, "reports"), reportPayload);
      setReportSuccess(true);
      setReportDetails("");
    } catch (err) {
      handleFirebaseError(err, OperationType.CREATE, "reports");
    } finally {
      setSubmittingReport(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs flex md:items-center justify-center overflow-y-auto p-0 md:p-6">
      
      {/* Container Card */}
      <div 
        id="pin-detail-card"
        className="relative bg-white w-full max-w-5xl rounded-none md:rounded-3xl shadow-2xl flex flex-col min-h-screen md:min-h-0 animate-fade-in text-gray-900 border border-gray-100"
      >
        
        {/* Floating Back Close Trigger on Mobile */}
        <div className="flex md:hidden items-center gap-3 p-4 border-b border-gray-100 sticky top-0 bg-white z-20">
          <button 
            id="mobile-close-pin-detail-btn"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-gray-100 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <span className="font-semibold text-sm truncate">Back to Explore</span>
        </div>

        {/* Outer Close Button Desktop */}
        <button
          id="desktop-close-pin-detail-btn"
          onClick={onClose}
          className="hidden md:flex absolute -top-12 right-0 bg-white/10 hover:bg-white/20 text-white rounded-full p-2 items-center justify-center transition-colors shadow-lg cursor-pointer"
        >
          ✕ Close
        </button>

        {/* Content Section: 2 Columns on Desktop */}
        <div className="grid grid-cols-1 md:grid-cols-2 grow">
          
          {/* Column 1: Media container (Image or Video) */}
          <div className="relative bg-neutral-950 flex items-center justify-center min-h-[300px] md:min-h-[500px] md:rounded-l-3xl overflow-hidden self-stretch">
            {pin.mediaType === "text" ? (
              <div className="m-6 w-full max-w-md rounded-[2rem] border border-red-100 bg-linear-to-br from-red-50 via-white to-rose-50 p-8 text-left shadow-2xl">
                <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[10px] font-black uppercase tracking-widest text-red-600 shadow-xs">
                  <FileText size={11} /> Text Post
                </div>
                <h2 className="text-3xl font-black leading-tight text-gray-950 break-words">{pin.title}</h2>
                {pin.description && (
                  <p className="mt-5 whitespace-pre-wrap text-sm leading-7 text-gray-700 break-words">{pin.description}</p>
                )}
              </div>
            ) : pin.mediaType === "video" && pin.videoUrl ? (
              <video
                src={resolvedVideoUrl || pin.videoUrl}
                controls
                autoPlay
                playsInline
                preload="metadata"
                className="w-full h-full max-h-[750px] object-contain"
              />
            ) : pin.mediaType === "audio" && pin.audioUrl ? (
              <div className="m-6 w-full max-w-md rounded-[2rem] border border-purple-400/20 bg-linear-to-br from-purple-950 via-fuchsia-900 to-black p-8 text-left text-white shadow-2xl">
                <div className="mb-5 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-white shadow-xs">
                  <Music size={11} /> Audio Post
                </div>
                <h2 className="text-3xl font-black leading-tight break-words">{pin.title}</h2>
                {pin.description && (
                  <p className="mt-5 whitespace-pre-wrap text-sm leading-7 text-white/80 break-words">{pin.description}</p>
                )}
                <audio src={resolvedAudioUrl || pin.audioUrl} controls autoPlay className="mt-8 w-full" />
              </div>
            ) : (
              <img
                src={imageFailed ? fallbackImage : (resolvedImageUrl || pin.imageUrl || fallbackImage)}
                alt={pin.title}
                className="w-full h-full object-contain max-h-[750px] bg-neutral-950"
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
              />
            )}
            {/* 4K/HD Tag indicator */}
            <span className="absolute bottom-4 left-4 bg-black/60 backdrop-blur-xs text-[10px] uppercase font-bold text-white px-2.5 py-1 rounded-full tracking-widest border border-white/20 shadow-xs">
              {pin.mediaType === "text" ? "Shareable Text Card" : (imageFailed ? "Fallback preview loaded" : (pin.mediaType === "video" ? "UHD 4K Video Assets" : pin.mediaType === "audio" ? "High Fidelity Audio" : "UHD 4K Reference"))}
            </span>
          </div>

          {/* Column 2: Details, comments, interactions */}
          <div className="p-6 md:p-8 flex flex-col justify-between h-full self-stretch border-l border-gray-150 overflow-y-auto md:max-h-[750px]">
            
            {/* Top Navigation Row */}
            <div className="flex items-center justify-between gap-4 mb-6">
              <div className="flex items-center gap-2">
                <button
                  id="detail-dl-btn"
                  onClick={handleDownload}
                  title="Download Media"
                  className="p-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-full transition-colors cursor-pointer"
                >
                  <Download size={16} />
                </button>

                <button
                  id="detail-share-btn"
                  onClick={handleShare}
                  title="Share Pin Link"
                  className="p-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-full transition-colors cursor-pointer relative"
                >
                  <Share2 size={16} />
                  {copied && (
                    <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-black text-white text-[9px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap animate-bounce z-40 shadow-md">
                      Copied!
                    </span>
                  )}
                </button>

                <button
                  id="detail-report-btn"
                  onClick={() => {
                    setIsReportingOpen(!isReportingOpen);
                    setReportSuccess(false);
                  }}
                  title="Report Content Policy Violation"
                  className={`p-3 rounded-full transition-colors cursor-pointer ${
                    isReportingOpen
                      ? "bg-red-50 text-red-600 border border-red-200/50"
                      : "bg-gray-100 hover:bg-gray-200 text-gray-700"
                  }`}
                >
                  <Flag size={16} />
                </button>
              </div>

              {/* Save Controls */}
              <div className="flex items-center gap-2 relative">
                {user && (
                  <>
                    <button
                      id="detail-board-select-btn"
                      onClick={() => setBoardDropdownOpen(!boardDropdownOpen)}
                      className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-full text-xs font-semibold text-gray-700 flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <span>
                        {savedBoards.length > 0 ? savedBoards[0].name : "Select Board"}
                      </span>
                      <span>▼</span>
                    </button>

                    {boardDropdownOpen && (
                      <div className="absolute right-24 top-11 w-48 bg-white rounded-2xl shadow-xl py-2 z-35 border border-gray-100 text-xs">
                        <p className="font-bold text-gray-400 px-3 py-1 uppercase tracking-wider text-[10px]">
                          Save to board
                        </p>
                        {boards.length === 0 ? (
                          <p className="text-gray-500 px-3 py-2 italic font-sans">
                            Create a Board in Profile tab first!
                          </p>
                        ) : (
                          <div className="max-h-36 overflow-y-auto font-sans">
                            {boards.map((b) => (
                              <button
                                id={`detail-board-opt-${b.id}`}
                                key={b.id}
                                onClick={() => handleSaveToBoard(b.id)}
                                className="w-full text-left px-3 py-2 hover:bg-red-50 text-gray-800 flex items-center justify-between font-medium cursor-pointer"
                              >
                                <span className="truncate">{b.name}</span>
                                {b.pinIds?.includes(pin.id) && <Check size={12} className="text-red-500 shrink-0" />}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <button
                      id="detail-save-btn"
                      onClick={() => {
                        if (boards.length > 0) {
                          handleSaveToBoard(boards[0].id);
                        } else {
                          setBoardDropdownOpen(true);
                        }
                      }}
                      className={`px-6 py-2.5 rounded-full font-bold text-xs shadow-md transition-all cursor-pointer ${
                        isSavedAnywhere 
                          ? "bg-black text-white hover:bg-black/90" 
                          : "bg-red-600 text-white hover:bg-red-700"
                      } ${isSaveAnimating ? "animate-bounce ring-4 ring-red-300" : ""}`}
                    >
                      {isSavedAnywhere ? "Saved" : "Save"}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Core Details */}
            <div className="grow">
              <h1 className="text-2xl font-display font-bold text-gray-900 tracking-tight leading-tight">
                {pin.title}
              </h1>
              
              {pin.description && (
                <p className="text-sm text-gray-600 mt-3 pl-0.5 font-sans leading-relaxed">
                  {pin.description}
                </p>
              )}

              {/* Author Row */}
              <div className="flex items-center justify-between gap-4 py-4 my-4 border-y border-gray-100">
                <div 
                  className="flex items-center gap-3 cursor-pointer hover:opacity-80 transition-opacity"
                  onClick={() => {
                    if (onViewUserProfile) {
                      onViewUserProfile(pin.authorId, authorName, pin.authorAvatar);
                    }
                  }}
                >
                  {pin.authorAvatar ? (
                    <img
                      src={pin.authorAvatar}
                      alt={authorName}
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center font-bold text-sm shrink-0 uppercase">
                      {authorInitial}
                    </div>
                  )}
                  <div>
                    <h4 className="text-xs font-semibold text-gray-800">
                      {authorName}
                    </h4>
                    <p className="text-[10px] text-gray-400 mt-0.5 font-mono">
                      {new Date(pin.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                {/* Love Likes Counter */}
                <div className="flex items-center gap-2">
                  <button
                    id="detail-like-btn"
                    onClick={() => user && onLikeToggle(pin.id)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      isLiked 
                        ? "bg-red-50 text-red-600 border border-red-200" 
                        : "bg-gray-100 hover:bg-gray-200 text-gray-600"
                    }`}
                  >
                    <Heart size={16} fill={isLiked ? "currentColor" : "none"} />
                  </button>
                  <span className="text-xs font-semibold text-gray-600 shrink-0 select-none">
                    {formatCompactCount(likesTotal)} likes
                  </span>
                </div>
              </div>

              {pin.taggedUsers && pin.taggedUsers.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-4 pl-0.5">
                  {pin.taggedUsers.map((tagged) => (
                    <button
                      key={tagged.id}
                      onClick={() => onViewUserProfile?.(tagged.id, tagged.displayName, tagged.photoURL)}
                      className="inline-flex items-center gap-1 text-[10px] font-bold bg-purple-50 hover:bg-purple-100 text-purple-700 py-1 px-2.5 rounded-full border border-purple-100"
                    >
                      <AtSign size={10} /> {tagged.displayName}
                    </button>
                  ))}
                </div>
              )}

              {/* Tag Badges */}
              {pin.tags && pin.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-6 pl-0.5">
                  {pin.tags.map((tag) => (
                    <span
                      key={tag}
                      onClick={() => onSelectTag?.(tag)}
                      className="text-[10px] font-semibold bg-gray-100 hover:bg-red-50 hover:text-red-600 transition-colors text-gray-500 font-mono py-1 px-2.5 rounded-full cursor-pointer border border-transparent hover:border-red-200/50"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Report Pin Form */}
              {isReportingOpen && (
                <div className="bg-red-50/70 border border-red-200 rounded-2xl p-4 mb-6 text-xs text-gray-800 animate-slide-up">
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-bold text-red-700 flex items-center gap-1.5 uppercase tracking-wider text-[10px]">
                      <ShieldAlert size={14} className="text-red-600 shrink-0 animate-pulse" />
                      <span>Report Content Policy Violation</span>
                    </span>
                    <button
                      onClick={() => {
                        setIsReportingOpen(false);
                        setReportSuccess(false);
                      }}
                      className="text-gray-400 hover:text-gray-600 font-bold"
                    >
                      ✕ Cancel
                    </button>
                  </div>

                  {reportSuccess ? (
                    <div className="p-3 bg-white border border-green-200 text-green-700 rounded-xl font-medium text-center">
                      ✓ Thank you! This pin has been logged for review against our content policies.
                    </div>
                  ) : !user ? (
                    <div className="p-3 bg-amber-50 border border-amber-205 text-amber-800 rounded-xl leading-relaxed">
                      Please sign in to log policy violations to our reviews team.
                    </div>
                  ) : (
                    <form onSubmit={handleReportSubmit} className="space-y-3">
                      <div>
                        <label className="block text-[10px] uppercase font-bold text-gray-500 mb-1">
                          Reason / Category
                        </label>
                        <select
                          id="report-reason-select"
                          value={reportReason}
                          onChange={(e) => setReportReason(e.target.value)}
                          className="w-full bg-white border border-gray-300 rounded-xl p-2.5 text-xs text-gray-900 focus:outline-hidden focus:ring-1 focus:ring-red-500 font-sans"
                        >
                          <option value="Inappropriate Content">Inappropriate Content (Explicit or obscene)</option>
                          <option value="Copyright Infringement">Intellectual Property/Copyright Infringement</option>
                          <option value="Harassment or Hate Speech">Harassment, Hate Speech or Bullying</option>
                          <option value="Spam or Fake Account">Spam, Malware or Misleading info</option>
                          <option value="Other Policy Violation">Other Policy Violation</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase font-bold text-gray-500 mb-1">
                          Brief Details (Optional)
                        </label>
                        <textarea
                          id="report-details-textarea"
                          rows={2}
                          maxLength={400}
                          value={reportDetails}
                          onChange={(e) => setReportDetails(e.target.value)}
                          placeholder="Provide specific notes about this violation..."
                          className="w-full bg-white border border-gray-300 rounded-xl p-2.5 text-xs text-gray-900 focus:outline-hidden focus:ring-1 focus:ring-red-500 resize-none font-sans"
                        />
                      </div>

                      <button
                        id="submit-report-btn"
                        type="submit"
                        disabled={submittingReport}
                        className="w-full py-2 bg-red-650 hover:bg-red-700 text-white rounded-xl font-bold transition-all shadow-xs disabled:bg-gray-300 cursor-pointer text-center"
                      >
                        {submittingReport ? "Sending Report..." : "Submit Violation Report"}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Comments Subsection */}
              <div>
                <h3 className="text-xs font-bold text-gray-900 mb-3 uppercase tracking-wider pl-0.5 flex items-center gap-1.5">
                  <span>Comments</span>
                  <span className="bg-gray-150 text-gray-600 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                    {formatCompactCount(commentsTotal)}
                  </span>
                </h3>

                {/* Comments Container */}
                <div className="space-y-3.5 max-h-48 overflow-y-auto pr-2 mb-4">
                  {comments.length === 0 ? (
                    <p className="text-xs text-gray-400 italic py-4 pl-0.5 font-sans">
                      No comments left yet. Write down the first aesthetic note!
                    </p>
                  ) : (
                    comments.map((comment) => {
                      const authorName = getCommentAuthorName(comment);
                      const authorAvatar = getCommentAuthorAvatar(comment);
                      return (
                      <div key={comment.id} className="flex gap-2 text-xs text-gray-800 p-2.5 bg-gray-50 rounded-2xl border border-gray-100 group/cmt relative">
                        {authorAvatar ? (
                          <img
                            src={authorAvatar}
                            alt={authorName}
                            className="w-7 h-7 rounded-full object-cover shrink-0 cursor-pointer hover:opacity-80"
                            referrerPolicy="no-referrer"
                            onClick={() => onViewUserProfile?.(comment.userId, authorName, authorAvatar)}
                          />
                        ) : (
                          <div 
                            className="w-7 h-7 rounded-full bg-red-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0 uppercase cursor-pointer hover:opacity-80"
                            onClick={() => onViewUserProfile?.(comment.userId, authorName)}
                          >
                            {getSafeInitial(authorName, "Hi Photos user")}
                          </div>
                        )}
                        <div className="grow pr-6">
                          <p className="font-semibold text-gray-950 flex items-center gap-1">
                            <span 
                              className="cursor-pointer hover:underline"
                              onClick={() => onViewUserProfile?.(comment.userId, authorName, authorAvatar)}
                            >
                              {authorName}
                            </span>
                            <span className="text-[9px] text-gray-400 font-normal">
                              • {new Date(comment.createdAt).toLocaleDateString()}
                            </span>
                          </p>
                          <p className="text-gray-600 leading-relaxed mt-0.5">
                            {comment.text}
                          </p>
                        </div>

                        {/* Delete comment anchor */}
                        {user && comment.userId === user.uid && (
                          <button
                            id={`del-comment-${comment.id}`}
                            onClick={() => setCommentToDelete(comment.id)}
                            className="absolute right-2 top-2 text-gray-400 hover:text-red-600 p-1 rounded-full hover:bg-gray-150 transition-colors cursor-pointer"
                            title="Delete Comment"
                          >
                            <Trash2 size={12} />
                          </button>
                        )}
                      </div>
                      );
                    })
                  )}
                </div>

                {/* Bottom comment form */}
                {user ? (
                  <form onSubmit={handlePostComment} className="flex items-center gap-2 mt-2">
                    <input
                      id="comment-input"
                      type="text"
                      placeholder="Add an aesthetic comment..."
                      value={newCommentText}
                      onChange={(e) => setNewCommentText(e.target.value)}
                      disabled={submittingComment}
                      className="grow bg-gray-100 hover:bg-gray-150 text-xs px-4 py-3 rounded-2xl focus:outline-hidden focus:ring-1.5 focus:ring-red-600/30 focus:bg-white text-gray-900 border border-transparent focus:border-red-600/40 transition-all placeholder-gray-400"
                    />
                    <button
                      id="comment-send-btn"
                      type="submit"
                      disabled={submittingComment || !newCommentText.trim()}
                      className="p-3 bg-red-600 hover:bg-red-700 text-white rounded-xl disabled:bg-gray-300 shadow-xs cursor-pointer active:scale-95 transition-all shrink-0"
                    >
                      <Send size={14} className={submittingComment ? "animate-pulse" : ""} />
                    </button>
                  </form>
                ) : (
                  <div className="bg-amber-50 text-amber-800 text-[11px] p-3 rounded-2xl border border-amber-100 leading-normal pl-3 font-medium">
                    Please sign up or log in to post comments and save pins!
                  </div>
                )}
              </div>

            </div>

          </div>
              {/* --- EXPLORE IMAGES INSIDE IMAGES (Related Infinite Grid) --- */}
        <div id="infinite-exploration-shelf" className="border-t border-gray-150 p-6 md:p-8 bg-gray-50/50 rounded-b-3xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 border-b border-gray-100 pb-4">
            <h2 className="text-sm font-display font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
              <span className="w-2 h-2 bg-red-600 rounded-full animate-ping shrink-0" />
              <span>More Like This (Explore related visual ideas)</span>
            </h2>
            
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {relatedSortBy !== "default" && (
                <div id="filter-applied-indicator" className="flex items-center gap-1.5 bg-red-50 text-red-700 text-[10px] uppercase tracking-wider font-extrabold px-3 py-1 rounded-full border border-red-100 animate-pulse">
                  <span>Sorted by: {relatedSortBy === "newest" ? "Newest" : "Liked"}</span>
                  <button
                    id="reset-sort-btn"
                    onClick={() => setRelatedSortBy("default")}
                    className="ml-1 text-red-800 hover:text-red-950 font-black cursor-pointer text-[10px] underline"
                    title="Reset to default sorting"
                  >
                    Reset
                  </button>
                </div>
              )}

              <span className="text-gray-400 font-mono font-bold uppercase text-[10px]">Sort related:</span>
              <select
                id="related-sort-select"
                value={relatedSortBy}
                onChange={(e) => setRelatedSortBy(e.target.value as "default" | "newest" | "liked")}
                className="bg-white border border-gray-200 text-xs font-semibold text-gray-700 py-1.5 px-3 rounded-full hover:bg-gray-50 focus:outline-hidden focus:ring-1 focus:ring-red-500 cursor-pointer shadow-xs font-sans"
              >
                <option value="default">Default</option>
                <option value="newest">Newest</option>
                <option value="liked">Most Liked</option>
              </select>
            </div>
          </div>

          {sortedRelatedPins.length === 0 ? (
            <p className="text-xs text-gray-500 italic py-4">No additional similar pins found in this exact tag.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {sortedRelatedPins.map((rp) => (
                <div
                  id={`related-${rp.id}`}
                  key={rp.id}
                  onClick={() => {
                    onSelectPin(rp.id);
                    document.getElementById("pin-detail-card")?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="group cursor-zoom-in text-left bg-white p-2 rounded-2xl border border-gray-100 hover:shadow-xs transition-shadow relative"
                >
                  <div className="aspect-[4/3] rounded-xl overflow-hidden bg-gray-100 relative mb-1.5">
                    <img
                      src={rp.imageUrl || fallbackImage}
                      alt={rp.title}
                      onError={(e) => { (e.currentTarget as HTMLImageElement).src = fallbackImage; }}
                      className="w-full h-full object-cover group-hover:scale-105 duration-300 transition-transform"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <h3 className="text-[11px] font-bold text-gray-800 truncate leading-none font-sans">
                    {rp.title}
                  </h3>
                  <div className="flex items-center justify-between gap-1 mt-1 text-[9px] text-gray-400 font-mono uppercase tracking-wider">
                    <span className="truncate">{rp.category} • by {getSafeDisplayName(rp.authorName)}</span>
                    <span className="shrink-0 text-red-500 font-semibold bg-red-50 px-1.5 py-0.5 rounded-md">
                      ♥ {Math.max(rp.likedBy?.length || 0, rp.likesCount || 0)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>      </div>

      </div>

      {/* Custom Confirmation Dialog for Deleting Comment */}
      {commentToDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-gray-100 animate-scale-in text-center">
            <h3 className="text-base font-bold text-gray-900 mb-2">Delete Comment?</h3>
            <p className="text-xs text-gray-500 mb-6 leading-relaxed">
              Are you sure you want to permanently delete this comment? This action cannot be undone.
            </p>
            <div className="flex items-center gap-3 justify-center">
              <button
                id="cancel-comment-delete-btn"
                onClick={() => setCommentToDelete(null)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold rounded-full cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                id="confirm-comment-delete-btn"
                onClick={async () => {
                  if (commentToDelete) {
                    await handleDeleteComment(commentToDelete);
                    setCommentToDelete(null);
                  }
                }}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-full cursor-pointer transition-colors"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
