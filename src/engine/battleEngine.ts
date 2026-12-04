/**
 * 실시간 범위 전투 엔진 (BATTLE)
 * 기준 문서: docs/SPEC_V3.md §2.6(기믹), §4(전투 규칙), §5(마력 경제), §6(몬스터), §7(군주), §8(함정), §9(모험가), §10(군주 스킬)
 *
 * - DOM 비의존 순수 시뮬레이션 + requestAnimationFrame 고정 타임스텝 루프(createBattleLoop).
 * - 좌표는 가상 좌표계(360 x 640) 픽셀, 시간은 초. 판정은 모두 반경(R) 기반 — 타일 없음.
 * - DEPLOY 의 Placement 를 그대로 받아 전투 개체로 변환한다 (Canvas 유지 심리스 전환).
 * - 전투 중에도 마력·지휘력 안에서 언제든 소환(summon)·회수(recall)할 수 있다.
 *
 * 저지 규칙: blocksGround 가 true 인 지상 유닛만 지상 모험가를 멈춘다. 공중 유닛은 절대 저지하지 못한다.
 */

import {
  ADVENTURERS,
  ALLY_BOSSES,
  BASE_CRIT_CHANCE,
  BASE_CRIT_MULTIPLIER,
  CORE_LEAK_DAMAGE,
  DUNGEON_CORE_HP,
  EARLY_CALL_MANA_PER_SEC,
  KILL_MANA,
  LORD_RESPAWN_SEC,
  BATTLE_TEMPO,
  MAX_MANA,
  MONSTERS,
  RECALL_REFUND_RATIO,
  WAVE_CLEARED_GAP_SEC,
  WAVE_GAP_SEC,
  STATUS_EFFECTS,
  TRAPS,
  adventurerStatsAt,
  atkDotDps,
  bleedDps,
  branchDef,
  lordStatsAt,
  monsterDisplayName,
  monsterStatsAt,
  summonCost,
  trapStatsAt,
  type SummonCost,
} from "../data/balance";
import { emptyBattleStats, type BattleStats } from "../data/missions";
import { isOnFloor } from "../data/maps";
import { RELIC_FX } from "../data/relics";
import {
  CHAIN_DECAY,
  CHAIN_JUMP_RANGE,
  CHAIN_MAX_TARGETS,
  ENTANGLE_ROOT_SEC,
  FROST_SLOW_SEC,
  LORD_LV10_COOLDOWN,
  LORD_LV20_POWER,
  METEOR_DELAY_SEC,
  ROAR_ATK_BONUS,
  ROAR_SEC,
  SKILLS,
  TORNADO_PUSH_PER_SEC,
  TORNADO_SEC,
} from "../data/skills";
import { createRng } from "../data/stages";
import { HASTE_MULTIPLIER, TRAIT_TURRET_BONUS, traitShort } from "../data/waveTraits";
import { add, distance, distanceToSegment, normalize, scale, segmentsIntersect, sub } from "../lib/geometry";
import type {
  Ability,
  ActiveStatus,
  AdventurerId,
  AllyBossId,
  AttackShape,
  BranchChoice,
  DamageNature,
  GimmickId,
  MapDef,
  MonsterId,
  Radii,
  RelicId,
  SkillId,
  StageDef,
  StatusEffectId,
  TargetPriority,
  TrapId,
  Vec2,
  WaveTrait,
} from "../types/game";
import { CORE_RADIUS, clampToFloor, crusherHitBox, specOf, type PlaceableRef, type Placement, type ResolvedMode } from "./placement";

/* ------------------------------------------------------------------ */
/* 엔진 상수                                                            */
/* ------------------------------------------------------------------ */

/** 고정 시뮬레이션 스텝 (초) */
export const FIXED_DT = 1 / 60;
/** 한 프레임에 반영할 최대 실시간 (탭 전환·렉 스파이크 클램핑) */
export const MAX_FRAME_DT = 0.1;
/** 개체별 좌우 경로 오프셋 (±px) */
export const LANE_OFFSET = 15;
/** 저지 접촉 여유 (px) */
const BLOCK_SLACK = 6;
/** 원거리 판정 기준 사거리 — 이 이상이면 사거리 안 대상이 있을 때 멈춰서 공격 */
const RANGED_THRESHOLD = 60;
/** 이동형 아군의 추격 한계 = 배치 지점에서 detect + LEASH_EXTRA */
const LEASH_EXTRA = 40;
/** 뱀파이어 후방 탐색 배율 (detect x) */
const BACKLINE_REACH = 1.5;
/** 매복 유닛이 대상이 없을 때 은신으로 복귀하기까지 (초) */
const AMBUSH_RETURN_SEC = 2.5;
/** 도약 시간 (초) */
const LEAP_SEC = 0.32;
/** 펜리르 고속 도약 쿨타임 (초) */
const FENRIR_LEAP_COOLDOWN = 4;
const FX_CAP = 260;
/** 어둠 기믹 원거리 사거리 배율 */
const DARK_RANGE_MULT = 0.75;
/** 기믹 수치 (SPEC §2.6) */
const WELL_RADIUS = 55;
const LAVA_RADIUS = 46;
const LAVA_INTERVAL = 8;
const LAVA_WARN = 1;
const ROCK_RADIUS = 40;
const ROCK_INTERVAL = 10;
const ROCK_WARN = 1.2;

/* ------------------------------------------------------------------ */
/* 타입                                                                 */
/* ------------------------------------------------------------------ */

export type Side = "ALLY" | "ENEMY";
export type UnitKind = "MONSTER" | "BOSS" | "SUMMON" | "TURRET" | "ADVENTURER";
export type UnitState = "IDLE" | "HIDDEN" | "LEAP" | "ENGAGE" | "RETURN" | "MARCH";

export interface LeapState {
  from: Vec2;
  to: Vec2;
  t: number;
  dur: number;
  /** 착지 후 공중 상태 */
  landAir: boolean;
  /** 착지 후 상태 */
  then: UnitState;
}

export interface SummonSlot {
  unitId: MonsterId;
  aliveId: number | null;
  timer: number;
}

export interface BattleUnit {
  id: number;
  side: Side;
  kind: UnitKind;
  defId: MonsterId | AllyBossId | AdventurerId | TrapId;
  /** 렌더용 배치 참조 (모험가는 null) */
  ref: PlaceableRef | null;
  /** 배치(Placement.uid) 출신 개체 — 소환수·모험가는 null */
  placementUid: string | null;
  name: string;
  pos: Vec2;
  prevPos: Vec2;
  home: Vec2;
  rotation: number;
  mode: ResolvedMode;
  /** 현재 공중 여부 (뱀파이어는 급강하 시 지상으로 내려온다) */
  air: boolean;
  blocksGround: boolean;
  canHitAir: boolean;
  immobile: boolean;
  maxHp: number;
  hp: number;
  atk: number;
  aspd: number;
  moveSpeed: number;
  radii: Radii;
  nature: DamageNature;
  shape: AttackShape;
  priority: TargetPriority;
  abilities: Ability[];
  /** 출혈 보스 상한 적용 대상 (아군 챕터 보스 / 10층 보스 모험가) */
  isBoss: boolean;
  isBackline: boolean;
  isHealer: boolean;
  isHero: boolean;
  spriteScale: number;
  statuses: ActiveStatus[];
  shield: number;
  attackCd: number;
  hitCount: number;
  targetId: number | null;
  facing: number;
  state: UnitState;
  /** 대상 없이 보낸 시간 (매복 복귀용) */
  idleTime: number;
  leap: LeapState | null;
  leapCd: number;
  undyingCharges: number;
  undyingUntil: number;
  /** 주기 능력 타이머 (보호막 / 정화) */
  periodic: number;
  summonSlots: SummonSlot[];
  ownerId: number | null;
  /* 모험가 경로 */
  route: Vec2[];
  wp: number;
  laneOffset: number;
  waveIndex: number;
  blockerId: number | null;
  alive: boolean;
  leaked: boolean;
  hitFlash: number;
  attackAnim: number;
  /** 상태이상/장판 피해 누적 (플로팅 텍스트 묶음 표시용, 색상별) */
  dotAcc: Partial<Record<"BLEED" | "POISON" | "BURN", number>>;
  dotTextCd: number;
  /** 함정 지속 피해 (화염 방사 잔불 · 인계철선 화상 · 독가스 중독) — 함정 종류별 1개, 중첩 없음 */
  lingerDots: LingerDot[];
  /** 치명타 확률 / 배율 (SPEC §4.2.1) */
  critChance: number;
  critMult: number;
  /** 웨이브 특성 (모험가) */
  trait: WaveTrait | null;
  /** 지속 스킬(토네이도) 피해 누적 — 묶음 표시용 */
  skillAcc: number;
  /** 사냥의 포효 공격력 강화 종료 시각 */
  atkBuffUntil: number;
  /** 피해 집계 키 고정값 (군주는 부활해도 같은 기록) */
  recordKey?: string;
  /** 소환 연출 시작 시각 */
  spawnedAt: number;
}

export interface LingerDot {
  /** 함정 종류 (같은 종류끼리는 갱신, 다른 종류끼리는 별도) */
  key: string;
  status: "BURN" | "POISON";
  dps: number;
  remaining: number;
  /** 남은 보류 시간 — 공격이 계속 닿는 동안 갱신, 0 이 되면 피해 시작 */
  hold: number;
  srcKey: string;
}

export interface BattleTrap {
  id: number;
  defId: TrapId;
  ref: PlaceableRef;
  placementUid: string | null;
  pos: Vec2;
  rotation: number;
  mode: ResolvedMode;
  spanEnd?: Vec2;
  atk: number;
  alive: boolean;
  /** 압착 벽면 직사각 영역 */
  box?: Vec2[];
  /** 매복형 여부 (지연 발동 · 감지 · 재조립 대상) */
  ambush: boolean;
  /** 폭발 반경 (유물 보정 포함) */
  aoe: number;
  /** 발동 지연 (초) */
  delay: number;
  /** 밟혀서 점화된 시각 (지연 대기 중) */
  armedAt: number | null;
  /** 함정 감지 특성 모험가에게 발각됨 (렌더 표시) */
  spotted: boolean;
  /** 재조립 톱니로 재설치됨 (지휘력 미사용) */
  free?: boolean;
}

export interface GroundZone {
  id: number;
  pos: Vec2;
  radius: number;
  status: StatusEffectId;
  dps: number;
  remaining: number;
  duration: number;
  color: string;
  /** 피해 집계 키 */
  srcKey?: string;
}

export type BattleFx =
  | { kind: "TEXT"; pos: Vec2; text: string; color: string; t0: number; life: number; big?: boolean; small?: boolean }
  | { kind: "RING"; pos: Vec2; r: number; color: string; t0: number; life: number; fill?: boolean }
  | { kind: "BOLT"; from: Vec2; to: Vec2; color: string; t0: number; life: number; width: number }
  | { kind: "BEAM"; from: Vec2; to: Vec2; color: string; t0: number; life: number; width: number }
  | { kind: "CONE"; pos: Vec2; angle: number; half: number; len: number; color: string; t0: number; life: number }
  | { kind: "SLASH"; pos: Vec2; angle: number; r: number; color: string; t0: number; life: number }
  | { kind: "POLY"; points: Vec2[]; color: string; t0: number; life: number }
  /** 투사체 (화살·마법구·화염구·독침·성광) */
  | { kind: "PROJ"; from: Vec2; to: Vec2; style: ProjStyle; color: string; t0: number; life: number; width: number }
  /** 폭발: 섬광 + 충격파 + 파편 */
  | { kind: "BLAST"; pos: Vec2; r: number; color: string; t0: number; life: number; seed: number }
  /** 벼락: 하늘에서 내려꽂히는 지그재그 번개 */
  | { kind: "LIGHTNING"; from: Vec2; to: Vec2; color: string; t0: number; life: number; seed: number }
  /** 압착 벽면 돌출: 벽에서 통로 방향으로 석판이 튀어나왔다 들어간다 */
  | { kind: "CRUSH"; base: Vec2; angle: number; depth: number; halfWidth: number; t0: number; life: number }
  /** 가시 바닥: 바닥에서 가시가 솟구친다 */
  | { kind: "SPIKES"; pos: Vec2; r: number; t0: number; life: number; seed: number }
  /** 피해 숫자 (자릿수별 색 · 최대 HP 대비 크기 · 치명타 연출) */
  | { kind: "DMG"; pos: Vec2; text: string; color: string; t0: number; life: number; scale: number; crit: boolean }
  /** 스킬 조준 경고 원 */
  | { kind: "WARN"; pos: Vec2; r: number; color: string; t0: number; life: number };

export type ProjStyle = "ARROW" | "ORB" | "FIRE" | "POISON" | "HOLY";

/** 엔진 → UI 사운드 큐 (UI 가 매 프레임 비운다) */
export type SoundCue =
  | "HIT"
  | "SLASH"
  | "ARROW"
  | "MAGIC"
  | "FIRE"
  | "EXPLOSION"
  | "LIGHTNING"
  | "LASER"
  | "CRUSH"
  | "POISON"
  | "HEAL"
  | "KILL"
  | "CORE"
  | "ROAR";

/** 피해량 MVP 집계 (아군 유닛·보스·함정 단위, 사망 후에도 유지) */
export interface DamageRecord {
  key: string;
  ref: PlaceableRef;
  name: string;
  dealt: number;
  kills: number;
}

/** 피해 숫자 색 — 자릿수(단위)마다 바뀐다: 1 흰색 · 10 하늘 · 100 초록 · 1000 주황 · 10000+ 보라 */
export const DIGIT_COLORS = ["#ffffff", "#7dd3fc", "#86efac", "#fdba74", "#d8b4fe"] as const;

export function digitColor(v: number): string {
  const digits = Math.max(1, Math.floor(Math.log10(Math.max(1, v))) + 1);
  return DIGIT_COLORS[Math.min(DIGIT_COLORS.length - 1, digits - 1)];
}

/** 연출 전용 난수 (전투 판정 난수와 분리) */
let fxSeed = 1;
function fxJitter(): number {
  fxSeed = (fxSeed * 16807) % 2147483647;
  return fxSeed / 2147483647;
}

/** 텍스트 색 — 일반 흰색 / 치명 노랑 / 출혈 빨강 / 독 초록 / 화상 주황 / 회복 연두 */
export const DMG_COLOR = {
  NORMAL: "#ffffff",
  ALLY_HURT: "#fecaca",
  CRIT: "#fde047",
  BLEED: "#ef4444",
  POISON: "#22c55e",
  BURN: "#fb923c",
  HEAL: "#a3e635",
} as const;

/** 피격 화이트 플래시 (초) */
export const HIT_FLASH_SEC = 0.08;

export type BattleOutcome = "VICTORY" | "DEFEAT";

/** 군주 (SPEC §7) */
export interface LordState {
  defId: AllyBossId;
  level: number;
  /** 살아 있는 군주 개체 id (쓰러져 있으면 null) */
  unitId: number | null;
  respawnAt: number | null;
  /** 코어 앞 등장 지점 */
  spawnPoint: Vec2;
  /** 집결 지점 (탭으로 지정) */
  rally: Vec2;
  /** 이동 중 남은 경로점 */
  path: Vec2[];
  skills: LordSkillState[];
}

export interface LordSkillState {
  id: SkillId;
  /** 실제 재사용 대기 (Lv.10 · 마나 결정 반영) */
  cooldown: number;
  /** 남은 대기 (0 = 사용 가능) */
  remaining: number;
}

export interface GimmickStrike {
  kind: "LAVA" | "ROCK";
  pos: Vec2;
  r: number;
  at: number;
  t0: number;
}

export interface GimmickState {
  kind: GimmickId;
  well?: { pos: Vec2; r: number };
  vents: Vec2[];
  nextLava: number;
  nextRock: number;
  strikes: GimmickStrike[];
}

/** 엔진 → UI 이벤트 (UI 가 매 프레임 비운다) */
export type BattleEvent =
  | { kind: "WARN"; title: string; sub: string; boss: boolean }
  /** 코어 통과 — 누가 통과했고 코어 피해가 얼마인지 (SPEC §4.2.3 원인 표시) */
  | { kind: "CORE_HIT"; sealed: boolean; name: string; damage: number; hero: boolean }
  | { kind: "TRAIT"; text: string }
  | { kind: "WAVE"; wave: number; early: boolean; bonus: number }
  | { kind: "LORD_DOWN" }
  | { kind: "LORD_UP" };

/** 진행 중인 스킬 효과 (지연 낙하 · 지속 회오리) */
export interface ActiveSkill {
  id: SkillId;
  pos: Vec2;
  /** 메테오: 낙하 시각 / 토네이도: 종료 시각 */
  at: number;
  t0: number;
}

interface SpawnEntry {
  time: number;
  adventurerId: AdventurerId;
  spawnId: string;
  isBoss: boolean;
  wave: number;
}

