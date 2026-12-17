/**
 * v4 스테이지 20 x 2 난이도 · 웨이브 10개 (튜토리얼 1-1은 5개, 1-2는 7개) (SPEC §2, §10.4 파티, §10.5)
 *
 * 웨이브는 스테이지 번호로 시드를 고정한 생성기로 만든다 (같은 스테이지 = 항상 같은 웨이브).
 * - 위협도(현상금 합) W(i) = 기준(S) x (1 + 0.32 x (i-1)), 4 · 7웨이브 고비 x1.25, 10웨이브 최종 x1.4
 * - 웨이브마다 들어오는 입구를 정하고, 그룹마다 경로를 나눠 갈림길 선택을 강요한다
 */

import type { ChapterId, Difficulty, EnemyId, SpawnGroup, StageDef, StageKey, WaveDef } from "../types/game";
import { CHAPTER_BOSS, CHAPTER_ECONOMY, ENEMIES, LIVES, STAGES_PER_CHAPTER, STAGE_COUNT, CHAPTER_CROWD, enemyMultiplier, waveCountFor } from "./balance";
import { MAPS, mulberry32 } from "./maps";
import { NIGHTMARE_STORY, STAGE_STORY } from "./story";

export const stageKey = (difficulty: Difficulty, index: number): StageKey => `${difficulty}-${index}`;

export function chapterOf(S: number): ChapterId {
  return (Math.floor((S - 1) / STAGES_PER_CHAPTER) + 1) as ChapterId;
}

export function floorOf(S: number): number {
  return ((S - 1) % STAGES_PER_CHAPTER) + 1;
}

export function stageLabel(S: number): string {
  return `${chapterOf(S)}-${floorOf(S)}`;
}

/* ------------------------------------------------------------------ */
/* 서사                                                                 */
/* ------------------------------------------------------------------ */



/* ------------------------------------------------------------------ */
/* 웨이브 생성                                                           */
/* ------------------------------------------------------------------ */

/** 스테이지별 등장 적 (첫 등장 S 이상) — 튜토리얼 구간은 직접 제한 */
function roster(S: number): EnemyId[] {
  const ids = (Object.keys(ENEMIES) as EnemyId[]).filter((id) => ENEMIES[id].cls === "BASIC" && !ENEMIES[id].cart && ENEMIES[id].firstStage <= S);
  return ids;
}

function heroes(S: number): EnemyId[] {
  return (Object.keys(ENEMIES) as EnemyId[]).filter((id) => ENEMIES[id].cls === "HERO" && ENEMIES[id].firstStage <= S);
}

/** 출현 간격 (초) — 잡병은 촘촘하게 */
function intervalOf(id: EnemyId): number {
  const e = ENEMIES[id];
  if (e.cls === "HERO") return 5;
  if (id === "recruit") return 0.9;
  if (id === "shieldbearer") return 2.6;
  if (e.flying) return 2;
  return 1.5;
}

/**
 * 스테이지 주력 적 (v6 상성) — 판마다 1~2종을 많이 보내서 덱을 바꿔 끼우게 한다.
 * 출격 카드의 "주요 위협 · 추천 카드"가 이 구성에서 계산된다.
 */
export const STAGE_FEATURE: Record<number, EnemyId[]> = {
  1: ["recruit"],
  2: ["thief"],
  3: ["knight"],
  4: ["knight"],
  5: ["griffin"],
  6: ["sapper"],
  7: ["mage", "archer"],
  8: ["thief", "recruit"],
  9: ["berserker"],
  10: ["hunter", "thief"],
  11: ["knight", "shieldbearer"],
  12: ["priest", "archer"],
  13: ["sapper", "recruit"],
  14: ["priest", "berserker"],
  15: ["griffin", "archer"],
  16: ["shieldbearer", "priest"],
  17: ["hunter", "knight"],
  18: ["sapper", "mage"],
  19: ["griffin", "berserker"],
  20: ["knight", "shieldbearer"],
};

