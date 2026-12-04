/**
 * Dungeon Maker v3 — 핵심 타입 정의
 * 기준 문서: docs/SPEC_V3.md
 *
 * 단위 규칙
 * - 거리 / 반경 / 좌표: 가로형 맵 월드 좌표(1000 x 400) 픽셀
 * - 시간(duration, cooldown, interval): 초
 * - 비율(ratio): 0~1 소수 (0.25 = 25%)
 * - ASPD: 초당 공격 횟수
 * - MoveSpd: 초당 픽셀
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
/* 씬 머신 (SPEC §1)                                                    */
/* ------------------------------------------------------------------ */

export type Scene =
  | "LOADING"
  | "TITLE"
  | "STAGE_SELECT"
  | "BARRACKS"
  | "DEPLOY"
  | "BATTLE"
  | "RESULT";

/** 씬을 이탈하지 않는 오버레이 모달 */
/** ARMORY = 유물 모달, MISSIONS = 일일 임무 모달 */
export type OverlayModal = "CODEX" | "SETTINGS" | "ARMORY" | "MISSIONS";

export type BattleSpeed = 1 | 1.5 | 2;

/* ------------------------------------------------------------------ */
/* 배치 구역 & 레이어 (SPEC §3)                                          */
/* ------------------------------------------------------------------ */

/**
 * - FLOOR: 통로 내부 클램핑
 * - WALL: 최근접 벽면 스냅 + 통로 방향 회전
 * - AIR: 맵 전체 자유 배치 + 그림자 오프셋
 * - WALL_OR_FLOOR: WALL / FLOOR 중 드롭 위치에 가까운 쪽
 * - WALL_SPAN: 벽 스냅 후 반대편 벽까지 자동 직선 연결 (화염 인계철선)
 */
export type PlacementZone = "FLOOR" | "WALL" | "AIR" | "WALL_OR_FLOOR" | "WALL_SPAN";

export type RenderLayer = "GROUND_TRAP" | "GROUND_UNIT" | "AIR_UNIT";

/* ------------------------------------------------------------------ */
/* 난이도 / 등급                                                        */
/* ------------------------------------------------------------------ */

/** ADVANCED = 화면 표기 "영웅" 난이도 */
export type Difficulty = "NORMAL" | "ADVANCED";

/** 육성 몬스터 등급. 전설 등급은 존재하지 않는다. */
export type UnitTier = "COMMON" | "ADVANCED" | "RARE" | "ELITE";

/* ------------------------------------------------------------------ */
/* 전투 공통                                                            */
/* ------------------------------------------------------------------ */

export interface CombatStats {
  hp: number;
  atk: number;
  /** 초당 공격 횟수 */
  aspd: number;
  /** 초당 이동 픽셀 (고정형은 0) */
  moveSpeed: number;
}

/** R: footprint - detect - attack - aoe */
export interface Radii {
  /** 충돌/점유 반경. 모든 개체 ≤ 28 */
  footprint: number;
  /** 적 감지 반경 */
  detect: number;
  /** 공격 사거리 */
  attack: number;
  /** 광역 반경 (0 = 단일) */
  aoe: number;
}

export type DamageNature = "PHYSICAL" | "MAGIC";

/** 공격 형태 — 피격 판정 모양 */
export type AttackShape =
  /** 단일 대상 */
  | "SINGLE"
  /** 대상 지점 중심 원형 (aoe 반경) */
  | "CIRCLE"
  /** 시전자 전방 부채꼴 (aoe 반경) */
  | "CONE"
  /** 시전자 중심 원형 (aoe 반경) */
  | "SELF_CIRCLE"
  /** 직선 관통 (attack 길이, aoe = 폭의 절반) */
  | "LINE_PIERCE";

export type TargetPriority =
  | "NEAREST"
  /** 터렛형 함정 우선 (기사) */
  | "TURRET"
  /** 공중 유닛 우선 (궁수, 레인저) */
  | "AIR"
  /** 후방 힐러·마법사·궁수 우선 (뱀파이어) */
  | "BACKLINE"
  /** 체력 비율이 가장 낮은 아군 (힐러) */
  | "LOWEST_HP_RATIO_ALLY";

/* ------------------------------------------------------------------ */
/* 상태이상 (SPEC §4.2)                                                 */
/* ------------------------------------------------------------------ */

