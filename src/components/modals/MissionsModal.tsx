"use client";

/**
 * 일일 임무 — 기기 현지 날짜로 정해지는 3개 (SPEC_V3 §12)
 */

import { CalendarCheck, Check, Coins, Gem } from "lucide-react";

import { DAILY_MISSIONS, DAILY_STONE_REWARD, currentDaily, dailyGoldReward, dailyMissionsFor } from "@/data/missions";
import { playSfx } from "@/engine/sound";
import { highestChapter, useGameStore } from "@/store/useGameStore";

import { GameButton, cx } from "../ui/GameUI";
import { ModalFrame } from "./ModalFrame";

export function MissionsModal() {
  const closeOverlay = useGameStore((s) => s.closeOverlay);
  const dailyRaw = useGameStore((s) => s.daily);
  const stageRecords = useGameStore((s) => s.stageRecords);
  const claimDaily = useGameStore((s) => s.claimDaily);
  const daily = currentDaily(dailyRaw);
  const ids = dailyMissionsFor(daily.date);
  const gold = dailyGoldReward(highestChapter({ stageRecords }));

  return (
    <ModalFrame title="일일 임무" icon={<CalendarCheck className="size-4" />} onClose={closeOverlay}>
      <p className="px-3 pt-2.5 text-[10.5px] leading-snug text-ash">
        매일 새 임무 3개 · 임무마다 <Coins className="inline size-3 text-amber-300" /> {gold.toLocaleString()} + <Gem className="inline size-3 text-violet-300" /> {DAILY_STONE_REWARD}
      </p>
      <ul className="flex flex-col gap-1.5 px-3 pt-2 pb-3">
        {ids.map((id) => {
          const def = DAILY_MISSIONS[id];
          const have = Math.min(def.target, daily.progress[id] ?? 0);
          const done = have >= def.target;
          const claimed = daily.claimed.includes(id);
          return (
            <li
              key={id}
              className={cx(
                "flex items-center gap-2 rounded-lg border p-2",
                claimed ? "border-stone-700 bg-black/30 opacity-60" : done ? "border-amber-400/80 bg-amber-950/40" : "border-stone-700 bg-black/40",
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-extrabold text-bone">
                  {def.label} {def.target}
                  {id === "KILLS" || id === "SUMMONS" ? (id === "KILLS" ? "명" : "기") : "회"}
                </p>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-800">
                  <div className="h-full rounded-full bg-amber-400" style={{ width: `${(have / def.target) * 100}%` }} />
                </div>
                <p className="mt-0.5 font-mono text-[10px] text-stone-400 tabular-nums">
                  {have}/{def.target}
                </p>
              </div>
              {claimed ? (
                <span className="flex items-center gap-0.5 text-[11px] font-bold text-stone-400">
                  <Check className="size-3.5" /> 완료
                </span>
              ) : (
                <GameButton
                  variant="primary"
                  className="h-8 shrink-0 px-3 text-[11px]"
                  disabled={!done}
                  onClick={() => {
                    if (claimDaily(id).ok) playSfx("UNLOCK");
                  }}
                >
                  받기
                </GameButton>
              )}
            </li>
          );
        })}
      </ul>
    </ModalFrame>
  );
}
