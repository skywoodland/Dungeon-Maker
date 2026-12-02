import type {
  AdventurerClass,
  AreaShape,
  DamageType,
  Element,
  LegendaryDef,
  MaterialId,
  RecipeDef,
  TargetPriority,
  TriggerMode,
  UnitEffect,
  UnitForm,
  UnitRequirement,
  UnitType,
} from "../types/game";
import { MATERIALS, MATERIAL_BY_ID, rollMaterials } from "../data/materials";
import { RECIPES, RECIPE_BY_ID, findRecipe } from "../data/recipes";
import { ELEMENT_MODULES, LEGENDARIES, MIMIC, MODULE_STACK_RULE } from "../data/legendaries";
import { ADVENTURERS } from "../data/adventurers";
import { FORM_LABEL, describeEffects } from "./describe";

/* ================================================================== */
/* 타입                                                                */
/* ================================================================== */

/** 융합 등급: ★1 / ★2 / ★3 초융합 / ★3+ 각성체 / ★전설 */
export type UnitTier = 1 | 2 | 3 | "awakened" | "legendary";

export type UnitOrigin = "basic" | "fused" | "mutant" | "legendary";

/** 이식된 속성 모듈. stacked = 같은 속성 중첩 ([극·OO], 효과 1.5배) */
export interface AppliedModule {
  element: Element;
  stacked: boolean;
}

/** 플레이어가 보유한 유닛 인스턴스 (★1 ~ 전설 공통) */
export interface UnitInstance {
  uid: string;
  /** 원형 정의 id (레시피 / mimic / 전설 id) */
  defId: string;
  origin: UnitOrigin;
  tier: UnitTier;
  /** 접두사를 제외한 원형 이름 */
  baseName: string;
  /** 접두사가 붙은 최종 표시 이름 */
  name: string;
  emoji: string;
  type: UnitType;
  form: UnitForm;
  /** 원형 고유 속성 */
  element: Element;
  damageType: DamageType;
  modules: AppliedModule[];
  /** ★1 기준 환산 스탯 (등급 배율 적용 전). 함정은 baseHp = null */
  baseHp: number | null;
  baseAtk: number;
  /** 최종 스탯 */
  hp: number | null;
  atk: number;
  attackInterval: number | null;
  range: number | null;
  triggerMode: TriggerMode | null;
  cooldown: number | null;
  area: AreaShape | null;
  targetPriority: TargetPriority;
  undead: boolean | null;
  /** 함정: 도적 해제 가능 여부 / 몬스터: null (해당 없음) */
  disarmable: boolean | null;
  /** 도적 해제 시간(초). 해제 불가 / 몬스터는 null */
  disarmTime: number | null;
  /** 원형 고유 효과 */
  innateEffects: UnitEffect[];
  /** 이식된 속성 모듈 효과 (중첩 배율 반영) */
  moduleEffects: UnitEffect[];
  baseDescription: string;
  /** 자동 생성된 동적 설명 */
  description: string;
  /** 전설: 카운터 직업 */
  counters?: AdventurerClass;
  /** 특수 규칙 2: 폭발형 보물상자 */
  explosive?: boolean;
  /** 재료 이력 (도감/툴팁용) */
  lineage: string[];
}

export interface MaterialItem {
  uid: string;
  id: MaterialId;
}

export type FusionKind = "fusion" | "superFusion" | "awakening" | "legendary" | "mimic";

export type FusionResult =
  | { ok: true; kind: FusionKind; unit: UnitInstance; notes: string[] }
  | { ok: false; reason: string };

export type IdFactory = () => string;

