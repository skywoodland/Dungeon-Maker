"use client";

/**
 * 일일 임무 — 기기 현지 날짜로 정해지는 3개 (SPEC_V4 §8.4)
 */

import { Check } from "lucide-react";

import { DAILY_MISSIONS, currentDaily, dailyGoldReward, dailyMissionsFor } from "@/data/missions";
import { playSfx } from "@/engine/sound";
import type { DailyMissionId } from "@/types/game";
import { highestChapter, useGameStore } from "@/store/useGameStore";

import { GameIcon, type IconName } from "../ui/GameIcons";
import { GameButton, GoldBar, cx } from "../ui/GameUI";
import { ModalFrame } from "./ModalFrame";

const MISSION_ICON: Record<DailyMissionId, IconName> = { CLEAR: "flag", KILLS: "skull", SKILLS: "rune", EARLY_CALLS: "portal", UPGRADES: "crystal", THREE_STAR: "star" };

export function MissionsModal() {
  const closeOverlay = useGameStore((s) => s.closeOverlay);
  const dailyRaw = useGameStore((s) => s.daily);
  const stageRecords = useGameStore((s) => s.stageRecords);
  const claimDaily = useGameStore((s) => s.claimDaily);
  const daily = currentDaily(dailyRaw);
  const ids = dailyMissionsFor(daily.date);
  const gold = dailyGoldReward(highestChapter({ stageRecords }));

  return (
    <ModalFrame title="일일 임무" icon={<GameIcon name="scroll" size={24} />} onClose={closeOverlay} className="max-w-[500px]">
      <div className="flex items-center justify-center gap-1.5 pt-2.5 text-[11px] text-stone-300">
        매일 새 임무 3개 · 임무마다 <GameIcon name="coin" size={14} />
        <span className="ec-num text-amber-200">{gold.toLocaleString()}</span>
      </div>
      <ul className="flex flex-col gap-2 px-3 pt-2 pb-3.5">
        {ids.map((id) => {
          const def = DAILY_MISSIONS[id];
          const have = Math.min(def.goal, daily.progress[id] ?? 0);
          const done = have >= def.goal;
          const claimed = daily.claimed.includes(id);
          return (
            <li key={id} className={cx("ec-plank flex items-center gap-2.5 p-2 pr-2.5", claimed && "opacity-55 grayscale-[0.4]")}>
              <div className="ec-ring ec-ring-thin flex size-11 shrink-0 items-center justify-center">
                <GameIcon name={MISSION_ICON[id]} size={26} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="ec-text text-[14px]">
                  {def.label} {def.goal}
                  {id === "KILLS" ? "명" : "회"}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <GoldBar value={have / def.goal} className="flex-1" />
                  <span className="ec-num w-10 text-right text-[11px] text-amber-100">
                    {have}/{def.goal}
                  </span>
                </div>
              </div>
              {claimed ? (
                <span className="ec-text flex w-[78px] shrink-0 items-center justify-center gap-1 text-[12px] text-stone-300">
                  <Check className="size-4" strokeWidth={3} /> 완료
                </span>
              ) : (
                <GameButton
                  variant="primary"
                  className="h-10 w-[78px] shrink-0 text-[12px]"
                  disabled={!done}
                  onClick={() => {
                    if (claimDaily(id).ok) playSfx("UNLOCK");
                  }}
                >
                  {done ? "보상 받기" : "진행 중"}
                </GameButton>
              )}
            </li>
          );
        })}
      </ul>
    </ModalFrame>
  );
}