/** 지속 피해/디버프 4종 */
export type DotStatusId = "BLEED" | "POISON" | "BURN" | "SLOW";

/** 행동 제어 — 지속시간은 부여하는 개체가 정한다 */
export type ControlStatusId = "STUN" | "ROOT" | "FEAR";

export type StatusEffectId = DotStatusId | ControlStatusId;

export interface StatusEffectDef {
  id: StatusEffectId;
  name: string;
  /** 기본 지속시간. 제어 상태이상은 0 (부여자 지정) */
  durationSec: number;
  maxStacks: number;
  /** 초당 대상 최대HP 비율 피해 (출혈) */
  dpsMaxHpRatio?: number;
  /** 보스 대상 초당 최대HP 비율 상한 (출혈, 중첩 1회분 기준) */
  bossDpsMaxHpRatioCap?: number;
  /** 초당 시전자 ATK 비율 피해 (독, 화상) */
  dpsCasterAtkRatio?: number;
  /** 받는 회복량 감소 비율 (독) */
  healReduction?: number;
  /** 이동속도 감소 비율 (둔화) */
  moveSpeedReduction?: number;
}

/** 런타임 개체에 붙는 상태이상 인스턴스 */
export interface ActiveStatus {
  id: StatusEffectId;
  remainingSec: number;
  stacks: number;
  /** 시전 시점 ATK 스냅샷 (독/화상 피해 계산) */
  casterAtk: number;
  sourceId: string;
}

/* ------------------------------------------------------------------ */
/* 능력 (몬스터 / 보스 / 함정 / 모험가 공용)                               */
/* ------------------------------------------------------------------ */

export type Ability =
  /** 적중 시 상태이상 부여 */
  | { kind: "APPLY_STATUS"; status: StatusEffectId; durationSec?: number; chance?: number }
  /** 가한 피해의 ratio 만큼 회복 */
  | { kind: "LIFESTEAL"; ratio: number }
  /** 받는 피해 감소 */
  | { kind: "DAMAGE_REDUCTION"; nature: DamageNature; ratio: number }
  /** N타마다 광역 타격 (aoe 반경) */
  | { kind: "NTH_HIT_AOE"; every: number }
  /** N타마다 흡혈 마법 공격 */
  | { kind: "NTH_HIT_MAGIC_LIFESTEAL"; every: number; ratio: number }
  /** 초당 최대HP 비율 재생 */
  | { kind: "REGEN"; maxHpRatioPerSec: number }
  /** 하수인 소환 */
  | {
      kind: "SUMMON";
      cooldownSec: number;
      /** 소환수 스탯 = 시전자 스탯 x statRatio */
      statRatio: number;
      maxAlive: { unitId: MonsterId; count: number }[];
    }
  /** 벽면 매복 — 감지 반경 안에 들어오면 도약 */
  | { kind: "AMBUSH_LEAP" }
  /** 고속 도약 진입 */
  | { kind: "LEAP" }
  /** 공중 배치 후 지상 후방으로 급강하 */
  | { kind: "DIVE" }
  /** 사망 피해를 받으면 charges 회 durationSec 동안 불사 */
  | { kind: "UNDYING"; durationSec: number; charges: number }
  /** 처치 시 최대HP 비율 회복 (+ 즉시 재도약) */
  | { kind: "ON_KILL_HEAL"; maxHpRatio: number; resetLeap: boolean }
  /**
   * 함정 지속 피해 — 초당 ATK x dpsAtkRatio, durationSec 동안.
   * afterContact: 공격이 계속 닿는 동안은 보류, 닿지 않게 된 순간부터 시작 (화염 방사 포탑)
   */
  | { kind: "LINGER_DOT"; status: "BURN" | "POISON"; dpsAtkRatio: number; durationSec: number; afterContact?: boolean }
  /**
   * 연쇄 — 맞은 적에서 jumpRange 안의 다른 적에게 계속 번진다 (같은 적은 1회만).
   * statusMaxJumps: 연쇄로 맞은 적 중 이 순번까지만 상태이상(기절) 부여
   */
  | { kind: "CHAIN"; jumpRange: number; statusMaxJumps?: number }
  /** 착탄 지점 지속 장판 */
  | { kind: "GROUND_ZONE"; status: DotStatusId; durationSec: number; dpsAtkRatio: number }
  /** 공격 시 주변(aoe 반경) 아군 최대HP 비율 치유 */
  | { kind: "HEAL_ALLIES_ON_ATTACK"; maxHpRatio: number }
  /** 단일/광역 회복 — 회복량 = ATK x powerAtkRatio */
  | { kind: "HEAL"; area: boolean; powerAtkRatio: number }
  /** 주변(aoe 반경) 아군 피해 감소 오라 */
  | { kind: "AURA_DAMAGE_REDUCTION"; ratio: number }
  /** 주변(aoe 반경) 아군 공격력 증가 오라 */
  | { kind: "AURA_ATK_BUFF"; ratio: number }
  /** 주기적 자기 보호막 (최대HP 비율) */
  | { kind: "PERIODIC_SHIELD"; intervalSec: number; maxHpRatio: number }
  /** 주기적 아군 상태이상 정화 */
  | { kind: "PERIODIC_CLEANSE"; intervalSec: number; count: number; statuses: StatusEffectId[] }
  /** 동시 다중 대상 공격 */
  | { kind: "MULTI_SHOT"; targets: number }
  /** 치명타 */
  | { kind: "CRIT"; chance: number; multiplier: number }
  /** 터렛 대상 피해 배율 */
  | { kind: "BONUS_VS_TURRET"; multiplier: number }
  /** 넉백 */
  | { kind: "KNOCKBACK"; distance: number };

