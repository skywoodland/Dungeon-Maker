/**
 * 모험가 출입금지 (구 Dungeon Maker v4) — 전투 엔진 (헤드리스 · 결정적)
 * 기준 문서: docs/SPEC_V4.md §4 ~ §10
 *
 * - 렌더링과 분리된 순수 상태 + stepBattle(dt). 브라우저와 시뮬레이터가 같은 코드를 쓴다.
 * - 난수는 상태 안의 시드 PRNG 로만 뽑는다 (같은 입력 = 같은 결과).
 */

import { CARD_ELEMENT, STATUS_ELEMENT, affinityMul } from "../data/affinity";
import {
  BLEED_BOSS_RATIO,
  BLEED_MAX_STACKS,
  BLEED_RATIO,
  BOSS_CC_RATIO,
  BURN_ATK_RATIO,
  DEFAULT_SLOW,
  EARLY_CALL_MANA_PER_SEC,
  EARLY_CALL_MIN_ELAPSED,
  EARLY_CALL_SPAWN_RATIO,
  ENEMIES,
  LICH_SKELETON,
  LORDS,
  LORD_IDLE_SEC,
  LORD_REGEN,
  LORD_REGEN_IDLE,
  LORD_RESPAWN_SEC,
  LORD_IV_BLOCK_ADD,
  LORD_IV_SKILL_MUL,
  LORD_TIER_COST,
  LORD_TIER_STAT,
  MANA_REGEN,
  MONSTERS,
  MONSTER_LEASH,
  MONSTER_RESPAWN_SEC,
  POISON_ATK_RATIO,
  POISON_HEAL_CUT,
  PREP_SEC,
  PREP_FIRST_SEC,
  RALLY_RANGE,
  RECALL_REFUND,
  SKILLS,
  STATUS,
  SUBCORE_BASE_HP,
  SUBCORE_COMMAND,
  SUBCORE_HEAL_RATIO,
  SUBCORE_REBUILD_COST,
  SUBCORE_REBUILD_SEC,
  SUBCORE_REGEN,
  SUBCORE_SAFE_RADIUS,
  TIER_COST,
  TIER_SIZE,
  TIER_STAT,
  TRAPS,
  TURRET_REBUILD_SEC,
  WAVE_CLEARED_GAP_SEC,
  WAVE_GAP_SEC,
  PARTY_DR,
  HUNTER_DETECT,
  HUNTER_GIVE_UP,
  STAGE_HP_TUNE,
  MONSTER_IDS,
  TRAP_IDS,
  PACK_RADIUS,
  PACK_ATK_STEP,
  PACK_MAX,
  CHAIN_TEXT_GAP,
} from "../data/balance";
import { BOONS, BOON_IDS, type BoonId, type BoonPick } from "../data/boons";
import { CORE_RADIUS, SIDE_MAX, SIDE_MIN, SPAWN_RADIUS, SUBCORE_RADIUS, distToPath, mulberry32, nearestPathPoint, resolveMap } from "../data/maps";
import { talentEffects, type TalentEffects } from "../data/talents";
import { distance } from "../lib/geometry";
import type {
  Element,
  AttackShape,
  Branch,
  BossSkill,
  CardRef,
  DamageNature,
  Deck,
  EnemyId,
  LordId,
  Mods,
  MonsterDef,
  OnHit,
  ResolvedMap,
  ResolvedRoute,
  SkillId,
  StageDef,
  StatusId,
  TalentRanks,
  Tier,
  TrapDef,
  Vec2,
} from "../types/game";

/* ------------------------------------------------------------------ */
/* 타입                                                                 */
/* ------------------------------------------------------------------ */

export const FIXED_DT = 1 / 60;

export type Side = "ALLY" | "ENEMY";
export type UnitKind = "MONSTER" | "TURRET" | "LORD" | "SUMMON" | "ENEMY";

export interface Status {
  id: StatusId;
  t: number;
  stacks: number;
  power: number;
  casterAtk: number;
}

export interface Unit {
  uid: number;
  side: Side;
  kind: UnitKind;
  defId: string;
  name: string;
  pos: Vec2;
  hp: number;
  maxHp: number;
  atk: number;
  aspd: number;
  range: number;
  detect: number;
  move: number;
  size: number;
  armor: number;
  mr: number;
  shape: AttackShape;
  aoe: number;
  nature: DamageNature;
  canHitAir: boolean;
  flying: boolean;
  blockCap: number;
  blocking: number[];
  blockedBy: number;
  target: number;
  cd: number;
  statuses: Status[];
  shield: number;
  shieldT: number;
  dead: boolean;
  respawnAt: number;
  facing: 1 | -1;
  attackT: number;
  hurtT: number;
  /** 마지막 피격 방향(-1 왼쪽에서 맞음 → 오른쪽으로 밀림 반대) — 렌더 반동용 */
  hurtDir: number;
  lastHurt: number;
  /** "면역" 글자 간격 */
  immuneTextT: number;
  hits: number;
  mods: Mods;
  atkBuff: number;
  atkBuffT: number;
  /** 패거리 (12-17 ④): 근처 같은 몬스터 수(최대 3) · 공격 배율 */
  pack: number;
  packMul: number;
  /** 속성 연쇄 글자 간격 */
  chainT: number;
  // 아군
  post: Vec2;
  home: Vec2;
  tier: Tier;
  branch?: Branch;
  invested: number;
  command: number;
  card?: CardRef;
  undyingUsed: boolean;
  undyingT: number;
  summonCd: number;
  summons: number[];
  owner: number;
  leaping: boolean;
  moveTo: Vec2 | null;
  // 적
  route: number;
  dist: number;
  lane: number;
  nextSub: number;
  state: "MARCH" | "SIEGE" | "DETOUR" | "RETURN" | "SHOOT" | "IDLE";
  detourTarget: number | string | null;
  bounty: number;
  lives: number;
  evasion: number;
  /** 밀쳐진 시각 — 가시 바닥 연계 (v5) */
  knockedAt: number;
  /** 아직 밀려날 남은 경로 거리 — 넉백을 한 프레임 순간이동 대신 짧게 미끄러뜨린다 */
  knockLeft: number;
  /** 맵 기믹 공속 배율 (광산 마력 수정) */
  gimmickAspd: number;
  bossCds: number[];
  bossFlags: Record<string, boolean>;
  invulnT: number;
  healCd: number;
  shieldCd: number;
  blinkCd: number;
  enraged: boolean;
  isBoss: boolean;
  isHero: boolean;
  backline: boolean;
  sprite: string;
  spriteScale: number;
  /** 파티 id (-1 = 없음) · 선두 여부 */
  party: number;
  partyLead: boolean;
}

export type TrapState = "ARMED" | "FUSE" | "REARM" | "IDLE";

export interface Trap {
  uid: number;
  defId: string;
  name: string;
  pos: Vec2;
  tier: Tier;
  branch?: Branch;
  mods: Mods;
  state: TrapState;
  timer: number;
  delay: number;
  invested: number;
  command: number;
  card: CardRef;
  bursts: number;
  /** 압착 벽: 내려칠 길 위 지점 */
  strike?: Vec2;
  size: number;
  /** 지속 장판 (가시) 출혈 부여 쿨 */
  tickMap: Map<number, number>;
  slamT: number;
  /** 압착 벽은 유닛(HP)도 함께 가진다 */
  bodyUid?: number;
}

export interface SubCore {
  id: string;
  pos: Vec2;
  hp: number;
  maxHp: number;
  state: "ALIVE" | "RUIN" | "BUILDING";
  buildT: number;
  attackedAt: number;
}

export interface Projectile {
  id: number;
  pos: Vec2;
  target: number;
  targetPos: Vec2;
  speed: number;
  dmg: number;
  nature: DamageNature;
  aoe: number;
  source: number;
  side: Side;
  onHit: OnHit[];
  style: "ARROW" | "ORB" | "FIRE" | "BOLT" | "HOLY" | "STONE";
  canHitAir: boolean;
  chain: number;
  crit: boolean;
}

export interface GroundZone {
  id: number;
  kind: "POISON" | "FIRE" | "SPRING" | "METEOR_WARN" | "ENEMY_METEOR";
  pos: Vec2;
  radius: number;
  t: number;
  dur: number;
  dps: number;
  side: Side;
  slow?: number;
  vulnerable?: number;
  delay?: number;
  payload?: number;
  power?: number;
  /** 피해 기여 키 (함정 장판) */
  tag?: string;
  /** 독 구름이 불에 붙어 화염 장판이 됨 (속성 연쇄) */
  ignited?: boolean;
}

export interface FloatText {
  pos: Vec2;
  text: string;
  color: string;
  t0: number;
  size: number;
  /** 피해 숫자 연출 (팝 · 치명) */
  kind?: "dmg" | "crit" | "combo";
}

export type FxKind = "HIT" | "BOOM" | "ZAP" | "HEAL" | "SUMMON" | "UPGRADE" | "DEATH" | "SLAM" | "LEAP" | "BLINK" | "SHIELD" | "ROAR" | "WAVE" | "CONE" | "LINE" | "COIN" | "CHAIN";

export interface Fx {
  kind: FxKind;
  pos: Vec2;
  to?: Vec2;
  t0: number;
  dur: number;
  r: number;
  color: string;
  points?: Vec2[];
  angle?: number;
  /** DEATH: 쓰러지는 적 스프라이트 */
  sprite?: string;
  spriteR?: number;
  flip?: boolean;
  lift?: number;
}

export type BattleEvent =
  | { kind: "WAVE_START"; wave: number; early: boolean; bonus: number }
  | { kind: "LEAK"; name: string; lives: number; boss?: boolean; cart?: boolean }
  | { kind: "CART"; mana: number }
  | { kind: "GIMMICK"; text: string }
  | { kind: "SUBCORE_HIT"; id: string }
  | { kind: "SUBCORE_LOST"; id: string }
  | { kind: "SUBCORE_REBUILT"; id: string }
  | { kind: "LORD_DOWN" }
  | { kind: "LORD_BACK" }
  | { kind: "HERO"; name: string }
  | { kind: "BOSS"; name: string }
  | { kind: "SOUND"; sfx: SoundCue }
  | { kind: "COMBO"; n: number }
  | { kind: "BOSS_DOWN"; boss: boolean }
  | { kind: "BOON_OFFER" }
  | { kind: "CHAIN"; name: string }
  | { kind: "END"; outcome: "VICTORY" | "DEFEAT" };

export type SoundCue = "HIT" | "CRIT" | "BOOM" | "ZAP" | "SUMMON" | "UPGRADE" | "DEATH" | "LEAK" | "WAVE" | "SKILL" | "BOSS" | "VICTORY" | "DEFEAT" | "COIN";

export interface BattleStats {
  kills: number;
  leaks: number;
  earlyCalls: number;
  skills: number;
  upgrades: number;
  summons: number;
  subcoresLost: number;
  manaEarned: number;
  lordDeaths: number;
  /** 군주(스킬 포함)가 마무리한 처치 */
  lordKills: number;
  /** 적에게 준 피해 — "MONSTER:goblin" · "TRAP:mine" · "LORD" · "STATUS"(상태이상) */
  damageBy: Record<string, number>;
  /** 마무리 처치 수 (같은 키) */
  killsBy: Record<string, number>;
  /** 아군이 받은 피해 — "LORD" · "MONSTER:id" */
  takenBy: Record<string, number>;
  /** 최고 연속 처치 */
  bestCombo: number;
  /** 코어를 통과한 적 id별 수 (결과 화면 팁) */
  leaksBy: Record<string, number>;
  /** 잡은 보물 수레 */
  carts: number;
  trapsPlaced: number;
  monstersPlaced: number;
}

export interface BattleFeatures {
  lordMove: boolean;
  lordSkill: boolean;
  earlyCall: boolean;
  rally: boolean;
  trapDelay: boolean;
  rebuild: boolean;
}

export interface BattleConfig {
  stage: StageDef;
  deck: Deck;
  talents: TalentRanks;
  /** cardKey → 해금한 Ⅳ 갈래 */
  branches: Record<string, Branch[]>;
  features: BattleFeatures;
  seed?: number;
}

export interface SpawnTicket {
  at: number;
  enemy: EnemyId;
  route: number;
  wave: number;
  /** 같은 파티 키 = 함께 나온다. slot 0 이 선두 */
  party?: number;
  slot?: number;
  size?: number;
}

export interface BattleState {
  cfg: BattleConfig;
  stage: StageDef;
  map: ResolvedMap;
  fx: TalentEffects;
  time: number;
  rnd: () => number;
  nextUid: number;
  units: Unit[];
  traps: Trap[];
  subCores: SubCore[];
  projectiles: Projectile[];
  zones: GroundZone[];
  floats: FloatText[];
  effects: Fx[];
  events: BattleEvent[];
  mana: number;
  lives: number;
  maxLives: number;
  waveIdx: number;
  waveStarts: number[];
  waveEnds: number[];
  nextWaveAt: number;
  queue: SpawnTicket[];
  /** 챕터 맵 기믹 상태 (v5) */
  gimmick: { t: number; lava: { pos: Vec2; at: number } | null };
  /** 파티 id → 파티원 uid */
  parties: Map<number, number[]>;
  lordUid: number;
  lordId: LordId;
  lordRespawnAt: number;
  /** 군주 전투 중 강화 단계 (부활해도 유지) */
  lordTier: Tier;
  skillCds: [number, number];
  skillMax: [number, number];
  outcome: "VICTORY" | "DEFEAT" | null;
  stats: BattleStats;
  /** 출처 없는 피해(함정 · 장판 · 상태이상)의 기여 키 */
  dmgTag: string | null;
  /** 출처 없는 피해의 속성 (v6 상성) */
  dmgElem: Element | null;
  shake: number;
  /** 연속 처치 (0.7초 안에 이어지면 증가) — 연출 전용 */
  combo: number;
  comboT: number;
  /** 히트스톱 남은 실제 시간(초) — 렌더 루프 전용, 시뮬레이션 결과에는 영향 없음 */
  hitStop: number;
  recentDead: { enemy: EnemyId; route: number; dist: number }[];
  heroSeen: Set<string>;
  pendingSkills: { at: number; skill: SkillId; pos: Vec2; slot: number }[];
  index: Map<number, Unit>;
  auraUnits: Unit[];
  /** 웨이브 보상 카드 · 패거리 · 속성 연쇄 (12-17) — 그 판에서만 */
  run: RunState;
  /** 연쇄 피해 안에서 또 연쇄가 터지지 않게 */
  chainLock?: boolean;
}

export interface RunState {
  /** 보상을 받은 웨이브 수 */
  earned: number;
  /** 지금 고를 카드 3장 (없으면 null) — 화면은 이게 있는 동안 멈춘다 */
  offer: BoonPick[] | null;
  /** 아직 못 고른 보상 수 (조기 호출로 몰렸을 때) */
  pending: number;
  picks: BoonPick[];
  rnd: () => number;
  costMul: number;
  extraBurst: number;
  packMul: number;
  chainMul: number;
  /** 임시 용병으로 이번 판에 더한 카드 */
  extraCards: CardRef[];
  packT: number;
  chains: number;
}

/* ------------------------------------------------------------------ */
/* 경로 유틸                                                            */
/* ------------------------------------------------------------------ */

export function routePoint(r: ResolvedRoute, dist: number): { pos: Vec2; dir: Vec2 } {
  const d = Math.max(0, Math.min(r.length, dist));
  let lo = 0;
  let hi = r.cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (r.cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  const a = r.points[lo];
  const b = r.points[Math.min(lo + 1, r.points.length - 1)];
  const seg = r.cum[lo + 1] - r.cum[lo] || 1;
  const t = (d - r.cum[lo]) / seg;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l = Math.hypot(dx, dy) || 1;
  return { pos: { x: a.x + dx * t, y: a.y + dy * t }, dir: { x: dx / l, y: dy / l } };
}

/**
 * 경로 중심선에서 옆으로 lane 만큼 떨어진 위치.
 * 옆 방향은 지금 선분이 아니라 앞뒤 구간(±창)의 평균 방향으로 잡는다 — 꺾이는 꼭짓점에서
 * 선분 방향이 갑자기 바뀌어 옆줄의 적이 길 바깥쪽으로 순간이동하던 문제를 없앤다.
 * 창 크기는 옆으로 벌어진 거리보다 커야 안쪽 코너에서 뒤로 밀리지 않는다.
 */
export function lanePos(r: ResolvedRoute, dist: number, lane: number): Vec2 {
  const { pos, dir } = routePoint(r, dist);
  if (lane === 0) return pos;
  const w = LANE_TURN_WINDOW + Math.abs(lane);
  const a = routePoint(r, dist - w).pos;
  const b = routePoint(r, dist + w).pos;
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  const n = l > 1e-6 ? { x: (b.x - a.x) / l, y: (b.y - a.y) / l } : dir;
  return { x: pos.x - n.y * lane, y: pos.y + n.x * lane };
}

/** 넉백으로 밀려나는 속도 (경로 거리/초) — 70은 0.1초, 140은 0.2초에 밀린다 */
const KNOCK_SPEED = 700;

/** lanePos 의 방향 평균 창 (경로 거리) */
const LANE_TURN_WINDOW = 40;

/** 점에서 가장 가까운 경로 거리 */
function nearestDistOnRoute(r: ResolvedRoute, p: Vec2): number {
  let best = Infinity;
  let bestD = 0;
  for (let i = 0; i < r.points.length - 1; i++) {
    const a = r.points[i];
    const b = r.points[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const l2 = abx * abx + aby * aby || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / l2));
    const q = { x: a.x + abx * t, y: a.y + aby * t };
    const d = distance(p, q);
    if (d < best) {
      best = d;
      bestD = r.cum[i] + Math.sqrt(l2) * t;
    }
  }
  return bestD;
}

/* ------------------------------------------------------------------ */
/* 생성                                                                 */
/* ------------------------------------------------------------------ */

