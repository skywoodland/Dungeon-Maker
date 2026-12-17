/**
 * 모험가 출입금지 (구 Dungeon Maker v4) — 밸런스 데이터
 * 기준 문서: docs/SPEC_V4.md (§5 경제 · §6 몬스터 · §7 군주 · §9 함정 · §10 적)
 */

import type {
  ChapterId,
  Difficulty,
  EnemyDef,
  EnemyId,
  LordDef,
  LordId,
  MonsterDef,
  MonsterId,
  SkillDef,
  SkillId,
  StatusId,
  Tier,
  TrapDef,
  TrapId,
} from "../types/game";

/* ------------------------------------------------------------------ */
/* 뷰포트                                                               */
/* ------------------------------------------------------------------ */

export const VIRTUAL_WIDTH = 720;
export const VIRTUAL_HEIGHT = 405;
export const LETTERBOX_COLOR = "#0a0a0c";
export const SCENE_FADE_SEC = 0.2;

/* ------------------------------------------------------------------ */
/* 볼륨                                                                 */
/* ------------------------------------------------------------------ */

export const CHAPTER_COUNT = 5;
export const STAGES_PER_CHAPTER = 4;
export const STAGE_COUNT = CHAPTER_COUNT * STAGES_PER_CHAPTER;
export const WAVES_PER_STAGE = 10;
/** 스테이지별 웨이브 수 — 튜토리얼 1-1은 5개, 1-2는 7개, 나머지 10개 (SPEC_V4 §2.4) */
export function waveCountFor(S: number): number {
  return S === 1 ? 5 : S === 2 ? 7 : WAVES_PER_STAGE;
}
export const DECK_MAX = 8;

export const CHAPTER_NAMES: Record<ChapterId, string> = {
  1: "이끼 동굴",
  2: "붉은 협곡",
  3: "수정 광산",
  4: "무너진 성당",
  5: "용암 심연",
};

/* ------------------------------------------------------------------ */
/* 전투 경제 (SPEC §5)                                                   */
/* ------------------------------------------------------------------ */

export const CHAPTER_ECONOMY: Record<ChapterId, { startMana: number; command: number; factor: number }> = {
  1: { startMana: 260, command: 14, factor: 1.0 },
  2: { startMana: 320, command: 16, factor: 1.15 },
  3: { startMana: 380, command: 18, factor: 1.3 },
  4: { startMana: 440, command: 20, factor: 1.45 },
  5: { startMana: 500, command: 22, factor: 1.6 },
};

export const MANA_REGEN = 1.6;
export const SUBCORE_REGEN = 0.4;
export const SUBCORE_COMMAND = 2;
export const SUBCORE_BASE_HP = 1200;
export const SUBCORE_HEAL_RATIO = 0.02;
export const SUBCORE_REBUILD_COST = 120;
export const SUBCORE_REBUILD_SEC = 10;
export const SUBCORE_SAFE_RADIUS = 120;
export const RECALL_REFUND = 0.6;

/** 12-17 템포: 40 → 25 (기다리는 시간 줄이기) */
export const PREP_SEC = 25;
/** 1-1 은 첫 판이라 준비 시간이 짧다(15초). 대신 판 안 단계 안내(①~③)를 마칠 때까지는 줄지 않는다 (BattleScene) */
export const PREP_FIRST_SEC = 15;
/** 12-17 템포: 웨이브 사이 24 → 14초, 다 잡으면 8 → 4초 */
export const WAVE_GAP_SEC = 14;
export const WAVE_CLEARED_GAP_SEC = 4;
export const EARLY_CALL_MIN_ELAPSED = 10;
/** 현재 웨이브 출현 시간의 이 비율이 지나면 다음 웨이브를 부를 수 있다 (1 = 모두 나온 뒤) — 웨이브 겹침의 크기 */
export const EARLY_CALL_SPAWN_RATIO = 0.8;
/** 12-17 조기 호출 보상 크게: 마력 1.5 → 2.5/초, 골드 +3% → +5% (최대 30% → 50%) */
export const EARLY_CALL_MANA_PER_SEC = 2.5;
export const EARLY_CALL_GOLD_STEP = 0.05;
export const EARLY_CALL_GOLD_CAP = 0.5;

/** 메인 코어 생명 (v4.2: 20 → 10). 보스는 생명과 상관없이 통과하면 즉시 패배 */
export const LIVES = { NORMAL: 10, HEROIC: 5 } as const;

/** 단계별 스탯 배율 · 강화 비용 배율 (기본 비용 대비) — SPEC §5.3 */
export const TIER_STAT: Record<Tier, number> = { 1: 1, 2: 1.5, 3: 2.2, 4: 3.1 };
export const TIER_COST: Record<Tier, number> = { 1: 1, 2: 0.8, 3: 1.2, 4: 1.8 };
export const TIER_SIZE: Record<Tier, number> = { 1: 1, 2: 1.08, 3: 1.16, 4: 1.24 };
export const TIER_LABEL: Record<Tier, string> = { 1: "Ⅰ", 2: "Ⅱ", 3: "Ⅲ", 4: "Ⅳ" };

export const MONSTER_RESPAWN_SEC = 15;
export const TURRET_REBUILD_SEC = 25;
export const LORD_RESPAWN_SEC = 60;
/** 군주 자동 회복 (최대 HP 비율/초) — 싸우는 중에는 거의 차지 않고, 4초 동안 안 맞으면 빠르게 찬다 */
export const LORD_REGEN = 0.003;
export const LORD_REGEN_IDLE = 0.025;
export const LORD_IDLE_SEC = 4;
/** 군주 전투 중 마력 강화 Ⅰ→Ⅳ (SPEC_V4 §7.0) — Ⅳ는 해금 시점 최고 몬스터의 Ⅳ보다 조금 강하게 */
export const LORD_TIER_STAT: Record<Tier, number> = { 1: 1, 2: 1.5, 3: 2.05, 4: 2.7 };
/** Ⅱ·Ⅲ·Ⅳ로 올리는 마력 (군주별 tierCostMul 을 곱한다) */
export const LORD_TIER_COST: Record<Exclude<Tier, 1>, number> = { 2: 95, 3: 145, 4: 220 };
/** Ⅳ에서 저지 +1 */
export const LORD_IV_BLOCK_ADD = 1;
/** Ⅳ 단계 군주 스킬 위력 배수 (v5) */
export const LORD_IV_SKILL_MUL = 1.2;
export const MONSTER_LEASH = 120;
export const RALLY_RANGE = 160;
export const SKILL_AIM_SLOWMO = 0.3;

