/**
 * 별점 · 스테이지 임무 · 일일 임무 (SPEC_V3 §4.4.2, §4.4.3, §12)
 */

import type { DailyMissionId, DailyState, MonsterId, SaveData, StageDef, StageMission } from "../types/game";
import { MONSTERS, MONSTER_IDS, UNLOCK_LEVEL, branchDef, maxUnitLevel, xpToNext } from "./balance";
import { createRng, missionText } from "./stages";

/* ------------------------------------------------------------------ */
/* 전투 통계                                                            */
/* ------------------------------------------------------------------ */

/** 전투 한 판의 집계 — 별점 · 일일 임무 · 경험치 판정 재료 */
export interface BattleStats {
  /** 코어를 통과한 모험가 수 */
  leaks: number;
  /** 몬스터 종류별 소환 수 (사전 배치 포함) */
  summoned: Partial<Record<MonsterId, number>>;
  /** 함정 설치 수 (사전 배치 포함) */
  trapsPlaced: number;
  trapKills: number;
  lordKills: number;
  kills: number;
  lordDeaths: number;
  skillCasts: number;
  earlyCalls: number;
}

export function emptyBattleStats(): BattleStats {
  return { leaks: 0, summoned: {}, trapsPlaced: 0, trapKills: 0, lordKills: 0, kills: 0, lordDeaths: 0, skillCasts: 0, earlyCalls: 0 };
}

export function totalSummoned(st: BattleStats): number {
  return Object.values(st.summoned).reduce((a, b) => a + (b ?? 0), 0);
}

/* ------------------------------------------------------------------ */
/* 별점                                                                 */
/* ------------------------------------------------------------------ */

export interface StarCheck {
  label: string;
  met: boolean;
  /** 진행 표시 (예: "2/3기") */
  progress?: string;
  /** '아깝다' 안내 (예: "1회 부족") */
  shortfall?: string;
}

export function evaluateMission(m: StageMission, st: BattleStats): { met: boolean; progress?: string; shortfall?: string } {
  const need = (have: number, want: number, unit: string) => ({
    met: have >= want,
    progress: `${Math.min(have, want)}/${want}${unit}`,
    shortfall: have >= want ? undefined : `${want - have}${unit} 부족`,
  });
  switch (m.kind) {
    case "LORD_ALIVE":
      return { met: st.lordDeaths === 0, shortfall: st.lordDeaths ? `군주 ${st.lordDeaths}회 쓰러짐` : undefined };
    case "EARLY_CALLS":
      return need(st.earlyCalls, m.count, "회");
    case "SKILL_CASTS":
      return need(st.skillCasts, m.count, "회");
    case "USE_UNIT":
      return need(st.summoned[m.id] ?? 0, m.count, "기");
    case "TRAP_KILLS":
      return need(st.trapKills, m.count, "명");
    case "LORD_KILLS":
      return need(st.lordKills, m.count, "명");
    case "NO_TRAP":
      return { met: st.trapsPlaced === 0, shortfall: st.trapsPlaced ? `함정 ${st.trapsPlaced}개 설치` : undefined };
  }
}

/** ★1 클리어 · ★2 코어 피해 0 · ★3 스테이지 임무 */
export function starChecks(stage: StageDef, victory: boolean, st: BattleStats): StarCheck[] {
  const m = evaluateMission(stage.mission, st);
  return [
    { label: "클리어", met: victory },
    { label: "코어 피해 0", met: victory && st.leaks === 0, shortfall: st.leaks ? `코어 ${st.leaks}명 통과` : undefined },
    { label: missionText(stage.mission), met: victory && m.met, progress: m.progress, shortfall: m.shortfall },
  ];
}

export function starCount(stage: StageDef, victory: boolean, st: BattleStats): number {
  return victory ? starChecks(stage, victory, st).filter((c) => c.met).length : 0;
}

export function starCriteria(stage: StageDef): string[] {
  return ["클리어", "코어 피해 0", missionText(stage.mission)];
}

/* ------------------------------------------------------------------ */
/* '아깝다' — 가장 가까운 레벨업 · 진화 안내                               */
/* ------------------------------------------------------------------ */