export interface BattleState {
  map: MapDef;
  stage: StageDef;
  time: number;
  units: BattleUnit[];
  traps: BattleTrap[];
  zones: GroundZone[];
  fx: BattleFx[];
  coreHp: number;
  coreMaxHp: number;
  coreHitAt: number;
  spawnQueue: SpawnEntry[];
  /** 웨이브별 출현 목록 (time = 웨이브 시작 기준 상대 초) */
  waveEntries: SpawnEntry[][];
  /** 웨이브 시작 시각 (아직 시작 안 한 웨이브는 Infinity) */
  waveStarts: number[];
  waveTotals: number[];
  waveResolved: number[];
  /** 웨이브별 코어 통과 수 (보상: 통과 0 + 전원 처리된 웨이브만 쌓인다) */
  waveLeaks: number[];
  totalWaves: number;
  /** 마지막으로 시작한 웨이브 (0-base, 시작 전 -1) */
  activeWave: number;
  /** 다음 웨이브 자동 시작 시각 (마지막 웨이브면 null) */
  nextWaveAt: number | null;
  /** 중간 소환에 쓰는 레벨 정보 */
  levels: Pick<BattleInput, "unitLevels" | "unitBranches" | "trapLevels">;
  /* 마력 경제 (SPEC §5) */
  mana: number;
  manaRegen: number;
  commandCap: number;
  factor: number;
  /** placementUid → 소환 비용 */
  costs: Record<string, SummonCost>;
  lord: LordState | null;
  gimmick: GimmickState | null;
  stats: BattleStats;
  kills: number;
  leaks: number;
  outcome: BattleOutcome | null;
  rng: () => number;
  nextId: number;
  /** 피해량 집계 (key = u{id} / t{id}) */
  records: Record<string, DamageRecord>;
  /** UI 가 소비하는 사운드 큐 */
  sounds: SoundCue[];
  /** 화면 흔들림: 진폭(px) · 종료 시각 · 지속 */
  shake: { amp: number; until: number; dur: number };
  /** 착용 유물 */
  relics: ReadonlySet<RelicId>;
  activeSkills: ActiveSkill[];
  /** UI 이벤트 큐 */
  events: BattleEvent[];
  /** 영웅·보스 처치 정지 연출 남은 실시간 (초) */
  hitStop: number;
  lastHitStopAt: number;
  /** 연출 옵션 (끄면 정지 연출 없음) */
  screenFx: boolean;
  /** 수호 봉인 사용 여부 */
  sealUsed: boolean;
}

export interface BattleInput {
  map: MapDef;
  stage: StageDef;
  placements: readonly Placement[];
  unitLevels: Partial<Record<MonsterId, number>>;
  unitBranches?: Partial<Record<MonsterId, BranchChoice>>;
  trapLevels: Partial<Record<TrapId, number>>;
  /** 덱의 군주 (없으면 군주 없이 진행 — 검증용) */
  lord?: { id: AllyBossId; level: number };
  seed?: number;
  /** 착용 유물 (최대 2) */
  relics?: readonly RelicId[];
  /** 화면 연출 (정지 연출) */
  screenFx?: boolean;
}

/* ------------------------------------------------------------------ */
/* 생성                                                                 */
/* ------------------------------------------------------------------ */

function baseUnit(id: number, side: Side, kind: UnitKind): Omit<BattleUnit, "defId" | "ref" | "name" | "pos" | "maxHp" | "atk" | "aspd" | "moveSpeed" | "radii" | "nature" | "shape" | "priority" | "abilities"> {
  return {
    id,
    side,
    kind,
    prevPos: { x: 0, y: 0 },
    home: { x: 0, y: 0 },
    placementUid: null,
    rotation: 0,
    mode: "FLOOR",
    air: false,
    blocksGround: false,
    canHitAir: false,
    immobile: false,
    hp: 0,
    isBoss: false,
    isBackline: false,
    isHealer: false,
    isHero: false,
    spriteScale: 1,
    statuses: [],
    shield: 0,
    attackCd: 0.3,
    hitCount: 0,
    targetId: null,
    facing: Math.PI / 2,
    state: "IDLE",
    idleTime: 0,
    leap: null,
    leapCd: 0,
    undyingCharges: 0,
    undyingUntil: -1,
    periodic: 0,
    summonSlots: [],
    ownerId: null,
    route: [],
    wp: 0,
    laneOffset: 0,
    waveIndex: -1,
    blockerId: null,
    alive: true,
    leaked: false,
    hitFlash: 0,
    attackAnim: 0,
    dotAcc: {},
    dotTextCd: 0,
    lingerDots: [],
    critChance: BASE_CRIT_CHANCE,
    critMult: BASE_CRIT_MULTIPLIER,
    trait: null,
    skillAcc: 0,
    atkBuffUntil: -1,
    spawnedAt: -10,
  };
}

/** 어둠 기믹: 원거리(사거리 60 이상) 개체의 감지·사거리 -25% */
function darkRadii(s: BattleState, r: Radii): Radii {
  if (s.stage.gimmick !== "DARK" || r.attack < RANGED_THRESHOLD) return r;
  return { ...r, detect: r.detect * DARK_RANGE_MULT, attack: r.attack * DARK_RANGE_MULT };
}

/** 아군 치명타 (유물: 사냥꾼의 핏빛 조준경) */
function allyCrit(s: BattleState, u: BattleUnit): BattleUnit {
  if (s.relics.has("hunter-scope")) {
    u.critChance += RELIC_FX.critChance;
    u.critMult += RELIC_FX.critDamage;
  }
  return u;
}

function finishUnit(u: BattleUnit): BattleUnit {
  u.hp = u.maxHp;
  u.prevPos = { ...u.pos };
  u.home = { ...u.pos };
  for (const a of u.abilities) if (a.kind === "UNDYING") u.undyingCharges += a.charges;
  return u;
}

function makeMonster(s: BattleState, id: MonsterId, lv: number, branch: BranchChoice | undefined, p: { position: Vec2; rotation: number; mode: ResolvedMode }, kind: UnitKind = "MONSTER"): BattleUnit {
  const d = MONSTERS[id];
  const st = monsterStatsAt(id, lv, branch);
  // 정예 Lv.10 고유 각성 · 진화 분기 추가 능력
  const abilities = [
    ...d.abilities,
    ...(d.awakening && lv >= d.awakening.level ? d.awakening.abilities : []),
    ...(branchDef(id, branch)?.abilities ?? []),
  ];
  const u: BattleUnit = {
    ...baseUnit(s.nextId++, "ALLY", kind),
    defId: id,
    ref: { kind: "MONSTER", id },
    name: monsterDisplayName(id, branch),
    pos: { ...p.position },
    rotation: p.rotation,
    mode: p.mode,
    air: p.mode === "AIR",
    blocksGround: d.blocksGround && p.mode !== "AIR",
    canHitAir: d.canHitAir,
    maxHp: st.hp,
    atk: st.atk,
    aspd: st.aspd,
    moveSpeed: st.moveSpeed,
    radii: darkRadii(s, d.radii),
    nature: d.damageNature,
    shape: d.attackShape,
    priority: d.targetPriority,
    abilities,
    spawnedAt: s.time,
  };
  // 유물: 골렘의 심장석(지상 HP) · 박쥐 날개 망토(공중 속도) · 군단의 맹약(HP·ATK)
  if (s.relics.has("golem-heartstone") && p.mode !== "AIR") u.maxHp *= 1 + RELIC_FX.groundHp;
  if (s.relics.has("bat-cloak") && p.mode === "AIR") {
    u.aspd *= 1 + RELIC_FX.airSpeed;
    u.moveSpeed *= 1 + RELIC_FX.airSpeed;
  }
  if (s.relics.has("legion-pact")) {
    u.maxHp *= 1 + RELIC_FX.legion;
    u.atk *= 1 + RELIC_FX.legion;
  }
  allyCrit(s, u);
  if (has(u, "AMBUSH_LEAP")) u.state = "HIDDEN";
  const summon = ability(u, "SUMMON");
  if (summon) {
    for (const m of summon.maxAlive) for (let i = 0; i < m.count; i++) u.summonSlots.push({ unitId: m.unitId, aliveId: null, timer: 0 });
  }
  return finishUnit(u);
}

function makeLord(s: BattleState, lord: LordState): BattleUnit {
  const d = ALLY_BOSSES[lord.defId];
  const st = lordStatsAt(lord.defId, lord.level);
  // 유물: 군주의 깃발 (군주 공격력)
  if (s.relics.has("warlord-banner")) st.atk *= 1 + RELIC_FX.bossAtk;
  return finishUnit(allyCrit(s, {
    ...baseUnit(s.nextId++, "ALLY", "BOSS"),
    defId: lord.defId,
    ref: { kind: "BOSS", id: lord.defId },
    name: d.name,
    pos: { ...lord.spawnPoint },
    rotation: 0,
    mode: d.flying ? "AIR" : "FLOOR",
    air: d.flying,
    blocksGround: d.blocksGround && !d.flying,
    canHitAir: d.canHitAir,
    maxHp: st.hp,
    atk: st.atk,
    aspd: st.aspd,
    moveSpeed: st.moveSpeed,
    radii: darkRadii(s, d.radii),
    nature: d.damageNature,
    shape: d.attackShape,
    priority: d.targetPriority,
    abilities: d.abilities,
    isBoss: true,
    spriteScale: d.spriteScale,
    recordKey: "lord",
    spawnedAt: s.time,
  }));
}

function makeTurret(id: TrapId, lv: number, s: BattleState, p: Placement): BattleUnit {
  const d = TRAPS[id];
  const st = { ...trapStatsAt(id, lv) };
  // 유물: 녹슨 덫 톱니(함정 ATK) · 공병의 망치(터렛 HP) · 군단의 맹약(HP·ATK)
  let hpM = 1;
  let atkM = 1;
  if (s.relics.has("rusty-gear")) atkM += RELIC_FX.trapAtk;
  if (s.relics.has("engineer-hammer")) hpM += RELIC_FX.turretHp;
  if (s.relics.has("legion-pact")) {
    hpM += RELIC_FX.legion;
    atkM += RELIC_FX.legion;
  }
  st.atk *= atkM;
  if (st.hp !== undefined) st.hp *= hpM;
  return finishUnit(allyCrit(s, {
    ...baseUnit(s.nextId++, "ALLY", "TURRET"),
    defId: id,
    ref: { kind: "TRAP", id },
    name: d.name,
    pos: { ...p.position },
    rotation: p.rotation,
    mode: p.mode,
    facing: p.mode === "WALL" ? p.rotation : -Math.PI / 2,
    canHitAir: d.canHitAir,
    immobile: true,
    maxHp: st.hp ?? 1,
    atk: st.atk,
    aspd: st.aspd ?? 1,
    moveSpeed: 0,
    radii: darkRadii(s, { footprint: d.radii.footprint, detect: d.radii.attack ?? 0, attack: d.radii.attack ?? 0, aoe: d.radii.aoe }),
    nature: d.damageNature,
    shape: d.shape === "CONE" ? "CONE" : "SINGLE",
    priority: "NEAREST",
    abilities: d.abilities,
    spawnedAt: s.time,
  }));
}

/** DEPLOY 배치 → 전투 상태 */
export function createBattle(input: BattleInput): BattleState {
  const { map, stage } = input;
  const s: BattleState = {
    map,
    stage,
    time: 0,
    units: [],
    traps: [],
    zones: [],
    fx: [],
    coreHp: DUNGEON_CORE_HP[stage.difficulty],
    coreMaxHp: DUNGEON_CORE_HP[stage.difficulty],
    coreHitAt: -10,
    spawnQueue: [],
    waveEntries: [],
    waveStarts: [],
    waveTotals: [],
    waveResolved: [],
    waveLeaks: [],
    totalWaves: stage.waves.length,
    activeWave: -1,
    nextWaveAt: null,
    levels: { unitLevels: input.unitLevels, unitBranches: input.unitBranches ?? {}, trapLevels: input.trapLevels },
    mana: stage.economy.startMana,
    manaRegen: stage.economy.manaPerSec,
    commandCap: stage.economy.commandCap + ((input.relics ?? []).includes("war-horn") ? RELIC_FX.warHornCommand : 0),
    factor: stage.economy.factor,
    costs: {},
    lord: null,
    gimmick: null,
    stats: emptyBattleStats(),
    kills: 0,
    leaks: 0,
    outcome: null,
    rng: createRng(input.seed ?? (Date.now() & 0xffffff)),
    nextId: 1,
    records: {},
    sounds: [],
    shake: { amp: 0, until: -1, dur: 0.2 },
    relics: new Set(input.relics ?? []),
    activeSkills: [],
    events: [],
    hitStop: 0,
    lastHitStopAt: -10,
    screenFx: input.screenFx ?? true,
    sealUsed: false,
  };

  // 사전 배치: 시작 마력에서 차감 (모자라는 배치는 버린다)
  for (const p of input.placements) {
    const c = summonCost(p.ref.kind === "MONSTER" ? "MONSTER" : "TRAP", p.ref.id as MonsterId | TrapId);
    if (p.ref.kind === "BOSS" || c.mana > s.mana + 1e-9 || commandUsed(s) + c.command > s.commandCap) continue;
    s.mana -= c.mana;
    deployPlacements(s, [p]);
  }
  if (input.lord) setupLord(s, input.lord.id, input.lord.level);
  setupGimmick(s);

  // 웨이브별 출현 목록 (상대 시각)
  stage.waves.forEach((w, wi) => {
    const entries: SpawnEntry[] = [];
    for (const g of w.groups) {
      for (let i = 0; i < g.count; i++) {
        entries.push({
          time: w.delaySec + g.startOffsetSec + i * g.intervalSec,
          adventurerId: g.adventurerId,
          spawnId: g.spawnId,
          isBoss: g.isBoss,
          wave: wi,
        });
      }
    }
    entries.sort((a, b) => a.time - b.time);
    s.waveEntries.push(entries);
    s.waveStarts.push(Infinity);
    s.waveTotals.push(entries.length);
    s.waveResolved.push(0);
    s.waveLeaks.push(0);
  });

  // 첫 웨이브는 [전투 시작] 3초 뒤 출현 (웨이브 1의 delaySec)
  startWave(s);
  return s;
}

/* ------------------------------------------------------------------ */
/* 마력 · 지휘력 · 실시간 소환 (SPEC §5)                                   */
/* ------------------------------------------------------------------ */

export function costOf(ref: PlaceableRef): SummonCost {
  if (ref.kind === "BOSS") return { mana: 0, command: 0 };
  return summonCost(ref.kind, ref.id);
}

/** 사용 중인 지휘력 (살아 있는 소환 개체 · 발동 전 함정) */
export function commandUsed(s: BattleState): number {
  let n = 0;
  for (const u of s.units) if (u.alive && u.placementUid) n += s.costs[u.placementUid]?.command ?? 0;
  for (const t of s.traps) if (t.alive && !t.free && t.placementUid) n += s.costs[t.placementUid]?.command ?? 0;
  return n;
}

export type SummonFail = "ENDED" | "MANA" | "COMMAND";

export function summonBlock(s: BattleState, ref: PlaceableRef): SummonFail | null {
  if (s.outcome) return "ENDED";
  const c = costOf(ref);
  if (s.mana + 1e-9 < c.mana) return "MANA";
  if (commandUsed(s) + c.command > s.commandCap) return "COMMAND";
  return null;
}

/** 전투 중 실시간 소환 · 설치 */
export function summon(s: BattleState, p: Placement): SummonFail | null {
  const block = summonBlock(s, p.ref);
  if (block) return block;
  s.mana -= costOf(p.ref).mana;
  deployPlacements(s, [p]);
  // 소환 연출: 마법진 링 + 빛기둥
  pushFx(s, { kind: "RING", pos: { ...p.position }, r: 26, color: "167,139,250", t0: s.time, life: 0.55, fill: true });
  pushFx(s, { kind: "BEAM", from: { x: p.position.x, y: p.position.y - 70 }, to: { ...p.position }, color: "196,181,253", t0: s.time, life: 0.35, width: 6 });
  cue(s, "MAGIC");
  return null;
}

/** 회수 — 마력 60% 환급 + 지휘력 반환. 환급량 반환 (실패 시 null) */
export function recall(s: BattleState, uid: string): number | null {
  if (s.outcome) return null;
  const c = s.costs[uid];
  const u = s.units.find((x) => x.alive && x.placementUid === uid);
  const t = s.traps.find((x) => x.alive && x.placementUid === uid && x.armedAt === null);
  if (!c || (!u && !t)) return null;
  const pos = u ? u.pos : t!.pos;
  if (u) {
    u.alive = false;
    s.units = s.units.filter((x) => x !== u);
  }
  if (t) {
    t.alive = false;
    recalledUids.add(t);
  }
  const refund = t?.free ? 0 : c.mana * RECALL_REFUND_RATIO;
  s.mana = Math.min(MAX_MANA, s.mana + refund);
  pushFx(s, { kind: "RING", pos: { ...pos }, r: 20, color: "196,181,253", t0: s.time, life: 0.4 });
  pushFx(s, { kind: "TEXT", pos: { x: pos.x, y: pos.y - 14 }, text: `+${Math.floor(refund)} 마력`, color: "#c4b5fd", t0: s.time, life: 0.9 });
  return refund;
}

