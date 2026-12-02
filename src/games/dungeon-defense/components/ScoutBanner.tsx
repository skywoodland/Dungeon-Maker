"use client";

import type { AdventurerClass, StageDef } from "../types/game";
import { ADVENTURERS, getStageMultiplier } from "../data/adventurers";

/** 직업별 핵심 경고 — 위험도 높은 순 */
const CLASS_WARNINGS: { cls: AdventurerClass; tone: "danger" | "tip"; text: string }[] = [
  { cls: "rogue", tone: "danger", text: "⚠️ 도적 포함: ★3·전설 함정 권장 (★1 1.5초 / ★2 3초 만에 해제)" },
  { cls: "pathfinder", tone: "danger", text: "⚠️ 패스파인더 포함: 미끼·미믹 무시, 최단 경로 돌파" },
  { cls: "paladin", tone: "danger", text: "⚠️ 성기사 포함: 언데드에게 2.0배 (성직자 생존 시 2.4배) 피해" },
  { cls: "cleric", tone: "danger", text: "⚠️ 성직자 포함: 힐 7회 마나 제한 — 지구전 / 부패의 성배 유효" },
  { cls: "mage", tone: "tip", text: "💡 마법사: 모든 피해 2배 — 공중·매복으로 후열 저격" },
  { cls: "archer", tone: "tip", text: "💡 궁수: 근접 피해 2배 — 공중 몬스터·기습에 취약" },
  { cls: "warrior", tone: "tip", text: "💡 전사: 받는 피해 0.7배 — 방어 무시 화상·독 권장" },
];

export function ScoutBanner({ stage }: { stage: StageDef }) {
  const counts = new Map<AdventurerClass, number>();
  for (const c of stage.party) counts.set(c, (counts.get(c) ?? 0) + 1);
  const warnings = CLASS_WARNINGS.filter((w) => counts.has(w.cls));
  const mult = getStageMultiplier(stage.stage);

  return (
    <div className="sticky top-0 z-30 border-b border-red-900/50 bg-gradient-to-r from-zinc-950/95 via-red-950/90 to-zinc-950/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="rounded bg-red-700 px-1.5 py-0.5 text-[11px] font-black tracking-wide">정찰 보고</span>
          <span className="text-sm font-semibold">
            침입 모험가 <b className="text-red-300">{stage.party.length}명</b>
          </span>
          <span className="text-[11px] text-zinc-400">HP·ATK ×{mult.toFixed(2)}</span>
        </div>
        <ul className="flex flex-wrap items-center gap-1.5">
          {[...counts.entries()].map(([cls, n]) => {
            const d = ADVENTURERS[cls];
            return (
              <li
                key={cls}
                title={d.description}
                className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ring-1 ${
                  d.row === "front" ? "bg-zinc-800 ring-zinc-600" : "bg-indigo-950 ring-indigo-700"
                }`}
              >
                <span>{d.emoji}</span>
                <span>{d.name}</span>
                <b>×{n}</b>
              </li>
            );
          })}
        </ul>
        {warnings.length > 0 && (
          <ul className="flex w-full flex-wrap gap-1.5">
            {warnings.map((w) => (
              <li
                key={w.cls}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                  w.tone === "danger" ? "bg-red-600/25 text-red-200 ring-1 ring-red-500/40" : "bg-zinc-800/80 text-zinc-300"
                }`}
              >
                {w.text}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
