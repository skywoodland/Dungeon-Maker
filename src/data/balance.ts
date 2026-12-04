/**
 * 밸런스 데이터 & 성장/보상/강화 수식
 * 기준 문서: docs/SPEC_V3.md §4, §5, §6, §7, §8, §9
 *
 * 이 파일의 수치는 SPEC_V3.md 와 1:1 로 일치해야 한다. 수치를 바꿀 때는 SPEC 을 먼저 고친다.
 */

import type {
  AdventurerDef,
  AdventurerId,
  AllyBossDef,
  AllyBossId,
  Ability,
  BranchChoice,
  ChapterId,
  CombatStats,
  Difficulty,
  DotStatusId,
  MonsterDef,
  MonsterId,
  PlacementZone,
  RenderLayer,
  StatusEffectDef,
  StatusEffectId,
  StageEconomy,
  TrapDef,
  TrapId,
  UnitTier,
} from "../types/game";

/* ------------------------------------------------------------------ */
/* 전역 상수                                                            */
/* ------------------------------------------------------------------ */

/** 가로형 16:9 가상 뷰포트 */
export const VIRTUAL_WIDTH = 720;
export const VIRTUAL_HEIGHT = 405;
export const LETTERBOX_COLOR = "#0a0a0c";
export const SCENE_FADE_SEC = 0.2;

export const MIN_CORRIDOR_WIDTH = 90;
export const MAX_FOOTPRINT_RADIUS = 28;
/** 대형 보스 스프라이트 확대 배율 (판정 반경은 그대로) */
export const LARGE_BOSS_SPRITE_SCALE = 1.4;
/** 드래그 고스트를 손가락보다 위로 띄우는 거리 */
export const DRAG_GHOST_OFFSET_Y = 45;

export const MAX_LEVEL = 10;
/** 정예 등급만 Lv.20 까지 강화 가능 (Lv.10 각성은 그대로) */
export const ELITE_MAX_LEVEL = 20;
/** 함정 최대 레벨 (8종 모두 해금 시 강화 한도) */
export const TRAP_MAX_LEVEL = 12;

/** 등급별 최대 레벨 */
export function maxUnitLevel(tier: UnitTier): number {
  return tier === "ELITE" ? ELITE_MAX_LEVEL : MAX_LEVEL;
}
/** 상위 유닛 해금 / 정예 각성 레벨 — 하위 유닛을 최대 레벨(Lv.10)까지 키워야 다음 단계가 열린다 */
export const UNLOCK_LEVEL = 10;

/** 군주 최대 레벨 */
export const LORD_MAX_LEVEL = 20;

/** 던전 코어 HP (SPEC §4.1.1) — 일반 5 / 영웅 3 */
export const DUNGEON_CORE_HP: Record<Difficulty, number> = { NORMAL: 5, ADVANCED: 3 };
/** 모험가 코어 도달 피해 — 기본 1, 영웅 2, X-8 층 보스 10 (즉시 패배) */
export const CORE_LEAK_DAMAGE = { BASIC: 1, HERO: 2, FLOOR_BOSS: 10 } as const;

export const CHAPTER_COUNT = 5;
export const FLOORS_PER_CHAPTER = 8;
export const STAGES_PER_DIFFICULTY = CHAPTER_COUNT * FLOORS_PER_CHAPTER;

/* ------------------------------------------------------------------ */
/* 구역 → 레이어                                                        */
/* ------------------------------------------------------------------ */

export function layerForUnitZone(zone: PlacementZone): RenderLayer {
  return zone === "AIR" ? "AIR_UNIT" : "GROUND_UNIT";
}

/* ------------------------------------------------------------------ */
/* 상태이상 (SPEC §4.2)                                                 */
/* ------------------------------------------------------------------ */

export const STATUS_EFFECTS: Record<StatusEffectId, StatusEffectDef> = {
  BLEED: {
    id: "BLEED",
    name: "출혈",
    durationSec: 4,
    maxStacks: 3,
    dpsMaxHpRatio: 0.025,
    // 중첩 1회분 기준 보스 상한
    bossDpsMaxHpRatioCap: 0.012,
  },
  POISON: {
    id: "POISON",
    name: "독",
    durationSec: 5,
    maxStacks: 1,
    dpsCasterAtkRatio: 0.4,
    healReduction: 0.5,
  },
  BURN: {
    id: "BURN",
    name: "화상",
    durationSec: 3,
    maxStacks: 1,
    dpsCasterAtkRatio: 0.35,
  },
  SLOW: {
    id: "SLOW",
    name: "둔화",
    durationSec: 3,
    maxStacks: 1,
    moveSpeedReduction: 0.6,
  },
  STUN: { id: "STUN", name: "기절", durationSec: 0, maxStacks: 1 },
  ROOT: { id: "ROOT", name: "속박", durationSec: 0, maxStacks: 1 },
  FEAR: { id: "FEAR", name: "공포", durationSec: 0, maxStacks: 1 },
};

/* ------------------------------------------------------------------ */
/* 치명타 (SPEC §4.2.1)                                                 */
/* ------------------------------------------------------------------ */

/** 모든 몬스터·아군 보스·모험가·터렛 함정의 기본 치명타 확률 */
export const BASE_CRIT_CHANCE = 0.1;
/** 기본 치명타 피해 배율 */
export const BASE_CRIT_MULTIPLIER = 2;

/** 출혈 초당 피해 (중첩 반영, 보스 상한 적용) */
export function bleedDps(targetMaxHp: number, stacks: number, isBoss: boolean): number {
  const def = STATUS_EFFECTS.BLEED;
  const perStack = isBoss ? (def.bossDpsMaxHpRatioCap ?? 0) : (def.dpsMaxHpRatio ?? 0);
  return targetMaxHp * perStack * Math.min(stacks, def.maxStacks);
}

/** 독 / 화상 초당 피해 */
export function atkDotDps(status: Extract<DotStatusId, "POISON" | "BURN">, casterAtk: number): number {
  return casterAtk * (STATUS_EFFECTS[status].dpsCasterAtkRatio ?? 0);
}

/* ------------------------------------------------------------------ */
/* 성장 공식 (SPEC §4.3)                                                */
/* ------------------------------------------------------------------ */

function clampLevel(lv: number, max: number = MAX_LEVEL): number {
  return Math.min(max, Math.max(1, Math.floor(lv)));
}

/** 유닛 Lv.1~10 (정예 ~20): base * (1 + (lv - 1) * 0.22) */
export function unitLevelMultiplier(lv: number): number {
  return 1 + (clampLevel(lv, ELITE_MAX_LEVEL) - 1) * 0.22;
}

/** 함정 Lv.1~12: base * 1.35^(lv - 1) */
export function trapLevelMultiplier(lv: number): number {
  return Math.pow(1.35, clampLevel(lv, TRAP_MAX_LEVEL) - 1);
}

/** 일반 스테이지 S(1~40) 적 배율: 1.09^(min(S,32) - 1) x 1.03^(max(0, S - 32)) — 5장은 완만하게 */
export function normalEnemyMultiplier(stage: number): number {
  return Math.pow(1.09, Math.min(stage, 32) - 1) * Math.pow(1.03, Math.max(0, stage - 32));
}

export const BOSS_FLOOR_HP_MULTIPLIER = 1.6;
export const ADVANCED_ENEMY_MULTIPLIER = 2.1;

