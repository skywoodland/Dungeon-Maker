/**
 * 밸런스 검증 시뮬레이션 (헤드리스) — 기준 문서: docs/SPEC_V2.md §4.3, §5, §6~§9
 *
 * 각 검증 구간마다
 *   1) 그 시점의 "적정 레벨" 플레이어 프로필로 덱을 꾸리고
 *   2) 스테이지 배치 쿼터(§5, X-10 은 보스 무료 슬롯 +1)를 꽉 채워 휴리스틱 자동 배치한 뒤
 *   3) 배치 지터 + 전투 시드를 바꿔 N회(기본 10회) 자동 전투를 돌려
 * 승률과 평균 남은 코어 HP 를 리포트한다.
 *
 * 목표: 모든 구간 40~80% 클리어(긴장감 있는 밸런스). 요청 구간이 범위를 벗어나면 종료 코드 1.
 * 보조 점검(X-5, X-9 중간층)은 진행 막힘 여부를 보기 위한 참고 행이다.
 *
 * 가정: 휴리스틱 자동 배치 + 수작업 성장 프로필. 실제 플레이어의 배치 숙련도에 따라 체감 난이도는 달라진다.
 *
 *   npx tsx scripts/simulateBalance.ts            # 기본 10회
 *   npx tsx scripts/simulateBalance.ts --runs 30  # 반복 횟수 지정
 *   npx tsx scripts/simulateBalance.ts --verbose  # 판별 코어 · 누수 · 아군 손실 상세
 *   npx tsx scripts/simulateBalance.ts --only 1-10,A3-10  # 지정 구간만
 */
import { MONSTERS, TRAPS } from "../src/data/balance";
import { MAPS } from "../src/data/maps";
import { createRng, getStage } from "../src/data/stages";
import { FIXED_DT, addPlacements, createBattle, startNextWave, stepBattle, waveClearRatio } from "../src/engine/battleEngine";
import { previewPlacement, quotaLimit, specOf, type PlaceableRef, type Placement, type QuotaGroup } from "../src/engine/placement";
import type { DeployQuota, Difficulty, MonsterId, TrapId, UnitTier, Vec2 } from "../src/types/game";

/* ------------------------------------------------------------------ */
/* 적정 레벨 프로필                                                     */
/* ------------------------------------------------------------------ */

interface Profile {
  /** 티어별 대표 레벨 (0 = 미해금) */
  tier: Record<UnitTier, number>;
  /** 함정 공통 레벨 */
  trap: number;
  /** 특정 함정만 다른 레벨 (주력 함정 집중 강화 등) */
  trapOverride?: Partial<Record<TrapId, number>>;
  /** 해금된 정예 (고급 X-10 클리어 보상) */
  elites: MonsterId[];
  /** 티어별 보유 종류 수 (기본: 일반 5, 그 외 레벨이 있으면 5) — Lv.10 해금이라 상위 티어는 한두 종씩 열린다 */
  pool?: Partial<Record<"ADVANCED" | "RARE", number>>;
}

interface Checkpoint {
  label: string;
  difficulty: Difficulty;
  index: number;
  /** 이 구간에 도달한 플레이어의 기대 성장 상태 */
  profile: Profile;
  note: string;
  /** 요청 구간 외 보조 점검 (중간층 진행 막힘 방지) */
  supplementary?: boolean;
}