/* ------------------------------------------------------------------ */
/* 해금 조건                                                            */
/* ------------------------------------------------------------------ */

export type UnlockCondition =
  | { kind: "INITIAL" }
  /** 대응 하위 유닛이 해당 레벨 도달 (조합 아님 — 하위 유닛은 소모되지 않는다) */
  | { kind: "UNIT_LEVEL"; unitId: MonsterId; level: number }
  /** 해당 스테이지 클리어 */
  | { kind: "STAGE_CLEAR"; difficulty: Difficulty; stage: number }
  /** 일반 스테이지 해당 층 개방(= 직전 층 클리어) 시 사용 가능 */
  | { kind: "STAGE_REACHED"; stage: number };

/* ------------------------------------------------------------------ */
/* 육성 몬스터 (SPEC §6)                                                */
/* ------------------------------------------------------------------ */

export type MonsterId =
  | "mud-golem"
  | "goblin"
  | "skeleton"
  | "spider"
  | "bat"
  | "stone-golem"
  | "hobgoblin"
  | "skeleton-mage"
  | "venom-spider"
  | "vampire-bat"
  | "iron-golem"
  | "troll"
  | "lich"
  | "giant-spider"
  | "gargoyle"
  | "dullahan"
  | "vampire"
  | "balrog";

export interface MonsterDef {
  id: MonsterId;
  name: string;
  tier: UnitTier;
  zone: PlacementZone;
  layer: RenderLayer;
  /** Lv.1 기준 */
  base: CombatStats;
  radii: Radii;
  /** false 면 지상 모험가를 저지하지 못한다 (공중 유닛 등) */
  blocksGround: boolean;
  canHitAir: boolean;
  damageNature: DamageNature;
  attackShape: AttackShape;
  targetPriority: TargetPriority;
  role: string;
  description: string;
  abilities: Ability[];
  /** 정예 Lv.10 고유 각성 패시브 */
  awakening?: { level: number; description: string; abilities: Ability[] };
  unlock: UnlockCondition;
  /** 해금 트리상 하위 유닛 */
  evolvesFrom?: MonsterId;
}

/* ------------------------------------------------------------------ */
/* 던전 군주 (SPEC §7) — 내부 id 는 v2 아군 보스 id 를 그대로 쓴다          */
/* ------------------------------------------------------------------ */

export type AllyBossId = "fenrir" | "chimera" | "arcane-colossus" | "corrupted-worldtree" | "dragon";

export interface AllyBossDef {
  id: AllyBossId;
  name: string;
  chapter: ChapterId;
  /** 해금 조건 */
  unlock: UnlockCondition;
  /** 공중 군주 (어디든 이동) */
  flying: boolean;
  layer: RenderLayer;
  base: CombatStats;
  radii: Radii;
  blocksGround: boolean;
  canHitAir: boolean;
  damageNature: DamageNature;
  attackShape: AttackShape;
  targetPriority: TargetPriority;
  description: string;
  abilities: Ability[];
  /** 스프라이트 렌더 배율 (판정 반경과 무관) */
  spriteScale: number;
  /** 고유 스킬 2개 */
  skills: [LordSkillSlot, LordSkillSlot];
}

