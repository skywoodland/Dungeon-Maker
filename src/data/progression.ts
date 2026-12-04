/**
 * 성장 제한 규칙 (SPEC §4.4.1, §4.5.1, §4.5.2)
 *
 * - 유닛 강화: 같은 등급(일반/고급/희귀/정예) 안에서 해금된 유닛끼리만 비교한다.
 *   최대 레벨에 도달하지 않은 유닛 중 '가장 낮은 레벨'인 유닛만 다음 레벨로 올릴 수 있다.
 *   (= 같은 등급 유닛들의 레벨 차이는 최대 1)
 * - 함정 강화: 위 균형 규칙 + 해금된 함정 수만큼 강화 한도(Lv.N)가 열린다.
 *   8종을 모두 해금하면 한도가 Lv.12 로 풀린다. 새 함정은 '해금 직전 한도' 레벨로 지급된다.
 * - 별점: 일반 = 도전 과제 / 무통과 / 남은 배치 2개 이상, 고급 = 도전 과제 2개 / 남은 배치 2개 이상 (한 판 기준)
 */

import { MONSTERS, MONSTER_IDS, TRAP_IDS, TRAP_MAX_LEVEL, UNLOCK_LEVEL, maxUnitLevel, unitUpgradeCost } from "./balance";
import { challengeText, evaluateChallenge, type ChallengeStats } from "./challenges";
import type { MonsterId, SaveData, StageDef, TrapId } from "../types/game";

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

/** 해금된 함정 수 기준 강화 한도 (전부 해금 시 Lv.12) */
export function trapLevelCap(trapLevels: SaveData["trapLevels"]): number {
  const unlocked = TRAP_IDS.filter((k) => trapLevels[k] !== undefined).length;
  if (unlocked >= TRAP_IDS.length) return TRAP_MAX_LEVEL;
  return Math.min(TRAP_MAX_LEVEL, Math.max(1, unlocked));
}

export function trapUpgradeBlock(trapLevels: SaveData["trapLevels"], id: TrapId): UpgradeBlock | null {
  const lv = trapLevels[id];
  if (lv === undefined) return { reason: "LOCKED" };
  if (lv >= TRAP_MAX_LEVEL) return { reason: "MAX_LEVEL" };
  const cap = trapLevelCap(trapLevels);
  if (lv >= cap) return { reason: "TRAP_CAP", cap };
  return balanceBlock(trapLevels, TRAP_IDS, id, () => TRAP_MAX_LEVEL);
}

/** 새로 해금되는 함정의 시작 레벨 = 해금 직전 강화 한도 */
export function trapStartLevel(trapLevelsBefore: SaveData["trapLevels"]): number {
  return trapLevelCap(trapLevelsBefore);
}

/* ------------------------------------------------------------------ */
/* 별점 (SPEC §4.4.1)                                                    */
/* ------------------------------------------------------------------ */

/** ★ 판정에 필요한 '남은 배치 칸' */
export const STAR_LEFTOVER = 2;

export interface StarInput {
  stage: StageDef;
  /** 코어를 통과한 모험가 수 */
  leaks: number;
  /** 전투 종료 시 쓰지 않고 남긴 함정 + 몬스터 배치 칸 (보스 칸 제외, 웨이브 추가분 포함) */
  leftover: number;
  /** 도전 과제 판정 재료 */
  stats: ChallengeStats;
}

export interface StarCheck {
  label: string;
  met: boolean;
  /** 진행 표시 (예: "2/3기") */
  progress?: string;
  /** '아깝다' 안내 (예: "1기 부족") */
  shortfall?: string;
  challenge?: boolean;
}

/**
 * 별 3개 조건 — 클리어한 한 판 안에서 충족한 조건 수가 그 판의 별 (최고 기록만 저장)
 * - 일반: 도전 과제 / 코어 통과 0명 / 남은 배치 칸 2개 이상
 * - 고급: 도전 과제 1 / 도전 과제 2 / 남은 배치 칸 2개 이상
 */