export const CHECKPOINTS: Checkpoint[] = [
  {
    label: "일반 1-1",
    difficulty: "NORMAL",
    index: 1,
    profile: { tier: { COMMON: 1, ADVANCED: 0, RARE: 0, ELITE: 0 }, trap: 1, elites: [] },
    note: "새 게임 직후, 강화 없음",
  },
  {
    label: "일반 1-10 (펜리르 vs 팔라딘)",
    difficulty: "NORMAL",
    index: 10,
    profile: { tier: { COMMON: 5, ADVANCED: 0, RARE: 0, ELITE: 0 }, trap: 4, elites: [] },
    note: "일반 Lv.5 고르게 — 고급은 아직 미해금 (Lv.10 필요)",
  },
  {
    label: "일반 2-10 (키메라 vs 레인저)",
    difficulty: "NORMAL",
    index: 20,
    profile: { tier: { COMMON: 8, ADVANCED: 3, RARE: 0, ELITE: 0 }, trap: 5, elites: [], pool: { ADVANCED: 2 } },
    note: "일반 2종 Lv.10 → 고급 2종 해금",
  },
  {
    label: "일반 3-10 (고대 마도 병기 vs 대마법사)",
    difficulty: "NORMAL",
    index: 30,
    profile: { tier: { COMMON: 9, ADVANCED: 7, RARE: 2, ELITE: 2 }, trap: 6, elites: ["dullahan"], pool: { ADVANCED: 4, RARE: 1 } },
    note: "고급 1종 Lv.10 → 희귀 1종, 고급 1-10 클리어로 듀라한",
  },
  {
    label: "일반 4-10 (타락한 세계수 vs 성녀)",
    difficulty: "NORMAL",
    index: 40,
    profile: { tier: { COMMON: 10, ADVANCED: 8, RARE: 5, ELITE: 4 }, trap: 7, elites: ["dullahan", "vampire"], pool: { ADVANCED: 5, RARE: 3 } },
    note: "희귀 3종, 정예 2종",
  },
  {
    label: "일반 5-10 (드래곤 vs 4대 영웅)",
    difficulty: "NORMAL",
    index: 50,
    profile: { tier: { COMMON: 10, ADVANCED: 9, RARE: 7, ELITE: 6 }, trap: 8, elites: ["dullahan", "vampire", "balrog"] },
    note: "정예 3종 보유, 고레벨",
  },
  {
    label: "고급 1-10",
    difficulty: "ADVANCED",
    index: 10,
    profile: { tier: { COMMON: 10, ADVANCED: 6, RARE: 0, ELITE: 0 }, trap: 6, elites: [], pool: { ADVANCED: 3 } },
    note: "일반 3장 진행 중 듀라한 해금 도전 (Ch.1 쿼터 제약)",
  },
  {
    label: "고급 3-10",
    difficulty: "ADVANCED",
    index: 30,
    profile: { tier: { COMMON: 10, ADVANCED: 10, RARE: 8, ELITE: 7 }, trap: 8, elites: ["dullahan", "vampire"] },
    note: "일반 5장 진행 중 발록 해금 도전",
  },
  {
    label: "고급 5-10",
    difficulty: "ADVANCED",
    index: 50,
    profile: { tier: { COMMON: 10, ADVANCED: 10, RARE: 10, ELITE: 10 }, trap: 10, elites: ["dullahan", "vampire", "balrog"] },
    note: "엔드게임, 전원 만렙",
  },
  /* ---------- 보조 점검: 중간층 (아군 보스 슬롯 없음) ---------- */
  ...([
    [3, { COMMON: 2, ADVANCED: 0, RARE: 0, ELITE: 0 }, 2, [], {}, "1-1 ~ 1-3 구조 끝"],
    [6, { COMMON: 4, ADVANCED: 0, RARE: 0, ELITE: 0 }, 3, [], {}, "1-4 ~ 1-6 구조 끝"],
    [9, { COMMON: 5, ADVANCED: 0, RARE: 0, ELITE: 0 }, 4, [], {}, "1-7 ~ 1-9 구조 끝"],
    [13, { COMMON: 6, ADVANCED: 1, RARE: 0, ELITE: 0 }, 5, [], { ADVANCED: 1 }, "2-1 ~ 2-3 구조 끝"],
    [16, { COMMON: 7, ADVANCED: 2, RARE: 0, ELITE: 0 }, 5, [], { ADVANCED: 1 }, "2-4 ~ 2-6 구조 끝"],
    [19, { COMMON: 8, ADVANCED: 3, RARE: 0, ELITE: 0 }, 5, [], { ADVANCED: 2 }, "2-7 ~ 2-9 구조 끝"],
    [23, { COMMON: 9, ADVANCED: 4, RARE: 0, ELITE: 0 }, 5, [], { ADVANCED: 3 }, "3-1 ~ 3-3 구조 끝"],
    [26, { COMMON: 9, ADVANCED: 5, RARE: 0, ELITE: 0 }, 6, [], { ADVANCED: 3 }, "3-4 ~ 3-6 구조 끝"],
    [29, { COMMON: 9, ADVANCED: 7, RARE: 2, ELITE: 2 }, 6, ["dullahan"], { ADVANCED: 4, RARE: 1 }, "3-7 ~ 3-9 구조 끝"],
    [33, { COMMON: 10, ADVANCED: 8, RARE: 3, ELITE: 3 }, 7, ["dullahan"], { RARE: 2 }, "4-1 ~ 4-3 구조 끝"],
    [36, { COMMON: 10, ADVANCED: 8, RARE: 4, ELITE: 3 }, 7, ["dullahan"], { RARE: 2 }, "4-4 ~ 4-6 구조 끝"],
    [39, { COMMON: 10, ADVANCED: 8, RARE: 5, ELITE: 4 }, 7, ["dullahan", "vampire"], { RARE: 3 }, "4-7 ~ 4-9 구조 끝"],
    [43, { COMMON: 10, ADVANCED: 9, RARE: 6, ELITE: 5 }, 8, ["dullahan", "vampire"], { RARE: 4 }, "5-1 ~ 5-3 구조 끝"],
    [46, { COMMON: 10, ADVANCED: 9, RARE: 6, ELITE: 5 }, 8, ["dullahan", "vampire"], { RARE: 4 }, "5-4 ~ 5-6 구조 끝"],
    [49, { COMMON: 10, ADVANCED: 9, RARE: 7, ELITE: 6 }, 8, ["dullahan", "vampire", "balrog"], {}, "5-7 ~ 5-9 구조 끝"],
  ] as [number, Profile["tier"], number, MonsterId[], NonNullable<Profile["pool"]>, string][]).map(
    ([index, tier, trap, elites, pool, note]): Checkpoint => ({
      label: `(보조) 일반 ${Math.ceil(index / 10)}-${((index - 1) % 10) + 1}`,
      difficulty: "NORMAL",
      index,
      profile: { tier, trap, elites, pool },
      note,
      supplementary: true,
    }),
  ),
];

