/**
 * 모험가 출입금지 (구 Dungeon Maker v4) — 핵심 타입 정의
 * 기준 문서: docs/SPEC_V4.md
 *
 * 단위 규칙
 * - 거리 / 반경 / 좌표: 맵 월드 좌표 픽셀 (맵마다 크기가 다름)
 * - 시간: 초 (전투 시계)
 * - 비율: 0~1 소수
 * - ASPD: 초당 공격 횟수 · Move: 초당 픽셀
 */

/* ------------------------------------------------------------------ */
/* 기하                                                                */
/* ------------------------------------------------------------------ */

export interface Vec2 {
  x: number;
  y: number;
}

export type Polygon = Vec2[];

/* ------------------------------------------------------------------ */
/* 씬 (SPEC §1.2)                                                       */
/* ------------------------------------------------------------------ */

export type Scene = "LOADING" | "TITLE" | "WORLD" | "LEGION" | "TALENT" | "BATTLE";

/** 씬을 이탈하지 않는 오버레이 모달 */
export type OverlayModal = "CODEX" | "SETTINGS" | "MISSIONS" | "TREASURY";

export type BattleSpeed = 1 | 1.5 | 2 | 3 | 4;
export const BATTLE_SPEEDS: readonly BattleSpeed[] = [1, 1.5, 2, 3, 4];

export type Difficulty = "NORMAL" | "HEROIC";

export type ChapterId = 1 | 2 | 3 | 4 | 5;

/* ------------------------------------------------------------------ */
/* 전투 공통                                                            */
/* ------------------------------------------------------------------ */

/** PATH = 길 위, SIDE = 길옆, AIR = 맵 어디든 (비행) — SPEC §3.2 */
export type Zone = "PATH" | "SIDE" | "AIR";

export type DamageNature = "PHYSICAL" | "MAGIC";

/** 공격 속성 (v6 상성) — 적마다 약점 · 저항 · 면역이 다르다 */
export type Element = "SLASH" | "PIERCE" | "CRUSH" | "FIRE" | "VENOM" | "SHOCK" | "DARK" | "BLAST";

/** 적의 속성 상성 */
export interface Affinity {
  weak?: Element[];
  resist?: Element[];
  immune?: Element[];
}

export type AttackShape = "SINGLE" | "CIRCLE" | "CONE" | "LINE";

export type StatusId = "BLEED" | "POISON" | "BURN" | "SLOW" | "STUN" | "ROOT" | "FEAR";

/** 적중 시 부여 효과 */
export interface OnHit {
  status: StatusId;
  /** 지속시간 (초). 없으면 상태 기본값 */
  dur?: number;
  /** 둔화 비율 등 세기 */
  power?: number;
  /** 발동 확률 (기본 1) */
  chance?: number;
}

/** 몬스터 · 함정 · 군주 공용 변형치 — 기본 정의와 Ⅳ 갈래에 쓴다 */
export interface Mods {
  hpMul?: number;
  atkMul?: number;
  aspdMul?: number;
  rangeMul?: number;
  aoeMul?: number;
  /** 광역 반경을 새로 부여 (단일 공격 → 광역) */
  aoe?: number;
  armor?: number;
  magicResist?: number;
  onHit?: OnHit[];
  lifesteal?: number;
  /** N타마다 광역 (aoe 반경 없으면 50) */
  nthAoe?: number;
  /** N타마다 기절 */
  nthStun?: { every: number; dur: number };
  blockAdd?: number;
  bleedStacks?: number;
  summonAdd?: number;
  summonPower?: number;
  undyingSec?: number;
  /** HP 비율 이하 적에게 피해 배율 */
  execute?: { below: number; mul: number };
  crit?: { chance: number; mul: number };
  /** 연쇄 번개 대상 수 */
  chain?: number;
  multiShot?: number;
  /** 공중 대상 피해 배율 */
  antiAirMul?: number;
  regen?: number;
  /** 처치 시 최대 HP 비율 회복 */
  killHeal?: number;
  /** 급습 시 주변 적 출혈 */
  diveBleed?: boolean;
  /** 공격 속성 바꾸기 (Ⅳ 갈래) */
  element?: Element;
  /* 함정 전용 */
  burstCount?: number;
  fireZone?: boolean;
  vulnerable?: number;
  slow?: number;
  knockback?: number;
  stun?: number;
  firstHitMul?: number;
}

