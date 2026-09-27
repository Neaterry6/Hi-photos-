import React, { useState } from "react";
import { Board, Pin } from "../types";
import { FolderPlus, Image, Plus, Trash2, ArrowLeft } from "lucide-react";
import { auth } from "../firebase_auth";

interface BoardViewProps {
  boards: Board[];
  pinsCatalog: Pin[];
  onCreateBoard: (name: string, description: string) => Promise<void>;
  onDeleteBoard: (boardId: string) => Promise<void>;
  onSelectPin: (pinId: string) => void;
}

export default function BoardView({
  boards,
  pinsCatalog,
  onCreateBoard,
  onDeleteBoard,
  onSelectPin
}: BoardViewProps) {
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [boardName, setBoardName] = useState("");
  const [boardDesc, setBoardDesc] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const user = auth?.currentUser;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boardName.trim() || submitting) return;

    setSubmitting(true);
    try {
      await onCreateBoard(boardName.trim(), boardDesc.trim());
      setBoardName("");
      setBoardDesc("");
      setShowCreateForm(false);
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const activeBoard = boards.find((b) => b.id === activeBoardId);
  const savedPins = activeBoard 
    ? pinsCatalog.filter((pin) => activeBoard.pinIds?.includes(pin.id))
    : [];

  // Render detail view of a single board
  if (activeBoard) {
    return (
      <div className="w-full max-w-6xl mx-auto py-6 animate-fade-in px-4">
        
        {/* Back navigation */}
        <button
          id="back-to-boards-btn"
          onClick={() => setActiveBoardId(null)}
          className="mb-6 flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-black transition-colors py-1 cursor-pointer"
        >
          <ArrowLeft size={14} /> Back to Boards & Collections
        </button>

        {/* Board Meta header */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-6 border-b border-gray-150 mb-8">
          <div>
            <h1 className="text-3xl font-display font-bold text-gray-900 tracking-tight">
              {activeBoard.name}
            </h1>
            {activeBoard.description && (
              <p className="text-sm text-gray-500 mt-2 font-sans max-w-xl">
                {activeBoard.description}
              </p>
            )}
            <p className="text-xs text-gray-400 mt-2 font-mono">
              Created on {new Date(activeBoard.createdAt).toLocaleDateString()} • {savedPins.length} Pin item(s)
            </p>
          </div>

          <button
            id={`delete-board-btn-${activeBoard.id}`}
            onClick={async () => {
              if (confirm(`Delete the board "${activeBoard.name}"? This action is irreversible.`)) {
                await onDeleteBoard(activeBoard.id);
                setActiveBoardId(null);
              }
            }}
            className="flex items-center gap-1.5 px-4 py-2 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold rounded-2xl transition-colors cursor-pointer"
          >
            <Trash2 size={12} /> Delete Board
          </button>
        </div>

        {/* Saved Pin items results */}
        {savedPins.length === 0 ? (
          <div className="text-center py-16 bg-gray-50 rounded-3xl border border-gray-100 flex flex-col items-center">
            <Image size={40} className="text-gray-300 mb-3" />
            <h3 className="font-semibold text-gray-800 text-sm">This Board is Empty</h3>
            <p className="text-xs text-gray-400 mt-1 max-w-xs font-sans">
              Go to the Explore tab and click "Save" on any beautiful pin to collect it here!
            </p>
          </div>
        ) : (
          <div className="columns-2 sm:columns-3 md:columns-4 lg:columns-5 xl:columns-6 2xl:columns-7 gap-4">
            {savedPins.map((pin) => (
              <div
                id={`grid-pin-${pin.id}`}
                key={pin.id}
                onClick={() => onSelectPin(pin.id)}
                className="masonry-grid-item relative group cursor-zoom-in group break-inside-avoid"
              >
                <div className="overflow-hidden rounded-2xl bg-gray-100 border border-gray-100">
                  <img
                    src={pin.imageUrl}
                    alt={pin.title}
                    className="w-full object-cover transition-transform duration-300 group-hover:scale-102"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="mt-2 px-1">
                  <h3 className="text-xs font-semibold text-gray-900 truncate">{pin.title}</h3>
                  <span className="text-[9px] text-gray-400 uppercase tracking-widest block">{pin.category}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto py-6 animate-fade-in px-4">
      
      {/* Header index row */}
      <div className="flex items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-display font-bold text-gray-900 tracking-tight">
            Boards & Folders
          </h1>
          <p className="text-xs text-gray-400 mt-1 font-sans">
            Group your collected inspirations into themes and aesthetics
          </p>
        </div>

        {user && (
          <button
            id="open-create-board-btn"
            onClick={() => setShowCreateForm(!showCreateForm)}
            className="flex items-center gap-1 px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs rounded-full transition-colors cursor-pointer shadow-md shadow-red-200"
          >
            <FolderPlus size={14} /> New Board
          </button>
        )}
      </div>

      {/* Create Board panel form */}
      {showCreateForm && (
        <form 
          onSubmit={handleCreate} 
          className="bg-gray-50 border border-gray-150 rounded-3xl p-6 mb-8 max-w-lg animate-fade-in"
        >
          <h3 className="text-xs font-bold text-gray-800 uppercase tracking-widest mb-4">
            Create Custom Concept Board
          </h3>
          <div className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                Board Name
              </label>
              <input
                id="new-board-name-input"
                type="text"
                required
                maxLength={40}
                placeholder="e.g. Dream House, Minimal Outfits..."
                value={boardName}
                onChange={(e) => setBoardName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-1.5 focus:ring-red-600/30 text-sm text-gray-900 bg-white"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase pl-1 mb-1.5">
                Description (Optional)
              </label>
              <textarea
                id="new-board-desc-input"
                maxLength={200}
                rows={2}
                placeholder="What is the mood of this board?"
                value={boardDesc}
                onChange={(e) => setBoardDesc(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:outline-hidden focus:ring-1.5 focus:ring-red-600/30 text-sm text-gray-900 bg-white resize-none"
              />
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <button
                id="cancel-board-btn"
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-4 py-2 text-xs font-semibold text-gray-500 hover:text-gray-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                id="submit-board-btn"
                type="submit"
                disabled={submitting || !boardName.trim()}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl disabled:bg-gray-350 cursor-pointer transition-colors"
              >
                Create
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Boards Grid display */}
      {boards.length === 0 ? (
        <div className="text-center py-16 bg-gray-50 rounded-3xl border border-gray-150 px-4">
          <FolderPlus size={44} className="text-gray-300 mx-auto mb-3" />
          <h3 className="font-semibold text-gray-800 text-sm">No Boards Created</h3>
          <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto font-sans">
            {user 
              ? "Get started by creating a folder, then build moodboards by pinning 4K aesthetics." 
              : "Please register your account to start managing and building folder moodboards."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {boards.map((board) => {
            // Find board's pins preview (Up to 3 preview frames)
            const boardPins = pinsCatalog.filter(p => board.pinIds?.includes(p.id));
            const previews = boardPins.slice(0, 3).map(p => p.imageUrl);

            return (
              <div
                id={`folder-grid-${board.id}`}
                key={board.id}
                onClick={() => setActiveBoardId(board.id)}
                className="group cursor-pointer bg-white border border-gray-150 rounded-3xl p-4 hover:shadow-md transition-all duration-300"
              >
                {/* Visual collage grid */}
                <div className="grid grid-cols-3 gap-1.5 h-28 w-full rounded-2xl overflow-hidden bg-gray-50 mb-3.5 border border-gray-200">
                  {previews.length === 0 ? (
                    <div className="col-span-3 flex items-center justify-center text-gray-300 bg-gray-100">
                      <Image size={24} />
                    </div>
                  ) : (
                    <>
                      <div className="col-span-2 h-full">
                        <img 
                          src={previews[0]} 
                          alt="preview" 
                          className="w-full h-full object-cover group-hover:scale-[1.025] duration-300 transition-transform" 
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="col-span-1 grid grid-rows-2 gap-1.5 h-full">
                        <div className="bg-gray-100 overflow-hidden">
                          {previews[1] && (
                            <img 
                              src={previews[1]} 
                              alt="preview" 
                              className="w-full h-full object-cover" 
                              referrerPolicy="no-referrer"
                            />
                          )}
                        </div>
                        <div className="bg-gray-100 overflow-hidden">
                          {previews[2] && (
                            <img 
                              src={previews[2]} 
                              alt="preview" 
                              className="w-full h-full object-cover" 
                              referrerPolicy="no-referrer"
                            />
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Board descriptive details */}
                <div className="px-1">
                  <h3 className="text-sm font-semibold text-gray-900 group-hover:text-red-600 transition-colors truncate">
                    {board.name}
                  </h3>
                  {board.description && (
                    <p className="text-xs text-gray-500 mt-1 line-clamp-1 font-sans">
                      {board.description}
                    </p>
                  )}
                  <div className="flex items-center justify-between text-[10px] text-gray-400 mt-2 font-mono">
                    <span>{board.pinCount || board.pinIds?.length || 0} pin items</span>
                    <span>Browse ➜</span>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