/* ------------------------------------------------------------------ */
/* 덱 구성                                                              */
/* ------------------------------------------------------------------ */

/** 티어별 선호 순서 (쿼터가 종류 수보다 많으면 순환하며 중복 배치) */
const TIER_PREF: Record<Exclude<UnitTier, "ELITE">, MonsterId[]> = {
  COMMON: ["skeleton", "mud-golem", "goblin", "spider", "bat"],
  ADVANCED: ["stone-golem", "hobgoblin", "skeleton-mage", "venom-spider", "vampire-bat"],
  RARE: ["iron-golem", "troll", "lich", "gargoyle", "giant-spider"],
};

const TRAP_PREF: TrapId[] = [
  "arrow-turret",
  "flame-turret",
  "lightning-trap",
  "spike-floor",
  "mine",
  "poison-gas",
  "fire-tripwire",
  "crusher-wall",
];

function trapAvailable(id: TrapId, index: number, difficulty: Difficulty): boolean {
  const u = TRAPS[id].unlock;
  if (u.kind === "INITIAL") return true;
  // 고급 난이도는 해당 챕터 일반 X-10 클리어 후에만 열리므로 그 시점까지 해금된 함정 사용 가능
  const reached = difficulty === "ADVANCED" ? Math.max(index, Math.ceil(index / 10) * 10 + 1) : index;
  return u.kind === "STAGE_REACHED" && u.stage <= reached;
}