function blankUnit(s: BattleState, side: Side, kind: UnitKind, defId: string, name: string, pos: Vec2): Unit {
  return {
    uid: s.nextUid++,
    side,
    kind,
    defId,
    name,
    pos: { ...pos },
    hp: 1,
    maxHp: 1,
    atk: 0,
    aspd: 1,
    range: 0,
    detect: 0,
    move: 0,
    size: 14,
    armor: 0,
    mr: 0,
    shape: "SINGLE",
    aoe: 0,
    nature: "PHYSICAL",
    canHitAir: false,
    flying: false,
    blockCap: 0,
    blocking: [],
    blockedBy: -1,
    target: -1,
    cd: 0,
    statuses: [],
    shield: 0,
    shieldT: 0,
    dead: false,
    respawnAt: 0,
    facing: 1,
    attackT: -9,
    hurtT: -9,
    hurtDir: 0,
    lastHurt: -99,
    immuneTextT: -99,
    hits: 0,
    mods: {},
    atkBuff: 1,
    atkBuffT: 0,
    pack: 0,
    packMul: 1,
    chainT: -99,
    post: { ...pos },
    home: { ...pos },
    tier: 1,
    invested: 0,
    command: 0,
    undyingUsed: false,
    undyingT: 0,
    summonCd: 0,
    summons: [],
    owner: -1,
    leaping: false,
    moveTo: null,
    route: 0,
    dist: 0,
    lane: 0,
    nextSub: 0,
    state: "IDLE",
    detourTarget: null,
    bounty: 0,
    lives: 1,
    evasion: 0,
    knockedAt: -99,
    knockLeft: 0,
    gimmickAspd: 1,
    bossCds: [],
    bossFlags: {},
    invulnT: 0,
    healCd: 0,
    shieldCd: 0,
    blinkCd: 0,
    enraged: false,
    isBoss: false,
    isHero: false,
    backline: false,
    sprite: defId,
    spriteScale: 1,
    party: -1,
    partyLead: false,
  };
}

export function createBattle(cfg: BattleConfig): BattleState {
  const stage = cfg.stage;
  const map = resolveMap(stage.mapId);
  const fx = talentEffects(cfg.talents);
  const s: BattleState = {
    cfg,
    stage,
    map,
    fx,
    time: 0,
    rnd: mulberry32(cfg.seed ?? 12345 + stage.index * 31),
    nextUid: 1,
    units: [],
    traps: [],
    subCores: map.subCores.map((c) => {
      const hp = Math.round(SUBCORE_BASE_HP * Math.pow(stage.enemyHpMul, 0.6) * fx.subcoreHp);
      return { id: c.id, pos: c.pos, hp, maxHp: hp, state: "ALIVE", buildT: 0, attackedAt: -99 };
    }),
    projectiles: [],
    zones: [],
    floats: [],
    effects: [],
    events: [],
    mana: stage.startMana + fx.startMana,
    lives: stage.lives + fx.lives,
    maxLives: stage.lives + fx.lives,
    waveIdx: 0,
    waveStarts: [],
    waveEnds: [],
    nextWaveAt: stage.index === 1 && stage.difficulty === "NORMAL" ? PREP_FIRST_SEC : PREP_SEC,
    queue: [],
    gimmick: { t: 0, lava: null },
    parties: new Map(),
    lordUid: -1,
    lordId: cfg.deck.lord,
    lordRespawnAt: -1,
    lordTier: 1,
    skillCds: [0, 0],
    skillMax: [0, 0],
    outcome: null,
    stats: { kills: 0, leaks: 0, earlyCalls: 0, skills: 0, upgrades: 0, summons: 0, subcoresLost: 0, manaEarned: 0, lordDeaths: 0, lordKills: 0, damageBy: {}, killsBy: {}, takenBy: {}, bestCombo: 0, leaksBy: {}, carts: 0, trapsPlaced: 0, monstersPlaced: 0 },
    dmgTag: null,
    dmgElem: null,
    shake: 0,
    combo: 0,
    comboT: -9,
    hitStop: 0,
    recentDead: [],
    heroSeen: new Set(),
    pendingSkills: [],
    index: new Map(),
    auraUnits: [],
    run: { earned: 0, offer: null, pending: 0, picks: [], rnd: mulberry32(((cfg.seed ?? 12345) ^ 0x5bd1e995) >>> 0), costMul: 1, extraBurst: 0, packMul: 1, chainMul: 1, extraCards: [], packT: 0, chains: 0 },
  };
  const lord = LORDS[cfg.deck.lord];
  s.skillMax = [lord.skills[0].cd * fx.skillCdMul, lord.skills[1].cd * fx.skillCdMul];
  s.skillCds = [s.skillMax[0], s.skillMax[1]];
  spawnLord(s);
  return s;
}

/** 메인 코어 앞 (경로 끝에서 조금 앞) */
export function lordHome(s: BattleState): Vec2 {
  const r = s.map.routes[0];
  return routePoint(r, r.length - 110).pos;
}

function spawnLord(s: BattleState) {
  const def = LORDS[s.lordId];
  const u = blankUnit(s, "ALLY", "LORD", def.id, def.name, lordHome(s));
  applyLordStats(s, u);
  u.hp = u.maxHp;
  addUnit(s, u);
  s.lordUid = u.uid;
}

function applyLordStats(s: BattleState, u: Unit) {
  const def = LORDS[s.lordId];
  const k = LORD_TIER_STAT[s.lordTier];
  const ratio = u.maxHp > 1 ? u.hp / u.maxHp : 1;
  u.tier = s.lordTier;
  u.maxHp = Math.round(def.hp * k * s.fx.lordHp);
  u.hp = u.dead ? 0 : Math.max(1, Math.round(u.maxHp * ratio));
  u.atk = def.atk * k;
  u.aspd = def.aspd;
  u.range = def.range;
  u.detect = def.detect;
  u.move = def.move;
  u.size = def.size * TIER_SIZE[s.lordTier];
  u.armor = def.mods.armor ?? 0;
  u.mr = def.mods.magicResist ?? 0;
  u.shape = def.shape;
  u.aoe = def.aoe;
  u.nature = def.nature;
  u.canHitAir = def.canHitAir;
  u.flying = def.flying;
  u.blockCap = def.block > 0 ? def.block + (s.lordTier === 4 ? LORD_IV_BLOCK_ADD : 0) : 0;
  u.mods = def.mods;
  u.spriteScale = def.spriteScale;
}

/** 다음 단계로 올리는 마력. 이미 Ⅳ면 null */
export function lordUpgradeCost(s: BattleState): number | null {
  if (s.lordTier >= 4) return null;
  const to = (s.lordTier + 1) as Exclude<Tier, 1>;
  return Math.round((LORD_TIER_COST[to] * LORDS[s.lordId].tierCostMul) / 5) * 5;
}

export type LordUpgradeFail = "MAX" | "MANA" | "LOCKED" | "ENDED";

export function lordUpgradeBlock(s: BattleState): LordUpgradeFail | null {
  if (s.outcome) return "ENDED";
  if (!s.cfg.features.lordSkill) return "LOCKED";
  const cost = lordUpgradeCost(s);
  if (cost === null) return "MAX";
  if (s.mana < cost) return "MANA";
  return null;
}

/** 군주 강화 — 쓰러져 있어도 올릴 수 있고, 부활 후에도 단계가 유지된다 */
export function upgradeLord(s: BattleState): LordUpgradeFail | null {
  const block = lordUpgradeBlock(s);
  if (block) return block;
  const cost = lordUpgradeCost(s)!;
  s.mana -= cost;
  s.stats.upgrades++;
  s.lordTier = (s.lordTier + 1) as Tier;
  const u = lordUnit(s);
  if (u) {
    applyLordStats(s, u);
    if (!u.dead) {
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.25);
      addFx(s, "UPGRADE", u.pos, 0.8, u.size * 2.6, s.lordTier === 4 ? "#f0abfc" : "#fde68a");
    }
  }
  sound(s, "UPGRADE");
  return null;
}

/* ------------------------------------------------------------------ */
/* 조회                                                                 */
/* ------------------------------------------------------------------ */

export function unitById(s: BattleState, uid: number): Unit | undefined {
  return s.index.get(uid);
}

function addUnit(s: BattleState, u: Unit) {
  s.units.push(u);
  s.index.set(u.uid, u);
}

function reindex(s: BattleState) {
  s.index.clear();
  for (const u of s.units) s.index.set(u.uid, u);
}

export function lordUnit(s: BattleState): Unit | undefined {
  return unitById(s, s.lordUid);
}

export function aliveSubCores(s: BattleState): number {
  return s.subCores.filter((c) => c.state === "ALIVE").length;
}

export function manaRegen(s: BattleState): number {
  return (MANA_REGEN + s.fx.manaRegen + SUBCORE_REGEN * aliveSubCores(s)) * (s.stage.rules?.manaRegenMul ?? 1);
}

export function commandCap(s: BattleState): number {
  return s.stage.commandCap + s.fx.command + SUBCORE_COMMAND * aliveSubCores(s);
}

export function commandUsed(s: BattleState): number {
  let n = 0;
  for (const u of s.units) if (u.side === "ALLY" && (u.kind === "MONSTER" || u.kind === "TURRET")) n += u.command;
  for (const t of s.traps) if (t.bodyUid === undefined) n += t.command;
  return n;
}

export function enemiesAlive(s: BattleState): number {
  let n = 0;
  for (const u of s.units) if (u.side === "ENEMY") n++;
  return n;
}

export function enemiesRemaining(s: BattleState): number {
  return enemiesAlive(s) + s.queue.length;
}

export function isPrep(s: BattleState): boolean {
  return s.waveIdx === 0;
}

/* ------------------------------------------------------------------ */
/* 비용                                                                 */
/* ------------------------------------------------------------------ */

export function cardDef(card: CardRef): MonsterDef | TrapDef {
  return card.kind === "MONSTER" ? MONSTERS[card.id] : TRAPS[card.id];
}

export function cardCost(s: BattleState, card: CardRef): number {
  const d = cardDef(card);
  return Math.round(d.cost * (card.kind === "TRAP" ? s.fx.trapCostMul : 1) * s.run.costMul);
}

export function upgradeCost(s: BattleState, card: CardRef, toTier: Tier): number {
  const base = cardCost(s, card);
  return Math.round((base * TIER_COST[toTier] * (toTier === 4 ? s.fx.ivCostMul : 1)) / 5) * 5;
}

/* ------------------------------------------------------------------ */
/* 배치 구역 (SPEC §3.2)                                                 */
/* ------------------------------------------------------------------ */

export type ZoneKind = "PATH" | "SIDE" | "AIR";

export function zonesAt(s: BattleState, p: Vec2): { path: boolean; side: boolean; air: boolean } {
  const m = s.map;
  const w = m.def.width;
  const h = m.def.height;
  const inside = p.x > 24 && p.y > 24 && p.x < w - 24 && p.y < h - 24;
  if (!inside) return { path: false, side: false, air: false };
  const reserved = distance(p, m.core) < CORE_RADIUS || m.subCores.some((c) => distance(p, c.pos) < SUBCORE_RADIUS) || m.spawns.some((c) => distance(p, c.pos) < SPAWN_RADIUS + 30);
  if (reserved) return { path: false, side: false, air: false };
  const d = distToPath(m.edges, p);
  const half = m.def.pathWidth / 2;
  const onDecor = m.decor.some((o) => distance(o.pos, p) < o.r + 10);
  return {
    path: d <= half - 10,
    side: !onDecor && d >= half + SIDE_MIN && d <= half + SIDE_MAX,
    air: true,
  };
}

function layerOf(card: CardRef): "GROUND" | "TRAP" | "AIR" {
  if (card.kind === "TRAP") {
    const t = TRAPS[card.id];
    return t.kind === "AMBUSH" || t.kind === "FLOOR" ? "TRAP" : "GROUND";
  }
  return MONSTERS[card.id].flying ? "AIR" : "GROUND";
}

export function zoneOf(card: CardRef): ZoneKind {
  return cardDef(card).zone;
}

function sizeOf(card: CardRef): number {
  return cardDef(card).size;
}

interface Footprint {
  pos: Vec2;
  r: number;
  layer: "GROUND" | "TRAP" | "AIR";
}

function footprints(s: BattleState): Footprint[] {
  const out: Footprint[] = [];
  for (const u of s.units) {
    if (u.side !== "ALLY" || !u.card) continue;
    out.push({ pos: u.home, r: u.size, layer: layerOf(u.card) });
  }
  for (const t of s.traps) if (t.bodyUid === undefined) out.push({ pos: t.pos, r: t.size, layer: "TRAP" });
  return out;
}

function zoneOk(s: BattleState, card: CardRef, p: Vec2): boolean {
  const z = zonesAt(s, p);
  const zone = zoneOf(card);
  return zone === "PATH" ? z.path : zone === "SIDE" ? z.side : z.air;
}

function overlapFree(fps: Footprint[], layer: Footprint["layer"], p: Vec2, r: number): boolean {
  for (const f of fps) if (f.layer === layer && distance(f.pos, p) < f.r + r + 6) return false;
  return true;
}

export type PlaceFail = "ZONE" | "MANA" | "COMMAND" | "ENDED" | "FULL";

/** 이 좌표에 놓을 수 있는 덱 카드 (원형 메뉴용) */
export function cardsForPoint(s: BattleState, p: Vec2): CardRef[] {
  return battleCards(s).filter((c) => resolvePlacement(s, c, p) !== null);
}

/** 놓일 실제 좌표 — 겹치면 96 안의 가장 가까운 빈자리 */
export function resolvePlacement(s: BattleState, card: CardRef, p: Vec2): Vec2 | null {
  const fps = footprints(s);
  const layer = layerOf(card);
  const r = sizeOf(card);
  if (zoneOk(s, card, p) && overlapFree(fps, layer, p, r)) return p;
  // 원래 구역이 아니면 거부 (다른 구역으로 끌어오지 않음)
  if (!zoneOk(s, card, p)) return null;
  for (let rad = 8; rad <= 96; rad += 8) {
    const steps = Math.max(8, Math.round(rad / 4));
    let best: Vec2 | null = null;
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2;
      const q = { x: p.x + Math.cos(a) * rad, y: p.y + Math.sin(a) * rad };
      if (zoneOk(s, card, q) && overlapFree(fps, layer, q, r)) {
        best = q;
        break;
      }
    }
    if (best) return best;
  }
  return null;
}

export function placeBlock(s: BattleState, card: CardRef): PlaceFail | null {
  if (s.outcome) return "ENDED";
  if (s.mana < cardCost(s, card)) return "MANA";
  if (commandUsed(s) + cardDef(card).command > commandCap(s)) return "COMMAND";
  return null;
}

/* ------------------------------------------------------------------ */
/* 스탯 해석                                                            */
/* ------------------------------------------------------------------ */

function mergeMods(a: Mods, b?: Mods): Mods {
  if (!b) return { ...a };
  const out: Mods = { ...a, ...b };
  if (a.onHit || b.onHit) out.onHit = [...(a.onHit ?? []), ...(b.onHit ?? [])];
  for (const k of ["hpMul", "atkMul", "aspdMul", "rangeMul", "aoeMul"] as const) {
    if (a[k] !== undefined && b[k] !== undefined) out[k] = (a[k] as number) * (b[k] as number);
  }
  return out;
}

function applyMonsterStats(s: BattleState, u: Unit, def: MonsterDef) {
  const mods = mergeMods(def.mods, u.tier === 4 && u.branch ? def.branches[u.branch].mods : undefined);
  const k = TIER_STAT[u.tier];
  const ratio = u.maxHp > 1 ? u.hp / u.maxHp : 1;
  u.mods = mods;
  u.maxHp = Math.round(def.hp * k * (mods.hpMul ?? 1) * s.fx.monsterHp * (s.stage.rules?.allyHpMul ?? 1));
  u.hp = u.dead ? 0 : Math.max(1, Math.round(u.maxHp * ratio));
  u.atk = def.atk * k * (mods.atkMul ?? 1) * s.fx.monsterAtk;
  u.aspd = def.aspd * (mods.aspdMul ?? 1);
  u.range = def.range * (mods.rangeMul ?? 1);
  u.detect = Math.max(def.detect, u.range) * (mods.rangeMul ?? 1);
  u.move = def.move;
  u.size = def.size * TIER_SIZE[u.tier];
  u.armor = mods.armor ?? 0;
  u.mr = mods.magicResist ?? 0;
  u.shape = def.shape;
  u.aoe = (mods.aoe ?? def.aoe) * (mods.aoeMul ?? 1);
  u.nature = def.nature;
  u.canHitAir = def.canHitAir;
  u.flying = def.flying;
  u.blockCap = def.block > 0 ? def.block + (mods.blockAdd ?? 0) + s.fx.blockAdd : 0;
  u.sprite = def.sprites[u.tier - 1];
}

function applyTurretStats(s: BattleState, u: Unit, def: TrapDef) {
  const mods = mergeMods(def.mods, u.tier === 4 && u.branch ? def.branches[u.branch].mods : undefined);
  const k = TIER_STAT[u.tier];
  const ratio = u.maxHp > 1 ? u.hp / u.maxHp : 1;
  u.mods = mods;
  u.maxHp = Math.round(def.hp * k * s.fx.turretHp);
  u.hp = u.dead ? 0 : Math.max(1, Math.round(u.maxHp * ratio));
  u.atk = def.atk * k * (mods.atkMul ?? 1) * s.fx.turretAtk;
  u.aspd = def.aspd * (mods.aspdMul ?? 1);
  u.range = def.range * (mods.rangeMul ?? 1);
  u.detect = u.range;
  u.size = def.size * TIER_SIZE[u.tier];
  u.shape = def.shape;
  u.aoe = def.aoe * (mods.aoeMul ?? 1) * s.fx.trapAoe;
  u.nature = def.nature;
  u.canHitAir = def.canHitAir;
  u.armor = 0.15;
  u.sprite = def.id;
}

function applyTrapStats(s: BattleState, t: Trap, def: TrapDef) {
  t.mods = mergeMods(def.mods, t.tier === 4 && t.branch ? def.branches[t.branch].mods : undefined);
  t.size = def.size * TIER_SIZE[t.tier];
}

export function trapPower(s: BattleState, t: Trap): { atk: number; aoe: number; period: number } {
  const def = TRAPS[t.defId as keyof typeof TRAPS];
  return {
    atk: def.atk * TIER_STAT[t.tier] * (t.mods.atkMul ?? 1),
    aoe: def.aoe * (t.mods.aoeMul ?? 1) * s.fx.trapAoe,
    period: def.period * s.fx.rearmMul,
  };
}