/* ------------------------------------------------------------------ */
/* 적 배율 · 보상 (SPEC §5.5, §8.1)                                       */
/* ------------------------------------------------------------------ */

export const ENEMY_GROWTH = 1.06;

/** 챕터별 머릿수 배율 (v4.2) — 3·4장은 더 많이, 대신 한 명은 약하게 (일반 모험가 HP·ATK·현상금 / 배율) */
/** 12-17 템포: 모든 챕터에서 적은 약하게 · 수는 많이 (화면을 채운다) — 예전 3장 1.7 · 4장 1.8 */
export const CHAPTER_CROWD: Partial<Record<ChapterId, number>> = { 1: 1.6, 2: 1.7, 3: 2.3, 4: 2.4, 5: 1.6 };

/** 패거리 (12-17 ④): 같은 몬스터가 이 거리 안에 모이면 근처 1마리당 공격 +12% (최대 3마리) */
export const PACK_RADIUS = 120;
export const PACK_ATK_STEP = 0.12;
export const PACK_MAX = 3;
/** 속성 연쇄 글자 · 기절이 같은 적에게 다시 뜨기까지 (초) */
export const CHAIN_TEXT_GAP = 1.2;

/** 파티 (SPEC_V4 §10.4) — 파티원이 붙어 있으면 받는 피해 감소 */
export const PARTY_DR = 0.1;
/** 현상금 사냥꾼: 군주 감지 · 추격 포기 거리 */
export const HUNTER_DETECT = 200;
export const HUNTER_GIVE_UP = 420;

/**
 * 스테이지별 적 HP 보정 (v6) — 특성이 별로 바뀌어 5장 시점 특성이 줄어든 만큼 후반 적(영웅 · 보스 포함) HP 를 덜어 준다.
 * 머릿수(STAGE_TUNE)로는 고정 등장하는 영웅 · 보스가 줄지 않아 HP 로 맞춘다.
 */
export const STAGE_HP_TUNE: Record<number, number> = { 12: 0.7, 17: 0.92, 18: 0.92, 19: 0.6, 20: 0.8 };

export function enemyMultiplier(S: number, difficulty: Difficulty): { hp: number; atk: number } {
  const base = Math.pow(ENEMY_GROWTH, S - 1);
  const hp = base * (STAGE_HP_TUNE[S] ?? 1);
  return difficulty === "HEROIC" ? { hp: hp * 1.5, atk: base * 1.25 } : { hp, atk: base };
}

/** v6 경제: 특성이 별로 바뀌어 골드 지출처가 줄었으므로 수입도 낮춘다 (SPEC §8.1) */
export function baseGold(S: number): number {
  return 250 + 90 * S;
}

export const FIRST_CLEAR_MUL = 2.0;
export const REPLAY_MUL = 0.4;
export const HEROIC_MUL = 1.5;
/** 별 골드 보너스 없음 — 별은 그 자체로 특성 재화 */
export const STAR_GOLD_PER_S = 0;
export const DEFEAT_GOLD_RATIO = 0.25;

/** ★ 기준 남은 생명 — SPEC §5.7 */
export const STAR_LIVES: Record<Difficulty, [number, number]> = { NORMAL: [5, 9], HEROIC: [2, 4] };

/* ------------------------------------------------------------------ */
/* 상태이상 (SPEC §5.8)                                                  */
/* ------------------------------------------------------------------ */

export const STATUS: Record<StatusId, { name: string; dur: number; color: string }> = {
  BLEED: { name: "출혈", dur: 4, color: "#ef4444" },
  POISON: { name: "독", dur: 5, color: "#84cc16" },
  BURN: { name: "화상", dur: 3, color: "#f97316" },
  SLOW: { name: "둔화", dur: 2.5, color: "#7dd3fc" },
  STUN: { name: "기절", dur: 1, color: "#facc15" },
  ROOT: { name: "속박", dur: 1, color: "#65a30d" },
  FEAR: { name: "공포", dur: 2, color: "#a855f7" },
};

export const BLEED_RATIO = 0.02;
export const BLEED_BOSS_RATIO = 0.006;
export const BLEED_MAX_STACKS = 3;
export const POISON_ATK_RATIO = 0.4;
export const BURN_ATK_RATIO = 0.35;
export const POISON_HEAL_CUT = 0.5;
export const DEFAULT_SLOW = 0.4;
export const BOSS_CC_RATIO = 0.5;

/* ------------------------------------------------------------------ */
/* 몬스터 10종 (SPEC §6)                                                 */
/* ------------------------------------------------------------------ */