interface Deck {
  refs: PlaceableRef[];
  unitLevels: Partial<Record<MonsterId, number>>;
  trapLevels: Partial<Record<TrapId, number>>;
  awakened: MonsterId[];
}

function tierPool(p: Profile, tier: Exclude<UnitTier, "ELITE">): MonsterId[] {
  if (p.tier[tier] <= 0) return [];
  const n = tier === "COMMON" ? 5 : (p.pool?.[tier] ?? 5);
  return TIER_PREF[tier].slice(0, n);
}

/** 쿼터 q 를 채울 배치 목록. offset = 정비 보너스처럼 이어서 고를 때 순환 시작점 */
function fillQuota(cp: Checkpoint, q: DeployQuota, offset = 0): PlaceableRef[] {
  const stage = getStage(cp.difficulty, cp.index);
  const p = cp.profile;
  const refs: PlaceableRef[] = [];
  if (q.boss && stage.allyBossId) refs.push({ kind: "BOSS", id: stage.allyBossId });
  for (const tier of ["COMMON", "ADVANCED", "RARE"] as const) {
    const pool = tierPool(p, tier);
    const n = quotaLimit(q, tier as QuotaGroup);
    for (let i = 0; i < n && pool.length; i++) refs.push({ kind: "MONSTER", id: pool[(i + offset) % pool.length] });
  }
  const eliteN = quotaLimit(q, "ELITE");
  for (let i = 0; i < eliteN && p.elites.length && p.tier.ELITE > 0; i++) refs.push({ kind: "MONSTER", id: p.elites[(i + offset) % p.elites.length] });
  const traps = TRAP_PREF.filter((t) => trapAvailable(t, cp.index, cp.difficulty));
  for (let i = 0; i < q.trap; i++) refs.push({ kind: "TRAP", id: traps[(i + offset) % traps.length] });
  return refs;
}

function buildDeck(cp: Checkpoint): Deck {
  const stage = getStage(cp.difficulty, cp.index);
  const p = cp.profile;
  const refs = fillQuota(cp, stage.quota);
  const unitLevels: Partial<Record<MonsterId, number>> = {};
  const trapLevels: Partial<Record<TrapId, number>> = {};
  for (const tier of ["COMMON", "ADVANCED", "RARE"] as const) for (const id of tierPool(p, tier)) unitLevels[id] = p.tier[tier];
  if (p.tier.ELITE > 0) for (const id of p.elites) unitLevels[id] = p.tier.ELITE;
  for (const id of TRAP_PREF) trapLevels[id] = p.trapOverride?.[id] ?? p.trap;
  const awakened = p.elites.filter((id) => p.tier.ELITE >= (MONSTERS[id].awakening?.level ?? 99));
  return { refs, unitLevels, trapLevels, awakened };
}

/* ------------------------------------------------------------------ */
/* 휴리스틱 자동 배치                                                    */
/* ------------------------------------------------------------------ */

/** 배치 역할별 경로 진행률 구간 [시작, 끝] — 0 = 입구, 1 = 코어 */
type Role = "BOSS" | "TANK" | "MELEE" | "RANGED" | "WALL" | "AIR" | "TURRET" | "TRAP_EARLY" | "TRAP_WALL";

const ROLE_BAND: Record<Role, [number, number]> = {
  BOSS: [0.72, 0.8],
  TANK: [0.55, 0.75],
  MELEE: [0.5, 0.78],
  RANGED: [0.8, 0.9],
  WALL: [0.35, 0.65],
  AIR: [0.55, 0.8],
  TURRET: [0.45, 0.75],
  TRAP_EARLY: [0.15, 0.45],
  TRAP_WALL: [0.25, 0.5],
};

const RANGED_IDS = new Set<string>(["skeleton-mage", "lich", "balrog"]);
const TANK_IDS = new Set<string>(["mud-golem", "stone-golem", "iron-golem", "dullahan", "troll"]);

