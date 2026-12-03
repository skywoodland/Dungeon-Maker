/**
 * 스테이지 도전 과제 (SPEC §4.4.1)
 *
 * - 일반 1개 / 고급 2개. 결정적(스테이지 번호 시드) — 같은 스테이지는 항상 같은 과제.
 * - 남은 배치 칸과 관련된 과제(배치 수 상한 등)는 만들지 않는다.
 * - '사용하기' 과제는 그 스테이지 시점에 반드시 열려 있는 대상만: 초기 일반 유닛 5종, 층수로 해금되는 함정, 보스층의 아군 보스.
 * - '사용 금지' 과제는 같은 그룹에 해금 보장 종류가 4종 이상일 때만 (골고루 배치 규칙으로 막히지 않도록).
 * - 'n기 이상 배치'는 전투 내내 열리는 칸(시작 쿼터 + 정비 보너스)과 골고루 배치 규칙으로 실제 달성 가능한지 검증한다.
 * - 웨이브 특성이 '함정 감지'인 스테이지에는 함정 사용 과제를 붙이지 않는다.
 */

import type { Challenge, DeployQuota, Difficulty, MonsterId, TrapId } from "../types/game";
import { MONSTERS, MONSTER_IDS, TRAPS, TRAP_IDS } from "./balance";
import { SKILLS, SKILL_IDS } from "./skills";

export interface ChallengeContext {
  difficulty: Difficulty;
  index: number;
  chapter: number;
  isBoss: boolean;
  quota: DeployQuota;
  waveBonus: DeployQuota;
  waveCount: number;
  totalEnemies: number;
  /** 이 스테이지에 '함정 감지' 웨이브 특성이 있는지 */
  trapSight: boolean;
  /** 직전 스테이지 과제 — 같은 과제가 연달아 나오지 않게 피한다 */
  avoid?: Challenge[];
}

/** 전투 결과에서 도전 과제를 판정하는 데 쓰는 값 */
export interface ChallengeStats {
  /** 종류별 전투 중 배치 수 (refKey → 개수, 정비 추가분 포함) */
  placed: Record<string, number>;
  /** 함정(터렛 포함)으로 처치한 모험가 수 */
  trapKills: number;
  /** 아군 챕터 보스 생존 여부 (보스 미배치면 false) */
  bossAlive: boolean;
  /** 사용한 스킬 수 */
  skillsUsed: number;
}

const COMMONS: MonsterId[] = MONSTER_IDS.filter((id) => MONSTERS[id].unlock.kind === "INITIAL");
const AIR_UNITS = new Set<MonsterId>(MONSTER_IDS.filter((id) => MONSTERS[id].zone === "AIR"));
const TURRETS = new Set<TrapId>(TRAP_IDS.filter((id) => TRAPS[id].category === "TURRET"));

/** 해금이 보장되는 함정 (일반 S 도달 / 고급 X장 = 일반 X-10 클리어 후) */
function trapsAt(ctx: ChallengeContext): TrapId[] {
  const reach = ctx.difficulty === "ADVANCED" ? Math.min(50, ctx.chapter * 10 + 1) : ctx.index;
  return TRAP_IDS.filter((id) => {
    const u = TRAPS[id].unlock;
    return u.kind === "INITIAL" || (u.kind === "STAGE_REACHED" && u.stage <= reach);
  });
}

function skillsAt(ctx: ChallengeContext): number {
  const cleared = ctx.difficulty === "ADVANCED" ? ctx.chapter * 10 : ctx.index - 1;
  return SKILL_IDS.filter((id) => SKILLS[id].unlockStage <= cleared).length;
}

/** 전투 내내 열리는 그룹 칸 수 (시작 쿼터 + 정비 보너스) */
function slotsOf(ctx: ChallengeContext, g: keyof DeployQuota): number {
  return ctx.quota[g] + ctx.waveBonus[g] * Math.max(0, ctx.waveCount - 1);
}

