/**
 * 주간 변형 규칙 · 끝없는 심연 (v5)
 * 스토리 진행 · 별 기록과 분리된 모드. 보상은 골드만 (영구 능력치 없음).
 */

import { STAGES_PER_CHAPTER, baseGold } from "./balance";
import { mulberry32 } from "./maps";
import { getStage } from "./stages";
import type { StageDef, StageRules, WaveDef } from "../types/game";

/* ------------------------------------------------------------------ */
/* 주간 변형 규칙                                                         */
/* ------------------------------------------------------------------ */

export type MutatorId = "MANA_FLOOD" | "SWIFT" | "GLASS" | "IRON_MARCH" | "BOUNTY_FEST";

export interface MutatorDef {
  id: MutatorId;
  name: string;
  desc: string;
  rules: StageRules;
  lives?: number;
  startManaAdd?: number;
  enemyHpMul?: number;
}

export const MUTATORS: Record<MutatorId, MutatorDef> = {
  MANA_FLOOD: { id: "MANA_FLOOD", name: "마력의 홍수", desc: "마력 재생 2배 · 대신 생명 3", rules: { manaRegenMul: 2 }, lives: 3 },
  SWIFT: { id: "SWIFT", name: "질주하는 원정대", desc: "적 이동 속도 +35% · 처치 마력 +50%", rules: { enemyMoveMul: 1.35, bountyMul: 1.5 } },
  GLASS: { id: "GLASS", name: "유리 대포", desc: "몬스터 HP -35% · 적 HP -25%", rules: { allyHpMul: 0.65 }, enemyHpMul: 0.75 },
  IRON_MARCH: { id: "IRON_MARCH", name: "강철 행군", desc: "모든 적 물리 · 마법 방어 +20% · 시작 마력 +150", rules: { enemyResistAdd: 0.2 }, startManaAdd: 150 },
  BOUNTY_FEST: { id: "BOUNTY_FEST", name: "현상금 축제", desc: "처치 마력 2배 · 적 HP +40%", rules: { bountyMul: 2 }, enemyHpMul: 1.4 },
};

const MUTATOR_IDS = Object.keys(MUTATORS) as MutatorId[];

/** 월요일 시작 주 키 — "2026-12-01" (그 주 월요일 날짜) */
export function weekKey(d = new Date()): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - day);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 이번 주 규칙과 스테이지 — 스테이지는 일반 난이도에서 깬 범위 안 (보스 판 제외) */
export function weeklyFor(key: string, highestCleared: number): { S: number; mutator: MutatorId } {
  const rnd = mulberry32(hash(key));
  const mutator = MUTATOR_IDS[Math.floor(rnd() * MUTATOR_IDS.length)];
  const pool: number[] = [];
  for (let S = 1; S <= Math.max(1, highestCleared); S++) if (S % STAGES_PER_CHAPTER !== 0) pool.push(S);
  const S = pool.length ? pool[Math.floor(rnd() * pool.length)] : 1;
  return { S, mutator };
}

export function weeklyGold(S: number): number {
  return Math.round((baseGold(S) * 2) / 10) * 10;
}

export function weeklyStage(S: number, mutator: MutatorId): StageDef {
  const base = getStage("NORMAL", S);
  const m = MUTATORS[mutator];
  return {
    ...base,
    key: base.key,
    name: `${base.name} · ${m.name}`,
    mode: "WEEKLY",
    rules: m.rules,
    lives: m.lives ?? base.lives,
    startMana: base.startMana + (m.startManaAdd ?? 0),
    enemyHpMul: base.enemyHpMul * (m.enemyHpMul ?? 1),
    storyCard: undefined,
  };
}

/* ------------------------------------------------------------------ */
/* 끝없는 심연 (무한 모드)                                                */
/* ------------------------------------------------------------------ */

export const ENDLESS_UNLOCK_S = 8;
export const ENDLESS_MAX_WAVES = 60;
/** 웨이브마다 적 HP +9% (공격력은 √배율) */
export const ENDLESS_HP_STEP = 0.09;

/** 바탕이 될 스테이지 — 일반 난이도에서 깬 가장 높은 비보스 판 */
export function endlessBase(highestCleared: number): number {
  let S = Math.max(1, Math.min(20, highestCleared));
  if (S % STAGES_PER_CHAPTER === 0) S -= 1;
  return Math.max(1, S);
}

export function endlessStage(S: number): StageDef {
  const base = getStage("NORMAL", S);
  const cycle = base.waves.filter((w) => w.tag !== "BOSS");
  const waves: WaveDef[] = [];
  for (let n = 1; n <= ENDLESS_MAX_WAVES; n++) {
    const src = cycle[(n - 1) % cycle.length];
    waves.push({
      ...src,
      index: n,
      groups: src.groups.map((g) => ({ ...g })),
      hpMul: 1 + ENDLESS_HP_STEP * (n - 1),
      tag: n % 10 === 0 ? "CRISIS" : undefined,
    });
  }
  return {
    ...base,
    name: `끝없는 심연 · ${base.name}`,
    mode: "ENDLESS",
    waves,
    storyCard: undefined,
    newEnemies: [],
  };
}

/** 무한 모드 골드 — 버틴 웨이브 × 20, 최고 기록을 넘긴 웨이브마다 +60 */
export function endlessGold(waves: number, prevBest: number): number {
  return waves * 20 + Math.max(0, waves - prevBest) * 60;
}

export function randomSeedFor(key: string): number {
  return hash(key) & 0xffffff;
}