/** 적 종류별 출현 가중치 */
function weightOf(id: EnemyId, S: number, isNew: boolean): number {
  const base: Partial<Record<EnemyId, number>> = {
    recruit: S <= 4 ? 5 : 3,
    knight: 4,
    archer: 3,
    mage: 2.4,
    priest: 1.4,
    thief: 1.8,
    shieldbearer: 1.4,
    griffin: 1.2,
    sapper: 1.4,
    berserker: 2,
    hunter: 0.8,
  };
  const feat = STAGE_FEATURE[S]?.includes(id) ? (id === "hunter" ? 2 : 3.2) : 1;
  return (base[id] ?? 1) * (isNew ? (id === "hunter" ? 1.4 : 2.2) : 1) * feat;
}

/**
 * 스테이지별 위협도 보정 — `npm run sim:balance` 결과로 조정한다 (SPEC §12).
 * 1보다 크면 어려워진다. 갈림길·입구가 많은 맵은 낮춰 둔다.
 */
// 12-17 재미 개선(웨이브 보상 카드 · 머릿수 · 템포) 뒤 sim:curve 격자 탐색 + 손질로 다시 맞춤
export const STAGE_TUNE: Record<number, number> = {
  1: 0.5,
  2: 0.7,
  3: 3.4,
  4: 2.0,
  5: 2.088,
  6: 2.389,
  7: 3.019,
  8: 1.2,
  9: 1.932,
  10: 1.2,
  11: 0.6,
  12: 1.05,
  13: 0.788,
  14: 0.5,
  15: 0.5,
  16: 0.38,
  17: 1.17,
  18: 0.828,
  19: 0.4,
  20: 0.5,
};

/**
 * 최종 웨이브 일반 파티를 한 길에 몰지 않고 입구마다 나누는 판 (12-18).
 * 4-3: 10웨이브 파티가 기사+궁수+궁수+사제 ×8 로 r5 한 길에 몰려 궁수가 새며 시드 대부분 패배 → 나눠 보냄.
 */
const FINAL_PARTY_SPLIT = new Set<number>([15]);

function budgetBase(S: number): number {
  return 36 * Math.pow(1.07, S - 1) * (STAGE_TUNE[S] ?? 1) * (CHAPTER_CROWD[chapterOf(S)] ?? 1);
}

function waveBudget(S: number, i: number): number {
  let b = budgetBase(S) * (1 + 0.32 * (i - 1));
  if (i === 4 || i === 7) b *= 1.25;
  if (i === waveCountFor(S)) b *= S === 1 ? 1.2 : 1.4;
  if (S === 1) b *= 0.85;
  return b;
}

function targetDuration(S: number, i: number): number {
  // 12-17 템포: 웨이브 하나 45~75초 → 36~61초 (적은 더 촘촘하게)
  return S === 1 ? 32 + 2 * i : 36 + 2.5 * i;
}

/**
 * 파티 구성 (SPEC_V4 §10.4) — 탱커 1 + 딜러 2 + 사제 1 (사제가 아직 안 나오면 딜러)
 * escort = 영웅 호위대 (영웅이 선두라 탱커 대신 딜러부터)
 */
function partyOf(pool: EnemyId[], rnd: () => number, escort: boolean): EnemyId[] {
  const has = (id: EnemyId) => pool.includes(id);
  const pickFrom = (ids: EnemyId[]) => {
    const c = ids.filter(has);
    return c.length ? c[Math.floor(rnd() * c.length)] : "recruit";
  };
  const tank = pickFrom(["knight", "knight", "shieldbearer"]);
  const dps1 = pickFrom(["archer", "mage", "archer"]);
  const dps2 = pickFrom(["recruit", "berserker", "mage", "archer"]);
  const support = has("priest") && rnd() < 0.5 ? "priest" : pickFrom(["archer", "recruit", "mage"]);
  return escort ? [tank, dps1, support] : [tank, dps1, dps2, support];
}