/* ------------------------------------------------------------------ */
/* 배치 · 강화 · 회수                                                    */
/* ------------------------------------------------------------------ */

export function placeCard(s: BattleState, card: CardRef, p: Vec2): { uid: number } | { fail: PlaceFail } {
  const block = placeBlock(s, card);
  if (block) return { fail: block };
  const pos = resolvePlacement(s, card, p);
  if (!pos) return { fail: "ZONE" };
  const cost = cardCost(s, card);
  s.mana -= cost;
  s.stats.summons++;
  if (card.kind === "MONSTER") s.stats.monstersPlaced++;
  else s.stats.trapsPlaced++;
  if (card.kind === "MONSTER") {
    const def = MONSTERS[card.id];
    const u = blankUnit(s, "ALLY", "MONSTER", def.id, def.name, pos);
    u.card = card;
    u.command = def.command;
    u.invested = cost;
    applyMonsterStats(s, u, def);
    u.hp = u.maxHp;
    if (def.role === "SUMMONER") u.summonCd = 1.5;
    addUnit(s, u);
    addFx(s, "SUMMON", pos, 0.7, 40, "#c4b5fd");
    sound(s, "SUMMON");
    return { uid: u.uid };
  }
  const def = TRAPS[card.id];
  if (def.kind === "TURRET" || def.kind === "CRUSHER") {
    const u = blankUnit(s, "ALLY", "TURRET", def.id, def.name, pos);
    u.card = card;
    u.command = def.command;
    u.invested = cost;
    applyTurretStats(s, u, def);
    u.hp = u.maxHp;
    addUnit(s, u);
    if (def.kind === "CRUSHER") {
      const near = nearestPathPoint(s.map.edges, pos);
      const t: Trap = {
        uid: s.nextUid++,
        defId: def.id,
        name: def.name,
        pos,
        tier: 1,
        mods: {},
        state: "ARMED",
        timer: 0,
        delay: 0,
        invested: 0,
        command: 0,
        card,
        bursts: 0,
        strike: near.point,
        size: def.size,
        tickMap: new Map(),
        slamT: -9,
        bodyUid: u.uid,
      };
      applyTrapStats(s, t, def);
      s.traps.push(t);
    }
    addFx(s, "SUMMON", pos, 0.6, 36, "#fcd34d");
    sound(s, "SUMMON");
    return { uid: u.uid };
  }
  const t: Trap = {
    uid: s.nextUid++,
    defId: def.id,
    name: def.name,
    pos,
    tier: 1,
    mods: {},
    state: def.kind === "FLOOR" ? "IDLE" : "ARMED",
    timer: 0,
    delay: 0,
    invested: cost,
    command: def.command,
    card,
    bursts: 0,
    size: def.size,
    tickMap: new Map(),
    slamT: -9,
  };
  applyTrapStats(s, t, def);
  s.traps.push(t);
  addFx(s, "SUMMON", pos, 0.5, 30, "#fcd34d");
  sound(s, "SUMMON");
  return { uid: t.uid };
}

export interface Selectable {
  kind: "UNIT" | "TRAP";
  uid: number;
  card: CardRef;
  tier: Tier;
  branch?: Branch;
  invested: number;
  pos: Vec2;
}

export function selectable(s: BattleState, uid: number): Selectable | null {
  const u = unitById(s, uid);
  if (u && u.card) return { kind: "UNIT", uid, card: u.card, tier: u.tier, branch: u.branch, invested: u.invested, pos: u.home };
  const t = s.traps.find((x) => x.uid === uid && x.bodyUid === undefined);
  if (t) return { kind: "TRAP", uid, card: t.card, tier: t.tier, branch: t.branch, invested: t.invested, pos: t.pos };
  return null;
}

export type UpgradeFail = "MAX" | "MANA" | "BRANCH_LOCKED" | "NEED_BRANCH" | "ENDED";

export function upgradeBlock(s: BattleState, uid: number, branch?: Branch): UpgradeFail | null {
  const sel = selectable(s, uid);
  if (!sel || s.outcome) return "ENDED";
  if (sel.tier >= 4) return "MAX";
  const to = (sel.tier + 1) as Tier;
  if (to === 4) {
    if (!branch) return "NEED_BRANCH";
    const unlocked = s.cfg.branches[`${sel.card.kind}:${sel.card.id}`] ?? [];
    if (!unlocked.includes(branch)) return "BRANCH_LOCKED";
  }
  if (s.mana < upgradeCost(s, sel.card, to)) return "MANA";
  return null;
}

export function upgrade(s: BattleState, uid: number, branch?: Branch): UpgradeFail | null {
  const block = upgradeBlock(s, uid, branch);
  if (block) return block;
  const sel = selectable(s, uid)!;
  const to = (sel.tier + 1) as Tier;
  const cost = upgradeCost(s, sel.card, to);
  s.mana -= cost;
  s.stats.upgrades++;
  if (sel.kind === "UNIT") {
    const u = unitById(s, uid)!;
    u.tier = to;
    if (to === 4) u.branch = branch;
    u.invested += cost;
    if (u.kind === "MONSTER") applyMonsterStats(s, u, MONSTERS[u.defId as keyof typeof MONSTERS]);
    else {
      applyTurretStats(s, u, TRAPS[u.defId as keyof typeof TRAPS]);
      const body = s.traps.find((t) => t.bodyUid === u.uid);
      if (body) {
        body.tier = to;
        body.branch = u.branch;
        applyTrapStats(s, body, TRAPS[body.defId as keyof typeof TRAPS]);
      }
    }
    if (!u.dead) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.25);
    addFx(s, "UPGRADE", u.pos, 0.8, u.size * 2.4, to === 4 ? (branch === "A" ? "#fb923c" : "#2dd4bf") : "#fde68a");
  } else {
    const t = s.traps.find((x) => x.uid === uid)!;
    t.tier = to;
    if (to === 4) t.branch = branch;
    t.invested += cost;
    applyTrapStats(s, t, TRAPS[t.defId as keyof typeof TRAPS]);
    addFx(s, "UPGRADE", t.pos, 0.8, 40, "#fde68a");
  }
  sound(s, "UPGRADE");
  return null;
}

export function recallRefund(s: BattleState, uid: number): number {
  const sel = selectable(s, uid);
  if (!sel) return 0;
  return Math.floor(sel.invested * (isPrep(s) ? 1 : RECALL_REFUND));
}

export function recall(s: BattleState, uid: number): number | null {
  const sel = selectable(s, uid);
  if (!sel || s.outcome) return null;
  const refund = recallRefund(s, uid);
  s.mana += refund;
  if (sel.kind === "UNIT") {
    const u = unitById(s, uid)!;
    releaseBlocks(s, u);
    for (const sid of u.summons) {
      const su = unitById(s, sid);
      if (su) {
        releaseBlocks(s, su);
        su.dead = true;
        su.respawnAt = Infinity;
      }
    }
    s.units = s.units.filter((x) => x.uid !== uid && x.owner !== uid);
    reindex(s);
    s.traps = s.traps.filter((t) => t.bodyUid !== uid);
  } else {
    s.traps = s.traps.filter((t) => t.uid !== uid);
  }
  addFx(s, "SUMMON", sel.pos, 0.5, 30, "#fbbf24");
  sound(s, "COIN");
  return refund;
}

export function canRally(s: BattleState, uid: number): boolean {
  const u = unitById(s, uid);
  if (!u || !u.card || u.card.kind !== "MONSTER") return false;
  const role = MONSTERS[u.card.id].role;
  return role === "BLOCKER" || role === "FLYER" || role === "DIVER";
}

export function setRally(s: BattleState, uid: number, p: Vec2): boolean {
  const u = unitById(s, uid);
  if (!u || !canRally(s, uid)) return false;
  if (distance(p, u.home) > RALLY_RANGE) {
    const d = distance(p, u.home);
    p = { x: u.home.x + ((p.x - u.home.x) / d) * RALLY_RANGE, y: u.home.y + ((p.y - u.home.y) / d) * RALLY_RANGE };
  }
  if (!u.flying) {
    const z = zonesAt(s, p);
    if (!z.path) {
      const near = nearestPathPoint(s.map.edges, p);
      p = near.point;
    }
  }
  u.post = { ...p };
  u.target = -1;
  releaseBlocks(s, u);
  addFx(s, "SUMMON", p, 0.4, 20, "#fde047");
  return true;
}

export function setTrapDelay(s: BattleState, uid: number, delay: number): boolean {
  const t = s.traps.find((x) => x.uid === uid);
  if (!t) return false;
  t.delay = delay;
  return true;
}

/* ------------------------------------------------------------------ */
/* 웨이브 (SPEC §5.4)                                                   */
/* ------------------------------------------------------------------ */

function startWave(s: BattleState, early: boolean, bonus: number) {
  const w = s.stage.waves[s.waveIdx];
  if (!w) return;
  const idx = s.waveIdx;
  if (idx >= 1) earnBoon(s, idx);
  s.waveIdx++;
  s.waveStarts[idx] = s.time;
  s.waveEnds[idx] = s.time + w.duration;
  for (const g of w.groups) {
    const route = Math.max(0, s.map.routes.findIndex((r) => r.id === g.route));
    for (let k = 0; k < g.count; k++) {
      const at = s.time + g.start + k * g.interval;
      if (!g.party?.length) {
        s.queue.push({ at, enemy: g.enemy, route, wave: idx + 1 });
        continue;
      }
      const members = [g.enemy, ...g.party];
      const key = s.nextUid++;
      members.forEach((enemy, slot) => s.queue.push({ at: at + slot * 0.001, enemy, route, wave: idx + 1, party: key, slot, size: members.length }));
    }
  }
  s.queue.sort((a, b) => a.at - b.at);
  s.nextWaveAt = s.waveIdx < s.stage.waves.length ? s.time + w.duration + WAVE_GAP_SEC : Infinity;
  s.events.push({ kind: "WAVE_START", wave: idx + 1, early, bonus });
  sound(s, "WAVE");
}

export function canCallWave(s: BattleState): boolean {
  if (s.outcome || s.waveIdx >= s.stage.waves.length) return false;
  if (s.waveIdx === 0) return true;
  if (!s.cfg.features.earlyCall) return false;
  // 현재 웨이브가 80% 출현한 뒤부터 (SPEC §5.4) — 남은 20%와 다음 웨이브가 겹친다
  const st = s.waveStarts[s.waveIdx - 1];
  const at = st + (s.waveEnds[s.waveIdx - 1] - st) * EARLY_CALL_SPAWN_RATIO;
  return s.time >= at && s.time - st >= EARLY_CALL_MIN_ELAPSED;
}

export function earlyCallBonus(s: BattleState): number {
  const remain = Math.max(0, s.nextWaveAt - s.time);
  return Math.round(remain * EARLY_CALL_MANA_PER_SEC * s.stage.factor * s.fx.greed);
}

export function callNextWave(s: BattleState): number | null {
  if (!canCallWave(s)) return null;
  const bonus = earlyCallBonus(s);
  s.mana += bonus;
  s.stats.manaEarned += bonus;
  if (bonus > 0) s.stats.earlyCalls++;
  startWave(s, true, bonus);
  return bonus;
}

/** 다음 웨이브가 들어올 입구 id 목록 */
export function nextWaveSpawns(s: BattleState): string[] {
  const w = s.stage.waves[s.waveIdx];
  if (!w) return [];
  const set = new Set<string>();
  for (const g of w.groups) {
    const r = s.map.routes.find((x) => x.id === g.route);
    if (r) set.add(r.spawn);
  }
  return [...set];
}

export function nextWaveIn(s: BattleState): number | null {
  if (s.waveIdx >= s.stage.waves.length) return null;
  return Math.max(0, s.nextWaveAt - s.time);
}

function spawnEnemy(s: BattleState, id: EnemyId, routeIdx: number, dist = 0, hpRatio = 1): Unit {
  const def = ENEMIES[id];
  const r = s.map.routes[routeIdx];
  // 옆줄 — 비행 적은 1.6배 넓게 퍼진다 (모든 위치 계산이 같은 값을 쓰도록 여기서 한 번만 정한다)
  const lane = def.cls === "BOSS" ? 0 : (s.rnd() - 0.5) * 2 * 30 * (def.flying ? 1.6 : 1);
  const u = blankUnit(s, "ENEMY", "ENEMY", id, def.name, lanePos(r, dist, lane));
  const isBoss = def.cls === "BOSS";
  const hpMul = isBoss ? s.stage.factor * (STAGE_HP_TUNE[s.stage.index] ?? 1) * (s.stage.difficulty === "HEROIC" ? 1.5 : 1) : s.stage.enemyHpMul;
  const atkMul = isBoss ? s.stage.factor : s.stage.enemyAtkMul;
  // 3·4장 머릿수 배율: 일반 모험가 한 명은 약하게 (SPEC_V4 §10.5)
  const crowd = def.cls === "BASIC" ? s.stage.crowd : 1;
  // 무한 모드: 웨이브마다 강해진다
  const waveMul = s.stage.waves[Math.max(0, s.waveIdx - 1)]?.hpMul ?? 1;
  u.maxHp = Math.round((def.hp * hpMul * waveMul) / crowd);
  u.hp = Math.round(u.maxHp * hpRatio);
  u.atk = (def.atk * atkMul * Math.sqrt(waveMul)) / crowd;
  u.aspd = def.aspd;
  u.range = def.range;
  u.detect = Math.max(def.range, 40);
  u.move = def.move;
  u.size = def.size;
  u.armor = Math.min(0.8, def.armor + (s.stage.rules?.enemyResistAdd ?? 0));
  u.mr = Math.min(0.8, def.magicResist + (s.stage.rules?.enemyResistAdd ?? 0));
  u.aoe = def.aoe;
  u.shape = def.aoe > 0 ? "CIRCLE" : "SINGLE";
  u.nature = def.nature;
  u.canHitAir = def.canHitAir;
  u.flying = def.flying;
  u.route = routeIdx;
  u.dist = dist;
  u.lane = lane;
  u.nextSub = r.subCores.findIndex((c) => c.at > dist);
  if (u.nextSub < 0) u.nextSub = r.subCores.length;
  u.state = "MARCH";
  u.bounty = def.bounty / crowd;
  u.lives = def.lives;
  u.evasion = def.evasion ?? 0;
  u.isBoss = isBoss;
  u.isHero = def.cls === "HERO";
  u.backline = !!def.backline;
  u.sprite = def.sprite;
  u.spriteScale = def.spriteScale;
  u.bossCds = (def.bossSkills ?? []).map((b) => ("every" in b ? b.every * 0.6 : 0));
  u.healCd = def.heal ? def.heal.every * s.rnd() : 0;
  u.shieldCd = def.shield ? def.shield.every : 0;
  u.blinkCd = def.blink ? def.blink.every : 0;
  if (def.multiShot) u.mods = { multiShot: def.multiShot };
  if (def.crit) u.mods = { ...u.mods, crit: def.crit };
  if (def.onHit) u.mods = { ...u.mods, onHit: def.onHit };
  addUnit(s, u);
  if ((u.isHero || isBoss) && !s.heroSeen.has(id)) {
    s.heroSeen.add(id);
    s.events.push({ kind: isBoss ? "BOSS" : "HERO", name: def.name });
    if (isBoss) {
      s.shake = Math.max(s.shake, 0.6);
      sound(s, "BOSS");
    }
  }
  return u;
}

/* ------------------------------------------------------------------ */
/* 효과 · 사운드                                                         */
/* ------------------------------------------------------------------ */

function addFx(s: BattleState, kind: FxKind, pos: Vec2, dur: number, r: number, color: string, extra?: Partial<Fx>) {
  if (s.effects.length > 260) s.effects.shift();
  s.effects.push({ kind, pos: { ...pos }, t0: s.time, dur, r, color, ...extra });
}

function floatText(s: BattleState, pos: Vec2, text: string, color: string, size = 1, kind?: FloatText["kind"]) {
  if (s.floats.length > 120) s.floats.shift();
  s.floats.push({ pos: { x: pos.x + (s.rnd() - 0.5) * 10, y: pos.y - 12 }, text, color, t0: s.time, size, kind });
}

let lastSound: Partial<Record<SoundCue, number>> = {};
function sound(s: BattleState, sfx: SoundCue) {
  const last = lastSound[sfx] ?? -9;
  if (s.time - last < 0.06 && s.time >= last) return;
  lastSound[sfx] = s.time;
  s.events.push({ kind: "SOUND", sfx });
}

export function resetSoundThrottle() {
  lastSound = {};
}

/* ------------------------------------------------------------------ */
/* 피해 · 회복 · 상태                                                    */
/* ------------------------------------------------------------------ */

function hasStatus(u: Unit, id: StatusId): Status | undefined {
  for (const st of u.statuses) if (st.id === id) return st;
  return undefined;
}

function isDisabled(u: Unit): boolean {
  return !!hasStatus(u, "STUN");
}

function isRooted(u: Unit): boolean {
  return !!hasStatus(u, "ROOT") || !!hasStatus(u, "STUN");
}

export function applyStatus(s: BattleState, target: Unit, id: StatusId, casterAtk: number, dur?: number, power?: number, stacks = 1) {
  if (target.dead) return;
  let d = dur ?? STATUS[id].dur;
  if (target.isBoss && (id === "STUN" || id === "ROOT" || id === "FEAR")) d *= BOSS_CC_RATIO;
  if (target.invulnT > 0 && target.side === "ENEMY") return;
  const cur = hasStatus(target, id);
  if (cur) {
    cur.t = Math.max(cur.t, d);
    cur.casterAtk = Math.max(cur.casterAtk, casterAtk);
    cur.power = Math.max(cur.power, power ?? 1);
    if (id === "BLEED") cur.stacks = Math.min(BLEED_MAX_STACKS, cur.stacks + stacks);
  } else {
    target.statuses.push({ id, t: d, stacks: id === "BLEED" ? Math.min(BLEED_MAX_STACKS, stacks) : 1, power: power ?? (id === "SLOW" ? DEFAULT_SLOW : 1), casterAtk });
  }
  if (id === "STUN" || id === "ROOT") {
    // 기절 · 속박된 적은 블링크 등 진행을 멈춘다
  }
  if (id === "FEAR" && target.side === "ENEMY") releaseBlock(s, target);
}

