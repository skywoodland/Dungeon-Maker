import type {
  AreaShape,
  AdventurerClass,
  AdventurerDef,
  DamageNature,
  DamageReduction,
  DamageType,
  StageDef,
  TargetPriority,
  UnitEffect,
  UnitForm,
} from "../types/game";
import { getScaledAdventurer, getStageMultiplier } from "../data/adventurers";
import { LEGENDARY_BY_ID } from "../data/legendaries";
import { RECIPE_BY_ID } from "../data/recipes";
import { tierShort, type UnitInstance, type UnitTier } from "./fusion";
import {
  DIRS,
  SINGLE_TARGET_RANGE,
  areaTiles,
  discTiles,
  distanceMap,
  facingFor,
  findPath,
  stageEntry,
  tileKey,
  walkableAt,
  type Point,
} from "./pathfinding";
import {
  AIR_AGGRO_RANGE,
  DECOY_SIGHT,
  GROUND_AGGRO_RANGE,
  TREASURE_UID,
  isImmobileUnit,
  isOneShotUnit,
  type PlacementMap,
} from "./placement";

/**
 * 실시간 전투 · AI 시뮬레이션 엔진
 *
 * - 50ms 고정 틱. UI 는 1배속이면 틱 1회, 2배속이면 틱 2회를 50ms 마다 실행한다.
 * - 상태는 성능을 위해 가변 객체로 관리하며 stepBattle() 이 제자리에서 갱신한다.
 * - 전투 제한 시간 90초 초과 시 교착 방지 패배.
 */

/* ================================================================== */
/* 상수                                                                */
/* ================================================================== */

export const TICK_MS = 50;
export const TICK_SEC = TICK_MS / 1000;
export const BATTLE_TIME_LIMIT = 90;
export type BattleSpeed = 1 | 2;

/** 이동 속도 (타일/초) */
const ADV_SPEED = 1.5;
const GROUND_SPEED = 1.35;
const AIR_SPEED = 1.9;
/** 파티원 입장 간격(초) */
const SPAWN_INTERVAL = 0.9;
/** 사거리 판정 여유 (대각선 인접 포함) */
const RANGE_SLACK = 0.45;
/** 공중 몬스터에게 피격된 근접 모험가가 반격할 수 있는 어그로 유지 시간 */
const AIR_AGGRO_MEMORY = 3;
/** 근접 모험가가 공중 몬스터를 쫓아가는 최대 거리 */
const AIR_CHASE_RANGE = 7;
const RETARGET_INTERVAL = 0.4;
const REPATH_INTERVAL = 0.5;
/** 성직자: 이 비율 아래인 아군을 치유 */
const HEAL_THRESHOLD = 0.85;
const HEAL_RANGE = 4;
/** 공격속도 감소 오라 반경 */
const AURA_RADIUS = 4;

/** 지상 몬스터가 우선 교전하는 전열 */
const TANK_CLASSES: ReadonlySet<AdventurerClass> = new Set(["warrior", "paladin"]);

/* ================================================================== */
/* 타입                                                                */
/* ================================================================== */

export interface Statuses {
  burn: { dps: number; left: number; ignoreDefense: boolean; src: string } | null;
  poison: { dps: number; left: number; ignoreDefense: boolean; src: string; healReduction: number } | null;
  stun: number;
  root: number;
  slow: { move: number; atk: number; left: number } | null;
  vulnerable: { amount: number; left: number } | null;
  armorBreak: { amount: number; left: number } | null;
  healReduction: { amount: number; left: number } | null;
  atkDown: { amount: number; left: number } | null;
}

export type AdvMode = "waiting" | "march" | "lured" | "investigate" | "disarm" | "fight" | "chase" | "dead";

export interface BattleAdventurer {
  id: string;
  cls: AdventurerClass;
  def: AdventurerDef;
  name: string;
  emoji: string;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  spawnAt: number;
  spawned: boolean;
  alive: boolean;
  mode: AdvMode;
  path: Point[];
  destKey: string;
  repathIn: number;
  investigate: { uid: string; left: number; total: number } | null;
  disarm: { uid: string; left: number; total: number } | null;
  /** 도적이 이미 살펴본 함정 */
  inspected: string[];
  /** 이미 확인한 미끼 */
  visitedDecoys: string[];
  luredTo: string | null;
  attackCd: number;
  healCd: number;
  healsLeft: number;
  status: Statuses;
  /** 공중 몬스터 uid → 마지막 피격 시각 */
  aggroBy: Record<string, number>;
  damageDealt: number;
  kills: number;
  hitAt: number;
  actAt: number;
  dotAcc: number;
}

export interface UnitBattleStats {
  damage: number;
  triggers: number;
  kills: number;
  disarmed: boolean;
  disarmedBy: string | null;
  /** 성배: 피해로 반전시킨 치유량 / 기타 특수 기믹 카운트 */
  special: number;
}

export interface BattleUnit {
  uid: string;
  unit: UnitInstance;
  name: string;
  emoji: string;
  tier: UnitTier;
  type: "trap" | "monster";
  form: UnitForm;
  home: Point;
  x: number;
  y: number;
  facing: Point;
  hp: number;
  maxHp: number;
  alive: boolean;
  cd: number;
  used: boolean;
  disarmed: boolean;
  /** 매복 함정 / 위장 미믹 */
  hidden: boolean;
  /** 미끼 확인 완료 플래그 (무한 루프 방지) */
  checked: boolean;
  isDecoy: boolean;
  lureSight: number;
  lureDelay: number;
  firstStrike: number;
  teleportsLeft: number;
  targetId: string | null;
  retargetIn: number;
  path: Point[];
  repathIn: number;
  hitCount: number;
  immobile: boolean;
  oneShot: boolean;
  undead: boolean;
  reduction: DamageReduction;
  effects: UnitEffect[];
  /** 함정 발동 범위 */
  zone: Point[];
  zoneKeys: Set<number>;
  explosive: boolean;
  stats: UnitBattleStats;
  actAt: number;
  hitAt: number;
}

export interface BattleZone {
  id: number;
  tiles: Set<number>;
  list: Point[];
  dps: number;
  left: number;
  src: string;
}

export interface BattleFx {
  id: number;
  x: number;
  y: number;
  text: string;
  tone: "dmg" | "heal" | "info" | "boom" | "dot" | "weak";
  born: number;
}

/** 이펙트 지속 시간(초) */
export const FX_LIFE = 0.9;
export const VFX_LIFE: Record<BattleVfx["kind"], number> = {
  projectile: 0.3,
  explosion: 0.45,
  chain: 0.35,
  banner: 1.6,
};

/** 시각 연출 전용 이벤트 (투사체 · 폭발 · 연쇄 번개 · 화면 배너) */
export type BattleVfx =
  | { id: number; kind: "projectile"; from: Point; to: Point; color: string; born: number }
  | { id: number; kind: "explosion"; at: Point; radius: number; color: string; born: number }
  | { id: number; kind: "chain"; points: Point[]; born: number }
  | { id: number; kind: "banner"; at: Point; text: string; tone: "mimic" | "warp" | "legend"; born: number };

export interface BattleLogEntry {
  id: number;
  t: number;
  text: string;
  tone: "info" | "good" | "bad" | "legend";
}

export interface BattleState {
  stage: StageDef;
  stageMult: number;
  time: number;
  result: "victory" | "defeat" | null;
  resultReason: string;
  entry: Point;
  chest: Point;
  chestDist: number[][];
  advs: BattleAdventurer[];
  units: BattleUnit[];
  zones: BattleZone[];
  fx: BattleFx[];
  vfx: BattleVfx[];
  log: BattleLogEntry[];
  seq: number;
  partyHasPathfinder: boolean;
}