export const MONSTERS: Record<MonsterId, MonsterDef> = {
  goblin: {
    id: "goblin",
    name: "고블린",
    role: "BLOCKER",
    zone: "PATH",
    cost: 70,
    command: 2,
    hp: 260,
    atk: 16,
    aspd: 1.2,
    range: 0,
    detect: 110,
    move: 80,
    block: 2,
    size: 15,
    shape: "SINGLE",
    aoe: 0,
    nature: "PHYSICAL",
    canHitAir: false,
    flying: false,
    mods: {},
    branches: {
      A: { name: "고블린 광전사", desc: "공격력 x1.4 · 공격 속도 +25%", mods: { atkMul: 1.4, aspdMul: 1.25 } },
      B: { name: "고블린 독칼잡이", desc: "독 속성 · 적중 시 독", mods: { element: "VENOM", onHit: [{ status: "POISON" }] } },
    },
    branchCost: 600,
    unlock: { gold: 0, afterStage: 0 },
    sprites: ["goblin", "goblin", "hobgoblin", "hobgoblin"],
    short: "싸고 빠른 근접 딜러",
    description: "길 위에서 적 2명을 붙잡고 빠르게 벤다. 처음 진형의 기본.",
  },
  "mud-golem": {
    id: "mud-golem",
    name: "머드 골렘",
    role: "BLOCKER",
    zone: "PATH",
    cost: 90,
    command: 2,
    hp: 720,
    atk: 11,
    aspd: 0.7,
    range: 0,
    detect: 100,
    move: 55,
    block: 4,
    size: 19,
    shape: "SINGLE",
    aoe: 0,
    nature: "PHYSICAL",
    canHitAir: false,
    flying: false,
    mods: { armor: 0.2 },
    branches: {
      A: { name: "바위 거인", desc: "HP x1.5 · 물리 방어 45%", mods: { hpMul: 1.5, armor: 0.45 } },
      B: { name: "늪 골렘", desc: "적중 시 둔화 40% · 3타마다 광역", mods: { onHit: [{ status: "SLOW", power: 0.4 }], nthAoe: 3, aoe: 55 } },
    },
    branchCost: 600,
    unlock: { gold: 0, afterStage: 0 },
    sprites: ["mud-golem", "stone-golem", "iron-golem", "iron-golem"],
    short: "적 4명을 붙잡는 탱커",
    description: "느리지만 단단하다. 갈림길 입구를 막는 벽.",
  },
  "skeleton-mage": {
    id: "skeleton-mage",
    name: "해골 술사",
    role: "RANGED",
    zone: "SIDE",
    cost: 100,
    command: 2,
    hp: 200,
    atk: 22,
    aspd: 0.8,
    range: 150,
    detect: 150,
    move: 0,
    block: 0,
    size: 14,
    shape: "SINGLE",
    aoe: 0,
    nature: "MAGIC",
    canHitAir: true,
    flying: false,
    mods: {},
    branches: {
      A: { name: "화염 술사", desc: "화염 속성 · 광역 40 + 화상", mods: { element: "FIRE", aoe: 40, onHit: [{ status: "BURN" }] } },
      B: { name: "서리 술사", desc: "둔화 40% · 사거리 +25%", mods: { rangeMul: 1.25, onHit: [{ status: "SLOW", power: 0.4 }] } },
    },
    branchCost: 700,
    unlock: { gold: 0, afterStage: 0 },
    sprites: ["skeleton-mage", "skeleton-mage", "skeleton-mage", "skeleton-mage"],
    short: "길옆 마법 원거리 · 공중 공격",
    description: "갑옷을 무시하는 마법 화살. 기사·방패병에게 강하다.",
  },
  bat: {
    id: "bat",
    name: "박쥐 떼",
    role: "FLYER",
    zone: "AIR",
    cost: 80,
    command: 1,
    hp: 170,
    atk: 11,
    aspd: 1.4,
    range: 0,
    detect: 180,
    move: 110,
    block: 0,
    size: 12,
    shape: "SINGLE",
    aoe: 0,
    nature: "PHYSICAL",
    canHitAir: true,
    flying: true,
    mods: { onHit: [{ status: "BLEED" }] },
    branches: {
      A: { name: "흡혈 박쥐", desc: "공격력 x1.3 · 흡혈 35%", mods: { atkMul: 1.3, lifesteal: 0.35 } },
      B: { name: "그림자 박쥐", desc: "암흑 속성 · HP x1.6 · 출혈 2중첩", mods: { element: "DARK", hpMul: 1.6, bleedStacks: 2 } },
    },
    branchCost: 600,
    unlock: { gold: 0, afterStage: 0 },
    sprites: ["bat", "bat", "vampire-bat", "vampire-bat"],
    short: "공중 · 출혈 · 그리폰 요격",
    description: "지킬 지점 주변을 날며 공격한다. 저지는 못 하지만 비행 적을 잡는다.",
  },
  spider: {
    id: "spider",
    name: "거미",
    role: "LEAPER",
    zone: "SIDE",
    cost: 90,
    command: 2,
    hp: 320,
    atk: 26,
    aspd: 1.0,
    range: 0,
    detect: 170,
    move: 90,
    block: 1,
    size: 14,
    shape: "SINGLE",
    aoe: 0,
    nature: "PHYSICAL",
    canHitAir: false,
    flying: false,
    mods: {},
    branches: {
      A: { name: "맹독거미", desc: "적중 시 독 · 공격력 x1.3", mods: { atkMul: 1.3, onHit: [{ status: "POISON" }] } },
      B: { name: "덫거미", desc: "적중 시 1.2초 속박 · 저지 +1", mods: { blockAdd: 1, onHit: [{ status: "ROOT", dur: 1.2, chance: 0.35 }] } },
    },
    branchCost: 800,
    unlock: { gold: 600, afterStage: 1 },
    sprites: ["spider", "venom-spider", "giant-spider", "giant-spider"],
    short: "길옆에서 도약해 붙잡음",
    description: "길옆 바위에 숨어 있다가 170 안의 적에게 뛰어든다. 적이 없으면 돌아간다.",
  },
  troll: {
    id: "troll",
    name: "트롤",
    role: "BLOCKER",
    zone: "PATH",
    cost: 130,
    command: 3,
    hp: 950,
    atk: 28,
    aspd: 0.9,
    range: 0,
    detect: 110,
    move: 60,
    block: 3,
    size: 19,
    shape: "SINGLE",
    aoe: 0,
    nature: "PHYSICAL",
    canHitAir: false,
    flying: false,
    mods: { regen: 0.03 },
    branches: {
      A: { name: "광폭 트롤", desc: "공격력 x1.4 · 공격 속도 +15%", mods: { atkMul: 1.4, aspdMul: 1.15 } },
      B: { name: "늪 트롤", desc: "HP x1.3 · 재생 +2%", mods: { hpMul: 1.3, regen: 0.05 } },
    },
    branchCost: 1000,
    unlock: { gold: 1400, afterStage: 2 },
    sprites: ["troll", "troll", "troll", "troll"],
    short: "초당 3% 재생하는 저지형",
    description: "상처가 바로 아문다. 오래 버티는 전선.",
  },
  lich: {
    id: "lich",
    name: "리치",
    role: "SUMMONER",
    zone: "SIDE",
    cost: 150,
    command: 3,
    hp: 320,
    atk: 20,
    aspd: 0.8,
    range: 140,
    detect: 140,
    move: 0,
    block: 0,
    size: 16,
    shape: "SINGLE",
    aoe: 0,
    nature: "MAGIC",
    canHitAir: true,
    flying: false,
    mods: {},
    branches: {
      A: { name: "죽음의 군주", desc: "소환 +1 · 소환수 강화", mods: { summonAdd: 1, summonPower: 1.4 } },
      B: { name: "역병 리치", desc: "독 속성 · 공격이 광역 독", mods: { element: "VENOM", aoe: 50, onHit: [{ status: "POISON" }] } },
    },
    branchCost: 1200,
    unlock: { gold: 2200, afterStage: 6 },
    sprites: ["lich", "lich", "lich", "lich"],
    short: "원거리 + 해골 전사 2기 소환",
    description: "가까운 길 위에 해골 전사를 일으킨다. 해골은 적 1명씩 붙잡는다.",
  },
  gargoyle: {
    id: "gargoyle",
    name: "가고일",
    role: "FLYER",
    zone: "AIR",
    cost: 130,
    command: 2,
    hp: 540,
    atk: 24,
    aspd: 1.0,
    range: 0,
    detect: 190,
    move: 100,
    block: 0,
    size: 16,
    shape: "SINGLE",
    aoe: 0,
    nature: "PHYSICAL",
    canHitAir: true,
    flying: true,
    mods: { armor: 0.3, antiAirMul: 2 },
    branches: {
      A: { name: "석상 가고일", desc: "물리 방어 55% · 3타마다 0.8초 기절", mods: { armor: 0.55, nthStun: { every: 3, dur: 0.8 } } },
      B: { name: "폭풍 가고일", desc: "번개 속성 · 공격 속도 x1.4 · 연쇄 번개 3", mods: { element: "SHOCK", aspdMul: 1.4, chain: 3 } },
    },
    branchCost: 1000,
    unlock: { gold: 1800, afterStage: 4 },
    sprites: ["gargoyle", "gargoyle", "gargoyle", "gargoyle"],
    short: "공중 탱커 · 비행 적에게 2배",
    description: "돌 피부로 화살을 튕겨 낸다. 그리폰 기수의 천적.",
  },
  dullahan: {
    id: "dullahan",
    name: "듀라한",
    role: "BLOCKER",
    zone: "PATH",
    cost: 170,
    command: 3,
    hp: 1150,
    atk: 44,
    aspd: 0.9,
    range: 0,
    detect: 115,
    move: 65,
    block: 3,
    size: 19,
    shape: "CONE",
    aoe: 55,
    nature: "PHYSICAL",
    canHitAir: false,
    flying: false,
    mods: { undyingSec: 3 },
    branches: {
      A: { name: "처형자", desc: "공격력 x1.5 · HP 30% 이하 적에게 2배", mods: { atkMul: 1.5, execute: { below: 0.3, mul: 2 } } },
      B: { name: "망령 기사", desc: "암흑 속성 · 불사 5초 · 베기 범위 +30%", mods: { element: "DARK", undyingSec: 5, aoeMul: 1.3 } },
    },
    branchCost: 1500,
    unlock: { gold: 3600, afterStage: 9 },
    sprites: ["dullahan", "dullahan", "dullahan", "dullahan"],
    short: "부채꼴 광역 베기 · 1회 불사",
    description: "목 없는 기사. 몰려든 적을 한 번에 벤다.",
  },
  vampire: {
    id: "vampire",
    name: "뱀파이어",
    role: "DIVER",
    zone: "AIR",
    cost: 170,
    command: 3,
    hp: 720,
    atk: 50,
    aspd: 1.1,
    range: 0,
    detect: 220,
    move: 140,
    block: 0,
    size: 15,
    shape: "SINGLE",
    aoe: 0,
    nature: "PHYSICAL",
    canHitAir: true,
    flying: true,
    mods: { lifesteal: 0.3 },
    branches: {
      A: { name: "피의 군주", desc: "흡혈 50% · 처치 시 HP 20% 회복", mods: { lifesteal: 0.5, killHeal: 0.2 } },
      B: { name: "박쥐의 왕", desc: "급습 시 주변 적 출혈", mods: { diveBleed: true, onHit: [{ status: "BLEED" }] } },
    },
    branchCost: 1500,
    unlock: { gold: 4200, afterStage: 12 },
    sprites: ["vampire", "vampire", "vampire", "vampire"],
    short: "후방 사제·마법사·궁수 급습",
    description: "220 안의 후방 적을 먼저 노린다. 흡혈로 오래 버틴다.",
  },
};

