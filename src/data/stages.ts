/**
 * v4 스테이지 20 x 2 난이도 · 웨이브 10개 (SPEC §2, §10.4)
 *
 * 웨이브는 스테이지 번호로 시드를 고정한 생성기로 만든다 (같은 스테이지 = 항상 같은 웨이브).
 * - 위협도(현상금 합) W(i) = 기준(S) x (1 + 0.32 x (i-1)), 4 · 7웨이브 고비 x1.25, 10웨이브 최종 x1.4
 * - 웨이브마다 들어오는 입구를 정하고, 그룹마다 경로를 나눠 갈림길 선택을 강요한다
 */

import type { ChapterId, Difficulty, EnemyId, SpawnGroup, StageDef, StageKey, StoryCard, WaveDef } from "../types/game";
import { CHAPTER_BOSS, CHAPTER_ECONOMY, ENEMIES, LIVES, STAGES_PER_CHAPTER, STAGE_COUNT, WAVES_PER_STAGE, enemyMultiplier } from "./balance";
import { MAPS, mulberry32 } from "./maps";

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

const STORY: Record<number, StoryCard> = {
  1: { title: "던전이 깨어나다", lines: ["오래 잠든 던전의 심장이 다시 뛴다.", "소문을 들은 견습 모험가들이 몰려온다.", "군단을 세우고, 코어를 지켜라."] },
  4: { title: "용병왕 그롬", lines: ["\"던전의 보물은 내 거다!\"", "용병왕이 부하를 이끌고 동굴 끝까지 밀고 들어온다."] },
  5: { title: "붉은 협곡", lines: ["동굴 너머 협곡에 사냥꾼 길드가 진을 쳤다.", "하늘에서 그리폰 기수가 내려온다."] },
  8: { title: "사냥꾼 여왕 실바", lines: ["\"네 군주의 가죽은 내 벽에 걸리겠지.\"", "여왕의 화살은 세 갈래로 날아온다."] },
  9: { title: "수정 광산", lines: ["깊은 광산의 수정이 마력으로 빛난다.", "왕립 마법원이 광맥을 노린다."] },
  12: { title: "대현자 오르빈", lines: ["\"던전의 심장을 연구하겠다.\"", "순간이동하는 현자를 붙잡아라."] },
  13: { title: "무너진 성당", lines: ["폐허가 된 성당 아래에 던전이 닿았다.", "성기사단이 정화를 선언했다."] },
  16: { title: "대성녀 엘리아", lines: ["\"쓰러진 자들이여, 다시 일어나라.\"", "성녀는 죽은 모험가를 되살린다."] },
  17: { title: "용암 심연", lines: ["던전이 대지의 심장까지 내려왔다.", "마지막 용사 파티가 모든 길로 쳐들어온다."] },
  20: { title: "용사 레온", lines: ["\"이 던전을 끝내러 왔다.\"", "모든 입구에서 빛이 쏟아진다. 최후의 결전."] },
};

const REPORTS = [
  "모험가들이 물러갔다. 던전의 소문이 더 퍼진다.",
  "갈림길을 지켜 냈다. 보조 코어가 마력을 모은다.",
  "약탈자들이 빈손으로 돌아갔다.",
  "던전이 한층 깊어졌다.",
];

/* ------------------------------------------------------------------ */
/* 웨이브 생성                                                           */
/* ------------------------------------------------------------------ */

/** 스테이지별 등장 적 (첫 등장 S 이상) — 튜토리얼 구간은 직접 제한 */
function roster(S: number): EnemyId[] {
  const ids = (Object.keys(ENEMIES) as EnemyId[]).filter((id) => ENEMIES[id].cls === "BASIC" && ENEMIES[id].firstStage <= S);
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
  };
  return (base[id] ?? 1) * (isNew ? 2.2 : 1);
}

/**
 * 스테이지별 위협도 보정 — `npm run sim:balance` 결과로 조정한다 (SPEC §12).
 * 1보다 크면 어려워진다. 갈림길·입구가 많은 맵은 낮춰 둔다.
 */
export const STAGE_TUNE: Record<number, number> = {
  1: 1,
  2: 1.05,
  3: 1.3,
  4: 1.4,
  5: 1.15,
  6: 1.15,
  7: 1.05,
  8: 1.0,
  9: 1.08,
  10: 1.08,
  11: 1.05,
  12: 0.7,
  13: 0.88,
  14: 0.95,
  15: 0.95,
  16: 0.6,
  17: 1.6,
  18: 1.55,
  19: 1.55,
  20: 1.4,
};

function budgetBase(S: number): number {
  return 36 * Math.pow(1.07, S - 1) * (STAGE_TUNE[S] ?? 1);
}

