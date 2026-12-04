/**
 * 밸런스 검증 시뮬레이션 (헤드리스 봇) — 기준 문서: docs/SPEC_V3.md §4.3, §5, §6~§10
 *
 * 각 검증 구간마다 그 시점의 "적정 성장" 프로필로 덱(몬스터 6 + 함정 2 + 군주)을 꾸리고
 * 봇이 실제 플레이처럼 전투한다:
 *   - 시작 마력으로 사전 배치 → 전투 중 마력이 차면 덱을 순환하며 실시간 소환
 *   - 군주는 코어 앞 저지선(경로 70%)에 세우고, 마력 샘이 있으면 샘에 세운다
 *   - 스킬은 대기가 끝나면 적이 가장 많이 몰린 곳에 사용 (포효는 군주 주변에 적이 있을 때)
 *   - 살아 있는 적이 없으면 다음 웨이브를 조기 호출
 * 전투 시드를 바꿔 N회 돌려 승률 · 평균 코어 · 별 조건을 리포트한다.
 *
 * 목표: 요청 구간 승률 40~85%. 범위를 벗어나면 종료 코드 1.
 *
 *   npx tsx scripts/simulateBalance.ts            # 기본 8회
 *   npx tsx scripts/simulateBalance.ts --runs 20
 *   npx tsx scripts/simulateBalance.ts --verbose
 *   npx tsx scripts/simulateBalance.ts --only 1-8,H2-8
 */
import { ALLY_BOSSES, MONSTERS, TRAPS, summonCost } from "../src/data/balance";
import { MAPS } from "../src/data/maps";
import { SKILLS } from "../src/data/skills";
import { chapterOf, createRng, floorOf, getStage } from "../src/data/stages";
import {
  FIXED_DT,
  battleStats,
  callNextWave,
  castSkill,
  commandLord,
  createBattle,
  lordUnit,
  stepBattle,
  summon,
  summonBlock,
  waveClearRatio,
  type BattleState,
} from "../src/engine/battleEngine";
import { previewPlacement, specOf, type PlaceableRef, type Placement } from "../src/engine/placement";
import type { AllyBossId, BranchChoice, Difficulty, MonsterId, TrapId, UnitTier, Vec2 } from "../src/types/game";

/* ------------------------------------------------------------------ */
/* 적정 성장 프로필                                                     */
/* ------------------------------------------------------------------ */

interface Profile {
  /** 티어별 대표 레벨 (0 = 미해금) */
  tier: Record<UnitTier, number>;
  /** 티어별 보유 종류 수 */
  pool?: Partial<Record<"ADVANCED" | "RARE", number>>;
  elites: MonsterId[];
  trap: number;
  lord: AllyBossId;
  lordLv: number;
}

interface Checkpoint {
  difficulty: Difficulty;
  index: number;
  profile: Profile;
  note: string;
}

const P = (c: number, a: number, r: number, e: number, trap: number, lord: AllyBossId, lordLv: number, extra: Partial<Profile> = {}): Profile => ({
  tier: { COMMON: c, ADVANCED: a, RARE: r, ELITE: e },
  trap,
  lord,
  lordLv,
  elites: [],
  ...extra,
});