/* ------------------------------------------------------------------ */
/* 몬스터 (SPEC §6)                                                     */
/* ------------------------------------------------------------------ */

export type MonsterId =
  | "goblin"
  | "mud-golem"
  | "skeleton-mage"
  | "bat"
  | "spider"
  | "troll"
  | "lich"
  | "gargoyle"
  | "dullahan"
  | "vampire";

/**
 * - BLOCKER: 길 위 저지형 근접
 * - RANGED: 길옆 원거리
 * - FLYER: 공중, 지킬 지점 주변을 날며 공격 (저지 불가)
 * - LEAPER: 길옆에서 길 위 적에게 도약 (거미)
 * - SUMMONER: 길옆 원거리 + 길 위에 해골 소환 (리치)
 * - DIVER: 공중, 후방 급습 (뱀파이어)
 */
export type MonsterRole = "BLOCKER" | "RANGED" | "FLYER" | "LEAPER" | "SUMMONER" | "DIVER";

export type Branch = "A" | "B";

export type Tier = 1 | 2 | 3 | 4;

export interface BranchDef {
  name: string;
  desc: string;
  mods: Mods;
}

export interface UnlockRule {
  /** 해금 비용 (골드). 0 = 처음부터 */
  gold: number;
  /** 이 일반 스테이지 번호(S)를 클리어하면 상점에 열림. 0 = 처음부터 */
  afterStage: number;
}

export interface MonsterDef {
  id: MonsterId;
  name: string;
  role: MonsterRole;
  zone: Zone;
  cost: number;
  command: number;
  hp: number;
  atk: number;
  aspd: number;
  /** 공격 사거리 (근접은 0 — 접촉 거리) */
  range: number;
  /** 감지 반경 (지킬 지점 기준) */
  detect: number;
  move: number;
  /** 저지 수 (저지형만) */
  block: number;
  /** 충돌 반경 */
  size: number;
  shape: AttackShape;
  aoe: number;
  nature: DamageNature;
  canHitAir: boolean;
  flying: boolean;
  mods: Mods;
  branches: Record<Branch, BranchDef>;
  branchCost: number;
  unlock: UnlockRule;
  /** 단계별 스프라이트 (Ⅰ, Ⅱ, Ⅲ, Ⅳ) */
  sprites: [string, string, string, string];
  short: string;
  description: string;
}

/* ------------------------------------------------------------------ */
/* 함정 (SPEC §9)                                                       */
/* ------------------------------------------------------------------ */

export type TrapId = "arrow-turret" | "mine" | "spike-floor" | "flame-turret" | "poison-gas" | "lightning-trap" | "crusher-wall";

/**
 * - TURRET: 길옆 포탑, HP 보유 · 부서지면 25초 뒤 재건
 * - AMBUSH: 길 위 매복, 밟히면 (지연 후) 발동 → 재장전
 * - FLOOR: 길 위 지속 장판
 * - CRUSHER: 길옆, 가까운 길 위 지점을 주기적으로 내려침 + 밀어내기
 */
export type TrapKind = "TURRET" | "AMBUSH" | "FLOOR" | "CRUSHER";

export interface TrapDef {
  id: TrapId;
  name: string;
  kind: TrapKind;
  zone: Zone;
  cost: number;
  command: number;
  hp: number;
  atk: number;
  /** 포탑 공속 (초당) */
  aspd: number;
  /** 매복 재장전 · 압착 주기 (초) */
  period: number;
  range: number;
  trigger: number;
  aoe: number;
  shape: AttackShape;
  nature: DamageNature;
  canHitAir: boolean;
  size: number;
  /** 매복 발동 지연 선택지 */
  delays?: number[];
  mods: Mods;
  /** 독가스 · 지속 장판 지속시간 */
  duration?: number;
  branches: Record<Branch, BranchDef>;
  branchCost: number;
  unlock: UnlockRule;
  short: string;
  description: string;
}

export type CardRef = { kind: "MONSTER"; id: MonsterId } | { kind: "TRAP"; id: TrapId };

export const cardKey = (c: CardRef): string => `${c.kind}:${c.id}`;

/* ------------------------------------------------------------------ */
/* 군주 (SPEC §7)                                                       */
/* ------------------------------------------------------------------ */