/** 난이도 포함 적 HP/ATK 배율 */
export function enemyMultiplier(stage: number, difficulty: Difficulty): number {
  return normalEnemyMultiplier(stage) * (difficulty === "ADVANCED" ? ADVANCED_ENEMY_MULTIPLIER : 1);
}

/** 군주 Lv.1~20: base * (1 + (lv - 1) * 0.06) */
export function lordLevelMultiplier(lv: number): number {
  return 1 + (clampLevel(lv, LORD_MAX_LEVEL) - 1) * 0.06;
}

/** HP / ATK 에만 배율을 적용한다 (ASPD·이속 불변) */
export function scaleStats(base: CombatStats, multiplier: number): CombatStats {
  return {
    hp: Math.round(base.hp * multiplier),
    atk: Math.round(base.atk * multiplier),
    aspd: base.aspd,
    moveSpeed: base.moveSpeed,
  };
}

export function monsterStatsAt(id: MonsterId, lv: number, branch?: BranchChoice): CombatStats {
  const base = MONSTERS[id].base;
  const m = unitLevelMultiplier(lv);
  const b = branch ? BRANCHES[id]?.[branch === "A" ? 0 : 1] : undefined;
  return {
    hp: Math.round(base.hp * m * (b?.hpMult ?? 1)),
    atk: Math.round(base.atk * m * (b?.atkMult ?? 1)),
    aspd: +(base.aspd * (b?.aspdMult ?? 1)).toFixed(3),
    moveSpeed: base.moveSpeed,
  };
}

export interface TrapStats {
  hp?: number;
  atk: number;
  aspd?: number;
}

export function trapStatsAt(id: TrapId, lv: number): TrapStats {
  const def = TRAPS[id];
  const m = trapLevelMultiplier(lv);
  return {
    hp: def.hp === undefined ? undefined : Math.round(def.hp * m),
    atk: Math.round(def.atk * m),
    aspd: def.aspd,
  };
}

export function lordStatsAt(id: AllyBossId, lv: number): CombatStats {
  return scaleStats(ALLY_BOSSES[id].base, lordLevelMultiplier(lv));
}

export function adventurerStatsAt(
  id: AdventurerId,
  stage: number,
  difficulty: Difficulty,
  isFloorBoss = false,
): CombatStats {
  const m = enemyMultiplier(stage, difficulty);
  const stats = scaleStats(ADVENTURERS[id].base, m);
  if (isFloorBoss) {
    stats.hp = Math.round(ADVENTURERS[id].base.hp * m * BOSS_FLOOR_HP_MULTIPLIER);
  }
  return stats;
}

/* ------------------------------------------------------------------ */
/* 보상 · 경험치 (SPEC §4.4, §4.4.1)                                    */
/* ------------------------------------------------------------------ */

export interface Reward {
  gold: number;
  magicStone: number;
}

/** 일반 1배수 보상 */
export function baseReward(stage: number): Reward {
  return {
    gold: Math.round(80 + 25 * stage + 1.2 * stage * stage),
    magicStone: Math.round(6 + 2.5 * stage + 0.12 * stage * stage),
  };
}

export const FIRST_CLEAR_MULTIPLIER = 2.5;
export const HERO_REWARD_MULTIPLIER = 1.5;
/** 패배·포기: 0.5 x 처리한 웨이브 비율 */
export const DEFEAT_REWARD_RATIO = 0.5;

export interface RewardInput {
  stage: number;
  difficulty: Difficulty;
  victory: boolean;
  /** 이번 승리가 최초 클리어인지 */
  firstClear: boolean;
  /** 패배 시: 처리한 웨이브 / 전체 웨이브 (0~1) */
  waveClearRatio?: number;
}

export function rewardMultiplier(input: RewardInput): number {
  const hero = input.difficulty === "ADVANCED" ? HERO_REWARD_MULTIPLIER : 1;
  if (!input.victory) {
    const ratio = Math.min(1, Math.max(0, input.waveClearRatio ?? 0));
    return ratio * DEFEAT_REWARD_RATIO * hero;
  }
  return (input.firstClear ? FIRST_CLEAR_MULTIPLIER : 1) * hero;
}

export function stageReward(input: RewardInput): Reward {
  const base = baseReward(input.stage);
  const m = rewardMultiplier(input);
  return { gold: Math.round(base.gold * m), magicStone: Math.round(base.magicStone * m) };
}

/** 스테이지 경험치 (군주 · 소환한 덱 몬스터 100%, 소환하지 않은 덱 몬스터 25%) */
export function stageXp(input: RewardInput): number {
  const base = Math.round(20 + 6 * input.stage) * (input.difficulty === "ADVANCED" ? 1.5 : 1);
  if (!input.victory) {
    const ratio = Math.min(1, Math.max(0, input.waveClearRatio ?? 0));
    return Math.round(base * 0.5 * ratio);
  }
  return Math.round(base * (input.firstClear ? 2 : 1));
}
export const UNSUMMONED_XP_RATIO = 0.25;

/** 현재 레벨 lv → lv+1 에 필요한 경험치 */
export function xpToNext(lv: number): number {
  return Math.round(40 * Math.pow(1.35, lv - 1));
}

/**
 * 경험치를 더한 결과 레벨/잔여 경험치. 최대 레벨이면 경험치는 0 으로 고정.
 */
export function addXp(lv: number, xp: number, gain: number, maxLv: number): { lv: number; xp: number; gained: number } {
  let level = lv;
  let cur = xp + gain;
  while (level < maxLv && cur >= xpToNext(level)) {
    cur -= xpToNext(level);
    level += 1;
  }
  if (level >= maxLv) cur = 0;
  return { lv: level, xp: cur, gained: level - lv };
}

/* ------------------------------------------------------------------ */
/* 강화 비용 (SPEC §4.5)                                                */
/* ------------------------------------------------------------------ */

export const TIER_COST_MULTIPLIER: Record<UnitTier, number> = {
  COMMON: 1,
  ADVANCED: 2.2,
  RARE: 4.8,
  ELITE: 10.5,
};

export interface UpgradeCost {
  gold: number;
  magicStone: number;
}

/** 골드 훈련: 다음 레벨까지 남은 경험치 x 2 x 등급 배수. 최대 레벨이면 null */
export function unitTrainCost(tier: UnitTier, lv: number, xp: number): number | null {
  if (lv >= maxUnitLevel(tier)) return null;
  return Math.max(1, Math.round((xpToNext(lv) - xp) * 2 * TIER_COST_MULTIPLIER[tier]));
}

/** 군주 골드 훈련 (희귀 배수 적용) */
export function lordTrainCost(lv: number, xp: number): number | null {
  if (lv >= LORD_MAX_LEVEL) return null;
  return Math.max(1, Math.round((xpToNext(lv) - xp) * 2 * TIER_COST_MULTIPLIER.RARE));
}

/** 진화 분기 선택 비용 (마력석) — 일반 25 · 고급 55 · 희귀 120 */
export const BRANCH_COST: Record<UnitTier, number> = { COMMON: 25, ADVANCED: 55, RARE: 120, ELITE: 0 };
export const BRANCH_RESET_COST = 10;