export const CHECKPOINTS: Checkpoint[] = [
  { difficulty: "NORMAL", index: 1, profile: P(1, 0, 0, 0, 1, "fenrir", 1), note: "새 게임" },
  { difficulty: "NORMAL", index: 4, profile: P(3, 0, 0, 0, 2, "fenrir", 3), note: "경험치 몇 판" },
  { difficulty: "NORMAL", index: 8, profile: P(6, 0, 0, 0, 3, "fenrir", 6), note: "일반 Lv.6, 훈련 약간" },
  { difficulty: "NORMAL", index: 12, profile: P(9, 2, 0, 0, 4, "fenrir", 9, { pool: { ADVANCED: 2 } }), note: "고급 2종 해금 직후" },
  { difficulty: "NORMAL", index: 16, profile: P(10, 5, 0, 0, 5, "chimera", 6, { pool: { ADVANCED: 4 } }), note: "고급 4종" },
  { difficulty: "NORMAL", index: 20, profile: P(10, 8, 0, 0, 6, "chimera", 9), note: "고급 Lv.8" },
  { difficulty: "NORMAL", index: 24, profile: P(10, 10, 4, 0, 7, "arcane-colossus", 6, { pool: { RARE: 3 } }), note: "희귀 3종 해금" },
  { difficulty: "NORMAL", index: 28, profile: P(10, 10, 6, 6, 8, "arcane-colossus", 9, { elites: ["dullahan"] }), note: "희귀 Lv.6 + 듀라한" },
  { difficulty: "NORMAL", index: 32, profile: P(10, 10, 8, 9, 9, "corrupted-worldtree", 7, { elites: ["dullahan", "vampire"] }), note: "희귀 Lv.8" },
  { difficulty: "NORMAL", index: 36, profile: P(10, 10, 10, 11, 10, "corrupted-worldtree", 10, { elites: ["dullahan", "vampire"] }), note: "희귀 만렙" },
  { difficulty: "NORMAL", index: 40, profile: P(10, 10, 10, 14, 11, "dragon", 8, { elites: ["dullahan", "vampire", "balrog"] }), note: "최종전" },
  { difficulty: "ADVANCED", index: 8, profile: P(10, 7, 0, 0, 6, "chimera", 9, { pool: { ADVANCED: 5 } }), note: "영웅 1-8 (2장 진행 중)" },
  { difficulty: "ADVANCED", index: 16, profile: P(10, 10, 6, 0, 8, "arcane-colossus", 8, { pool: { RARE: 3 } }), note: "영웅 2-8" },
  { difficulty: "ADVANCED", index: 24, profile: P(10, 10, 10, 8, 10, "corrupted-worldtree", 9, { elites: ["dullahan", "vampire"] }), note: "영웅 3-8" },
  { difficulty: "ADVANCED", index: 40, profile: P(10, 10, 10, 20, 12, "dragon", 20, { elites: ["dullahan", "vampire", "balrog"] }), note: "영웅 5-8 (만렙)" },
];

/* ------------------------------------------------------------------ */
/* 덱                                                                   */
/* ------------------------------------------------------------------ */

const TIER_PREF: Record<"COMMON" | "ADVANCED" | "RARE", MonsterId[]> = {
  COMMON: ["skeleton", "mud-golem", "goblin", "spider", "bat"],
  ADVANCED: ["stone-golem", "hobgoblin", "skeleton-mage", "venom-spider", "vampire-bat"],
  RARE: ["iron-golem", "troll", "lich", "gargoyle", "giant-spider"],
};

const TRAP_PREF: TrapId[] = ["lightning-trap", "flame-turret", "arrow-turret", "spike-floor", "poison-gas", "mine", "fire-tripwire", "crusher-wall"];

function trapAvailable(id: TrapId, index: number, difficulty: Difficulty): boolean {
  const u = TRAPS[id].unlock;
  if (u.kind === "INITIAL") return true;
  const reached = difficulty === "ADVANCED" ? Math.max(index, chapterOf(index) * 8 + 1) : index;
  return u.kind === "STAGE_REACHED" && u.stage <= reached;
}

interface Deck {
  monsters: MonsterId[];
  traps: TrapId[];
  unitLevels: Partial<Record<MonsterId, number>>;
  unitBranches: Partial<Record<MonsterId, BranchChoice>>;
  trapLevels: Partial<Record<TrapId, number>>;
}

