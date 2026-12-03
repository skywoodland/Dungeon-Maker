/**
 * 성장 제한 규칙 (SPEC §4.4.1, §4.5.1, §4.5.2)
 *
 * - 유닛 강화: 같은 등급(일반/고급/희귀/정예) 안에서 해금된 유닛끼리만 비교한다.
 *   최대 레벨에 도달하지 않은 유닛 중 '가장 낮은 레벨'인 유닛만 다음 레벨로 올릴 수 있다.
 *   (= 같은 등급 유닛들의 레벨 차이는 최대 1)
 * - 함정 강화: 위 균형 규칙 + 해금된 함정 수만큼 강화 한도(Lv.N)가 열린다.
 *   8종을 모두 해금하면 한도가 Lv.10 으로 풀린다. 새 함정은 '해금 직전 한도' 레벨로 지급된다.
 * - 별점: 클리어 1 + 조건 2개 (일반: 무통과 / 남은 배치 2개 이상, 고급: 남은 배치 2개 이상 / 3개 이상)
 */

import { MAX_LEVEL, MONSTERS, MONSTER_IDS, TRAP_IDS, maxUnitLevel } from "./balance";
import type { Difficulty, MonsterId, SaveData, TrapId } from "../types/game";

export type UpgradeBlock =
  | { reason: "LOCKED" }
  | { reason: "MAX_LEVEL" }
  /** 같은 등급의 다른 유닛(함정)이 아직 낮은 레벨 — laggards 를 targetLevel 까지 먼저 올려야 한다 */
  | { reason: "TIER_BALANCE"; targetLevel: number; laggards: string[] }
  /** 함정 강화 한도 — 다음 함정이 해금되면 한도가 1 오른다 */
  | { reason: "TRAP_CAP"; cap: number };

/** 같은 등급 균형 규칙: lv 가 비교군 최소 레벨보다 높으면 막힌다 */
function balanceBlock<T extends string>(levels: Partial<Record<T, number>>, peers: T[], id: T, max: (k: T) => number): UpgradeBlock | null {
  const lv = levels[id];
  if (lv === undefined) return { reason: "LOCKED" };
  if (lv >= max(id)) return { reason: "MAX_LEVEL" };
  const active = peers.filter((k) => levels[k] !== undefined && (levels[k] as number) < max(k));
  const min = Math.min(...active.map((k) => levels[k] as number));
  if (lv > min) {
    return { reason: "TIER_BALANCE", targetLevel: lv, laggards: active.filter((k) => (levels[k] as number) < lv) };
  }
  return null;
}

export function unitUpgradeBlock(unitLevels: SaveData["unitLevels"], id: MonsterId): UpgradeBlock | null {
  const tier = MONSTERS[id].tier;
  const peers = MONSTER_IDS.filter((k) => MONSTERS[k].tier === tier);
  return balanceBlock(unitLevels, peers, id, (k) => maxUnitLevel(MONSTERS[k].tier));
}

/** 해금된 함정 수 기준 강화 한도 (전부 해금 시 Lv.10) */
export function trapLevelCap(trapLevels: SaveData["trapLevels"]): number {
  const unlocked = TRAP_IDS.filter((k) => trapLevels[k] !== undefined).length;
  if (unlocked >= TRAP_IDS.length) return MAX_LEVEL;
  return Math.min(MAX_LEVEL, Math.max(1, unlocked));
}

export function trapUpgradeBlock(trapLevels: SaveData["trapLevels"], id: TrapId): UpgradeBlock | null {
  const lv = trapLevels[id];
  if (lv === undefined) return { reason: "LOCKED" };
  if (lv >= MAX_LEVEL) return { reason: "MAX_LEVEL" };
  const cap = trapLevelCap(trapLevels);
  if (lv >= cap) return { reason: "TRAP_CAP", cap };
  return balanceBlock(trapLevels, TRAP_IDS, id, () => MAX_LEVEL);
}

/** 새로 해금되는 함정의 시작 레벨 = 해금 직전 강화 한도 */
export function trapStartLevel(trapLevelsBefore: SaveData["trapLevels"]): number {
  return trapLevelCap(trapLevelsBefore);
}

/* ------------------------------------------------------------------ */
/* 별점                                                                 */
/* ------------------------------------------------------------------ */

export interface StarInput {
  difficulty: Difficulty;
  /** 코어를 통과한 모험가 수 */
  leaks: number;
  /** 전투 종료 시 쓰지 않고 남긴 함정 + 몬스터 배치 칸 (보스 칸 제외, 웨이브 추가분 포함) */
  leftover: number;
}

export interface StarCheck {
  label: string;
  met: boolean;
}

/** 클리어 시 별점 조건 3개 (첫 번째는 항상 클리어) */
export function starChecks(input: StarInput): StarCheck[] {
  if (input.difficulty === "ADVANCED") {
    return [
      { label: "클리어", met: true },
      { label: "배치 칸 2개 이상 남김", met: input.leftover >= 2 },
      { label: "배치 칸 3개 이상 남김", met: input.leftover >= 3 },
    ];
  }
  return [
    { label: "클리어", met: true },
    { label: "코어 통과 0명", met: input.leaks === 0 },
    { label: "배치 칸 2개 이상 남김", met: input.leftover >= 2 },
  ];
}

export function starCount(input: StarInput): number {
  return starChecks(input).filter((c) => c.met).length;
}

/** 별점 조건 설명 (스테이지 선택 시트용) */
export function starCriteria(difficulty: Difficulty): string[] {
  return difficulty === "ADVANCED"
    ? ["클리어", "배치 칸 2개 이상 남김", "배치 칸 3개 이상 남김"]
    : ["클리어", "코어 통과 0명", "배치 칸 2개 이상 남김"];
}