function roleOf(ref: PlaceableRef): Role {
  if (ref.kind === "BOSS") return "BOSS";
  if (ref.kind === "TRAP") {
    const t = TRAPS[ref.id];
    if (t.category === "TURRET") return "TURRET";
    if (t.zone === "WALL" || t.zone === "WALL_SPAN") return "TRAP_WALL";
    return "TRAP_EARLY";
  }
  const m = MONSTERS[ref.id];
  if (RANGED_IDS.has(ref.id)) return "RANGED";
  if (m.zone === "WALL") return "WALL";
  if (m.zone === "AIR") return "AIR";
  return TANK_IDS.has(ref.id) ? "TANK" : "MELEE";
}

function pointOnRoute(route: Vec2[], frac: number): { p: Vec2; dir: Vec2 } {
  const f = Math.min(0.999, Math.max(0, frac));
  const i = Math.floor((route.length - 1) * f);
  const a = route[i];
  const b = route[Math.min(route.length - 1, i + 1)];
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { p: a, dir: { x: (b.x - a.x) / len, y: (b.y - a.y) / len } };
}

/** 다중 경로 맵에서 경로들이 합류하는 진행률 (단일 경로는 0) */
function mergeFrac(routes: Vec2[][]): number {
  if (routes.length < 2) return 0;
  const [a, b] = routes;
  for (let i = 0; i < a.length; i++) {
    if (b.some((q) => Math.hypot(q.x - a[i].x, q.y - a[i].y) < 4)) return i / (a.length - 1);
  }
  return 1;
}