function buildDeck(cp: Checkpoint): Deck {
  const p = cp.profile;
  const owned: { id: MonsterId; lv: number }[] = [];
  for (const id of p.elites) if (p.tier.ELITE > 0) owned.push({ id, lv: p.tier.ELITE });
  for (const tier of ["RARE", "ADVANCED", "COMMON"] as const) {
    if (p.tier[tier] <= 0) continue;
    const n = tier === "COMMON" ? 5 : (p.pool?.[tier] ?? 5);
    for (const id of TIER_PREF[tier].slice(0, n)) owned.push({ id, lv: p.tier[tier] });
  }
  // 강한 순 (상위 등급 우선) 6종
  const monsters = owned.slice(0, 6).map((o) => o.id);
  const unitLevels: Partial<Record<MonsterId, number>> = {};
  const unitBranches: Partial<Record<MonsterId, BranchChoice>> = {};
  for (const o of owned) {
    unitLevels[o.id] = o.lv;
    if (o.lv >= 10 && MONSTERS[o.id].tier !== "ELITE") unitBranches[o.id] = "A";
  }
  const traps = TRAP_PREF.filter((t) => trapAvailable(t, cp.index, cp.difficulty)).slice(0, 2);
  const trapLevels: Partial<Record<TrapId, number>> = {};
  for (const t of TRAP_PREF) trapLevels[t] = p.trap;
  return { monsters, traps, unitLevels, unitBranches, trapLevels };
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

function autoPlace(cp: Checkpoint, refs: PlaceableRef[], seed: number, existing: readonly Placement[] = [], uidPrefix = "sim", routeBase = 0): Placement[] {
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
      const route = routes[(routeBase + k + attempt) % routes.length];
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
/* 봇 전투                                                              */
/* ------------------------------------------------------------------ */

interface RunResult {
  win: boolean;
  coreHp: number;
  coreMax: number;
  progress: number;
  time: number;
  summons: number;
  casts: number;
  calls: number;
  lordDeaths: number;
  leakedBy: Record<string, number>;
}

/** 적이 가장 많이 몰린 지점 */
function densest(s: BattleState, r: number): Vec2 | null {
  const foes = s.units.filter((u) => u.side === "ENEMY" && u.alive);
  let best: Vec2 | null = null;
  let bestN = 0;
  for (const f of foes) {
    const n = foes.filter((o) => Math.hypot(o.pos.x - f.pos.x, o.pos.y - f.pos.y) <= r).length;
    if (n > bestN) {
      bestN = n;
      best = f.pos;
    }
  }
  return best;
}

/** 마지막 전투 상태 (디버그용) */
export const debug: { last: BattleState | null } = { last: null };

export function simulate(cp: Checkpoint, seed: number): RunResult {
  const stage = getStage(cp.difficulty, cp.index);
  const map = MAPS[stage.mapId];
  const deck = buildDeck(cp);
  const rotation: PlaceableRef[] = [
    ...deck.monsters.map((id) => ({ kind: "MONSTER" as const, id })),
    ...deck.traps.map((id) => ({ kind: "TRAP" as const, id })),
  ];
  // 사전 배치: 시작 마력 안에서 덱을 순환
  const pre: PlaceableRef[] = [];
  let budget = stage.economy.startMana;
  let cmd = 0;
  for (let i = 0; i < 40; i++) {
    const ref = rotation[i % rotation.length];
    const c = summonCost(ref.kind === "MONSTER" ? "MONSTER" : "TRAP", ref.id as MonsterId | TrapId);
    if (c.mana > budget || cmd + c.command > stage.economy.commandCap) continue;
    budget -= c.mana;
    cmd += c.command;
    pre.push(ref);
  }
  const placements = autoPlace(cp, pre, seed);
  const s = createBattle({
    map,
    stage,
    placements,
    unitLevels: deck.unitLevels,
    unitBranches: deck.unitBranches,
    trapLevels: deck.trapLevels,
    lord: { id: cp.profile.lord, level: cp.profile.lordLv },
    seed: seed * 7919 + cp.index * 31 + (cp.difficulty === "ADVANCED" ? 1 : 0),
  });
  debug.last = s;
  // 군주 저지선
  const route = Object.values(map.waypoints)[0];
  const hold = s.gimmick?.well?.pos ?? route[Math.floor(route.length * 0.7)];
  commandLord(s, hold);

  const all = [...placements];
  let next = pre.length;
  let uid = 0;
  const leakedBy: Record<string, number> = {};
  let prev = [...s.units];
  const maxSteps = Math.ceil(1200 / FIXED_DT);
  for (let i = 0; i < maxSteps && !s.outcome; i++) {
    if (i % 30 === 0) {
      // 실시간 소환
      const ref = rotation[next % rotation.length];
      const block = summonBlock(s, ref);
      if (!block) {
        const alive = new Set(s.units.map((u) => u.placementUid).concat(s.traps.filter((t) => t.alive).map((t) => t.placementUid)));
        const live = all.filter((p) => alive.has(p.uid));
        const [p] = autoPlace(cp, [ref], seed * 131 + next, live, `b${uid++}-`, next);
        if (p && !summon(s, p)) all.push(p);
        next++;
      } else if (block === "COMMAND") next++;
      // 스킬
      const lord = lordUnit(s);
      if (s.lord && lord) {
        for (const k of s.lord.skills) {
          if (k.remaining > 0) continue;
          if (SKILLS[k.id].selfCast) {
            const near = s.units.some((u) => u.side === "ENEMY" && u.alive && Math.hypot(u.pos.x - lord.pos.x, u.pos.y - lord.pos.y) < 150);
            if (near) castSkill(s, k.id, lord.pos);
          } else {
            const at = densest(s, SKILLS[k.id].radius);
            if (at) castSkill(s, k.id, at);
          }
        }
      }
      // 조기 호출: 살아 있는 적이 없을 때
      if (!s.units.some((u) => u.side === "ENEMY" && u.alive)) callNextWave(s);
    }
    stepBattle(s, FIXED_DT);
    const now = new Set(s.units);
    for (const u of prev) if (!now.has(u) && u.side === "ENEMY" && u.leaked) leakedBy[u.defId] = (leakedBy[u.defId] ?? 0) + 1;
    prev = [...s.units];
  }
  const st = battleStats(s);
  return {
    win: s.outcome === "VICTORY",
    coreHp: Math.max(0, s.coreHp),
    coreMax: s.coreMaxHp,
    progress: waveClearRatio(s),
    time: s.time,
    summons: Object.values(st.summoned).reduce((a, b) => a + (b ?? 0), 0) + st.trapsPlaced,
    casts: st.skillCasts,
    calls: st.earlyCalls,
    lordDeaths: st.lordDeaths,
    leakedBy,
  };
}

const code = (cp: Checkpoint) => `${cp.difficulty === "ADVANCED" ? "H" : ""}${chapterOf(cp.index)}-${floorOf(cp.index)}`;

function main() {
  const runsArg = process.argv.indexOf("--runs");
  const RUNS = runsArg >= 0 ? Math.max(1, Number(process.argv[runsArg + 1]) || 8) : 8;
  const TARGET_MIN = 0.4;
  const TARGET_MAX = 0.85;
  const pad = (s: string, n: number) => {
    const w = [...s].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
    return s + " ".repeat(Math.max(0, n - w));
  };
  console.log(`\nDungeon Maker v3 — 봇 밸런스 시뮬레이션 (구간당 ${RUNS}회, 목표 승률 ${TARGET_MIN * 100}~${TARGET_MAX * 100}%)\n`);
  console.log(pad("구간", 8) + pad("적배율", 8) + pad("적수", 6) + pad("승률", 7) + pad("코어", 9) + pad("진행", 7) + pad("시간", 7) + pad("소환", 6) + pad("스킬", 6) + pad("호출", 6) + pad("군주사망", 9) + "판정");
  console.log("-".repeat(100));
  const onlyArg = process.argv.indexOf("--only");
  const only = onlyArg >= 0 ? new Set(process.argv[onlyArg + 1].split(",")) : null;
  let outliers = 0;
  const t0 = performance.now();
  for (const cp of CHECKPOINTS) {
    if (only && !only.has(code(cp))) continue;
    const stage = getStage(cp.difficulty, cp.index);
    const enemies = stage.waves.reduce((n, w) => n + w.groups.reduce((m, g) => m + g.count, 0), 0);
    const rs: RunResult[] = [];
    for (let r = 1; r <= RUNS; r++) rs.push(simulate(cp, r));
    const avg = (f: (r: RunResult) => number) => rs.reduce((a, r) => a + f(r), 0) / RUNS;
    const rate = rs.filter((r) => r.win).length / RUNS;
    const verdict = rate < TARGET_MIN ? "✗ 어려움" : rate > TARGET_MAX ? "✗ 쉬움" : "✓ 적정";
    if (rate < TARGET_MIN || rate > TARGET_MAX) outliers++;
    console.log(
      pad(code(cp), 8) + pad(`x${stage.enemyMultiplier.toFixed(1)}`, 8) + pad(`${enemies}`, 6) + pad(`${Math.round(rate * 100)}%`, 7) +
        pad(`${avg((r) => r.coreHp).toFixed(1)}/${rs[0].coreMax}`, 9) + pad(`${Math.round(avg((r) => r.progress) * 100)}%`, 7) +
        pad(`${Math.round(avg((r) => r.time))}s`, 7) + pad(avg((r) => r.summons).toFixed(0), 6) + pad(avg((r) => r.casts).toFixed(0), 6) +
        pad(avg((r) => r.calls).toFixed(1), 6) + pad(avg((r) => r.lordDeaths).toFixed(1), 9) + verdict,
    );
    if (process.argv.includes("--verbose")) {
      const acc: Record<string, number> = {};
      for (const r of rs) for (const [k, v] of Object.entries(r.leakedBy)) acc[k] = (acc[k] ?? 0) + v;
      console.log(`    ${cp.note} · ${ALLY_BOSSES[cp.profile.lord].name} Lv.${cp.profile.lordLv} · 누수 ${Object.entries(acc).map(([k, v]) => `${k} ${(v / RUNS).toFixed(1)}`).join(", ") || "-"}`);
    }
  }
  console.log("-".repeat(100));
  console.log(`총 ${((performance.now() - t0) / 1000).toFixed(1)}s · 이상치 ${outliers}개\n`);
  process.exit(outliers ? 1 : 0);
}

if (process.argv[1]?.endsWith("simulateBalance.ts")) main();