/** 그룹 k종 중 한 종류를 n기 놓으려면 필요한 칸 (골고루 배치 규칙: 최솟값 + 2) */
function slotsNeeded(n: number, kinds: number): number {
  return n + (kinds - 1) * Math.max(0, n - 2);
}

/* ------------------------------------------------------------------ */
/* 문구                                                                 */
/* ------------------------------------------------------------------ */

export function challengeText(c: Challenge): string {
  switch (c.kind) {
    case "NO_UNIT":
      return `${MONSTERS[c.id].name} 없이 클리어`;
    case "NO_TRAP":
      return `${TRAPS[c.id].name} 없이 클리어`;
    case "NO_AIR":
      return "공중 유닛 없이 클리어";
    case "NO_TURRET":
      return "터렛 함정 없이 클리어";
    case "USE_UNIT":
      return `${MONSTERS[c.id].name} ${c.count}기 이상 배치`;
    case "USE_TRAP":
      return `${TRAPS[c.id].name} ${c.count}개 이상 배치`;
    case "TRAP_KILLS":
      return `함정으로 ${c.count}명 이상 처치`;
    case "BOSS_SURVIVES":
      return "아군 보스 생존";
    case "NO_SKILL":
      return "스킬 없이 클리어";
  }
}

export interface ChallengeResult {
  met: boolean;
  /** 진행 표시 (예: "2/3기") */
  progress?: string;
  /** 한 끗 차이 안내 (예: "1기 부족") */
  shortfall?: string;
}

export function evaluateChallenge(c: Challenge, st: ChallengeStats): ChallengeResult {
  const count = (key: string) => st.placed[key] ?? 0;
  switch (c.kind) {
    case "NO_UNIT": {
      const n = count(`MONSTER:${c.id}`);
      return { met: n === 0, shortfall: n ? `${MONSTERS[c.id].name} ${n}기 배치함` : undefined };
    }
    case "NO_TRAP": {
      const n = count(`TRAP:${c.id}`);
      return { met: n === 0, shortfall: n ? `${TRAPS[c.id].name} ${n}개 배치함` : undefined };
    }
    case "NO_AIR": {
      const n = [...AIR_UNITS].reduce((s, id) => s + count(`MONSTER:${id}`), 0);
      return { met: n === 0, shortfall: n ? `공중 유닛 ${n}기 배치함` : undefined };
    }
    case "NO_TURRET": {
      const n = [...TURRETS].reduce((s, id) => s + count(`TRAP:${id}`), 0);
      return { met: n === 0, shortfall: n ? `터렛 ${n}개 배치함` : undefined };
    }
    case "USE_UNIT": {
      const n = count(`MONSTER:${c.id}`);
      return { met: n >= c.count, progress: `${n}/${c.count}기`, shortfall: n < c.count ? `${c.count - n}기 부족` : undefined };
    }
    case "USE_TRAP": {
      const n = count(`TRAP:${c.id}`);
      return { met: n >= c.count, progress: `${n}/${c.count}개`, shortfall: n < c.count ? `${c.count - n}개 부족` : undefined };
    }
    case "TRAP_KILLS":
      return {
        met: st.trapKills >= c.count,
        progress: `${st.trapKills}/${c.count}명`,
        shortfall: st.trapKills < c.count ? `${c.count - st.trapKills}명 부족` : undefined,
      };
    case "BOSS_SURVIVES":
      return { met: st.bossAlive, shortfall: st.bossAlive ? undefined : "아군 보스가 쓰러짐" };
    case "NO_SKILL":
      return { met: st.skillsUsed === 0, shortfall: st.skillsUsed ? `스킬 ${st.skillsUsed}회 사용` : undefined };
  }
}

/* ------------------------------------------------------------------ */
/* 생성                                                                 */
/* ------------------------------------------------------------------ */