/* ================================================================== */
/* 생성                                                                */
/* ================================================================== */

function emptyStatuses(): Statuses {
  return {
    burn: null,
    poison: null,
    stun: 0,
    root: 0,
    slow: null,
    vulnerable: null,
    armorBreak: null,
    healReduction: null,
    atkDown: null,
  };
}

function reductionOf(u: UnitInstance): DamageReduction {
  const recipe = RECIPE_BY_ID[u.defId];
  if (recipe && recipe.type === "monster" && recipe.damageReduction) return recipe.damageReduction;
  const legend = LEGENDARY_BY_ID[u.defId];
  if (legend && legend.type === "monster" && legend.damageReduction) return legend.damageReduction;
  return {};
}

export function createBattle(stage: StageDef, units: readonly UnitInstance[], placements: PlacementMap): BattleState {
  const entry = stageEntry(stage);
  const chest = placements[TREASURE_UID] ?? entry;
  const entryDist = distanceMap(stage, entry);
  const chestDist = distanceMap(stage, chest);
  const stageMult = getStageMultiplier(stage.stage);

  const advs: BattleAdventurer[] = stage.party.map((cls, i) => {
    const def = getScaledAdventurer(cls, stage.stage);
    return {
      id: `adv${i}`,
      cls,
      def,
      name: def.name,
      emoji: def.emoji,
      hp: def.hp,
      maxHp: def.hp,
      x: entry.x,
      y: entry.y,
      spawnAt: i * SPAWN_INTERVAL,
      spawned: false,
      alive: true,
      mode: "waiting",
      path: [],
      destKey: "",
      repathIn: 0,
      investigate: null,
      disarm: null,
      inspected: [],
      visitedDecoys: [],
      luredTo: null,
      attackCd: 0.3,
      healCd: 1,
      healsLeft: def.heal?.maxCasts ?? 0,
      status: emptyStatuses(),
      aggroBy: {},
      damageDealt: 0,
      kills: 0,
      hitAt: -10,
      actAt: -10,
      dotAcc: 0,
    };
  });

  const bunits: BattleUnit[] = [];
  for (const u of units) {
    const p = placements[u.uid];
    if (!p) continue;
    const effects = [...u.innateEffects, ...u.moduleEffects];
    const isWall = u.form === "wall";
    const facing = facingFor(stage, p.x, p.y, isWall, entryDist);
    let zone: Point[] = [];
    if (u.type === "trap") {
      zone = u.area ? areaTiles(stage, u.area, p, facing, isWall) : [{ ...p }];
      if (u.form === "ambush" && u.area?.kind === "single") zone = discTiles(stage, p, SINGLE_TARGET_RANGE.other);
    }
    const lure = effects.find((e) => e.kind === "lure");
    const ambush = effects.find((e) => e.kind === "ambushStrike");
    const teleport = effects.find((e) => e.kind === "teleportStrike");
    const hp = u.hp ?? 1;
    bunits.push({
      uid: u.uid,
      unit: u,
      name: u.name,
      emoji: u.emoji,
      tier: u.tier,
      type: u.type,
      form: u.form,
      home: { ...p },
      x: p.x,
      y: p.y,
      facing,
      hp,
      maxHp: hp,
      alive: true,
      cd: u.type === "trap" ? 0 : 0.4,
      used: false,
      disarmed: false,
      hidden: u.form === "ambush" || (u.type === "monster" && !!lure),
      checked: false,
      isDecoy: !!lure,
      lureSight: lure && lure.kind === "lure" ? lure.sightRange : DECOY_SIGHT,
      lureDelay: lure && lure.kind === "lure" ? lure.delay : 0,
      firstStrike: ambush && ambush.kind === "ambushStrike" ? ambush.damageMultiplier : 1,
      teleportsLeft: teleport && teleport.kind === "teleportStrike" ? teleport.uses : 0,
      targetId: null,
      retargetIn: 0,
      path: [],
      repathIn: 0,
      hitCount: 0,
      immobile: isImmobileUnit(u),
      oneShot: isOneShotUnit(u),
      undead: !!u.undead,
      reduction: reductionOf(u),
      effects,
      zone,
      zoneKeys: new Set(zone.map((t) => tileKey(t.x, t.y))),
      explosive: !!u.explosive,
      stats: { damage: 0, triggers: 0, kills: 0, disarmed: false, disarmedBy: null, special: 0 },
      actAt: -10,
      hitAt: -10,
    });
  }

  const state: BattleState = {
    stage,
    stageMult,
    time: 0,
    result: null,
    resultReason: "",
    entry,
    chest,
    chestDist,
    advs,
    units: bunits,
    zones: [],
    fx: [],
    vfx: [],
    log: [],
    seq: 0,
    partyHasPathfinder: stage.party.includes("pathfinder"),
  };
  log(state, `⚔️ 던전 오픈! ${stage.party.length}명의 모험가가 침입을 시작합니다.`, "info");
  if (state.partyHasPathfinder) log(state, "🧭 패스파인더가 앞장섭니다 — 미끼와 미믹을 모두 무시하고 최단 경로로 이동!", "bad");
  return state;
}

/* ================================================================== */
/* 공용 헬퍼                                                            */
/* ================================================================== */

function log(s: BattleState, text: string, tone: BattleLogEntry["tone"] = "info") {
  s.log.push({ id: ++s.seq, t: s.time, text, tone });
  if (s.log.length > 80) s.log.splice(0, s.log.length - 80);
}

function fx(s: BattleState, x: number, y: number, text: string, tone: BattleFx["tone"]) {
  s.fx.push({ id: ++s.seq, x, y, text, tone, born: s.time });
}

type VfxInput = BattleVfx extends infer V ? (V extends BattleVfx ? Omit<V, "id" | "born"> : never) : never;

function vfx(s: BattleState, v: VfxInput) {
  s.vfx.push({ ...v, id: ++s.seq, born: s.time } as BattleVfx);
}

const pt = (e: { x: number; y: number }): Point => ({ x: e.x, y: e.y });

/** 원소별 투사체 / 폭발 색 */
const ELEMENT_COLOR: Record<string, string> = {
  fire: "#fb923c",
  water: "#38bdf8",
  lightning: "#facc15",
  poison: "#a3e635",
  dark: "#a855f7",
  physical: "#e4e4e7",
};
const colorOf = (u: BattleUnit) => ELEMENT_COLOR[u.unit.element] ?? ELEMENT_COLOR.physical;

function areaRadius(a: AreaShape | undefined): number {
  if (!a) return 0.6;
  switch (a.kind) {
    case "square":
      return a.size / 2;
    case "radius":
      return a.radius + 0.5;
    case "line":
      return (a.splashRadius ?? 0) + 0.6;
    case "cone":
      return a.length / 2 + 0.3;
    case "row":
      return a.width / 2;
    default:
      return 0.6;
  }
}

const tileOf = (e: { x: number; y: number }): Point => ({ x: Math.round(e.x), y: Math.round(e.y) });
const keyOf = (e: { x: number; y: number }) => tileKey(Math.round(e.x), Math.round(e.y));
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

function livingAdvs(s: BattleState): BattleAdventurer[] {
  return s.advs.filter((a) => a.spawned && a.alive);
}

function pathfinderAlive(s: BattleState): boolean {
  return s.advs.some((a) => a.alive && a.def.ignoresDecoys);
}

function clericAlive(s: BattleState): boolean {
  return s.advs.some((a) => a.alive && !!a.def.heal);
}

/** 후열(원거리) 생존 여부 — 아직 입장하지 않은 인원도 생존으로 본다 */
function backRowAlive(s: BattleState): boolean {
  return s.advs.some((a) => a.alive && a.def.row === "back");
}