export const MONSTER_IDS = Object.keys(MONSTERS) as MonsterId[];

/** 리치가 부르는 해골 전사 (리치 스탯 대비) */
export const LICH_SKELETON = { count: 2, hpRatio: 0.7, atkRatio: 0.6, cooldown: 8, block: 1, size: 13 } as const;

/* ------------------------------------------------------------------ */
/* 함정 7종 (SPEC §9)                                                    */
/* ------------------------------------------------------------------ */

export const TRAPS: Record<TrapId, TrapDef> = {
  "arrow-turret": {
    id: "arrow-turret",
    name: "화살탑",
    kind: "TURRET",
    zone: "SIDE",
    cost: 80,
    command: 2,
    hp: 420,
    atk: 13,
    aspd: 1.5,
    period: 0,
    range: 165,
    trigger: 0,
    aoe: 0,
    shape: "SINGLE",
    nature: "PHYSICAL",
    canHitAir: true,
    size: 16,
    mods: {},
    branches: {
      A: { name: "연발 석궁", desc: "동시에 2명 사격", mods: { multiShot: 2 } },
      B: { name: "저격 노포", desc: "사거리 +40% · 공격력 x2.2 · 공속 x0.5 · 치명 25%", mods: { rangeMul: 1.4, atkMul: 2.2, aspdMul: 0.5, crit: { chance: 0.25, mul: 2 } } },
    },
    branchCost: 600,
    unlock: { gold: 0, afterStage: 0 },
    short: "길옆 원거리 포탑",
    description: "가장 앞서가는 적을 쏜다. 비행 적도 맞힌다.",
  },
  mine: {
    id: "mine",
    name: "지뢰",
    kind: "AMBUSH",
    zone: "PATH",
    cost: 40,
    command: 1,
    hp: 0,
    atk: 140,
    aspd: 0,
    period: 14,
    range: 0,
    trigger: 26,
    aoe: 64,
    shape: "CIRCLE",
    nature: "PHYSICAL",
    canHitAir: false,
    size: 12,
    delays: [0, 1, 2, 3],
    mods: {},
    branches: {
      A: { name: "집속 지뢰", desc: "3연속 폭발", mods: { burstCount: 3 } },
      B: { name: "화염 지뢰", desc: "화염 속성 · 폭발 자리에 4초 화염 장판", mods: { element: "FIRE", fireZone: true } },
    },
    branchCost: 600,
    unlock: { gold: 0, afterStage: 0 },
    short: "길 위 매복 · 재장전 14초",
    description: "밟히면 터진다. 발동 시점을 늦춰 무리를 한꺼번에 노린다.",
  },
  "spike-floor": {
    id: "spike-floor",
    name: "가시 바닥",
    kind: "FLOOR",
    zone: "PATH",
    cost: 60,
    command: 1,
    hp: 0,
    atk: 18,
    aspd: 0,
    period: 0,
    range: 0,
    trigger: 0,
    aoe: 46,
    shape: "CIRCLE",
    nature: "PHYSICAL",
    canHitAir: false,
    size: 14,
    mods: { slow: 0.35 },
    branches: {
      A: { name: "피의 가시", desc: "베기 속성 · 출혈 부여", mods: { element: "SLASH", onHit: [{ status: "BLEED" }] } },
      B: { name: "끈적 가시", desc: "둔화 70%", mods: { slow: 0.7 } },
    },
    branchCost: 700,
    unlock: { gold: 800, afterStage: 1 },
    short: "밟는 동안 피해 + 둔화",
    description: "지나가는 모든 적을 느리게 만든다. 포탑 사거리 안에 깔면 좋다.",
  },
  "flame-turret": {
    id: "flame-turret",
    name: "화염탑",
    kind: "TURRET",
    zone: "SIDE",
    cost: 120,
    command: 2,
    hp: 520,
    atk: 9,
    aspd: 4,
    period: 0,
    range: 110,
    trigger: 0,
    aoe: 46,
    shape: "CONE",
    nature: "MAGIC",
    canHitAir: false,
    size: 17,
    mods: { onHit: [{ status: "BURN", chance: 0.25 }] },
    branches: {
      A: { name: "용의 숨결", desc: "사거리 +30% · 범위 +30%", mods: { rangeMul: 1.3, aoeMul: 1.3 } },
      B: { name: "지옥불", desc: "화상 피해 2배", mods: { atkMul: 1.25, onHit: [{ status: "BURN", power: 2 }] } },
    },
    branchCost: 900,
    unlock: { gold: 1100, afterStage: 2 },
    short: "부채꼴 화염 · 화상",
    description: "가까운 무리를 태운다. 비행 적은 못 맞힌다.",
  },
  "poison-gas": {
    id: "poison-gas",
    name: "독가스",
    kind: "AMBUSH",
    zone: "PATH",
    cost: 70,
    command: 1,
    hp: 0,
    atk: 32,
    aspd: 0,
    period: 15,
    range: 0,
    trigger: 26,
    aoe: 80,
    shape: "CIRCLE",
    nature: "MAGIC",
    canHitAir: false,
    size: 12,
    duration: 6,
    delays: [0, 1, 2, 3],
    mods: {},
    branches: {
      A: { name: "부식 가스", desc: "구름 안 적이 받는 피해 +20%", mods: { vulnerable: 0.2 } },
      B: { name: "마비 가스", desc: "둔화 50%", mods: { slow: 0.5 } },
    },
    branchCost: 900,
    unlock: { gold: 1200, afterStage: 4 },
    short: "독 구름 6초 · 회복 50% 감소",
    description: "사제 회복을 반으로 줄인다. 밀집한 웨이브에 효과적.",
  },
  "lightning-trap": {
    id: "lightning-trap",
    name: "벼락 함정",
    kind: "AMBUSH",
    zone: "PATH",
    cost: 90,
    command: 1,
    hp: 0,
    atk: 90,
    aspd: 0,
    period: 12,
    range: 0,
    trigger: 30,
    aoe: 70,
    shape: "SINGLE",
    nature: "MAGIC",
    canHitAir: false,
    size: 12,
    delays: [0, 1],
    mods: { chain: 5, stun: 1 },
    branches: {
      A: { name: "폭풍 코일", desc: "연쇄 8명", mods: { chain: 8 } },
      B: { name: "낙뢰", desc: "첫 대상 피해 x2.5", mods: { firstHitMul: 2.5 } },
    },
    branchCost: 1000,
    unlock: { gold: 1900, afterStage: 6 },
    short: "5명 연쇄 + 1초 기절",
    description: "벼락이 적 사이를 튄다. 맞은 적은 잠시 멈춘다.",
  },
  "crusher-wall": {
    id: "crusher-wall",
    name: "압착 벽",
    kind: "CRUSHER",
    zone: "SIDE",
    cost: 110,
    command: 2,
    hp: 700,
    atk: 140,
    aspd: 0,
    period: 6,
    range: 120,
    trigger: 0,
    aoe: 54,
    shape: "CIRCLE",
    nature: "PHYSICAL",
    canHitAir: false,
    size: 18,
    mods: { knockback: 70 },
    branches: {
      A: { name: "파쇄기", desc: "공격력 x1.6", mods: { atkMul: 1.6 } },
      B: { name: "밀쳐내기", desc: "밀어내기 140 · 0.8초 기절", mods: { knockback: 140, stun: 0.8 } },
    },
    branchCost: 1200,
    unlock: { gold: 2600, afterStage: 9 },
    short: "가까운 길을 내려쳐 뒤로 밀어냄",
    description: "적을 경로 뒤로 밀어낸다. 포탑 앞에 두면 같은 적을 여러 번 쏜다.",
  },
};