/** 현재 레벨 lv → lv+1 강화 비용. 최대 레벨이면 null */
export function trapUpgradeCost(lv: number): UpgradeCost | null {
  if (lv >= TRAP_MAX_LEVEL) return null;
  // 기존 60·1.62^(lv-1) 곡선을 Lv.12까지 늘리고 단계마다 x1.2 (총량 +20%)
  const g = Math.pow(1.62, clampLevel(lv, TRAP_MAX_LEVEL) - 1);
  return { gold: Math.round(72 * g), magicStone: Math.round(7.2 * g) };
}

/* ------------------------------------------------------------------ */
/* 육성 몬스터 18종 (SPEC §6)                                            */
/* ------------------------------------------------------------------ */

export const MONSTERS: Record<MonsterId, MonsterDef> = {
  /* ---------- 일반 — 초기 오픈 ---------- */
  "mud-golem": {
    id: "mud-golem",
    name: "머드 골렘",
    tier: "COMMON",
    zone: "FLOOR",
    layer: "GROUND_UNIT",
    base: { hp: 260, atk: 14, aspd: 0.65, moveSpeed: 28 },
    radii: { footprint: 18, detect: 75, attack: 26, aoe: 0 },
    blocksGround: true,
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "탱커",
    description: "느리지만 단단한 진흙 골렘. 통로를 막아 선다.",
    abilities: [],
    unlock: { kind: "INITIAL" },
  },
  goblin: {
    id: "goblin",
    name: "고블린",
    tier: "COMMON",
    zone: "FLOOR",
    layer: "GROUND_UNIT",
    base: { hp: 115, atk: 22, aspd: 1.25, moveSpeed: 50 },
    radii: { footprint: 12, detect: 85, attack: 24, aoe: 0 },
    blocksGround: true,
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "근접 딜러",
    description: "날랜 단검으로 빠르게 찌르는 근접 딜러.",
    abilities: [],
    unlock: { kind: "INITIAL" },
  },
  skeleton: {
    id: "skeleton",
    name: "스켈레톤",
    tier: "COMMON",
    zone: "FLOOR",
    layer: "GROUND_UNIT",
    base: { hp: 180, atk: 17, aspd: 0.95, moveSpeed: 42 },
    radii: { footprint: 14, detect: 80, attack: 25, aoe: 0 },
    blocksGround: true,
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "딜탱",
    description: "검과 방패를 든 해골 병사.",
    abilities: [],
    unlock: { kind: "INITIAL" },
  },
  spider: {
    id: "spider",
    name: "거미",
    tier: "COMMON",
    zone: "WALL",
    layer: "GROUND_UNIT",
    base: { hp: 125, atk: 26, aspd: 1.1, moveSpeed: 68 },
    radii: { footprint: 13, detect: 95, attack: 24, aoe: 0 },
    blocksGround: false,
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "매복",
    description: "벽면에 숨어 있다가 지나가는 모험가에게 도약한다.",
    abilities: [{ kind: "AMBUSH_LEAP" }],
    unlock: { kind: "INITIAL" },
  },
  bat: {
    id: "bat",
    name: "박쥐",
    tier: "COMMON",
    zone: "AIR",
    layer: "AIR_UNIT",
    base: { hp: 85, atk: 11, aspd: 1.35, moveSpeed: 70 },
    radii: { footprint: 11, detect: 100, attack: 32, aoe: 0 },
    blocksGround: false,
    canHitAir: true,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "출혈 부여",
    description: "공중에서 물어뜯어 출혈을 일으킨다. 지상 모험가를 저지하지 못한다.",
    abilities: [{ kind: "APPLY_STATUS", status: "BLEED" }],
    unlock: { kind: "INITIAL" },
  },

  /* ---------- 고급 — 대응 일반 Lv.10 해금 ---------- */
  "stone-golem": {
    id: "stone-golem",
    name: "스톤 골렘",
    tier: "ADVANCED",
    zone: "FLOOR",
    layer: "GROUND_UNIT",
    base: { hp: 530, atk: 28, aspd: 0.65, moveSpeed: 26 },
    radii: { footprint: 20, detect: 75, attack: 28, aoe: 0 },
    blocksGround: true,
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "탱커",
    description: "바위 몸체로 물리 피해를 15% 덜 받는다.",
    abilities: [{ kind: "DAMAGE_REDUCTION", nature: "PHYSICAL", ratio: 0.15 }],
    unlock: { kind: "UNIT_LEVEL", unitId: "mud-golem", level: UNLOCK_LEVEL },
    evolvesFrom: "mud-golem",
  },
  hobgoblin: {
    id: "hobgoblin",
    name: "홉고블린",
    tier: "ADVANCED",
    zone: "FLOOR",
    layer: "GROUND_UNIT",
    base: { hp: 350, atk: 38, aspd: 1.05, moveSpeed: 46 },
    radii: { footprint: 15, detect: 85, attack: 26, aoe: 0 },
    blocksGround: true,
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "딜탱",
    description: "체격이 커진 고블린 전사.",
    abilities: [],
    unlock: { kind: "UNIT_LEVEL", unitId: "goblin", level: UNLOCK_LEVEL },
    evolvesFrom: "goblin",
  },
  "skeleton-mage": {
    id: "skeleton-mage",
    name: "스켈레톤 메이지",
    tier: "ADVANCED",
    zone: "FLOOR",
    layer: "GROUND_UNIT",
    base: { hp: 190, atk: 46, aspd: 0.85, moveSpeed: 36 },
    radii: { footprint: 14, detect: 130, attack: 115, aoe: 0 },
    blocksGround: true,
    canHitAir: true,
    damageNature: "MAGIC",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "원거리 마법",
    description: "후방에서 마법 탄을 날리는 해골 마법사.",
    abilities: [],
    unlock: { kind: "UNIT_LEVEL", unitId: "skeleton", level: UNLOCK_LEVEL },
    evolvesFrom: "skeleton",
  },
  "venom-spider": {
    id: "venom-spider",
    name: "독거미",
    tier: "ADVANCED",
    zone: "WALL",
    layer: "GROUND_UNIT",
    base: { hp: 250, atk: 44, aspd: 1.1, moveSpeed: 68 },
    radii: { footprint: 14, detect: 100, attack: 25, aoe: 0 },
    blocksGround: false,
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "매복 + 독",
    description: "벽면 매복 도약 후 독을 주입한다.",
    abilities: [{ kind: "AMBUSH_LEAP" }, { kind: "APPLY_STATUS", status: "POISON" }],
    unlock: { kind: "UNIT_LEVEL", unitId: "spider", level: UNLOCK_LEVEL },
    evolvesFrom: "spider",
  },
  "vampire-bat": {
    id: "vampire-bat",
    name: "흡혈 박쥐",
    tier: "ADVANCED",
    zone: "AIR",
    layer: "AIR_UNIT",
    base: { hp: 180, atk: 24, aspd: 1.35, moveSpeed: 72 },
    radii: { footprint: 12, detect: 105, attack: 34, aoe: 0 },
    blocksGround: false,
    canHitAir: true,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "출혈 + 흡혈",
    description: "출혈을 일으키고 가한 피해의 30%를 흡혈한다.",
    abilities: [
      { kind: "APPLY_STATUS", status: "BLEED" },
      { kind: "LIFESTEAL", ratio: 0.3 },
    ],
    unlock: { kind: "UNIT_LEVEL", unitId: "bat", level: UNLOCK_LEVEL },
    evolvesFrom: "bat",
  },

  /* ---------- 희귀 — 대응 고급 Lv.10 해금 (주력 티어) ---------- */
  "iron-golem": {
    id: "iron-golem",
    name: "아이언 골렘",
    tier: "RARE",
    zone: "FLOOR",
    layer: "GROUND_UNIT",
    base: { hp: 1100, atk: 55, aspd: 0.6, moveSpeed: 24 },
    radii: { footprint: 22, detect: 75, attack: 30, aoe: 35 },
    blocksGround: true,
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "탱커",
    description: "물리 피해 25% 감소. 3타마다 주변을 내리찍는다.",
    abilities: [
      { kind: "DAMAGE_REDUCTION", nature: "PHYSICAL", ratio: 0.25 },
      { kind: "NTH_HIT_AOE", every: 3 },
    ],
    unlock: { kind: "UNIT_LEVEL", unitId: "stone-golem", level: UNLOCK_LEVEL },
    evolvesFrom: "stone-golem",
  },
  troll: {
    id: "troll",
    name: "트롤",
    tier: "RARE",
    zone: "FLOOR",
    layer: "GROUND_UNIT",
    base: { hp: 780, atk: 72, aspd: 0.9, moveSpeed: 40 },
    radii: { footprint: 18, detect: 85, attack: 28, aoe: 0 },
    blocksGround: true,
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "재생 딜탱",
    description: "초당 최대HP의 3%를 재생한다.",
    abilities: [{ kind: "REGEN", maxHpRatioPerSec: 0.03 }],
    unlock: { kind: "UNIT_LEVEL", unitId: "hobgoblin", level: UNLOCK_LEVEL },
    evolvesFrom: "hobgoblin",
  },
  lich: {
    id: "lich",
    name: "리치",
    tier: "RARE",
    zone: "FLOOR",
    layer: "GROUND_UNIT",
    base: { hp: 420, atk: 32, aspd: 0.8, moveSpeed: 32 },
    radii: { footprint: 16, detect: 135, attack: 120, aoe: 0 },
    blocksGround: true,
    canHitAir: true,
    damageNature: "MAGIC",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "소환사",
    description: "원거리 평타와 함께 8초마다 해골 병사를 소환한다(동시 최대 스켈레톤 2 + 메이지 1, 리치 스탯의 45%).",
    abilities: [
      {
        kind: "SUMMON",
        cooldownSec: 8,
        statRatio: 0.45,
        maxAlive: [
          { unitId: "skeleton", count: 2 },
          { unitId: "skeleton-mage", count: 1 },
        ],
      },
    ],
    unlock: { kind: "UNIT_LEVEL", unitId: "skeleton-mage", level: UNLOCK_LEVEL },
    evolvesFrom: "skeleton-mage",
  },
  "giant-spider": {
    id: "giant-spider",
    name: "자이언트 스파이더",
    tier: "RARE",
    zone: "WALL",
    layer: "GROUND_UNIT",
    base: { hp: 540, atk: 82, aspd: 1.0, moveSpeed: 62 },
    radii: { footprint: 18, detect: 105, attack: 28, aoe: 48 },
    blocksGround: false,
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "CIRCLE",
    targetPriority: "NEAREST",
    role: "매복 + 광역 독",
    description: "벽면 매복 도약 후 주변에 독을 흩뿌린다.",
    abilities: [{ kind: "AMBUSH_LEAP" }, { kind: "APPLY_STATUS", status: "POISON" }],
    unlock: { kind: "UNIT_LEVEL", unitId: "venom-spider", level: UNLOCK_LEVEL },
    evolvesFrom: "venom-spider",
  },
  gargoyle: {
    id: "gargoyle",
    name: "가고일",
    tier: "RARE",
    zone: "AIR",
    layer: "AIR_UNIT",
    base: { hp: 580, atk: 78, aspd: 1.1, moveSpeed: 68 },
    radii: { footprint: 16, detect: 110, attack: 34, aoe: 0 },
    blocksGround: false,
    canHitAir: true,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    role: "비행 근접",
    description: "비행 근접 공격. 3타마다 흡혈 마법(35%)을 시전한다.",
    abilities: [{ kind: "NTH_HIT_MAGIC_LIFESTEAL", every: 3, ratio: 0.35 }],
    unlock: { kind: "UNIT_LEVEL", unitId: "vampire-bat", level: UNLOCK_LEVEL },
    evolvesFrom: "vampire-bat",
  },

  /* ---------- 정예 — 고급 보스 해금, Lv.10 각성 ---------- */
  dullahan: {
    id: "dullahan",
    name: "듀라한",
    tier: "ELITE",
    zone: "FLOOR",
    layer: "GROUND_UNIT",
    base: { hp: 1850, atk: 155, aspd: 0.95, moveSpeed: 48 },
    radii: { footprint: 20, detect: 95, attack: 32, aoe: 40 },
    blocksGround: true,
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "CONE",
    targetPriority: "NEAREST",
    role: "전방 광역 베기",
    description: "목 없는 기사. 전방을 크게 베어 낸다.",
    abilities: [],
    awakening: {
      level: UNLOCK_LEVEL,
      description: "사망 피해를 받으면 1회 4초간 불사",
      abilities: [{ kind: "UNDYING", durationSec: 4, charges: 1 }],
    },
    unlock: { kind: "STAGE_CLEAR", difficulty: "ADVANCED", stage: 8 },
  },
  vampire: {
    id: "vampire",
    name: "뱀파이어",
    tier: "ELITE",
    zone: "AIR",
    layer: "AIR_UNIT",
    base: { hp: 1250, atk: 210, aspd: 1.25, moveSpeed: 80 },
    radii: { footprint: 16, detect: 145, attack: 28, aoe: 0 },
    blocksGround: false,
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "BACKLINE",
    role: "후방 암살",
    description: "공중에 배치되어 후방의 힐러·마법사·궁수에게 급강하한다. 가한 피해의 35%를 흡혈.",
    abilities: [{ kind: "DIVE" }, { kind: "LIFESTEAL", ratio: 0.35 }],
    awakening: {
      level: UNLOCK_LEVEL,
      description: "처치 시 최대HP 20% 회복 + 즉시 재도약",
      abilities: [{ kind: "ON_KILL_HEAL", maxHpRatio: 0.2, resetLeap: true }],
    },
    unlock: { kind: "STAGE_CLEAR", difficulty: "ADVANCED", stage: 16 },
  },
  balrog: {
    id: "balrog",
    name: "발록",
    tier: "ELITE",
    zone: "AIR",
    layer: "AIR_UNIT",
    base: { hp: 1500, atk: 195, aspd: 0.85, moveSpeed: 55 },
    radii: { footprint: 22, detect: 135, attack: 105, aoe: 55 },
    blocksGround: false,
    canHitAir: true,
    damageNature: "MAGIC",
    attackShape: "CIRCLE",
    targetPriority: "NEAREST",
    role: "광역 화염",
    description: "광역 화염 투사체로 화상을 입힌다.",
    abilities: [{ kind: "APPLY_STATUS", status: "BURN" }],
    awakening: {
      level: UNLOCK_LEVEL,
      description: "착탄 지점에 4초간 화염 장판",
      abilities: [{ kind: "GROUND_ZONE", status: "BURN", durationSec: 4, dpsAtkRatio: 0.35 }],
    },
    unlock: { kind: "STAGE_CLEAR", difficulty: "ADVANCED", stage: 24 },
  },
};

