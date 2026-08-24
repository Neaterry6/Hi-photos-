import React, { useState, useEffect, useRef, useCallback } from "react";
import { X, Circle, ArrowLeft, Send, Zap, MessageCircle, Apple, Crosshair, Grid3x3, Shuffle, Brain, Dice1, Dice2, Dice3, Dice4, Dice5, Dice6, Target, Swords } from "lucide-react";
import { realtimeSocket } from "../utils/realtimeSocket";
import { UserProfile } from "../types";

interface GamesLobbyProps {
  user: UserProfile | null;
  currentTheme: string;
  dmContacts: any[];
  onBack: () => void;
}

export default function GamesLobby({ user, currentTheme, dmContacts, onBack }: GamesLobbyProps) {
  const [gameView, setGameView] = useState<string>("lobby");
  const [activeGame, setActiveGame] = useState<any>(null);
  const [invites, setInvites] = useState<any[]>([]);
  const isDark = currentTheme === "dark";

  useEffect(() => {
    realtimeSocket.connect();
    const offInvite = realtimeSocket.on("game:invite", (data) => {
      if (data && data.gameId) setInvites(prev => [...prev, data]);
    });
    return () => offInvite();
  }, []);

  const createGame = (type: string, opponentId: string, opponentName: string) => {
    const gameId = "game_" + Date.now();
    const data = {
      gameId, gameType: type,
      players: [user?.id, opponentId],
      playersInfo: [{ id: user?.id, name: user?.displayName || "Player1" }, { id: opponentId, name: opponentName }],
      board: Array(9).fill(null),
      currentTurn: user?.id,
      status: "waiting",
    };
    realtimeSocket.emit("game:create", data);
    setActiveGame(data);
    setGameView(type);
  };

  const joinGame = (invite: any) => {
    realtimeSocket.emit("game:join", { gameId: invite.gameId, opponentId: invite.fromUserId });
    setActiveGame({
      gameId: invite.gameId, gameType: invite.gameType,
      players: [user?.id, invite.fromUserId],
      playersInfo: [{ id: user?.id, name: user?.displayName || "Player" }, { id: invite.fromUserId, name: invite.fromUserName }],
      board: Array(9).fill(null), currentTurn: invite.fromUserId, status: "playing"
    });
    setGameView(invite.gameType);
    setInvites(prev => prev.filter(i => i.gameId !== invite.gameId));
  };

  const panel = isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150";
  const softPanel = isDark ? "bg-slate-900" : "bg-gray-50";

  if (gameView === "fruitslash") { return <FruitSlash isDark={isDark} onBack={() => setGameView("lobby")} />; }
  if (gameView === "arrowshoot") { return <ArrowShoot isDark={isDark} onBack={() => setGameView("lobby")} />; }
  if (gameView === "memory") { return <MemoryMatch isDark={isDark} onBack={() => setGameView("lobby")} />; }
  if (gameView === "whack") { return <WhackMole isDark={isDark} onBack={() => setGameView("lobby")} />; }
  if (gameView === "simon") { return <SimonSays isDark={isDark} onBack={() => setGameView("lobby")} />; }
  if (gameView === "scramble") { return <WordScramble isDark={isDark} onBack={() => setGameView("lobby")} />; }
  if (gameView === "rps") { return <RockPaperScissors isDark={isDark} onBack={() => setGameView("lobby")} />; }
  if (gameView === "tictactoe" && activeGame) {
    return <TicTacToe game={activeGame} userId={user?.id || ""} isDark={isDark} onBack={() => { setGameView("lobby"); setActiveGame(null); }} />;
  }

  const soloGames = [
    { id: "fruitslash", name: "Fruit Slash", desc: "Slice the fruit, avoid bombs", icon: Apple, color: "text-red-500", bg: "bg-red-500/10" },
    { id: "arrowshoot", name: "Arrow Shoot", desc: "Hit the moving targets", icon: Crosshair, color: "text-green-500", bg: "bg-green-500/10" },
    { id: "memory", name: "Memory Match", desc: "Find matching pairs", icon: Brain, color: "text-purple-500", bg: "bg-purple-500/10" },
    { id: "whack", name: "Whack-a-Mole", desc: "Tap the moles fast", icon: Swords, color: "text-amber-500", bg: "bg-amber-500/10" },
    { id: "simon", name: "Simon Says", desc: "Repeat the pattern", icon: Shuffle, color: "text-pink-500", bg: "bg-pink-500/10" },
    { id: "scramble", name: "Word Scramble", desc: "Unscramble the letters", icon: Dice1, color: "text-yellow-500", bg: "bg-yellow-500/10" },
    { id: "rps", name: "Rock Paper Scissors", desc: "Classic best of 5", icon: Target, color: "text-cyan-500", bg: "bg-cyan-500/10" },
  ];

  return (
    <div className={"rounded-3xl border overflow-hidden shadow-xl " + panel}>
      <div className={"px-5 py-4 border-b flex items-center justify-between " + (isDark ? "bg-slate-900/80" : "bg-white/80")}>
        <div className="flex items-center gap-3">
          <button onClick={onBack} className={"p-2 rounded-full cursor-pointer transition " + (isDark ? "hover:bg-slate-800" : "hover:bg-gray-100")}>
            <ArrowLeft size={18} />
          </button>
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-500 text-white flex items-center justify-center shadow-lg">
            <Zap size={20} />
          </div>
          <div>
            <h3 className="text-sm font-black tracking-tight">Live Games</h3>
            <p className="text-[11px] text-gray-400">Play solo or challenge friends · like iMessage</p>
          </div>
        </div>
      </div>

      <div className="p-5 max-h-[520px] overflow-y-auto space-y-6">
        <section>
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-3">Solo Games</h4>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {soloGames.map((g) => {
              const Icon = g.icon;
              return (
                <button
                  key={g.id}
                  onClick={() => setGameView(g.id)}
                  className={"group p-4 rounded-2xl border text-left cursor-pointer transition hover:scale-[1.02] hover:shadow-md active:scale-[0.98] " + softPanel}
                >
                  <div className={"w-10 h-10 rounded-xl flex items-center justify-center mb-2 " + g.bg}>
                    <Icon size={20} className={g.color} />
                  </div>
                  <p className="text-xs font-bold leading-tight">{g.name}</p>
                  <p className="text-[10px] text-gray-400 mt-0.5 line-clamp-2">{g.desc}</p>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-3">Multiplayer · Challenge friends</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
            {[
              { id: "tictactoe", name: "Tic Tac Toe", emoji: "⭕", color: "from-blue-500 to-indigo-600" },
              { id: "rps", name: "Rock Paper Scissors", emoji: "✊", color: "from-cyan-500 to-teal-600" },
              { id: "memory", name: "Memory Duel", emoji: "🧠", color: "from-purple-500 to-fuchsia-600" },
              { id: "scramble", name: "Word Race", emoji: "🔤", color: "from-amber-500 to-orange-600" },
            ].map((g) => (
              <div key={g.id} className={"rounded-2xl border overflow-hidden " + softPanel}>
                <div className={"px-3 py-2.5 bg-gradient-to-r " + g.color + " text-white flex items-center gap-2"}>
                  <span className="text-lg">{g.emoji}</span>
                  <span className="text-xs font-black">{g.name}</span>
                </div>
                <div className="p-2 max-h-36 overflow-y-auto space-y-1.5">
                  {dmContacts.length === 0 ? (
                    <p className="text-[10px] text-gray-400 p-2">No DM contacts yet.</p>
                  ) : (
                    dmContacts.slice(0, 5).map((contact: any) => (
                      <div key={contact.id + g.id} className={"flex items-center gap-2 p-1.5 rounded-xl " + (isDark ? "bg-slate-800/50" : "bg-white")}>
                        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-400 to-pink-400 text-white text-[9px] font-bold flex items-center justify-center">
                          {(contact.displayName || "U")[0]}
                        </div>
                        <span className="text-[11px] font-semibold grow truncate">{contact.displayName || contact.id}</span>
                        <button
                          type="button"
                          onClick={() => {
                            if (g.id === "tictactoe") createGame("tictactoe", contact.id, contact.displayName || "Player");
                            else {
                              // For non-board games: emit invite + open solo-style with friend label
                              realtimeSocket.emit("game:invite", {
                                gameId: "game_" + Date.now(),
                                gameType: g.id,
                                fromUserId: user?.id,
                                fromUserName: user?.displayName || "Player",
                                toUserId: contact.id,
                              });
                              setGameView(g.id === "rps" ? "rps" : g.id === "memory" ? "memory" : g.id === "scramble" ? "scramble" : "tictactoe");
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg text-[9px] font-black text-white bg-black/80 hover:bg-black cursor-pointer"
                        >
                          Invite
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {invites.length > 0 && (
          <section>
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-3">Incoming Invites</h4>
            {invites.map((inv: any) => (
              <div key={inv.gameId} className={"p-3.5 rounded-2xl border mb-2 flex items-center justify-between " + softPanel}>
                <div>
                  <p className="text-xs font-bold">{inv.fromUserName || "Someone"}</p>
                  <p className="text-[10px] text-gray-400">wants to play {inv.gameType || "a game"}</p>
                </div>
                <button onClick={() => joinGame(inv)} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-xl cursor-pointer transition">
                  Accept
                </button>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}

// ═══════════ FRUIT SLASH ═══════════
function FruitSlash({ isDark, onBack }: { isDark: boolean; onBack: () => void }) {
  const [score, setScore] = useState(0);
  const [fruits, setFruits] = useState<{ id: number; x: number; y: number; fruit: string; sliced: boolean }[]>([]);
  const [lives, setLives] = useState(3);
  const [gameOver, setGameOver] = useState(false);
  const gameRef = useRef<any>(null);
  const fruitEmojis = ["🍎","🍊","🍋","🍇","🍉","🍓","🍑","🍒","🥝","🍌"];

  useEffect(() => {
    if (gameOver) return;
    const interval = setInterval(() => {
      setFruits(prev => {
        const moved = prev
          .map(f => ({ ...f, y: f.y - (10 + Math.random() * 15) }))
          .filter(f => f.y > -50);
        if (moved.some(f => f.y < 0 && !f.sliced)) {
          setLives(l => { if (l <= 1) setGameOver(true); return l - 1; });
        }
        const newFruit = { id: Date.now() + Math.random(), x: Math.random() * 260, y: 350, fruit: fruitEmojis[Math.floor(Math.random() * fruitEmojis.length)], sliced: false };
        return [newFruit, ...moved];
      });
    }, 400);
    return () => clearInterval(interval);
  }, [gameOver]);

  const sliceFruit = (id: number) => {
    if (gameOver) return;
    setFruits(prev => prev.map(f => f.id === id && !f.sliced ? { ...f, sliced: true } : f));
    setScore(s => s + 1);
  };

  const panel = isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150";
  return (
    <div className={"rounded-2xl border overflow-hidden " + panel}>
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <button onClick={onBack} className="p-1 cursor-pointer"><ArrowLeft size={16} /></button>
        <span className="text-xs font-black">Fruit Slash</span>
        <span className="text-xs font-bold">{gameOver ? "Game Over!" : "Score: " + score + "  ♥" + lives}</span>
      </div>
      <div ref={gameRef} className="relative h-[350px] overflow-hidden">
        {fruits.map(f => (
          <div key={f.id} onClick={() => sliceFruit(f.id)}
            className={"absolute text-3xl cursor-pointer select-none transition-opacity " + (f.sliced ? "opacity-0" : "opacity-100")}
            style={{ left: f.x, top: f.y }}>
            {f.fruit}
          </div>
        ))}
        {gameOver && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40">
            <p className="text-white text-lg font-black mb-2">Score: {score}</p>
            <button onClick={() => { setScore(0); setLives(3); setGameOver(false); setFruits([]); }} className="px-4 py-2 bg-red-600 text-white text-xs font-bold rounded-xl cursor-pointer">Play Again</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════ ARROW SHOOT ═══════════  
function ArrowShoot({ isDark, onBack }: { isDark: boolean; onBack: () => void }) {
  const [score, setScore] = useState(0);
  const [targets, setTargets] = useState<{ id: number; x: number; hit: boolean }[]>([]);
  const [arrows, setArrows] = useState<{ id: number; x: number }[]>([]);
  const [gameOver, setGameOver] = useState(false);
  const [timeLeft, setTimeLeft] = useState(30);
  const [canShoot, setCanShoot] = useState(true);

  useEffect(() => {
    setTargets([{ id: 1, x: 60, hit: false }, { id: 2, x: 150, hit: false }, { id: 3, x: 240, hit: false }]);
    const gameTimer = setInterval(() => setTimeLeft(t => { if (t <= 1) { setGameOver(true); return 0; } return t - 1; }), 1000);
    const targetTimer = setInterval(() => setTargets(prev => prev.map(t => t.hit ? { id: Date.now() + Math.random(), x: Math.random() * 260, hit: false } : t)), 2000);
    return () => { clearInterval(gameTimer); clearInterval(targetTimer); };
  }, []);

  const shoot = (x: number) => {
    if (!canShoot || gameOver) return;
    setCanShoot(false);
    setArrows(prev => [...prev, { id: Date.now(), x }]);
    setTargets(prev => prev.map(t => Math.abs(t.x - x) < 30 && !t.hit ? (setScore(s => s + 1), { ...t, hit: true }) : t));
    setTimeout(() => { setArrows([]); setCanShoot(true); }, 300);
  };

  const panel = isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150";
  return (
    <div className={"rounded-2xl border overflow-hidden " + panel}>
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <button onClick={onBack} className="p-1 cursor-pointer"><ArrowLeft size={16} /></button>
        <span className="text-xs font-black">Arrow Shoot</span>
        <span className="text-xs">Score: {score} | ⏱{timeLeft}s</span>
      </div>
      <div className="relative h-[280px]">
        {targets.map(t => (
          <div key={t.id} className="absolute bottom-0" style={{ left: t.x }}>
            <div className="w-10 h-10 rounded-full bg-red-500 border-2 border-white flex items-center justify-center text-[9px] font-bold text-white">{t.hit ? "💥" : "🎯"}</div>
          </div>
        ))}
        {arrows.map(a => <div key={a.id} className="absolute bottom-12 text-lg" style={{ left: a.x }}>⬆️</div>)}
        <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-4">
          <button onClick={() => shoot(60)} disabled={!canShoot} className="w-16 h-8 bg-blue-600 text-white text-[10px] font-bold rounded-lg cursor-pointer">←</button>
          <button onClick={() => shoot(150)} disabled={!canShoot} className="w-16 h-8 bg-blue-600 text-white text-[10px] font-bold rounded-lg cursor-pointer">↑</button>
          <button onClick={() => shoot(240)} disabled={!canShoot} className="w-16 h-8 bg-blue-600 text-white text-[10px] font-bold rounded-lg cursor-pointer">→</button>
        </div>
        {gameOver && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/40">
            <p className="text-white text-lg font-black mb-2">Score: {score}</p>
            <button onClick={() => { setScore(0); setTimeLeft(30); setGameOver(false); }} className="px-4 py-2 bg-red-600 text-white text-xs font-bold rounded-xl cursor-pointer">Retry</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════ MEMORY MATCH ═══════════
function MemoryMatch({ isDark, onBack }: { isDark: boolean; onBack: () => void }) {
  const [cards, setCards] = useState<{ id: number; emoji: string; flipped: boolean; matched: boolean }[]>([]);
  const [flipped, setFlipped] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [matchedPairs, setMatchedPairs] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [lockBoard, setLockBoard] = useState(false);
  const emojis = ["🐶","🐱","🐼","🐸","🦊","🐰","🐨","🦁"];

  // Initialize game
  useEffect(() => {
    if (cards.length === 0) {
      const pairs = [...emojis, ...emojis];
      pairs.sort(() => Math.random() - 0.5);
      setCards(pairs.map((emoji, i) => ({ id: i, emoji, flipped: false, matched: false })));
    }
  }, []);

  const handleCardClick = (id: number) => {
    if (lockBoard || cards[id].flipped || cards[id].matched) return;
    const newCards = [...cards];
    newCards[id].flipped = true;
    setCards(newCards);
    const newFlipped = [...flipped, id];
    setFlipped(newFlipped);

    if (newFlipped.length === 2) {
      setLockBoard(true);
      setMoves(m => m + 1);
      const [first, second] = newFlipped;
      if (newCards[first].emoji === newCards[second].emoji) {
        newCards[first].matched = true;
        newCards[second].matched = true;
        setCards(newCards);
        const newMatched = matchedPairs + 1;
        setMatchedPairs(newMatched);
        setFlipped([]);
        setLockBoard(false);
        if (newMatched === emojis.length) setGameOver(true);
      } else {
        setTimeout(() => {
          newCards[first].flipped = false;
          newCards[second].flipped = false;
          setCards([...newCards]);
          setFlipped([]);
          setLockBoard(false);
        }, 800);
      }
    }
  };

  const restart = () => {
    setCards([]);
    setFlipped([]);
    setMoves(0);
    setMatchedPairs(0);
    setGameOver(false);
    setLockBoard(false);
    const pairs = [...emojis, ...emojis];
    pairs.sort(() => Math.random() - 0.5);
    setCards(pairs.map((emoji, i) => ({ id: i, emoji, flipped: false, matched: false })));
  };

  const panel = isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150";
  const cellBg = isDark ? "bg-slate-900" : "bg-gray-50";

  return (
    <div className={"rounded-2xl border overflow-hidden " + panel}>
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <button onClick={onBack} className="p-1 cursor-pointer"><ArrowLeft size={16} /></button>
        <span className="text-xs font-black">Memory Match</span>
        <span className="text-[10px]">Moves: {moves}</span>
      </div>
      <div className="p-4">
        <div className="grid grid-cols-4 gap-2">
          {cards.map(card => (
            <button key={card.id} onClick={() => handleCardClick(card.id)}
              disabled={card.flipped || card.matched}
              className={"w-14 h-14 rounded-xl border flex items-center justify-center text-xl cursor-pointer " + (card.flipped || card.matched ? "bg-blue-500/10 border-blue-500/30" : cellBg)}>
              {card.flipped || card.matched ? card.emoji : "?"}
            </button>
          ))}
        </div>
        {gameOver && (
          <div className="mt-4 text-center">
            <p className="text-xs font-bold mb-2">Complete! {moves} moves</p>
            <button onClick={restart} className="px-4 py-2 bg-blue-600 text-white text-[10px] font-bold rounded-xl cursor-pointer">Play Again</button>
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════ WHACK-A-MOLE ═══════════
function WhackMole({ isDark, onBack }: { isDark: boolean; onBack: () => void }) {
  const [score, setScore] = useState(0);
  const [activeHole, setActiveHole] = useState(-1);
  const [timeLeft, setTimeLeft] = useState(20);
  const [gameOver, setGameOver] = useState(false);

  useEffect(() => {
    const interval = setInterval(() => setActiveHole(Math.floor(Math.random() * 9)), 600);
    const timer = setInterval(() => setTimeLeft(t => { if (t <= 1) { setGameOver(true); return 0; } return t - 1; }), 1000);
    return () => { clearInterval(interval); clearInterval(timer); };
  }, []);

  const whack = (hole: number) => {
    if (gameOver || hole !== activeHole) return;
    setScore(s => s + 1);
    setActiveHole(-1);
  };

  const panel = isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150";
  const cellBg = isDark ? "bg-slate-900" : "bg-gray-50";
  return (
    <div className={"rounded-2xl border overflow-hidden " + panel}>
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <button onClick={onBack} className="p-1 cursor-pointer"><ArrowLeft size={16} /></button>
        <span className="text-xs font-black">Whack-a-Mole</span>
        <span className="text-[10px]">{gameOver ? "Done!" : "Score:" + score + " ⏱" + timeLeft}</span>
      </div>
      <div className="p-4">
        <div className="grid grid-cols-3 gap-2">
          {[0,1,2,3,4,5,6,7,8].map(i => (
            <button key={i} onClick={() => whack(i)}
              className={"w-14 h-14 rounded-xl border flex items-center justify-center text-xl cursor-pointer " + cellBg}>
              {i === activeHole && !gameOver ? "🐹" : ""}
            </button>
          ))}
        </div>
        {gameOver && <p className="text-center mt-3 text-xs font-bold">Score: {score}</p>}
      </div>
    </div>
  );
}

// ═══════════ SIMON SAYS ═══════════
function SimonSays({ isDark, onBack }: { isDark: boolean; onBack: () => void }) {
  const [sequence, setSequence] = useState<number[]>([]);
  const [playerSeq, setPlayerSeq] = useState<number[]>([]);
  const [round, setRound] = useState(1);
  const [showing, setShowing] = useState(false);
  const [activeColor, setActiveColor] = useState(-1);
  const [gameOver, setGameOver] = useState(false);
  const colors = ["bg-red-500", "bg-blue-500", "bg-green-500", "bg-yellow-500"];

  const startRound = useCallback(() => {
    const nextColor = Math.floor(Math.random() * 4);
    const newSeq = [...sequence, nextColor];
    setSequence(newSeq);
    setPlayerSeq([]);
    setShowing(true);
    let i = 0;
    const interval = setInterval(() => {
      if (i >= newSeq.length) { clearInterval(interval); setShowing(false); return; }
      setActiveColor(newSeq[i]);
      setTimeout(() => setActiveColor(-1), 300);
      i++;
    }, 600);
  }, [sequence]);

  useEffect(() => { if (sequence.length === 0) startRound(); }, []);

  const handleColorClick = (colorIdx: number) => {
    if (showing || gameOver) return;
    const newPlayer = [...playerSeq, colorIdx];
    setPlayerSeq(newPlayer);
    if (colorIdx !== sequence[playerSeq.length]) { setGameOver(true); return; }
    if (newPlayer.length === sequence.length) { setRound(r => r + 1); setTimeout(startRound, 500); }
  };

  const resetGame = () => { setSequence([]); setPlayerSeq([]); setRound(1); setGameOver(false); startRound(); };
  const panel = isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150";
  return (
    <div className={"rounded-2xl border overflow-hidden " + panel}>
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <button onClick={onBack} className="p-1 cursor-pointer"><ArrowLeft size={16} /></button>
        <span className="text-xs font-black">Simon Says</span>
        <span className="text-[10px]">Round {round}</span>
      </div>
      <div className="p-4 flex flex-col items-center">
        <div className="grid grid-cols-2 gap-2">
          {colors.map((color, i) => (
            <button key={i} onClick={() => handleColorClick(i)} disabled={showing}
              className={"w-20 h-20 rounded-2xl border-2 border-white/50 transition-all " + color + " " + (activeColor === i ? "brightness-150 scale-105" : "")} />
          ))}
        </div>
        {gameOver && <p className="mt-3 text-xs font-bold">Game Over! Round {round}</p>}
      </div>
    </div>
  );
}

// ═══════════ WORD SCRAMBLE ═══════════
function WordScramble({ isDark, onBack }: { isDark: boolean; onBack: () => void }) {
  const words = ["REACT", "APPLE", "BRAIN", "FRUIT", "GAMES", "HOUSE", "LIGHT", "MUSIC", "OCEAN", "PHOTO"];
  const [currentWord, setCurrentWord] = useState("");
  const [scrambled, setScrambled] = useState("");
  const [guess, setGuess] = useState("");
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [usedWords, setUsedWords] = useState<number[]>([]);

  const nextWord = () => {
    let idx: number;
    do { idx = Math.floor(Math.random() * words.length); } while (usedWords.includes(idx));
    if (usedWords.length >= words.length) { setGameOver(true); return; }
    setUsedWords([...usedWords, idx]);
    setCurrentWord(words[idx]);
    setScrambled(words[idx].split("").sort(() => Math.random() - 0.5).join(""));
    setGuess("");
  };

  useEffect(() => { nextWord(); }, []);

  const checkGuess = (e: React.FormEvent) => { e.preventDefault();
    if (guess.toUpperCase() === currentWord) { setScore(s => s + 1); nextWord(); }
    else setGuess(""); };
    
  const panel = isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150";
  return (
    <div className={"rounded-2xl border overflow-hidden " + panel}>
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <button onClick={onBack} className="p-1 cursor-pointer"><ArrowLeft size={16} /></button>
        <span className="text-xs font-black">Word Scramble</span>
        <span className="text-[10px]">Score: {score}</span>
      </div>
      <div className="p-4 text-center">
        {gameOver ? <p className="text-xs font-bold">All done! Score: {score}/{words.length}</p> : <>
          <p className="text-xl font-black tracking-[0.5em] mb-3">{scrambled}</p>
          <form onSubmit={checkGuess}>
            <input value={guess} onChange={e => setGuess(e.target.value.toUpperCase())} maxLength={5} placeholder="Type word..." className="w-full text-center text-sm px-3 py-2 rounded-xl border mb-2" />
            <button type="submit" className="px-4 py-2 bg-blue-600 text-white text-xs font-bold rounded-xl cursor-pointer">Guess</button>
          </form>
        </>}
      </div>
    </div>
  );
}


// ═══════════ ROCK PAPER SCISSORS ═══════════
function RockPaperScissors({ isDark, onBack }: { isDark: boolean; onBack: () => void }) {
  const [playerScore, setPlayerScore] = useState(0);
  const [cpuScore, setCpuScore] = useState(0);
  const [playerChoice, setPlayerChoice] = useState<string | null>(null);
  const [cpuChoice, setCpuChoice] = useState<string | null>(null);
  const [result, setResult] = useState("");
  const [round, setRound] = useState(0);
  const choices = ["rock", "paper", "scissors"] as const;
  const emoji: Record<string, string> = { rock: "🪨", paper: "📄", scissors: "✂️" };

  const play = (choice: string) => {
    const cpu = choices[Math.floor(Math.random() * 3)];
    setPlayerChoice(choice);
    setCpuChoice(cpu);
    setRound(r => r + 1);
    if (choice === cpu) setResult("Draw!");
    else if (
      (choice === "rock" && cpu === "scissors") ||
      (choice === "paper" && cpu === "rock") ||
      (choice === "scissors" && cpu === "paper")
    ) {
      setResult("You win this round!");
      setPlayerScore(s => s + 1);
    } else {
      setResult("CPU wins this round!");
      setCpuScore(s => s + 1);
    }
  };

  const panel = isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-200";
  const soft = isDark ? "bg-slate-900" : "bg-gray-50";

  return (
    <div className={"rounded-3xl border overflow-hidden shadow-xl " + panel}>
      <div className="px-4 py-3 border-b flex items-center gap-2">
        <button onClick={onBack} className="p-1.5 rounded-full hover:opacity-70 cursor-pointer"><ArrowLeft size={16} /></button>
        <h3 className="text-sm font-black">Rock Paper Scissors</h3>
        <span className="ml-auto text-[11px] text-gray-400">Best of many · Round {round}</span>
      </div>
      <div className="p-6 text-center space-y-5">
        <div className="flex justify-center gap-8 text-sm font-bold">
          <div className="px-4 py-2 rounded-2xl bg-blue-500/10 text-blue-500">You {playerScore}</div>
          <div className="px-4 py-2 rounded-2xl bg-rose-500/10 text-rose-500">CPU {cpuScore}</div>
        </div>
        {(playerChoice || cpuChoice) && (
          <div className="flex justify-center items-center gap-6 text-4xl">
            <span title="You">{emoji[playerChoice || ""] || "❓"}</span>
            <span className="text-sm text-gray-400">vs</span>
            <span title="CPU">{emoji[cpuChoice || ""] || "❓"}</span>
          </div>
        )}
        {result && <p className="text-sm font-bold">{result}</p>}
        <div className="flex justify-center gap-3">
          {choices.map(c => (
            <button
              key={c}
              onClick={() => play(c)}
              className={"w-20 h-20 rounded-2xl border text-3xl flex items-center justify-center cursor-pointer transition hover:scale-105 active:scale-95 " + soft}
            >
              {emoji[c]}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-gray-400">Tap a choice to play a round</p>
      </div>
    </div>
  );
}

function TicTacToe({ game, userId, isDark, onBack }: { game: any; userId: string; isDark: boolean; onBack: () => void }) {
  const [board, setBoard] = useState<(string | null)[]>(game.board || Array(9).fill(null));
  const [currentTurn, setCurrentTurn] = useState(game.currentTurn || "");
  const [winner, setWinner] = useState<string | null>(null);
  const [gameChat, setGameChat] = useState("");
  const [chatMsgs, setChatMsgs] = useState<{ text: string; sender: string }[]>([]);
  const myMark = userId === game.players?.[0] ? "X" : "O";
  const isMyTurn = currentTurn === userId;

  useEffect(() => {
    realtimeSocket.connect();
    if (game.gameId) realtimeSocket.emit("join:game", { gameId: game.gameId });
    const offMove = realtimeSocket.on("game:move", (data: any) => {
      if (data.gameId === game.gameId) { setBoard(data.board); setCurrentTurn(data.nextTurn); checkWinner(data.board); }
    });
    const offChat = realtimeSocket.on("game:chat", (data: any) => {
      if (data.gameId === game.gameId) setChatMsgs(prev => [...prev, { text: data.text, sender: data.senderName }]);
    });
    return () => { offMove(); offChat(); };
  }, []);

  const checkWinner = (b: (string | null)[]) => {
    const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    for (const [a,bb,c] of lines) {
      if (b[a] && b[a] === b[bb] && b[a] === b[c]) { setWinner(b[a]); return; }
    }
  };

  const makeMove = (idx: number) => {
    if (board[idx] || winner || !isMyTurn) return;
    const nb = [...board];
    nb[idx] = myMark;
    setBoard(nb);
    const nextTurn = game.players?.find((p: string) => p !== userId) || "";
    setCurrentTurn(nextTurn);
    checkWinner(nb);
    realtimeSocket.emit("game:move", { gameId: game.gameId, board: nb, nextTurn });
  };

  const sendChat = () => {
    if (!gameChat.trim()) return;
    realtimeSocket.emit("game:chat", { gameId: game.gameId, text: gameChat.trim(), senderName: userId });
    setChatMsgs(prev => [...prev, { text: gameChat.trim(), sender: "You" }]);
    setGameChat("");
  };

  const panel = isDark ? "bg-slate-950 border-slate-800" : "bg-white border-gray-150";
  const cellBg = isDark ? "bg-slate-900" : "bg-gray-50";

  return (
    <div className={"rounded-2xl border overflow-hidden " + panel}>
      <div className="px-4 py-3 border-b flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button onClick={onBack} className="p-1 cursor-pointer"><ArrowLeft size={16} /></button>
          <span className="text-xs font-black">Tic Tac Toe</span>
        </div>
        {winner ? <span className="text-[10px] font-bold text-green-600">{winner === myMark ? "You win!" : "Opponent wins!"}</span>
          : <span className="text-[10px]">{isMyTurn ? "Your turn" : "Opponent's turn"}</span>}
      </div>
      <div className="p-4 flex flex-col items-center">
        <div className="grid grid-cols-3 gap-1.5 mb-3">
          {board.map((cell, i) => (
            <button key={i} onClick={() => makeMove(i)} disabled={!!cell || !!winner || !isMyTurn}
              className={"w-16 h-16 rounded-xl border flex items-center justify-center text-xl font-black cursor-pointer " + cellBg + " " + (isMyTurn && !cell ? "hover:bg-blue-500/10" : "")}>
              {cell === "X" && <X size={28} />}
              {cell === "O" && <Circle size={28} />}
            </button>
          ))}
        </div>
        <div className="w-full">
          <div className="max-h-[60px] overflow-y-auto text-[10px] space-y-0.5 mb-1">{[...chatMsgs].slice(-5).map((m, i) => <p key={i}><strong>{m.sender}:</strong> {m.text}</p>)}</div>
          <div className="flex gap-2">
            <input value={gameChat} onChange={e => setGameChat(e.target.value)} onKeyDown={e => e.key === "Enter" && sendChat()}
              className="grow text-[11px] px-2.5 py-1.5 rounded-xl border" placeholder="Chat..." />
            <button onClick={sendChat} className="p-2 bg-blue-600 text-white rounded-xl cursor-pointer"><Send size={12} /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
