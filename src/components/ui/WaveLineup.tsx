"use client";

/**
 * 웨이브 구성 예고 — 웨이브마다 어떤 모험가가 몇 명 오는지 아이콘 칩으로 보여 준다.
 * - WaveLineup: 한 웨이브의 칩 줄 (DEPLOY 웨이브 정보 / 정비 단계 다음 웨이브 / 전투 중 요약 공용)
 * - WavePreviewSheet: 스테이지 전체 웨이브 목록 오버레이 (DEPLOY)
 */

import { Crown, ListOrdered, Sparkles, X } from "lucide-react";

import { ADVENTURERS } from "@/data/balance";
import { waveSummary, type WaveSummaryEntry } from "@/data/stages";
import { traitText } from "@/data/waveTraits";
import type { StageDef, WaveDef } from "@/types/game";

import { ADVENTURER_ICON } from "./EntityIcon";
import { cx } from "./GameUI";

function chipTone(e: WaveSummaryEntry): string {
  if (e.isBoss) return "border-fuchsia-400/80 bg-fuchsia-950/80 text-fuchsia-100";
  if (ADVENTURERS[e.adventurerId].class === "HERO") return "border-yellow-300/70 bg-yellow-950/70 text-yellow-100";
  return "border-red-400/40 bg-red-950/60 text-red-100";
}

export function WaveLineup({ wave, size = "md", className }: { wave: WaveDef; size?: "sm" | "md"; className?: string }) {
  const entries = waveSummary(wave);
  const sm = size === "sm";
  return (
    <div className={cx("flex flex-wrap items-center gap-0.5", className)}>
      {entries.map((e) => {
        const Icon = ADVENTURER_ICON[e.adventurerId];
        return (
          <span
            key={`${e.adventurerId}-${e.isBoss ? "b" : "n"}`}
            className={cx(
              "flex items-center gap-0.5 rounded border font-bold whitespace-nowrap",
              sm ? "px-0.5 py-px text-[8.5px]" : "px-1 py-0.5 text-[9.5px]",
              chipTone(e),
            )}
          >
            {e.isBoss ? <Crown className={sm ? "size-2.5" : "size-3"} /> : <Icon className={sm ? "size-2.5" : "size-3"} />}
            {ADVENTURERS[e.adventurerId].name}
            <span className="font-mono tabular-nums opacity-90">×{e.count}</span>
          </span>
        );
      })}
      {wave.trait ? (
        <span
          title={traitText(wave.trait)}
          className={cx(
            "flex items-center gap-0.5 rounded border border-violet-400/80 bg-violet-950/80 font-black whitespace-nowrap text-violet-100",
            sm ? "px-0.5 py-px text-[8.5px]" : "px-1 py-0.5 text-[9.5px]",
          )}
        >
          <Sparkles className={sm ? "size-2.5" : "size-3"} />
          특성 · {traitText(wave.trait)}
        </span>
      ) : null}
    </div>
  );
}

export function waveHeadcount(wave: WaveDef): number {
  return wave.groups.reduce((n, g) => n + g.count, 0);
}

export function WavePreviewSheet({ stage, onClose }: { stage: StageDef; onClose: () => void }) {
  const total = stage.waves.reduce((n, w) => n + waveHeadcount(w), 0);
  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-black/80 p-2" onPointerDown={(e) => e.stopPropagation()}>
      <div className="panel-stone flex min-h-0 flex-1 animate-pop-in flex-col rounded-xl">
        <div className="flex shrink-0 items-center gap-1.5 border-b border-amber-900/40 px-2.5 py-2">
          <ListOrdered className="size-4 text-amber-300" />
          <p className="min-w-0 flex-1 text-[13px] font-extrabold text-bone">
            웨이브 정보 <span className="text-[10px] font-bold text-ash">· {stage.waves.length}웨이브 · 총 {total}명</span>
          </p>
          <button type="button" aria-label="닫기" className="p-1 text-stone-400 active:text-bone" onClick={onClose}>
            <X className="size-4" />
          </button>
        </div>
        <div className="game-scroll min-h-0 flex-1 px-2.5 py-2">
          <ol className="flex flex-col gap-1.5">
            {stage.waves.map((w, i) => (
              <li key={i} className="rounded-lg border border-stone-800 bg-black/40 px-2 py-1.5">
                <p className="mb-1 flex items-center justify-between text-[10px] font-black">
                  <span className={w.groups.some((g) => g.isBoss) ? "text-fuchsia-300" : "text-red-300"}>
                    WAVE {i + 1}
                    {w.groups.some((g) => g.isBoss) ? " · 보스" : ""}
                  </span>
                  <span className="font-mono text-stone-400 tabular-nums">{waveHeadcount(w)}명</span>
                </p>
                <WaveLineup wave={w} />
              </li>
            ))}
          </ol>
          <p className="mt-2 text-center text-[9.5px] leading-snug font-bold text-stone-500">
            웨이브를 막아 낼 때마다 정비 시간이 주어지고 추가 배치 슬롯이 늘어납니다
            <br />
            (함정 +{stage.waveBonus.trap} · {bonusTierLabel(stage)} +1)
          </p>
        </div>
      </div>
    </div>
  );
}

const TIER_NAME = { COMMON: "일반", ADVANCED: "고급", RARE: "희귀", ELITE: "정예" } as const;

export function bonusTierLabel(stage: StageDef): string {
  const t = (Object.keys(TIER_NAME) as (keyof typeof TIER_NAME)[]).find((k) => stage.waveBonus[k] > 0);
  return t ? `${TIER_NAME[t]} 몬스터` : "몬스터";
}

/** 정비 보너스 요약 문구 — "함정 +1 · 일반 +1" */
export function bonusText(stage: StageDef): string {
  const parts: string[] = [];
  if (stage.waveBonus.trap) parts.push(`함정 +${stage.waveBonus.trap}`);
  for (const k of Object.keys(TIER_NAME) as (keyof typeof TIER_NAME)[]) {
    if (stage.waveBonus[k]) parts.push(`${TIER_NAME[k]} +${stage.waveBonus[k]}`);
  }
  return parts.join(" · ");
}