export const MONSTER_IDS = Object.keys(MONSTERS) as MonsterId[];

/** 해금 트리: 하위 → 상위 */
export function nextEvolution(id: MonsterId): MonsterId | undefined {
  return MONSTER_IDS.find((m) => MONSTERS[m].evolvesFrom === id);
}

/* ------------------------------------------------------------------ */
/* 아군 챕터 보스 5종 (SPEC §7)                                          */
/* ------------------------------------------------------------------ */

export const ALLY_BOSSES: Record<AllyBossId, AllyBossDef> = {
  fenrir: {
    id: "fenrir",
    name: "펜리르",
    chapter: 1,
    unlock: { kind: "INITIAL" },
    flying: false,
    layer: "GROUND_UNIT",
    base: { hp: 950, atk: 62, aspd: 1.35, moveSpeed: 82 },
    radii: { footprint: 22, detect: 130, attack: 30, aoe: 36 },
    blocksGround: true,
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "CIRCLE",
    targetPriority: "NEAREST",
    description: "고속 도약으로 덮치며 중첩 출혈을 남긴다.",
    abilities: [{ kind: "LEAP" }, { kind: "APPLY_STATUS", status: "BLEED" }],
    skills: [{ id: "roar", cooldownSec: 20 }, { id: "frost-storm", cooldownSec: 24 }],
    spriteScale: LARGE_BOSS_SPRITE_SCALE,
  },
  chimera: {
    id: "chimera",
    name: "키메라",
    chapter: 2,
    unlock: { kind: "STAGE_CLEAR", difficulty: "NORMAL", stage: 8 },
    flying: false,
    layer: "GROUND_UNIT",
    base: { hp: 2100, atk: 125, aspd: 1.0, moveSpeed: 52 },
    radii: { footprint: 24, detect: 125, attack: 85, aoe: 50 },
    blocksGround: true,
    canHitAir: true,
    damageNature: "MAGIC",
    attackShape: "CONE",
    targetPriority: "NEAREST",
    description: "독과 화염이 섞인 복합 브레스를 뿜는다.",
    abilities: [
      { kind: "APPLY_STATUS", status: "POISON" },
      { kind: "APPLY_STATUS", status: "BURN" },
    ],
    skills: [{ id: "meteor", cooldownSec: 22 }, { id: "chain-lightning", cooldownSec: 18 }],
    spriteScale: LARGE_BOSS_SPRITE_SCALE,
  },
  "arcane-colossus": {
    id: "arcane-colossus",
    name: "고대 마도 병기",
    chapter: 3,
    unlock: { kind: "STAGE_CLEAR", difficulty: "NORMAL", stage: 16 },
    flying: false,
    layer: "GROUND_UNIT",
    base: { hp: 4200, atk: 240, aspd: 0.7, moveSpeed: 40 },
    radii: { footprint: 26, detect: 160, attack: 155, aoe: 26 },
    blocksGround: true,
    canHitAir: true,
    damageNature: "MAGIC",
    attackShape: "LINE_PIERCE",
    targetPriority: "NEAREST",
    description: "마법 저항 50%. 직선 관통 레이저를 발사한다.",
    abilities: [{ kind: "DAMAGE_REDUCTION", nature: "MAGIC", ratio: 0.5 }],
    skills: [{ id: "chain-lightning", cooldownSec: 16 }, { id: "meteor", cooldownSec: 20 }],
    spriteScale: LARGE_BOSS_SPRITE_SCALE,
  },
  "corrupted-worldtree": {
    id: "corrupted-worldtree",
    name: "타락한 세계수",
    chapter: 4,
    unlock: { kind: "STAGE_CLEAR", difficulty: "NORMAL", stage: 24 },
    flying: false,
    layer: "GROUND_UNIT",
    base: { hp: 8500, atk: 310, aspd: 0.65, moveSpeed: 34 },
    radii: { footprint: 28, detect: 155, attack: 150, aoe: 85 },
    blocksGround: true,
    canHitAir: true,
    damageNature: "MAGIC",
    attackShape: "CIRCLE",
    targetPriority: "NEAREST",
    description: "광역 1.5초 속박 + 독. 공격할 때마다 주변 아군을 최대HP 4% 치유한다.",
    abilities: [
      { kind: "APPLY_STATUS", status: "ROOT", durationSec: 1.5 },
      { kind: "APPLY_STATUS", status: "POISON" },
      { kind: "HEAL_ALLIES_ON_ATTACK", maxHpRatio: 0.04 },
    ],
    skills: [{ id: "entangle", cooldownSec: 18 }, { id: "tornado", cooldownSec: 26 }],
    spriteScale: LARGE_BOSS_SPRITE_SCALE,
  },
  dragon: {
    id: "dragon",
    name: "드래곤",
    chapter: 5,
    unlock: { kind: "STAGE_CLEAR", difficulty: "NORMAL", stage: 32 },
    flying: true,
    layer: "AIR_UNIT",
    base: { hp: 14500, atk: 680, aspd: 0.8, moveSpeed: 62 },
    radii: { footprint: 28, detect: 170, attack: 135, aoe: 75 },
    blocksGround: false,
    canHitAir: true,
    damageNature: "MAGIC",
    attackShape: "CONE",
    targetPriority: "NEAREST",
    description: "광역 화염 브레스로 화상을 입히고 1.5초간 공포에 빠뜨려 역주행시킨다.",
    abilities: [
      { kind: "APPLY_STATUS", status: "BURN" },
      { kind: "APPLY_STATUS", status: "FEAR", durationSec: 1.5 },
    ],
    skills: [{ id: "meteor", cooldownSec: 16 }, { id: "tornado", cooldownSec: 24 }],
    spriteScale: LARGE_BOSS_SPRITE_SCALE,
  },
};