export type LordId = "fenrir" | "chimera" | "arcane-colossus" | "corrupted-worldtree" | "dragon";

export type SkillId = "roar" | "pounce" | "meteor" | "chain-lightning" | "mana-barrier" | "entangle" | "life-spring" | "terror-roar";

export interface LordDef {
  id: LordId;
  name: string;
  /** 이 챕터 보스(X-4)를 클리어하면 구매 가능. 0 = 처음부터 */
  afterChapter: number;
  price: number;
  /** 전투 중 마력 강화 비용 배율 (LORD_TIER_COST × 이 값) */
  tierCostMul: number;
  flying: boolean;
  hp: number;
  atk: number;
  aspd: number;
  move: number;
  range: number;
  detect: number;
  block: number;
  size: number;
  shape: AttackShape;
  aoe: number;
  nature: DamageNature;
  canHitAir: boolean;
  mods: Mods;
  /** 공격 시 주변 아군 최대 HP 비율 회복 */
  healAllies?: number;
  skills: [{ id: SkillId; cd: number }, { id: SkillId; cd: number }];
  spriteScale: number;
  short: string;
  description: string;
}

export interface SkillDef {
  id: SkillId;
  name: string;
  /** 조준이 필요한지 (false 면 군주 위치에서 즉시) */
  aimed: boolean;
  radius: number;
  desc: string;
}

/* ------------------------------------------------------------------ */
/* 적 (SPEC §10)                                                        */
/* ------------------------------------------------------------------ */

export type EnemyId =
  | "recruit"
  | "knight"
  | "archer"
  | "mage"
  | "priest"
  | "thief"
  | "hunter"
  | "shieldbearer"
  | "griffin"
  | "sapper"
  | "berserker"
  | "paladin"
  | "ranger"
  | "archmage"
  | "saint"
  | "treasure-cart"
  | "boss-grom"
  | "boss-sylva"
  | "boss-orvin"
  | "boss-elia"
  | "boss-leon";

export type EnemyClass = "BASIC" | "HERO" | "BOSS";

export type BossSkill =
  | { kind: "CHARGE"; every: number; dist: number; stun: number }
  | { kind: "SUMMON"; every: number; enemy: EnemyId; count: number }
  | { kind: "ENRAGE"; below: number; atkMul: number; moveMul: number }
  | { kind: "BLINK"; every: number; dist: number }
  | { kind: "METEOR"; every: number; ratio: number; radius: number }
  | { kind: "MASS_HEAL"; every: number; radius: number; ratio: number }
  | { kind: "REVIVE"; every: number; count: number }
  | { kind: "INVULN"; below: number; dur: number }
  | { kind: "HOLY_WAVE"; every: number; length: number; ratio: number };

export interface EnemyDef {
  id: EnemyId;
  name: string;
  cls: EnemyClass;
  hp: number;
  atk: number;
  aspd: number;
  move: number;
  range: number;
  aoe: number;
  armor: number;
  magicResist: number;
  bounty: number;
  lives: number;
  size: number;
  flying: boolean;
  canHitAir: boolean;
  nature: DamageNature;
  /** 일반 스테이지 첫 등장 S */
  firstStage: number;
  /** 원거리면 공중 유닛 우선 */
  preferAir?: boolean;
  /** 후방 대상 (뱀파이어 급습 대상) */
  backline?: boolean;
  evasion?: number;
  thief?: boolean;
  sapper?: boolean;
  /** 현상금 사냥꾼: HUNTER_DETECT 안의 군주를 쫓아간다 */
  lordHunter?: boolean;
  /** 군주에게 주는 피해 배율 */
  lordDamageMul?: number;
  /** 적중 시 상태이상 */
  onHit?: OnHit[];
  /** 주변 아군 회복: amount (S=1 기준), interval, radius */
  heal?: { amount: number; every: number; radius: number; cleanse?: boolean };
  berserk?: boolean;
  auraDR?: { ratio: number; radius: number };
  shield?: { every: number; ratio: number };
  multiShot?: number;
  crit?: { chance: number; mul: number };
  blink?: { every: number; dist: number };
  bossSkills?: BossSkill[];
  /** 보물 수레: 처치 시 마력 (통과해도 생명 손실 없음) */
  cart?: number;
  sprite: string;
  spriteScale: number;
  description: string;
}