export function starChecks(input: StarInput): StarCheck[] {
  const out: StarCheck[] = input.stage.challenges.map((c) => {
    const r = evaluateChallenge(c, input.stats);
    return { label: challengeText(c), met: r.met, progress: r.progress, shortfall: r.shortfall, challenge: true };
  });
  if (input.stage.difficulty === "NORMAL") {
    out.push({ label: "코어 통과 0명", met: input.leaks === 0, shortfall: input.leaks ? `${input.leaks}명 통과` : undefined });
  }
  out.push({
    label: `배치 칸 ${STAR_LEFTOVER}개 이상 남김`,
    met: input.leftover >= STAR_LEFTOVER,
    progress: `${input.leftover}칸`,
    shortfall: input.leftover < STAR_LEFTOVER ? `남은 배치 칸 ${STAR_LEFTOVER - input.leftover}개 부족` : undefined,
  });
  return out;
}

export function starCount(input: StarInput): number {
  return starChecks(input).filter((c) => c.met).length;
}

/** 별점 조건 설명 (스테이지 선택 시트용) */
export function starCriteria(stage: StageDef): { label: string; challenge: boolean }[] {
  return [
    ...stage.challenges.map((c) => ({ label: challengeText(c), challenge: true })),
    ...(stage.difficulty === "NORMAL" ? [{ label: "코어 통과 0명", challenge: false }] : []),
    { label: `배치 칸 ${STAR_LEFTOVER}개 이상 남김`, challenge: false },
  ];
}

/* ------------------------------------------------------------------ */
/* '아깝다' — 다음 해금까지의 강화 안내 (SPEC §4.4.2)                      */
/* ------------------------------------------------------------------ */

export interface UnlockNudge {
  text: string;
  /** 지금 바로 할 수 있는 일 */
  hint?: string;
}

/**
 * 가장 가까운 상위 유닛 해금 (일반/고급 Lv.10 → 상위 등급) 을 찾아 안내한다.
 * 같은 등급 균형 규칙·재화 부족까지 반영한 문구.
 */
export function nextUnlockNudge(
  save: Pick<SaveData, "unitLevels" | "gold" | "magicStone">,
): UnlockNudge | null {
  let best: { id: MonsterId; next: MonsterId; gap: number } | null = null;
  for (const id of MONSTER_IDS) {
    const lv = save.unitLevels[id];
    const d = MONSTERS[id];
    if (lv === undefined || (d.tier !== "COMMON" && d.tier !== "ADVANCED")) continue;
    const next = MONSTER_IDS.find((m) => MONSTERS[m].evolvesFrom === id);
    if (!next || save.unitLevels[next] !== undefined) continue;
    const gap = UNLOCK_LEVEL - lv;
    if (gap <= 0) continue;
    if (!best || gap < best.gap) best = { id, next, gap };
  }
  if (!best) return null;
  const text = `${MONSTERS[best.id].name} Lv.${UNLOCK_LEVEL}까지 ${best.gap}레벨 → ${MONSTERS[best.next].name} 해금`;
  const block = unitUpgradeBlock(save.unitLevels, best.id);
  if (block?.reason === "TIER_BALANCE") {
    const names = block.laggards.slice(0, 2).map((k) => MONSTERS[k as MonsterId].name).join(" · ");
    return { text, hint: `${names} 먼저 Lv.${block.targetLevel}` };
  }
  const lv = save.unitLevels[best.id] ?? 1;
  const cost = unitUpgradeCost(MONSTERS[best.id].tier, lv);
  if (cost) {
    const lackGold = cost.gold - save.gold;
    const lackMana = cost.magicStone - save.magicStone;
    if (lackGold > 0) return { text, hint: `다음 강화까지 골드 ${lackGold.toLocaleString()} 부족` };
    if (lackMana > 0) return { text, hint: `다음 강화까지 마력석 ${lackMana.toLocaleString()} 부족` };
    return { text, hint: "지금 바로 강화할 수 있어요" };
  }
  return { text };
}