export const ALLY_BOSS_IDS = Object.keys(ALLY_BOSSES) as AllyBossId[];

export function allyBossForChapter(chapter: number): AllyBossId {
  const id = ALLY_BOSS_IDS.find((b) => ALLY_BOSSES[b].chapter === chapter);
  if (!id) throw new Error(`No ally boss for chapter ${chapter}`);
  return id;
}

/* ------------------------------------------------------------------ */
/* 함정 8종 (SPEC §8)                                                   */
/* ------------------------------------------------------------------ */

export const TRAPS: Record<TrapId, TrapDef> = {
  /* ---------- 터렛형 ---------- */
  "arrow-turret": {
    id: "arrow-turret",
    name: "화살 포탑",
    category: "TURRET",
    zone: "WALL_OR_FLOOR",
    layer: "GROUND_TRAP",
    hp: 180,
    atk: 15,
    aspd: 1.4,
    radii: { footprint: 14, attack: 115, aoe: 0 },
    shape: "SINGLE",
    canHitAir: true,
    damageNature: "PHYSICAL",
    singleUse: false,
    description: "지상/공중 단일 대상을 연사한다.",
    abilities: [],
    unlock: { kind: "INITIAL" },
  },
  "flame-turret": {
    id: "flame-turret",
    name: "화염 방사 포탑",
    category: "TURRET",
    zone: "WALL_OR_FLOOR",
    layer: "GROUND_TRAP",
    hp: 260,
    atk: 16,
    aspd: 2.0,
    radii: { footprint: 16, attack: 85, aoe: 42 },
    shape: "CONE",
    canHitAir: false,
    damageNature: "MAGIC",
    singleUse: false,
    description: "부채꼴로 화염을 뿜는다. 화염에서 벗어난 적은 3초간 초당 ATK의 50% 잔불 피해.",
    abilities: [{ kind: "LINGER_DOT", status: "BURN", dpsAtkRatio: 0.5, durationSec: 3, afterContact: true }],
    unlock: { kind: "STAGE_REACHED", stage: 10 },
  },

  /* ---------- 매복형 (1회 발동 후 소멸) ---------- */
  mine: {
    id: "mine",
    name: "지뢰",
    category: "AMBUSH",
    zone: "FLOOR",
    layer: "GROUND_TRAP",
    atk: 80,
    radii: { footprint: 12, trigger: 24, aoe: 58 },
    shape: "CIRCLE",
    canHitAir: false,
    damageNature: "PHYSICAL",
    singleUse: true,
    description: "밟으면 광역 폭발한다.",
    abilities: [],
    unlock: { kind: "INITIAL" },
  },
  "spike-floor": {
    id: "spike-floor",
    name: "가시 바닥",
    category: "AMBUSH",
    zone: "FLOOR",
    layer: "GROUND_TRAP",
    atk: 60,
    radii: { footprint: 14, trigger: 28, aoe: 50 },
    shape: "CIRCLE",
    canHitAir: false,
    damageNature: "PHYSICAL",
    singleUse: true,
    description: "솟아오른 가시로 피해 + 출혈 + 3초 둔화(60%).",
    abilities: [
      { kind: "APPLY_STATUS", status: "BLEED" },
      { kind: "APPLY_STATUS", status: "SLOW" },
    ],
    unlock: { kind: "STAGE_REACHED", stage: 3 },
  },
  "poison-gas": {
    id: "poison-gas",
    name: "독가스 폭탄",
    category: "AMBUSH",
    zone: "FLOOR",
    layer: "GROUND_TRAP",
    // 초당 피해
    atk: 32,
    radii: { footprint: 12, trigger: 26, aoe: 64 },
    shape: "CIRCLE",
    canHitAir: false,
    damageNature: "MAGIC",
    singleUse: true,
    description: "폭발 범위 안의 적을 중독시켜 5초간 초당 ATK 피해 (+ 받는 회복량 50% 감소).",
    abilities: [{ kind: "LINGER_DOT", status: "POISON", dpsAtkRatio: 1, durationSec: 5 }],
    unlock: { kind: "STAGE_REACHED", stage: 6 },
  },
  "lightning-trap": {
    id: "lightning-trap",
    name: "벼락 함정",
    category: "AMBUSH",
    zone: "WALL_OR_FLOOR",
    layer: "GROUND_TRAP",
    atk: 65,
    radii: { footprint: 12, trigger: 32, aoe: 38 },
    shape: "CIRCLE",
    canHitAir: false,
    damageNature: "MAGIC",
    singleUse: true,
    description: "벼락으로 피해 + 1.5초 기절. 맞은 적에서 가까운 적에게 연쇄 (적마다 1회만, 6번째 연쇄부터 기절 없음).",
    abilities: [
      { kind: "APPLY_STATUS", status: "STUN", durationSec: 1.5 },
      { kind: "CHAIN", jumpRange: 60, statusMaxJumps: 5 },
    ],
    unlock: { kind: "STAGE_REACHED", stage: 15 },
  },

  /* ---------- 설치형 (1회성 특수 기믹) ---------- */
  "fire-tripwire": {
    id: "fire-tripwire",
    name: "화염 인계철선",
    category: "INSTALL",
    zone: "WALL_SPAN",
    layer: "GROUND_TRAP",
    atk: 70,
    radii: { footprint: 10, trigger: 18, aoe: 28 },
    shape: "SPAN_LINE",
    canHitAir: false,
    damageNature: "MAGIC",
    singleUse: true,
    description: "벽에 스냅하면 반대편 벽까지 자동 연결. 접촉 시 선 전체가 일렬 폭발하고 3초간 초당 ATK의 100% 화상.",
    abilities: [{ kind: "LINGER_DOT", status: "BURN", dpsAtkRatio: 1, durationSec: 3 }],
    unlock: { kind: "STAGE_REACHED", stage: 20 },
  },
  "crusher-wall": {
    id: "crusher-wall",
    name: "압착 벽면",
    category: "INSTALL",
    zone: "WALL",
    layer: "GROUND_TRAP",
    atk: 120,
    radii: { footprint: 14, trigger: 38, aoe: 48 },
    shape: "RECT_ALONG_NORMAL",
    canHitAir: false,
    damageNature: "PHYSICAL",
    singleUse: true,
    description: "통로 방향으로 돌출해 40px 넉백 + 극딜.",
    abilities: [{ kind: "KNOCKBACK", distance: 40 }],
    unlock: { kind: "STAGE_REACHED", stage: 26 },
  },
};