function buildWaves(S: number): WaveDef[] {
  const map = MAPS[stageLabel(S)];
  const rnd = mulberry32(9137 + S * 7919);
  const pool = roster(S);
  const heroPool = heroes(S);
  const fresh = pool.filter((id) => ENEMIES[id].firstStage === S);
  const spawns = map.spawns;
  const routesBySpawn = new Map<string, string[]>();
  for (const r of map.routes) {
    const list = routesBySpawn.get(r.nodes[0]) ?? [];
    list.push(r.id);
    routesBySpawn.set(r.nodes[0], list);
  }
  const isBossStage = floorOf(S) === STAGES_PER_CHAPTER;
  const waves: WaveDef[] = [];

  const nWaves = waveCountFor(S);
  for (let i = 1; i <= nWaves; i++) {
    const tag: WaveDef["tag"] = isBossStage && i === nWaves ? "BOSS" : i === nWaves ? "FINAL" : i === 4 || i === 7 ? "CRISIS" : undefined;
    // 입구 선택: 초반엔 하나, 웨이브가 진행될수록 여러 입구
    const nSpawns = Math.min(spawns.length, i <= 2 ? 1 : i <= 5 ? Math.min(2, spawns.length) : spawns.length);
    const offset = (i - 1) % spawns.length;
    const waveSpawns = Array.from({ length: nSpawns }, (_, k) => spawns[(offset + k) % spawns.length]);

    let budget = waveBudget(S, i);
    const groups: SpawnGroup[] = [];

    // 영웅 파티: 1-3부터 5 · 10웨이브는 "영웅 + 호위 파티" 고비 (보스 웨이브는 5웨이브만)
    // 단독 영웅: 8웨이브, 2-4(S8)부터 9웨이브에도
    if (heroPool.length && (i === 5 || (i === 10 && tag !== "BOSS"))) {
      const hero = heroPool[Math.floor(rnd() * heroPool.length)];
      const sp = waveSpawns[Math.floor(rnd() * waveSpawns.length)];
      const routes = routesBySpawn.get(sp)!;
      const escort = partyOf(pool, rnd, true);
      const count = i === 10 && heroPool.length > 1 && S >= 8 ? 2 : 1;
      groups.push({ enemy: hero, party: escort, count, route: routes[Math.floor(rnd() * routes.length)], start: 18, interval: 9 });
      budget -= (ENEMIES[hero].bounty * 0.6 + escort.reduce((a, id) => a + ENEMIES[id].bounty, 0)) * count;
    } else if (heroPool.length && (i === 8 || (i === 9 && S >= 8)) && tag !== "BOSS") {
      const hero = heroPool[Math.floor(rnd() * heroPool.length)];
      const sp = waveSpawns[Math.floor(rnd() * waveSpawns.length)];
      const routes = routesBySpawn.get(sp)!;
      groups.push({ enemy: hero, count: 1, route: routes[Math.floor(rnd() * routes.length)], start: 20, interval: 6 });
      budget -= ENEMIES[hero].bounty * 0.6;
    }
    if (tag === "BOSS") budget *= 0.75;

    // 일반 파티: 1-2부터 3웨이브 이후, 예산의 25% → 후반 챕터 40%
    if (S >= 2 && i >= 3) {
      const share = Math.min(0.4, 0.25 + 0.01 * (S - 2));
      const members = partyOf(pool, rnd, false);
      const lead = members[0];
      const rest = members.slice(1);
      const cost = members.reduce((a, id) => a + ENEMIES[id].bounty, 0);
      const n = Math.max(1, Math.round((budget * share) / cost));
      const sp = waveSpawns[i % waveSpawns.length];
      const routes = routesBySpawn.get(sp)!;
      if (FINAL_PARTY_SPLIT.has(S) && i === nWaves) {
        // 입구마다 나눠 보낸다 (난수를 새로 뽑지 않아 다른 웨이브 구성은 그대로)
        const split = Math.min(waveSpawns.length, n);
        for (let k = 0; k < split; k++) {
          const rs = routesBySpawn.get(waveSpawns[(i + k) % waveSpawns.length])!;
          const c = Math.round(n / split);
          if (c > 0) groups.push({ enemy: lead, party: rest, count: c, route: rs[(i + 1 + k) % rs.length], start: 8, interval: 7 });
        }
      } else
      groups.push({ enemy: lead, party: rest, count: n, route: routes[(i + 1) % routes.length], start: 8, interval: 7 });
      budget -= n * cost;
    }

    // 그룹 구성: 2~4종
    const kinds = Math.min(pool.length, i <= 2 ? 2 : i <= 6 ? 3 : 4);
    const chosen: EnemyId[] = [];
    // 고비 웨이브와 새 적 등장 스테이지의 2 · 4웨이브에는 새 적을 반드시 넣는다
    if (fresh.length && (i === 2 || i === 4 || i === 7 || i === 9)) chosen.push(fresh[Math.floor(rnd() * fresh.length)]);
    // 주력 적은 2웨이브부터 짝수 웨이브마다 반드시 (마지막 웨이브 포함)
    const feat = (STAGE_FEATURE[S] ?? []).filter((id) => pool.includes(id) && !chosen.includes(id));
    if (feat.length && i >= 2 && chosen.length < kinds) chosen.push(feat[i % feat.length]);
    if (feat.length > 1 && i >= 6 && i % 3 === 0 && chosen.length < kinds) chosen.push(feat[(i + 1) % feat.length]);
    while (chosen.length < kinds) {
      // 보스 웨이브에는 현상금 사냥꾼이 오지 않는다 (보스전이 군주 저격 한 번에 갈리지 않게)
      const cand = pool.filter((id) => !chosen.includes(id) && !(tag === "BOSS" && id === "hunter"));
      if (!cand.length) break;
      const total = cand.reduce((s, id) => s + weightOf(id, S, fresh.includes(id)), 0);
      let pick = rnd() * total;
      let sel = cand[0];
      for (const id of cand) {
        pick -= weightOf(id, S, fresh.includes(id));
        if (pick <= 0) {
          sel = id;
          break;
        }
      }
      chosen.push(sel);
    }

    // 예산 분배
    const shares = chosen.map((id) => (id === chosen[0] && fresh.includes(id) ? 1.4 : 1) * (STAGE_FEATURE[S]?.includes(id) ? 2.4 : 1) * (0.6 + rnd() * 0.8));
    const shareSum = shares.reduce((a, b) => a + b, 0);
    let start = 0;
    chosen.forEach((id, k) => {
      // 비행 적은 웨이브 위협도의 30%까지만 (머릿수 배율 챕터에서도 비행 적 수는 늘리지 않는다)
      const share = ENEMIES[id].flying ? Math.min(shares[k] / shareSum, 0.3 / (CHAPTER_CROWD[chapterOf(S)] ?? 1)) : shares[k] / shareSum;
      const count = Math.max(2, Math.round((budget * share) / ENEMIES[id].bounty));
      // 같은 종류를 입구별로 나눠 보낸다
      const split = Math.min(waveSpawns.length, count >= 6 ? waveSpawns.length : 1);
      for (let s = 0; s < split; s++) {
        const sp = waveSpawns[(k + s) % waveSpawns.length];
        const routes = routesBySpawn.get(sp)!;
        const route = routes[(k + s + i) % routes.length];
        const c = Math.round(count / split);
        if (c <= 0) continue;
        groups.push({ enemy: id, count: c, route, start, interval: intervalOf(id) });
      }
      start += 6 + rnd() * 6;
    });

    if (tag === "BOSS") {
      const boss = CHAPTER_BOSS[chapterOf(S)];
      const sp = spawns[0];
      const routes = routesBySpawn.get(sp)!;
      groups.push({ enemy: boss, count: 1, route: routes[0], start: 25, interval: 1 });
    }

    // 웨이브 길이 맞추기
    const want = targetDuration(S, i);
    const raw = Math.max(...groups.map((g) => g.start + (g.count - 1) * g.interval));
    const k = raw > 0 ? want / raw : 1;
    for (const g of groups) {
      g.start = Math.round(g.start * k * 10) / 10;
      if (ENEMIES[g.enemy].cls !== "BOSS") g.interval = Math.round(Math.min(3.2, Math.max(0.6, g.interval * k)) * 100) / 100;
    }
    const duration = Math.max(...groups.map((g) => g.start + (g.count - 1) * g.interval));
    // 보물 수레 (v5): 1-2부터 3 · 6웨이브 중간에 한 대 — 웨이브 길이에는 영향 없음
    if (S >= 2 && (i === 3 || i === 6) && tag !== "BOSS") {
      // 별도 난수 — 기존 웨이브 구성(rnd 순서)을 건드리지 않는다
      const cr = mulberry32(4421 + S * 131 + i);
      const sp = waveSpawns[Math.floor(cr() * waveSpawns.length)];
      const routes = routesBySpawn.get(sp)!;
      groups.push({ enemy: "treasure-cart", count: 1, route: routes[Math.floor(cr() * routes.length)], start: Math.round(duration * 0.5 * 10) / 10, interval: 1 });
    }
    waves.push({ index: i, groups, duration, tag });
  }
  return waves;
}

