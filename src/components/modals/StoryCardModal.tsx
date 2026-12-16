"use client";

import { ChevronsRight, Crown, Moon, ScrollText, Skull, Sparkles, Swords } from "lucide-react";
import { useEffect, useState } from "react";

import { BUTLER } from "@/data/story";
import type { StoryCard } from "@/types/game";

import { SpriteToken } from "../ui/SpriteToken";

import { cx } from "../ui/GameUI";

/**
 * X-1(챕터 시작) / X-10(보스전) 진입 시 2~3줄 연출 카드 (SPEC §2.3)
 * 한 줄씩 등장 · 탭하면 전부 표시 → 한 번 더 탭하면 진행 · [스킵] 즉시 진행
 */
export function StoryCardModal({ card, isBoss, label, onDone }: { card: StoryCard; isBoss: boolean; label: string; onDone: () => void }) {
  const [shown, setShown] = useState(1);
  const total = card.lines.length + (card.morg ? 1 : 0);
  const kind = card.kind ?? (isBoss ? "BOSS" : "CHAPTER");
  const red = kind === "BOSS";
  const KICKER: Record<string, string> = { CHAPTER: "CHAPTER START", STAGE: "STAGE", BOSS: "BOSS BATTLE", NIGHTMARE: "NIGHTMARE", ENDING: "ENDING", JOIN: "NEW ALLY" };
  const Icon = kind === "BOSS" ? Skull : kind === "NIGHTMARE" ? Moon : kind === "ENDING" ? Sparkles : kind === "JOIN" ? Crown : kind === "STAGE" ? ScrollText : Swords;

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
          background: red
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
        {card.sign ? (
          <div className="mb-3 flex flex-col items-center" aria-hidden>
            <div className="relative rounded-md border-[3px] border-[#3a2208] bg-gradient-to-b from-[#b07a3a] to-[#7a4a1c] px-5 py-2 shadow-[0_4px_0_#2a1604]">
              <i className="absolute top-1 left-1.5 size-1.5 rounded-full bg-[#2a1604]" />
              <i className="absolute top-1 right-1.5 size-1.5 rounded-full bg-[#2a1604]" />
              <span className="text-[20px] font-black tracking-wide text-[#2a1604]">{`『${card.sign}』`}</span>
            </div>
            <i className="h-4 w-2 bg-[#5a3510]" />
          </div>
        ) : (
          <div
            className={cx(
              "mb-3 flex size-14 items-center justify-center rounded-full border-2",
              red ? "border-red-500/70 bg-red-950 text-red-300" : "border-amber-500/70 bg-amber-950 text-amber-300",
            )}
          >
            <Icon className="size-7" />
          </div>
        )}
        <p className={cx("text-[12px] font-bold tracking-[0.3em]", red ? "text-red-400" : "text-amber-400")}>
          {KICKER[kind]}
          {kind === "ENDING" || kind === "JOIN" ? "" : ` · ${label}`}
        </p>
        <h2 className={cx("mt-1 text-2xl font-black tracking-tight text-glow", red ? "text-red-100" : "text-amber-50")}>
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
          {card.morg ? (
            <div
              className="mx-auto mt-1 flex max-w-[460px] items-center gap-2 rounded-lg border border-emerald-700/60 bg-emerald-950/50 px-2.5 py-1.5 text-left transition-all duration-500"
              style={{ opacity: shown > card.lines.length ? 1 : 0, transform: shown > card.lines.length ? "none" : "translateY(6px)" }}
            >
              <SpriteToken id={BUTLER.sprite} size={30} animate={false} />
              <p className="text-[12.5px] leading-snug text-emerald-50">
                <span className="mr-1 text-[12px] font-black text-emerald-300">{BUTLER.name}</span>
                {card.morg}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <p className="relative pb-8 text-center text-[12px] text-ash animate-pulse">
        {shown < total ? "탭하여 넘기기" : "탭하여 진행"}
      </p>
    </div>
  );
}