export const TRAP_IDS = Object.keys(TRAPS) as TrapId[];

/* ------------------------------------------------------------------ */
/* 모험가 8종 (SPEC §9)                                                 */
/* ------------------------------------------------------------------ */

export const ADVENTURERS: Record<AdventurerId, AdventurerDef> = {
  /* ---------- 기본 4직업 ---------- */
  knight: {
    id: "knight",
    name: "기사",
    class: "BASIC",
    base: { hp: 145, atk: 14, aspd: 0.9, moveSpeed: 42 },
    radii: { footprint: 14, detect: 70, attack: 25, aoe: 0 },
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "TURRET",
    isBackline: false,
    isHealer: false,
    firstStage: 1,
    description: "근접. 터렛을 우선 공격하며 터렛에 1.5배 피해.",
    abilities: [{ kind: "BONUS_VS_TURRET", multiplier: 1.5 }],
  },
  archer: {
    id: "archer",
    name: "궁수",
    class: "BASIC",
    base: { hp: 85, atk: 17, aspd: 1.1, moveSpeed: 46 },
    radii: { footprint: 12, detect: 125, attack: 115, aoe: 0 },
    canHitAir: true,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "AIR",
    isBackline: true,
    isHealer: false,
    firstStage: 1,
    description: "원거리. 공중 유닛을 우선 요격한다.",
    abilities: [],
  },
  mage: {
    id: "mage",
    name: "마법사",
    class: "BASIC",
    base: { hp: 78, atk: 24, aspd: 0.7, moveSpeed: 40 },
    radii: { footprint: 12, detect: 120, attack: 105, aoe: 40 },
    canHitAir: true,
    damageNature: "MAGIC",
    attackShape: "CIRCLE",
    targetPriority: "NEAREST",
    isBackline: true,
    isHealer: false,
    firstStage: 2,
    description: "원거리 광역 마법. 공중도 타격한다.",
    abilities: [],
  },
  healer: {
    id: "healer",
    name: "힐러",
    class: "BASIC",
    base: { hp: 95, atk: 22, aspd: 0.65, moveSpeed: 40 },
    radii: { footprint: 12, detect: 120, attack: 110, aoe: 0 },
    canHitAir: false,
    damageNature: "MAGIC",
    attackShape: "SINGLE",
    targetPriority: "LOWEST_HP_RATIO_ALLY",
    isBackline: true,
    isHealer: true,
    firstStage: 3,
    description: "체력 비율이 가장 낮은 아군을 단일 회복한다 (회복량 = ATK).",
    abilities: [{ kind: "HEAL", area: false, powerAtkRatio: 1 }],
  },

  /* ---------- 영웅 4종 ---------- */
  paladin: {
    id: "paladin",
    name: "팔라딘",
    class: "HERO",
    base: { hp: 340, atk: 28, aspd: 0.85, moveSpeed: 38 },
    radii: { footprint: 17, detect: 80, attack: 28, aoe: 75 },
    canHitAir: false,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "NEAREST",
    isBackline: false,
    isHealer: false,
    firstStage: 9,
    debutStage: 8,
    description: "주변 아군 피해 20% 감소 오라 + 8초마다 최대HP 20% 보호막.",
    abilities: [
      { kind: "AURA_DAMAGE_REDUCTION", ratio: 0.2 },
      { kind: "PERIODIC_SHIELD", intervalSec: 8, maxHpRatio: 0.2 },
    ],
  },
  ranger: {
    id: "ranger",
    name: "레인저",
    class: "HERO",
    base: { hp: 190, atk: 36, aspd: 1.25, moveSpeed: 52 },
    radii: { footprint: 14, detect: 145, attack: 135, aoe: 0 },
    canHitAir: true,
    damageNature: "PHYSICAL",
    attackShape: "SINGLE",
    targetPriority: "AIR",
    isBackline: true,
    isHealer: false,
    firstStage: 17,
    debutStage: 16,
    description: "2타겟 다중 사격 + 치명 25% (1.6배). 공중 우선.",
    abilities: [
      { kind: "MULTI_SHOT", targets: 2 },
      { kind: "CRIT", chance: 0.25, multiplier: 1.6 },
    ],
  },
  archmage: {
    id: "archmage",
    name: "대마법사",
    class: "HERO",
    base: { hp: 175, atk: 52, aspd: 0.75, moveSpeed: 40 },
    radii: { footprint: 14, detect: 135, attack: 120, aoe: 58 },
    canHitAir: true,
    damageNature: "MAGIC",
    attackShape: "CIRCLE",
    targetPriority: "NEAREST",
    isBackline: true,
    isHealer: false,
    firstStage: 25,
    debutStage: 24,
    description: "대범위 마법 폭발 + 주변 아군 공격력 20% 증가 오라.",
    abilities: [{ kind: "AURA_ATK_BUFF", ratio: 0.2 }],
  },
  saint: {
    id: "saint",
    name: "성녀",
    class: "HERO",
    base: { hp: 220, atk: 38, aspd: 0.65, moveSpeed: 40 },
    radii: { footprint: 14, detect: 130, attack: 115, aoe: 75 },
    canHitAir: false,
    damageNature: "MAGIC",
    attackShape: "SELF_CIRCLE",
    targetPriority: "LOWEST_HP_RATIO_ALLY",
    isBackline: true,
    isHealer: true,
    firstStage: 33,
    debutStage: 32,
    description: "광역 회복 + 6초마다 아군의 출혈·독 중 1종 정화.",
    abilities: [
      { kind: "HEAL", area: true, powerAtkRatio: 1 },
      { kind: "PERIODIC_CLEANSE", intervalSec: 6, count: 1, statuses: ["BLEED", "POISON"] },
    ],
  },
};