function gainMana(s: BattleState, amount: number) {
  s.mana = Math.min(MAX_MANA, s.mana + amount);
}

/* ------------------------------------------------------------------ */
/* 웨이브 흐름 (SPEC §4.1.2)                                             */
/* ------------------------------------------------------------------ */

/** 현재 웨이브가 모두 출현해 조기 호출할 수 있는지 */
export function canCallWave(s: BattleState): boolean {
  if (s.outcome || s.nextWaveAt === null || s.activeWave >= s.totalWaves - 1) return false;
  return !s.spawnQueue.some((e) => e.wave === s.activeWave);
}

/** 조기 호출 시 받을 보너스 마력 */
export function earlyCallBonus(s: BattleState): number {
  if (s.nextWaveAt === null) return 0;
  return Math.max(0, s.nextWaveAt - s.time) * EARLY_CALL_MANA_PER_SEC * s.factor;
}

/** [다음 웨이브 호출] — 보너스 마력 반환 (불가하면 null) */
export function callNextWave(s: BattleState): number | null {
  if (!canCallWave(s)) return null;
  const bonus = earlyCallBonus(s);
  gainMana(s, bonus);
  s.stats.earlyCalls++;
  startWave(s, true, bonus);
  return bonus;
}

/* ------------------------------------------------------------------ */
/* 군주 (SPEC §7, §10)                                                  */
/* ------------------------------------------------------------------ */

function setupLord(s: BattleState, id: AllyBossId, level: number) {
  const d = ALLY_BOSSES[id];
  // 코어 앞: 첫 경로를 코어에서 70px 거슬러 올라간 지점
  const route = Object.values(s.map.waypoints)[0] ?? [s.map.corePoint];
  let back = 0;
  let spawn = route[route.length - 1];
  for (let i = route.length - 1; i > 0; i--) {
    back += distance(route[i], route[i - 1]);
    spawn = route[i - 1];
    if (back >= 70) break;
  }
  spawn = d.flying ? { ...spawn } : clampToFloor(s.map, spawn, d.radii.footprint);
  const cdMult = (level >= 10 ? LORD_LV10_COOLDOWN : 1) * (s.relics.has("mana-crystal") ? 1 - RELIC_FX.skillReady : 1);
  s.lord = {
    defId: id,
    level,
    unitId: null,
    respawnAt: null,
    spawnPoint: spawn,
    rally: { ...spawn },
    path: [],
    skills: d.skills.map((k) => ({ id: k.id, cooldown: k.cooldownSec * cdMult, remaining: (k.cooldownSec * cdMult) / 2 })),
  };
  s.records.lord = { key: "lord", ref: { kind: "BOSS", id }, name: d.name, dealt: 0, kills: 0 };
  spawnLord(s);
}

function spawnLord(s: BattleState) {
  const lord = s.lord;
  if (!lord) return;
  const u = makeLord(s, lord);
  s.units.push(u);
  lord.unitId = u.id;
  lord.respawnAt = null;
  lord.path = [];
  pushFx(s, { kind: "RING", pos: { ...u.pos }, r: 34, color: "250,204,21", t0: s.time, life: 0.7, fill: true });
  if (distance(lord.rally, lord.spawnPoint) > 4) commandLord(s, lord.rally);
}

export function lordUnit(s: BattleState): BattleUnit | null {
  const id = s.lord?.unitId;
  if (id === null || id === undefined) return null;
  return s.units.find((u) => u.id === id && u.alive) ?? null;
}

/** 경로 그래프: 모든 경로점 (연속 연결 + 다른 경로의 가까운 점 연결) */
interface NavGraph {
  nodes: Vec2[];
  edges: number[][];
}
const navCache = new WeakMap<MapDef, NavGraph>();

function navGraph(map: MapDef): NavGraph {
  const hit = navCache.get(map);
  if (hit) return hit;
  const nodes: Vec2[] = [];
  const edges: number[][] = [];
  for (const route of Object.values(map.waypoints)) {
    route.forEach((p, i) => {
      nodes.push(p);
      edges.push([]);
      if (i > 0) {
        const a = nodes.length - 2;
        const b = nodes.length - 1;
        edges[a].push(b);
        edges[b].push(a);
      }
    });
  }
  nodes.push(map.corePoint);
  edges.push([]);
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (distance(nodes[i], nodes[j]) <= 36) {
        edges[i].push(j);
        edges[j].push(i);
      }
    }
  }
  const g = { nodes, edges };
  navCache.set(map, g);
  return g;
}

function wallFree(map: MapDef, a: Vec2, b: Vec2): boolean {
  for (const w of map.wallSegments) if (segmentsIntersect(a, b, w.a, w.b)) return false;
  return true;
}