export const TRAP_IDS = Object.keys(TRAPS) as TrapId[];

/* ------------------------------------------------------------------ */
/* 군주 5종 · 스킬 (SPEC §7)                                             */
/* ------------------------------------------------------------------ */

export const LORDS: Record<LordId, LordDef> = {
  fenrir: {
    id: "fenrir",
    name: "펜리르",
    afterChapter: 0,
    price: 0,
    tierCostMul: 1,
    flying: false,
    hp: 1100,
    atk: 30,
    aspd: 1.3,
    move: 95,
    range: 0,
    detect: 150,
    block: 2,
    size: 22,
    shape: "SINGLE",
    aoe: 0,
    nature: "PHYSICAL",
    canHitAir: false,
    mods: { onHit: [{ status: "BLEED" }] },
    skills: [
      { id: "roar", cd: 38 },
      { id: "pounce", cd: 24 },
    ],
    spriteScale: 1.5,
    short: "빠른 늑대 군주 · 출혈",
    description: "던전 최초의 군주. 빠르게 달려가 구멍을 막는다.",
  },
  chimera: {
    id: "chimera",
    name: "키메라",
    afterChapter: 1,
    price: 2500,
    tierCostMul: 1.2,
    flying: false,
    hp: 1300,
    atk: 36,
    aspd: 1.0,
    move: 70,
    range: 0,
    detect: 150,
    block: 2,
    size: 24,
    shape: "CONE",
    aoe: 70,
    nature: "MAGIC",
    canHitAir: true,
    mods: { onHit: [{ status: "POISON" }, { status: "BURN" }] },
    skills: [
      { id: "meteor", cd: 32 },
      { id: "chain-lightning", cd: 26 },
    ],
    spriteScale: 1.6,
    short: "독+화염 브레스 광역",
    description: "세 머리가 불과 독을 뿜는다. 몰려오는 잡병을 녹인다.",
  },
  "arcane-colossus": {
    id: "arcane-colossus",
    name: "고대 마도 병기",
    afterChapter: 2,
    price: 5000,
    tierCostMul: 1.4,
    flying: false,
    hp: 1450,
    atk: 50,
    aspd: 0.7,
    move: 55,
    range: 150,
    detect: 160,
    block: 3,
    size: 26,
    shape: "LINE",
    aoe: 22,
    nature: "MAGIC",
    canHitAir: true,
    mods: { magicResist: 0.5 },
    skills: [
      { id: "chain-lightning", cd: 24 },
      { id: "mana-barrier", cd: 40 },
    ],
    spriteScale: 1.6,
    short: "직선 관통 레이저 · 마법 저항",
    description: "길을 따라 레이저를 쏜다. 일렬로 오는 적에게 강하다.",
  },
  "corrupted-worldtree": {
    id: "corrupted-worldtree",
    name: "타락한 세계수",
    afterChapter: 3,
    price: 8000,
    tierCostMul: 1.6,
    flying: false,
    hp: 2000,
    atk: 36,
    aspd: 0.65,
    move: 45,
    range: 0,
    detect: 140,
    block: 4,
    size: 28,
    shape: "CIRCLE",
    aoe: 80,
    nature: "MAGIC",
    canHitAir: false,
    mods: { onHit: [{ status: "ROOT", dur: 1 }] },
    healAllies: 0.04,
    skills: [
      { id: "entangle", cd: 26 },
      { id: "life-spring", cd: 44 },
    ],
    spriteScale: 1.6,
    short: "광역 속박 · 아군 회복",
    description: "뿌리로 적 5명을 붙잡고 주변 몬스터를 치유한다.",
  },
  dragon: {
    id: "dragon",
    name: "드래곤",
    afterChapter: 4,
    price: 12000,
    tierCostMul: 1.8,
    flying: true,
    hp: 1600,
    atk: 72,
    aspd: 0.8,
    move: 80,
    range: 120,
    detect: 160,
    block: 0,
    size: 28,
    shape: "CIRCLE",
    aoe: 65,
    nature: "MAGIC",
    canHitAir: true,
    mods: { onHit: [{ status: "BURN" }] },
    skills: [
      { id: "meteor", cd: 24 },
      { id: "terror-roar", cd: 38 },
    ],
    spriteScale: 1.7,
    short: "비행 · 광역 화염 브레스",
    description: "어디든 날아가 불태운다. 대신 적을 붙잡지는 못한다.",
  },
};