function isRangedAttacker(a: BattleAdventurer): boolean {
  return a.def.damageType === "ranged" && a.def.attackInterval !== null;
}

function tierNum(t: UnitTier): number {
  if (t === "legendary") return 5;
  if (t === "awakened") return 4;
  return t;
}

/** 목표 우선순위에 따라 후보를 정렬해 첫 번째를 돌려준다 */
function pickByPriority(
  candidates: BattleAdventurer[],
  priority: TargetPriority,
  from: { x: number; y: number },
): BattleAdventurer | null {
  if (!candidates.length) return null;
  const byNear = [...candidates].sort((a, b) => dist(a, from) - dist(b, from));
  const prefer = (pred: (a: BattleAdventurer) => boolean) => byNear.find(pred) ?? byNear[0];
  switch (priority) {
    case "front":
      return prefer((a) => TANK_CLASSES.has(a.cls)) ?? null;
    case "back":
      return prefer((a) => a.def.row === "back");
    case "backRanged":
      return prefer((a) => a.def.row === "back" && isRangedAttacker(a));
    case "ranged":
      return prefer((a) => isRangedAttacker(a));
    case "farthest":
      return byNear[byNear.length - 1];
    default:
      return byNear[0];
  }
}

function matchesAmbushTrigger(a: BattleAdventurer, priority: TargetPriority): boolean {
  if (priority === "back") return a.def.row === "back";
  if (priority === "backRanged") return a.def.row === "back" && isRangedAttacker(a);
  if (priority === "ranged") return isRangedAttacker(a);
  return true;
}

/* ================================================================== */
/* 피해 / 상태이상                                                       */
/* ================================================================== */

interface HitOpts {
  type: DamageType | null;
  ignoreDefense?: boolean;
  silent?: boolean;
}

/** 모험가에게 피해. 직업 상성(받피 배율)·취약·방어력 감소를 반영한다 */
function damageAdventurer(
  s: BattleState,
  adv: BattleAdventurer,
  amount: number,
  src: BattleUnit | null,
  opts: HitOpts,
): number {
  if (!adv.alive || amount <= 0) return 0;
  let mult = opts.type ? adv.def.damageTaken[opts.type] : Math.max(adv.def.damageTaken.melee, adv.def.damageTaken.ranged);
  if (opts.ignoreDefense) mult = Math.max(1, mult);
  if (adv.status.vulnerable) mult *= 1 + adv.status.vulnerable.amount;
  if (adv.status.armorBreak) mult *= 1 + adv.status.armorBreak.amount;
  const dmg = amount * mult;
  adv.hp -= dmg;
  adv.hitAt = s.time;
  if (src) src.stats.damage += dmg;
  // 약점 상성(받피 2배 이상) 은 빨간 강조
  const weak = !!opts.type && adv.def.damageTaken[opts.type] >= 2;
  if (!opts.silent) fx(s, adv.x, adv.y, weak ? `-${Math.round(dmg)}‼` : `-${Math.round(dmg)}`, weak ? "weak" : "dmg");
  if (adv.hp <= 0) killAdventurer(s, adv, src);
  return dmg;
}

function killAdventurer(s: BattleState, adv: BattleAdventurer, src: BattleUnit | null) {
  adv.hp = 0;
  adv.alive = false;
  adv.mode = "dead";
  adv.disarm = null;
  adv.investigate = null;
  if (src) src.stats.kills++;
  log(s, `💀 ${adv.emoji} ${adv.name} 쓰러짐${src ? ` — ${src.emoji} ${src.name}` : ""}`, "good");
}

function burnDps(e: Extract<UnitEffect, { kind: "burn" }>, target: BattleAdventurer): number {
  return (e.dps ?? 0) + (e.maxHpPercent ?? 0) * target.maxHp;
}

function knockback(s: BattleState, adv: BattleAdventurer, tiles: number) {
  let cur = tileOf(adv);
  for (let i = 0; i < tiles; i++) {
    const curD = s.chestDist[cur.y]?.[cur.x] ?? Infinity;
    const next = DIRS.map((d) => ({ x: cur.x + d.x, y: cur.y + d.y })).find(
      (p) => walkableAt(s.stage, p.x, p.y) && s.chestDist[p.y][p.x] === curD + 1,
    );
    if (!next) break;
    cur = next;
  }
  adv.x = cur.x;
  adv.y = cur.y;
  adv.path = [];
  adv.repathIn = 0;
}

/** 공격 / 발동에 실린 상태이상 적용 (6종 속성 상태이상 + 부가 효과) */
function applyEffects(s: BattleState, src: BattleUnit, target: BattleAdventurer, baseDmg: number, allowChain = true) {
  if (!target.alive) return;
  const st = target.status;
  for (const e of src.effects) {
    switch (e.kind) {
      case "burn": {
        const dps = burnDps(e, target);
        if (!st.burn || st.burn.dps <= dps) st.burn = { dps, left: e.duration, ignoreDefense: !!e.ignoreDefense, src: src.uid };
        else st.burn.left = Math.max(st.burn.left, e.duration);
        break;
      }
      case "poison":
        if (!st.poison || st.poison.dps <= e.dps)
          st.poison = {
            dps: e.dps,
            left: e.duration,
            ignoreDefense: e.ignoreDefense,
            src: src.uid,
            healReduction: e.healReduction ?? 0,
          };
        else st.poison.left = Math.max(st.poison.left, e.duration);
        break;
      case "stun":
        st.stun = Math.max(st.stun, e.duration);
        break;
      case "slow":
        st.slow = {
          move: Math.max(st.slow?.move ?? 0, e.moveSpeed),
          atk: Math.max(st.slow?.atk ?? 0, e.attackSpeed ?? 0),
          left: Math.max(st.slow?.left ?? 0, e.duration),
        };
        break;
      case "vulnerable":
        st.vulnerable = { amount: Math.max(st.vulnerable?.amount ?? 0, e.amount), left: e.duration };
        break;
      case "armorBreak":
        st.armorBreak = { amount: Math.max(st.armorBreak?.amount ?? 0, e.amount), left: e.duration };
        break;
      case "healReduction":
        st.healReduction = { amount: Math.max(st.healReduction?.amount ?? 0, e.amount), left: e.duration };
        break;
      case "attackSpeedDown":
        if (e.target === "target") st.atkDown = { amount: e.amount, left: e.duration ?? 3 };
        break;
      case "root":
        if (!e.everyNthHit || src.hitCount % e.everyNthHit === 0) st.root = Math.max(st.root, e.duration);
        break;
      case "knockback":
        if (target.mode !== "investigate") knockback(s, target, e.tiles);
        break;
      case "chain":
        if (allowChain && baseDmg > 0) {
          const others = livingAdvs(s)
            .filter((a) => a !== target && dist(a, target) <= e.radius + 0.01)
            .sort((a, b) => dist(a, target) - dist(b, target))
            .slice(0, e.targets);
          if (others.length) vfx(s, { kind: "chain", points: [pt(target), ...others.map(pt)] });
          for (const o of others) {
            damageAdventurer(s, o, baseDmg * e.damageRatio, src, { type: src.unit.damageType });
            applyEffects(s, src, o, 0, false);
          }
        }
        break;
      case "lifesteal":
        if (src.type === "monster" && baseDmg > 0) src.hp = Math.min(src.maxHp, src.hp + baseDmg * e.ratio);
        break;
      default:
        break;
    }
  }
}