let idSeq = 0;
/** 기본 id 생성기 — 이벤트 핸들러(클라이언트)에서만 호출할 것 */
export const defaultIdFactory: IdFactory = () =>
  `u${Date.now().toString(36)}${(idSeq++).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

/* ================================================================== */
/* 상수                                                                */
/* ================================================================== */

export interface TierRule {
  tier: UnitTier;
  label: string;
  short: string;
  hpMultiplier: number;
  atkMultiplier: number;
}

/** 등급별 배율 — 모두 원형 ★1 스탯 기준 */
export const TIER_RULES: Record<Exclude<UnitTier, "legendary">, TierRule> & {
  legendary: Omit<TierRule, "hpMultiplier" | "atkMultiplier">;
} = {
  1: { tier: 1, label: "★1 기본", short: "★1", hpMultiplier: 1, atkMultiplier: 1 },
  2: { tier: 2, label: "★2 융합", short: "★2", hpMultiplier: 1.6, atkMultiplier: 1.5 },
  3: { tier: 3, label: "★3 초융합", short: "★3", hpMultiplier: 2.4, atkMultiplier: 2.2 },
  awakened: { tier: "awakened", label: "★3+ 각성체", short: "★3+", hpMultiplier: 2.9, atkMultiplier: 2.7 },
  legendary: { tier: "legendary", label: "★전설", short: "★전설" },
};

export function tierLabel(tier: UnitTier): string {
  return TIER_RULES[tier].label;
}

export function tierShort(tier: UnitTier): string {
  return TIER_RULES[tier].short;
}

/** 도적 해제 시간: ★1 1.5초 / ★2 3.0초 / 그 이상 해제 불가 */
const ROGUE_DISARM = ADVENTURERS.rogue.disarm?.timeByStar ?? {};
export const DISARM_TIME: Partial<Record<UnitTier, number>> = {
  1: ROGUE_DISARM[1] ?? 1.5,
  2: ROGUE_DISARM[2] ?? 3.0,
};

/** 특수 규칙 */
export const FAKE_CHEST_ID = "fake_chest";
export const EXPLOSIVE_CHEST_ATK = 45;
export const EXPLOSIVE_ELEMENTS: readonly Element[] = ["fire", "poison", "lightning", "physical"];

export const EXCHANGE_RATE = 2;

/* ================================================================== */
/* 재료                                                                */
/* ================================================================== */

/** 특정 재료와 1차 조합이 가능한 짝 재료 목록 */
const PARTNERS: Record<MaterialId, Set<MaterialId>> = Object.fromEntries(
  MATERIALS.map((m) => [m.id, new Set<MaterialId>()]),
) as Record<MaterialId, Set<MaterialId>>;
for (const r of RECIPES) {
  const [a, b] = r.ingredients;
  PARTNERS[a].add(b);
  PARTNERS[b].add(a);
}

export function getCompatiblePartners(id: MaterialId): ReadonlySet<MaterialId> {
  return PARTNERS[id];
}

export function canFuseMaterials(a: MaterialId, b: MaterialId): boolean {
  return PARTNERS[a].has(b);
}

/** 재료 가방에서 만들 수 있는 서로 겹치지 않는 1차 조합 쌍의 최대 개수 */
export function countFusablePairs(materials: readonly MaterialId[]): number {
  const ids = MATERIALS.map((m) => m.id);
  const counts = ids.map((id) => materials.filter((m) => m === id).length);
  const memo = new Map<string, number>();

  const solve = (c: number[]): number => {
    const first = c.findIndex((n) => n > 0);
    if (first < 0) return 0;
    const key = c.join(",");
    const cached = memo.get(key);
    if (cached !== undefined) return cached;

    // 1) 첫 재료를 쓰지 않고 버린다
    c[first]--;
    let best = solve(c);
    // 2) 첫 재료를 가능한 짝과 묶는다
    for (let j = first + 1; j < ids.length; j++) {
      if (c[j] > 0 && PARTNERS[ids[first]].has(ids[j])) {
        c[j]--;
        best = Math.max(best, 1 + solve(c));
        c[j]++;
      }
    }
    c[first]++;
    memo.set(key, best);
    return best;
  };

  return solve(counts);
}

function shuffle<T>(arr: T[], random: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 스테이지 시작 재료 지급
 * - 가중치 기반 랜덤
 * - 서로 겹치지 않는 유효 1차 조합 쌍이 최소 `minPairs`(기본 3) 개 이상 포함되도록 보장
 */
export function generateStageMaterials(
  count: number,
  random: () => number = Math.random,
  minPairs = 3,
): MaterialId[] {
  const required = Math.min(minPairs, Math.floor(count / 2));

  // 1차: 순수 가중치 랜덤. 이미 조건을 만족하면 그대로 사용
  const rolled = rollMaterials(count, random);
  if (countFusablePairs(rolled) >= required) return rolled;

  // 2차: 레시피 쌍을 가중치(재료 가중치의 곱)로 뽑아 시드로 심고, 나머지를 랜덤으로 채운다
  const seeded: MaterialId[] = [];
  const pool = [...RECIPES];
  for (let i = 0; i < required && pool.length; i++) {
    const weights = pool.map(
      (r) => MATERIAL_BY_ID[r.ingredients[0]].weight * MATERIAL_BY_ID[r.ingredients[1]].weight,
    );
    let roll = random() * weights.reduce((s, w) => s + w, 0);
    let idx = pool.length - 1;
    for (let k = 0; k < pool.length; k++) {
      roll -= weights[k];
      if (roll < 0) {
        idx = k;
        break;
      }
    }
    const [picked] = pool.splice(idx, 1);
    seeded.push(picked.ingredients[0], picked.ingredients[1]);
  }
  return shuffle([...seeded, ...rollMaterials(count - seeded.length, random)], random);
}

/** 재료 아이템 목록으로 변환 */
export function toMaterialItems(ids: readonly MaterialId[], makeId: (index: number) => string): MaterialItem[] {
  return ids.map((id, i) => ({ uid: makeId(i), id }));
}

/**
 * 재료 2:1 교환 — 안 쓰는 재료 2개를 원하는 재료 1개로 바꾼다.
 * 실패 시 null
 */
export function exchangeMaterials(
  bag: readonly MaterialItem[],
  give: readonly string[],
  want: MaterialId,
  makeId: IdFactory = defaultIdFactory,
): MaterialItem[] | null {
  const uniq = new Set(give);
  if (uniq.size !== EXCHANGE_RATE) return null;
  if (![...uniq].every((uid) => bag.some((m) => m.uid === uid))) return null;
  return [...bag.filter((m) => !uniq.has(m.uid)), { uid: makeId(), id: want }];
}

/* ================================================================== */
/* 인스턴스 생성 / 재계산                                               */
/* ================================================================== */

function scaleEffect(e: UnitEffect, m: number): UnitEffect {
  switch (e.kind) {
    case "burn":
      return {
        ...e,
        dps: e.dps !== undefined ? e.dps * m : undefined,
        maxHpPercent: e.maxHpPercent !== undefined ? e.maxHpPercent * m : undefined,
      };
    case "poison":
      return { ...e, dps: e.dps * m, healReduction: e.healReduction ? Math.min(0.9, e.healReduction * m) : undefined };
    case "vulnerable":
      return { ...e, amount: e.amount * m };
    case "slow":
      return {
        ...e,
        moveSpeed: Math.min(0.9, e.moveSpeed * m),
        attackSpeed: e.attackSpeed ? Math.min(0.9, e.attackSpeed * m) : undefined,
      };
    case "chain":
      return { ...e, damageRatio: e.damageRatio * m };
    case "stun":
      return { ...e, duration: e.duration * m };
    case "statBoost":
      return { ...e, hpMultiplier: 1 + (e.hpMultiplier - 1) * m, atkMultiplier: 1 + (e.atkMultiplier - 1) * m };
    default:
      return e;
  }
}

export function getModuleEffects(mod: AppliedModule): UnitEffect[] {
  const effects = ELEMENT_MODULES[mod.element].effects;
  return mod.stacked ? effects.map((e) => scaleEffect(e, MODULE_STACK_RULE.effectMultiplier)) : effects;
}

export function moduleTag(mod: AppliedModule): string {
  const tag = ELEMENT_MODULES[mod.element].tag;
  return mod.stacked ? `${MODULE_STACK_RULE.prefix}·${tag}` : tag;
}

function buildName(baseName: string, modules: readonly AppliedModule[]): string {
  if (!modules.length) return baseName;
  return `${modules.map((m) => `[${moduleTag(m)}]`).join("")} ${baseName}`;
}

function round(v: number): number {
  return Math.round(v);
}

/**
 * 등급·모듈 정보로 최종 스탯 / 이름 / 설명 / 해제 정보를 다시 계산한다.
 * 전설은 정의 스탯을 그대로 사용하므로 호출하지 않는다.
 */
function finalize(u: UnitInstance): UnitInstance {
  if (u.tier === "legendary") return u;
  const rule = TIER_RULES[u.tier];
  const moduleEffects = u.modules.flatMap(getModuleEffects);

  let hpBoost = 1;
  let atkBoost = 1;
  for (const e of moduleEffects) {
    if (e.kind === "statBoost") {
      hpBoost *= e.hpMultiplier;
      atkBoost *= e.atkMultiplier;
    }
  }

  let undead = u.undead;
  if (u.type === "monster" && u.origin !== "mutant") {
    for (const mod of u.modules) {
      if (ELEMENT_MODULES[mod.element].setsUndead) undead = true;
    }
  }

  const disarmable = u.type === "trap" ? DISARM_TIME[u.tier] !== undefined : null;
  const disarmTime = u.type === "trap" ? (DISARM_TIME[u.tier] ?? null) : null;

  const lines: string[] = [`${rule.label} ${FORM_LABEL[u.form]}.`, u.baseDescription];
  if (u.explosive) {
    lines.push(`💥 폭발 보물상자: 유인한 적을 기본 공격력 ${EXPLOSIVE_CHEST_ATK}의 폭발로 날려버린다.`);
  }
  for (const mod of u.modules) {
    const m = ELEMENT_MODULES[mod.element];
    lines.push(
      `${m.emoji} [${moduleTag(mod)}] 모듈${mod.stacked ? ` (중첩 ×${MODULE_STACK_RULE.effectMultiplier})` : ""}: ${describeEffects(
        getModuleEffects(mod),
      )}`,
    );
  }
  if (u.modules.length >= 2) lines.push("두 속성 모듈이 동시에 적용된다.");
  if (u.type === "trap") {
    lines.push(disarmTime !== null ? `도적 해제 ${disarmTime.toFixed(1)}초.` : "도적이 해제할 수 없다.");
  }

  return {
    ...u,
    name: buildName(u.baseName, u.modules),
    hp: u.baseHp === null ? null : round(u.baseHp * rule.hpMultiplier * hpBoost),
    atk: round(u.baseAtk * rule.atkMultiplier * atkBoost),
    undead,
    moduleEffects,
    disarmable,
    disarmTime,
    description: lines.join(" "),
  };
}

/** ★1 레시피 → 인스턴스 */
export function createBasicUnit(recipe: RecipeDef, makeId: IdFactory = defaultIdFactory): UnitInstance {
  const isMonster = recipe.type === "monster";
  return finalize({
    uid: makeId(),
    defId: recipe.id,
    origin: "basic",
    tier: 1,
    baseName: recipe.name,
    name: recipe.name,
    emoji: recipe.emoji,
    type: recipe.type,
    form: recipe.form,
    element: recipe.element,
    damageType: recipe.damageType,
    modules: [],
    baseHp: isMonster ? recipe.hp : null,
    baseAtk: recipe.atk,
    hp: null,
    atk: recipe.atk,
    attackInterval: isMonster ? recipe.attackInterval : null,
    range: isMonster ? recipe.range : null,
    triggerMode: isMonster ? null : recipe.triggerMode,
    cooldown: isMonster ? null : recipe.cooldown,
    area: isMonster ? null : recipe.area,
    targetPriority: recipe.targetPriority,
    undead: isMonster ? recipe.undead : null,
    disarmable: null,
    disarmTime: null,
    innateEffects: recipe.effects,
    moduleEffects: [],
    baseDescription: recipe.description,
    description: recipe.description,
    lineage: [recipe.name],
  });
}

function createMimic(base: UnitInstance, sub: UnitInstance, makeId: IdFactory): UnitInstance {
  const rule = TIER_RULES[2];
  return finalize({
    uid: makeId(),
    defId: MIMIC.id,
    origin: "mutant",
    tier: 2,
    baseName: MIMIC.name,
    name: MIMIC.name,
    emoji: MIMIC.emoji,
    type: "monster",
    form: MIMIC.form,
    element: MIMIC.element,
    damageType: MIMIC.damageType,
    modules: [],
    // ★2 확정 스탯을 ★1 환산값으로 저장 → 이후 ★3 배율 계산이 자연스럽게 이어진다
    baseHp: MIMIC.hp / rule.hpMultiplier,
    baseAtk: MIMIC.atk / rule.atkMultiplier,
    hp: MIMIC.hp,
    atk: MIMIC.atk,
    attackInterval: MIMIC.attackInterval,
    range: MIMIC.range,
    triggerMode: null,
    cooldown: null,
    area: null,
    targetPriority: MIMIC.targetPriority,
    undead: MIMIC.undead,
    disarmable: null,
    disarmTime: null,
    innateEffects: MIMIC.effects,
    moduleEffects: [],
    baseDescription: MIMIC.description,
    description: MIMIC.description,
    lineage: [...base.lineage, ...sub.lineage],
  });
}

export function createLegendaryUnit(
  def: LegendaryDef,
  lineage: string[],
  makeId: IdFactory = defaultIdFactory,
): UnitInstance {
  const isMonster = def.type === "monster";
  return {
    uid: makeId(),
    defId: def.id,
    origin: "legendary",
    tier: "legendary",
    baseName: def.name,
    name: def.name,
    emoji: def.emoji,
    type: def.type,
    form: def.form,
    element: def.element,
    damageType: def.damageType,
    modules: [],
    baseHp: isMonster ? def.hp : null,
    baseAtk: def.atk,
    hp: isMonster ? def.hp : null,
    atk: def.atk,
    attackInterval: isMonster ? def.attackInterval : null,
    range: isMonster ? def.range : null,
    triggerMode: isMonster ? null : def.triggerMode,
    cooldown: isMonster ? null : def.cooldown,
    area: isMonster ? null : def.area,
    targetPriority: def.targetPriority,
    undead: isMonster ? def.undead : null,
    disarmable: isMonster ? null : false,
    disarmTime: null,
    innateEffects: def.effects,
    moduleEffects: [],
    baseDescription: def.description,
    description: `★전설 ${FORM_LABEL[def.form]}. ${def.description} ${
      isMonster ? "" : "도적이 해제할 수 없다."
    }`.trim(),
    counters: def.counters,
    lineage,
  };
}

/* ================================================================== */
/* 1차 조합                                                            */
/* ================================================================== */

/** 기본 재료 2개(순서 무관) → ★1 인스턴스. 레시피가 없으면 null */
export function fuseBasicMaterials(
  matA: MaterialId,
  matB: MaterialId,
  makeId: IdFactory = defaultIdFactory,
): UnitInstance | null {
  const recipe = findRecipe(matA, matB);
  return recipe ? createBasicUnit(recipe, makeId) : null;
}

/* ================================================================== */
/* 방식 B 자동 융합                                                     */
/* ================================================================== */

/** 재료로 쓰였을 때 이식되는 대표 속성 (★1: 고유 속성 / ★2: 이식된 모듈 속성) */
export function primaryElement(u: UnitInstance): Element {
  return u.modules[0]?.element ?? u.element;
}

/** 전설 시그니처 판정용 태그 (형태 + 대표 속성) */
export function signatureOf(u: UnitInstance): UnitRequirement {
  return { form: u.form, element: primaryElement(u) };
}

function matchRequirement(req: UnitRequirement, tag: UnitRequirement): boolean {
  return req.form === tag.form && (req.element === "any" || req.element === tag.element);
}

/** ★2 두 개(순서 무관)의 시그니처가 일치하는 전설을 찾는다 */
export function findLegendary(a: UnitInstance, b: UnitInstance): LegendaryDef | null {
  if (a.tier !== 2 || b.tier !== 2) return null;
  const ta = signatureOf(a);
  const tb = signatureOf(b);
  return (
    LEGENDARIES.find(
      ({ requires: [r0, r1] }) =>
        (matchRequirement(r0, ta) && matchRequirement(r1, tb)) ||
        (matchRequirement(r0, tb) && matchRequirement(r1, ta)),
    ) ?? null
  );
}

/** 본체에 속성 모듈 하나를 이식할 때 중첩 여부 */
function isStacking(base: UnitInstance, element: Element): boolean {
  return base.element === element || base.modules.some((m) => m.element === element);
}

/**
 * 방식 B 자동 조립
 * - ★1 + ★1 → ★2 융합 (미믹 / 폭발 보물상자 특수 규칙 포함)
 * - ★2 + ★1 → ★3 초융합
 * - ★2 + ★2 → ★전설 (시그니처 일치) 또는 ★3+ 각성체
 *
 * 본체(baseUnit)의 형태·배치 규칙은 유지되고, 재료(subUnit)의 속성 모듈이 이식된다.
 * 순수 함수이므로 미리보기에도 그대로 사용할 수 있다.
 */
export function fuseUnits(
  baseUnit: UnitInstance,
  subUnit: UnitInstance,
  makeId: IdFactory = defaultIdFactory,
): FusionResult {
  if (baseUnit.uid === subUnit.uid) return { ok: false, reason: "같은 유닛끼리는 융합할 수 없습니다." };

  const bt = baseUnit.tier;
  const st = subUnit.tier;
  const lineage = [...baseUnit.lineage, ...subUnit.lineage];
  const notes: string[] = [];

  if (bt === "legendary" || st === "legendary") {
    return { ok: false, reason: "★전설 유닛은 더 이상 융합할 수 없습니다." };
  }
  if (bt === 3 || bt === "awakened" || st === 3 || st === "awakened") {
    return { ok: false, reason: "★3 / ★3+ 유닛은 최종 단계라 더 이상 융합할 수 없습니다." };
  }
  if (bt === 1 && st === 2) {
    return { ok: false, reason: "본체 슬롯에 등급이 더 높은 ★2 유닛을 올려 주세요. (슬롯 바꾸기)" };
  }

  /* ---------------- ★1 + ★1 → ★2 ---------------- */
  if (bt === 1 && st === 1) {
    const chestIsBase = baseUnit.defId === FAKE_CHEST_ID;
    const chestIsSub = subUnit.defId === FAKE_CHEST_ID;

    // 특수 규칙 1: 가짜 보물상자 + 어둠 ★1 → 미믹 (순서 무관)
    if ((chestIsBase && subUnit.element === "dark") || (chestIsSub && baseUnit.element === "dark")) {
      notes.push("특수 규칙: 가짜 보물상자 + 어둠 ★1 → ★2 특수 변이체 '미믹'");
      return { ok: true, kind: "mimic", unit: createMimic(baseUnit, subUnit, makeId), notes };
    }

    const element = subUnit.element;
    const stacked = isStacking(baseUnit, element);
    let next: UnitInstance = {
      ...baseUnit,
      uid: makeId(),
      origin: "fused",
      tier: 2,
      modules: [{ element, stacked }],
      lineage,
    };

    // 특수 규칙 2: 가짜 보물상자(ATK 0) + 화염/독/번개/물리 ★1 → 폭발 기본 공격력 45
    if (chestIsBase && baseUnit.baseAtk === 0 && EXPLOSIVE_ELEMENTS.includes(element)) {
      next = { ...next, baseAtk: EXPLOSIVE_CHEST_ATK, explosive: true, area: { kind: "square", size: 2 } };
      notes.push(`특수 규칙: 가짜 보물상자에 폭발 기본 공격력 ${EXPLOSIVE_CHEST_ATK} 부여 (2x2 폭발)`);
    }
    if (stacked) notes.push(`같은 속성 중첩 → [극·${ELEMENT_MODULES[element].tag}] 효과 1.5배`);
    return { ok: true, kind: "fusion", unit: finalize(next), notes };
  }

  /* ---------------- ★2 + ★1 → ★3 ---------------- */
  if (bt === 2 && st === 1) {
    const element = subUnit.element;
    const stacked = isStacking(baseUnit, element);
    const prev = baseUnit.modules[0];
    if (prev && !stacked) {
      notes.push(`속성 모듈 교체: [${moduleTag(prev)}] → [${ELEMENT_MODULES[element].tag}]`);
    }
    if (stacked) notes.push(`같은 속성 중첩 → [극·${ELEMENT_MODULES[element].tag}] 효과 1.5배`);
    notes.push("★3 이상은 도적이 해제할 수 없습니다.");
    const next: UnitInstance = {
      ...baseUnit,
      uid: makeId(),
      origin: baseUnit.origin === "mutant" ? "mutant" : "fused",
      tier: 3,
      modules: [{ element, stacked }],
      lineage,
    };
    return { ok: true, kind: "superFusion", unit: finalize(next), notes };
  }

  /* ---------------- ★2 + ★2 → 전설 / ★3+ ---------------- */
  const legend = findLegendary(baseUnit, subUnit);
  if (legend) {
    notes.push(`전설 시그니처 일치! → ★전설 '${legend.name}'`);
    return { ok: true, kind: "legendary", unit: createLegendaryUnit(legend, lineage, makeId), notes };
  }

  const a = primaryElement(baseUnit);
  const b = primaryElement(subUnit);
  const aStacked = baseUnit.modules[0]?.stacked ?? false;
  const bStacked = subUnit.modules[0]?.stacked ?? false;
  const modules: AppliedModule[] =
    a === b
      ? [{ element: a, stacked: true }]
      : [
          { element: a, stacked: aStacked },
          { element: b, stacked: bStacked || baseUnit.element === b },
        ];
  notes.push("전설 시그니처 불일치 → ★3+ 각성체");
  notes.push(a === b ? `같은 속성 중첩 → [극·${ELEMENT_MODULES[a].tag}]` : "두 속성 모듈 동시 적용");
  notes.push("★3+ 각성체는 도적이 해제할 수 없습니다.");
  const next: UnitInstance = {
    ...baseUnit,
    uid: makeId(),
    origin: baseUnit.origin === "mutant" ? "mutant" : "fused",
    tier: "awakened",
    modules,
    lineage,
  };
  return { ok: true, kind: "awakening", unit: finalize(next), notes };
}

/** 레시피 id 로 ★1 인스턴스 생성 (테스트 / 도감 미리보기용) */
export function createBasicUnitById(id: string, makeId: IdFactory = defaultIdFactory): UnitInstance | null {
  const recipe = RECIPE_BY_ID[id];
  return recipe ? createBasicUnit(recipe, makeId) : null;
}
