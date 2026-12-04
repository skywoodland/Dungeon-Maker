"use client";

/**
 * 유물 — 별 12개마다 1개(최대 240) · 유물 착용(최대 2) (SPEC_V3 §11)
 */

import { Check, Gem, Lock, Sparkles, Star } from "lucide-react";
import { useState } from "react";

import { FINAL_RELIC, FINAL_RELIC_HINT, MAX_EQUIPPED_RELICS, RELICS, RELIC_IDS } from "@/data/relics";
import { playSfx } from "@/engine/sound";
import { totalStars, useGameStore } from "@/store/useGameStore";
import type { RelicId } from "@/types/game";

import { GameButton, cx } from "../ui/GameUI";
import { ModalFrame } from "./ModalFrame";

export function ArmoryModal() {
  const closeOverlay = useGameStore((s) => s.closeOverlay);
  const stageRecords = useGameStore((s) => s.stageRecords);
  const claimed = useGameStore((s) => s.claimedRelics);
  const equippedRelics = useGameStore((s) => s.equippedRelics);
  const claimRelic = useGameStore((s) => s.claimRelic);
  const toggleRelic = useGameStore((s) => s.toggleRelic);
  const [hint, setHint] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const stars = totalStars({ stageRecords });
  const claimable = RELIC_IDS.filter((id) => !claimed.includes(id) && stars >= RELICS[id].stars).length;

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg((cur) => (cur === m ? null : cur)), 1800);
  };

  const onClaim = (id: RelicId) => {
    const r = claimRelic(id);
    if (!r.ok) return;
    playSfx("UNLOCK");
    if (r.showHint) setHint(true);
  };

  const onToggleRelic = (id: RelicId) => {
    if (!toggleRelic(id)) return flash(`유물은 최대 ${MAX_EQUIPPED_RELICS}개까지 착용합니다`);
    playSfx("CLICK");
  };

  return (
    <ModalFrame title="유물" icon={<Sparkles className="size-4" />} onClose={closeOverlay} className="h-full">
      <div className="flex shrink-0 items-center gap-2 px-3 pt-2.5">
        <p className="flex-1 text-[12px] font-extrabold text-bone">
          유물 {claimed.length}/{RELIC_IDS.length}
          {claimable ? <span className="ml-1 text-amber-300">· 받기 {claimable}</span> : null}
        </p>
        <span className="flex shrink-0 items-center gap-1 rounded-md border border-amber-500/50 bg-amber-950/50 px-2 py-1 text-[11px] font-black text-amber-200">
          <Star className="size-3.5 fill-amber-300 text-amber-300" /> {stars}/240
        </span>
      </div>
      <p className="shrink-0 px-3 pt-1.5 text-[10px] leading-snug text-ash">
        {`일반 + 영웅 별 합계 12개마다 유물 1개 (별은 소모되지 않음) · 착용 ${equippedRelics.length}/${MAX_EQUIPPED_RELICS} — 착용한 유물만 전투에 적용`}
      </p>
      {msg ? <p className="shrink-0 px-3 pt-1 text-[10.5px] font-bold text-red-300">{msg}</p> : null}

      <div className="game-scroll min-h-0 flex-1 px-3 pt-2 pb-3">
        {(
          <ul className="grid grid-cols-2 gap-1.5">
            {RELIC_IDS.map((id) => {
              const r = RELICS[id];
              const got = claimed.includes(id);
              const ready = !got && stars >= r.stars;
              const on = equippedRelics.includes(id);
              const secret = id === FINAL_RELIC && !got && !ready;
              return (
                <li
                  key={id}
                  className={cx(
                    "flex items-center gap-2 rounded-lg border p-1.5",
                    on ? "border-violet-400/80 bg-violet-950/50" : got ? "border-stone-600 bg-black/40" : ready ? "border-amber-400/80 bg-amber-950/40" : "border-stone-800 bg-black/30 opacity-70",
                  )}
                >
                  <div
                    className={cx(
                      "flex size-9 shrink-0 items-center justify-center rounded-md border",
                      got ? "border-violet-300/60 bg-violet-900/50 text-violet-200" : "border-stone-700 bg-black/50 text-stone-500",
                    )}
                  >
                    {got || ready ? <Gem className="size-5" /> : <Lock className="size-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 text-[9.5px] font-black text-amber-300/90">
                      <Star className="size-2.5 fill-amber-300" /> 별 {r.stars}개 달성
                    </p>
                    <p className="truncate text-[12px] leading-tight font-extrabold text-bone">{secret ? "???" : r.name}</p>
                    <p className="line-clamp-2 text-[10px] leading-snug text-stone-300">{secret ? "별 240개의 끝에 잠든 유물" : r.description}</p>
                  </div>
                  {ready ? (
                    <GameButton variant="primary" className="h-8 shrink-0 px-2 text-[11px]" onClick={() => onClaim(id)}>
                      받기
                    </GameButton>
                  ) : got ? (
                    <GameButton variant={on ? "secondary" : "primary"} className="h-8 shrink-0 px-2 text-[11px]" onClick={() => onToggleRelic(id)}>
                      {on ? (
                        <>
                          <Check className="size-3.5" /> 착용 중
                        </>
                      ) : (
                        "착용"
                      )}
                    </GameButton>
                  ) : (
                    <span className="shrink-0 font-mono text-[10px] font-bold text-stone-500">
                      {stars}/{r.stars}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {hint ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/80 p-6" onClick={() => setHint(false)}>
          <div className="panel-stone max-w-[380px] animate-pop-in rounded-xl border border-violet-500/50 p-4 text-center">
            <Gem className="mx-auto size-7 text-violet-300" />
            <p className="mt-2 text-[12.5px] leading-relaxed font-bold text-violet-100 italic">{FINAL_RELIC_HINT}</p>
            <GameButton className="mt-3 h-8 px-4 text-[11px]" onClick={() => setHint(false)}>
              확인
            </GameButton>
          </div>
        </div>
      ) : null}
    </ModalFrame>
  );
}