export interface GrowthNudge {
  text: string;
  hint?: string;
}

export function nextGrowthNudge(save: Pick<SaveData, "unitLevels" | "unitXp" | "unitBranches" | "deck">): GrowthNudge | null {
  let best: { id: MonsterId; gap: number; lv: number } | null = null;
  for (const id of save.deck.monsters) {
    const lv = save.unitLevels[id];
    if (lv === undefined || lv >= maxUnitLevel(MONSTERS[id].tier)) continue;
    const gap = xpToNext(lv) - (save.unitXp[id] ?? 0);
    if (!best || gap < best.gap) best = { id, gap, lv };
  }
  if (!best) return null;
  const name = branchDef(best.id, save.unitBranches[best.id])?.name ?? MONSTERS[best.id].name;
  const next = best.lv + 1;
  const evolves = next === UNLOCK_LEVEL && MONSTERS[best.id].tier !== "ELITE";
  const higher = MONSTER_IDS.find((m) => MONSTERS[m].evolvesFrom === best!.id);
  const after = evolves ? ` → 진화 분기${higher && save.unitLevels[higher] === undefined ? ` · ${MONSTERS[higher].name} 해금` : ""}` : "";
  return { text: `${name} Lv.${next}까지 경험치 ${best.gap}${after}`, hint: "군단에서 골드로 훈련할 수 있어요" };
}

/* ------------------------------------------------------------------ */
/* 일일 임무 (SPEC §12)                                                  */
/* ------------------------------------------------------------------ */

export interface DailyMissionDef {
  id: DailyMissionId;
  label: string;
  target: number;
}

export const DAILY_MISSIONS: Record<DailyMissionId, DailyMissionDef> = {
  CLEAR: { id: "CLEAR", label: "스테이지 클리어", target: 3 },
  KILLS: { id: "KILLS", label: "모험가 처치", target: 120 },
  SKILLS: { id: "SKILLS", label: "군주 스킬 사용", target: 8 },
  EARLY_CALLS: { id: "EARLY_CALLS", label: "웨이브 조기 호출", target: 5 },
  SUMMONS: { id: "SUMMONS", label: "몬스터 소환", target: 30 },
  THREE_STAR: { id: "THREE_STAR", label: "별 3개로 클리어", target: 1 },
};

const DAILY_IDS = Object.keys(DAILY_MISSIONS) as DailyMissionId[];
export const DAILY_COUNT = 3;
export const DAILY_STONE_REWARD = 8;

/** 기기 현지 날짜 YYYY-MM-DD */
export function localDateKey(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 날짜로 정해지는 오늘의 임무 3개 */
export function dailyMissionsFor(date: string): DailyMissionId[] {
  const seed = date.split("-").reduce((a, n) => a * 37 + Number(n), 7);
  const rng = createRng(seed);
  const pool = [...DAILY_IDS];
  const out: DailyMissionId[] = [];
  while (out.length < DAILY_COUNT) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}

export function freshDaily(date: string = localDateKey()): DailyState {
  return { date, progress: {}, claimed: [] };
}

/** 날짜가 바뀌었으면 새 임무로 초기화 */
export function currentDaily(state: DailyState | undefined, date: string = localDateKey()): DailyState {
  return state && state.date === date ? state : freshDaily(date);
}

export function dailyGoldReward(highestChapter: number): number {
  return 150 * Math.max(1, highestChapter);
}

/** 전투 결과를 일일 임무 진행도에 반영 */
export function applyBattleToDaily(state: DailyState, st: BattleStats, victory: boolean, stars: number): DailyState {
  const ids = dailyMissionsFor(state.date);
  const add: Record<DailyMissionId, number> = {
    CLEAR: victory ? 1 : 0,
    KILLS: st.kills,
    SKILLS: st.skillCasts,
    EARLY_CALLS: st.earlyCalls,
    SUMMONS: totalSummoned(st),
    THREE_STAR: victory && stars >= 3 ? 1 : 0,
  };
  const progress = { ...state.progress };
  for (const id of ids) progress[id] = Math.min(DAILY_MISSIONS[id].target, (progress[id] ?? 0) + add[id]);
  return { ...state, progress };
}
