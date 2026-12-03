import { MONSTERS } from "@/data/balance";
import { FLOORS_PER_CHAPTER } from "@/data/balance";
import type { PlacementZone, TrapCategory, UnlockCondition } from "@/types/game";

export const ZONE_LABEL: Record<PlacementZone, string> = {
  FLOOR: "바닥",
  WALL: "벽면",
  AIR: "공중",
  WALL_OR_FLOOR: "벽/바닥",
  WALL_SPAN: "벽↔벽",
};

export const TRAP_CATEGORY_LABEL: Record<TrapCategory, string> = {
  TURRET: "터렛형",
  AMBUSH: "매복형",
  INSTALL: "설치형",
};

export const TRAP_CATEGORY_DESC: Record<TrapCategory, string> = {
  TURRET: "HP 보유 · 파괴 가능 · 반복 공격",
  AMBUSH: "1회 발동 후 소멸 · 다음 전투 자동 복구",
  INSTALL: "1회성 특수 기믹 · 다음 전투 자동 복구",
};

export function stageLabel(difficulty: "NORMAL" | "ADVANCED", index: number): string {
  const ch = Math.ceil(index / FLOORS_PER_CHAPTER);
  const fl = ((index - 1) % FLOORS_PER_CHAPTER) + 1;
  return `${difficulty === "ADVANCED" ? "고급 " : ""}${ch}-${fl}`;
}

export function unlockText(u: UnlockCondition): string {
  switch (u.kind) {
    case "INITIAL":
      return "초기 해금";
    case "UNIT_LEVEL":
      return `${MONSTERS[u.unitId].name} Lv.${u.level} 달성`;
    case "STAGE_CLEAR":
      return `${stageLabel(u.difficulty, u.stage)} 클리어`;
    case "STAGE_REACHED":
      return `${stageLabel("NORMAL", u.stage)} (${u.stage}층) 도달`;
  }
}

export const radiiText = (r: { footprint: number; detect?: number; attack?: number; trigger?: number; aoe: number }) =>
  [r.footprint, r.detect ?? r.trigger ?? "-", r.attack ?? "-", r.aoe].join("-");
