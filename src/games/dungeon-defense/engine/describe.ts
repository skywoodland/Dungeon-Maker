import type { AreaShape, Element, TargetPriority, UnitEffect, UnitForm } from "../types/game";

/**
 * 유닛 / 효과 → 사람이 읽는 한국어 문장 변환기
 * 융합 엔진의 동적 설명과 UI 도감에서 공용으로 사용한다.
 */

export const ELEMENT_LABEL: Record<Element, string> = {
  fire: "화염",
  water: "물",
  lightning: "번개",
  poison: "독",
  dark: "어둠",
  physical: "물리",
};

export const ELEMENT_EMOJI: Record<Element, string> = {
  fire: "🔥",
  water: "💧",
  lightning: "⚡",
  poison: "☠️",
  dark: "🌑",
  physical: "💪",
};

export const FORM_LABEL: Record<UnitForm, string> = {
  floor: "바닥 함정",
  wall: "벽면 함정",
  ambush: "매복 함정",
  decoy: "미끼",
  ground: "지상 몬스터",
  air: "공중 몬스터",
};

export const TARGET_LABEL: Record<TargetPriority, string> = {
  stepper: "밟은 대상",
  nearest: "가장 가까운 적",
  front: "전열 우선",
  back: "후열 우선",
  backRanged: "후열 원거리 우선",
  ranged: "원거리 공격자 우선",
  farthest: "가장 먼 적",
};

const pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
const num = (v: number) => `${Math.round(v * 10) / 10}`;

export function describeArea(area: AreaShape): string {
  switch (area.kind) {
    case "single":
      return "단일";
    case "square":
      return area.size === 1 ? "1칸" : `${area.size}x${area.size}`;
    case "line":
      return `직선 ${area.length}칸${area.splashRadius ? ` + 반경 ${area.splashRadius} 폭발` : ""}`;
    case "cone":
      return `부채꼴 ${area.length}칸`;
    case "radius":
      return `반경 ${area.radius}`;
    case "row":
      return `가로 ${area.width}칸`;
  }
}

export function describeEffect(e: UnitEffect): string {
  switch (e.kind) {
    case "burn":
      return `화상 ${num(e.duration)}초 (${
        e.maxHpPercent !== undefined ? `초당 최대체력 ${pct(e.maxHpPercent)}` : `초당 ${num(e.dps ?? 0)}`
      }${e.ignoreDefense ? ", 방어 무시" : ""})`;
    case "stun":
      return `경직 ${num(e.duration)}초`;
    case "poison":
      return `중독 ${num(e.duration)}초 (초당 ${num(e.dps)}${e.ignoreDefense ? ", 방어 무시" : ""}${
        e.healReduction ? `, 치유 감소 ${pct(e.healReduction)}` : ""
      })`;
    case "vulnerable":
      return `받는 피해 +${pct(e.amount)} (${num(e.duration)}초)`;
    case "slow":
      return `둔화 ${num(e.duration)}초 (이속 -${pct(e.moveSpeed)}${
        e.attackSpeed ? `, 공속 -${pct(e.attackSpeed)}` : ""
      })`;
    case "root":
      return `속박 ${num(e.duration)}초${e.everyNthHit ? ` (${e.everyNthHit}타마다)` : ""}`;
    case "knockback":
      return `넉백 ${e.tiles}칸`;
    case "armorBreak":
      return `방어력 -${pct(e.amount)} (${num(e.duration)}초)`;
    case "healReduction":
      return `치유 감소 ${pct(e.amount)} (${num(e.duration)}초)`;
    case "attackSpeedDown":
      return `${e.target === "backRow" ? "후열" : "대상"} 공속 -${pct(e.amount)}`;
    case "chain":
      return `연쇄 ${e.targets}명 (반경 ${e.radius}, ${pct(e.damageRatio)} 피해)`;
    case "multiHit":
      return `${e.hits}연타`;
    case "lifesteal":
      return `흡혈 ${pct(e.ratio)}`;
    case "regen":
      return `초당 ${num(e.hpPerSecond)} 재생`;
    case "counterShock":
      return `근접 피격 시 반격 ${num(e.damage)}${e.stunDuration ? ` + 경직 ${num(e.stunDuration)}초` : ""}`;
    case "damageReflect":
      return `받은 피해 ${pct(e.ratio)} 반사`;
    case "deathBurst":
      return `사망 시 ${describeArea(e.area)} 폭발 ${num(e.damage)}${
        e.lingering ? ` + ${num(e.lingering.duration)}초 장판(초당 ${num(e.lingering.dps)})` : ""
      }`;
    case "selfDestruct":
      return `${describeArea(e.area)} 자폭 (${TARGET_LABEL[e.targetPriority]})`;
    case "lure":
      return `시야 ${e.sightRange}칸 유인${e.delay ? ` + ${num(e.delay)}초 지연` : ""}`;
    case "ambushStrike":
      return `${e.triggerRange}칸 접근 시 기습 ×${num(e.damageMultiplier)}`;
    case "teleportStrike":
      return `${TARGET_LABEL[e.target]} 뒤로 순간이동 강타 (${e.uses}회)`;
    case "magicReflect":
      return `반경 ${e.radius} 마법 시전자에게 ${num(e.damage)} 반사`;
    case "healInversion":
      return `${describeArea(e.area)} 회복 ${pct(e.ratio)} 피해 반전`;
    case "disarmShield":
      return `${describeArea(e.area)} ★${e.maxStar} 이하 함정 해제 불가 보호막`;
    case "partyWarp":
      return "파티 전체를 가장 먼 미끼 앞으로 워프";
    case "statBoost":
      return `HP +${pct(e.hpMultiplier - 1)}, ATK +${pct(e.atkMultiplier - 1)}`;
  }
}

export function describeEffects(effects: readonly UnitEffect[]): string {
  return effects.length ? effects.map(describeEffect).join(" · ") : "추가 효과 없음";
}