/** 챕터 테마별 과제 우선순위 — 앞쪽일수록 자주 나온다 */
const THEME: Record<number, Challenge["kind"][]> = {
  1: ["USE_UNIT", "NO_UNIT", "USE_TRAP", "NO_AIR", "TRAP_KILLS"],
  2: ["USE_TRAP", "TRAP_KILLS", "NO_TURRET", "NO_UNIT", "USE_UNIT"],
  3: ["USE_UNIT", "NO_TRAP", "USE_TRAP", "NO_AIR", "TRAP_KILLS"],
  4: ["NO_TURRET", "USE_TRAP", "NO_UNIT", "NO_AIR", "NO_SKILL"],
  5: ["USE_TRAP", "TRAP_KILLS", "NO_TRAP", "NO_SKILL", "USE_UNIT"],
};

/** 챕터별 '사용하기' 일반 유닛 선호 (맵 구조에 어울리는 유닛) */
const UNIT_PICK: Record<number, MonsterId[]> = {
  1: ["goblin", "skeleton", "mud-golem", "spider", "bat"],
  2: ["spider", "mud-golem", "goblin", "bat", "skeleton"],
  3: ["spider", "skeleton", "bat", "goblin", "mud-golem"],
  4: ["mud-golem", "bat", "skeleton", "goblin", "spider"],
  5: ["skeleton", "spider", "goblin", "bat", "mud-golem"],
};

/** 챕터별 '사용하기' 함정 선호 (뒤쪽 = 최근 해금 함정 우선) */
const TRAP_PICK: TrapId[] = ["crusher-wall", "fire-tripwire", "lightning-trap", "flame-turret", "poison-gas", "spike-floor", "mine", "arrow-turret"];

const ALL_KINDS: Challenge["kind"][] = ["USE_UNIT", "NO_UNIT", "USE_TRAP", "NO_TRAP", "NO_AIR", "NO_TURRET", "TRAP_KILLS", "NO_SKILL"];

function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** 후보 과제 목록 (종류별 1개씩, 달성 가능성 검증 완료) */
function candidates(ctx: ChallengeContext, salt: number): Challenge[] {
  const out: Challenge[] = [];
  // 테마 순서 뒤에 나머지 종류를 붙여 후보가 모자라지 않게 한다
  const kinds = [...THEME[ctx.chapter], ...ALL_KINDS.filter((k) => !THEME[ctx.chapter].includes(k))];
  const traps = trapsAt(ctx);
  const ambushTraps = traps.filter((id) => !TURRETS.has(id));
  const commonSlots = slotsOf(ctx, "COMMON");
  const trapSlots = slotsOf(ctx, "trap");
  const pick = <T,>(arr: T[], k: number): T => arr[hash(ctx.index * 3 + salt, k) % arr.length];

  for (const kind of kinds) {
    switch (kind) {
      case "USE_UNIT": {
        // 일반 5종 중 하나를 n기 — 1장(일반 주력)은 3기까지, 그 외 2기
        const units = UNIT_PICK[ctx.chapter];
        const id = pick(units, 1);
        let n = ctx.chapter === 1 && ctx.index > 1 ? 3 : 2;
        while (n > 2 && slotsNeeded(n, COMMONS.length) > commonSlots) n--;
        if (commonSlots >= n) out.push({ kind: "USE_UNIT", id, count: n });
        break;
      }
      case "NO_UNIT": {
        // 탱커·근접 주력을 빼면 운영이 크게 달라진다 (일반 5종 → 해금 보장 4종 이상)
        const pool: MonsterId[] = ctx.chapter === 4 ? ["mud-golem", "skeleton"] : ["goblin", "skeleton", "mud-golem", "spider"];
        const id = pick(pool, 2);
        if (ctx.index > 1) out.push({ kind: "NO_UNIT", id });
        break;
      }
      case "NO_AIR":
        if (ctx.index > 1) out.push({ kind: "NO_AIR" });
        break;
      case "NO_TURRET":
        if (traps.length >= 4 && ambushTraps.length >= 2) out.push({ kind: "NO_TURRET" });
        break;
      case "NO_TRAP": {
        if (traps.length < 4) break;
        const id = pick(traps.filter((x) => x !== "arrow-turret"), 3);
        out.push({ kind: "NO_TRAP", id });
        break;
      }
      case "USE_TRAP": {
        if (ctx.trapSight) break;
        // 최근에 해금된 함정을 우선 — 새 함정을 써 보게 만든다
        const pool = TRAP_PICK.filter((id) => traps.includes(id)).slice(0, 3);
        const id = pick(pool, 4);
        const n = slotsNeeded(3, traps.length) <= trapSlots && ctx.chapter >= 3 ? 3 : 2;
        if (trapSlots >= n) out.push({ kind: "USE_TRAP", id, count: n });
        break;
      }
      case "TRAP_KILLS": {
        if (ctx.trapSight) break;
        const ratio = ctx.difficulty === "ADVANCED" ? 0.2 : 0.15;
        out.push({ kind: "TRAP_KILLS", count: Math.max(3, Math.round(ctx.totalEnemies * ratio)) });
        break;
      }
      case "NO_SKILL":
        if (skillsAt(ctx) > 0) out.push({ kind: "NO_SKILL" });
        break;
      case "BOSS_SURVIVES":
        break;
    }
  }
  return out;
}

