import type {
  Element,
  ElementModuleDef,
  LegendaryDef,
  ModuleStackRule,
  MutantDef,
} from "../types/game";

/* ================================================================== */
/* 속성 모듈 6종 — ★1 유닛에 이식하면 ★2 가 된다                          */
/* ================================================================== */

export const ELEMENT_MODULES: Record<Element, ElementModuleDef> = {
  fire: {
    element: "fire",
    tag: "작열",
    emoji: "🔥",
    effects: [{ kind: "burn", duration: 3, maxHpPercent: 0.02 }],
    description: "3초간 화상, 초당 대상 최대체력 2% 피해.",
  },
  water: {
    element: "water",
    tag: "서리",
    emoji: "❄️",
    effects: [{ kind: "slow", duration: 3, moveSpeed: 0.3, attackSpeed: 0.3 }],
    description: "3초간 이동속도·공격속도 30% 감소.",
  },
  poison: {
    element: "poison",
    tag: "맹독",
    emoji: "☠️",
    effects: [{ kind: "poison", duration: 5, dps: 4, ignoreDefense: true, healReduction: 0.3 }],
    description: "5초간 방어 무시 중독 + 치유 감소 30%.",
  },
  lightning: {
    element: "lightning",
    tag: "뇌전",
    emoji: "⚡",
    effects: [
      { kind: "chain", targets: 2, radius: 2, damageRatio: 0.4 },
      { kind: "stun", duration: 0.4 },
    ],
    description: "주변 2명에게 40% 연쇄 피해 + 0.4초 경직.",
  },
  dark: {
    element: "dark",
    tag: "저주",
    emoji: "🌑",
    effects: [{ kind: "vulnerable", duration: 4, amount: 0.2 }],
    setsUndead: true,
    description: "4초간 받는 피해 20% 증가. 몬스터에 이식 시 언데드화.",
  },
  physical: {
    element: "physical",
    tag: "강화",
    emoji: "💪",
    effects: [
      { kind: "statBoost", hpMultiplier: 1.2, atkMultiplier: 1.2 },
      { kind: "knockback", tiles: 1 },
    ],
    setsUndead: false,
    description: "HP +20%, ATK +20%, 공격 시 넉백. 비언데드 상태를 유지한다.",
  },
};

/** 같은 속성 모듈을 중첩하면 [극·OO] 접두사가 붙고 효과가 1.5배가 된다 */
export const MODULE_STACK_RULE: ModuleStackRule = {
  prefix: "극",
  effectMultiplier: 1.5,
};

/** 모듈 이식 유닛의 표시 이름: [작열] 화염 장판 / [극·작열] 화염 장판 */
export function getModuleUnitName(baseName: string, element: Element, stacked = false): string {
  const tag = ELEMENT_MODULES[element].tag;
  return stacked ? `[${MODULE_STACK_RULE.prefix}·${tag}] ${baseName}` : `[${tag}] ${baseName}`;
}

/* ================================================================== */
/* ★2 특수 변이체                                                      */
/* ================================================================== */

export const MIMIC: MutantDef = {
  id: "mimic",
  name: "미믹",
  emoji: "👅",
  star: 2,
  type: "monster",
  form: "ground",
  element: "dark",
  damageType: "melee",
  base: "fake_chest",
  partner: { star: 1, element: "dark" },
  hp: 290,
  atk: 48,
  attackInterval: 1.3,
  range: 1,
  undead: false,
  targetPriority: "nearest",
  effects: [
    { kind: "lure", sightRange: 4, delay: 0 },
    { kind: "ambushStrike", triggerRange: 1, damageMultiplier: 1.5 },
  ],
  description:
    "가짜 보물상자(★1) + 어둠 속성 ★1 유닛. 평소엔 시야 4칸 미끼로 위장하다가, 1칸까지 접근하면 1.5배 기습 피해를 주고 지상 몬스터로 교전한다. (비언데드)",
};

export const MUTANTS: MutantDef[] = [MIMIC];

/* ================================================================== */
/* 전설 7종 — ★2 + ★2 시그니처 조합, 도적 해제 불가                      */
/* ================================================================== */

