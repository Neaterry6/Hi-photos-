import React, { useState } from "react";
import { Pin, Board } from "../types";
import { Heart, Plus, Folder, Check } from "lucide-react";
import { auth } from "../firebase";

interface PinCardProps {
  pin: Pin;
  onClick: () => void;
  boards: Board[];
  onSaveToBoard: (pinId: string, boardId: string) => Promise<void>;
  onLikeToggle?: (pinId: string) => Promise<void>;
}

export default function PinCard({ pin, onClick, boards, onSaveToBoard, onLikeToggle }: PinCardProps) {
  const [showBoardDropdown, setShowBoardDropdown] = useState(false);
  const [hovered, setHovered] = useState(false);
  const user = auth.currentUser;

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
      id={`pin-${pin.id}`}
      className="masonry-grid-item w-full relative group cursor-zoom-in animate-fade-in break-inside-avoid"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setShowBoardDropdown(false);
      }}
    >
      {/* Absolute image container */}
      <div className="relative overflow-hidden rounded-3xl bg-gray-100 transition-all duration-300 shadow-xs hover:shadow-md border border-gray-100">
        {pin.mediaType === "video" && pin.videoUrl ? (
          <div className="relative w-full aspect-[4/5] overflow-hidden bg-black flex items-center justify-center">
            {hovered ? (
              <video
                src={pin.videoUrl}
                autoPlay
                muted
                loop
                playsInline
                className="w-full h-full object-cover transition-transform duration-500 scale-[1.025]"
              />
            ) : (
              <>
                <img
                  src={pin.imageUrl || "https://images.unsplash.com/photo-1516280440614-37939bbacd6a?auto=format&fit=crop&w=800&q=80"}
                  alt={pin.title}
                  loading="lazy"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
                <div className="absolute top-3 right-3 bg-red-600/90 text-[10px] font-sans font-black text-white px-2.5 py-1 rounded-full flex items-center gap-1 shadow-sm border border-white/20">
                  <span>▶</span>
                  <span>VIDEO</span>
                </div>
              </>
            )}
          </div>
        ) : (
          <img
            src={pin.imageUrl}
            alt={pin.title}
            loading="lazy"
            className="w-full object-cover h-auto transition-transform duration-500 group-hover:scale-[1.025]"
            referrerPolicy="no-referrer"
          />
        )}

        {/* Hover / Overlay Sheet */}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 duration-250 flex flex-col justify-between p-4 z-10 transition-opacity">
          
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
            <div className="flex items-center gap-2 max-w-[70%]">
              {pin.authorAvatar ? (
                <img
                  src={pin.authorAvatar}
                  alt={pin.authorName}
                  className="w-6 h-6 rounded-full object-cover border border-white/20 shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-6 h-6 rounded-full bg-red-500 flex items-center justify-center font-bold text-[10px] shrink-0">
                  {pin.authorName[0]}
                </div>
              )}
              <span className="text-xs font-medium truncate drop-shadow-sm">
                {pin.authorName}
              </span>
            </div>

            {/* Quick Like Action */}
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

      {/* Under-Card static description (Visible at all times like pinterest layout) */}
      <div className="mt-2 px-1 pb-1">
        <h3 className="text-xs font-semibold text-gray-800 line-clamp-1 leading-tight">
          {pin.title}
        </h3>
        {pin.category && (
          <p className="text-[10px] font-medium text-gray-400 mt-0.5 uppercase tracking-wide">
            {pin.category}
          </p>
        )}
      </div>
    </div>
  );
}
