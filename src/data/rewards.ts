/**
 * 스테이지 보상 · 별 (SPEC §5.7, §8.1) — 골드 하나
 */

import type { Difficulty, StageRecord } from "../types/game";
import {
  DEFEAT_GOLD_RATIO,
  EARLY_CALL_GOLD_CAP,
  EARLY_CALL_GOLD_STEP,
  FIRST_CLEAR_MUL,
  HEROIC_MUL,
  REPLAY_MUL,
  STAR_GOLD_PER_S,
  STAR_LIVES,
  WAVES_PER_STAGE,
  baseGold,
} from "./balance";

export function starsFor(difficulty: Difficulty, victory: boolean, lives: number): number {
  if (!victory) return 0;
  const [two, three] = STAR_LIVES[difficulty];
  return lives >= three ? 3 : lives >= two ? 2 : 1;
}

export interface RewardBreakdown {
  stars: number;
  base: number;
  starBonus: number;
  greedBonus: number;
  total: number;
  firstClear: boolean;
  newStars: number;
}

export function computeReward(opts: {
  S: number;
  difficulty: Difficulty;
  victory: boolean;
  lives: number;
  earlyCalls: number;
  wavesCleared: number;
  record?: StageRecord;
}): RewardBreakdown {
  const { S, difficulty, victory, lives, earlyCalls, wavesCleared, record } = opts;
  const stars = starsFor(difficulty, victory, lives);
  const heroic = difficulty === "HEROIC" ? HEROIC_MUL : 1;
  if (!victory) {
    const base = Math.round(baseGold(S) * DEFEAT_GOLD_RATIO * (wavesCleared / WAVES_PER_STAGE) * heroic);
    return { stars: 0, base, starBonus: 0, greedBonus: 0, total: base, firstClear: false, newStars: 0 };
  }
  const firstClear = !record?.cleared;
  const base = Math.round(baseGold(S) * (firstClear ? FIRST_CLEAR_MUL : REPLAY_MUL) * heroic);
  const newStars = Math.max(0, stars - (record?.stars ?? 0));
  const starBonus = newStars * STAR_GOLD_PER_S * S;
  const greedMul = Math.min(EARLY_CALL_GOLD_CAP, EARLY_CALL_GOLD_STEP * earlyCalls);
  const greedBonus = Math.round(base * greedMul);
  return { stars, base, starBonus, greedBonus, total: base + starBonus + greedBonus, firstClear, newStars };
}