/* ------------------------------------------------------------------ */
/* 맵 (SPEC §3)                                                         */
/* ------------------------------------------------------------------ */

export type MapTheme = "moss" | "canyon" | "crystal" | "cathedral" | "lava";

export interface RouteDef {
  id: string;
  /** 입구 노드부터 메인 코어 노드까지 */
  nodes: string[];
}

export interface MapDef {
  id: string;
  name: string;
  chapter: ChapterId;
  theme: MapTheme;
  width: number;
  height: number;
  pathWidth: number;
  nodes: Record<string, Vec2>;
  routes: RouteDef[];
  /** 입구 노드 id */
  spawns: string[];
  core: string;
  /** 보조 코어가 있는 노드 id */
  subCores: string[];
}

/** 런타임 해석된 경로 */
export interface ResolvedRoute {
  id: string;
  spawn: string;
  points: Vec2[];
  /** 누적 거리 (points 와 같은 길이) */
  cum: number[];
  length: number;
  /** 이 경로가 지나는 보조 코어 (경로 거리 순) */
  subCores: { id: string; at: number }[];
}

export interface Edge {
  a: Vec2;
  b: Vec2;
}

export interface Decor {
  kind: "rock" | "pillar" | "crystal" | "bones" | "pool" | "torch" | "mushroom";
  pos: Vec2;
  r: number;
  seed: number;
}

export interface ResolvedMap {
  def: MapDef;
  routes: ResolvedRoute[];
  edges: Edge[];
  core: Vec2;
  subCores: { id: string; pos: Vec2 }[];
  spawns: { id: string; pos: Vec2 }[];
  decor: Decor[];
}

/* ------------------------------------------------------------------ */
/* 스테이지 · 웨이브 (SPEC §2, §5, §10.5)                                */
/* ------------------------------------------------------------------ */

export type StageKey = `${Difficulty}-${number}`;

export interface SpawnGroup {
  enemy: EnemyId;
  count: number;
  route: string;
  /** 웨이브 시작 후 첫 개체 출현까지 (초) */
  start: number;
  interval: number;
  /** 파티: enemy 가 선두(탱커/영웅), 이 목록이 뒤따르는 파티원 — 한 번에 함께 나온다 */
  party?: EnemyId[];
}

export interface WaveDef {
  index: number;
  groups: SpawnGroup[];
  /** 마지막 출현까지 걸리는 시간 */
  duration: number;
  /** 고비 · 최종 표시 */
  tag?: "CRISIS" | "FINAL" | "BOSS";
  /** 무한 모드: 이 웨이브 적 HP · 공격력 배율 */
  hpMul?: number;
}

/** 주간 변형 · 무한 모드 규칙 (v5) */
export interface StageRules {
  manaRegenMul?: number;
  enemyMoveMul?: number;
  bountyMul?: number;
  allyHpMul?: number;
  /** 모든 적 물리 · 마법 방어 +p */
  enemyResistAdd?: number;
}

export type BattleMode = "STORY" | "WEEKLY" | "ENDLESS";

export interface StoryCard {
  title: string;
  lines: string[];
  /** 카드 종류 — 머리글 · 색 (v5) */
  kind?: "CHAPTER" | "STAGE" | "BOSS" | "NIGHTMARE" | "ENDING" | "JOIN";
  /** 집사 모르그 한마디 */
  morg?: string;
  /** 나무 팻말 그림에 적을 글 (첫 판 카드) */
  sign?: string;
}

export interface StageDef {
  key: StageKey;
  difficulty: Difficulty;
  chapter: ChapterId;
  /** 챕터 내 스테이지 (1~4) */
  floor: number;
  /** 전체 번호 S (1~20) */
  index: number;
  label: string;
  name: string;
  mapId: string;
  isBoss: boolean;
  enemyHpMul: number;
  enemyAtkMul: number;
  /** 머릿수 배율 (3·4장) — 수는 x crowd, 일반 모험가 HP·ATK·현상금은 / crowd */
  crowd: number;
  waves: WaveDef[];
  startMana: number;
  commandCap: number;
  /** 챕터 배율 (현상금 · 재건 · 조기 호출) */
  factor: number;
  lives: number;
  storyCard?: StoryCard;
  report?: string;
  /** 이 스테이지에서 처음 나오는 적 */
  newEnemies: EnemyId[];
  mode?: BattleMode;
  rules?: StageRules;
  /** 챕터 맵 기믹 끄기 (튜토리얼 · 무한 모드는 켬) */
  noGimmick?: boolean;
}