function waveBudget(S: number, i: number): number {
  let b = budgetBase(S) * (1 + 0.32 * (i - 1));
  if (i === 4 || i === 7) b *= 1.25;
  if (i === 10) b *= 1.4;
  if (S === 1) b *= 0.85;
  return b;
}

function targetDuration(S: number, i: number): number {
  return S === 1 ? 40 + 2 * i : 45 + 3 * i;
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

  for (let i = 1; i <= WAVES_PER_STAGE; i++) {
    const tag: WaveDef["tag"] = isBossStage && i === WAVES_PER_STAGE ? "BOSS" : i === WAVES_PER_STAGE ? "FINAL" : i === 4 || i === 7 ? "CRISIS" : undefined;
    // 입구 선택: 초반엔 하나, 웨이브가 진행될수록 여러 입구
    const nSpawns = Math.min(spawns.length, i <= 2 ? 1 : i <= 5 ? Math.min(2, spawns.length) : spawns.length);
    const offset = (i - 1) % spawns.length;
    const waveSpawns = Array.from({ length: nSpawns }, (_, k) => spawns[(offset + k) % spawns.length]);

    let budget = waveBudget(S, i);
    const groups: SpawnGroup[] = [];

    // 영웅: 3층 이상, 6 · 8 · 9 · 10웨이브에 1명 (보스 웨이브 제외)
    if (heroPool.length && i >= 6 && i !== 7 && tag !== "BOSS") {
      const hero = heroPool[Math.floor(rnd() * heroPool.length)];
      const sp = waveSpawns[Math.floor(rnd() * waveSpawns.length)];
      const routes = routesBySpawn.get(sp)!;
      groups.push({ enemy: hero, count: i === 10 && heroPool.length > 1 && S >= 8 ? 2 : 1, route: routes[Math.floor(rnd() * routes.length)], start: 20, interval: 6 });
      budget -= ENEMIES[hero].bounty * 0.6;
    }
    if (tag === "BOSS") budget *= 0.75;

    // 그룹 구성: 2~4종
    const kinds = Math.min(pool.length, i <= 2 ? 2 : i <= 6 ? 3 : 4);
    const chosen: EnemyId[] = [];
    // 고비 웨이브와 새 적 등장 스테이지의 2 · 4웨이브에는 새 적을 반드시 넣는다
    if (fresh.length && (i === 2 || i === 4 || i === 7 || i === 9)) chosen.push(fresh[Math.floor(rnd() * fresh.length)]);
    while (chosen.length < kinds) {
      const cand = pool.filter((id) => !chosen.includes(id));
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
    const shares = chosen.map((id) => (id === chosen[0] && fresh.includes(id) ? 1.4 : 1) * (0.6 + rnd() * 0.8));
    const shareSum = shares.reduce((a, b) => a + b, 0);
    let start = 0;
    chosen.forEach((id, k) => {
      // 비행 적은 웨이브 위협도의 30%까지만
      const share = ENEMIES[id].flying ? Math.min(shares[k] / shareSum, 0.3) : shares[k] / shareSum;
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
    for (const w of waves) w.groups = w.groups.filter((g) => ["recruit", "knight", "archer"].includes(g.enemy));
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
  for (let s = 1; s < S; s++) for (const w of tutorialFilter(s, buildWaves(s))) for (const g of w.groups) seen.add(g.enemy);
  const here = new Set<EnemyId>();
  for (const w of waves) for (const g of w.groups) here.add(g.enemy);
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
    waves,
    startMana: Math.round(eco.startMana * (difficulty === "HEROIC" ? 0.85 : 1)),
    commandCap: eco.command,
    factor: eco.factor,
    lives: LIVES[difficulty],
    storyCard: difficulty === "NORMAL" ? STORY[S] : undefined,
    report: STORY[S] ? undefined : REPORTS[S % REPORTS.length],
    newEnemies: [...here].filter((id) => !seen.has(id)),
  };
}

const STAGE_CACHE = new Map<StageKey, StageDef>();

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

export function waveHeadcount(w: WaveDef): number {
  return w.groups.reduce((s, g) => s + g.count, 0);
}

export function stageHeadcount(st: StageDef): number {
  return st.waves.reduce((s, w) => s + waveHeadcount(w), 0);
}

/** 웨이브 구성 한 줄 (예: 기사 4 · 궁수 2) */
export function waveSummary(w: WaveDef): { enemy: EnemyId; count: number }[] {
  const m = new Map<EnemyId, number>();
  for (const g of w.groups) m.set(g.enemy, (m.get(g.enemy) ?? 0) + g.count);
  return [...m.entries()].map(([enemy, count]) => ({ enemy, count }));
}