export const LORD_IDS = Object.keys(LORDS) as LordId[];

export const SKILLS: Record<SkillId, SkillDef> = {
  roar: { id: "roar", name: "사냥의 포효", aimed: false, radius: 200, desc: "군주 주변 200 아군 공격력 +40% · 8초" },
  pounce: { id: "pounce", name: "질풍 도약", aimed: true, radius: 70, desc: "지정 지점으로 도약, 광역 70에 공격력 x3 + 1초 기절" },
  meteor: { id: "meteor", name: "메테오", aimed: true, radius: 80, desc: "0.8초 뒤 낙하, 광역 80에 최대 HP 10% (보스 4%) + 공격력 x2" },
  "chain-lightning": { id: "chain-lightning", name: "천둥번개", aimed: true, radius: 110, desc: "최대 6명 연쇄, 첫 대상 최대 HP 9% (보스 3%)" },
  "mana-barrier": { id: "mana-barrier", name: "마력 방벽", aimed: true, radius: 160, desc: "160 안 아군에게 최대 HP 30% 보호막 · 8초" },
  entangle: { id: "entangle", name: "뿌리 속박", aimed: true, radius: 100, desc: "광역 100에 2.5초 속박 + 최대 HP 6%" },
  "life-spring": { id: "life-spring", name: "생명의 샘", aimed: true, radius: 140, desc: "140 안 아군 6초간 초당 최대 HP 6% 회복" },
  "terror-roar": { id: "terror-roar", name: "공포의 포효", aimed: false, radius: 220, desc: "군주 주변 220 적 2초 공포 (경로 뒤로 도망)" },
};

/* ------------------------------------------------------------------ */
/* 적 (SPEC §10)                                                        */
/* ------------------------------------------------------------------ */

