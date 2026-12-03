"use client";

import { ChevronsRight, Skull, Swords } from "lucide-react";
import { useEffect, useState } from "react";

import type { StoryCard } from "@/types/game";

import { cx } from "../ui/GameUI";

/**
 * X-1(챕터 시작) / X-10(보스전) 진입 시 2~3줄 연출 카드 (SPEC §2.3)
 * 한 줄씩 등장 · 탭하면 전부 표시 → 한 번 더 탭하면 진행 · [스킵] 즉시 진행
 */
export function StoryCardModal({ card, isBoss, label, onDone }: { card: StoryCard; isBoss: boolean; label: string; onDone: () => void }) {
  const [shown, setShown] = useState(1);
  const total = card.lines.length;

  useEffect(() => {
    if (shown >= total) return;
    const t = setTimeout(() => setShown((n) => n + 1), 900);
    return () => clearTimeout(t);
  }, [shown, total]);

  const advance = () => (shown < total ? setShown(total) : onDone());

  return (
    <div className="absolute inset-0 z-50 flex animate-pop-in flex-col bg-black/90" onClick={advance}>
      {/* 비네트 + 붉은/푸른 기운 */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: isBoss
            ? "radial-gradient(ellipse at 50% 45%, rgb(150 20 20 / 0.45), transparent 65%)"
            : "radial-gradient(ellipse at 50% 45%, rgb(240 162 58 / 0.22), transparent 65%)",
        }}
      />
      <div className="relative flex justify-end p-3">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDone();
          }}
          className="touch-hit flex items-center gap-1 rounded-full border border-stone-600/60 bg-black/60 px-4 py-2 text-[12px] font-bold text-bone/80 active:scale-95"
        >
          스킵 <ChevronsRight className="size-3.5" />
        </button>
      </div>

      <div className="relative flex flex-1 flex-col items-center justify-center px-7 text-center">
        <div
          className={cx(
            "mb-3 flex size-14 items-center justify-center rounded-full border-2",
            isBoss ? "border-red-500/70 bg-red-950 text-red-300" : "border-amber-500/70 bg-amber-950 text-amber-300",
          )}
        >
          {isBoss ? <Skull className="size-7" /> : <Swords className="size-7" />}
        </div>
        <p className={cx("text-[11px] font-bold tracking-[0.3em]", isBoss ? "text-red-400" : "text-amber-400")}>
          {isBoss ? "BOSS BATTLE" : "CHAPTER START"} · {label}
        </p>
        <h2 className={cx("mt-1 text-2xl font-black tracking-tight text-glow", isBoss ? "text-red-100" : "text-amber-50")}>
          {card.title}
        </h2>
        <div className="mt-2 h-px w-40 bg-gradient-to-r from-transparent via-amber-500/70 to-transparent" />
        <div className="mt-4 flex min-h-[92px] flex-col gap-2">
          {card.lines.map((line, i) => (
            <p
              key={i}
              className="text-[14px] leading-relaxed text-bone/90 transition-all duration-500"
              style={{ opacity: i < shown ? 1 : 0, transform: i < shown ? "none" : "translateY(6px)" }}
            >
              {line}
            </p>
          ))}
        </div>
      </div>

      <p className="relative pb-8 text-center text-[11px] text-ash animate-pulse">
        {shown < total ? "탭하여 넘기기" : "탭하여 진행"}
      </p>
    </div>
  );
}