export const ADVENTURER_IDS = Object.keys(ADVENTURERS) as AdventurerId[];

/* ------------------------------------------------------------------ */
/* 전투 경제 (SPEC §5)                                                  */
/* ------------------------------------------------------------------ */

export const MAX_MANA = 99;
export const RECALL_REFUND_RATIO = 0.6;
export const KILL_MANA = { BASIC: 1, HERO: 4 } as const;
/**
 * 전투 기준 템포 (SPEC §4.1.3) — 1x 배속에서 전투 시계가 실제 시간의 0.7배로 흐른다.
 * 이동 · 공격 · 웨이브 간격 · 마력 재생 · 재사용 대기가 모두 같은 비율로 느려져 밸런스는 그대로다.
 * 기획서의 전투 시간 수치는 전투 시계 기준이며, 화면에 보이는 초는 1x 실제 초로 환산한다.
 */
export const BATTLE_TEMPO = 0.7;
/** 전투 시계 초 → 화면 표시 초 (1x 실제 초) */
export const shownSec = (battleSec: number): number => battleSec / BATTLE_TEMPO;
/** 전투 시계 기준 초당 값 → 화면 표시 초당 값 */
export const shownPerSec = (perBattleSec: number): number => perBattleSec * BATTLE_TEMPO;
/** 웨이브 1 출현까지 (초) */
export const FIRST_WAVE_DELAY_SEC = 3;
/** 마지막 출현 후 다음 웨이브까지 (초) */
export const WAVE_GAP_SEC = 16;
/** 웨이브를 전부 처리하면 남은 대기 시간이 이 값으로 줄어든다 */
export const WAVE_CLEARED_GAP_SEC = 5;
/** 조기 호출 보너스 마력 = 남은 초 x 0.6 x 챕터 배율 */
export const EARLY_CALL_MANA_PER_SEC = 0.6;
export const LORD_RESPAWN_SEC = 15;
/** 군주 집결 지점 주변 교전 반경 = 감지 + 40 */
export const LORD_LEASH_EXTRA = 40;

export const CHAPTER_ECONOMY: Record<ChapterId, StageEconomy> = {
  1: { startMana: 14, manaPerSec: 1.0, commandCap: 8, factor: 1.0 },
  2: { startMana: 22, manaPerSec: 1.25, commandCap: 11, factor: 1.25 },
  3: { startMana: 30, manaPerSec: 1.5, commandCap: 14, factor: 1.5 },
  4: { startMana: 38, manaPerSec: 1.75, commandCap: 17, factor: 1.75 },
  5: { startMana: 46, manaPerSec: 2.0, commandCap: 20, factor: 2.0 },
};

export interface SummonCost {
  mana: number;
  command: number;
}

export const MONSTER_COST: Record<UnitTier, SummonCost> = {
  COMMON: { mana: 4, command: 1 },
  ADVANCED: { mana: 7, command: 2 },
  RARE: { mana: 11, command: 3 },
  ELITE: { mana: 16, command: 4 },
};

export const TRAP_COST: Record<TrapId, SummonCost> = {
  "arrow-turret": { mana: 5, command: 1 },
  "flame-turret": { mana: 7, command: 1 },
  mine: { mana: 3, command: 1 },
  "spike-floor": { mana: 3, command: 1 },
  "poison-gas": { mana: 4, command: 1 },
  "lightning-trap": { mana: 5, command: 1 },
  "fire-tripwire": { mana: 5, command: 1 },
  "crusher-wall": { mana: 6, command: 1 },
};

export function summonCost(kind: "MONSTER" | "TRAP", id: MonsterId | TrapId): SummonCost {
  return kind === "MONSTER" ? MONSTER_COST[MONSTERS[id as MonsterId].tier] : TRAP_COST[id as TrapId];
}

export const DECK_MONSTER_SLOTS = 6;
export const DECK_TRAP_SLOTS = 2;