/** 두 과제를 한 판에 같이 달성할 수 있는지 (서로 모순 금지) */
function compatible(a: Challenge, b: Challenge): boolean {
  if (a.kind === b.kind) return false;
  const pair = (x: Challenge["kind"], y: Challenge["kind"]) => (a.kind === x && b.kind === y) || (a.kind === y && b.kind === x);
  const get = <K extends Challenge["kind"]>(k: K) => (a.kind === k ? a : b) as Extract<Challenge, { kind: K }>;
  if (pair("NO_UNIT", "USE_UNIT")) return false;
  if (pair("NO_AIR", "USE_UNIT")) return !AIR_UNITS.has(get("USE_UNIT").id);
  if (pair("NO_TRAP", "USE_TRAP")) return false;
  if (pair("NO_TURRET", "USE_TRAP")) return !TURRETS.has(get("USE_TRAP").id);
  if (pair("NO_TURRET", "TRAP_KILLS")) return false;
  if (pair("NO_TRAP", "TRAP_KILLS")) return false;
  if (pair("NO_UNIT", "NO_AIR")) return false;
  return true;
}

export function buildChallenges(ctx: ChallengeContext): Challenge[] {
  const want = ctx.difficulty === "ADVANCED" ? 2 : 1;
  const out: Challenge[] = [];
  // 보스층: 아군 보스를 지켜 내는 과제가 고정 1개
  if (ctx.isBoss) out.push({ kind: "BOSS_SURVIVES" });
  // 1-1 튜토리얼: 가볍게 — 고블린 2기
  if (ctx.difficulty === "NORMAL" && ctx.index === 1) return [{ kind: "USE_UNIT", id: "goblin", count: 2 }];

  const salt = ctx.difficulty === "ADVANCED" ? 101 : 7;
  const pool = candidates(ctx, salt);
  // 테마 상위 후보(앞 5개) 안에서 층마다 돌아가며 고른다 — 이웃 스테이지와 같은 과제가 겹치지 않게
  const head = Math.min(5, pool.length);
  const start = (ctx.index * (ctx.difficulty === "ADVANCED" ? 2 : 1) + (ctx.difficulty === "ADVANCED" ? 3 : 0)) % Math.max(1, head);
  const avoided = new Set((ctx.avoid ?? []).map(challengeText));
  for (const strict of [true, false]) {
    for (let i = 0; i < pool.length && out.length < want; i++) {
      const c = pool[(start + i) % pool.length];
      if (strict && avoided.has(challengeText(c))) continue;
      if (out.every((o) => o !== c && compatible(o, c))) out.push(c);
    }
  }
  return out;
}