function auraDR(s: BattleState, u: Unit): number {
  if (u.side !== "ENEMY") return 1;
  let mul = 1;
  for (const o of s.auraUnits) {
    if (o === u || o.dead) continue;
    const a = ENEMIES[o.defId as EnemyId]?.auraDR;
    if (a && distance(o.pos, u.pos) <= a.radius) {
      mul = Math.min(mul, 1 - a.ratio);
    }
  }
  return mul;
}

/** 파티원이 90 안에 하나라도 붙어 있으면 받는 피해 -10% (SPEC_V4 §10.4) */
function partyDR(s: BattleState, u: Unit): number {
  const list = s.parties.get(u.party);
  if (!list) return 1;
  for (const id of list) {
    if (id === u.uid) continue;
    const m = unitById(s, id);
    if (m && !m.dead && distance(m.pos, u.pos) <= 90) return 1 - PARTY_DR;
  }
  return 1;
}

/** 살아 있는 파티 선두 (자기 자신 제외) */
function partyLeader(s: BattleState, u: Unit): Unit | null {
  if (u.party < 0 || u.partyLead) return null;
  for (const id of s.parties.get(u.party) ?? []) {
    const m = unitById(s, id);
    if (m && m.partyLead && !m.dead) return m;
  }
  return null;
}

function vulnerability(s: BattleState, u: Unit): number {
  let v = 1;
  for (const z of s.zones) if (z.vulnerable && z.side === "ALLY" && distance(z.pos, u.pos) <= z.radius) v = Math.max(v, 1 + z.vulnerable);
  return v;
}

/** 이 피해의 속성 (군주 · 기믹은 없음) */
function hitElement(s: BattleState, source: Unit | null): Element | null {
  if (!source) return s.dmgElem;
  if (source.kind === "LORD") return null;
  let u: Unit | undefined = source;
  if (!u.card && u.owner >= 0) u = unitById(s, u.owner);
  if (!u?.card) return null;
  return u.mods.element ?? CARD_ELEMENT[`${u.card.kind}:${u.card.id}`] ?? null;
}

/** 피해 적용. 반환: 실제 피해량 */
function damageKey(s: BattleState, source: Unit | null): string | null {
  if (source) {
    if (source.kind === "LORD") return "LORD";
    if (source.card) return `${source.card.kind}:${source.card.id}`;
    if (source.owner >= 0) {
      const o = unitById(s, source.owner);
      if (o?.card) return `${o.card.kind}:${o.card.id}`;
    }
    return null;
  }
  return s.dmgTag;
}

function allyKey(s0: BattleState, u: Unit): string | null {
  if (u.kind === "LORD") return "LORD";
  if (u.card) return `${u.card.kind}:${u.card.id}`;
  if (u.owner >= 0) {
    const o = unitById(s0, u.owner);
    if (o?.card) return `${o.card.kind}:${o.card.id}`;
  }
  return null;
}

export function dealDamage(s: BattleState, target: Unit, raw: number, nature: DamageNature, source: Unit | null, opts: { crit?: boolean; dot?: boolean; silent?: boolean } = {}): number {
  if (target.dead || raw <= 0) return 0;
  if (target.invulnT > 0) {
    if (!opts.dot && !opts.silent) floatText(s, target.pos, "무적", "#fde68a", 0.8);
    return 0;
  }
  if (!opts.dot && source && source.side === "ALLY" && nature === "PHYSICAL" && target.evasion > 0 && s.rnd() < target.evasion) {
    floatText(s, target.pos, "회피", "#cbd5e1", 0.8);
    return 0;
  }
  let dmg = raw;
  if (!opts.dot) dmg *= nature === "PHYSICAL" ? 1 - target.armor : 1 - target.mr;
  dmg *= auraDR(s, target);
  if (target.party >= 0) dmg *= partyDR(s, target);
  if (target.kind === "LORD" && source?.side === "ENEMY") dmg *= ENEMIES[source.defId as EnemyId]?.lordDamageMul ?? 1;
  if (target.side === "ENEMY") dmg *= vulnerability(s, target);
  let aff = 1;
  if (target.side === "ENEMY") {
    aff = affinityMul(target.defId as EnemyId, hitElement(s, source));
    if (aff === 0) {
      if (!opts.dot && !opts.silent && s.time - target.immuneTextT > 1.2) {
        target.immuneTextT = s.time;
        floatText(s, target.pos, "면역", "#94a3b8", 0.85);
      }
      return 0;
    }
    dmg *= aff;
    if (!opts.dot && !s.chainLock) dmg *= elementChain(s, target, hitElement(s, source), dmg);
  }
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, dmg);
    target.shield -= absorbed;
    dmg -= absorbed;
    if (dmg <= 0) return absorbed;
  }
  dmg = Math.max(0.5, dmg);
  if (target.side === "ENEMY") {
    const key = damageKey(s, source);
    if (key) s.stats.damageBy[key] = (s.stats.damageBy[key] ?? 0) + Math.min(dmg, Math.max(0, target.hp));
  } else {
    const key = allyKey(s, target);
    if (key) s.stats.takenBy[key] = (s.stats.takenBy[key] ?? 0) + Math.min(dmg, Math.max(0, target.hp));
  }
  // 듀라한 불사
  if (target.hp - dmg <= 0 && target.mods.undyingSec && !target.undyingUsed) {
    target.undyingUsed = true;
    target.undyingT = target.mods.undyingSec;
    target.hp = 1;
    floatText(s, target.pos, "불사", "#c4b5fd", 1);
    return dmg;
  }
  if (target.undyingT > 0) {
    target.hp = Math.max(1, target.hp - dmg);
    return dmg;
  }
  target.hp -= dmg;
  if (!opts.dot) {
    target.hurtT = s.time;
    target.hurtDir = source ? (source.pos.x <= target.pos.x ? 1 : -1) : 0;
    if (!opts.silent) addFx(s, "HIT", target.pos, opts.crit ? 0.24 : 0.16, opts.crit ? 16 : 10, opts.crit ? "#fde047" : nature === "MAGIC" ? "#c4b5fd" : "#fff7ed", { lift: target.flying ? 14 : 0, angle: (target.uid * 1.7 + s.time * 11) % Math.PI });
  }
  target.lastHurt = s.time;
  if (source && source.mods.lifesteal && !opts.dot) heal(s, source, dmg * source.mods.lifesteal, false);
  if (!opts.silent && (!opts.dot || dmg >= 4)) {
    const color = opts.dot ? "#fca5a5" : target.side === "ALLY" ? "#f87171" : opts.crit ? "#fb7185" : aff > 1 ? "#fdba74" : aff < 1 ? "#94a3b8" : "#fef3c7";
    floatText(s, target.pos, opts.crit ? `${Math.round(dmg)}!` : `${Math.round(dmg)}`, color, opts.crit ? 1.35 : opts.dot ? 0.75 : 0.9, opts.dot ? undefined : opts.crit ? "crit" : "dmg");
  }
  if (target.hp <= 0) kill(s, target, source);
  return dmg;
}

export function heal(s: BattleState, target: Unit, amount: number, text = true): number {
  if (target.dead || amount <= 0) return 0;
  let a = amount;
  if (hasStatus(target, "POISON")) a *= 1 - POISON_HEAL_CUT;
  const before = target.hp;
  target.hp = Math.min(target.maxHp, target.hp + a);
  const healed = target.hp - before;
  if (text && healed >= 3) floatText(s, target.pos, `+${Math.round(healed)}`, "#86efac", 0.8);
  return healed;
}

function releaseBlock(s: BattleState, enemy: Unit) {
  if (enemy.blockedBy >= 0) {
    const b = unitById(s, enemy.blockedBy);
    if (b) b.blocking = b.blocking.filter((x) => x !== enemy.uid);
    enemy.blockedBy = -1;
  }
}

function releaseBlocks(s: BattleState, ally: Unit) {
  for (const eid of ally.blocking) {
    const e = unitById(s, eid);
    if (e) e.blockedBy = -1;
  }
  ally.blocking = [];
}

function kill(s: BattleState, u: Unit, source: Unit | null) {
  if (u.dead) return;
  u.hp = 0;
  u.dead = true;
  addFx(s, "DEATH", u.pos, u.side === "ENEMY" ? 0.7 : 0.6, u.size * 1.6, u.side === "ENEMY" ? "#fef3c7" : "#a78bfa", u.side === "ENEMY" ? { sprite: u.sprite, flip: u.facing < 0, lift: u.flying ? 14 : 0, spriteR: u.size * u.spriteScale * 1.25 } : undefined);
  if (u.side === "ENEMY") {
    releaseBlock(s, u);
    const gain = Math.round(u.bounty * s.stage.factor * s.fx.bounty * (s.stage.rules?.bountyMul ?? 1));
    s.mana += gain;
    s.stats.manaEarned += gain;
    s.stats.kills++;
    if (source?.kind === "LORD") s.stats.lordKills++;
    const kk = damageKey(s, source);
    if (kk) s.stats.killsBy[kk] = (s.stats.killsBy[kk] ?? 0) + 1;
    // 연속 처치 콤보 (연출 전용 — 난수 사용 안 함)
    s.combo = s.time - s.comboT <= 0.7 ? s.combo + 1 : 1;
    s.comboT = s.time;
    if (s.combo > s.stats.bestCombo) s.stats.bestCombo = s.combo;
    if (s.combo >= 3) {
      s.events.push({ kind: "COMBO", n: s.combo });
      if (s.floats.length > 120) s.floats.shift();
      s.floats.push({ pos: { x: u.pos.x, y: u.pos.y - 34 }, text: `${s.combo} 연속 처치!`, color: s.combo >= 8 ? "#f0abfc" : s.combo >= 5 ? "#fdba74" : "#fde68a", t0: s.time, size: Math.min(1.8, 1 + s.combo * 0.08), kind: "combo" });
    }
    floatText(s, { x: u.pos.x, y: u.pos.y - 10 }, `+${gain}`, "#c4b5fd", 0.9);
    addFx(s, "COIN", u.pos, 0.75, Math.min(5, 2 + Math.round(gain / 6)), "#fcd34d", { angle: (u.uid * 2.3) % (Math.PI * 2), lift: u.flying ? 14 : 0 });
    const cart = ENEMIES[u.defId as EnemyId]?.cart;
    if (cart) {
      s.mana += cart;
      s.stats.manaEarned += cart;
      s.stats.carts++;
      floatText(s, { x: u.pos.x, y: u.pos.y - 22 }, `보물! ◆+${cart}`, "#fde047", 1.4);
      addFx(s, "BOOM", u.pos, 0.7, u.size * 2.5, "#fde047");
      s.events.push({ kind: "CART", mana: cart });
    }
    if (u.isBoss || u.isHero) {
      s.shake = Math.max(s.shake, u.isBoss ? 0.8 : 0.3);
      s.hitStop = Math.max(s.hitStop, u.isBoss ? 0.28 : 0.12);
      s.events.push({ kind: "BOSS_DOWN", boss: !!u.isBoss });
      addFx(s, "BOOM", u.pos, 0.9, u.size * 3, "#fde68a");
    }
    if (!u.isBoss && !u.isHero) s.recentDead.push({ enemy: u.defId as EnemyId, route: u.route, dist: u.dist });
    if (s.recentDead.length > 30) s.recentDead.shift();
    if (source?.mods.killHeal) heal(s, source, source.maxHp * source.mods.killHeal);
    sound(s, "DEATH");
  } else {
    releaseBlocks(s, u);
    if (u.kind === "LORD") {
      u.respawnAt = s.time + Math.max(10, LORD_RESPAWN_SEC - s.fx.lordRespawn);
      s.lordRespawnAt = u.respawnAt;
      s.stats.lordDeaths++;
      s.events.push({ kind: "LORD_DOWN" });
    } else if (u.kind === "SUMMON") {
      u.respawnAt = Infinity;
    } else if (u.kind === "TURRET") {
      u.respawnAt = s.time + TURRET_REBUILD_SEC;
    } else {
      u.respawnAt = s.time + MONSTER_RESPAWN_SEC * s.fx.respawnMul;
    }
    u.statuses = [];
    u.shield = 0;
  }
}

function rollCrit(s: BattleState, u: Unit): number {
  const c = u.mods.crit;
  if (c && s.rnd() < c.chance) return c.mul;
  return 1;
}

function onHitEffects(s: BattleState, src: Unit | null, target: Unit, list: OnHit[] | undefined, atk: number) {
  if (!list) return;
  for (const h of list) {
    if (h.chance !== undefined && s.rnd() > h.chance) continue;
    const stacks = h.status === "BLEED" ? src?.mods.bleedStacks ?? 1 : 1;
    applyStatus(s, target, h.status, h.status === "BURN" && h.power ? atk * h.power : atk, h.dur, h.status === "BURN" ? undefined : h.power, stacks);
  }
}

/* ------------------------------------------------------------------ */
/* 공격                                                                 */
/* ------------------------------------------------------------------ */

function canHit(attacker: Unit, target: Unit): boolean {
  if (target.dead) return false;
  if (target.flying && !attacker.canHitAir) return false;
  return true;
}

function effectiveAtk(u: Unit): number {
  return u.atk * (u.atkBuffT > 0 ? u.atkBuff : 1) * u.packMul;
}

function attackSpeed(u: Unit): number {
  let a = u.aspd * u.gimmickAspd;
  if (u.side === "ENEMY" && ENEMIES[u.defId as EnemyId]?.berserk && u.hp < u.maxHp * 0.5) a *= 1.6;
  return a;
}

function enemiesNear(s: BattleState, p: Vec2, r: number, canAir: boolean): Unit[] {
  const out: Unit[] = [];
  for (const e of s.units) if (e.side === "ENEMY" && !e.dead && (canAir || !e.flying) && distance(e.pos, p) <= r + e.size) out.push(e);
  return out;
}

function alliesNear(s: BattleState, p: Vec2, r: number, canAir: boolean): Unit[] {
  const out: Unit[] = [];
  for (const a of s.units) if (a.side === "ALLY" && !a.dead && (canAir || !a.flying) && distance(a.pos, p) <= r + a.size) out.push(a);
  return out;
}

function performAttack(s: BattleState, u: Unit, target: Unit) {
  const atk = effectiveAtk(u);
  u.attackT = s.time;
  u.hits++;
  u.facing = target.pos.x < u.pos.x ? -1 : 1;
  const ranged = u.range > 40;
  const shots = u.mods.multiShot ?? 1;
  const crit = rollCrit(s, u);
  let dmg = atk * crit;
  if (u.mods.antiAirMul && target.flying) dmg *= u.mods.antiAirMul;
  if (u.mods.execute && target.hp < target.maxHp * u.mods.execute.below) dmg *= u.mods.execute.mul;
  if (u.side === "ENEMY" && target.kind === "TURRET" && ENEMIES[u.defId as EnemyId]?.sapper) dmg *= 2.5;

  if (u.shape === "CONE") {
    // 부채꼴 — 대상 방향 aoe 반경 + 사거리
    const dir = Math.atan2(target.pos.y - u.pos.y, target.pos.x - u.pos.x);
    const reach = Math.max(u.range, u.size + u.aoe);
    const victims = u.side === "ALLY" ? enemiesNear(s, u.pos, reach + 10, u.canHitAir) : alliesNear(s, u.pos, reach + 10, u.canHitAir);
    for (const v of victims) {
      const a = Math.atan2(v.pos.y - u.pos.y, v.pos.x - u.pos.x);
      let da = Math.abs(a - dir);
      if (da > Math.PI) da = Math.PI * 2 - da;
      if (da <= 0.6 || v === target) {
        dealDamage(s, v, dmg, u.nature, u, { crit: crit > 1 });
        onHitEffects(s, u, v, u.mods.onHit, atk);
      }
    }
    addFx(s, "CONE", u.pos, 0.25, reach, u.kind === "TURRET" ? "#fb923c" : "#a3e635", { angle: dir });
    return;
  }
  if (u.shape === "LINE") {
    const dx = target.pos.x - u.pos.x;
    const dy = target.pos.y - u.pos.y;
    const l = Math.hypot(dx, dy) || 1;
    const end = { x: u.pos.x + (dx / l) * u.range, y: u.pos.y + (dy / l) * u.range };
    for (const v of s.units) {
      if (v.dead || v.side === u.side || (v.flying && !u.canHitAir)) continue;
      const t = Math.max(0, Math.min(1, ((v.pos.x - u.pos.x) * dx + (v.pos.y - u.pos.y) * dy) / (l * l)));
      if (t * l > u.range) continue;
      const q = { x: u.pos.x + dx * t, y: u.pos.y + dy * t };
      if (distance(q, v.pos) <= u.aoe + v.size) {
        dealDamage(s, v, dmg, u.nature, u);
        onHitEffects(s, u, v, u.mods.onHit, atk);
      }
    }
    addFx(s, "LINE", u.pos, 0.3, u.aoe, "#67e8f9", { to: end });
    return;
  }

  if (!ranged) {
    hitTarget(s, u, target, dmg, atk, crit > 1);
    sound(s, crit > 1 ? "CRIT" : "HIT");
    return;
  }
  // 원거리 — 투사체 (다중 사격)
  const targets: Unit[] = [target];
  if (shots > 1) {
    const pool = (u.side === "ALLY" ? enemiesNear(s, u.pos, u.range, u.canHitAir) : alliesNear(s, u.pos, u.range, u.canHitAir)).filter((x) => x !== target);
    pool.sort((a, b) => distance(a.pos, u.pos) - distance(b.pos, u.pos));
    targets.push(...pool.slice(0, shots - 1));
  }
  const style: Projectile["style"] =
    u.kind === "TURRET" ? "ARROW" : u.nature === "MAGIC" ? (u.side === "ENEMY" ? "HOLY" : u.mods.onHit?.some((h) => h.status === "BURN") ? "FIRE" : "ORB") : "ARROW";
  for (const t of targets) {
    s.projectiles.push({
      id: s.nextUid++,
      pos: { x: u.pos.x, y: u.pos.y - u.size * 0.6 },
      target: t.uid,
      targetPos: { ...t.pos },
      speed: style === "ARROW" ? 520 : 360,
      dmg,
      nature: u.nature,
      aoe: u.aoe,
      source: u.uid,
      side: u.side,
      onHit: u.mods.onHit ?? [],
      style,
      canHitAir: u.canHitAir,
      chain: u.mods.chain ?? 0,
      crit: crit > 1,
    });
  }
}