/* ------------------------------------------------------------------ */
/* 튜토리얼 구간 (1-1 ~ 1-3) 손질                                         */
/* ------------------------------------------------------------------ */

function tutorialFilter(S: number, waves: WaveDef[]): WaveDef[] {
  if (S === 1) {
    // 1-1: 견습 전사 · 기사 · 궁수만
    for (const w of waves) w.groups = w.groups.filter((g) => ["recruit", "knight", "archer"].includes(g.enemy) && !g.party);
  }
  return waves;
}

/* ------------------------------------------------------------------ */
/* 스테이지 목록                                                         */
/* ------------------------------------------------------------------ */

function makeStage(difficulty: Difficulty, S: number): StageDef {
  const chapter = chapterOf(S);
  const floor = floorOf(S);
  const eco = CHAPTER_ECONOMY[chapter];
  const mul = enemyMultiplier(S, difficulty);
  const label = stageLabel(S);
  const map = MAPS[label];
  const waves = tutorialFilter(S, buildWaves(S));
  const seen = new Set<EnemyId>();
  for (let s = 1; s < S; s++) for (const w of tutorialFilter(s, buildWaves(s))) for (const g of w.groups) for (const id of groupMembers(g)) seen.add(id);
  const here = new Set<EnemyId>();
  for (const w of waves) for (const g of w.groups) for (const id of groupMembers(g)) here.add(id);
  return {
    key: stageKey(difficulty, S),
    difficulty,
    chapter,
    floor,
    index: S,
    label,
    name: map.name,
    mapId: label,
    isBoss: floor === STAGES_PER_CHAPTER,
    enemyHpMul: mul.hp,
    enemyAtkMul: mul.atk,
    crowd: CHAPTER_CROWD[chapter] ?? 1,
    waves,
    startMana: Math.round(eco.startMana * (difficulty === "HEROIC" ? 0.85 : 1)),
    commandCap: eco.command,
    factor: eco.factor,
    lives: LIVES[difficulty],
    storyCard: difficulty === "NORMAL" ? STAGE_STORY[S] : S === 1 ? NIGHTMARE_STORY : undefined,
    newEnemies: [...here].filter((id) => !seen.has(id)),
  };
}