function nearestNode(map: MapDef, g: NavGraph, p: Vec2): number {
  let best = 0;
  let bestD = Infinity;
  g.nodes.forEach((n, i) => {
    const d = distance(n, p) + (wallFree(map, n, p) ? 0 : 1000);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** 지상 이동 경로 (경로점 그래프 최단 경로 + 시야가 트인 구간은 생략) */
export function lordPath(map: MapDef, from: Vec2, to: Vec2): Vec2[] {
  if (wallFree(map, from, to)) return [{ ...to }];
  const g = navGraph(map);
  const a = nearestNode(map, g, from);
  const b = nearestNode(map, g, to);
  const dist = new Array(g.nodes.length).fill(Infinity);
  const prev = new Array<number>(g.nodes.length).fill(-1);
  const done = new Array<boolean>(g.nodes.length).fill(false);
  dist[a] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < dist.length; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0 || u === b) break;
    done[u] = true;
    for (const v of g.edges[u]) {
      const nd = dist[u] + distance(g.nodes[u], g.nodes[v]);
      if (nd < dist[v]) {
        dist[v] = nd;
        prev[v] = u;
      }
    }
  }
  const chain: Vec2[] = [];
  for (let v = b; v >= 0; v = prev[v]) {
    chain.unshift({ ...g.nodes[v] });
    if (v === a) break;
  }
  chain.push({ ...to });
  // 시야가 트이면 중간 점 생략
  const out: Vec2[] = [];
  let cur = from;
  let i = 0;
  while (i < chain.length) {
    let j = chain.length - 1;
    while (j > i && !wallFree(map, cur, chain[j])) j--;
    out.push(chain[j]);
    cur = chain[j];
    i = j + 1;
  }
  return out;
}

/** 군주 이동 지휘 — 빈 바닥 탭 (공중 군주는 어디든) */
export function commandLord(s: BattleState, pos: Vec2): boolean {
  const lord = s.lord;
  if (!lord || s.outcome) return false;
  const d = ALLY_BOSSES[lord.defId];
  const goal = d.flying
    ? { x: Math.max(10, Math.min(s.map.width - 10, pos.x)), y: Math.max(10, Math.min(s.map.height - 10, pos.y)) }
    : clampToFloor(s.map, pos, d.radii.footprint);
  lord.rally = goal;
  const u = lordUnit(s);
  if (!u) return true;
  u.home = { ...goal };
  u.targetId = null;
  lord.path = d.flying ? [goal] : lordPath(s.map, u.pos, goal);
  return true;
}

/** 스킬 위력 배율 (군주 Lv.20 x1.5) */
function skillPower(s: BattleState): number {
  return s.lord && s.lord.level >= 20 ? LORD_LV20_POWER : 1;
}

/* ------------------------------------------------------------------ */
/* 기믹 (SPEC §2.6)                                                     */
/* ------------------------------------------------------------------ */

function routeAt(route: Vec2[], ratio: number): Vec2 {
  let total = 0;
  for (let i = 1; i < route.length; i++) total += distance(route[i - 1], route[i]);
  let want = total * ratio;
  for (let i = 1; i < route.length; i++) {
    const seg = distance(route[i - 1], route[i]);
    if (want <= seg) {
      const k = seg > 0 ? want / seg : 0;
      return { x: route[i - 1].x + (route[i].x - route[i - 1].x) * k, y: route[i - 1].y + (route[i].y - route[i - 1].y) * k };
    }
    want -= seg;
  }
  return { ...route[route.length - 1] };
}

function setupGimmick(s: BattleState) {
  const kind = s.stage.gimmick;
  if (!kind) return;
  const routes = Object.values(s.map.waypoints);
  const first = routes[0];
  const last = routes[routes.length - 1];
  s.gimmick = {
    kind,
    well: kind === "MANA_WELL" ? { pos: routeAt(first, 0.5), r: WELL_RADIUS } : undefined,
    vents: kind === "LAVA" ? [routeAt(first, 0.35), routeAt(last, 0.65)] : [],
    nextLava: LAVA_INTERVAL,
    nextRock: ROCK_INTERVAL,
    strikes: [],
  };
}

/** 군주가 마력 샘 안에 있는지 */
export function lordInWell(s: BattleState): boolean {
  const w = s.gimmick?.well;
  const u = lordUnit(s);
  return !!w && !!u && distance(u.pos, w.pos) <= w.r;
}

function updateGimmick(s: BattleState) {
  const g = s.gimmick;
  if (!g) return;
  if (g.kind === "LAVA" && s.time >= g.nextLava - LAVA_WARN) {
    for (const v of g.vents) {
      g.strikes.push({ kind: "LAVA", pos: { ...v }, r: LAVA_RADIUS, at: g.nextLava, t0: s.time });
      pushFx(s, { kind: "WARN", pos: { ...v }, r: LAVA_RADIUS, color: "249,115,22", t0: s.time, life: LAVA_WARN });
    }
    g.nextLava += LAVA_INTERVAL;
  }
  if (g.kind === "ROCKFALL" && s.time >= g.nextRock) {
    g.nextRock += ROCK_INTERVAL;
    const foes = s.units.filter((u) => u.side === "ENEMY" && u.alive && !u.air);
    if (foes.length) {
      const t = foes[Math.floor(s.rng() * foes.length) % foes.length];
      g.strikes.push({ kind: "ROCK", pos: { ...t.pos }, r: ROCK_RADIUS, at: s.time + ROCK_WARN, t0: s.time });
      pushFx(s, { kind: "WARN", pos: { ...t.pos }, r: ROCK_RADIUS, color: "168,162,158", t0: s.time, life: ROCK_WARN });
    }
  }
  for (const st of g.strikes) {
    if (s.time < st.at) continue;
    const lava = st.kind === "LAVA";
    pushFx(s, { kind: "BLAST", pos: { ...st.pos }, r: st.r * 1.15, color: lava ? "249,115,22" : "168,162,158", t0: s.time, life: 0.55, seed: Math.round(st.pos.x * 7) });
    addShake(s, lava ? 1.6 : 2.2, 0.2);
    cue(s, lava ? "FIRE" : "CRUSH");
    for (const u of [...s.units]) {
      if (!u.alive || u.kind === "TURRET" || u.air || distance(u.pos, st.pos) > st.r + u.radii.footprint * 0.5) continue;
      let ratio: number;
      if (u.side === "ENEMY") ratio = lava ? (u.isHero || u.isBoss ? 0.06 : 0.15) : u.isHero || u.isBoss ? 0.08 : 0.2;
      else ratio = lava ? 0.08 : 0.1;
      dealDamage(s, null, u, u.maxHp * ratio, "TRUE", { text: true, color: lava ? "#fb923c" : "#d6d3d1" });
      if (!u.alive) continue;
      if (lava) applyStatus(s, u, "BURN", u.maxHp * 0.05, "gimmick");
      else applyStatus(s, u, "STUN", 0, "gimmick", 1);
    }
  }
  g.strikes = g.strikes.filter((st) => s.time < st.at);
}

/** 배치 목록을 전투 개체로 생성 (전투 시작 + 정비 중 추가 배치 공용) */
function deployPlacements(s: BattleState, placements: readonly Placement[]) {
  const { unitLevels, unitBranches, trapLevels } = s.levels;
  for (const p of placements) {
    if (p.ref.kind === "BOSS") continue;
    s.costs[p.uid] = costOf(p.ref);
    if (p.ref.kind === "MONSTER") {
      const id = p.ref.id;
      const u = makeMonster(s, id, unitLevels[id] ?? 1, unitBranches?.[id], p);
      u.placementUid = p.uid;
      s.units.push(u);
      s.records[`u${u.id}`] = { key: `u${u.id}`, ref: p.ref, name: u.name, dealt: 0, kills: 0 };
      s.stats.summoned[id] = (s.stats.summoned[id] ?? 0) + 1;
    } else {
      s.stats.trapsPlaced++;
      const id = p.ref.id;
      const def = TRAPS[id];
      const lv = trapLevels[id] ?? 1;
      if (def.category === "TURRET") {
        const u = makeTurret(id, lv, s, p);
        u.placementUid = p.uid;
        s.units.push(u);
        s.records[`u${u.id}`] = { key: `u${u.id}`, ref: p.ref, name: u.name, dealt: 0, kills: 0 };
      } else {
        const ambush = def.category === "AMBUSH";
        let atkM = 1;
        if (s.relics.has("rusty-gear")) atkM += RELIC_FX.trapAtk;
        if (s.relics.has("legion-pact")) atkM += RELIC_FX.legion;
        const trap: BattleTrap = {
          id: s.nextId++,
          defId: id,
          ref: p.ref,
          placementUid: p.uid,
          pos: { ...p.position },
          rotation: p.rotation,
          mode: p.mode,
          spanEnd: p.spanEnd ? { ...p.spanEnd } : undefined,
          atk: trapStatsAt(id, lv).atk * atkM,
          alive: true,
          ambush,
          // 유물: 연쇄 뇌관 (매복 함정 폭발 범위)
          aoe: def.radii.aoe * (ambush && s.relics.has("chain-detonator") ? 1 + RELIC_FX.ambushAoe : 1),
          delay: ambush ? Math.max(0, p.delay ?? 0) : 0,
          armedAt: null,
          spotted: false,
        };
        if (def.shape === "RECT_ALONG_NORMAL") trap.box = crusherHitBox(s.map, specOf(p.ref), p).corners;
        s.traps.push(trap);
        s.records[`t${trap.id}`] = { key: `t${trap.id}`, ref: p.ref, name: def.name, dealt: 0, kills: 0 };
      }
    }
  }
}

/** 다음 웨이브의 출현을 예약한다 (웨이브의 delaySec 뒤 첫 출현) */
function startWave(s: BattleState, early = false, bonus = 0) {
  const w = s.activeWave + 1;
  if (w >= s.totalWaves) return;
  s.activeWave = w;
  s.waveStarts[w] = s.time + s.stage.waves[w].delaySec;
  let lastSpawn = s.waveStarts[w];
  for (const e of s.waveEntries[w]) {
    s.spawnQueue.push({ ...e, time: s.time + e.time });
    lastSpawn = Math.max(lastSpawn, s.time + e.time);
  }
  s.spawnQueue.sort((a, b) => a.time - b.time);
  // 마지막 출현 16초 뒤 다음 웨이브 (현재 웨이브를 다 처리하면 최대 5초로 단축)
  s.nextWaveAt = w < s.totalWaves - 1 ? lastSpawn + WAVE_GAP_SEC : null;
  s.events.push({ kind: "WAVE", wave: w + 1, early, bonus });
  const trait = s.stage.waves[w].trait;
  if (trait) s.events.push({ kind: "TRAIT", text: traitShort(trait) });
  // 유물: 재조립 톱니 — 웨이브 시작마다 사라진 매복 함정 1개를 제자리에 재설치
  if (w > 0 && s.relics.has("rebuild-gear")) {
    const t = s.traps.find((x) => !x.alive && x.ambush && s.costs[x.placementUid ?? ""] !== undefined && !recalledUids.has(x));
    if (t) {
      t.alive = true;
      t.armedAt = null;
      t.free = true;
      pushFx(s, { kind: "RING", pos: { ...t.pos }, r: 20, color: "253,186,116", t0: s.time, life: 0.6, fill: true });
      pushFx(s, { kind: "TEXT", pos: { x: t.pos.x, y: t.pos.y - 12 }, text: "재조립", color: "#fdba74", t0: s.time, life: 1 });
    }
  }
}

/** 회수된 함정 (재조립 대상에서 제외) */
const recalledUids = new WeakSet<BattleTrap>();

/** 매복 함정의 발동 지연 변경 (작동 대기 중이 아닐 때만) */
export function setTrapDelay(s: BattleState, uid: string, delay: number): boolean {
  const t = s.traps.find((x) => x.placementUid === uid && x.alive);
  if (!t || !t.ambush || t.armedAt !== null) return false;
  t.delay = Math.max(0, delay);
  return true;
}

/** 아직 살아 있는(발동 전 함정 포함) 배치 uid — 전투 중 배치 겹침 판정용 */
export function aliveDeployedUids(s: BattleState): Set<string> {
  const out = new Set<string>();
  for (const u of s.units) if (u.alive && u.placementUid) out.add(u.placementUid);
  for (const t of s.traps) if (t.alive && t.placementUid) out.add(t.placementUid);
  return out;
}

/** 시작했고 전원 처리(처치 또는 통과)한 웨이브 수 */
export function wavesCleared(s: BattleState): number {
  let n = 0;
  for (let i = 0; i < s.totalWaves; i++) if (s.waveStarts[i] <= s.time && s.waveResolved[i] >= s.waveTotals[i]) n++;
  return n;
}

function spawnAdventurer(s: BattleState, e: SpawnEntry) {
  const d = ADVENTURERS[e.adventurerId];
  const st = adventurerStatsAt(e.adventurerId, s.stage.index, s.stage.difficulty, e.isBoss);
  const raw = s.map.waypoints[e.spawnId] ?? Object.values(s.map.waypoints)[0];
  const route = raw.map((p) => ({ ...p }));
  const last = route[route.length - 1];
  if (distance(last, s.map.corePoint) > 4) route.push({ ...s.map.corePoint });
  const laneOffset = (s.rng() * 2 - 1) * LANE_OFFSET;
  const u: BattleUnit = {
    ...baseUnit(s.nextId++, "ENEMY", "ADVENTURER"),
    defId: e.adventurerId,
    ref: null,
    name: d.name,
    pos: lanePoint(route, 0, laneOffset),
    canHitAir: d.canHitAir,
    maxHp: st.hp,
    atk: st.atk,
    aspd: st.aspd,
    moveSpeed: st.moveSpeed,
    radii: darkRadii(s, d.radii),
    nature: d.damageNature,
    shape: d.attackShape,
    priority: d.targetPriority,
    abilities: d.abilities,
    isBoss: e.isBoss,
    isBackline: d.isBackline,
    isHealer: d.isHealer,
    isHero: d.class === "HERO",
    spriteScale: e.isBoss ? 1.3 : d.class === "HERO" ? 1.12 : 1,
    route,
    wp: 1,
    laneOffset,
    waveIndex: e.wave,
    state: "MARCH",
    facing: Math.PI / 2,
  };
  u.attackCd = 0.4 + s.rng() * 0.4;
  // 레인저: 고유 치명타 25% · 1.6배 (기본 10% · 2배를 대체)
  const crit = ability(u, "CRIT");
  if (crit) {
    u.critChance = crit.chance;
    u.critMult = crit.multiplier;
  }
  // 웨이브 특성 (SPEC §9.3)
  const trait = s.stage.waves[e.wave]?.trait;
  if (trait && trait.job === e.adventurerId) {
    u.trait = trait;
    if (trait.kind === "HASTE") u.moveSpeed *= HASTE_MULTIPLIER;
  }
  finishUnit(u);
  s.units.push(u);
  // 영웅 · 층 보스 등장: 화면 흔들림 + 경고 배너
  if (u.isBoss || u.isHero) {
    addShake(s, u.isBoss ? 3.2 : 2.4, u.isBoss ? 0.45 : 0.32);
    cue(s, "ROAR");
    s.events.push({
      kind: "WARN",
      title: u.isBoss ? `층 보스 출현 · ${d.name}` : `영웅 출현 · ${d.name}`,
      sub: u.trait ? `웨이브 특성 — ${traitShort(u.trait)}` : u.isBoss ? "통과하면 즉시 코어 함락" : "강력한 모험가가 다가옵니다",
      boss: u.isBoss,
    });
    pushFx(s, { kind: "RING", pos: { ...u.pos }, r: 40, color: u.isBoss ? "232,121,249" : "250,204,21", t0: s.time, life: 0.7, fill: true });
  }
}

function spawnSummon(s: BattleState, owner: BattleUnit, slot: SummonSlot, index: number) {
  const sm = ability(owner, "SUMMON");
  if (!sm) return;
  const ang = (index / Math.max(1, owner.summonSlots.length)) * Math.PI * 2 + Math.PI / 2;
  const want = add(owner.pos, { x: Math.cos(ang) * 30, y: Math.sin(ang) * 30 });
  const d = MONSTERS[slot.unitId];
  const pos = clampToFloor(s.map, want, d.radii.footprint);
  const u = makeMonster(s, slot.unitId, 1, undefined, { position: pos, rotation: 0, mode: "FLOOR" }, "SUMMON");
  // 소환수 스탯 = 리치 스탯의 45%
  u.maxHp = Math.max(1, Math.round(owner.maxHp * sm.statRatio));
  u.hp = u.maxHp;
  u.atk = Math.max(1, Math.round(owner.atk * sm.statRatio));
  u.ownerId = owner.id;
  u.attackCd = 0.5;
  slot.aliveId = u.id;
  s.units.push(u);
  pushFx(s, { kind: "RING", pos, r: 18, color: "167,139,250", t0: s.time, life: 0.5, fill: true });
}

/* ------------------------------------------------------------------ */
/* 헬퍼                                                                 */
/* ------------------------------------------------------------------ */

function has(u: BattleUnit, kind: Ability["kind"]): boolean {
  return u.abilities.some((a) => a.kind === kind);
}

function ability<K extends Ability["kind"]>(u: BattleUnit, kind: K): Extract<Ability, { kind: K }> | undefined {
  return u.abilities.find((a) => a.kind === kind) as Extract<Ability, { kind: K }> | undefined;
}

function abilities<K extends Ability["kind"]>(u: BattleUnit, kind: K): Extract<Ability, { kind: K }>[] {
  return u.abilities.filter((a) => a.kind === kind) as Extract<Ability, { kind: K }>[];
}

function status(u: BattleUnit, id: StatusEffectId): ActiveStatus | undefined {
  return u.statuses.find((x) => x.id === id);
}

const angleTo = (a: Vec2, b: Vec2) => Math.atan2(b.y - a.y, b.x - a.x);

function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function pushFx(s: BattleState, f: BattleFx) {
  if (s.fx.length >= FX_CAP) s.fx.shift();
  s.fx.push(f);
}

const SOUND_CAP = 48;
function cue(s: BattleState, c: SoundCue) {
  if (s.sounds.length < SOUND_CAP) s.sounds.push(c);
}

/** 화면 흔들림 (더 강한 흔들림이 우선) */
function addShake(s: BattleState, amp: number, dur: number) {
  const left = s.shake.until - s.time;
  const cur = left > 0 ? s.shake.amp * (left / s.shake.dur) : 0;
  if (amp < cur) return;
  s.shake = { amp, until: s.time + dur, dur };
}

/** 현재 흔들림 오프셋 (렌더용) */
export function shakeOffset(s: BattleState): Vec2 {
  if (!s.screenFx) return { x: 0, y: 0 };
  const left = s.shake.until - s.time;
  if (left <= 0) return { x: 0, y: 0 };
  const k = s.shake.amp * (left / s.shake.dur);
  return { x: Math.sin(s.time * 91.7) * k, y: Math.cos(s.time * 77.3) * k };
}

/** 피해 집계 키 — 소환수는 시전자(리치)에게 귀속 */
function keyOf(u: BattleUnit): string {
  return u.recordKey ?? `u${u.ownerId ?? u.id}`;
}

function credit(s: BattleState, key: string | undefined, dealt: number, killed: boolean) {
  if (!key) return;
  const r = s.records[key];
  if (!r) return;
  r.dealt += dealt;
  if (killed) r.kills++;
}

/** 피해량 MVP (아군 개체 중 누적 피해 최대) */
export function damageMvp(s: BattleState): DamageRecord | null {
  let best: DamageRecord | null = null;
  for (const r of Object.values(s.records)) if (r.dealt > 0 && (!best || r.dealt > best.dealt)) best = r;
  return best;
}

/** 경로점 i 에 좌우 오프셋을 적용한 지점 */
function lanePoint(route: Vec2[], i: number, offset: number): Vec2 {
  const p = route[Math.min(i, route.length - 1)];
  const a = route[Math.max(0, Math.min(i, route.length - 1) - 1)];
  const b = route[Math.min(route.length - 1, Math.max(1, i))];
  const dir = i === 0 ? normalize(sub(route[1] ?? p, p)) : normalize(sub(b, a));
  // 마지막 점(코어)에는 오프셋을 적용하지 않는다
  const k = i >= route.length - 1 ? 0 : offset;
  return { x: p.x + -dir.y * k, y: p.y + dir.x * k };
}

export function isTargetable(u: BattleUnit): boolean {
  return u.alive && u.state !== "HIDDEN" && u.leap === null;
}

/** 근접 교전 거리 — 이 안쪽은 시야 판정 없이 공격 가능 (모서리에 맞붙은 근접전이 막히지 않도록) */
const LOS_MELEE_SLACK = 14;

/** 두 지점 사이 시야 — 던전 벽(바닥 경계)을 가로지르면 false */
export function hasLineOfSight(s: BattleState, from: Vec2, to: Vec2): boolean {
  for (const w of s.map.wallSegments) {
    if (segmentsIntersect(from, to, w.a, w.b)) return false;
  }
  return true;
}

function canHit(s: BattleState, attacker: BattleUnit, target: BattleUnit): boolean {
  if (target.air && !attacker.canHitAir) return false;
  // 원거리 공격은 벽을 통과할 수 없다 (공중에 떠 있는 유닛은 벽 위로 넘겨 본다)
  if (attacker.air) return true;
  const d = distance(attacker.pos, target.pos);
  if (d <= attacker.radii.footprint + target.radii.footprint + LOS_MELEE_SLACK) return true;
  return hasLineOfSight(s, attacker.pos, target.pos);
}

function reach(attacker: BattleUnit, target: BattleUnit): number {
  return attacker.radii.attack + target.radii.footprint;
}

function opponents(s: BattleState, u: BattleUnit): BattleUnit[] {
  return s.units.filter((o) => o.side !== u.side && isTargetable(o) && canHit(s, u, o));
}

/** 오라(팔라딘 피감 / 대마법사 공버프) 범위 안인지 */
function inAura(s: BattleState, target: BattleUnit, kind: "AURA_DAMAGE_REDUCTION" | "AURA_ATK_BUFF"): number {
  let best = 0;
  for (const o of s.units) {
    if (!o.alive || o.side !== target.side) continue;
    const a = ability(o, kind);
    if (!a) continue;
    if (distance(o.pos, target.pos) <= o.radii.aoe) best = Math.max(best, a.ratio);
  }
  return best;
}

function effectiveAtk(s: BattleState, u: BattleUnit): number {
  // 유물: 심연의 눈 — 웨이브가 넘어갈 때마다 아군 공격력 +1% (최대 +40%)
  const abyss = u.side === "ALLY" && s.relics.has("abyss-eye") ? Math.min(RELIC_FX.abyssMax, RELIC_FX.abyssPerWave * Math.max(0, s.activeWave)) : 0;
  // 군주 스킬: 사냥의 포효 (+35%)
  const roar = u.side === "ALLY" && s.time < u.atkBuffUntil ? ROAR_ATK_BONUS : 0;
  return u.atk * (1 + inAura(s, u, "AURA_ATK_BUFF") + abyss + roar);
}

/** 치명타 판정 (SPEC §4.2.1) */
function rollCrit(s: BattleState, u: BattleUnit): boolean {
  return s.rng() < u.critChance;
}

function moveToward(u: BattleUnit, target: Vec2, dist: number): boolean {
  const d = distance(u.pos, target);
  if (d <= dist || d < 1e-6) {
    u.pos = { ...target };
    return true;
  }
  const k = dist / d;
  u.pos = { x: u.pos.x + (target.x - u.pos.x) * k, y: u.pos.y + (target.y - u.pos.y) * k };
  u.facing = angleTo(u.prevPos, u.pos);
  return false;
}

function moveSpeedOf(u: BattleUnit): number {
  const slow = status(u, "SLOW") ? (STATUS_EFFECTS.SLOW.moveSpeedReduction ?? 0) : 0;
  return u.moveSpeed * (1 - slow);
}

/** 대상 옆 착지 지점 (공격자 쪽) */
function besidePoint(s: BattleState, from: Vec2, target: BattleUnit, gap: number, fp: number, ground: boolean): Vec2 {
  const dir = normalize(sub(from, target.pos));
  const d = dir.x === 0 && dir.y === 0 ? { x: 0, y: -1 } : dir;
  const p = add(target.pos, scale(d, gap));
  return ground ? clampToFloor(s.map, p, fp) : p;
}

function startLeap(u: BattleUnit, to: Vec2, landAir: boolean, then: UnitState, dur = LEAP_SEC) {
  u.leap = { from: { ...u.pos }, to: { ...to }, t: 0, dur, landAir, then };
  u.state = "LEAP";
  u.facing = angleTo(u.pos, to);
}

/* ------------------------------------------------------------------ */
/* 상태이상                                                             */
/* ------------------------------------------------------------------ */

export function applyStatus(s: BattleState, target: BattleUnit, id: StatusEffectId, casterAtk: number, sourceId: string, durationSec?: number) {
  if (!target.alive || target.kind === "TURRET") return;
  const def = STATUS_EFFECTS[id];
  let dur = durationSec ?? def.durationSec;
  if (dur <= 0) return;
  // 유물: 날카로운 송곳니(출혈 +1초) · 불씨 단지(화상 +1초) — 모험가 대상 · 장판 표식 제외
  if (target.side === "ENEMY" && dur >= 1) {
    if (id === "BLEED" && s.relics.has("sharp-fang")) dur += RELIC_FX.bleedExtraSec;
    if (id === "BURN" && s.relics.has("ember-jar")) dur += RELIC_FX.burnExtraSec;
  }
  const cur = status(target, id);
  if (cur) {
    cur.remainingSec = Math.max(cur.remainingSec, dur);
    cur.stacks = Math.min(def.maxStacks, cur.stacks + 1);
    cur.casterAtk = Math.max(cur.casterAtk, casterAtk);
  } else {
    target.statuses.push({ id, remainingSec: dur, stacks: 1, casterAtk, sourceId });
    if (id === "STUN" || id === "ROOT" || id === "FEAR") {
      pushFx(s, { kind: "TEXT", pos: { ...target.pos }, text: STATUS_EFFECTS[id].name, color: STATUS_TEXT_COLOR[id], t0: s.time, life: 0.8 });
    }
  }
}

/**
 * 함정 지속 피해 부여. 같은 함정 종류는 갱신(중첩 없음).
 * hold > 0 이면 그 시간만큼 보류 후 시작 — 다시 맞으면 보류가 갱신된다.
 */
function applyLingerDot(s: BattleState, target: BattleUnit, key: string, a: Extract<Ability, { kind: "LINGER_DOT" }>, atk: number, srcKey: string, hold = 0) {
  if (!target.alive || target.kind === "TURRET") return;
  let dur = a.durationSec;
  // 유물: 불씨 단지 (화상 +1초)
  if (a.status === "BURN" && target.side === "ENEMY" && s.relics.has("ember-jar")) dur += RELIC_FX.burnExtraSec;
  const dps = atk * a.dpsAtkRatio;
  const cur = target.lingerDots.find((ld) => ld.key === key);
  if (cur) {
    cur.dps = Math.max(cur.dps, dps);
    cur.remaining = Math.max(cur.remaining, dur);
    cur.hold = Math.max(cur.hold, hold);
    cur.srcKey = srcKey;
  } else {
    target.lingerDots.push({ key, status: a.status, dps, remaining: dur, hold, srcKey });
  }
  // 상태 표식 (아이콘 · 독 치유 감소) — 피해는 lingerDots 가 직접 주므로 casterAtk 0
  applyStatus(s, target, a.status, 0, srcKey, hold + a.durationSec);
}

const STATUS_TEXT_COLOR: Record<StatusEffectId, string> = {
  BLEED: "#f87171",
  POISON: "#86efac",
  BURN: "#fdba74",
  SLOW: "#93c5fd",
  STUN: "#fde047",
  ROOT: "#d6b38a",
  FEAR: "#c4b5fd",
};

function tickStatuses(s: BattleState, u: BattleUnit, dt: number) {
  if (u.statuses.length) {
    const ticks: { id: "BLEED" | "POISON" | "BURN"; dps: number; src: string }[] = [];
    for (const st of u.statuses) {
      if (st.id === "BLEED") ticks.push({ id: "BLEED", dps: bleedDps(u.maxHp, st.stacks, u.isBoss), src: st.sourceId });
      else if (st.id === "POISON" || st.id === "BURN") {
        // 유물: 독사의 이빨 (독 피해 +20%)
        const dps = atkDotDps(st.id, st.casterAtk) * (st.id === "POISON" && u.side === "ENEMY" && s.relics.has("viper-fang") ? 1 + RELIC_FX.poisonDmg : 1);
        if (dps > 0) ticks.push({ id: st.id, dps, src: st.sourceId });
      }
      st.remainingSec -= dt;
    }
    u.statuses = u.statuses.filter((st) => st.remainingSec > 0);
    for (const tk of ticks) {
      if (!u.alive) break;
      const dealt = dealDamage(s, null, u, tk.dps * dt, "TRUE", { srcKey: tk.src });
      u.dotAcc[tk.id] = (u.dotAcc[tk.id] ?? 0) + dealt;
    }
  }
  if (u.lingerDots.length) {
    for (const ld of u.lingerDots) {
      if (!u.alive) break;
      if (ld.hold > 0) {
        ld.hold -= dt;
        continue;
      }
      ld.remaining -= dt;
      // 유물: 독사의 이빨 (독 피해 +20%)
      const boost = ld.status === "POISON" && s.relics.has("viper-fang") ? 1 + RELIC_FX.poisonDmg : 1;
      const dealt = dealDamage(s, null, u, ld.dps * boost * dt, "TRUE", { srcKey: ld.srcKey });
      u.dotAcc[ld.status] = (u.dotAcc[ld.status] ?? 0) + dealt;
    }
    u.lingerDots = u.lingerDots.filter((ld) => ld.remaining > 0);
  }
  flushDotText(s, u, dt);
}

const DOT_TEXT_COLOR = { BLEED: DMG_COLOR.BLEED, POISON: DMG_COLOR.POISON, BURN: DMG_COLOR.BURN } as const;

/** 지속 피해를 0.5초 단위로 묶어 색상별 플로팅 텍스트로 표시 */
function flushDotText(s: BattleState, u: BattleUnit, dt: number) {
  u.dotTextCd -= dt;
  if (u.dotTextCd > 0) return;
  let i = 0;
  for (const id of ["BLEED", "POISON", "BURN"] as const) {
    const v = u.dotAcc[id] ?? 0;
    if (v < 1) continue;
    pushFx(s, {
      kind: "TEXT",
      pos: { x: u.pos.x + 7 + i * 4, y: u.pos.y - 2 - i * 7 - (u.air ? 16 : 0) },
      text: `${Math.round(v)}`,
      color: DOT_TEXT_COLOR[id],
      t0: s.time,
      life: 0.6,
      small: true,
    });
    u.dotAcc[id] = 0;
    i++;
  }
  if (u.skillAcc >= 1) {
    pushFx(s, { kind: "DMG", pos: { x: u.pos.x - 6, y: u.pos.y - u.radii.footprint - 4 }, text: `${Math.round(u.skillAcc)}`, color: "#e9d5ff", t0: s.time, life: 0.6, scale: 1, crit: false });
    u.skillAcc = 0;
    i++;
  }
  if (i > 0) u.dotTextCd = 0.5;
}

/* ------------------------------------------------------------------ */
/* 피해 / 회복                                                          */
/* ------------------------------------------------------------------ */

type DamageKind = DamageNature | "TRUE";

/** 실제 피해량을 반환한다 */
export function dealDamage(
  s: BattleState,
  src: BattleUnit | null,
  target: BattleUnit,
  amount: number,
  nature: DamageKind,
  opts?: { crit?: boolean; text?: boolean; srcKey?: string; color?: string; skill?: boolean },
): number {
  if (!target.alive || amount <= 0) return 0;
  let dmg = amount;
  // 유물: 부서진 왕관 (영웅 · 층 보스 대상 피해 +12%, 스킬 제외)
  if (target.side === "ENEMY" && (target.isHero || target.isBoss) && !opts?.skill && s.relics.has("broken-crown")) dmg *= 1 + RELIC_FX.heroDmg;
  if (nature !== "TRUE") {
    for (const r of abilities(target, "DAMAGE_REDUCTION")) if (r.nature === nature) dmg *= 1 - r.ratio;
    dmg *= 1 - inAura(s, target, "AURA_DAMAGE_REDUCTION");
  }
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, dmg);
    target.shield -= absorbed;
    dmg -= absorbed;
  }
  const before = target.hp;
  target.hp -= dmg;
  if (target.hp <= 0) {
    // 듀라한 Lv.10 각성: 사망 피해 시 1회 4초 불사
    if (s.time < target.undyingUntil) target.hp = 1;
    else if (target.undyingCharges > 0) {
      const u = ability(target, "UNDYING");
      target.undyingCharges--;
      target.undyingUntil = s.time + (u?.durationSec ?? 4);
      target.hp = 1;
      pushFx(s, { kind: "TEXT", pos: { ...target.pos }, text: "불사!", color: "#fde68a", t0: s.time, life: 1.1, big: true });
      pushFx(s, { kind: "RING", pos: { ...target.pos }, r: 26, color: "253,230,138", t0: s.time, life: 0.6 });
    }
  }
  const dealt = Math.max(0, before - Math.max(0, target.hp));
  if (nature !== "TRUE") target.hitFlash = HIT_FLASH_SEC;
  if ((opts?.text === true || (opts?.text !== false && nature !== "TRUE")) && dealt >= 0.5) {
    const crit = !!opts?.crit;
    // 크기: 대상 최대 HP 대비 피해 비율로 조금씩 커진다 (절대값 기준이면 후반 숫자가 모두 거대해짐)
    const ratio = target.maxHp > 0 ? dealt / target.maxHp : 0;
    const scale = (1 + Math.min(0.7, ratio * 1.6)) * (crit ? 1.45 : 1);
    pushFx(s, {
      kind: "DMG",
      pos: { x: target.pos.x + (fxJitter() - 0.5) * 10, y: target.pos.y - target.radii.footprint - (target.air ? 16 : 0) },
      text: `${Math.round(dealt)}`,
      color: opts?.color ?? (crit ? DMG_COLOR.CRIT : target.side === "ENEMY" ? digitColor(dealt) : DMG_COLOR.ALLY_HURT),
      t0: s.time,
      life: crit ? 0.95 : 0.7,
      scale,
      crit,
    });
    if (crit && target.side === "ENEMY" && ratio >= 0.12) addShake(s, 1.1, 0.1);
  }
  const killed = target.hp <= 0;
  if (target.side === "ENEMY") {
    const key = opts?.srcKey ?? (src ? keyOf(src) : undefined);
    credit(s, key, dealt, killed);
    if (killed && key) {
      if (key === "lord") s.stats.lordKills++;
      else if (s.records[key]?.ref.kind === "TRAP") s.stats.trapKills++;
    }
  }
  if (killed) kill(s, target, src);
  return dealt;
}