/** 모험가 → 몬스터 피해. 피해 성질별 경감 + 반사/반격 기믹 처리 */
function damageMonster(
  s: BattleState,
  m: BattleUnit,
  amount: number,
  attacker: BattleAdventurer,
  nature: DamageNature,
) {
  if (!m.alive) return;
  const red = Math.min(0.9, (m.reduction.all ?? 0) + (m.reduction[nature] ?? 0));
  const dmg = amount * (1 - red);
  m.hp -= dmg;
  m.hitAt = s.time;
  attacker.damageDealt += dmg;
  fx(s, m.x, m.y, `-${Math.round(dmg)}`, "info");

  for (const e of m.effects) {
    if (e.kind === "damageReflect") {
      const back = damageAdventurer(s, attacker, dmg * e.ratio, m, { type: null, silent: true });
      if (back > 0) {
        m.stats.special++;
        fx(s, attacker.x, attacker.y, `↩${Math.round(back)}`, "dmg");
      }
    }
    if (e.kind === "counterShock" && attacker.def.damageType === "melee") {
      damageAdventurer(s, attacker, e.damage, m, { type: "melee" });
      if (e.stunDuration) attacker.status.stun = Math.max(attacker.status.stun, e.stunDuration);
      m.stats.special++;
    }
  }
  if (m.hp <= 0) killMonster(s, m, attacker);
}

function killMonster(s: BattleState, m: BattleUnit, killer: BattleAdventurer | null) {
  m.hp = 0;
  m.alive = false;
  if (killer) killer.kills++;
  log(s, `☠️ ${m.emoji} ${m.name} 처치됨${killer ? ` — ${killer.emoji} ${killer.name}` : ""}`, "bad");
  for (const e of m.effects) if (e.kind === "deathBurst") deathBurst(s, m, e);
}

function deathBurst(s: BattleState, m: BattleUnit, e: Extract<UnitEffect, { kind: "deathBurst" }>) {
  const tiles = areaTiles(s.stage, e.area, tileOf(m), m.facing, false);
  const keys = new Set(tiles.map((t) => tileKey(t.x, t.y)));
  fx(s, m.x, m.y, "💥", "boom");
  vfx(s, { kind: "explosion", at: pt(m), radius: areaRadius(e.area), color: ELEMENT_COLOR[e.element] ?? "#f97316" });
  for (const a of livingAdvs(s)) {
    if (keys.has(keyOf(a))) damageAdventurer(s, a, e.damage, m, { type: "melee" });
  }
  m.stats.triggers++;
  if (e.lingering) {
    s.zones.push({ id: ++s.seq, tiles: keys, list: tiles, dps: e.lingering.dps, left: e.lingering.duration, src: m.uid });
  }
}

/* ================================================================== */
/* 도적 해제 판정                                                        */
/* ================================================================== */

/** 전설 '태엽 사신상' 3x3 보호막 안에 있는지 */
function isShielded(s: BattleState, trap: BattleUnit): boolean {
  for (const u of s.units) {
    if (u === trap || u.disarmed) continue;
    for (const e of u.effects) {
      if (e.kind !== "disarmShield") continue;
      const half = e.area.kind === "square" ? Math.floor(e.area.size / 2) : 1;
      if (Math.abs(u.home.x - trap.home.x) <= half && Math.abs(u.home.y - trap.home.y) <= half && tierNum(trap.tier) <= e.maxStar)
        return true;
    }
  }
  return false;
}

export function disarmTimeFor(s: BattleState, trap: BattleUnit, rogue: AdventurerDef): number | null {
  if (trap.type !== "trap" || trap.tier === "legendary" || trap.tier === 3 || trap.tier === "awakened") return null;
  const t = rogue.disarm?.timeByStar[trap.tier];
  if (t === undefined) return null;
  if (isShielded(s, trap)) return null;
  return t;
}

/** 진행 방향 앞 1칸에 걸린 함정 (바닥·매복 = 그 칸, 벽면 = 그 칸과 맞닿은 벽) */
function trapsAhead(s: BattleState, next: Point): BattleUnit[] {
  return s.units.filter((u) => {
    if (u.type !== "trap" || u.disarmed || u.used || u.isDecoy) return false;
    if (u.form === "wall") return Math.abs(u.home.x - next.x) + Math.abs(u.home.y - next.y) === 1;
    return u.home.x === next.x && u.home.y === next.y;
  });
}

/* ================================================================== */
/* 함정                                                                 */
/* ================================================================== */

function trapVictims(s: BattleState, t: BattleUnit): BattleAdventurer[] {
  return livingAdvs(s).filter((a) => t.zoneKeys.has(keyOf(a)));
}

function partyWarp(s: BattleState, mirror: BattleUnit) {
  const decoys = s.units.filter((u) => u !== mirror && (u.isDecoy || u.form === "decoy") && (u.type === "trap" || u.alive));
  let dest = s.entry;
  let best = -1;
  for (const d of decoys) {
    const dd = s.chestDist[d.home.y]?.[d.home.x] ?? -1;
    if (dd !== Infinity && dd > best) {
      best = dd;
      // 미끼 '앞' — 미끼와 맞닿은 통로 중 보물상자에서 더 먼 칸
      const front = DIRS.map((v) => ({ x: d.home.x + v.x, y: d.home.y + v.y }))
        .filter((p) => walkableAt(s.stage, p.x, p.y))
        .sort((a, b) => s.chestDist[b.y][b.x] - s.chestDist[a.y][a.x])[0];
      dest = front ?? d.home;
    }
  }
  for (const a of livingAdvs(s)) {
    a.x = dest.x;
    a.y = dest.y;
    a.path = [];
    a.repathIn = 0;
    a.investigate = null;
    a.disarm = null;
  }
  mirror.stats.special++;
  fx(s, dest.x, dest.y, "🌀", "boom");
  vfx(s, { kind: "explosion", at: pt(mirror.home), radius: 1.2, color: "#8b5cf6" });
  vfx(s, { kind: "explosion", at: { ...dest }, radius: 1.2, color: "#8b5cf6" });
  vfx(s, { kind: "banner", at: { ...dest }, text: "🌀 차원 워프!", tone: "warp" });
  log(s, `🪞 ${mirror.name} 발동! 파티 전체가 ${best >= 0 ? "가장 먼 미끼 앞으로" : "침입구로"} 강제 워프되었습니다.`, "legend");
}

function fireTrap(s: BattleState, t: BattleUnit, victims: BattleAdventurer[]) {
  const area = t.unit.area;
  let targets: BattleAdventurer[];
  const prio = t.unit.targetPriority;
  if (!area || area.kind === "single" || area.kind === "radius") {
    const one = pickByPriority(victims, prio === "stepper" ? "nearest" : prio, t.home);
    targets = one ? [one] : [];
  } else if (area.kind === "line" && area.splashRadius) {
    const first = [...victims].sort((a, b) => dist(a, t.home) - dist(b, t.home))[0];
    targets = first ? livingAdvs(s).filter((a) => dist(a, first) <= (area.splashRadius ?? 0) + 0.5) : [];
    if (first) {
      fx(s, first.x, first.y, "💥", "boom");
      vfx(s, { kind: "projectile", from: pt(t.home), to: pt(first), color: colorOf(t) });
      vfx(s, { kind: "explosion", at: pt(first), radius: area.splashRadius + 0.5, color: colorOf(t) });
    }
  } else {
    targets = victims;
  }
  if (!targets.length) return false;

  t.stats.triggers++;
  t.actAt = s.time;
  // 발동 연출: 벽면/원거리 단일 = 투사체, 광역 = 폭발 링
  if (area && area.kind !== "line" && area.kind !== "single" && area.kind !== "radius") {
    const cx = t.zone.reduce((n, p) => n + p.x, 0) / Math.max(1, t.zone.length);
    const cy = t.zone.reduce((n, p) => n + p.y, 0) / Math.max(1, t.zone.length);
    vfx(s, { kind: "explosion", at: { x: cx, y: cy }, radius: areaRadius(area), color: colorOf(t) });
  } else if (!(area?.kind === "line" && area.splashRadius)) {
    for (const a of targets) {
      if (t.form === "wall" || dist(a, t.home) > 0.8 || area?.kind === "line") vfx(s, { kind: "projectile", from: pt(t.home), to: pt(a), color: colorOf(t) });
      else vfx(s, { kind: "explosion", at: pt(a), radius: 0.5, color: colorOf(t) });
    }
  }
  if (t.hidden) {
    t.hidden = false;
    log(s, `🫣 매복 발동! ${t.emoji} ${t.name}`, "good");
  }
  const multi = t.effects.find((e) => e.kind === "multiHit");
  for (const a of targets) {
    if (t.unit.atk > 0) {
      if (multi && multi.kind === "multiHit") {
        for (let i = 0; i < multi.hits; i++) damageAdventurer(s, a, t.unit.atk / multi.hits, t, { type: t.unit.damageType });
      } else damageAdventurer(s, a, t.unit.atk, t, { type: t.unit.damageType });
    }
    applyEffects(s, t, a, t.unit.atk);
  }
  return true;
}

