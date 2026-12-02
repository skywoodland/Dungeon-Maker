import type { AdventurerClass, AdventurerDef } from "../types/game";

/** 스테이지당 HP/ATK 증가율 (1단계 기준 선형 +14%) */
export const ADVENTURER_STAGE_SCALING = 0.14;

/** 모험가 7종 — 1단계 기준 스펙 */
export const ADVENTURERS: Record<AdventurerClass, AdventurerDef> = {
  warrior: {
    id: "warrior",
    name: "전사",
    emoji: "🛡️",
    row: "front",
    hp: 300,
    atk: 24,
    attackInterval: 1.2,
    range: 1,
    damageType: "melee",
    attackNature: "physical",
    damageTaken: { melee: 0.7, ranged: 0.7 },
    description: "두꺼운 갑옷의 전열 탱커. 근·원거리 피해를 30% 덜 받는다.",
  },
  paladin: {
    id: "paladin",
    name: "성기사",
    emoji: "✝️",
    row: "front",
    hp: 280,
    atk: 24,
    attackInterval: 1.2,
    range: 1,
    damageType: "melee",
    attackNature: "holy",
    damageTaken: { melee: 0.7, ranged: 0.7 },
    vsUndead: { multiplier: 2.0, withLivingCleric: 2.4 },
    description:
      "신성한 검으로 언데드에게 2배 피해. 성직자가 살아 있으면 2.4배로 증가한다. 근·원 받피 0.7배.",
  },
  archer: {
    id: "archer",
    name: "궁수",
    emoji: "🏹",
    row: "back",
    hp: 110,
    atk: 22,
    attackInterval: 1.1,
    range: 3,
    damageType: "ranged",
    attackNature: "physical",
    damageTaken: { melee: 2.0, ranged: 1.0 },
    description: "후열 원거리 딜러. 근접 피해를 2배로 받는다.",
  },
  mage: {
    id: "mage",
    name: "마법사",
    emoji: "🧙",
    row: "back",
    hp: 90,
    atk: 34,
    attackInterval: 1.5,
    range: 3,
    damageType: "ranged",
    attackNature: "magic",
    damageTaken: { melee: 2.0, ranged: 2.0 },
    description: "강력한 마법 딜러. 모든 피해를 2배로 받는다.",
  },
  cleric: {
    id: "cleric",
    name: "성직자",
    emoji: "🙏",
    row: "back",
    hp: 105,
    atk: 0,
    attackInterval: null,
    range: 3,
    damageType: "ranged",
    attackNature: null,
    damageTaken: { melee: 2.0, ranged: 2.0 },
    heal: { amount: 28, cooldown: 2.5, maxCasts: 7 },
    allyUndeadDamageBonus: 0.2,
    description:
      "2.5초마다 28 회복 (마나 제한 최대 7회). 아군의 언데드 대상 공격력 +20%. 모든 피해 2배.",
  },
  rogue: {
    id: "rogue",
    name: "도적",
    emoji: "🗡️",
    row: "front",
    hp: 140,
    atk: 12,
    attackInterval: 1.0,
    range: 1,
    damageType: "melee",
    attackNature: "physical",
    damageTaken: { melee: 1.0, ranged: 1.0 },
    disarm: {
      detectRange: 1,
      timeByStar: { 1: 1.5, 2: 3 },
    },
    description: "앞 1칸 함정을 먼저 감지해 ★1은 1.5초, ★2는 3초 만에 해제한다. ★3·전설은 해제 불가.",
  },
  pathfinder: {
    id: "pathfinder",
    name: "패스파인더",
    emoji: "🧭",
    row: "back",
    hp: 135,
    atk: 15,
    attackInterval: 1.1,
    range: 2,
    damageType: "ranged",
    attackNature: "physical",
    damageTaken: { melee: 1.0, ranged: 1.0 },
    ignoresDecoys: true,
    ignoresFakeRooms: true,
    shortestPath: true,
    description: "미끼와 페이크 룸을 완전히 무시하고 최단 거리로 파티를 이끈다.",
  },
};

export const ADVENTURER_LIST: AdventurerDef[] = Object.values(ADVENTURERS);

/** 스테이지 배율: 1단계 1.0, 이후 단계마다 +14% */
export function getStageMultiplier(stage: number): number {
  return 1 + ADVENTURER_STAGE_SCALING * (Math.max(1, stage) - 1);
}

/** 스테이지 스케일링이 적용된 모험가 스펙 */
export function getScaledAdventurer(id: AdventurerClass, stage: number): AdventurerDef {
  const base = ADVENTURERS[id];
  const mult = getStageMultiplier(stage);
  return {
    ...base,
    hp: Math.round(base.hp * mult),
    atk: Math.round(base.atk * mult),
  };
}