function hitTarget(s: BattleState, u: Unit, target: Unit, dmg: number, atk: number, crit: boolean) {
  const aoeNth = u.mods.nthAoe && u.hits % u.mods.nthAoe === 0;
  if (u.aoe > 0 && (u.shape === "CIRCLE" || aoeNth)) {
    const r = u.aoe || 50;
    const victims = u.side === "ALLY" ? enemiesNear(s, target.pos, r, u.canHitAir) : alliesNear(s, target.pos, r, u.canHitAir);
    for (const v of victims) {
      dealDamage(s, v, v === target ? dmg : dmg * 0.8, u.nature, u, { crit });
      onHitEffects(s, u, v, u.mods.onHit, atk);
    }
    addFx(s, "BOOM", target.pos, 0.35, r, u.side === "ALLY" ? "#fdba74" : "#fca5a5");
  } else {
    dealDamage(s, target, dmg, u.nature, u, { crit });
    onHitEffects(s, u, target, u.mods.onHit, atk);
  }
  if (u.mods.nthStun && u.hits % u.mods.nthStun.every === 0) applyStatus(s, target, "STUN", atk, u.mods.nthStun.dur);
  if (u.mods.chain && u.range <= 40) chainLightning(s, u, target, dmg * 0.6, u.mods.chain, 90, u.nature, false);
}

function chainLightning(s: BattleState, src: Unit | null, first: Unit, dmg: number, count: number, jump: number, nature: DamageNature, stunFirst: boolean, stun = 0, hpRatio = 0, firstMul = 1) {
  const hit = new Set<number>([first.uid]);
  let cur = first;
  let d = dmg;
  const points: Vec2[] = [{ ...first.pos }];
  for (let k = 0; k < count; k++) {
    const val = k === 0 ? d * firstMul : d;
    const extra = hpRatio > 0 ? cur.maxHp * hpRatio * (cur.isBoss ? 0.27 : 1) * Math.pow(0.8, k) : 0;
    dealDamage(s, cur, val + extra, nature, src, { silent: false });
    if (stun > 0 && (k < 5 || stunFirst)) applyStatus(s, cur, "STUN", 0, stun);
    let next: Unit | null = null;
    let best = jump;
    for (const e of s.units) {
      if (e.side !== cur.side || e.dead || hit.has(e.uid)) continue;
      const dd = distance(e.pos, cur.pos);
      if (dd <= best) {
        best = dd;
        next = e;
      }
    }
    if (!next) break;
    hit.add(next.uid);
    cur = next;
    points.push({ ...cur.pos });
    d *= 0.8;
  }
  addFx(s, "ZAP", first.pos, 0.35, 0, "#fde047", { points });
  sound(s, "ZAP");
}

/* ------------------------------------------------------------------ */
/* 단계별 업데이트                                                       */
/* ------------------------------------------------------------------ */

function updateStatuses(s: BattleState, u: Unit, dt: number) {
  if (u.statuses.length === 0) return;
  s.dmgTag = "STATUS";
  for (const st of u.statuses) {
    st.t -= dt;
    s.dmgElem = STATUS_ELEMENT[st.id] ?? null;
    if (st.id === "BLEED") {
      const ratio = u.isBoss ? BLEED_BOSS_RATIO : BLEED_RATIO;
      dealDamage(s, u, u.maxHp * ratio * st.stacks * dt, "PHYSICAL", null, { dot: true, silent: true });
    } else if (st.id === "POISON") {
      dealDamage(s, u, st.casterAtk * POISON_ATK_RATIO * dt, "MAGIC", null, { dot: true, silent: true });
    } else if (st.id === "BURN") {
      dealDamage(s, u, st.casterAtk * BURN_ATK_RATIO * dt, "MAGIC", null, { dot: true, silent: true });
    }
    if (u.dead) {
      s.dmgTag = null;
  s.dmgElem = null;
      return;
    }
  }
  s.dmgTag = null;
  s.dmgElem = null;
  u.statuses = u.statuses.filter((st) => st.t > 0);
}

function moveToward(u: Unit, p: Vec2, speed: number, dt: number): boolean {
  const dx = p.x - u.pos.x;
  const dy = p.y - u.pos.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return true;
  const step = Math.min(d, speed * dt);
  u.pos.x += (dx / d) * step;
  u.pos.y += (dy / d) * step;
  if (Math.abs(dx) > 2) u.facing = dx < 0 ? -1 : 1;
  return d - step < 1;
}

function slowFactor(u: Unit): number {
  const sl = hasStatus(u, "SLOW");
  return sl ? 1 - Math.min(0.85, sl.power) : 1;
}

/* ---------------------------- 아군 AI ---------------------------- */

function allyMeleeContact(u: Unit, e: Unit): number {
  return u.size + e.size + 4;
}