const enemy = (d: Omit<EnemyDef, "flying" | "canHitAir" | "nature" | "aoe" | "spriteScale"> & Partial<EnemyDef>): EnemyDef => ({
  flying: false,
  canHitAir: false,
  nature: "PHYSICAL",
  aoe: 0,
  spriteScale: 1.3, // 렌더 전용 — 모험가가 너무 작아 보여서 1.3배
  ...d,
});

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  recruit: enemy({
    id: "recruit", name: "견습 전사", cls: "BASIC", hp: 96, atk: 7, aspd: 1.0, move: 50, range: 0, armor: 0, magicResist: 0,
    bounty: 3, lives: 1, size: 12, firstStage: 1, sprite: "recruit", description: "수가 많은 잡병. 무리 지어 몰려온다.",
  }),
  knight: enemy({
    id: "knight", name: "기사", cls: "BASIC", hp: 276, atk: 13, aspd: 0.9, move: 38, range: 0, armor: 0.35, magicResist: 0,
    bounty: 6, lives: 1, size: 14, firstStage: 1, sprite: "knight", description: "갑옷으로 물리 피해 35%를 막는다. 마법에 약하다.",
  }),
  archer: enemy({
    id: "archer", name: "궁수", cls: "BASIC", hp: 132, atk: 12, aspd: 1.0, move: 42, range: 120, armor: 0, magicResist: 0,
    bounty: 5, lives: 1, size: 12, firstStage: 1, canHitAir: true, preferAir: true, backline: true, sprite: "archer",
    description: "걸으며 화살을 쏜다. 비행 몬스터를 먼저 노린다.",
  }),
  mage: enemy({
    id: "mage", name: "마법사", cls: "BASIC", hp: 120, atk: 18, aspd: 0.7, move: 38, range: 110, aoe: 36, armor: 0, magicResist: 0.4,
    bounty: 7, lives: 1, size: 12, firstStage: 2, canHitAir: true, nature: "MAGIC", backline: true, sprite: "mage",
    description: "광역 마법으로 몰려 있는 몬스터를 노린다. 마법 저항 40%.",
  }),
  priest: enemy({
    id: "priest", name: "사제", cls: "BASIC", hp: 144, atk: 0, aspd: 0, move: 38, range: 0, armor: 0, magicResist: 0.2,
    bounty: 7, lives: 1, size: 12, firstStage: 3, backline: true, heal: { amount: 32, every: 1.5, radius: 120 }, sprite: "healer",
    description: "1.5초마다 주변 아군을 회복한다. 먼저 잡아야 한다.",
  }),
  thief: enemy({
    id: "thief", name: "도적", cls: "BASIC", hp: 168, atk: 11, aspd: 1.2, move: 64, range: 0, armor: 0, magicResist: 0,
    bounty: 6, lives: 1, size: 12, firstStage: 2, evasion: 0.3, thief: true, sprite: "thief",
    description: "빠르고 물리 공격 30%를 피한다. 보조 코어를 노리며 코어에 피해 3배.",
  }),
  shieldbearer: enemy({
    id: "shieldbearer", name: "방패병", cls: "BASIC", hp: 744, atk: 16, aspd: 0.7, move: 26, range: 0, armor: 0.6, magicResist: 0.1,
    bounty: 14, lives: 2, size: 16, firstStage: 4, sprite: "shieldbearer", description: "물리 피해 60%를 막는 거대한 방패. 통과하면 생명 2.",
  }),
  griffin: enemy({
    id: "griffin", name: "그리폰 기수", cls: "BASIC", hp: 225, atk: 14, aspd: 1.0, move: 50, range: 0, armor: 0, magicResist: 0,
    bounty: 9, lives: 1, size: 16, firstStage: 5, flying: true, canHitAir: true, sprite: "griffin",
    description: "하늘을 날아 저지되지 않는다. 공중 공격이 되는 개체만 맞힌다.",
  }),
  sapper: enemy({
    id: "sapper", name: "공병", cls: "BASIC", hp: 216, atk: 26, aspd: 0.8, move: 44, range: 0, armor: 0.1, magicResist: 0,
    bounty: 8, lives: 1, size: 13, firstStage: 6, sapper: true, sprite: "sapper", description: "160 안의 포탑으로 달려가 부순다. 포탑에 피해 2.5배.",
  }),
  berserker: enemy({
    id: "berserker", name: "광전사", cls: "BASIC", hp: 396, atk: 24, aspd: 1.0, move: 46, range: 0, armor: 0.15, magicResist: 0,
    bounty: 9, lives: 1, size: 14, firstStage: 9, berserk: true, sprite: "berserker", description: "HP가 절반 아래로 떨어지면 공격 속도 1.6배.",
  }),
  hunter: enemy({
    id: "hunter", name: "현상금 사냥꾼", cls: "BASIC", hp: 400, atk: 26, aspd: 1.1, move: 60, range: 0, armor: 0.2, magicResist: 0.15,
    bounty: 12, lives: 1, size: 14, firstStage: 9, lordHunter: true, lordDamageMul: 1.5, onHit: [{ status: "BLEED" }, { status: "SLOW" }], sprite: "hunter",
    description: "군주의 목에 걸린 현상금을 노린다. 200 안의 군주를 쫓아가 출혈·둔화를 걸고, 군주에게 피해 1.5배.",
  }),
  "treasure-cart": enemy({
    id: "treasure-cart", name: "보물 수레", cls: "BASIC", hp: 200, atk: 0, aspd: 0, move: 92, range: 0, armor: 0.2, magicResist: 0.2,
    bounty: 0, lives: 0, size: 14, firstStage: 2, cart: 60, sprite: "treasure-cart",
    description: "길드의 보급 수레. 저지되지 않고 빠르게 지나간다. 놓쳐도 손해는 없지만 잡으면 마력 +60.",
  }),
  paladin: enemy({
    lordDamageMul: 1.5, id: "paladin", name: "팔라딘", cls: "HERO", hp: 1400, atk: 30, aspd: 0.85, move: 34, range: 0, armor: 0.4, magicResist: 0.3,
    bounty: 40, lives: 3, size: 18, firstStage: 3, auraDR: { ratio: 0.2, radius: 90 }, shield: { every: 8, ratio: 0.2 }, sprite: "paladin",
    spriteScale: 1.45, description: "영웅. 주변 아군이 받는 피해 -20%, 8초마다 보호막.",
  }),
  ranger: enemy({
    lordDamageMul: 1.5, id: "ranger", name: "레인저", cls: "HERO", hp: 900, atk: 30, aspd: 1.25, move: 46, range: 150, armor: 0.1, magicResist: 0.1,
    bounty: 40, lives: 3, size: 16, firstStage: 7, canHitAir: true, preferAir: true, backline: true, multiShot: 2,
    crit: { chance: 0.25, mul: 1.6 }, sprite: "ranger", spriteScale: 1.45, description: "영웅. 두 명을 동시에 쏘고 치명타를 노린다.",
  }),
  archmage: enemy({
    lordDamageMul: 1.5, id: "archmage", name: "대마법사", cls: "HERO", hp: 850, atk: 46, aspd: 0.7, move: 36, range: 130, aoe: 60, armor: 0, magicResist: 0.5,
    bounty: 40, lives: 3, size: 16, firstStage: 11, canHitAir: true, nature: "MAGIC", backline: true, blink: { every: 12, dist: 100 },
    sprite: "archmage", spriteScale: 1.45, description: "영웅. 큰 광역 마법, 12초마다 저지를 끊고 순간이동.",
  }),
  saint: enemy({
    lordDamageMul: 1.5, id: "saint", name: "성녀", cls: "HERO", hp: 1000, atk: 0, aspd: 0, move: 36, range: 0, armor: 0.2, magicResist: 0.4,
    bounty: 40, lives: 3, size: 16, firstStage: 14, backline: true, heal: { amount: 90, every: 6, radius: 140, cleanse: true },
    sprite: "saint", spriteScale: 1.45, description: "영웅. 6초마다 광역 회복과 상태이상 정화.",
  }),
  "boss-grom": enemy({
    id: "boss-grom", name: "용병왕 그롬", cls: "BOSS", hp: 9000, atk: 60, aspd: 0.8, move: 30, range: 0, aoe: 50, armor: 0.3, magicResist: 0.1,
    bounty: 150, lives: 20, size: 26, firstStage: 4, sprite: "boss-grom", spriteScale: 1.9,
    bossSkills: [
      { kind: "CHARGE", every: 14, dist: 140, stun: 1.5 },
      { kind: "SUMMON", every: 25, enemy: "recruit", count: 6 },
    ],
    description: "1장 보스. 돌진으로 저지를 뚫고 부하를 부른다.",
  }),
  "boss-sylva": enemy({
    id: "boss-sylva", name: "사냥꾼 여왕 실바", cls: "BOSS", hp: 10000, atk: 55, aspd: 1.0, move: 36, range: 160, armor: 0.15, magicResist: 0.15,
    bounty: 150, lives: 20, size: 24, firstStage: 8, canHitAir: true, multiShot: 3, sprite: "boss-sylva", spriteScale: 1.8,
    bossSkills: [
      { kind: "SUMMON", every: 20, enemy: "griffin", count: 3 },
      { kind: "ENRAGE", below: 0.3, atkMul: 1, moveMul: 1.4 },
    ],
    description: "2장 보스. 세 발씩 쏘고 그리폰 기수를 부른다.",
  }),
  "boss-orvin": enemy({
    id: "boss-orvin", name: "대현자 오르빈", cls: "BOSS", hp: 7100, atk: 70, aspd: 0.6, move: 30, range: 140, aoe: 70, armor: 0, magicResist: 0.55,
    bounty: 150, lives: 20, size: 24, firstStage: 12, canHitAir: true, nature: "MAGIC", sprite: "boss-orvin", spriteScale: 1.8,
    bossSkills: [
      { kind: "BLINK", every: 14, dist: 110 },
      { kind: "METEOR", every: 16, ratio: 0.25, radius: 90 },
    ],
    description: "3장 보스. 순간이동과 메테오로 진형을 무너뜨린다.",
  }),
  "boss-elia": enemy({
    id: "boss-elia", name: "대성녀 엘리아", cls: "BOSS", hp: 9500, atk: 40, aspd: 0.8, move: 30, range: 130, armor: 0.25, magicResist: 0.45,
    bounty: 150, lives: 20, size: 24, firstStage: 16, nature: "MAGIC", sprite: "boss-elia", spriteScale: 1.8,
    bossSkills: [
      { kind: "MASS_HEAL", every: 10, radius: 200, ratio: 0.06 },
      { kind: "REVIVE", every: 36, count: 3 },
      { kind: "INVULN", below: 0.5, dur: 5 },
    ],
    description: "4장 보스. 아군을 치유하고 쓰러진 모험가를 일으킨다.",
  }),
  "boss-leon": enemy({
    id: "boss-leon", name: "용사 레온", cls: "BOSS", hp: 12800, atk: 110, aspd: 0.9, move: 34, range: 0, aoe: 60, armor: 0.35, magicResist: 0.35,
    bounty: 150, lives: 20, size: 26, firstStage: 20, sprite: "boss-leon", spriteScale: 1.9,
    bossSkills: [
      { kind: "HOLY_WAVE", every: 12, length: 220, ratio: 0.3 },
      { kind: "ENRAGE", below: 0.5, atkMul: 1.5, moveMul: 1.3 },
      { kind: "SUMMON", every: 40, enemy: "paladin", count: 1 },
    ],
    description: "최종 보스. 성검 파동과 광폭화. 팔라딘을 부른다.",
  }),
};

