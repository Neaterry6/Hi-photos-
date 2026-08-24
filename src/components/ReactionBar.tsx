import React from "react";

const EMOJIS = ["🔥", "😍", "😂", "😮", "👏", "💜"];

type Props = {
  reactions?: Record<string, number>;
  myEmoji?: string | null;
  onReact: (emoji: string) => void;
};

export default function ReactionBar({ reactions = {}, myEmoji, onReact }: Props) {
  return (
    <div className="flex flex-wrap gap-1 items-center">
      {EMOJIS.map((e) => {
        const count = reactions[e] || 0;
        return (
          <button
            key={e}
            type="button"
            onClick={(ev) => {
              ev.stopPropagation();
              onReact(e);
            }}
            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] border cursor-pointer transition ${
              myEmoji === e ? "bg-purple-100 border-purple-300" : "bg-white/90 border-gray-200 hover:bg-gray-50"
            }`}
          >
            <span>{e}</span>
            {count > 0 && <span className="text-[9px] font-bold text-gray-500">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}
