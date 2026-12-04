/**
 * 스테이지 도전 과제 (v5) — 판마다 하나, 별과 별개. 처음 달성하면 골드 1회.
 * 영구 능력치가 아니라 골드만 준다 (CLAUDE.md: 영구 스탯 강화 금지).
 */

import { baseGold } from "./balance";
import type { Difficulty } from "../types/game";

export interface ChallengeStats {
  victory: boolean;
  leaks: number;
  earlyCalls: number;
  skills: number;
  upgrades: number;
  subcoresLost: number;
  lordDeaths: number;
  lordKills: number;
  carts: number;
  trapsPlaced: number;
  monstersPlaced: number;
}

export interface ChallengeDef {
  text: string;
  /** 진행 표시용 짧은 기준 */
  check: (o: ChallengeStats) => boolean;
}

export const CHALLENGES: Record<number, ChallengeDef> = {
  1: { text: "적을 한 명도 통과시키지 않기", check: (o) => o.leaks === 0 },
  2: { text: "보물 수레를 1대 이상 잡기", check: (o) => o.carts >= 1 },
  3: { text: "조기 호출 2회 이상", check: (o) => o.earlyCalls >= 2 },
  4: { text: "군주 스킬을 쓰지 않고 보스 처치", check: (o) => o.skills === 0 },
  5: { text: "보조 코어를 하나도 잃지 않기", check: (o) => o.subcoresLost === 0 },
  6: { text: "함정은 3번 이하로만 설치", check: (o) => o.trapsPlaced <= 3 },
  7: { text: "군주가 한 번도 쓰러지지 않기", check: (o) => o.lordDeaths === 0 },
  8: { text: "군주로 적 15명 처치", check: (o) => o.lordKills >= 15 },
  9: { text: "보물 수레 2대 모두 잡기", check: (o) => o.carts >= 2 },
  10: { text: "조기 호출 5회 이상", check: (o) => o.earlyCalls >= 5 },
  11: { text: "몬스터는 6번 이하로만 소환", check: (o) => o.monstersPlaced <= 6 },
  12: { text: "적을 2명 이하로만 통과시키기", check: (o) => o.leaks <= 2 },
  13: { text: "함정 없이 클리어", check: (o) => o.trapsPlaced === 0 },
  14: { text: "강화 10회 이상", check: (o) => o.upgrades >= 10 },
  15: { text: "보조 코어를 하나도 잃지 않기", check: (o) => o.subcoresLost === 0 },
  16: { text: "군주가 한 번도 쓰러지지 않고 보스 처치", check: (o) => o.lordDeaths === 0 },
  17: { text: "조기 호출 4회 이상", check: (o) => o.earlyCalls >= 4 },
  18: { text: "군주로 적 30명 처치", check: (o) => o.lordKills >= 30 },
  19: { text: "적을 3명 이하로만 통과시키기", check: (o) => o.leaks <= 3 },
  20: { text: "군주 스킬을 쓰지 않고 최종 보스 처치", check: (o) => o.skills === 0 },
};

export function challengeGold(S: number, difficulty: Difficulty): number {
  return Math.round(baseGold(S) * 0.6 * (difficulty === "HEROIC" ? 1.5 : 1) / 10) * 10;
}

export function challengeMet(S: number, o: ChallengeStats): boolean {
  const c = CHALLENGES[S];
  return !!c && o.victory && c.check(o);
}
