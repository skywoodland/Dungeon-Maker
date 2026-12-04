/**
 * 일일 임무 (SPEC_V4 §8.4) — 매일 3개, 날짜로 고정. 보상은 골드.
 */

import type { DailyMissionId, DailyState } from "../types/game";
import { DAILY_GOLD_PER_CHAPTER } from "./balance";

export interface DailyMissionDef {
  id: DailyMissionId;
  label: string;
  goal: number;
}

export const DAILY_MISSIONS: Record<DailyMissionId, DailyMissionDef> = {
  CLEAR: { id: "CLEAR", label: "스테이지 클리어", goal: 2 },
  KILLS: { id: "KILLS", label: "모험가 처치", goal: 400 },
  SKILLS: { id: "SKILLS", label: "군주 스킬 사용", goal: 10 },
  EARLY_CALLS: { id: "EARLY_CALLS", label: "웨이브 조기 호출", goal: 5 },
  UPGRADES: { id: "UPGRADES", label: "마력 강화", goal: 30 },
  THREE_STAR: { id: "THREE_STAR", label: "별 3개 클리어", goal: 1 },
};

const ALL: DailyMissionId[] = ["CLEAR", "KILLS", "SKILLS", "EARLY_CALLS", "UPGRADES", "THREE_STAR"];

export function todayKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** 날짜 문자열로 정해지는 오늘의 3개 */
export function dailyMissionsFor(date: string): DailyMissionId[] {
  let h = 2166136261;
  for (let i = 0; i < date.length; i++) h = Math.imul(h ^ date.charCodeAt(i), 16777619);
  const pool = [...ALL];
  const out: DailyMissionId[] = [];
  while (out.length < 3) {
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    out.push(pool.splice(h % pool.length, 1)[0]);
  }
  return out;
}

export function freshDaily(date = todayKey()): DailyState {
  return { date, progress: {}, claimed: [] };
}

export function currentDaily(d: DailyState | undefined): DailyState {
  const today = todayKey();
  return d && d.date === today ? d : freshDaily(today);
}

export function dailyGoldReward(highestChapter: number): number {
  return DAILY_GOLD_PER_CHAPTER * Math.max(1, highestChapter);
}

export interface DailyBattleInput {
  victory: boolean;
  kills: number;
  skills: number;
  earlyCalls: number;
  upgrades: number;
  stars: number;
}

export function applyBattleToDaily(d: DailyState, b: DailyBattleInput): DailyState {
  const cur = currentDaily(d);
  const p = { ...cur.progress };
  const add = (id: DailyMissionId, n: number) => {
    if (n > 0) p[id] = (p[id] ?? 0) + n;
  };
  if (b.victory) add("CLEAR", 1);
  add("KILLS", b.kills);
  add("SKILLS", b.skills);
  add("EARLY_CALLS", b.earlyCalls);
  add("UPGRADES", b.upgrades);
  if (b.victory && b.stars >= 3) add("THREE_STAR", 1);
  return { ...cur, progress: p };
}