function updateTrap(s: BattleState, t: BattleUnit, dt: number) {
  if (t.disarmed || t.used) return;
  // 미끼(가짜 보물상자 계열)는 모험가 AI 쪽에서 처리
  if (t.isDecoy) return;
  // 부패의 성배 / 마력 역류 오벨리스크는 반응형 기믹 (힐·마법 시전 시 처리)
  if (t.effects.some((e) => e.kind === "healInversion" || e.kind === "magicReflect")) return;

  t.cd -= dt;
  if (t.cd > 0) return;

  const victims = trapVictims(s, t);
  if (!victims.length) return;

  if (t.effects.some((e) => e.kind === "partyWarp")) {
    t.used = true;
    t.hidden = false;
    t.stats.triggers++;
    partyWarp(s, t);
    return;
  }

  if (t.form === "ambush" && !victims.some((a) => matchesAmbushTrigger(a, t.unit.targetPriority))) return;

  const fired = fireTrap(s, t, victims);
  if (!fired) return;
  if (t.unit.triggerMode === "once") t.used = true;
  else if (t.unit.triggerMode === "continuous") t.cd = 1;
  else t.cd = t.unit.cooldown ?? 1;
}

/* ================================================================== */
/* 몬스터                                                               */
/* ================================================================== */

function selectMonsterTarget(s: BattleState, m: BattleUnit): BattleAdventurer | null {
  const advs = livingAdvs(s);
  if (!advs.length) return null;
  const range = m.unit.range ?? 1;
  const aggro = m.immobile ? range + RANGE_SLACK : m.form === "air" ? AIR_AGGRO_RANGE : GROUND_AGGRO_RANGE;
  const current = advs.find((a) => a.id === m.targetId);
  const inAggro = advs.filter((a) => dist(a, m) <= aggro + 0.01);
  if (!inAggro.length) return current && dist(current, m) <= aggro + 2 ? current : null;

  const prio = m.unit.targetPriority;
  // 형태별 기본 어그로 규칙: 지상 = 전열(전사·성기사) 우선, 공중 = 후열 원거리 우선
  let base: TargetPriority = m.form === "air" ? "backRanged" : "front";
  if (prio === "back" || prio === "backRanged" || prio === "ranged" || prio === "farthest") base = prio;

  if (base === "front") {
    const tanks = advs.filter((a) => TANK_CLASSES.has(a.cls));
    const tankInAggro = tanks.filter((a) => dist(a, m) <= aggro + 0.01);
    if (tankInAggro.length) return pickByPriority(tankInAggro, "nearest", m);
    // 전열 전멸 후 → 후열 / 아무나
    return pickByPriority(inAggro, "nearest", m);
  }
  if (base === "backRanged" || base === "back") {
    const back = inAggro.filter((a) => a.def.row === "back");
    if (back.length) return pickByPriority(back, base, m);
    return pickByPriority(inAggro, "nearest", m);
  }
  return pickByPriority(inAggro, base, m);
}

function moveToward(e: { x: number; y: number }, tx: number, ty: number, step: number): boolean {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d = Math.hypot(dx, dy);
  if (d <= step) {
    e.x = tx;
    e.y = ty;
    return true;
  }
  e.x += (dx / d) * step;
  e.y += (dy / d) * step;
  return false;
}

function monsterStep(s: BattleState, m: BattleUnit, goal: Point, dt: number) {
  const step = (m.form === "air" ? AIR_SPEED : GROUND_SPEED) * dt;
  if (m.form === "air") {
    moveToward(m, goal.x, goal.y, step);
    return;
  }
  m.repathIn -= dt;
  const cur = tileOf(m);
  if (m.repathIn <= 0 || !m.path.length) {
    m.path = (findPath(s.stage, cur, goal) ?? []).slice(1);
    m.repathIn = REPATH_INTERVAL;
  }
  const next = m.path[0];
  if (!next) {
    moveToward(m, cur.x, cur.y, step);
    return;
  }
  if (moveToward(m, next.x, next.y, step)) m.path.shift();
}

function behindTile(s: BattleState, a: BattleAdventurer): Point {
  const cur = tileOf(a);
  const curD = s.chestDist[cur.y]?.[cur.x] ?? 0;
  const opts = DIRS.map((d) => ({ x: cur.x + d.x, y: cur.y + d.y })).filter((p) => walkableAt(s.stage, p.x, p.y));
  return opts.find((p) => s.chestDist[p.y][p.x] > curD) ?? opts[0] ?? cur;
}

function monsterAttack(s: BattleState, m: BattleUnit, target: BattleAdventurer) {
  let dmg = m.unit.atk;
  if (m.firstStrike > 1) {
    dmg *= m.firstStrike;
    log(s, `⚡ ${m.emoji} ${m.name} 기습! ${m.firstStrike}배 피해`, "good");
    m.firstStrike = 1;
  }
  m.hitCount++;
  m.actAt = s.time;
  m.stats.triggers++;
  if ((m.unit.range ?? 1) > 1.5 || m.unit.damageType === "ranged") vfx(s, { kind: "projectile", from: pt(m), to: pt(target), color: colorOf(m) });
  const multi = m.effects.find((e) => e.kind === "multiHit");
  let dealt = 0;
  if (multi && multi.kind === "multiHit") {
    for (let i = 0; i < multi.hits; i++) dealt += damageAdventurer(s, target, dmg / multi.hits, m, { type: m.unit.damageType });
  } else dealt = damageAdventurer(s, target, dmg, m, { type: m.unit.damageType });
  applyEffects(s, m, target, dealt);
  if (m.form === "air") target.aggroBy[m.uid] = s.time;
  m.cd = m.unit.attackInterval ?? 1;
}

function selfDestruct(s: BattleState, m: BattleUnit, e: Extract<UnitEffect, { kind: "selfDestruct" }>) {
  const tiles = areaTiles(s.stage, e.area, tileOf(m), m.facing, false);
  const keys = new Set(tiles.map((t) => tileKey(t.x, t.y)));
  fx(s, m.x, m.y, "💥", "boom");
  vfx(s, { kind: "explosion", at: pt(m), radius: areaRadius(e.area), color: colorOf(m) });
  log(s, `💣 ${m.emoji} ${m.name} 자폭!`, "good");
  m.stats.triggers++;
  for (const a of livingAdvs(s)) {
    if (keys.has(keyOf(a))) {
      const d = damageAdventurer(s, a, m.unit.atk, m, { type: "melee" });
      applyEffects(s, m, a, d);
    }
  }
  m.hp = 0;
  m.alive = false;
}