/* ------------------------------------------------------------------ */
/* 진화 분기 (SPEC §6.6)                                                */
/* ------------------------------------------------------------------ */

export interface BranchDef {
  name: string;
  description: string;
  hpMult?: number;
  atkMult?: number;
  aspdMult?: number;
  /** 기본 능력에 추가되는 능력 */
  abilities: Ability[];
}

const dr = (ratio: number): Ability => ({ kind: "DAMAGE_REDUCTION", nature: "PHYSICAL", ratio });
const st = (status: StatusEffectId, durationSec?: number): Ability =>
  durationSec === undefined ? { kind: "APPLY_STATUS", status } : { kind: "APPLY_STATUS", status, durationSec };
const ls = (ratio: number): Ability => ({ kind: "LIFESTEAL", ratio });

export const BRANCHES: Partial<Record<MonsterId, [BranchDef, BranchDef]>> = {
  "mud-golem": [
    { name: "늪 골렘", description: "HP x1.15, 적중 시 둔화", hpMult: 1.15, abilities: [st("SLOW")] },
    { name: "바위 골렘", description: "HP x1.5, 물리 피해 -15%", hpMult: 1.5, abilities: [dr(0.15)] },
  ],
  goblin: [
    { name: "고블린 광전사", description: "ATK x1.35, ASPD x1.15", atkMult: 1.35, aspdMult: 1.15, abilities: [] },
    { name: "고블린 독칼잡이", description: "ATK x1.1, 적중 시 독", atkMult: 1.1, abilities: [st("POISON")] },
  ],
  skeleton: [
    { name: "스켈레톤 기사", description: "HP x1.4, 물리 피해 -15%", hpMult: 1.4, abilities: [dr(0.15)] },
    { name: "흡혈 검사", description: "ATK x1.2, 흡혈 20%", atkMult: 1.2, abilities: [ls(0.2)] },
  ],
  spider: [
    { name: "덫거미", description: "적중 시 1초 속박", abilities: [st("ROOT", 1)] },
    { name: "맹독거미", description: "ATK x1.25, 적중 시 독", atkMult: 1.25, abilities: [st("POISON")] },
  ],
  bat: [
    { name: "칼날 박쥐", description: "ATK x1.35", atkMult: 1.35, abilities: [] },
    { name: "그림자 박쥐", description: "HP x1.4, 흡혈 20%", hpMult: 1.4, abilities: [ls(0.2)] },
  ],
  "stone-golem": [
    { name: "용암 골렘", description: "ATK x1.2, 적중 시 화상", atkMult: 1.2, abilities: [st("BURN")] },
    { name: "성채 골렘", description: "HP x1.6", hpMult: 1.6, abilities: [] },
  ],
  hobgoblin: [
    { name: "홉고블린 돌격대", description: "ATK x1.3, ASPD x1.1", atkMult: 1.3, aspdMult: 1.1, abilities: [] },
    { name: "홉고블린 방패수", description: "HP x1.5, 물리 피해 -15%", hpMult: 1.5, abilities: [dr(0.15)] },
  ],
  "skeleton-mage": [
    { name: "화염 술사", description: "ATK x1.15, 적중 시 화상", atkMult: 1.15, abilities: [st("BURN")] },
    { name: "서리 술사", description: "HP x1.2, 적중 시 둔화", hpMult: 1.2, abilities: [st("SLOW")] },
  ],
  "venom-spider": [
    { name: "산성 거미", description: "ATK x1.35", atkMult: 1.35, abilities: [] },
    { name: "그물 거미", description: "적중 시 1.2초 속박", abilities: [st("ROOT", 1.2)] },
  ],
  "vampire-bat": [
    { name: "피의 군주", description: "ATK x1.3, HP x1.1", atkMult: 1.3, hpMult: 1.1, abilities: [] },
    { name: "폭풍 박쥐", description: "ASPD x1.3", aspdMult: 1.3, abilities: [] },
  ],
  "iron-golem": [
    { name: "강철 파쇄기", description: "ATK x1.35", atkMult: 1.35, abilities: [] },
    { name: "철옹성", description: "HP x1.5", hpMult: 1.5, abilities: [] },
  ],
  troll: [
    { name: "광폭 트롤", description: "ATK x1.35, ASPD x1.1", atkMult: 1.35, aspdMult: 1.1, abilities: [] },
    { name: "늪 트롤", description: "HP x1.2, 재생 +2%/초", hpMult: 1.2, abilities: [{ kind: "REGEN", maxHpRatioPerSec: 0.02 }] },
  ],
  lich: [
    { name: "죽음의 군주", description: "ATK x1.3 (소환수도 강해짐)", atkMult: 1.3, abilities: [] },
    { name: "역병 리치", description: "HP x1.2, 적중 시 독", hpMult: 1.2, abilities: [st("POISON")] },
  ],
  "giant-spider": [
    { name: "여왕 거미", description: "ATK x1.3", atkMult: 1.3, abilities: [] },
    { name: "고치 거미", description: "적중 시 1.5초 속박", abilities: [st("ROOT", 1.5)] },
  ],
  gargoyle: [
    { name: "석상 가고일", description: "HP x1.5, 물리 피해 -20%", hpMult: 1.5, abilities: [dr(0.2)] },
    { name: "폭풍 가고일", description: "ATK x1.3, ASPD x1.1", atkMult: 1.3, aspdMult: 1.1, abilities: [] },
  ],
};

export function branchDef(id: MonsterId, branch?: BranchChoice): BranchDef | undefined {
  if (!branch) return undefined;
  return BRANCHES[id]?.[branch === "A" ? 0 : 1];
}

/** 진화 분기가 적용된 표시 이름 */
export function monsterDisplayName(id: MonsterId, branch?: BranchChoice): string {
  return branchDef(id, branch)?.name ?? MONSTERS[id].name;
}

/* ------------------------------------------------------------------ */
/* 데이터 무결성 검증                                                    */
/* ------------------------------------------------------------------ */

/** footprintRadius ≤ 28 등 SPEC 제약 위반 목록 (비어 있으면 통과) */
export function validateBalance(): string[] {
  const errors: string[] = [];
  const check = (label: string, fp: number) => {
    if (fp > MAX_FOOTPRINT_RADIUS) errors.push(`${label}: footprint ${fp} > ${MAX_FOOTPRINT_RADIUS}`);
  };
  for (const m of Object.values(MONSTERS)) {
    check(m.id, m.radii.footprint);
    if (m.layer !== layerForUnitZone(m.zone)) errors.push(`${m.id}: layer/zone mismatch`);
    if (m.zone === "AIR" && m.blocksGround) errors.push(`${m.id}: AIR unit must not block ground`);
    if (m.evolvesFrom && m.unlock.kind !== "UNIT_LEVEL") errors.push(`${m.id}: evolvesFrom without UNIT_LEVEL unlock`);
  }
  for (const b of Object.values(ALLY_BOSSES)) {
    check(b.id, b.radii.footprint);
    if (b.base.moveSpeed <= 0) errors.push(`${b.id}: lord must move`);
  }
  for (const t of Object.values(TRAPS)) check(t.id, t.radii.footprint);
  for (const a of Object.values(ADVENTURERS)) check(a.id, a.radii.footprint);
  return errors;
}