export interface LordSkillSlot {
  id: SkillId;
  cooldownSec: number;
}

/* ------------------------------------------------------------------ */
/* 함정 (SPEC §8)                                                       */
/* ------------------------------------------------------------------ */

export type TrapId =
  | "arrow-turret"
  | "flame-turret"
  | "mine"
  | "spike-floor"
  | "poison-gas"
  | "lightning-trap"
  | "fire-tripwire"
  | "crusher-wall";

/**
 * - TURRET: HP 보유, 파괴 가능, 반복 공격
 * - AMBUSH: 1회 발동 후 소멸
 * - INSTALL: 1회성 특수 기믹
 * 1회성 함정(AMBUSH/INSTALL)은 자동 복구되지 않는다 — 유물 '재조립 톱니'로만 매복 함정을 재설치.
 */
export type TrapCategory = "TURRET" | "AMBUSH" | "INSTALL";

export type TrapShape =
  | "SINGLE"
  | "CIRCLE"
  | "CONE"
  /** 벽 ↔ 반대편 벽 직선 연결 */
  | "SPAN_LINE"
  /** 통로 방향 직사각형 */
  | "RECT_ALONG_NORMAL";

export interface TrapRadii {
  footprint: number;
  /** 터렛 사거리 */
  attack?: number;
  /** 매복/설치형 발동 반경 */
  trigger?: number;
  aoe: number;
}

export interface TrapDef {
  id: TrapId;
  name: string;
  category: TrapCategory;
  zone: PlacementZone;
  layer: "GROUND_TRAP";
  /** 터렛형만 보유 */
  hp?: number;
  /** 피해량. 독가스 폭탄은 초당 피해 */
  atk: number;
  /** 터렛형 초당 공격 횟수 */
  aspd?: number;
  radii: TrapRadii;
  shape: TrapShape;
  canHitAir: boolean;
  damageNature: DamageNature;
  singleUse: boolean;
  description: string;
  abilities: Ability[];
  unlock: UnlockCondition;
}

/* ------------------------------------------------------------------ */
/* 모험가 (SPEC §9)                                                     */
/* ------------------------------------------------------------------ */

export type AdventurerId =
  | "knight"
  | "archer"
  | "mage"
  | "healer"
  | "paladin"
  | "ranger"
  | "archmage"
  | "saint";

export type AdventurerClass = "BASIC" | "HERO";

export interface AdventurerDef {
  id: AdventurerId;
  name: string;
  class: AdventurerClass;
  base: CombatStats;
  radii: Radii;
  canHitAir: boolean;
  damageNature: DamageNature;
  attackShape: AttackShape;
  targetPriority: TargetPriority;
  /** 뱀파이어의 후방 우선 타격 대상 여부 (힐러·마법사·궁수 계열) */
  isBackline: boolean;
  isHealer: boolean;
  /** 일반 웨이브 첫 등장 스테이지 S (1~50) */
  firstStage: number;
  /** 영웅: 챕터 보스로 데뷔하는 스테이지 S */
  debutStage?: number;
  description: string;
  abilities: Ability[];
}

/* ------------------------------------------------------------------ */
/* 맵 (SPEC §3)                                                         */
/* ------------------------------------------------------------------ */

export type ChapterId = 1 | 2 | 3 | 4 | 5;

/** 예: "s-cave-a", "twin-passage-boss" */
export type MapId = string;

/** 챕터 내 맵 구조 — 1~3층 A / 4~5층 B / 6~7층 C / 8층 BOSS */
export type MapVariant = "A" | "B" | "C" | "BOSS";

export interface WallSegment {
  id: string;
  a: Vec2;
  b: Vec2;
  /** 통로 안쪽을 향하는 단위 법선 */
  normal: Vec2;
  /** 벽 스냅 시 개체 회전값 (라디안, 법선 방향) */
  angle: number;
  length: number;
}

export interface SpawnPoint {
  id: string;
  position: Vec2;
}