export function heal(s: BattleState, target: BattleUnit, amount: number, text = true): number {
  if (!target.alive || amount <= 0) return 0;
  const poison = status(target, "POISON");
  const amt = amount * (poison ? 1 - (STATUS_EFFECTS.POISON.healReduction ?? 0) : 1);
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + amt);
  const healed = target.hp - before;
  if (text && healed >= 1) {
    pushFx(s, { kind: "TEXT", pos: { x: target.pos.x, y: target.pos.y - target.radii.footprint - 6 }, text: `+${Math.round(healed)}`, color: DMG_COLOR.HEAL, t0: s.time, life: 0.7 });
  }
  return healed;
}

function kill(s: BattleState, target: BattleUnit, src: BattleUnit | null) {
  target.alive = false;
  target.hp = 0;
  pushFx(s, { kind: "RING", pos: { ...target.pos }, r: target.radii.footprint + 6, color: target.side === "ENEMY" ? "248,113,113" : "203,213,225", t0: s.time, life: 0.45 });
  cue(s, "KILL");
  // 영웅 · 층 보스 처치: 0.1초 정지 → 폭발 (1초에 1회까지)
  if (target.side === "ENEMY" && (target.isHero || target.isBoss)) {
    if (s.screenFx && s.time - s.lastHitStopAt >= 1) {
      s.hitStop = 0.1;
      s.lastHitStopAt = s.time;
    }
    pushFx(s, { kind: "RING", pos: { ...target.pos }, r: 34, color: "255,255,255", t0: s.time, life: 0.25, fill: true });
    pushFx(s, { kind: "BLAST", pos: { ...target.pos }, r: target.isBoss ? 70 : 50, color: target.isBoss ? "232,121,249" : "250,204,21", t0: s.time, life: 0.6, seed: target.id });
    addShake(s, target.isBoss ? 3.4 : 2.6, 0.3);
    cue(s, "EXPLOSION");
  }
  // 유물: 망령의 등불 — 아군 몬스터가 쓰러지면 주변 모험가에게 공격력 3배 피해
  if (target.side === "ALLY" && target.kind === "MONSTER" && s.relics.has("wraith-lantern")) {
    pushFx(s, { kind: "BLAST", pos: { ...target.pos }, r: RELIC_FX.lanternRadius, color: "125,211,252", t0: s.time, life: 0.5, seed: target.id });
    for (const e of s.units) {
      if (e.side !== "ENEMY" || !e.alive || distance(e.pos, target.pos) > RELIC_FX.lanternRadius + e.radii.footprint * 0.5) continue;
      dealDamage(s, null, e, target.atk * RELIC_FX.lanternAtkRatio, "MAGIC", { srcKey: keyOf(target) });
    }
  }
  if (target.side === "ENEMY") {
    s.kills++;
    s.stats.kills++;
    if (target.waveIndex >= 0) s.waveResolved[target.waveIndex]++;
    // 처치 마력: 기본 1 · 영웅(층 보스) 4 x 챕터 배율 — 어디서 마력이 들어왔는지 보이게 표시
    const gain = (target.isHero || target.isBoss ? KILL_MANA.HERO : KILL_MANA.BASIC) * s.factor;
    gainMana(s, gain);
    pushFx(s, { kind: "TEXT", pos: { x: target.pos.x, y: target.pos.y - 26 }, text: `+${Math.round(gain * 10) / 10} 마력`, color: "#67e8f9", t0: s.time, life: 0.9, small: true });
  } else if (target.kind === "BOSS" && s.lord && s.lord.unitId === target.id) {
    // 군주 사망: 15초 뒤 코어 앞에서 부활 (패배 아님)
    s.lord.unitId = null;
    s.lord.respawnAt = s.time + LORD_RESPAWN_SEC;
    s.lord.path = [];
    s.stats.lordDeaths++;
    s.events.push({ kind: "LORD_DOWN" });
    pushFx(s, { kind: "TEXT", pos: { x: target.pos.x, y: target.pos.y - 24 }, text: "군주 쓰러짐", color: "#fca5a5", t0: s.time, life: 1.3, big: true });
  } else if (target.ownerId !== null) {
    const owner = s.units.find((o) => o.id === target.ownerId);
    const slot = owner?.summonSlots.find((sl) => sl.aliveId === target.id);
    const sm = owner && ability(owner, "SUMMON");
    if (slot) {
      slot.aliveId = null;
      slot.timer = sm?.cooldownSec ?? 8;
    }
  } else if (target.kind === "TURRET") {
    pushFx(s, { kind: "TEXT", pos: { ...target.pos }, text: "파괴", color: "#fb923c", t0: s.time, life: 0.9 });
  }
  // 처치 시 효과 (뱀파이어 Lv.10 각성)
  if (src && src.alive) {
    const okh = ability(src, "ON_KILL_HEAL");
    if (okh) {
      heal(s, src, src.maxHp * okh.maxHpRatio);
      if (okh.resetLeap) {
        src.leapCd = 0;
        src.attackCd = 0;
        const next = pickAllyTarget(s, src);
        if (next) diveTo(s, src, next);
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* 공격 해석                                                            */
/* ------------------------------------------------------------------ */

const CONE_MIN = 0.45;
const CONE_MAX = 1.0;

function coneGeom(u: BattleUnit) {
  const len = Math.max(u.radii.attack, u.radii.aoe);
  const half = Math.min(CONE_MAX, Math.max(CONE_MIN, Math.atan2(u.radii.aoe || 30, u.radii.attack || 30)));
  return { len, half };
}

/** 공격 형태에 따라 피격 대상 목록 */
function resolveHits(s: BattleState, u: BattleUnit, primary: BattleUnit): BattleUnit[] {
  const foes = opponents(s, u);
  switch (u.shape) {
    case "SINGLE":
      return [primary];
    case "CIRCLE":
      return foes.filter((f) => distance(f.pos, primary.pos) <= u.radii.aoe + f.radii.footprint * 0.5);
    case "SELF_CIRCLE":
      return foes.filter((f) => distance(f.pos, u.pos) <= u.radii.aoe + f.radii.footprint * 0.5);
    case "CONE": {
      const { len, half } = coneGeom(u);
      const ang = angleTo(u.pos, primary.pos);
      return foes.filter((f) => {
        if (f === primary) return true;
        const d = distance(u.pos, f.pos);
        return d <= len + f.radii.footprint && angleDiff(angleTo(u.pos, f.pos), ang) <= half + 0.15;
      });
    }
    case "LINE_PIERCE": {
      const end = lineEnd(u, primary);
      return foes.filter((f) => f === primary || distanceToSegment(f.pos, u.pos, end) <= u.radii.aoe + f.radii.footprint * 0.5);
    }
  }
}

function lineEnd(u: BattleUnit, primary: BattleUnit): Vec2 {
  const dir = normalize(sub(primary.pos, u.pos));
  return add(u.pos, scale(dir, u.radii.attack + 20));
}

/** 적중 시 부가 효과 (상태이상·흡혈) */
function onHit(s: BattleState, u: BattleUnit, target: BattleUnit, dealt: number, atk: number) {
  for (const a of u.abilities) {
    if (a.kind === "APPLY_STATUS") {
      if (a.chance !== undefined && s.rng() > a.chance) continue;
      applyStatus(s, target, a.status, atk, keyOf(u), a.durationSec);
    } else if (a.kind === "LINGER_DOT") {
      // 화염 방사 포탑: 다음 공격 주기 안에 다시 맞으면 보류 유지 → 화염에서 벗어난 순간부터 잔불
      const hold = a.afterContact ? 1 / Math.max(0.05, u.aspd) + 0.15 : 0;
      applyLingerDot(s, target, u.defId, a, atk, keyOf(u), hold);
    }
  }
  const ls = ability(u, "LIFESTEAL");
  if (ls && dealt > 0) heal(s, u, dealt * ls.ratio, false);
}

function performAttack(s: BattleState, u: BattleUnit, primary: BattleUnit) {
  const atk = effectiveAtk(s, u);
  u.attackCd = 1 / Math.max(0.05, u.aspd);
  u.attackAnim = 0.18;
  u.hitCount++;
  u.facing = angleTo(u.pos, primary.pos);

  // 가고일: 3타마다 흡혈 마법 (35%)
  const magicLs = ability(u, "NTH_HIT_MAGIC_LIFESTEAL");
  if (magicLs && u.hitCount % magicLs.every === 0) {
    const c = rollCrit(s, u);
    const dealt = dealDamage(s, u, primary, c ? atk * u.critMult : atk, "MAGIC", { crit: c });
    heal(s, u, dealt * magicLs.ratio);
    pushFx(s, { kind: "PROJ", from: visualPos(u), to: visualPos(primary), style: "ORB", color: "192,38,211", t0: s.time, life: 0.3, width: 3 });
    pushFx(s, { kind: "RING", pos: { ...primary.pos }, r: 14, color: "192,38,211", t0: s.time, life: 0.35, fill: true });
    cue(s, "MAGIC");
    return;
  }

  // 레인저: 다중 사격 + 치명
  const targets: BattleUnit[] = [primary];
  const multi = ability(u, "MULTI_SHOT");
  if (multi && multi.targets > 1) {
    const extra = opponents(s, u)
      .filter((f) => f !== primary && distance(u.pos, f.pos) <= reach(u, f))
      .sort((a, b) => distance(u.pos, a.pos) - distance(u.pos, b.pos))
      .slice(0, multi.targets - 1);
    targets.push(...extra);
  }
  const turretBonus = ability(u, "BONUS_VS_TURRET");
  const traitTurret = u.trait?.kind === "TURRET_HUNT" ? TRAIT_TURRET_BONUS : 1;

  attackSound(s, u);
  // 보스 스킬: 미세 화면 흔들림
  if (u.kind === "BOSS" || (u.side === "ENEMY" && u.isBoss)) {
    addShake(s, u.kind === "BOSS" ? 1.6 + u.radii.aoe / 60 : 1.4, 0.18);
    if (u.kind === "BOSS" && u.hitCount % 4 === 1) cue(s, "ROAR");
  }
  for (const tgt of targets) {
    const hits = resolveHits(s, u, tgt);
    attackFx(s, u, tgt);
    for (const h of hits) {
      let dmg = atk;
      let isCrit = false;
      if (rollCrit(s, u)) {
        dmg *= u.critMult;
        isCrit = true;
      }
      if (h.kind === "TURRET") dmg *= (turretBonus?.multiplier ?? 1) * traitTurret;
      const dealt = dealDamage(s, u, h, dmg, u.nature, { crit: isCrit });
      onHit(s, u, h, dealt, atk);
    }
  }

  // 아이언 골렘: 3타마다 광역
  const nth = ability(u, "NTH_HIT_AOE");
  if (nth && u.hitCount % nth.every === 0 && u.radii.aoe > 0) {
    pushFx(s, { kind: "BLAST", pos: { ...primary.pos }, r: u.radii.aoe, color: "203,213,225", t0: s.time, life: 0.4, seed: u.hitCount });
    addShake(s, 1, 0.12);
    cue(s, "CRUSH");
    for (const f of opponents(s, u)) {
      if (f === primary || distance(f.pos, primary.pos) > u.radii.aoe + f.radii.footprint * 0.5) continue;
      const c = rollCrit(s, u);
      dealDamage(s, u, f, c ? atk * u.critMult : atk, u.nature, { crit: c });
    }
  }

  // 발록 Lv.10 각성: 착탄 지점 화염 장판
  const zone = ability(u, "GROUND_ZONE");
  if (zone) addZone(s, primary.pos, u.radii.aoe, zone.status, atk * zone.dpsAtkRatio, zone.durationSec, keyOf(u));

  // 타락한 세계수: 공격 시 주변 아군 최대HP 4% 치유
  const healAllies = ability(u, "HEAL_ALLIES_ON_ATTACK");
  if (healAllies) {
    for (const a of s.units) {
      if (!a.alive || a.side !== u.side || a.kind === "TURRET") continue;
      if (distance(a.pos, u.pos) <= u.radii.aoe && a.hp < a.maxHp) heal(s, a, a.maxHp * healAllies.maxHpRatio);
    }
    pushFx(s, { kind: "RING", pos: { ...u.pos }, r: u.radii.aoe, color: "74,222,128", t0: s.time, life: 0.6 });
  }
}

/** 공격자별 투사체 모양 */
function projStyle(u: BattleUnit): ProjStyle {
  switch (u.defId) {
    case "balrog":
    case "dragon":
      return "FIRE";
    case "chimera":
    case "venom-spider":
    case "giant-spider":
      return "POISON";
    case "saint":
    case "paladin":
      return "HOLY";
  }
  return u.nature === "MAGIC" ? "ORB" : "ARROW";
}

function attackSound(s: BattleState, u: BattleUnit) {
  if (u.shape === "LINE_PIERCE") return cue(s, "LASER");
  if (u.shape === "CONE") return cue(s, "FIRE");
  if (u.radii.attack >= RANGED_THRESHOLD) {
    const st = projStyle(u);
    return cue(s, st === "ARROW" ? "ARROW" : st === "FIRE" ? "FIRE" : st === "POISON" ? "POISON" : "MAGIC");
  }
  cue(s, u.shape === "SINGLE" ? "SLASH" : "HIT");
}

function attackFx(s: BattleState, u: BattleUnit, tgt: BattleUnit) {
  const from = visualPos(u);
  const to = visualPos(tgt);
  const c = attackColor(u);
  const ranged = u.radii.attack >= RANGED_THRESHOLD;
  const dist = distance(from, to);
  // 투사체 비행 시간 (거리 비례, 짧게)
  const flight = Math.min(0.32, 0.1 + dist / 900);
  switch (u.shape) {
    case "SINGLE":
      if (ranged) pushFx(s, { kind: "PROJ", from, to, style: projStyle(u), color: c, t0: s.time, life: flight, width: u.nature === "MAGIC" ? 2.6 : 1.6 });
      else pushFx(s, { kind: "SLASH", pos: to, angle: angleTo(from, to), r: 10, color: c, t0: s.time, life: 0.2 });
      break;
    case "CIRCLE":
      if (ranged) {
        pushFx(s, { kind: "PROJ", from, to, style: projStyle(u), color: c, t0: s.time, life: flight, width: 3.2 });
        pushFx(s, { kind: "BLAST", pos: { ...tgt.pos }, r: u.radii.aoe, color: c, t0: s.time + flight * 0.85, life: 0.42, seed: u.id * 7 + u.hitCount });
      } else pushFx(s, { kind: "RING", pos: { ...tgt.pos }, r: u.radii.aoe, color: c, t0: s.time, life: 0.4, fill: true });
      break;
    case "SELF_CIRCLE":
      pushFx(s, { kind: "RING", pos: { ...u.pos }, r: u.radii.aoe, color: c, t0: s.time, life: 0.4, fill: true });
      break;
    case "CONE": {
      const { len, half } = coneGeom(u);
      pushFx(s, { kind: "CONE", pos: from, angle: angleTo(u.pos, tgt.pos), half, len, color: c, t0: s.time, life: 0.32 });
      break;
    }
    case "LINE_PIERCE":
      pushFx(s, { kind: "BEAM", from, to: lineEnd(u, tgt), color: c, t0: s.time, life: 0.35, width: u.radii.aoe });
      break;
  }
}

function attackColor(u: BattleUnit): string {
  switch (u.defId) {
    case "chimera":
      return "163,230,53";
    case "dragon":
    case "balrog":
    case "flame-turret":
      return "251,146,60";
    case "arcane-colossus":
      return "125,211,252";
    case "corrupted-worldtree":
      return "134,239,172";
    case "venom-spider":
    case "giant-spider":
      return "132,204,22";
    case "fenrir":
    case "bat":
    case "vampire-bat":
    case "vampire":
      return "248,113,113";
  }
  if (u.side === "ENEMY") return u.nature === "MAGIC" ? "147,197,253" : "254,240,138";
  return u.nature === "MAGIC" ? "196,181,253" : "255,255,255";
}

export function visualPos(u: BattleUnit): Vec2 {
  return u.air ? { x: u.pos.x, y: u.pos.y - 16 } : u.pos;
}

function addZone(s: BattleState, pos: Vec2, radius: number, st: StatusEffectId, dps: number, duration: number, srcKey?: string) {
  s.zones.push({
    srcKey,
    id: s.nextId++,
    pos: { ...pos },
    radius,
    status: st,
    dps,
    remaining: duration,
    duration,
    color: st === "POISON" ? "132,204,22" : "249,115,22",
  });
}

/* ------------------------------------------------------------------ */
/* 아군 AI                                                              */
/* ------------------------------------------------------------------ */

function pickAllyTarget(s: BattleState, u: BattleUnit): BattleUnit | null {
  const range = u.immobile ? u.radii.attack : u.radii.detect;
  let best: BattleUnit | null = null;
  let bestScore = Infinity;
  for (const e of s.units) {
    if (e.side === u.side || !isTargetable(e) || !canHit(s, u, e)) continue;
    const d = distance(u.pos, e.pos);
    // 뱀파이어: 후방(힐러·마법사·궁수)은 전열 너머까지 찾아 급강하한다
    const backlineReach = u.priority === "BACKLINE" && e.isBackline ? BACKLINE_REACH : 1;
    const lim = u.immobile ? range + e.radii.footprint : range * backlineReach;
    if (d > lim) continue;
    if (!u.immobile && distance(u.home, e.pos) > leashOf(u) * backlineReach) continue;
    let score = d;
    // 뱀파이어: 후방 힐러·마법사·궁수 우선
    if (u.priority === "BACKLINE" && e.isBackline) score -= 1000;
    // 저지 중인 적을 계속 상대
    if (e.blockerId === u.id) score -= 500;
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

function leashOf(u: BattleUnit): number {
  return u.radii.detect + LEASH_EXTRA;
}

function diveTo(s: BattleState, u: BattleUnit, target: BattleUnit) {
  const land = besidePoint(s, u.pos, target, target.radii.footprint + u.radii.footprint * 0.8, u.radii.footprint, true);
  startLeap(u, land, false, "ENGAGE", LEAP_SEC);
  u.targetId = target.id;
  u.air = true;
}

function updateAlly(s: BattleState, u: BattleUnit, dt: number) {
  // 리치 소환
  if (u.summonSlots.length) {
    u.summonSlots.forEach((slot, i) => {
      if (slot.aliveId !== null) return;
      slot.timer -= dt;
      if (slot.timer <= 0) spawnSummon(s, u, slot, i);
    });
  }
  // 트롤 재생
  const regen = ability(u, "REGEN");
  if (regen && u.hp < u.maxHp) heal(s, u, u.maxHp * regen.maxHpRatioPerSec * dt, false);

  if (status(u, "STUN")) return;

  // 군주 이동 지휘: 경로를 따라가는 동안은 교전하지 않는다
  if (u.kind === "BOSS" && s.lord && s.lord.unitId === u.id && s.lord.path.length) {
    if (status(u, "ROOT")) return;
    const next = s.lord.path[0];
    u.state = "RETURN";
    u.targetId = null;
    if (moveToward(u, next, moveSpeedOf(u) * dt)) s.lord.path.shift();
    if (!u.air) u.pos = clampToFloor(s.map, u.pos, u.radii.footprint);
    return;
  }

  const ambush = has(u, "AMBUSH_LEAP");
  const dive = has(u, "DIVE");

  // 은신 매복: 감지 반경 진입 시 도약
  if (u.state === "HIDDEN") {
    const t = pickAllyTarget(s, u);
    if (t) {
      const land = besidePoint(s, u.pos, t, t.radii.footprint + u.radii.footprint * 0.8, u.radii.footprint, true);
      startLeap(u, land, false, "ENGAGE");
      u.targetId = t.id;
      u.attackCd = Math.min(u.attackCd, 0.05);
    }
    return;
  }

  let target = u.targetId !== null ? s.units.find((o) => o.id === u.targetId) ?? null : null;
  if (target && (!isTargetable(target) || !canHit(s, u, target))) target = null;
  if (target && !u.immobile && distance(u.home, target.pos) > leashOf(u) * (u.priority === "BACKLINE" && target.isBackline ? BACKLINE_REACH : 1)) target = null;
  if (target && u.immobile && distance(u.pos, target.pos) > reach(u, target)) target = null;
  // 더 우선순위가 높은 대상으로 재선정 (저지 대상·후방)
  const fresh = pickAllyTarget(s, u);
  if (!target || (fresh && fresh !== target && (fresh.blockerId === u.id || (u.priority === "BACKLINE" && fresh.isBackline && !target.isBackline)))) target = fresh;

  if (!target) {
    u.targetId = null;
    u.idleTime += dt;
    if (u.immobile || u.kind === "TURRET") return;
    const atHome = distance(u.pos, u.home) < 2;
    if (ambush) {
      if (u.idleTime >= AMBUSH_RETURN_SEC) {
        if (atHome) {
          u.state = "HIDDEN";
          u.facing = u.rotation;
        } else startLeap(u, u.home, false, "HIDDEN", LEAP_SEC * 1.4);
      }
      return;
    }
    if (dive && !u.air) {
      if (u.idleTime >= 0.8) startLeap(u, u.home, true, "IDLE", Math.max(0.4, distance(u.pos, u.home) / (u.moveSpeed * 2.5)));
      return;
    }
    if (!atHome) {
      u.state = "RETURN";
      moveToward(u, u.home, moveSpeedOf(u) * dt);
      if (!u.air) u.pos = clampToFloor(s.map, u.pos, u.radii.footprint);
    } else u.state = "IDLE";
    return;
  }

  u.idleTime = 0;
  u.targetId = target.id;
  u.state = "ENGAGE";
  const d = distance(u.pos, target.pos);
  const r = reach(u, target);

  if (d > r) {
    if (u.immobile) return;
    // 뱀파이어: 공중에서 감지 시 지상으로 급강하
    if (dive && u.air) {
      diveTo(s, u, target);
      return;
    }
    // 펜리르: 고속 도약
    if (has(u, "LEAP") && u.leapCd <= 0 && d > r + 8) {
      const land = besidePoint(s, u.pos, target, target.radii.footprint + u.radii.footprint * 0.7, u.radii.footprint, !u.air);
      startLeap(u, land, u.air, "ENGAGE", LEAP_SEC);
      u.leapCd = FENRIR_LEAP_COOLDOWN;
      u.attackCd = 0;
      pushFx(s, { kind: "BOLT", from: { ...u.pos }, to: land, color: "226,232,240", t0: s.time, life: 0.3, width: 4 });
      addShake(s, 1.2, 0.14);
      cue(s, "ROAR");
      return;
    }
    // 사거리 경계까지 접근
    const stop = Math.max(0, r - 3);
    const goal = add(target.pos, scale(normalize(sub(u.pos, target.pos)), stop));
    moveToward(u, goal, moveSpeedOf(u) * dt);
    if (!u.air) u.pos = clampToFloor(s.map, u.pos, u.radii.footprint);
    return;
  }

  if (u.attackCd <= 0) performAttack(s, u, target);
}

function updateTurret(s: BattleState, u: BattleUnit) {
  if (u.attackCd > 0) return;
  const wall = u.mode === "WALL";
  let best: BattleUnit | null = null;
  let bestD = Infinity;
  for (const e of opponents(s, u)) {
    const d = distance(u.pos, e.pos);
    if (d > u.radii.attack + e.radii.footprint) continue;
    // 벽 부착 화염 포탑은 통로 방향 120° 안만 조준
    if (wall && u.shape === "CONE" && angleDiff(angleTo(u.pos, e.pos), u.rotation) > Math.PI / 3) continue;
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  if (!best) return;
  performAttack(s, u, best);
}

/* ------------------------------------------------------------------ */
/* 모험가 AI                                                            */
/* ------------------------------------------------------------------ */

function findBlocker(s: BattleState, e: BattleUnit): BattleUnit | null {
  let best: BattleUnit | null = null;
  let bestD = Infinity;
  for (const a of s.units) {
    if (a.side !== "ALLY" || !a.alive || !a.blocksGround || a.air || a.kind === "TURRET") continue;
    if (a.state === "HIDDEN" || a.leap) continue;
    const d = distance(a.pos, e.pos);
    if (d <= a.radii.footprint + e.radii.footprint + BLOCK_SLACK && d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return best;
}

function pickEnemyTarget(s: BattleState, e: BattleUnit, blocker: BattleUnit | null): { target: BattleUnit | null; pursue: boolean } {
  const foes = opponents(s, e);
  // 웨이브 특성: 원거리 몬스터 우선 추격
  if (e.trait?.kind === "TARGET_RANGED") {
    let pick: BattleUnit | null = null;
    let pd = Infinity;
    for (const f of foes) {
      if (f.kind === "TURRET" || f.radii.attack < RANGED_THRESHOLD) continue;
      const d = distance(e.pos, f.pos);
      if (d <= e.radii.detect * 1.4 + f.radii.footprint && d < pd) {
        pd = d;
        pick = f;
      }
    }
    if (pick) return { target: pick, pursue: true };
  }
  // 기사 · 웨이브 특성(터렛 사냥): 감지 범위 안 터렛 우선 (추격)
  if (e.priority === "TURRET" || e.trait?.kind === "TURRET_HUNT") {
    let turret: BattleUnit | null = null;
    let td = Infinity;
    for (const f of foes) {
      if (f.kind !== "TURRET") continue;
      const d = distance(e.pos, f.pos);
      if (d <= e.radii.detect + f.radii.footprint && d < td) {
        td = d;
        turret = f;
      }
    }
    if (turret) return { target: turret, pursue: true };
  }
  if (blocker && distance(e.pos, blocker.pos) <= reach(e, blocker) + 2) return { target: blocker, pursue: false };
  let best: BattleUnit | null = null;
  let bestScore = Infinity;
  for (const f of foes) {
    const d = distance(e.pos, f.pos);
    if (d > reach(e, f)) continue;
    let score = d;
    if (e.priority === "AIR" && f.air) score -= 1000;
    if (score < bestScore) {
      bestScore = score;
      best = f;
    }
  }
  return { target: best, pursue: false };
}

function updateHealer(s: BattleState, e: BattleUnit): boolean {
  const h = ability(e, "HEAL");
  if (!h || e.attackCd > 0) return false;
  const amount = effectiveAtk(s, e) * h.powerAtkRatio;
  if (h.area) {
    // 성녀: 광역 회복
    const hurt = s.units.filter((a) => a.alive && a.side === e.side && a.hp < a.maxHp && distance(a.pos, e.pos) <= e.radii.aoe);
    if (!hurt.length) return false;
    for (const a of hurt) heal(s, a, amount);
    pushFx(s, { kind: "RING", pos: { ...e.pos }, r: e.radii.aoe, color: "250,204,21", t0: s.time, life: 0.5, fill: true });
    cue(s, "HEAL");
  } else {
    // 힐러: 체력 비율 최저 아군 단일 회복
    let best: BattleUnit | null = null;
    let ratio = 1;
    for (const a of s.units) {
      if (!a.alive || a.side !== e.side || a.hp >= a.maxHp) continue;
      if (distance(a.pos, e.pos) > e.radii.attack + a.radii.footprint) continue;
      const r = a.hp / a.maxHp;
      if (r < ratio) {
        ratio = r;
        best = a;
      }
    }
    if (!best) return false;
    heal(s, best, amount);
    pushFx(s, { kind: "PROJ", from: { ...e.pos }, to: { ...best.pos }, style: "HOLY", color: "190,242,100", t0: s.time, life: 0.28, width: 2.2 });
    cue(s, "HEAL");
  }
  e.attackCd = 1 / e.aspd;
  e.attackAnim = 0.18;
  return true;
}

function marchStep(s: BattleState, e: BattleUnit, dist: number) {
  // 밀려서 이미 지나친 경로점은 건너뛴다 (되돌아가며 정체되는 현상 방지)
  while (e.wp < e.route.length - 1) {
    const a = e.route[e.wp];
    const b = e.route[e.wp + 1];
    const passed = (e.pos.x - a.x) * (b.x - a.x) + (e.pos.y - a.y) * (b.y - a.y) > 0;
    if (!passed && distance(e.pos, lanePoint(e.route, e.wp, e.laneOffset)) > 8) break;
    e.wp++;
  }
  let left = dist;
  for (let guard = 0; guard < 4 && left > 0; guard++) {
    if (e.wp >= e.route.length) break;
    const goal = lanePoint(e.route, e.wp, e.laneOffset);
    const d = distance(e.pos, goal);
    if (d <= left) {
      e.pos = goal;
      left -= d;
      e.wp++;
    } else {
      moveToward(e, goal, left);
      left = 0;
    }
  }
  e.facing = angleTo(e.prevPos, e.pos);
}

/** 공포: 경로를 역주행 */
function retreatStep(e: BattleUnit, dist: number) {
  const prev = Math.max(0, e.wp - 1);
  const goal = lanePoint(e.route, prev, e.laneOffset);
  if (moveToward(e, goal, dist) && e.wp > 1) e.wp--;
}

/** 압착 벽면 넉백: 진행 경로 반대 방향으로 */
function knockBack(s: BattleState, e: BattleUnit, dist: number) {
  retreatStep(e, dist);
  if (!isOnFloor(s.map, e.pos)) e.pos = clampToFloor(s.map, e.pos, e.radii.footprint);
}

/** 함정 감지: 사거리 안 미발동 함정을 해체. 공격했으면 true */
function disarmTrap(s: BattleState, e: BattleUnit): boolean {
  let best: BattleTrap | null = null;
  let bd = Infinity;
  const range = Math.max(e.radii.attack, 30) + 10;
  for (const t of s.traps) {
    if (!t.alive || t.armedAt !== null) continue;
    const d = distance(e.pos, t.pos);
    if (d > range || d >= bd) continue;
    if (d > e.radii.footprint + 24 && !hasLineOfSight(s, e.pos, t.pos)) continue;
    bd = d;
    best = t;
  }
  if (!best) return false;
  if (e.attackCd > 0) return true;
  e.attackCd = 1 / Math.max(0.05, e.aspd);
  e.attackAnim = 0.18;
  e.facing = angleTo(e.pos, best.pos);
  best.alive = false;
  attackFxAt(s, e, best.pos);
  pushFx(s, { kind: "TEXT", pos: { ...best.pos }, text: "해체!", color: "#fca5a5", t0: s.time, life: 0.9, big: true });
  pushFx(s, { kind: "RING", pos: { ...best.pos }, r: 18, color: "252,165,165", t0: s.time, life: 0.4 });
  cue(s, "HIT");
  return true;
}

function attackFxAt(s: BattleState, u: BattleUnit, to: Vec2) {
  const from = visualPos(u);
  if (u.radii.attack >= RANGED_THRESHOLD) {
    pushFx(s, { kind: "PROJ", from, to: { ...to }, style: projStyle(u), color: attackColor(u), t0: s.time, life: Math.min(0.32, 0.1 + distance(from, to) / 900), width: 2 });
  } else {
    pushFx(s, { kind: "SLASH", pos: { ...to }, angle: angleTo(from, to), r: 10, color: attackColor(u), t0: s.time, life: 0.2 });
  }
}

function updateEnemy(s: BattleState, e: BattleUnit, dt: number) {
  if (status(e, "STUN")) {
    e.blockerId = null;
    return;
  }
  if (status(e, "FEAR")) {
    e.blockerId = null;
    retreatStep(e, moveSpeedOf(e) * dt);
    return;
  }

  // 팔라딘: 8초마다 보호막
  const shield = ability(e, "PERIODIC_SHIELD");
  if (shield) {
    e.periodic -= dt;
    if (e.periodic <= 0) {
      e.periodic = shield.intervalSec;
      e.shield = Math.max(e.shield, e.maxHp * shield.maxHpRatio);
      pushFx(s, { kind: "RING", pos: { ...e.pos }, r: e.radii.footprint + 6, color: "226,232,240", t0: s.time, life: 0.5 });
    }
  }
  // 성녀: 6초마다 출혈·독 중 1종 정화
  const cleanse = ability(e, "PERIODIC_CLEANSE");
  if (cleanse) {
    e.periodic -= dt;
    if (e.periodic <= 0) {
      e.periodic = cleanse.intervalSec;
      const near = s.units.filter((a) => a.alive && a.side === e.side && distance(a.pos, e.pos) <= Math.max(e.radii.aoe, e.radii.attack));
      for (let n = 0; n < cleanse.count; n++) {
        let pick: StatusEffectId | null = null;
        let most = 0;
        for (const st of cleanse.statuses) {
          const c = near.filter((a) => status(a, st)).length;
          if (c > most) {
            most = c;
            pick = st;
          }
        }
        if (!pick) break;
        for (const a of near) a.statuses = a.statuses.filter((x) => x.id !== pick);
        pushFx(s, { kind: "RING", pos: { ...e.pos }, r: Math.max(e.radii.aoe, e.radii.attack), color: "254,249,195", t0: s.time, life: 0.6 });
        pushFx(s, { kind: "TEXT", pos: { ...e.pos }, text: `정화(${STATUS_EFFECTS[pick].name})`, color: "#fef9c3", t0: s.time, life: 1 });
      }
    }
  }

  const rooted = !!status(e, "ROOT");
  const blocker = findBlocker(s, e);
  e.blockerId = blocker?.id ?? null;

  let engaged = false;
  let pursueGoal: Vec2 | null = null;
  // 웨이브 특성: 숨은 함정 감지 → 사거리 안이면 공격 1회로 해체
  if (e.trait?.kind === "TRAP_SIGHT" && !blocker && disarmTrap(s, e)) return;
  if (e.isHealer) {
    updateHealer(s, e);
  } else {
    const { target, pursue } = pickEnemyTarget(s, e, blocker);
    if (target) {
      const d = distance(e.pos, target.pos);
      const r = reach(e, target);
      e.targetId = target.id;
      if (d <= r) {
        if (e.attackCd <= 0) performAttack(s, e, target);
        // 원거리는 이동하며 사격한다 (멈춰 서면 사거리 밖 아군과 교착). 터렛 공략 중인 기사만 정지.
        if (pursue) engaged = true;
      } else if (pursue) {
        pursueGoal = add(target.pos, scale(normalize(sub(e.pos, target.pos)), Math.max(0, r - 3)));
      }
    } else e.targetId = null;
  }

  if (rooted || blocker || engaged) return;
  const speed = moveSpeedOf(e) * dt;
  if (pursueGoal) {
    moveToward(e, pursueGoal, speed);
    if (!isOnFloor(s.map, e.pos)) e.pos = clampToFloor(s.map, e.pos, e.radii.footprint);
    return;
  }
  marchStep(s, e, speed);

  // 코어 도달
  if (e.wp >= e.route.length || distance(e.pos, s.map.corePoint) <= CORE_RADIUS + e.radii.footprint * 0.5) {
    e.alive = false;
    e.leaked = true;
    s.leaks++;
    if (e.waveIndex >= 0) {
      s.waveResolved[e.waveIndex]++;
      s.waveLeaks[e.waveIndex]++;
    }
    const dmg = e.isBoss ? CORE_LEAK_DAMAGE.FLOOR_BOSS : e.isHero ? CORE_LEAK_DAMAGE.HERO : CORE_LEAK_DAMAGE.BASIC;
    // 유물: 수호 봉인 — 전투당 첫 통과 1회 코어 피해 무효 (층 보스 제외, 통과 수에는 포함)
    if (!e.isBoss && !s.sealUsed && s.relics.has("guardian-seal")) {
      s.sealUsed = true;
      s.events.push({ kind: "CORE_HIT", sealed: true, name: e.name, damage: 0, hero: e.isHero || e.isBoss });
      pushFx(s, { kind: "RING", pos: { ...s.map.corePoint }, r: 34, color: "125,211,252", t0: s.time, life: 0.6, fill: true });
      pushFx(s, { kind: "TEXT", pos: { x: s.map.corePoint.x, y: s.map.corePoint.y - 22 }, text: "수호 봉인!", color: "#7dd3fc", t0: s.time, life: 1.1, big: true });
      cue(s, "HEAL");
      return;
    }
    s.coreHp = Math.max(0, s.coreHp - dmg);
    s.coreHitAt = s.time;
    s.events.push({ kind: "CORE_HIT", sealed: false, name: e.name, damage: dmg, hero: e.isHero || e.isBoss });
    addShake(s, 2.2, 0.22);
    cue(s, "CORE");
    pushFx(s, { kind: "RING", pos: { ...s.map.corePoint }, r: 30, color: "248,113,113", t0: s.time, life: 0.5, fill: true });
    pushFx(s, { kind: "TEXT", pos: { x: s.map.corePoint.x, y: s.map.corePoint.y - 22 }, text: `코어 -${dmg}`, color: "#f87171", t0: s.time, life: 1, big: true });
  }
}

/* ------------------------------------------------------------------ */
/* 함정 발동 (매복 / 설치)                                               */
/* ------------------------------------------------------------------ */

function updateTraps(s: BattleState) {
  const enemies = s.units.filter((e) => e.side === "ENEMY" && e.alive && !e.air);
  for (const t of s.traps) {
    if (!t.alive) continue;
    const def = TRAPS[t.defId];
    const trig = def.radii.trigger ?? 0;
    // 지연 발동: 점화 후 지연 시간이 지나면 그 자리에서 터진다 (대기 중 다른 적이 밟아도 무시)
    if (t.armedAt !== null) {
      t.spotted = false;
      if (s.time >= t.armedAt + t.delay) {
        t.alive = false;
        fireTrap(s, t, enemies);
      }
      continue;
    }
    // 함정 감지 특성 모험가 근처 → 발각 표시
    t.spotted = enemies.some((e) => e.trait?.kind === "TRAP_SIGHT" && distance(e.pos, t.pos) <= e.radii.detect + 20);
    let fired = false;
    if (def.shape === "SPAN_LINE" && t.spanEnd) {
      // 인계철선: 이동 선분 교차 또는 선분 접촉
      fired = enemies.some(
        (e) => segmentsIntersect(e.prevPos, e.pos, t.pos, t.spanEnd!) || distanceToSegment(e.pos, t.pos, t.spanEnd!) <= trig + e.radii.footprint * 0.5,
      );
    } else if (def.shape === "RECT_ALONG_NORMAL" && t.box) {
      fired = enemies.some((e) => pointInQuad(e.pos, t.box!));
    } else {
      fired = enemies.some((e) => distance(e.pos, t.pos) <= trig + e.radii.footprint * 0.5);
    }
    if (!fired) continue;
    if (t.delay > 0) {
      t.armedAt = s.time;
      pushFx(s, { kind: "TEXT", pos: { x: t.pos.x, y: t.pos.y - 12 }, text: `${t.delay}초`, color: "#fde68a", t0: s.time, life: 0.7 });
      cue(s, "HIT");
      continue;
    }
    t.alive = false;
    fireTrap(s, t, enemies);
  }
}

function pointInQuad(p: Vec2, q: Vec2[]): boolean {
  let sign = 0;
  for (let i = 0; i < q.length; i++) {
    const a = q[i];
    const b = q[(i + 1) % q.length];
    const c = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    if (c === 0) continue;
    const sg = Math.sign(c);
    if (sign === 0) sign = sg;
    else if (sg !== sign) return false;
  }
  return true;
}

function fireTrap(s: BattleState, t: BattleTrap, enemies: BattleUnit[]) {
  const def = TRAPS[t.defId];
  const aoe = t.aoe;
  const src = `t${t.id}`;
  const applyAll = (e: BattleUnit, withStatus = true) => {
    for (const a of def.abilities) {
      if (a.kind === "APPLY_STATUS") {
        if (withStatus) applyStatus(s, e, a.status, t.atk, src, a.durationSec);
      } else if (a.kind === "LINGER_DOT") applyLingerDot(s, e, t.defId, a, t.atk, src);
    }
  };
  switch (t.defId) {
    case "poison-gas": {
      // 폭발 범위 안의 적 중독 — 5초간 초당 ATK (적을 따라다니는 지속 피해)
      pushFx(s, { kind: "BLAST", pos: { ...t.pos }, r: aoe, color: "132,204,22", t0: s.time, life: 0.5, seed: t.id });
      pushFx(s, { kind: "RING", pos: { ...t.pos }, r: aoe, color: "132,204,22", t0: s.time, life: 0.7, fill: true });
      cue(s, "POISON");
      for (const e of enemies) {
        if (distance(e.pos, t.pos) > aoe + e.radii.footprint * 0.5) continue;
        applyAll(e);
      }
      return;
    }
    case "fire-tripwire": {
      const a = t.pos;
      const b = t.spanEnd ?? t.pos;
      const len = distance(a, b);
      const n = Math.max(2, Math.ceil(len / 22));
      for (let i = 0; i <= n; i++) {
        const p = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n };
        pushFx(s, { kind: "BLAST", pos: p, r: aoe, color: "249,115,22", t0: s.time + i * 0.035, life: 0.45, seed: t.id * 31 + i });
      }
      addShake(s, 1.8, 0.2);
      cue(s, "EXPLOSION");
      cue(s, "FIRE");
      for (const e of enemies) {
        if (distanceToSegment(e.pos, a, b) > aoe + e.radii.footprint * 0.5) continue;
        dealDamage(s, null, e, t.atk, def.damageNature, { srcKey: src });
        applyAll(e);
      }
      return;
    }
    case "crusher-wall": {
      const box = t.box ?? [];
      if (box.length === 4) {
        const base = { x: (box[0].x + box[3].x) / 2, y: (box[0].y + box[3].y) / 2 };
        const far = { x: (box[1].x + box[2].x) / 2, y: (box[1].y + box[2].y) / 2 };
        pushFx(s, { kind: "CRUSH", base, angle: angleTo(base, far), depth: distance(base, far), halfWidth: distance(box[0], box[3]) / 2, t0: s.time, life: 0.6 });
      }
      addShake(s, 2.4, 0.22);
      cue(s, "CRUSH");
      const kb = def.abilities.find((x) => x.kind === "KNOCKBACK");
      for (const e of enemies) {
        if (!pointInQuad(e.pos, box) && distance(e.pos, t.pos) > aoe) continue;
        dealDamage(s, null, e, t.atk, def.damageNature, { srcKey: src });
        if (kb && kb.kind === "KNOCKBACK" && e.alive) knockBack(s, e, kb.distance);
      }
      return;
    }
    default: {
      if (t.defId === "lightning-trap") {
        pushFx(s, { kind: "LIGHTNING", from: { x: t.pos.x + (s.rng() - 0.5) * 30, y: t.pos.y - 120 }, to: { ...t.pos }, color: "253,224,71", t0: s.time, life: 0.4, seed: t.id });
        pushFx(s, { kind: "RING", pos: { ...t.pos }, r: aoe, color: "253,224,71", t0: s.time, life: 0.45, fill: true });
        addShake(s, 2, 0.18);
        cue(s, "LIGHTNING");
      } else if (t.defId === "spike-floor") {
        pushFx(s, { kind: "SPIKES", pos: { ...t.pos }, r: aoe, t0: s.time, life: 0.55, seed: t.id });
        cue(s, "SLASH");
        cue(s, "HIT");
      } else {
        pushFx(s, { kind: "BLAST", pos: { ...t.pos }, r: aoe, color: "251,146,60", t0: s.time, life: 0.55, seed: t.id });
        addShake(s, 2.2, 0.2);
        cue(s, "EXPLOSION");
      }
      const hitSet = new Set<number>();
      const queue: BattleUnit[] = [];
      /** 연쇄 순번 (직접 맞은 적은 0) */
      const jumpNo = new Map<number, number>();
      for (const e of enemies) {
        if (distance(e.pos, t.pos) > aoe + e.radii.footprint * 0.5) continue;
        hitSet.add(e.id);
        queue.push(e);
      }
      // 연쇄 (벼락): 맞은 적에서 jumpRange 안의 다른 적에게 번진다 — 같은 적은 이 함정에 1회만
      const chain = def.abilities.find((a) => a.kind === "CHAIN");
      if (chain && chain.kind === "CHAIN") {
        for (let i = 0; i < queue.length; i++) {
          const from = queue[i];
          for (const e of enemies) {
            if (hitSet.has(e.id) || distance(e.pos, from.pos) > chain.jumpRange + e.radii.footprint * 0.5) continue;
            hitSet.add(e.id);
            queue.push(e);
            jumpNo.set(e.id, jumpNo.size + 1);
            const delay = Math.min(0.4, i * 0.04);
            pushFx(s, { kind: "BEAM", from: visualPos(from), to: visualPos(e), color: "253,224,71", t0: s.time + delay, life: 0.3, width: 3 });
            pushFx(s, { kind: "RING", pos: { ...e.pos }, r: 14, color: "253,224,71", t0: s.time + delay, life: 0.3, fill: true });
          }
        }
      }
      const maxJumps = chain && chain.kind === "CHAIN" ? (chain.statusMaxJumps ?? Infinity) : Infinity;
      for (const e of queue) {
        dealDamage(s, null, e, t.atk, def.damageNature, { srcKey: src });
        // 벼락: 연쇄 statusMaxJumps 번째까지만 기절
        applyAll(e, (jumpNo.get(e.id) ?? 0) <= maxJumps);
      }
    }
  }
}

function updateZones(s: BattleState, dt: number) {
  for (const z of s.zones) {
    z.remaining -= dt;
    for (const e of s.units) {
      if (e.side !== "ENEMY" || !e.alive || e.air) continue;
      if (distance(e.pos, z.pos) > z.radius + e.radii.footprint * 0.5) continue;
      const poisonBoost = z.status === "POISON" && s.relics.has("viper-fang") ? 1 + RELIC_FX.poisonDmg : 1;
      const dealt = dealDamage(s, null, e, z.dps * poisonBoost * dt, "TRUE", { srcKey: z.srcKey });
      const k = z.status === "POISON" ? "POISON" : "BURN";
      e.dotAcc[k] = (e.dotAcc[k] ?? 0) + dealt;
      // 장판 표식 (독: 치유 감소 50%) — 피해는 장판이 직접 주므로 casterAtk 0
      applyStatus(s, e, z.status, 0, `z${z.id}`, 0.5);
    }
  }
  s.zones = s.zones.filter((z) => z.remaining > 0);
}

/* ------------------------------------------------------------------ */
/* 스킬 (SPEC §10)                                                      */
/* ------------------------------------------------------------------ */

/** 군주 스킬 슬롯 상태 */
export function lordSkill(s: BattleState, id: SkillId): LordSkillState | undefined {
  return s.lord?.skills.find((k) => k.id === id);
}

export type CastFail = "NO_SKILL" | "NOT_READY" | "ENDED" | "LORD_DOWN" | "NO_TARGET";

/** 대상 최대 HP 비율 피해 — 일반 모험가 / 영웅·층 보스 비율이 다르다 */
function skillHit(s: BattleState, e: BattleUnit, id: SkillId, k: number, color: string) {
  const def = SKILLS[id];
  const ratio = (e.isHero || e.isBoss ? def.heroRatio : def.basicRatio) * k * skillPower(s);
  dealDamage(s, null, e, e.maxHp * ratio, "TRUE", { text: true, color, skill: true, srcKey: s.lord ? "lord" : undefined });
}

function enemiesNear(s: BattleState, pos: Vec2, r: number): BattleUnit[] {
  return s.units.filter((e) => e.side === "ENEMY" && e.alive && distance(e.pos, pos) <= r + e.radii.footprint * 0.5);
}

/** 군주 스킬 시전 — 재사용 대기마다 반복 사용. 군주가 쓰러져 있으면 불가 */
export function castSkill(s: BattleState, id: SkillId, pos: Vec2): CastFail | null {
  const slot = lordSkill(s, id);
  if (!slot) return "NO_SKILL";
  if (s.outcome) return "ENDED";
  if (slot.remaining > 0) return "NOT_READY";
  const lordU = lordUnit(s);
  if (!lordU) return "LORD_DOWN";
  const def = SKILLS[id];
  switch (id) {
    case "meteor": {
      s.activeSkills.push({ id, pos: { ...pos }, at: s.time + METEOR_DELAY_SEC, t0: s.time });
      pushFx(s, { kind: "WARN", pos: { ...pos }, r: def.radius, color: "251,146,60", t0: s.time, life: METEOR_DELAY_SEC });
      pushFx(s, { kind: "PROJ", from: { x: pos.x - 90, y: pos.y - 260 }, to: { ...pos }, style: "FIRE", color: "251,146,60", t0: s.time, life: METEOR_DELAY_SEC, width: 9 });
      cue(s, "FIRE");
      break;
    }
    case "chain-lightning": {
      const first = enemiesNear(s, pos, def.radius).sort((a, b) => distance(a.pos, pos) - distance(b.pos, pos))[0];
      if (!first) return "NO_TARGET";
      const hit = new Set<number>();
      let cur: BattleUnit | undefined = first;
      let k = 1;
      pushFx(s, { kind: "LIGHTNING", from: { x: first.pos.x + 10, y: first.pos.y - 140 }, to: visualPos(first), color: "196,181,253", t0: s.time, life: 0.4, seed: first.id });
      for (let i = 0; i < CHAIN_MAX_TARGETS && cur; i++) {
        hit.add(cur.id);
        skillHit(s, cur, id, k, "#c4b5fd");
        pushFx(s, { kind: "RING", pos: { ...cur.pos }, r: 14, color: "196,181,253", t0: s.time + i * 0.05, life: 0.3, fill: true });
        const from: BattleUnit = cur;
        cur = s.units
          .filter((e) => e.side === "ENEMY" && e.alive && !hit.has(e.id) && distance(e.pos, from.pos) <= CHAIN_JUMP_RANGE)
          .sort((a, b) => distance(a.pos, from.pos) - distance(b.pos, from.pos))[0];
        if (cur) pushFx(s, { kind: "BEAM", from: visualPos(from), to: visualPos(cur), color: "196,181,253", t0: s.time + i * 0.05, life: 0.3, width: 3 });
        k *= CHAIN_DECAY;
      }
      addShake(s, 1.8, 0.2);
      cue(s, "LIGHTNING");
      break;
    }
    case "frost-storm": {
      pushFx(s, { kind: "BLAST", pos: { ...pos }, r: def.radius, color: "125,211,252", t0: s.time, life: 0.6, seed: Math.round(pos.x) });
      pushFx(s, { kind: "RING", pos: { ...pos }, r: def.radius, color: "186,230,253", t0: s.time, life: 0.9, fill: true });
      for (const e of enemiesNear(s, pos, def.radius)) {
        skillHit(s, e, id, 1, "#7dd3fc");
        applyStatus(s, e, "SLOW", 0, "skill", FROST_SLOW_SEC);
      }
      addShake(s, 1.4, 0.18);
      cue(s, "MAGIC");
      break;
    }
    case "tornado": {
      s.activeSkills.push({ id, pos: { ...pos }, at: s.time + TORNADO_SEC, t0: s.time });
      cue(s, "ROAR");
      break;
    }
    case "roar": {
      for (const a of s.units) {
        if (a.side !== "ALLY" || !a.alive || distance(a.pos, lordU.pos) > def.radius) continue;
        a.atkBuffUntil = s.time + ROAR_SEC;
      }
      pushFx(s, { kind: "RING", pos: { ...lordU.pos }, r: def.radius, color: "250,204,21", t0: s.time, life: 0.8 });
      pushFx(s, { kind: "RING", pos: { ...lordU.pos }, r: def.radius * 0.6, color: "253,224,71", t0: s.time, life: 0.6, fill: true });
      pushFx(s, { kind: "TEXT", pos: { x: lordU.pos.x, y: lordU.pos.y - 34 }, text: "사냥의 포효!", color: "#fde047", t0: s.time, life: 1.1, big: true });
      addShake(s, 1.6, 0.2);
      cue(s, "ROAR");
      break;
    }
    case "entangle": {
      pushFx(s, { kind: "RING", pos: { ...pos }, r: def.radius, color: "132,204,22", t0: s.time, life: 0.9, fill: true });
      pushFx(s, { kind: "SPIKES", pos: { ...pos }, r: def.radius * 0.8, t0: s.time, life: 0.7, seed: Math.round(pos.y * 3) });
      for (const e of enemiesNear(s, pos, def.radius)) {
        skillHit(s, e, id, 1, "#a3e635");
        if (e.alive && !e.air) applyStatus(s, e, "ROOT", 0, "skill", ENTANGLE_ROOT_SEC);
      }
      addShake(s, 1.2, 0.16);
      cue(s, "POISON");
      break;
    }
  }
  slot.remaining = slot.cooldown;
  s.stats.skillCasts++;
  return null;
}

function updateSkills(s: BattleState, dt: number) {
  if (!s.activeSkills.length) return;
  for (const a of s.activeSkills) {
    const def = SKILLS[a.id];
    if (a.id === "meteor" && s.time >= a.at) {
      pushFx(s, { kind: "BLAST", pos: { ...a.pos }, r: def.radius * 1.2, color: "251,146,60", t0: s.time, life: 0.6, seed: Math.round(a.pos.x * 3) });
      for (const e of enemiesNear(s, a.pos, def.radius)) skillHit(s, e, a.id, 1, "#fb923c");
      addShake(s, 3.2, 0.3);
      cue(s, "EXPLOSION");
    } else if (a.id === "tornado") {
      // 2초에 걸쳐 피해를 나눠 주고 경로 뒤로 밀어낸다
      const k = dt / TORNADO_SEC;
      for (const e of enemiesNear(s, a.pos, def.radius)) {
        const ratio = (e.isHero || e.isBoss ? def.heroRatio : def.basicRatio) * k * skillPower(s);
        e.skillAcc += dealDamage(s, null, e, e.maxHp * ratio, "TRUE", { text: false, skill: true, srcKey: s.lord ? "lord" : undefined });
        if (e.alive && !e.air) knockBack(s, e, TORNADO_PUSH_PER_SEC * dt);
      }
    }
  }
  s.activeSkills = s.activeSkills.filter((a) => s.time < a.at);
}

/* ------------------------------------------------------------------ */
/* 메인 스텝                                                            */
/* ------------------------------------------------------------------ */

function resolveSeparation(s: BattleState) {
  const ground = s.units.filter((u) => u.alive && u.side === "ENEMY" && !u.air);
  for (let i = 0; i < ground.length; i++) {
    for (let j = i + 1; j < ground.length; j++) {
      const a = ground[i];
      const b = ground[j];
      const min = (a.radii.footprint + b.radii.footprint) * 0.8;
      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      const d = Math.hypot(dx, dy);
      if (d >= min || d < 1e-4) continue;
      const push = ((min - d) / d) * 0.25;
      a.pos = { x: a.pos.x - dx * push, y: a.pos.y - dy * push };
      b.pos = { x: b.pos.x + dx * push, y: b.pos.y + dy * push };
    }
  }
  for (const u of ground) if (!isOnFloor(s.map, u.pos)) u.pos = clampToFloor(s.map, u.pos, u.radii.footprint);
}

function updateWaves(s: BattleState) {
  while (s.spawnQueue.length && s.spawnQueue[0].time <= s.time) spawnAdventurer(s, s.spawnQueue.shift()!);
  if (s.nextWaveAt === null) return;
  const w = s.activeWave;
  const allOut = !s.spawnQueue.some((e) => e.wave === w);
  // 현재 웨이브를 모두 처리하면 남은 대기 시간이 최대 5초로 줄어든다
  if (allOut && s.waveResolved[w] >= s.waveTotals[w]) s.nextWaveAt = Math.min(s.nextWaveAt, s.time + WAVE_CLEARED_GAP_SEC);
  if (s.time >= s.nextWaveAt) startWave(s);
}

function updateLord(s: BattleState, dt: number) {
  const lord = s.lord;
  if (!lord) return;
  for (const k of lord.skills) k.remaining = Math.max(0, k.remaining - dt);
  if (lord.unitId === null && lord.respawnAt !== null && s.time >= lord.respawnAt) {
    spawnLord(s);
    s.events.push({ kind: "LORD_UP" });
  }
}

/** 고정 스텝 1회 */
export function stepBattle(s: BattleState, dt: number) {
  if (s.outcome) return;
  s.time += dt;
  // 마력 재생 (마력 샘 안의 군주: 2배)
  gainMana(s, s.manaRegen * (lordInWell(s) ? 2 : 1) * dt);
  updateWaves(s);
  updateLord(s, dt);
  updateGimmick(s);
  updateSkills(s, dt);

  for (const u of s.units) {
    if (!u.alive) continue;
    u.prevPos = { ...u.pos };
    u.attackCd -= dt;
    u.leapCd -= dt;
    u.hitFlash = Math.max(0, u.hitFlash - dt);
    u.attackAnim = Math.max(0, u.attackAnim - dt);
  }

  for (const u of s.units) {
    if (!u.alive) continue;
    tickStatuses(s, u, dt);
    if (!u.alive) continue;
    if (u.leap) {
      const l = u.leap;
      l.t += dt;
      const k = Math.min(1, l.t / l.dur);
      u.pos = { x: l.from.x + (l.to.x - l.from.x) * k, y: l.from.y + (l.to.y - l.from.y) * k };
      if (k >= 1) {
        u.leap = null;
        u.air = l.landAir;
        u.state = l.then;
        u.idleTime = 0;
        if (l.then === "HIDDEN") u.facing = u.rotation;
      }
      continue;
    }
    if (u.side === "ENEMY") updateEnemy(s, u, dt);
    else if (u.kind === "TURRET") updateTurret(s, u);
    else updateAlly(s, u, dt);
  }

  updateTraps(s);
  updateZones(s, dt);
  resolveSeparation(s);

  // 죽은 개체 정리 (렌더 페이드용으로 잠시 남기지 않고 즉시 제거)
  if (s.units.some((u) => !u.alive)) s.units = s.units.filter((u) => u.alive);
  s.fx = s.fx.filter((f) => s.time - f.t0 <= f.life);

  // 승패 판정
  if (s.coreHp <= 0) s.outcome = "DEFEAT";
  else if (s.activeWave >= s.totalWaves - 1 && !s.spawnQueue.length && !s.units.some((u) => u.side === "ENEMY")) s.outcome = "VICTORY";
}

/* ------------------------------------------------------------------ */
/* 진행 정보                                                            */
/* ------------------------------------------------------------------ */

/** 시작된 웨이브 수 (1-base 표시용, 0 = 첫 웨이브 대기) */
export function currentWave(s: BattleState): number {
  let n = 0;
  for (const ws of s.waveStarts) if (ws <= s.time) n++;
  return n;
}

/** 다음 웨이브 시작까지 남은 초 (없으면 null) */
export function nextWaveIn(s: BattleState): number | null {
  // 아직 시작하지 않은 웨이브(Infinity)는 건너뛴다
  const ws = s.waveStarts.find((w) => w > s.time && Number.isFinite(w));
  if (ws !== undefined) return ws - s.time;
  return s.nextWaveAt === null ? null : Math.max(0, s.nextWaveAt - s.time);
}

/** 패배 보상용: 처리한 웨이브 / 전체 웨이브 */
export function waveClearRatio(s: BattleState): number {
  if (!s.totalWaves) return 0;
  return wavesCleared(s) / s.totalWaves;
}

/** 결과 판정용 전투 통계 */
export function battleStats(s: BattleState): BattleStats {
  return { ...s.stats, leaks: s.leaks, summoned: { ...s.stats.summoned } };
}

export function enemiesRemaining(s: BattleState): number {
  return s.spawnQueue.length + s.units.filter((u) => u.side === "ENEMY").length;
}

/* ------------------------------------------------------------------ */
/* requestAnimationFrame 고정 타임스텝 루프                               */
/* ------------------------------------------------------------------ */

export interface BattleLoopOptions {
  getSpeed: () => number;
  isPaused: () => boolean;
  /** 매 프레임 (시뮬레이션 후) */
  onFrame?: (s: BattleState) => void;
  /** 승패 확정 시 1회 */
  onEnd?: (outcome: BattleOutcome, s: BattleState) => void;
}

/**
 * - 실시간 dt 를 MAX_FRAME_DT 로 클램핑한 뒤 배속을 곱해 누적, FIXED_DT 단위로 소모한다.
 * - 반환값: 루프 정지 함수
 */
export function createBattleLoop(s: BattleState, opts: BattleLoopOptions): () => void {
  let raf = 0;
  let last = -1;
  let acc = 0;
  let ended = false;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const real = last < 0 ? 0 : Math.min(MAX_FRAME_DT, Math.max(0, (now - last) / 1000));
    last = now;
    if (!opts.isPaused() && !s.outcome && s.hitStop > 0) {
      // 영웅 · 보스 처치 정지 연출 (실시간 기준)
      s.hitStop = Math.max(0, s.hitStop - real);
    } else if (!opts.isPaused() && !s.outcome) {
      // 전투 기준 템포 (SPEC §4.1.3): 1x 에서도 전투 시계는 실제 시간의 BATTLE_TEMPO 배로 흐른다
      acc += real * Math.max(0, opts.getSpeed()) * BATTLE_TEMPO;
      let steps = 0;
      const maxSteps = Math.ceil((MAX_FRAME_DT * 3) / FIXED_DT) + 1;
      while (acc >= FIXED_DT && steps < maxSteps && !s.outcome) {
        stepBattle(s, FIXED_DT);
        acc -= FIXED_DT;
        steps++;
      }
      if (steps >= maxSteps) acc = 0;
    }
    opts.onFrame?.(s);
    if (s.outcome && !ended) {
      ended = true;
      opts.onEnd?.(s.outcome, s);
    }
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