function updateMonster(s: BattleState, m: BattleUnit, dt: number) {
  if (!m.alive) return;

  for (const e of m.effects) if (e.kind === "regen") m.hp = Math.min(m.maxHp, m.hp + e.hpPerSecond * dt);

  // 위장 미믹: 1칸까지 접근하면 정체를 드러내고 기습
  if (m.hidden) {
    const near = livingAdvs(s)
      .filter((a) => dist(a, m) <= 1.5)
      .sort((a, b) => dist(a, m) - dist(b, m))[0];
    if (!near) return;
    m.hidden = false;
    m.checked = true;
    vfx(s, { kind: "banner", at: pt(m), text: "❗미믹 기습!", tone: "mimic" });
    log(s, `👅 미믹의 정체가 드러났다! ${near.emoji} ${near.name}을(를) 덮친다`, "legend");
    monsterAttack(s, m, near);
    m.targetId = near.id;
    return;
  }

  // 심연의 그림자 추적자: 가장 먼 적 뒤로 1회 순간이동
  if (m.teleportsLeft > 0) {
    const advs = livingAdvs(s);
    // 파티 전원이 입장한 뒤(혹은 입장한 인원이 접근해 올 때) 발동한다
    const allIn = s.advs.every((a) => a.spawned || !a.alive);
    if (advs.length && (allIn || advs.some((a) => dist(a, m) <= AIR_AGGRO_RANGE))) {
      const far = pickByPriority(advs, "farthest", m);
      if (far) {
        const dest = behindTile(s, far);
        m.x = dest.x;
        m.y = dest.y;
        m.teleportsLeft--;
        m.targetId = far.id;
        m.cd = 0;
        m.stats.special++;
        fx(s, dest.x, dest.y, "🌑", "boom");
        vfx(s, { kind: "explosion", at: { ...dest }, radius: 0.8, color: "#a855f7" });
        log(s, `🥷 ${m.name}이(가) ${far.emoji} ${far.name}의 뒤로 순간이동!`, "legend");
      }
    }
  }

  m.cd -= dt;
  m.retargetIn -= dt;
  let target = s.advs.find((a) => a.id === m.targetId && a.alive && a.spawned) ?? null;
  if (!target || m.retargetIn <= 0) {
    target = selectMonsterTarget(s, m);
    m.targetId = target?.id ?? null;
    m.retargetIn = RETARGET_INTERVAL;
  }

  // 공격속도 감소 오라
  for (const e of m.effects) {
    if (e.kind === "attackSpeedDown" && e.target === "backRow") {
      for (const a of livingAdvs(s)) {
        if (a.def.row === "back" && dist(a, m) <= AURA_RADIUS)
          a.status.atkDown = { amount: Math.max(a.status.atkDown?.amount ?? 0, e.amount), left: 0.2 };
      }
    }
  }

  if (!target) {
    if (!m.immobile && (Math.abs(m.x - m.home.x) > 0.05 || Math.abs(m.y - m.home.y) > 0.05)) monsterStep(s, m, m.home, dt);
    return;
  }

  const sd = m.effects.find((e) => e.kind === "selfDestruct");
  const range = m.unit.range ?? 1;
  const d = dist(target, m);
  if (sd && sd.kind === "selfDestruct") {
    if (d <= 1.45) selfDestruct(s, m, sd);
    else monsterStep(s, m, tileOf(target), dt);
    return;
  }

  if (d <= range + RANGE_SLACK) {
    if (m.cd <= 0) monsterAttack(s, m, target);
  } else if (!m.immobile) {
    monsterStep(s, m, m.form === "air" ? { x: target.x, y: target.y } : tileOf(target), dt);
  }
}

/* ================================================================== */
/* 모험가                                                               */
/* ================================================================== */

function tickStatuses(s: BattleState, a: BattleAdventurer, dt: number) {
  const st = a.status;
  const srcOf = (uid: string) => s.units.find((u) => u.uid === uid) ?? null;
  let dot = 0;
  if (st.burn) {
    const src = srcOf(st.burn.src);
    const srcType = src?.unit.damageType ?? "melee";
    dot += damageAdventurer(s, a, st.burn.dps * dt, src, {
      type: srcType,
      ignoreDefense: st.burn.ignoreDefense,
      silent: true,
    });
    st.burn.left -= dt;
    if (st.burn.left <= 0) st.burn = null;
  }
  if (a.alive && st.poison) {
    const src = srcOf(st.poison.src);
    dot += damageAdventurer(s, a, st.poison.dps * dt, src, {
      type: src?.unit.damageType ?? "melee",
      ignoreDefense: st.poison.ignoreDefense,
      silent: true,
    });
    st.poison.left -= dt;
    if (st.poison.left <= 0) st.poison = null;
  }
  for (const z of s.zones) {
    if (a.alive && z.tiles.has(keyOf(a))) dot += damageAdventurer(s, a, z.dps * dt, srcOf(z.src), { type: null, silent: true });
  }
  a.dotAcc += dot;
  if (a.dotAcc >= 6 || (a.dotAcc > 0 && !a.alive)) {
    fx(s, a.x, a.y, `-${Math.round(a.dotAcc)}`, "dot");
    a.dotAcc = 0;
  }
  st.stun = Math.max(0, st.stun - dt);
  st.root = Math.max(0, st.root - dt);
  for (const k of ["slow", "vulnerable", "armorBreak", "healReduction", "atkDown"] as const) {
    const v = st[k];
    if (v) {
      v.left -= dt;
      if (v.left <= 0) st[k] = null;
    }
  }
}

/** 부패의 성배 범위 안인지 */
function chaliceAt(s: BattleState, p: Point): BattleUnit | null {
  const k = tileKey(p.x, p.y);
  return s.units.find((u) => !u.disarmed && u.effects.some((e) => e.kind === "healInversion") && u.zoneKeys.has(k)) ?? null;
}

function clericHeal(s: BattleState, a: BattleAdventurer, dt: number) {
  const heal = a.def.heal;
  if (!heal) return;
  a.healCd -= dt;
  if (a.healCd > 0 || a.healsLeft <= 0) return;
  const target = livingAdvs(s)
    .filter((o) => o.hp / o.maxHp < HEAL_THRESHOLD && dist(o, a) <= HEAL_RANGE)
    .sort((x, y) => x.hp / x.maxHp - y.hp / y.maxHp)[0];
  if (!target) return;
  a.healsLeft--;
  a.healCd = heal.cooldown;
  a.actAt = s.time;
  const reduction = Math.min(0.9, (target.status.healReduction?.amount ?? 0) + (target.status.poison?.healReduction ?? 0));
  const amount = heal.amount * s.stageMult * (1 - reduction);
  const chalice = chaliceAt(s, tileOf(target));
  if (chalice) {
    const ratio = chalice.effects.find((e) => e.kind === "healInversion");
    const inv = amount * (ratio && ratio.kind === "healInversion" ? ratio.ratio : 1);
    chalice.stats.triggers++;
    chalice.stats.special += inv;
    damageAdventurer(s, target, inv, chalice, { type: null, ignoreDefense: true });
    log(s, `🏆 부패의 성배! 성직자의 치유가 ${Math.round(inv)} 피해로 반전 (마나 ${a.healsLeft}/${heal.maxCasts})`, "legend");
  } else {
    target.hp = Math.min(target.maxHp, target.hp + amount);
    fx(s, target.x, target.y, `+${Math.round(amount)}`, "heal");
    if (a.healsLeft === 0) log(s, `🙏 성직자의 마나가 바닥났다! (치유 ${heal.maxCasts}/${heal.maxCasts}회 사용)`, "good");
  }
}