function pickEnemyNear(s: BattleState, u: Unit, center: Vec2, radius: number, opts: { ground?: boolean; backline?: boolean; first?: boolean } = {}): Unit | null {
  let best: Unit | null = null;
  let bestScore = -Infinity;
  for (const e of s.units) {
    if (e.side !== "ENEMY" || e.dead) continue;
    if (opts.ground && e.flying) continue;
    if (!canHit(u, e)) continue;
    const d = distance(e.pos, center);
    if (d > radius + e.size) continue;
    let score: number;
    if (opts.first) score = e.dist + (e.isBoss ? 50 : 0);
    else {
      score = -d;
      if (e.blockedBy === u.uid) score += 400;
      else if (e.blockedBy < 0) score += 150;
      if (opts.backline && e.backline) score += 600;
    }
    if (score > bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

function tryBlock(u: Unit, e: Unit) {
  if (e.flying || e.blockedBy >= 0 || u.blocking.length >= u.blockCap) return;
  e.blockedBy = u.uid;
  u.blocking.push(e.uid);
}

function updateBlocker(s: BattleState, u: Unit, dt: number, leash: number) {
  // 군주 이동 명령 중에는 싸우지 않고 이동
  if (u.moveTo) {
    releaseBlocks(s, u);
    u.target = -1;
    const arrived = moveToward(u, u.moveTo, u.move * slowFactor(u), dt);
    if (arrived) {
      u.post = { ...u.moveTo };
      u.moveTo = null;
    }
    return;
  }
  let target = u.target >= 0 ? unitById(s, u.target) : undefined;
  if (target && (target.dead || !canHit(u, target) || distance(target.pos, u.post) > leash + 40)) target = undefined;
  if (target && target.blockedBy >= 0 && target.blockedBy !== u.uid && u.blocking.length > 0) target = undefined;
  // 지킬 범위를 벗어난 적은 놓아준다
  if (u.blocking.length) {
    for (const eid of [...u.blocking]) {
      const e = unitById(s, eid);
      if (!e || e.dead || distance(e.pos, u.post) > leash + 60) {
        if (e) e.blockedBy = -1;
        u.blocking = u.blocking.filter((x) => x !== eid);
      }
    }
  }
  if (!target) {
    target = pickEnemyNear(s, u, u.post, leash, { ground: !u.canHitAir || u.blockCap > 0 }) ?? undefined;
  }
  u.target = target ? target.uid : -1;
  if (!target) {
    u.leaping = false;
    if (distance(u.pos, u.post) > 2 && !isRooted(u)) moveToward(u, u.post, u.move * slowFactor(u), dt);
    return;
  }
  const contact = u.range > 40 ? u.range : allyMeleeContact(u, target);
  const d = distance(u.pos, target.pos);
  if (d > contact) {
    if (!isRooted(u)) {
      const role = u.card?.kind === "MONSTER" ? MONSTERS[u.card.id].role : null;
      const leap = role === "LEAPER" && d > 50;
      u.leaping = leap;
      moveToward(u, target.pos, (leap ? 420 : u.move) * slowFactor(u), dt);
    }
  } else {
    u.leaping = false;
    if (u.blockCap > 0) tryBlock(u, target);
    if (u.cd <= 0) {
      performAttack(s, u, target);
      u.cd = 1 / attackSpeed(u);
      if (u.kind === "LORD" && LORDS[u.defId as LordId]?.healAllies) {
        for (const a of alliesNear(s, u.pos, 140, true)) heal(s, a, a.maxHp * (LORDS[u.defId as LordId].healAllies ?? 0), false);
      }
    }
  }
}

function updateRanged(s: BattleState, u: Unit) {
  let target = u.target >= 0 ? unitById(s, u.target) : undefined;
  if (target && (target.dead || !canHit(u, target) || distance(target.pos, u.pos) > u.range + target.size)) target = undefined;
  if (!target || u.cd <= 0) target = pickEnemyNear(s, u, u.pos, u.range, { first: true }) ?? undefined;
  u.target = target ? target.uid : -1;
  if (target && u.cd <= 0) {
    performAttack(s, u, target);
    u.cd = 1 / attackSpeed(u);
  }
}

function updateFlyer(s: BattleState, u: Unit, dt: number, diver: boolean) {
  let target = u.target >= 0 ? unitById(s, u.target) : undefined;
  const leash = u.detect;
  if (target && (target.dead || distance(target.pos, u.post) > leash + 60)) target = undefined;
  if (!target) target = pickEnemyNear(s, u, u.post, leash, { backline: diver }) ?? undefined;
  const fresh = target && target.uid !== u.target;
  u.target = target ? target.uid : -1;
  if (!target) {
    // 지킬 지점 주변을 맴돈다
    const a = s.time * 1.3 + u.uid;
    const p = { x: u.post.x + Math.cos(a) * 10, y: u.post.y + Math.sin(a) * 6 };
    moveToward(u, p, u.move * 0.6, dt);
    return;
  }
  const contact = u.range > 40 ? u.range : u.size + target.size + 2;
  const d = distance(u.pos, target.pos);
  if (d > contact) {
    moveToward(u, target.pos, u.move * (diver ? 1.6 : 1) * slowFactor(u), dt);
  } else {
    if (fresh && diver && u.mods.diveBleed) {
      for (const e of enemiesNear(s, u.pos, 70, true)) applyStatus(s, e, "BLEED", u.atk, undefined, undefined, 2);
      addFx(s, "ROAR", u.pos, 0.4, 70, "#ef4444");
    }
    if (u.cd <= 0) {
      performAttack(s, u, target);
      u.cd = 1 / attackSpeed(u);
    }
  }
}

function updateSummoner(s: BattleState, u: Unit, dt: number) {
  updateRanged(s, u);
  u.summonCd -= dt;
  const def = MONSTERS.lich;
  const max = LICH_SKELETON.count + (u.mods.summonAdd ?? 0) + (u.tier >= 3 ? 1 : 0);
  u.summons = u.summons.filter((id) => {
    const su = unitById(s, id);
    return su && !su.dead;
  });
  if (s.units.some((x) => x.kind === "SUMMON" && x.dead)) {
    s.units = s.units.filter((x) => !(x.kind === "SUMMON" && x.dead));
    reindex(s);
  }
  if (u.summonCd <= 0 && u.summons.length < max) {
    u.summonCd = LICH_SKELETON.cooldown;
    const near = nearestPathPoint(s.map.edges, u.home);
    const k = u.summons.length;
    const off = { x: (k - (max - 1) / 2) * 28, y: (k % 2) * 16 - 8 };
    const pos = { x: near.point.x + off.x, y: near.point.y + off.y };
    const sk = blankUnit(s, "ALLY", "SUMMON", "skeleton", "해골 전사", pos);
    const power = u.mods.summonPower ?? 1;
    sk.maxHp = sk.hp = Math.round(def.hp * TIER_STAT[u.tier] * LICH_SKELETON.hpRatio * power * s.fx.monsterHp);
    sk.atk = def.atk * TIER_STAT[u.tier] * LICH_SKELETON.atkRatio * power * s.fx.monsterAtk;
    sk.aspd = 1;
    sk.move = 60;
    sk.size = LICH_SKELETON.size;
    sk.blockCap = LICH_SKELETON.block;
    sk.detect = 100;
    sk.armor = 0.15;
    sk.owner = u.uid;
    sk.sprite = "skeleton";
    sk.post = { ...pos };
    addUnit(s, sk);
    u.summons.push(sk.uid);
    addFx(s, "SUMMON", pos, 0.6, 26, "#a78bfa");
  }
}

function updateAlly(s: BattleState, u: Unit, dt: number) {
  if (u.dead) {
    if (s.time >= u.respawnAt) {
      u.dead = false;
      u.hp = u.maxHp;
      u.pos = { ...(u.kind === "LORD" ? lordHome(s) : u.post) };
      if (u.kind === "LORD") {
        u.post = { ...u.pos };
        u.moveTo = null;
        s.lordRespawnAt = -1;
        s.events.push({ kind: "LORD_BACK" });
      }
      u.undyingUsed = false;
      u.cd = 0.5;
      addFx(s, "SUMMON", u.pos, 0.7, u.size * 2, "#c4b5fd");
    }
    return;
  }
  updateStatuses(s, u, dt);
  if (u.dead) return;
  u.cd -= dt;
  if (u.atkBuffT > 0) u.atkBuffT -= dt;
  if (u.shieldT > 0) {
    u.shieldT -= dt;
    if (u.shieldT <= 0) u.shield = 0;
  }
  if (u.undyingT > 0) u.undyingT -= dt;
  if (u.mods.regen) heal(s, u, u.maxHp * u.mods.regen * dt, false);
  if (u.kind === "LORD") {
    const idle = s.time - u.lastHurt > LORD_IDLE_SEC;
    heal(s, u, u.maxHp * ((idle ? LORD_REGEN_IDLE : LORD_REGEN) + s.fx.lordRegen) * dt, false);
  }
  if (isDisabled(u)) return;

  if (u.kind === "TURRET") {
    if (TRAPS[u.defId as keyof typeof TRAPS].kind === "CRUSHER") return; // 압착 벽은 trap 쪽에서 처리
    updateRanged(s, u);
    return;
  }
  if (u.kind === "LORD") {
    const def = LORDS[u.defId as LordId];
    if (def.flying) {
      if (u.moveTo) {
        u.target = -1;
        if (moveToward(u, u.moveTo, u.move, dt)) {
          u.post = { ...u.moveTo };
          u.moveTo = null;
        }
        return;
      }
      updateFlyer(s, u, dt, false);
    } else updateBlocker(s, u, dt, u.detect);
    return;
  }
  if (u.kind === "SUMMON") {
    updateBlocker(s, u, dt, u.detect);
    return;
  }
  const role = MONSTERS[u.defId as keyof typeof MONSTERS].role;
  switch (role) {
    case "BLOCKER":
      updateBlocker(s, u, dt, Math.max(u.detect, MONSTER_LEASH));
      break;
    case "LEAPER":
      updateBlocker(s, u, dt, u.detect);
      break;
    case "RANGED":
      updateRanged(s, u);
      break;
    case "SUMMONER":
      updateSummoner(s, u, dt);
      break;
    case "FLYER":
      updateFlyer(s, u, dt, false);
      break;
    case "DIVER":
      updateFlyer(s, u, dt, true);
      break;
  }
}

/* ---------------------------- 적 AI ---------------------------- */

function enemyTargetInRange(s: BattleState, u: Unit, range: number): Unit | null {
  const def = ENEMIES[u.defId as EnemyId];
  const lead = partyLeader(s, u);
  const focus = lead && lead.blockedBy >= 0 ? lead.blockedBy : -1;
  let best: Unit | null = null;
  let bestScore = -Infinity;
  for (const a of s.units) {
    if (a.side !== "ALLY" || a.dead) continue;
    if (a.flying && !u.canHitAir) continue;
    const d = distance(a.pos, u.pos);
    if (d > range + a.size) continue;
    let score = -d;
    if (def.preferAir && a.flying) score += 500;
    // 후열 · 영웅 · 사냥꾼은 사거리 안의 군주를 먼저 노린다
    if (a.kind === "LORD" && (def.backline || def.cls === "HERO" || def.lordHunter)) score += 300;
    // 파티는 선두를 막고 있는 몬스터를 집중 공격
    if (focus === a.uid) score += 400;
    if (def.sapper && a.kind === "TURRET") score += 800;
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

function bossSkills(s: BattleState, u: Unit, dt: number) {
  const def = ENEMIES[u.defId as EnemyId];
  const list = def.bossSkills;
  if (!list) return;
  const r = s.map.routes[u.route];
  list.forEach((b: BossSkill, i) => {
    if (b.kind === "ENRAGE") {
      if (!u.enraged && u.hp < u.maxHp * b.below) {
        u.enraged = true;
        u.atk *= b.atkMul;
        u.move *= b.moveMul;
        floatText(s, u.pos, "광폭화!", "#f87171", 1.4);
        addFx(s, "ROAR", u.pos, 0.8, 90, "#ef4444");
        s.shake = Math.max(s.shake, 0.4);
      }
      return;
    }
    if (b.kind === "INVULN") {
      if (!u.bossFlags.invuln && u.hp < u.maxHp * b.below) {
        u.bossFlags.invuln = true;
        u.invulnT = b.dur;
        u.statuses = [];
        addFx(s, "SHIELD", u.pos, b.dur, u.size * 2.2, "#fde68a");
        floatText(s, u.pos, "신성 결계", "#fde68a", 1.3);
      }
      return;
    }
    u.bossCds[i] -= dt;
    if (u.bossCds[i] > 0) return;
    u.bossCds[i] = b.every;
    switch (b.kind) {
      case "CHARGE": {
        releaseBlock(s, u);
        const from = { ...u.pos };
        u.dist = Math.min(r.length - 40, u.dist + b.dist);
        u.pos = lanePos(r, u.dist, u.lane);
        for (const a of s.units) {
          if (a.side !== "ALLY" || a.dead || a.flying) continue;
          if (distSeg(a.pos, from, u.pos) < 50) {
            applyStatus(s, a, "STUN", 0, b.stun);
            dealDamage(s, a, u.atk, "PHYSICAL", u);
          }
        }
        addFx(s, "LINE", from, 0.4, 30, "#fbbf24", { to: { ...u.pos } });
        s.shake = Math.max(s.shake, 0.35);
        floatText(s, u.pos, "돌진!", "#fbbf24", 1.2);
        break;
      }
      case "SUMMON": {
        for (let k = 0; k < b.count; k++) spawnEnemy(s, b.enemy, u.route, Math.max(0, u.dist - 30 - k * 14));
        addFx(s, "SUMMON", u.pos, 0.6, 60, "#fca5a5");
        floatText(s, u.pos, "호출!", "#fca5a5", 1.1);
        break;
      }
      case "BLINK": {
        releaseBlock(s, u);
        addFx(s, "BLINK", u.pos, 0.4, 30, "#a5b4fc");
        u.dist = Math.min(r.length - 40, u.dist + b.dist);
        u.pos = lanePos(r, u.dist, u.lane);
        addFx(s, "BLINK", u.pos, 0.4, 30, "#a5b4fc");
        break;
      }
      case "METEOR": {
        let best: Vec2 | null = null;
        let bestN = 0;
        for (const a of s.units) {
          if (a.side !== "ALLY" || a.dead || distance(a.pos, u.pos) > 320) continue;
          const n = alliesNear(s, a.pos, b.radius, true).length;
          if (n > bestN) {
            bestN = n;
            best = a.pos;
          }
        }
        if (best) s.zones.push({ id: s.nextUid++, kind: "ENEMY_METEOR", pos: { ...best }, radius: b.radius, t: 0, dur: 1.1, dps: 0, side: "ENEMY", delay: 1.0, payload: b.ratio });
        break;
      }
      case "MASS_HEAL": {
        for (const e of s.units) if (e.side === "ENEMY" && !e.dead && distance(e.pos, u.pos) <= b.radius) heal(s, e, e.maxHp * b.ratio);
        addFx(s, "HEAL", u.pos, 0.7, b.radius, "#fef08a");
        break;
      }
      case "REVIVE": {
        const list2 = s.recentDead.splice(-b.count, b.count);
        for (const d of list2) spawnEnemy(s, d.enemy, u.route, Math.max(0, u.dist - 20 - s.rnd() * 60), 0.5);
        if (list2.length) {
          addFx(s, "HEAL", u.pos, 0.8, 90, "#fef9c3");
          floatText(s, u.pos, "부활!", "#fef9c3", 1.2);
        }
        break;
      }
      case "HOLY_WAVE": {
        const { dir } = routePoint(r, u.dist);
        // 진행 방향 반대(아군 쪽)로 파동
        const end = { x: u.pos.x + dir.x * b.length, y: u.pos.y + dir.y * b.length };
        for (const a of s.units) {
          if (a.side !== "ALLY" || a.dead) continue;
          if (distSeg(a.pos, u.pos, end) < 50) dealDamage(s, a, a.maxHp * b.ratio, "MAGIC", u);
        }
        addFx(s, "LINE", u.pos, 0.5, 50, "#fef08a", { to: end });
        s.shake = Math.max(s.shake, 0.3);
        break;
      }
    }
  });
}

function distSeg(p: Vec2, a: Vec2, b: Vec2): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const l2 = abx * abx + aby * aby || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / l2));
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}

/** 행군 중 닿은 아군 저지형에게 막힌다 */
function catchByBlocker(s: BattleState, u: Unit) {
  // 보물 수레는 저지되지 않는다 (저지 칸을 묶어 다른 적을 흘리지 않게)
  if (ENEMIES[u.defId as EnemyId]?.cart) return;
  for (const a of s.units) {
    if (a.side !== "ALLY" || a.dead || a.blockCap <= 0 || a.flying || a.moveTo) continue;
    if (a.blocking.length >= a.blockCap) continue;
    if (distance(a.pos, u.pos) <= a.size + u.size + 2) {
      tryBlock(a, u);
      if (a.target < 0) a.target = u.uid;
      return;
    }
  }
}

function updateEnemy(s: BattleState, u: Unit, dt: number) {
  updateStatuses(s, u, dt);
  if (u.dead) return;
  u.cd -= dt;
  if (u.invulnT > 0) u.invulnT -= dt;
  if (u.shieldT > 0) {
    u.shieldT -= dt;
    if (u.shieldT <= 0) u.shield = 0;
  }
  const def = ENEMIES[u.defId as EnemyId];
  const r = s.map.routes[u.route];

  // 넉백 미끄러짐 — 기절 중에도 밀려난다
  if (u.knockLeft > 0) {
    const step = Math.min(u.knockLeft, KNOCK_SPEED * dt);
    u.knockLeft -= step;
    u.dist = Math.max(0, u.dist - step);
    if (u.dist <= 0) u.knockLeft = 0;
    const target = lanePos(r, u.dist, u.lane);
    // 길 밖(우회 중)에서 맞았으면 길 쪽으로 끌려가고, 길 위면 길을 따라 밀린다
    if (distance(u.pos, target) > step + 8) moveToward(u, target, KNOCK_SPEED, dt);
    else u.pos = target;
    return;
  }

  // 지원 능력 (기절 중에도 쿨은 흐르지 않음)
  if (!isDisabled(u)) {
    if (def.heal) {
      u.healCd -= dt;
      if (u.healCd <= 0) {
        u.healCd = def.heal.every;
        const amount = (def.heal.amount * s.stage.enemyAtkMul) / (def.cls === "BASIC" ? s.stage.crowd : 1);
        let healedAny = false;
        if (def.heal.radius >= 140) {
          for (const e of s.units)
            if (e.side === "ENEMY" && !e.dead && distance(e.pos, u.pos) <= def.heal.radius) {
              if (e.hp < e.maxHp) healedAny = heal(s, e, amount) > 0 || healedAny;
              if (def.heal.cleanse) e.statuses = e.statuses.filter((st) => st.id === "STUN");
            }
          if (healedAny) addFx(s, "HEAL", u.pos, 0.6, def.heal.radius, "#fef08a");
        } else {
          let best: Unit | null = null;
          let ratio = 1;
          for (const e of s.units)
            if (e.side === "ENEMY" && !e.dead && e.hp < e.maxHp && distance(e.pos, u.pos) <= def.heal.radius) {
              const rr = e.hp / e.maxHp;
              if (rr < ratio) {
                ratio = rr;
                best = e;
              }
            }
          if (best) {
            heal(s, best, amount);
            addFx(s, "HEAL", best.pos, 0.4, 20, "#fef08a");
          }
        }
      }
    }
    if (def.shield) {
      u.shieldCd -= dt;
      if (u.shieldCd <= 0) {
        u.shieldCd = def.shield.every;
        u.shield = u.maxHp * def.shield.ratio;
        u.shieldT = 6;
        addFx(s, "SHIELD", u.pos, 0.6, u.size * 1.8, "#fde68a");
      }
    }
    if (def.blink) {
      u.blinkCd -= dt;
      if (u.blinkCd <= 0 && u.blockedBy >= 0) {
        u.blinkCd = def.blink.every;
        releaseBlock(s, u);
        addFx(s, "BLINK", u.pos, 0.4, 26, "#a5b4fc");
        u.dist = Math.min(r.length - 60, u.dist + def.blink.dist);
        u.pos = lanePos(r, u.dist, u.lane);
        addFx(s, "BLINK", u.pos, 0.4, 26, "#a5b4fc");
      }
    }
    bossSkills(s, u, dt);
  }
  if (u.dead || isDisabled(u)) return;

  const speed = u.move * slowFactor(u) * (s.stage.rules?.enemyMoveMul ?? 1);

  // 공포: 경로 뒤로 — 우회 중(길 밖)이면 먼저 길로 걸어 돌아온다 (예전: 길로 순간이동)
  if (hasStatus(u, "FEAR")) {
    const onPath = lanePos(r, u.dist, u.lane);
    if (!u.flying && distance(u.pos, onPath) > 4) {
      moveToward(u, onPath, speed * 0.7, dt);
      return;
    }
    u.dist = Math.max(0, u.dist - speed * 0.7 * dt);
    u.pos = lanePos(r, u.dist, u.lane);
    return;
  }

  // 막힘
  if (u.blockedBy >= 0) {
    const b = unitById(s, u.blockedBy);
    if (!b || b.dead || b.moveTo || distance(b.pos, u.pos) > b.size + u.size + 36) {
      releaseBlock(s, u);
    } else {
      u.facing = b.pos.x < u.pos.x ? -1 : 1;
      if (u.cd <= 0 && (def.atk > 0 || u.atk > 0)) {
        performAttack(s, u, b);
        u.cd = 1 / attackSpeed(u);
      }
      return;
    }
  }

  // 공병 · 도적 우회
  if (u.state === "DETOUR") {
    const tgt = u.detourTarget;
    if (typeof tgt === "number") {
      const t = unitById(s, tgt);
      if (!t || t.dead || (t.kind === "LORD" && distance(t.pos, u.pos) > HUNTER_GIVE_UP)) {
        u.state = "RETURN";
      } else {
        const d = distance(u.pos, t.pos);
        if (d > u.size + t.size + 4) {
          moveToward(u, t.pos, speed, dt);
          // 군주를 쫓는 사냥꾼도 길목의 저지형 몬스터에게는 붙잡힌다
          if (def.lordHunter) catchByBlocker(s, u);
        } else if (u.cd <= 0) {
          performAttack(s, u, t);
          u.cd = 1 / attackSpeed(u);
        }
        return;
      }
    } else if (typeof tgt === "string") {
      const c = s.subCores.find((x) => x.id === tgt);
      if (!c || c.state !== "ALIVE") u.state = "RETURN";
      else {
        const d = distance(u.pos, c.pos);
        if (d > 40) moveToward(u, c.pos, speed, dt);
        else if (u.cd <= 0) {
          hitSubCore(s, c, u.atk * 3);
          u.attackT = s.time;
          u.cd = 1 / attackSpeed(u);
        }
        return;
      }
    }
  }
  if (u.state === "RETURN") {
    const back = lanePos(r, u.dist, u.lane);
    if (moveToward(u, back, speed, dt)) u.state = "MARCH";
    return;
  }

  // 공병: 160 안 포탑으로
  if (def.sapper && u.state === "MARCH") {
    for (const a of s.units) {
      if (a.side === "ALLY" && a.kind === "TURRET" && !a.dead && distance(a.pos, u.pos) < 160) {
        u.state = "DETOUR";
        u.detourTarget = a.uid;
        u.dist = nearestDistOnRoute(r, u.pos);
        return;
      }
    }
  }
  // 현상금 사냥꾼: HUNTER_DETECT 안의 군주를 쫓는다 (HUNTER_GIVE_UP 넘게 벌어지면 포기 — RETURN)
  if (def.lordHunter && u.state === "MARCH") {
    const lord = lordUnit(s);
    if (lord && !lord.dead && !lord.flying && distance(lord.pos, u.pos) < HUNTER_DETECT) {
      u.state = "DETOUR";
      u.detourTarget = lord.uid;
      u.dist = nearestDistOnRoute(r, u.pos);
      return;
    }
  }
  // 도적: 260 안 보조 코어로
  if (def.thief && u.state === "MARCH") {
    for (const c of s.subCores) {
      if (c.state === "ALIVE" && distance(c.pos, u.pos) < 260) {
        u.state = "DETOUR";
        u.detourTarget = c.id;
        u.dist = nearestDistOnRoute(r, u.pos);
        return;
      }
    }
  }

  // 원거리: 걸으며 사거리 안 아군을 쏜다 (멈추지 않음 — 저지될 때만 멈춤)
  if (u.range > 40 && u.atk > 0 && u.cd <= 0) {
    const t = enemyTargetInRange(s, u, u.range);
    if (t) {
      performAttack(s, u, t);
      u.cd = 1 / attackSpeed(u);
    }
  }

  // 비행 적: 붙은 공중 아군 반격 (멈추지 않음)
  if (u.flying && u.cd <= 0) {
    const t = enemyTargetInRange(s, u, u.size + 18);
    if (t && t.flying) {
      performAttack(s, u, t);
      u.cd = 1 / attackSpeed(u);
    }
  }

  // 파티: 선두를 막은 몬스터의 저지 칸이 다 차 있으면, 옆의 근접 파티원이 함께 친다 (붙잡히지 않은 채)
  const lead = u.flying || u.range > 40 || u.atk <= 0 ? null : partyLeader(s, u);
  if (lead && lead.blockedBy >= 0) {
    const b = unitById(s, lead.blockedBy);
    if (b && !b.dead && b.blocking.length >= b.blockCap && distance(b.pos, u.pos) <= b.size + u.size + 22) {
      u.facing = b.pos.x < u.pos.x ? -1 : 1;
      if (u.cd <= 0) {
        performAttack(s, u, b);
        u.cd = 1 / attackSpeed(u);
      }
      return;
    }
  }

  // 보조 코어 포위
  if (u.nextSub < r.subCores.length && !u.flying) {
    const sc = r.subCores[u.nextSub];
    const core = s.subCores.find((c) => c.id === sc.id)!;
    if (core.state !== "ALIVE") {
      if (u.dist > sc.at) u.nextSub++;
    } else {
      const stop = sc.at - Math.max(34, u.range * 0.7) - Math.abs(u.lane) * 0.3;
      if (u.dist >= stop) {
        u.state = "SIEGE";
        if (u.cd <= 0 && u.atk > 0) {
          hitSubCore(s, core, u.atk * (def.thief ? 3 : 1));
          u.attackT = s.time;
          u.facing = core.pos.x < u.pos.x ? -1 : 1;
          u.cd = 1 / attackSpeed(u);
        }
        return;
      }
    }
  }

  // 행군 — 아군 저지형과 닿으면 막힌다
  u.state = "MARCH";
  u.dist += speed * dt;
  u.pos = lanePos(r, u.dist, u.lane);
  if (!u.flying) catchByBlocker(s, u);
  const { dir } = routePoint(r, u.dist);
  if (Math.abs(dir.x) > 0.2) u.facing = dir.x < 0 ? -1 : 1;

  if (u.dist >= r.length) {
    // 메인 코어 도달
    // 보스는 생명과 상관없이 즉시 패배
    const lost = u.isBoss ? s.lives : u.lives;
    const isCart = !!ENEMIES[u.defId as EnemyId]?.cart;
    s.lives = Math.max(0, s.lives - lost);
    if (!isCart) {
      s.stats.leaks++;
      s.stats.leaksBy[u.defId] = (s.stats.leaksBy[u.defId] ?? 0) + 1;
    }
    s.events.push({ kind: "LEAK", name: u.name, lives: lost, boss: u.isBoss, cart: isCart });
    if (!isCart) {
      s.shake = Math.max(s.shake, 0.45 + 0.15 * lost);
      addFx(s, "BOOM", s.map.core, 0.6, 70, "#ef4444");
    }
    sound(s, "LEAK");
    s.shake = Math.max(s.shake, 0.25);
    u.dead = true;
    u.hp = 0;
    u.bounty = 0;
  }
}

function hitSubCore(s: BattleState, c: SubCore, dmg: number) {
  if (c.state !== "ALIVE") return;
  c.hp -= dmg;
  if (s.time - c.attackedAt > 6) s.events.push({ kind: "SUBCORE_HIT", id: c.id });
  c.attackedAt = s.time;
  if (c.hp <= 0) {
    c.hp = 0;
    c.state = "RUIN";
    s.stats.subcoresLost++;
    s.events.push({ kind: "SUBCORE_LOST", id: c.id });
    addFx(s, "BOOM", c.pos, 1, 90, "#a78bfa");
    s.shake = Math.max(s.shake, 0.5);
    sound(s, "BOOM");
    for (const u of s.units) if (u.side === "ENEMY" && u.state === "SIEGE") u.state = "MARCH";
  }
}

export function rebuildCost(s: BattleState): number {
  return Math.round(SUBCORE_REBUILD_COST * s.stage.factor);
}

export type RebuildFail = "LOCKED" | "MANA" | "ENEMY" | "NOT_RUIN";

export function rebuildBlock(s: BattleState, id: string): RebuildFail | null {
  const c = s.subCores.find((x) => x.id === id);
  if (!c || c.state !== "RUIN") return "NOT_RUIN";
  if (!s.cfg.features.rebuild) return "LOCKED";
  if (s.mana < rebuildCost(s)) return "MANA";
  if (enemiesNear(s, c.pos, SUBCORE_SAFE_RADIUS, false).length) return "ENEMY";
  return null;
}

export function rebuildSubCore(s: BattleState, id: string): RebuildFail | null {
  const block = rebuildBlock(s, id);
  if (block) return block;
  const c = s.subCores.find((x) => x.id === id)!;
  s.mana -= rebuildCost(s);
  c.state = "BUILDING";
  c.buildT = SUBCORE_REBUILD_SEC;
  sound(s, "SUMMON");
  return null;
}

function updateSubCores(s: BattleState, dt: number) {
  for (const c of s.subCores) {
    if (c.state === "BUILDING") {
      c.buildT -= dt;
      if (c.buildT <= 0) {
        c.state = "ALIVE";
        c.hp = c.maxHp * 0.5;
        s.events.push({ kind: "SUBCORE_REBUILT", id: c.id });
        addFx(s, "SUMMON", c.pos, 0.9, 70, "#c4b5fd");
      }
    } else if (c.state === "ALIVE" && c.hp < c.maxHp && s.time - c.attackedAt > 3) {
      if (!enemiesNear(s, c.pos, 150, false).length) c.hp = Math.min(c.maxHp, c.hp + c.maxHp * SUBCORE_HEAL_RATIO * dt);
    }
  }
}

/* ---------------------------- 챕터 맵 기믹 (v5) ---------------------------- */

export const GIMMICK_TEXT: Record<number, { name: string; desc: string } | undefined> = {
  2: { name: "협곡 돌풍", desc: "20초마다 돌풍 — 비행 적이 3초 동안 50% 느려져요" },
  3: { name: "마력 수정", desc: "살아 있는 보조 코어 가까이(110) 몬스터 공격 속도 +20%" },
  4: { name: "성수대", desc: "사제가 살아 있으면 30초마다 모든 적 HP 8% 회복 — 사제부터 처치" },
  5: { name: "용암 분출", desc: "25초마다 길 위 한 곳이 1.5초 뒤 분출 — 적 · 아군 모두 피해" },
};

export function gimmickOf(s: Pick<BattleState, "stage">): number {
  if (s.stage.noGimmick) return 0;
  return GIMMICK_TEXT[s.stage.chapter] ? s.stage.chapter : 0;
}

function updateGimmick(s: BattleState, dt: number) {
  const g = gimmickOf(s);
  if (!g || s.waveIdx === 0) return;
  const st = s.gimmick;
  st.t += dt;
  if (g === 2 && st.t >= 20) {
    st.t = 0;
    let n = 0;
    for (const e of s.units)
      if (e.side === "ENEMY" && !e.dead && e.flying) {
        applyStatus(s, e, "SLOW", 0, 3, 0.5);
        addFx(s, "WAVE", e.pos, 0.6, 30, "#e0f2fe");
        n++;
      }
    if (n) s.events.push({ kind: "GIMMICK", text: "협곡 돌풍 — 비행 적이 느려졌어요" });
  } else if (g === 3 && st.t >= 0.5) {
    st.t = 0;
    const cores = s.subCores.filter((c) => c.state === "ALIVE");
    for (const u of s.units) {
      if (u.side !== "ALLY" || u.kind !== "MONSTER") continue;
      u.gimmickAspd = cores.some((c) => distance(c.pos, u.pos) <= 110) ? 1.2 : 1;
    }
  } else if (g === 4 && st.t >= 30) {
    st.t = 0;
    const priests = s.units.filter((e) => e.side === "ENEMY" && !e.dead && ENEMIES[e.defId as EnemyId]?.heal);
    if (priests.length) {
      for (const e of s.units) if (e.side === "ENEMY" && !e.dead && e.hp < e.maxHp) heal(s, e, e.maxHp * 0.08, false);
      for (const p of priests) addFx(s, "HEAL", p.pos, 0.8, 90, "#fef08a");
      s.events.push({ kind: "GIMMICK", text: "성수대가 빛나요 — 적 체력 회복 (사제를 먼저!)" });
    }
  } else if (g === 5) {
    if (!st.lava && st.t >= 25) {
      st.t = 0;
      const r = s.map.routes[Math.floor(s.rnd() * s.map.routes.length)];
      const pos = lanePos(r, r.length * (0.25 + s.rnd() * 0.55), 0);
      st.lava = { pos, at: s.time + 1.5 };
      addFx(s, "ROAR", pos, 1.5, 60, "#ef4444");
      floatText(s, { x: pos.x, y: pos.y - 20 }, "용암 분출!", "#f87171", 1.1);
    }
    if (st.lava && s.time >= st.lava.at) {
      const pos = st.lava.pos;
      st.lava = null;
      s.dmgTag = "GIMMICK";
      for (const u of s.units) {
        if (u.dead || u.flying || distance(u.pos, pos) > 60 + u.size) continue;
        const ratio = u.side === "ENEMY" ? (u.isBoss ? 0.03 : 0.15) : u.kind === "LORD" ? 0.05 : 0.1;
        dealDamage(s, u, u.maxHp * ratio, "MAGIC", null, { silent: true });
      }
      s.dmgTag = null;
  s.dmgElem = null;
      addFx(s, "BOOM", pos, 0.7, 60, "#f97316");
      s.shake = Math.max(s.shake, 0.2);
      sound(s, "BOOM");
    }
  }
}

/* ---------------------------- 함정 ---------------------------- */

function explodeTrap(s: BattleState, t: Trap) {
  const def = TRAPS[t.defId as keyof typeof TRAPS];
  const p = trapPower(s, t);
  if (def.id === "poison-gas") {
    s.zones.push({
      id: s.nextUid++,
      kind: "POISON",
      pos: { ...t.pos },
      radius: p.aoe,
      t: 0,
      dur: def.duration ?? 6,
      dps: p.atk,
      side: "ALLY",
      slow: t.mods.slow,
      vulnerable: t.mods.vulnerable,
      tag: `TRAP:${def.id}`,
    });
    addFx(s, "BOOM", t.pos, 0.5, p.aoe * 0.6, "#a3e635");
    sound(s, "BOOM");
    return;
  }
  if (def.id === "lightning-trap") {
    const first = enemiesNear(s, t.pos, Math.max(def.trigger, 40), false).sort((a, b) => distance(a.pos, t.pos) - distance(b.pos, t.pos))[0];
    if (first) chainLightning(s, null, first, p.atk, t.mods.chain ?? 5, def.aoe, "MAGIC", false, t.mods.stun ?? 1, 0, t.mods.firstHitMul ?? 1);
    return;
  }
  // 지뢰
  for (const e of enemiesNear(s, t.pos, p.aoe, false)) dealDamage(s, e, p.atk, def.nature, null);
  addFx(s, "BOOM", t.pos, 0.5, p.aoe, "#fb923c");
  s.shake = Math.max(s.shake, 0.12);
  sound(s, "BOOM");
  if (t.mods.fireZone) s.zones.push({ id: s.nextUid++, kind: "FIRE", pos: { ...t.pos }, radius: p.aoe * 0.8, t: 0, dur: 4, dps: p.atk * 0.25, side: "ALLY", tag: `TRAP:${def.id}` });
}

function updateTraps(s: BattleState, dt: number) {
  for (const t of s.traps) {
    const def = TRAPS[t.defId as keyof typeof TRAPS];
    s.dmgTag = `TRAP:${t.defId}`;
    s.dmgElem = t.mods.element ?? CARD_ELEMENT[`TRAP:${t.defId}`] ?? null;
    if (def.kind === "FLOOR") {
      const p = trapPower(s, t);
      for (const e of enemiesNear(s, t.pos, p.aoe, false)) {
        // 연계 (v5): 밀쳐진 지 3초 안 · 기절한 적은 가시 피해 2배 — 배치로 만드는 보너스 (카드 합성 아님)
        const combo = s.time - e.knockedAt < 3 || hasStatus(e, "STUN");
        if (combo && s.time - (t.tickMap.get(-e.uid) ?? -9) > 1.2) {
          t.tickMap.set(-e.uid, s.time);
          floatText(s, { x: e.pos.x, y: e.pos.y - 16 }, "연계 ×2", "#f472b6", 0.8);
        }
        dealDamage(s, e, p.atk * dt * (combo ? 2 : 1), "PHYSICAL", null, { dot: true, silent: true });
        applyStatus(s, e, "SLOW", 0, 0.4, t.mods.slow ?? 0.35);
        if (t.mods.onHit) {
          const next = t.tickMap.get(e.uid) ?? 0;
          if (s.time >= next) {
            t.tickMap.set(e.uid, s.time + 1);
            onHitEffects(s, null, e, t.mods.onHit, p.atk);
          }
        }
      }
      continue;
    }
    if (def.kind === "CRUSHER") {
      const body = t.bodyUid !== undefined ? unitById(s, t.bodyUid) : undefined;
      if (!body || body.dead || isDisabled(body)) continue;
      t.timer -= dt;
      if (t.timer > 0 || !t.strike) continue;
      const p = trapPower(s, t);
      const victims = enemiesNear(s, t.strike, p.aoe, false);
      if (!victims.length) continue;
      t.timer = def.period;
      t.slamT = s.time;
      for (const e of victims) {
        dealDamage(s, e, p.atk, "PHYSICAL", body);
        if (!e.isBoss && t.mods.knockback) {
          e.knockedAt = s.time;
          releaseBlock(s, e);
          // 위치는 updateEnemy 가 KNOCK_SPEED 로 미끄러뜨린다 (예전: 한 프레임에 70~140 순간이동)
          e.knockLeft = Math.max(e.knockLeft, t.mods.knockback);
          if (e.state === "SIEGE") e.state = "MARCH";
        }
        if (t.mods.stun) applyStatus(s, e, "STUN", 0, t.mods.stun);
      }
      addFx(s, "SLAM", t.strike, 0.45, p.aoe, "#d6d3d1");
      s.shake = Math.max(s.shake, 0.15);
      sound(s, "BOOM");
      continue;
    }
    // 매복
    if (t.state === "ARMED") {
      if (enemiesNear(s, t.pos, def.trigger, false).length) {
        t.state = "FUSE";
        t.timer = t.delay;
        t.bursts = t.mods.burstCount ?? 1;
        if (s.fx.trapDouble > 0 && s.rnd() < s.fx.trapDouble) t.bursts++;
        t.bursts += s.run.extraBurst;
      }
    } else if (t.state === "FUSE") {
      t.timer -= dt;
      if (t.timer <= 0) {
        explodeTrap(s, t);
        t.bursts--;
        if (t.bursts > 0) t.timer = 0.35;
        else {
          t.state = "REARM";
          t.timer = trapPower(s, t).period;
        }
      }
    } else if (t.state === "REARM") {
      t.timer -= dt;
      if (t.timer <= 0) t.state = "ARMED";
    }
  }
}

function updateZones(s: BattleState, dt: number) {
  for (const z of s.zones) {
    z.t += dt;
    s.dmgTag = z.tag ?? null;
    s.dmgElem = z.side === "ALLY" && z.tag?.startsWith("TRAP:") ? (z.kind === "POISON" ? "VENOM" : z.kind === "FIRE" ? "FIRE" : null) : null;
    if (z.kind === "POISON" || z.kind === "FIRE") {
      for (const e of enemiesNear(s, z.pos, z.radius, false)) {
        if (z.kind === "POISON") {
          dealDamage(s, e, z.dps * dt, "MAGIC", null, { dot: true, silent: true });
          applyStatus(s, e, "POISON", 0, 0.5);
          if (z.slow) applyStatus(s, e, "SLOW", 0, 0.4, z.slow);
        } else {
          dealDamage(s, e, z.dps * dt, "MAGIC", null, { dot: true, silent: true });
        }
      }
    } else if (z.kind === "SPRING") {
      for (const a of alliesNear(s, z.pos, z.radius, true)) heal(s, a, a.maxHp * 0.06 * (z.power ?? 1) * dt, false);
    } else if ((z.kind === "METEOR_WARN" || z.kind === "ENEMY_METEOR") && z.delay !== undefined && z.t >= z.delay) {
      z.delay = undefined;
      if (z.kind === "ENEMY_METEOR") {
        for (const a of alliesNear(s, z.pos, z.radius, true)) dealDamage(s, a, a.maxHp * (z.payload ?? 0.2), "MAGIC", null);
        addFx(s, "BOOM", z.pos, 0.7, z.radius, "#c4b5fd");
      } else {
        for (const e of enemiesNear(s, z.pos, z.radius, true)) dealDamage(s, e, e.maxHp * (e.isBoss ? 0.04 : 0.1) * (z.power ?? 1) + (z.payload ?? 0), "MAGIC", lordUnit(s) ?? null);
        addFx(s, "BOOM", z.pos, 0.8, z.radius, "#f97316");
      }
      s.shake = Math.max(s.shake, 0.3);
      sound(s, "BOOM");
    }
  }
  s.dmgTag = null;
  s.dmgElem = null;
  s.zones = s.zones.filter((z) => z.t < z.dur);
}

function updateProjectiles(s: BattleState, dt: number) {
  const keep: Projectile[] = [];
  for (const p of s.projectiles) {
    const t = unitById(s, p.target);
    if (t && !t.dead) p.targetPos = { ...t.pos };
    const dx = p.targetPos.x - p.pos.x;
    const dy = p.targetPos.y - p.pos.y;
    const d = Math.hypot(dx, dy);
    const step = p.speed * dt;
    if (d > step + 4) {
      p.pos.x += (dx / d) * step;
      p.pos.y += (dy / d) * step;
      keep.push(p);
      continue;
    }
    const src = unitById(s, p.source) ?? null;
    if (p.aoe > 0) {
      const victims = p.side === "ALLY" ? enemiesNear(s, p.targetPos, p.aoe, p.canHitAir) : alliesNear(s, p.targetPos, p.aoe, p.canHitAir);
      for (const v of victims) {
        dealDamage(s, v, v === t ? p.dmg : p.dmg * 0.8, p.nature, src, { crit: p.crit });
        onHitEffects(s, src, v, p.onHit, src?.atk ?? p.dmg);
      }
      addFx(s, "BOOM", p.targetPos, 0.35, p.aoe, p.style === "FIRE" ? "#fb923c" : p.side === "ENEMY" ? "#fde68a" : "#a78bfa");
    } else if (t && !t.dead) {
      dealDamage(s, t, p.dmg, p.nature, src, { crit: p.crit });
      onHitEffects(s, src, t, p.onHit, src?.atk ?? p.dmg);
      if (p.chain > 0) chainLightning(s, src, t, p.dmg * 0.6, p.chain, 90, "MAGIC", false);
    }
  }
  s.projectiles = keep;
}

/* ------------------------------------------------------------------ */
/* 군주 · 스킬                                                           */
/* ------------------------------------------------------------------ */

export function commandLord(s: BattleState, p: Vec2): boolean {
  const u = lordUnit(s);
  if (!u || u.dead || !s.cfg.features.lordMove) return false;
  const w = s.map.def.width;
  const h = s.map.def.height;
  const q = { x: Math.max(30, Math.min(w - 30, p.x)), y: Math.max(30, Math.min(h - 30, p.y)) };
  u.moveTo = q;
  u.target = -1;
  releaseBlocks(s, u);
  return true;
}

export type CastFail = "LOCKED" | "NOT_READY" | "LORD_DOWN" | "ENDED";

export function castBlock(s: BattleState, slot: 0 | 1): CastFail | null {
  if (s.outcome) return "ENDED";
  if (!s.cfg.features.lordSkill) return "LOCKED";
  const u = lordUnit(s);
  if (!u || u.dead) return "LORD_DOWN";
  if (s.skillCds[slot] > 0) return "NOT_READY";
  return null;
}

export function castSkill(s: BattleState, slot: 0 | 1, pos: Vec2): CastFail | null {
  const block = castBlock(s, slot);
  if (block) return block;
  const u = lordUnit(s)!;
  const def = LORDS[s.lordId];
  const id = def.skills[slot].id;
  // Ⅳ 단계 군주는 스킬 위력 +20% (v5)
  const power = s.fx.skillPower[slot] * (s.lordTier === 4 ? LORD_IV_SKILL_MUL : 1);
  s.skillCds[slot] = s.skillMax[slot];
  s.stats.skills++;
  sound(s, "SKILL");
  const atk = u.atk;
  switch (id) {
    case "roar": {
      for (const a of alliesNear(s, u.pos, SKILLS.roar.radius, true)) {
        a.atkBuff = 1 + 0.4 * power;
        a.atkBuffT = 8;
      }
      addFx(s, "ROAR", u.pos, 0.9, SKILLS.roar.radius, "#fbbf24");
      break;
    }
    case "pounce": {
      releaseBlocks(s, u);
      addFx(s, "LEAP", u.pos, 0.4, 30, "#e5e7eb", { to: { ...pos } });
      u.pos = { ...pos };
      u.post = { ...pos };
      u.moveTo = null;
      for (const e of enemiesNear(s, pos, SKILLS.pounce.radius, false)) {
        dealDamage(s, e, atk * 3 * power, "PHYSICAL", u);
        applyStatus(s, e, "STUN", 0, 1);
      }
      addFx(s, "SLAM", pos, 0.5, SKILLS.pounce.radius, "#e5e7eb");
      s.shake = Math.max(s.shake, 0.2);
      break;
    }
    case "meteor": {
      s.zones.push({ id: s.nextUid++, kind: "METEOR_WARN", pos: { ...pos }, radius: SKILLS.meteor.radius, t: 0, dur: 0.9, dps: 0, side: "ALLY", delay: 0.8, payload: atk * 2 * power, power });
      break;
    }
    case "chain-lightning": {
      const first = enemiesNear(s, pos, SKILLS["chain-lightning"].radius, true).sort((a, b) => distance(a.pos, pos) - distance(b.pos, pos))[0];
      if (first) chainLightning(s, u, first, atk * power, 6, 110, "MAGIC", false, 0, 0.09 * power);
      break;
    }
    case "mana-barrier": {
      for (const a of alliesNear(s, pos, SKILLS["mana-barrier"].radius, true)) {
        a.shield = a.maxHp * 0.3 * power;
        a.shieldT = 8;
      }
      addFx(s, "SHIELD", pos, 0.9, SKILLS["mana-barrier"].radius, "#67e8f9");
      break;
    }
    case "entangle": {
      for (const e of enemiesNear(s, pos, SKILLS.entangle.radius, false)) {
        applyStatus(s, e, "ROOT", 0, 2.5);
        dealDamage(s, e, e.maxHp * (e.isBoss ? 0.02 : 0.06) * power, "MAGIC", u);
      }
      addFx(s, "ROAR", pos, 0.8, SKILLS.entangle.radius, "#65a30d");
      break;
    }
    case "life-spring": {
      s.zones.push({ id: s.nextUid++, kind: "SPRING", pos: { ...pos }, radius: SKILLS["life-spring"].radius, t: 0, dur: 6, dps: 0, side: "ALLY", power });
      break;
    }
    case "terror-roar": {
      for (const e of enemiesNear(s, u.pos, SKILLS["terror-roar"].radius, true)) applyStatus(s, e, "FEAR", 0, 2 * power);
      addFx(s, "ROAR", u.pos, 1, SKILLS["terror-roar"].radius, "#a855f7");
      s.shake = Math.max(s.shake, 0.3);
      break;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* 메인 루프                                                            */
/* ------------------------------------------------------------------ */

export function stepBattle(s: BattleState, dt: number) {
  if (s.outcome) {
    s.time += dt;
    return;
  }
  s.time += dt;
  if (s.shake > 0) s.shake = Math.max(0, s.shake - dt);

  // 마력 재생
  const regen = manaRegen(s) * dt;
  s.mana += regen;
  s.stats.manaEarned += regen;

  // 스킬 대기
  const lord = lordUnit(s);
  if (lord && !lord.dead) {
    s.skillCds[0] = Math.max(0, s.skillCds[0] - dt);
    s.skillCds[1] = Math.max(0, s.skillCds[1] - dt);
  }

  // 웨이브
  if (s.time >= s.nextWaveAt && s.waveIdx < s.stage.waves.length) startWave(s, false, 0);
  while (s.queue.length && s.queue[0].at <= s.time) {
    const t = s.queue.shift()!;
    if (t.party === undefined) {
      spawnEnemy(s, t.enemy, t.route);
      continue;
    }
    // 파티: 선두가 맨 앞, 파티원은 14 간격으로 뒤따른다
    const e = spawnEnemy(s, t.enemy, t.route, ((t.size ?? 1) - 1 - (t.slot ?? 0)) * 14);
    e.party = t.party;
    e.partyLead = t.slot === 0;
    const list = s.parties.get(t.party) ?? [];
    list.push(e.uid);
    s.parties.set(t.party, list);
  }
  // 현재 웨이브를 다 처리하면 대기 단축
  if (s.waveIdx > 0 && s.waveIdx < s.stage.waves.length && s.queue.length === 0 && enemiesAlive(s) === 0 && s.nextWaveAt - s.time > WAVE_CLEARED_GAP_SEC) {
    s.nextWaveAt = s.time + WAVE_CLEARED_GAP_SEC;
  }
  // 웨이브를 다 처리하면 그 자리에서 보상 카드 (다음 웨이브 시작 때보다 먼저)
  if (s.waveIdx > 0 && s.waveIdx < s.stage.waves.length && s.queue.length === 0 && enemiesAlive(s) === 0) earnBoon(s, s.waveIdx);
  s.run.packT -= dt;
  if (s.run.packT <= 0) {
    s.run.packT = 0.5;
    updatePacks(s);
  }

  s.auraUnits = s.units.filter((u) => u.side === "ENEMY" && !!ENEMIES[u.defId as EnemyId]?.auraDR);
  for (const u of s.units) if (u.side === "ALLY") updateAlly(s, u, dt);
  for (const u of s.units) if (u.side === "ENEMY" && !u.dead) updateEnemy(s, u, dt);
  updateTraps(s, dt);
  s.dmgTag = null;
  s.dmgElem = null;
  updateGimmick(s, dt);
  updateProjectiles(s, dt);
  updateZones(s, dt);
  updateSubCores(s, dt);

  // 정리
  if (s.units.some((u) => u.side === "ENEMY" && u.dead)) {
    s.units = s.units.filter((u) => !(u.side === "ENEMY" && u.dead));
    reindex(s);
  }
  if (s.floats.length) s.floats = s.floats.filter((f) => s.time - f.t0 < 1.1);
  if (s.effects.length) s.effects = s.effects.filter((f) => s.time - f.t0 < f.dur);

  // 승패
  if (s.lives <= 0) {
    s.outcome = "DEFEAT";
    s.events.push({ kind: "END", outcome: "DEFEAT" });
    sound(s, "DEFEAT");
  } else if (s.waveIdx >= s.stage.waves.length && s.queue.length === 0 && enemiesAlive(s) === 0) {
    s.outcome = "VICTORY";
    s.events.push({ kind: "END", outcome: "VICTORY" });
    sound(s, "VICTORY");
  }
}

export function drainEvents(s: BattleState): BattleEvent[] {
  const ev = s.events;
  s.events = [];
  return ev;
}

export function wavesCleared(s: BattleState): number {
  if (s.outcome === "VICTORY") return s.stage.waves.length;
  // 시작한 웨이브 중 적이 남지 않은 웨이브 수 (근사: 시작 수 - 1)
  return Math.max(0, s.waveIdx - 1);
}

export function shakeOffset(s: BattleState): Vec2 {
  if (s.shake <= 0) return { x: 0, y: 0 };
  const k = s.shake * 9;
  return { x: Math.sin(s.time * 91) * k, y: Math.cos(s.time * 77) * k };
}

/* ------------------------------------------------------------------ */
/* 웨이브 체크포인트 (12-17) — 앱이 꺼져도 '웨이브 시작 직전'에서 이어 하기                    */
/* ------------------------------------------------------------------ */

/** 웨이브가 시작될 때 찍는 사진. 놓은 몬스터·함정과 단계·마력·생명만 담고, 적 · 투사체는 담지 않는다. */
export interface BattleSnapshot {
  v: 1;
  /** 방금 시작한 웨이브 번호(1부터) — 복원하면 이 웨이브가 시작되기 직전으로 돌아간다 */
  wave: number;
  time: number;
  lives: number;
  mana: number;
  lordTier: Tier;
  allies: { card: CardRef; pos: Vec2; tier: Tier; branch?: Branch; post?: Vec2; delay?: number }[];
  subCores: { id: string; hp: number; state: SubCore["state"]; buildT: number }[];
  stats: Record<string, number>;
  /** 고른 웨이브 보상 카드 (12-17) */
  boons?: BoonPick[];
}

export function snapshotBattle(s: BattleState): BattleSnapshot {
  const allies: BattleSnapshot["allies"] = [];
  for (const u of s.units) {
    if (u.side !== "ALLY" || !u.card || u.dead || (u.kind !== "MONSTER" && u.kind !== "TURRET")) continue;
    const mv = distance(u.post, u.home) > 1;
    allies.push({ card: u.card, pos: { ...u.home }, tier: u.tier, branch: u.branch, post: mv ? { ...u.post } : undefined });
  }
  for (const t of s.traps) {
    if (t.bodyUid !== undefined) continue;
    allies.push({ card: t.card, pos: { ...t.pos }, tier: t.tier, branch: t.branch, delay: t.delay || undefined });
  }
  const stats: Record<string, number> = {};
  for (const [k, v] of Object.entries(s.stats)) if (typeof v === "number" && Number.isFinite(v)) stats[k] = v;
  return {
    v: 1,
    wave: s.waveIdx,
    time: s.time,
    lives: s.lives,
    mana: s.mana,
    lordTier: s.lordTier,
    allies,
    subCores: s.subCores.map((c) => ({ id: c.id, hp: c.hp, state: c.state, buildT: c.buildT })),
    stats,
    boons: s.run.picks.map((p) => ({ ...p })),
  };
}

/** 새로 만든 전투에 사진을 입힌다. 몬스터·함정을 다시 놓고 강화하고, 웨이브 번호 · 마력 · 생명을 맞춘다. 성공하면 true. */
export function restoreBattle(s: BattleState, snap: BattleSnapshot): boolean {
  if (!snap || snap.v !== 1 || snap.wave < 1 || snap.wave > s.stage.waves.length) return false;
  s.mana = 1e9;
  for (const p of snap.boons ?? []) {
    if (!BOONS[p.id]) continue;
    applyBoon(s, p, true);
    s.run.picks.push(p);
  }
  s.run.earned = s.run.picks.length;
  for (const a of snap.allies) {
    const r = placeCard(s, a.card, a.pos);
    if (!("uid" in r)) continue;
    for (let t = 2; t <= a.tier; t++) upgrade(s, r.uid, t === 4 ? a.branch ?? "A" : undefined);
    if (a.post) setRally(s, r.uid, a.post);
    if (a.delay) setTrapDelay(s, r.uid, a.delay);
  }
  let guard = 0;
  while (s.lordTier < snap.lordTier && guard++ < 6) if (upgradeLord(s)) break;
  for (const c of snap.subCores) {
    const sc = s.subCores.find((x) => x.id === c.id);
    if (sc) {
      sc.hp = c.hp;
      sc.state = c.state;
      sc.buildT = c.buildT;
    }
  }
  const stats = s.stats as unknown as Record<string, number>;
  for (const [k, v] of Object.entries(snap.stats)) if (typeof stats[k] === "number") stats[k] = v;
  s.time = snap.time;
  s.lives = snap.lives;
  s.mana = snap.mana;
  s.waveIdx = snap.wave - 1;
  for (let i = 0; i < s.waveIdx; i++) {
    s.waveStarts[i] = snap.time - 100;
    s.waveEnds[i] = snap.time - 100;
  }
  s.nextWaveAt = snap.time + 12;
  s.events = [];
  s.queue = [];
  return true;
}

/* ------------------------------------------------------------------ */
/* 웨이브 보상 카드 (12-17 ②) — 웨이브 하나를 넘길 때마다 3장 중 1장, 그 판에서만                 */
/* ------------------------------------------------------------------ */

/** 이번 판에 쓸 수 있는 카드 (덱 + 임시 용병) */
export function battleCards(s: BattleState): CardRef[] {
  return s.run.extraCards.length ? [...s.cfg.deck.cards, ...s.run.extraCards] : s.cfg.deck.cards;
}

/** k 번째 웨이브까지 보상을 준다 (웨이브를 다 처리했거나 다음 웨이브가 시작될 때) */
export function earnBoon(s: BattleState, k: number) {
  while (s.run.earned < k) {
    s.run.earned++;
    if (s.run.offer) s.run.pending++;
    else {
      s.run.offer = drawBoons(s);
      if (s.run.offer.length) s.events.push({ kind: "BOON_OFFER" });
      else s.run.offer = null;
    }
  }
}

function needOk(s: BattleState, cards: CardRef[], need: (typeof BOONS)[BoonId]["needs"]): boolean {
  if (!need) return true;
  if (need === "SUBCORE") return s.subCores.length > 0;
  if (need === "MONSTER") return cards.some((c) => c.kind === "MONSTER");
  const traps = cards.filter((c) => c.kind === "TRAP").map((c) => TRAPS[c.id as keyof typeof TRAPS].kind);
  if (need === "TRAP") return traps.length > 0;
  if (need === "TURRET") return traps.some((k) => k === "TURRET" || k === "CRUSHER");
  return traps.includes("AMBUSH");
}

function mercPool(s: BattleState): CardRef[] {
  const have = new Set(battleCards(s).map((c) => `${c.kind}:${c.id}`));
  const all: CardRef[] = [...MONSTER_IDS.map((id) => ({ kind: "MONSTER" as const, id })), ...TRAP_IDS.map((id) => ({ kind: "TRAP" as const, id }))];
  return all.filter((c) => !have.has(`${c.kind}:${c.id}`));
}

function drawBoons(s: BattleState): BoonPick[] {
  const cards = battleCards(s);
  const taken = (id: BoonId) => s.run.picks.filter((p) => p.id === id).length;
  const pool = BOON_IDS.filter((id) => taken(id) < BOONS[id].max && needOk(s, cards, BOONS[id].needs) && (id !== "merc" || mercPool(s).length > 0));
  const out: BoonPick[] = [];
  const r = s.run.rnd;
  while (out.length < 3 && pool.length) {
    const sum = pool.reduce((a, id) => a + BOONS[id].weight, 0);
    let x = r() * sum;
    let i = 0;
    for (; i < pool.length - 1; i++) {
      x -= BOONS[pool[i]].weight;
      if (x < 0) break;
    }
    const id = pool.splice(i, 1)[0];
    if (id === "merc") {
      const mp = mercPool(s);
      out.push({ id, card: mp[Math.floor(r() * mp.length)] });
    } else out.push({ id });
  }
  return out;
}

/** 보여 준 3장 중 i 번째를 고른다. 성공하면 true */
export function pickBoon(s: BattleState, i: number): boolean {
  const p = s.run.offer?.[i];
  if (!p) return false;
  applyBoon(s, p, false);
  s.run.picks.push(p);
  s.run.offer = null;
  if (s.run.pending > 0) {
    s.run.pending--;
    const next = drawBoons(s);
    if (next.length) {
      s.run.offer = next;
      s.events.push({ kind: "BOON_OFFER" });
    }
  }
  return true;
}

function applyBoon(s: BattleState, p: BoonPick, restore: boolean) {
  const fx = s.fx;
  const lord = lordUnit(s);
  switch (p.id) {
    case "fury":
      fx.monsterAtk *= 1.3;
      break;
    case "hide":
      fx.monsterHp *= 1.3;
      break;
    case "double":
      s.run.extraBurst++;
      break;
    case "mana":
      if (!restore) {
        const m = Math.round(100 * s.stage.factor);
        s.mana += m;
        s.stats.manaEarned += m;
      }
      break;
    case "pulse":
      fx.manaRegen += 0.5;
      break;
    case "bounty":
      fx.bounty *= 1.25;
      break;
    case "sharp":
      fx.turretAtk *= 1.35;
      break;
    case "blast":
      fx.trapAoe *= 1.25;
      break;
    case "rearm":
      fx.rearmMul *= 0.7;
      break;
    case "command":
      fx.command += 4;
      break;
    case "revive":
      fx.respawnMul *= 0.6;
      break;
    case "wall":
      fx.blockAdd += 1;
      break;
    case "lordfury":
      fx.skillPower = [fx.skillPower[0] * 1.4, fx.skillPower[1] * 1.4];
      if (!restore) s.skillCds = [0, 0];
      break;
    case "lordhp":
      fx.lordHp *= 1.4;
      if (!restore && lord) {
        if (lord.dead) lord.respawnAt = s.time;
        else lord.hp = lord.maxHp;
      }
      break;
    case "discount":
      s.run.costMul *= 0.85;
      break;
    case "merc":
      if (p.card) s.run.extraCards.push(p.card);
      break;
    case "greed":
      fx.greed *= 1.6;
      break;
    case "repair":
      if (!restore) {
        for (const c of s.subCores) {
          c.state = "ALIVE";
          c.hp = c.maxHp;
          c.buildT = 0;
        }
        s.lives = Math.min(s.maxLives, s.lives + 1);
      }
      break;
    case "pack":
      s.run.packMul *= 2;
      break;
    case "ignite":
      s.run.chainMul *= 1.6;
      break;
  }
  refreshAllies(s);
  if (!restore && p.id === "lordhp" && lord && !lord.dead) lord.hp = lord.maxHp;
}

/** 배율이 바뀐 뒤 놓여 있는 몬스터 · 포탑 · 군주 능력치를 다시 계산 */
function refreshAllies(s: BattleState) {
  for (const u of s.units) {
    if (u.side !== "ALLY") continue;
    if (u.kind === "LORD") applyLordStats(s, u);
    else if (u.kind === "MONSTER" && u.card?.kind === "MONSTER") applyMonsterStats(s, u, MONSTERS[u.card.id]);
    else if (u.kind === "TURRET" && u.card?.kind === "TRAP") applyTurretStats(s, u, TRAPS[u.card.id]);
  }
  updatePacks(s);
}

/* ------------------------------------------------------------------ */
/* 패거리 · 속성 연쇄 (12-17 ④) — 배치로 만드는 보너스 (재료를 합치는 조합 아님)                   */
/* ------------------------------------------------------------------ */

/** 같은 몬스터가 가까이 모이면 서로 공격이 오른다 (근처 같은 몬스터 1마리당 +12%, 최대 3마리) */
function updatePacks(s: BattleState) {
  const mons = s.units.filter((u) => u.side === "ALLY" && u.kind === "MONSTER" && !u.dead);
  for (const u of mons) {
    let n = 0;
    for (const o of mons) if (o !== u && o.defId === u.defId && Math.hypot(o.pos.x - u.pos.x, o.pos.y - u.pos.y) <= PACK_RADIUS) n++;
    u.pack = Math.min(PACK_MAX, n);
    u.packMul = 1 + PACK_ATK_STEP * u.pack * s.run.packMul;
  }
}

function chainText(s: BattleState, target: Unit, text: string, color: string): boolean {
  if (s.time - target.chainT < CHAIN_TEXT_GAP) return false;
  target.chainT = s.time;
  floatText(s, { x: target.pos.x, y: target.pos.y - 24 }, text, color, 1.25);
  addFx(s, "CHAIN", target.pos, 0.45, 26, color, { lift: target.flying ? 14 : 0 });
  s.run.chains++;
  return true;
}

/** 연쇄 폭발 — 둘레 적에게 피해 (그 안에서 또 연쇄가 일어나지는 않는다) */
function chainBurst(s: BattleState, pos: Vec2, r: number, amount: number, text: string, color: string, elem: Element) {
  const prevElem = s.dmgElem;
  s.chainLock = true;
  s.dmgElem = elem;
  for (const e of enemiesNear(s, pos, r, false)) dealDamage(s, e, amount, "MAGIC", null);
  s.chainLock = false;
  s.dmgElem = prevElem;
  floatText(s, { x: pos.x, y: pos.y - 26 }, text, color, 1.5);
  addFx(s, "BOOM", pos, 0.6, r, color);
  addFx(s, "CHAIN", pos, 0.6, r * 0.7, color);
  s.shake = Math.max(s.shake, 0.22);
  s.run.chains++;
  s.events.push({ kind: "CHAIN", name: text });
  sound(s, "BOOM");
}

/**
 * 속성 연쇄: 상태이상이 걸린 적에게 다른 속성이 맞으면 터진다. 반환 = 이번 피해 배율.
 * - 화염 → 독 구름 안: 구름에 불이 붙어 '점화' (화염 장판 + 폭발) / 독에 걸린 적: '인화' 폭발
 * - 번개 → 둔화 · 독: '감전' (피해 +50%, 기절 0.5초)
 * - 폭발 · 타격 → 화상: '폭연' (피해 +40%)
 * - 독 → 출혈: '패혈' (피해 +35%)
 */
function elementChain(s: BattleState, target: Unit, elem: Element | null, dmg: number): number {
  if (!elem) return 1;
  const m = s.run.chainMul;
  const flat = 18 * s.stage.enemyHpMul;
  if (elem === "FIRE") {
    const z = s.zones.find((q) => q.kind === "POISON" && q.side === "ALLY" && !q.ignited && distance(q.pos, target.pos) <= q.radius);
    if (z) {
      z.ignited = true;
      z.kind = "FIRE";
      z.dps *= 1.6 * m;
      z.t = 0;
      z.dur = 3.5;
      z.slow = undefined;
      z.vulnerable = undefined;
      chainBurst(s, z.pos, z.radius, (flat + dmg * 1.5) * m, "점화!", "#fb923c", "FIRE");
      return 1;
    }
    const p = hasStatus(target, "POISON");
    if (p && s.time - target.chainT >= CHAIN_TEXT_GAP) {
      target.chainT = s.time;
      target.statuses = target.statuses.filter((x) => x !== p);
      chainBurst(s, target.pos, 52, (flat * 0.7 + dmg * 1.2) * m, "인화!", "#f97316", "FIRE");
    }
    return 1;
  }
  if (elem === "SHOCK" && (hasStatus(target, "SLOW") || hasStatus(target, "POISON"))) {
    if (chainText(s, target, "감전!", "#7dd3fc")) applyStatus(s, target, "STUN", 0, 0.5);
    return 1 + 0.5 * m;
  }
  if ((elem === "BLAST" || elem === "CRUSH") && hasStatus(target, "BURN")) {
    chainText(s, target, "폭연!", "#fdba74");
    return 1 + 0.4 * m;
  }
  if (elem === "VENOM" && hasStatus(target, "BLEED")) {
    chainText(s, target, "패혈!", "#a3e635");
    return 1 + 0.35 * m;
  }
  return 1;
}