export const ENEMY_IDS = Object.keys(ENEMIES) as EnemyId[];
export const BASIC_ENEMIES = ENEMY_IDS.filter((id) => ENEMIES[id].cls === "BASIC");
export const HERO_ENEMIES = ENEMY_IDS.filter((id) => ENEMIES[id].cls === "HERO");

export const CHAPTER_BOSS: Record<ChapterId, EnemyId> = {
  1: "boss-grom",
  2: "boss-sylva",
  3: "boss-orvin",
  4: "boss-elia",
  5: "boss-leon",
};

/* ------------------------------------------------------------------ */
/* 기능 개방 (SPEC §2.4)                                                 */
/* ------------------------------------------------------------------ */

/** 이 일반 스테이지 번호를 클리어하면 열리는 기능 */
export const FEATURE_UNLOCK = {
  LORD_MOVE: 0,
  LORD_SKILL: 1,
  SUBCORE_REBUILD: 1,
  EARLY_CALL: 0,
  RALLY: 1,
  TRAP_DELAY: 1,
} as const;

export type Feature = keyof typeof FEATURE_UNLOCK;

export const FEATURE_TEXT: Record<Feature, string> = {
  LORD_MOVE: "1-1 개방",
  LORD_SKILL: "1-2 개방",
  SUBCORE_REBUILD: "1-2 개방",
  EARLY_CALL: "1-1 개방",
  RALLY: "1-2 개방",
  TRAP_DELAY: "1-2 개방",
};

/* ------------------------------------------------------------------ */
/* 일일 임무 (SPEC §8.4)                                                 */
/* ------------------------------------------------------------------ */

export const DAILY_GOLD_PER_CHAPTER = 150;