function autoPlace(cp: Checkpoint, refs: PlaceableRef[], seed: number, existing: readonly Placement[] = [], uidPrefix = "sim"): Placement[] {
  const stage = getStage(cp.difficulty, cp.index);
  const map = MAPS[stage.mapId];
  const routes = Object.values(map.waypoints);
  // 합류 지점이 코어 앞 충분히 위쪽이면(Y자) 저지선을 합류 이후 단일 통로로 모은다
  const merge = mergeFrac(routes);
  const holdMerged = merge > 0 && merge < 0.8;
  const rng = createRng(seed * 977 + cp.index);
  const out: Placement[] = [];
  const roleCount: Partial<Record<Role, number>> = {};
  let uid = 0;

  // 보스 → 지상 저지 → 원거리 → 나머지 순으로 놓아 핵심 지점을 먼저 확보한다
  const order: Role[] = ["BOSS", "TANK", "MELEE", "RANGED", "WALL", "AIR", "TURRET", "TRAP_WALL", "TRAP_EARLY"];
  const sorted = [...refs].sort((a, b) => order.indexOf(roleOf(a)) - order.indexOf(roleOf(b)));

  for (const ref of sorted) {
    const role = roleOf(ref);
    const k = roleCount[role] ?? 0;
    roleCount[role] = k + 1;
    let [lo, hi] = ROLE_BAND[role];
    if (holdMerged && (role === "BOSS" || role === "TANK" || role === "MELEE" || role === "AIR")) {
      lo = Math.max(lo, merge + 0.02);
      hi = Math.max(hi, lo + 0.18);
    }
    const spec = specOf(ref);
    let placed = false;
    for (let attempt = 0; attempt < 60 && !placed; attempt++) {
      // 자리가 없으면 구간을 점점 넓혀 재시도 (원래 구간 → 경로 전체)
      if (attempt === 20) [lo, hi] = ROLE_BAND[role];
      if (attempt === 40) [lo, hi] = [0.1, 0.92];
      // 다중 입구 맵은 역할 내 순번으로 경로를 번갈아 사용
      const route = routes[(k + attempt) % routes.length];
      // 실제 플레이어마다 배치가 다르다는 가정: 구간 안에서 무작위 진행률 선택
      const frac = lo + (hi - lo) * rng();
      const { p, dir } = pointOnRoute(route, frac);
      const side = rng() < 0.5 ? 1 : -1;
      const normal = { x: -dir.y * side, y: dir.x * side };
      // 벽 계열은 통로 바깥쪽으로 밀어 벽 스냅을 유도, 나머지는 통로 안 좌우 분산
      const lateral = role === "WALL" || role === "TRAP_WALL" || role === "TURRET" ? 60 : (rng() - 0.5) * 44;
      const at = {
        x: p.x + normal.x * lateral + (rng() - 0.5) * 10,
        y: p.y + normal.y * lateral + (rng() - 0.5) * 10,
      };
      const pv = previewPlacement(map, spec, at, [...existing, ...out]);
      if (!pv.valid) continue;
      out.push({ uid: `${uidPrefix}${++uid}`, ref, position: pv.position, rotation: pv.rotation, mode: pv.mode, spanEnd: pv.spanEnd });
      placed = true;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 실행                                                                 */
/* ------------------------------------------------------------------ */

interface RunResult {
  win: boolean;
  coreHp: number;
  coreMax: number;
  progress: number;
  time: number;
  placed: number;
  planned: number;
  /** 코어에 도달한 모험가 종류별 수 */
  leakedBy: Record<string, number>;
  /** 전투 중 쓰러진 아군 종류별 수 */
  lostBy: Record<string, number>;
}

export function simulate(cp: Checkpoint, seed: number): RunResult {
  const stage = getStage(cp.difficulty, cp.index);
  const deck = buildDeck(cp);
  const placements = autoPlace(cp, deck.refs, seed);
  const s = createBattle({
    map: MAPS[stage.mapId],
    stage,
    placements,
    unitLevels: deck.unitLevels,
    trapLevels: deck.trapLevels,
    awakenedUnits: deck.awakened,
    seed: seed * 7919 + cp.index * 31 + (cp.difficulty === "ADVANCED" ? 1 : 0),
  });
  const maxSteps = Math.ceil(900 / FIXED_DT);
  const leakedBy: Record<string, number> = {};
  const lostBy: Record<string, number> = {};
  // 죽은 개체는 스텝 끝에 목록에서 제거되므로 직전 스텝의 참조로 판정한다
  let prev = [...s.units];
  const all = [...placements];
  for (let i = 0; i < maxSteps && !s.outcome; i++) {
    if (s.phase === "INTERMISSION") {
      // 정비 단계: 웨이브 보너스 슬롯만큼 추가 배치 후 [웨이브 시작]
      const extra = autoPlace(cp, fillQuota(cp, stage.waveBonus, s.activeWave + 1), seed * 31 + s.activeWave, all, `w${s.activeWave}-`);
      if (extra.length && addPlacements(s, extra)) all.push(...extra);
      startNextWave(s);
    }
    stepBattle(s, FIXED_DT);
    const now = new Set(s.units);
    for (const u of prev) {
      if (now.has(u) && u.alive) continue;
      if (u.side === "ENEMY" && u.leaked) leakedBy[u.defId] = (leakedBy[u.defId] ?? 0) + 1;
      if (u.side === "ALLY" && u.kind !== "SUMMON") lostBy[u.defId] = (lostBy[u.defId] ?? 0) + 1;
    }
    prev = [...s.units];
  }
  return {
    win: s.outcome === "VICTORY",
    coreHp: Math.max(0, s.coreHp),
    coreMax: s.coreMaxHp,
    progress: waveClearRatio(s),
    time: s.time,
    placed: placements.length,
    planned: deck.refs.length,
    leakedBy,
    lostBy,
  };
}

function main() {
  const runsArg = process.argv.indexOf("--runs");
  const RUNS = runsArg >= 0 ? Math.max(1, Number(process.argv[runsArg + 1]) || 10) : 10;
  const TARGET_MIN = 0.4;
  const TARGET_MAX = 0.8;

  const pad = (s: string, n: number) => {
    // 한글 폭 2 보정
    const w = [...s].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
    return s + " ".repeat(Math.max(0, n - w));
  };

  console.log(`\nDungeon Maker v2 — 밸런스 시뮬레이션 (구간당 ${RUNS}회, 목표 승률 ${TARGET_MIN * 100}~${TARGET_MAX * 100}%)\n`);
  console.log(
    pad("구간", 40) + pad("적배율", 8) + pad("쿼터(함/일/고/희/정/보)", 26) + pad("배치", 8) + pad("승률", 8) + pad("평균코어", 11) + pad("평균진행", 10) + "판정",
  );
  console.log("-".repeat(124));

  let outliers = 0;
  const t0 = performance.now();
  // --only 1-1,A3-10 : 지정 구간만 (튜닝용)
  const onlyArg = process.argv.indexOf("--only");
  const only = onlyArg >= 0 ? new Set(process.argv[onlyArg + 1].split(",")) : null;
  const code = (cp: Checkpoint) => `${cp.difficulty === "ADVANCED" ? "A" : ""}${Math.ceil(cp.index / 10)}-${((cp.index - 1) % 10) + 1}`;
  for (const cp of CHECKPOINTS) {
    if (only && !only.has(code(cp))) continue;
    if (cp.supplementary && !CHECKPOINTS[CHECKPOINTS.indexOf(cp) - 1]?.supplementary) console.log("· · · 보조 점검 (중간층 진행 막힘 방지)");
    const stage = getStage(cp.difficulty, cp.index);
    const results: RunResult[] = [];
    for (let r = 1; r <= RUNS; r++) results.push(simulate(cp, r));
    const wins = results.filter((r) => r.win).length;
    const rate = wins / RUNS;
    const avgCore = results.reduce((a, r) => a + r.coreHp, 0) / RUNS;
    const avgProg = results.reduce((a, r) => a + r.progress, 0) / RUNS;
    const q = stage.quota;
    const quota = `${q.trap}/${q.COMMON}/${q.ADVANCED}/${q.RARE}/${q.ELITE}/${q.boss}`;
    const placed = `${results[0].placed}/${results[0].planned}`;
    const verdict = rate < TARGET_MIN ? "✗ 너무 어려움" : rate > TARGET_MAX ? "✗ 너무 쉬움" : "✓ 적정";
    if ((rate < TARGET_MIN || rate > TARGET_MAX) && !cp.supplementary) outliers++;
    console.log(
      pad(cp.label, 40) +
        pad(`x${stage.enemyMultiplier.toFixed(2)}`, 8) +
        pad(quota, 26) +
        pad(placed, 8) +
        pad(`${(rate * 100).toFixed(0)}%`, 8) +
        pad(`${avgCore.toFixed(1)}/${results[0].coreMax}`, 11) +
        pad(`${(avgProg * 100).toFixed(0)}%`, 10) +
        verdict,
    );
    if (process.argv.includes("--verbose")) {
      console.log(`    ${cp.note} · Lv ${JSON.stringify(cp.profile.tier)} 함정 Lv.${cp.profile.trap}`);
      console.log(`    코어: ${results.map((r) => (r.win ? r.coreHp : "✗")).join(" ")}`);
      const sum = (key: "leakedBy" | "lostBy") => {
        const acc: Record<string, number> = {};
        for (const r of results) for (const [k, v] of Object.entries(r[key])) acc[k] = (acc[k] ?? 0) + v;
        return Object.entries(acc)
          .sort((a, b) => b[1] - a[1])
          .map(([k, v]) => `${k} ${(v / RUNS).toFixed(1)}`)
          .join(", ") || "-";
      };
      console.log(`    평균 누수: ${sum("leakedBy")} | 평균 아군 손실: ${sum("lostBy")}`);
    }
  }
  console.log("-".repeat(124));
  console.log(`총 ${((performance.now() - t0) / 1000).toFixed(1)}s · 요청 구간 이상치 ${outliers}개 (보조 점검은 참고용)\n`);
  process.exit(outliers ? 1 : 0);
}

// 다른 스크립트에서 import 할 때는 실행하지 않는다
if (process.argv[1]?.endsWith("simulateBalance.ts")) main();