export const LEGENDARIES: LegendaryDef[] = [
  {
    id: "lava_furnace",
    name: "용암 용해로",
    emoji: "🌋",
    rank: "legendary",
    type: "trap",
    form: "floor",
    element: "fire",
    damageType: "melee",
    requires: [
      { form: "floor", element: "fire" },
      { form: "floor", element: "physical" },
    ],
    counters: "warrior",
    disarmable: false,
    atk: 0,
    triggerMode: "continuous",
    cooldown: 0,
    area: { kind: "square", size: 3 },
    targetPriority: "stepper",
    effects: [{ kind: "burn", duration: 5, maxHpPercent: 0.08, ignoreDefense: true }],
    description:
      "전사 카운터. 3x3 범위를 밟은 적에게 5초간 초당 최대체력 8%의 방어 무시 화상을 건다.",
  },
  {
    id: "abyss_shadow_stalker",
    name: "심연의 그림자 추적자",
    emoji: "🥷",
    rank: "legendary",
    type: "monster",
    form: "air",
    element: "dark",
    damageType: "melee",
    requires: [
      { form: "air", element: "dark" },
      { form: "ambush", element: "physical" },
    ],
    counters: "archer",
    disarmable: false,
    hp: 110,
    atk: 45,
    attackInterval: 1.0,
    range: 1,
    undead: false,
    targetPriority: "farthest",
    effects: [{ kind: "teleportStrike", uses: 1, target: "farthest" }],
    description:
      "궁수 카운터. 전투 시작 시 가장 멀리 있는 적의 뒤로 1회 순간이동해 근접 강타를 퍼붓는다.",
  },
  {
    id: "mana_backlash_obelisk",
    name: "마력 역류 오벨리스크",
    emoji: "🗼",
    rank: "legendary",
    type: "trap",
    form: "wall",
    element: "lightning",
    damageType: "ranged",
    requires: [
      { form: "wall", element: "lightning" },
      { form: "wall", element: "dark" },
    ],
    counters: "mage",
    disarmable: false,
    atk: 65,
    triggerMode: "continuous",
    cooldown: 0,
    area: { kind: "radius", radius: 4 },
    targetPriority: "ranged",
    effects: [{ kind: "magicReflect", radius: 4, damage: 65 }],
    description: "마법사 카운터. 범위 4 안에서 마법 공격이 발생하면 시전자에게 65 반사 충격파를 쏜다.",
  },
  {
    id: "corruption_chalice",
    name: "부패의 성배",
    emoji: "🏆",
    rank: "legendary",
    type: "trap",
    form: "floor",
    element: "poison",
    damageType: "melee",
    requires: [
      { form: "floor", element: "poison" },
      { form: "floor", element: "dark" },
    ],
    counters: "cleric",
    disarmable: false,
    atk: 0,
    triggerMode: "continuous",
    cooldown: 0,
    area: { kind: "square", size: 3 },
    targetPriority: "stepper",
    effects: [{ kind: "healInversion", area: { kind: "square", size: 3 }, ratio: 1.0 }],
    description: "성직자 카운터. 3x3 안의 모든 회복 효과를 100% 피해로 반전시킨다. (직접 피해 0)",
  },
  {
    id: "steel_titan",
    name: "강철 타이탄",
    emoji: "🦾",
    rank: "legendary",
    type: "monster",
    form: "ground",
    element: "physical",
    damageType: "melee",
    requires: [
      { form: "ground", element: "physical" },
      { form: "ground", element: "physical" },
    ],
    counters: "paladin",
    disarmable: false,
    hp: 750,
    atk: 42,
    attackInterval: 1.8,
    range: 1,
    undead: false,
    undeadLocked: true,
    targetPriority: "front",
    damageReduction: { holy: 0.5 },
    effects: [{ kind: "damageReflect", ratio: 0.35 }],
    description:
      "성기사 카운터. 비언데드로 고정된 탱커. 신성 피해 50% 경감, 받은 피해의 35%를 반사한다.",
  },
  {
    id: "clockwork_reaper_statue",
    name: "태엽 사신상",
    emoji: "⚙️",
    rank: "legendary",
    type: "trap",
    form: "wall",
    element: "physical",
    damageType: "ranged",
    requires: [
      { form: "wall", element: "physical" },
      { form: "ambush", element: "lightning" },
    ],
    counters: "rogue",
    disarmable: false,
    atk: 48,
    triggerMode: "cooldown",
    cooldown: 2.0,
    area: { kind: "single" },
    targetPriority: "nearest",
    effects: [{ kind: "disarmShield", area: { kind: "square", size: 3 }, maxStar: 2 }],
    description: "도적 카운터. 주변 3x3의 하위 함정에 해제 불가 보호막을 두르고, 단일 대상에 48 사격을 가한다.",
  },
  {
    id: "dimension_mirror",
    name: "차원 왜곡 거울",
    emoji: "🪞",
    rank: "legendary",
    type: "trap",
    form: "decoy",
    element: "dark",
    damageType: "melee",
    requires: [
      { form: "decoy", element: "any" },
      { form: "ambush", element: "dark" },
    ],
    counters: "pathfinder",
    disarmable: false,
    atk: 0,
    triggerMode: "once",
    cooldown: null,
    area: { kind: "single" },
    targetPriority: "stepper",
    effects: [{ kind: "partyWarp", destination: "farthestDecoy" }],
    description: "패스파인더 카운터. 밟은 파티 전체를 가장 먼 미끼 앞으로 강제 워프시킨다. (1회용)",
  },
];

export const LEGENDARY_BY_ID: Record<string, LegendaryDef> = Object.fromEntries(
  LEGENDARIES.map((l) => [l.id, l]),
);