function canHitAir(s: BattleState, a: BattleAdventurer, m: BattleUnit): boolean {
  if (a.def.damageType === "ranged") return true;
  // 무적 교착 방지: 후열 전멸 또는 해당 공중 몬스터의 어그로를 받은 경우 근접도 반격 가능
  return !backRowAlive(s) || s.time - (a.aggroBy[m.uid] ?? -99) <= AIR_AGGRO_MEMORY;
}

function advTargets(s: BattleState, a: BattleAdventurer): BattleUnit[] {
  return s.units.filter(
    (m) =>
      m.type === "monster" &&
      m.alive &&
      !m.hidden &&
      (m.form === "ground" || canHitAir(s, a, m)) &&
      dist(m, a) <= a.def.range + RANGE_SLACK,
  );
}

function advAttack(s: BattleState, a: BattleAdventurer, m: BattleUnit) {
  let dmg = a.def.atk;
  if (m.undead) {
    if (a.def.vsUndead) dmg *= clericAlive(s) ? (a.def.vsUndead.withLivingCleric ?? a.def.vsUndead.multiplier) : a.def.vsUndead.multiplier;
    else if (clericAlive(s)) {
      const bonus = s.advs.find((o) => o.alive && o.def.allyUndeadDamageBonus)?.def.allyUndeadDamageBonus ?? 0;
      dmg *= 1 + bonus;
    }
  }
  a.actAt = s.time;
  const nature = a.def.attackNature ?? "physical";
  if (a.def.damageType === "ranged")
    vfx(s, { kind: "projectile", from: pt(a), to: pt(m), color: nature === "holy" ? "#fde68a" : nature === "magic" ? "#c084fc" : "#94a3b8" });
  damageMonster(s, m, dmg, a, nature);

  // 마력 역류 오벨리스크: 범위 안 마법 시전자에게 반사 충격파
  if (nature === "magic" && a.alive) {
    for (const o of s.units) {
      if (o.disarmed || o.type !== "trap") continue;
      const e = o.effects.find((x) => x.kind === "magicReflect");
      if (!e || e.kind !== "magicReflect") continue;
      if (dist(o.home, a) <= e.radius + 0.01) {
        o.stats.triggers++;
        o.actAt = s.time;
        fx(s, a.x, a.y, "🗼", "boom");
        damageAdventurer(s, a, e.damage, o, { type: "ranged" });
        if (o.stats.triggers === 1) log(s, `🗼 마력 역류! ${a.emoji} ${a.name}의 마법이 ${e.damage} 충격파로 되돌아온다`, "legend");
        if (!a.alive) break;
      }
    }
  }
  a.attackCd = a.def.attackInterval ?? 1;
}

/** 미끼 후보: 패스파인더가 없을 때 시야 내 미확인 미끼 / 위장 미믹 */
function findLure(s: BattleState, a: BattleAdventurer): BattleUnit | null {
  if (a.def.ignoresDecoys || pathfinderAlive(s)) return null;
  let best: BattleUnit | null = null;
  let bestD = Infinity;
  for (const u of s.units) {
    if (!u.isDecoy || u.checked || u.used || u.disarmed) continue;
    if (u.type === "monster" && (!u.alive || !u.hidden)) continue;
    if (a.visitedDecoys.includes(u.uid)) continue;
    const d = dist(u.home, a);
    if (d <= u.lureSight + 0.01 && d < bestD) {
      best = u;
      bestD = d;
    }
  }
  return best;
}

function nearestWalkable(s: BattleState, p: { x: number; y: number }): Point {
  const r = tileOf(p);
  if (walkableAt(s.stage, r.x, r.y)) return r;
  let best = r;
  let bd = Infinity;
  for (let dy = -2; dy <= 2; dy++)
    for (let dx = -2; dx <= 2; dx++) {
      const x = r.x + dx;
      const y = r.y + dy;
      if (!walkableAt(s.stage, x, y)) continue;
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < bd) {
        bd = d;
        best = { x, y };
      }
    }
  return best;
}

function finishInvestigate(s: BattleState, a: BattleAdventurer, decoy: BattleUnit | undefined) {
  if (decoy && !decoy.checked) {
    decoy.checked = true;
    decoy.used = true;
    log(s, `🔍 ${a.emoji} ${a.name}: "가짜잖아!" — 원래 경로로 복귀`, "info");
  }
  if (decoy) a.visitedDecoys.push(decoy.uid);
  a.investigate = null;
  a.luredTo = null;
  a.mode = "march";
  a.path = [];
  a.repathIn = 0;
}

function arriveAtDecoy(s: BattleState, a: BattleAdventurer, d: BattleUnit) {
  d.stats.triggers++;
  d.actAt = s.time;
  if (d.explosive) {
    const area = d.unit.area ?? { kind: "square", size: 2 };
    const tiles = areaTiles(s.stage, area, d.home, d.facing, false);
    const keys = new Set(tiles.map((t) => tileKey(t.x, t.y)));
    fx(s, d.x, d.y, "💥", "boom");
    vfx(s, { kind: "explosion", at: pt(d.home), radius: areaRadius(area), color: "#f97316" });
    log(s, `💥 폭발 보물상자! ${a.emoji} ${a.name} 일행이 폭발에 휘말렸다`, "good");
    for (const o of livingAdvs(s)) {
      if (!keys.has(keyOf(o))) continue;
      const dealt = damageAdventurer(s, o, d.unit.atk, d, { type: "melee" });
      applyEffects(s, d, o, dealt);
    }
    finishInvestigate(s, a, d);
    return;
  }
  applyEffects(s, d, a, 0);
  a.mode = "investigate";
  a.investigate = { uid: d.uid, left: d.lureDelay, total: d.lureDelay };
  if (d.lureDelay <= 0) finishInvestigate(s, a, d);
}

function computeAdvPath(s: BattleState, a: BattleAdventurer, dest: Point): Point[] {
  const cur = tileOf(a);
  const destKey = tileKey(dest.x, dest.y);
  const all = new Set<number>();
  const immobile = new Set<number>();
  for (const m of s.units) {
    if (m.type !== "monster" || m.form !== "ground" || !m.alive || m.hidden) continue;
    const k = keyOf(m);
    if (k === destKey) continue;
    all.add(k);
    if (m.immobile) immobile.add(k);
  }
  const p = findPath(s.stage, cur, dest, all) ?? findPath(s.stage, cur, dest, immobile) ?? findPath(s.stage, cur, dest);
  return (p ?? []).slice(1);
}