export interface MapDef {
  id: MapId;
  chapter: ChapterId;
  variant: MapVariant;
  /** 월드 크기 (가로형) */
  width: number;
  height: number;
  name: string;
  description: string;
  /** 통로 다각형 — 겹칠 수 있으며 바닥 = 합집합 */
  floorPolygons: Polygon[];
  /** 스냅 가능한 벽면 선분 (합집합 경계) */
  wallSegments: WallSegment[];
  spawnPoints: SpawnPoint[];
  corePoint: Vec2;
  /** spawnPoint.id → 해당 입구에서 코어까지의 경로점 */
  waypoints: Record<string, Vec2[]>;
}

/* ------------------------------------------------------------------ */
/* 스테이지 (SPEC §2, §5)                                                */
/* ------------------------------------------------------------------ */

/** 예: "NORMAL-12", "ADVANCED-50" */
export type StageKey = `${Difficulty}-${number}`;

export interface SpawnGroup {
  adventurerId: AdventurerId;
  count: number;
  spawnId: string;
  /** 웨이브 시작 후 첫 개체 출현까지 (초) */
  startOffsetSec: number;
  /** 같은 그룹 개체 간 출현 간격 (초) */
  intervalSec: number;
  /** 8층 보스 개체 여부 (HP 추가 배율 적용) */
  isBoss: boolean;
}

export interface WaveDef {
  index: number;
  /** 이전 웨이브 시작 후 이 웨이브 시작까지 (초). 첫 웨이브는 전투 시작 기준 */
  delaySec: number;
  groups: SpawnGroup[];
  /** 웨이브 특성 (SPEC §9.3) — 고정값, 챕터당 4웨이브 */
  trait?: WaveTrait;
}

/* ------------------------------------------------------------------ */
/* 웨이브 특성 (SPEC §9.3)                                               */
/* ------------------------------------------------------------------ */

/**
 * - TRAP_SIGHT: 매복·설치 함정을 감지해 공격 1회로 해체
 * - TURRET_HUNT: 터렛 우선 추격 + 터렛 대상 피해 1.5배
 * - TARGET_RANGED: 원거리 몬스터(공격 사거리 60 이상) 우선 추격
 * - HASTE: 이동속도 +30%
 */
export type WaveTraitKind = "TRAP_SIGHT" | "TURRET_HUNT" | "TARGET_RANGED" | "HASTE";

export interface WaveTrait {
  kind: WaveTraitKind;
  /** 특성이 붙는 직업 (해당 웨이브의 이 직업 전원) */
  job: AdventurerId;
}

/* ------------------------------------------------------------------ */
/* 스테이지 임무 · 기믹 · 경제 (SPEC §2.6, §4.4.2, §5)                    */
/* ------------------------------------------------------------------ */

export type StageMission =
  /** 군주가 한 번도 쓰러지지 않음 */
  | { kind: "LORD_ALIVE" }
  /** 웨이브 조기 호출 n회 이상 */
  | { kind: "EARLY_CALLS"; count: number }
  /** 군주 스킬 n회 이상 */
  | { kind: "SKILL_CASTS"; count: number }
  /** 해당 몬스터 n기 이상 소환 */
  | { kind: "USE_UNIT"; id: MonsterId; count: number }
  /** 함정으로 n명 이상 처치 */
  | { kind: "TRAP_KILLS"; count: number }
  /** 군주로 n명 이상 처치 */
  | { kind: "LORD_KILLS"; count: number }
  /** 함정 소환 0 */
  | { kind: "NO_TRAP" };

export type GimmickId = "MANA_WELL" | "LAVA" | "ROCKFALL" | "DARK";

export interface StageEconomy {
  startMana: number;
  manaPerSec: number;
  commandCap: number;
  /** 챕터 배율 (처치 마력 · 조기 호출 보너스) */
  factor: number;
}

export type DailyMissionId = "CLEAR" | "KILLS" | "SKILLS" | "EARLY_CALLS" | "SUMMONS" | "THREE_STAR";

export interface DailyState {
  /** 기기 현지 날짜 YYYY-MM-DD */
  date: string;
  progress: Partial<Record<DailyMissionId, number>>;
  claimed: DailyMissionId[];
}

export type BranchChoice = "A" | "B";

export interface Deck {
  /** 최대 6종 */
  monsters: MonsterId[];
  /** 최대 2종 */
  traps: TrapId[];
  lord: AllyBossId;
}

/* ------------------------------------------------------------------ */
/* 유물 & 스킬 (SPEC §10, §11)                                           */
/* ------------------------------------------------------------------ */