/* ------------------------------------------------------------------ */
/* 특성 트리 (SPEC §8.3)                                                 */
/* ------------------------------------------------------------------ */

export type TalentBranch = "LEGION" | "TRAP" | "LORD" | "DUNGEON";

export type TalentId =
  | "legion-hp"
  | "legion-atk"
  | "legion-command"
  | "legion-respawn"
  | "legion-block"
  | "legion-iv"
  | "trap-atk"
  | "trap-rearm"
  | "trap-hp"
  | "trap-aoe"
  | "trap-cost"
  | "trap-double"
  | "lord-hp"
  | "lord-regen"
  | "lord-respawn"
  | "lord-skill1"
  | "lord-skill2"
  | "lord-cd"
  | "dungeon-regen"
  | "dungeon-start"
  | "dungeon-bounty"
  | "dungeon-subcore"
  | "dungeon-greed"
  | "dungeon-lives";

export interface TalentDef {
  id: TalentId;
  branch: TalentBranch;
  name: string;
  /** 랭크당 효과 문구 */
  desc: string;
  maxRank: number;
  /** (예전) 골드 비용 — 저장 v2 이전 특성 환불 계산에만 쓴다 */
  cost: number;
  /** 랭크당 수치 */
  value: number;
}

export type TalentRanks = Partial<Record<TalentId, number>>;

/* ------------------------------------------------------------------ */
/* 세이브                                                               */
/* ------------------------------------------------------------------ */

export interface Deck {
  /** 최대 8장 */
  cards: CardRef[];
  lord: LordId;
}

export interface StageRecord {
  cleared: boolean;
  clearCount: number;
  stars: number;
  bestLives: number;
}

export interface GameSettings {
  battleSpeed: BattleSpeed;
  muted: boolean;
  bgmVolume: number;
  sfxVolume: number;
  vibration: boolean;
  screenFx: boolean;
  /** 전투 중 실시간 딜 미터 표시 */
  damageMeter: boolean;
}

export type DailyMissionId = "CLEAR" | "KILLS" | "SKILLS" | "EARLY_CALLS" | "UPGRADES" | "THREE_STAR";

export interface DailyState {
  date: string;
  progress: Partial<Record<DailyMissionId, number>>;
  claimed: DailyMissionId[];
}

export interface SaveData {
  version: number;
  createdAt: string;
  updatedAt: string;
  gold: number;
  unlockedMonsters: MonsterId[];
  unlockedTraps: TrapId[];
  ownedLords: LordId[];
  /** cardKey → 해금한 Ⅳ 갈래 */
  branches: Record<string, Branch[]>;
  talents: TalentRanks;
  /** 지금 쓰는 덱 (= decks[deckSlot] 의 사본 — 전투 · 특성 화면은 이것만 읽는다) */
  deck: Deck;
  /** 덱 프리셋 1 · 2 · 3 */
  decks: Deck[];
  /** 고른 프리셋 (0 · 1 · 2) */
  deckSlot: number;
  stageRecords: Partial<Record<StageKey, StageRecord>>;
  seenStoryCards: StageKey[];
  seenGuides: string[];
  settings: GameSettings;
  daily: DailyState;
  /** 달성한 도전 과제 (스테이지 키) — v5 */
  challengesDone: StageKey[];
  /** 주간 변형 보상을 받은 주 키 */
  weeklyDone: string;
  /** 끝없는 심연 최고 웨이브 */
  endlessBest: number;
  /** 산 군주 외형 (lordId:skinId) */
  ownedSkins: string[];
  /** 고른 외형 */
  lordSkin: Partial<Record<LordId, string>>;
  /** 산 외형 (cosmetics.ts id) */
  cosmetics: string[];
  /** 장착 외형 — 칸("core" · "death" · "m:<id>" · "t:<id>") → 외형 id */
  equipped: Partial<Record<string, string>>;
  /** 진열한 전리품 (적 id) */
  trophies: string[];
}