function updateAdventurer(s: BattleState, a: BattleAdventurer, dt: number) {
  if (!a.spawned || !a.alive) return;
  const st = a.status;
  if (st.stun > 0) return;

  clericHeal(s, a, dt);

  // 공격 (둔화·공속 감소 반영)
  const rate = Math.max(0.2, (1 - (st.slow?.atk ?? 0)) * (1 - (st.atkDown?.amount ?? 0)));
  a.attackCd -= dt * rate;
  const targets = a.def.attackInterval !== null ? advTargets(s, a) : [];
  const engaged = targets.length > 0 && a.mode !== "disarm" && a.mode !== "investigate";
  if (engaged && a.attackCd <= 0) {
    const grounds = targets.filter((m) => m.form === "ground");
    const pool = a.def.damageType === "melee" && grounds.length ? grounds : targets;
    const target = [...pool].sort((x, y) => dist(x, a) - dist(y, a))[0];
    advAttack(s, a, target);
    if (!a.alive) return;
  }

  // 도적 해제 진행
  if (a.disarm) {
    a.mode = "disarm";
    const trap = s.units.find((u) => u.uid === a.disarm!.uid);
    a.disarm.left -= dt;
    if (!trap || trap.used || trap.disarmed) {
      a.disarm = null;
      a.mode = "march";
    } else if (a.disarm.left <= 0) {
      trap.disarmed = true;
      trap.hidden = false;
      trap.stats.disarmed = true;
      trap.stats.disarmedBy = a.name;
      fx(s, trap.x, trap.y, "🔧", "info");
      log(s, `🔧 ${a.emoji} 도적이 ${tierShort(trap.tier)} ${trap.emoji} ${trap.name} 해제 완료`, "bad");
      a.disarm = null;
      a.mode = "march";
    }
    return;
  }

  // 미끼 조사 (3초 지연)
  if (a.investigate) {
    const decoy = s.units.find((u) => u.uid === a.investigate!.uid);
    a.investigate.left -= dt;
    if (!decoy || decoy.checked || a.investigate.left <= 0) finishInvestigate(s, a, decoy);
    return;
  }

  if (engaged) {
    a.mode = "fight";
    return;
  }
  if (st.root > 0) return;

  /* ---------- 목적지 결정 ---------- */
  let dest: Point = s.chest;
  let destKey = "chest";
  let mode: AdvMode = "march";
  let lure: BattleUnit | null = null;

  // 근접: 공중 몬스터 반격 이동 (무적 교착 방지)
  if (a.def.damageType === "melee") {
    const air = s.units
      .filter((m) => m.type === "monster" && m.form === "air" && m.alive && !m.hidden && canHitAir(s, a, m))
      .filter((m) => dist(m, a) <= AIR_CHASE_RANGE)
      .sort((x, y) => dist(x, a) - dist(y, a))[0];
    if (air) {
      dest = nearestWalkable(s, air);
      destKey = `air:${air.uid}:${dest.x},${dest.y}`;
      mode = "chase";
    }
  }
  if (mode === "march") {
    const current = a.luredTo ? s.units.find((u) => u.uid === a.luredTo) : undefined;
    lure = current && !current.checked && !current.used && (current.type === "trap" || current.hidden) && !pathfinderAlive(s) ? current : findLure(s, a);
    if (lure) {
      if (a.luredTo !== lure.uid) {
        a.luredTo = lure.uid;
        log(s, `👀 ${a.emoji} ${a.name}이(가) ${lure.type === "monster" ? "수상한 보물상자" : `${lure.emoji} ${lure.name}`}에 유인되었다`, "good");
      }
      dest = lure.home;
      destKey = `decoy:${lure.uid}`;
      mode = "lured";
    } else a.luredTo = null;
  }
  a.mode = mode;

  a.repathIn -= dt;
  if (a.destKey !== destKey || a.repathIn <= 0 || !a.path.length) {
    a.destKey = destKey;
    a.path = computeAdvPath(s, a, dest);
    a.repathIn = REPATH_INTERVAL;
  }

  const cur = tileOf(a);
  if (lure && cur.x === lure.home.x && cur.y === lure.home.y && lure.type === "trap") {
    arriveAtDecoy(s, a, lure);
    return;
  }
  const next = a.path[0];
  if (!next) return;

  // 지상 몬스터가 다음 칸을 막고 있으면 정지
  const nextKey = tileKey(next.x, next.y);
  if (s.units.some((m) => m.type === "monster" && m.form === "ground" && m.alive && !m.hidden && keyOf(m) === nextKey)) return;

  // 도적 선감지: 진행 방향 앞 1칸
  if (a.def.disarm && (a.x !== next.x || a.y !== next.y)) {
    for (const trap of trapsAhead(s, next)) {
      if (a.inspected.includes(trap.uid)) continue;
      a.inspected.push(trap.uid);
      const t = disarmTimeFor(s, trap, a.def);
      if (t !== null) {
        a.disarm = { uid: trap.uid, left: t, total: t };
        a.mode = "disarm";
        trap.hidden = false;
        log(s, `🗡️ 도적이 ${tierShort(trap.tier)} ${trap.emoji} ${trap.name} 감지 — 해제 시작 (${t.toFixed(1)}초)`, "bad");
        return;
      }
      log(
        s,
        `🛡️ 도적이 ${trap.emoji} ${trap.name}을(를) 감지했지만 해제 불가 (${isShielded(s, trap) ? "사신상 보호막" : tierShort(trap.tier)})`,
        "good",
      );
    }
  }

  // 해제 중인 함정 칸으로는 다른 모험가가 들어가지 않고 기다린다
  const holding = s.advs.some((o) => {
    if (o === a || !o.disarm || !o.alive) return false;
    const t = s.units.find((u) => u.uid === o.disarm!.uid);
    return !!t && t.form !== "wall" && t.home.x === next.x && t.home.y === next.y;
  });
  if (holding) return;

  const speed = ADV_SPEED * (1 - (st.slow?.move ?? 0));
  if (moveToward(a, next.x, next.y, speed * dt)) a.path.shift();
}

/* ================================================================== */
/* 메인 루프                                                            */
/* ================================================================== */

export function stepBattle(s: BattleState): BattleState {
  if (s.result) return s;
  const dt = TICK_SEC;
  s.time += dt;

  for (const a of s.advs) {
    if (!a.spawned && a.alive && s.time >= a.spawnAt) {
      a.spawned = true;
      a.mode = "march";
      a.x = s.entry.x;
      a.y = s.entry.y;
      log(s, `🚪 ${a.emoji} ${a.name} 입장 (HP ${a.maxHp})`, "info");
    }
  }

  for (const a of s.advs) if (a.spawned && a.alive) tickStatuses(s, a, dt);
  for (const z of s.zones) z.left -= dt;
  s.zones = s.zones.filter((z) => z.left > 0);

  for (const u of s.units) {
    if (u.type === "trap") updateTrap(s, u, dt);
    else updateMonster(s, u, dt);
  }
  for (const a of s.advs) updateAdventurer(s, a, dt);

  s.fx = s.fx.filter((f) => s.time - f.born < FX_LIFE);
  s.vfx = s.vfx.filter((v) => s.time - v.born < VFX_LIFE[v.kind]);

  // 승패 판정
  const thief = livingAdvs(s).find((a) => keyOf(a) === tileKey(s.chest.x, s.chest.y));
  if (thief) {
    s.result = "defeat";
    s.resultReason = `${thief.emoji} ${thief.name}이(가) 보물상자에 도달했습니다!`;
    log(s, `💰 ${s.resultReason}`, "bad");
  } else if (s.advs.every((a) => !a.alive)) {
    s.result = "victory";
    s.resultReason = "침입한 모험가를 전원 처치했습니다!";
    log(s, `🏆 ${s.resultReason}`, "legend");
  } else if (s.time >= BATTLE_TIME_LIMIT) {
    s.result = "defeat";
    s.resultReason = `제한 시간 ${BATTLE_TIME_LIMIT}초 초과 — 교착 방지 규칙에 따라 패배 처리됩니다.`;
    log(s, `⏱️ ${s.resultReason}`, "bad");
  }
  return s;
}

/* ================================================================== */
/* 통계                                                                 */
/* ================================================================== */

export interface UnitReportRow {
  uid: string;
  name: string;
  emoji: string;
  tier: UnitTier;
  type: "trap" | "monster";
  form: UnitForm;
  alive: boolean;
  stats: UnitBattleStats;
}

export function unitReport(s: BattleState): UnitReportRow[] {
  return s.units
    .map((u) => ({
      uid: u.uid,
      name: u.name,
      emoji: u.emoji,
      tier: u.tier,
      type: u.type,
      form: u.form,
      alive: u.type === "trap" ? !u.disarmed : u.alive,
      stats: u.stats,
    }))
    .sort((a, b) => b.stats.damage - a.stats.damage);
}

export function totalDamage(s: BattleState): number {
  return s.units.reduce((sum, u) => sum + u.stats.damage, 0);
}