const STAGE_CACHE = new Map<StageKey, StageDef>();

/** 밸런스 도구용 — STAGE_TUNE 을 바꾼 뒤 다시 생성 */
export function clearStageCache() {
  STAGE_CACHE.clear();
}

export function getStage(difficulty: Difficulty, S: number): StageDef {
  const key = stageKey(difficulty, S);
  let st = STAGE_CACHE.get(key);
  if (!st) {
    st = makeStage(difficulty, S);
    STAGE_CACHE.set(key, st);
  }
  return st;
}

export function allStages(difficulty: Difficulty): StageDef[] {
  return Array.from({ length: STAGE_COUNT }, (_, i) => getStage(difficulty, i + 1));
}

/** 그룹 한 번 출현에 나오는 적 (파티면 선두 + 파티원) */
export function groupMembers(g: SpawnGroup): EnemyId[] {
  return g.party?.length ? [g.enemy, ...g.party] : [g.enemy];
}

export function waveHeadcount(w: WaveDef): number {
  return w.groups.reduce((s, g) => s + g.count * groupMembers(g).length, 0);
}

export function stageHeadcount(st: StageDef): number {
  return st.waves.reduce((s, w) => s + waveHeadcount(w), 0);
}

/** 웨이브 구성 한 줄 (예: 기사 4 · 궁수 2) */
export function waveSummary(w: WaveDef): { enemy: EnemyId; count: number }[] {
  const m = new Map<EnemyId, number>();
  for (const g of w.groups) for (const id of groupMembers(g)) m.set(id, (m.get(id) ?? 0) + g.count);
  return [...m.entries()].map(([enemy, count]) => ({ enemy, count }));
}