export type SkillId = "meteor" | "chain-lightning" | "frost-storm" | "tornado" | "roar" | "entangle";

export type RelicId =
  | "rusty-gear"
  | "golem-heartstone"
  | "sharp-fang"
  | "goblin-vault"
  | "viper-fang"
  | "bat-cloak"
  | "mana-crystal"
  | "ember-jar"
  | "engineer-hammer"
  | "broken-crown"
  | "hunter-scope"
  | "chain-detonator"
  | "wraith-lantern"
  | "mana-scale"
  | "warlord-banner"
  | "guardian-seal"
  | "rebuild-gear"
  | "war-horn"
  | "legion-pact"
  | "abyss-eye";

export interface StoryCard {
  title: string;
  /** 2~3줄 */
  lines: string[];
}

export interface StageDef {
  key: StageKey;
  difficulty: Difficulty;
  chapter: ChapterId;
  /** 챕터 내 층 (1~8) */
  floor: number;
  /** 전체 스테이지 번호 S (1~40) */
  index: number;
  label: string;
  mapId: MapId;
  isBossStage: boolean;
  /** 적 HP/ATK 배율 (난이도 포함) */
  enemyMultiplier: number;
  /** 8층 보스 개체 HP 추가 배율 */
  bossHpMultiplier: number;
  waves: WaveDef[];
  economy: StageEconomy;
  gimmick?: GimmickId;
  /** ★3 스테이지 임무 */
  mission: StageMission;
  /** X-1 / X-8 연출 카드 */
  storyCard?: StoryCard;
  /** 1~7층 RESULT 상단 전황 보고 1줄 */
  battleReport?: string;
}

/* ------------------------------------------------------------------ */
/* 배치 & 세이브                                                        */
/* ------------------------------------------------------------------ */

export type PlacedEntity =
  | { kind: "MONSTER"; defId: MonsterId; position: Vec2; rotation: number }
  | { kind: "TRAP"; defId: TrapId; position: Vec2; rotation: number; spanEnd?: Vec2; delay?: number };

export interface StageRecord {
  cleared: boolean;
  clearCount: number;
  firstClearedAt?: string;
  /** 최고 별점 (0~3) */
  stars?: number;
}

export interface GameSettings {
  battleSpeed: BattleSpeed;
  /** 전체 음소거 */
  muted: boolean;
  bgmVolume: number;
  sfxVolume: number;
  vibration: boolean;
  /** 화면 흔들림 · 번쩍임 연출 (끄면 흔들림/가장자리 섬광/정지 연출 없음) */
  screenFx: boolean;
}

export interface SaveData {
  version: number;
  createdAt: string;
  updatedAt: string;
  gold: number;
  magicStone: number;
  /** 해금된 몬스터와 레벨 (1~10, 정예 1~20). 키가 없으면 미해금 */
  unitLevels: Partial<Record<MonsterId, number>>;
  /** 현재 레벨에서 쌓인 경험치 */
  unitXp: Partial<Record<MonsterId, number>>;
  /** 선택한 진화 분기 */
  unitBranches: Partial<Record<MonsterId, BranchChoice>>;
  /** 해금된 함정과 레벨 (1~12). 키가 없으면 미해금 */
  trapLevels: Partial<Record<TrapId, number>>;
  /** 해금된 군주와 레벨 (1~20) */
  lordLevels: Partial<Record<AllyBossId, number>>;
  lordXp: Partial<Record<AllyBossId, number>>;
  deck: Deck;
  stageRecords: Partial<Record<StageKey, StageRecord>>;
  /** 스테이지별 마지막 사전 배치 (재도전 시 복원) */
  lastDeployments: Partial<Record<StageKey, PlacedEntity[]>>;
  /** 이미 본 연출 카드 */
  seenStoryCards: StageKey[];
  settings: GameSettings;
  /** 별로 받은 유물 (SPEC §11) */
  claimedRelics: RelicId[];
  /** 사전 착용 유물 (최대 2) */
  equippedRelics: RelicId[];
  /** 심연의 눈 힌트를 이미 보여 줬는지 (1회성) */
  relicHintSeen: boolean;
  /** 이미 본 가이드 카드 (SPEC §2.4) */
  seenGuides: string[];
  daily: DailyState;
}
