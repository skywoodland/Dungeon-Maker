/**
 * 던전 제작자 디펜스 — 전체 타입 정의
 *
 * 수치 단위 규칙
 * - 시간(duration, cooldown, attackInterval): 초
 * - 비율(amount, ratio, maxHpPercent 등): 0~1 소수 (0.25 = 25%)
 * - 거리(range, radius, length): 타일 수
 */

/* ------------------------------------------------------------------ */
/* 재료                                                                */
/* ------------------------------------------------------------------ */

export type ElementMaterialId = "fire" | "water" | "lightning" | "poison" | "dark";
export type StructureMaterialId = "wood" | "stone" | "iron" | "rope" | "gear";
export type CreatureMaterialId = "bone" | "slime" | "wing" | "claw";
export type SpecialMaterialId = "mana" | "powder";

export type MaterialId =
  | ElementMaterialId
  | StructureMaterialId
  | CreatureMaterialId
  | SpecialMaterialId;

export type MaterialCategory = "element" | "structure" | "creature" | "special";

export interface MaterialDef {
  id: MaterialId;
  name: string;
  emoji: string;
  category: MaterialCategory;
  /** 통합된 개념 설명 (예: 나무 = 상자 통합) */
  description: string;
  /** 60개 1차 레시피에서의 등장 횟수에 비례한 랜덤 지급 가중치 */
  weight: number;
}

/* ------------------------------------------------------------------ */
/* 공통 전투 속성                                                       */
/* ------------------------------------------------------------------ */

/** 유닛 속성 (원소 5종 + 물리) */
export type Element = "fire" | "water" | "lightning" | "poison" | "dark" | "physical";

/** 피해 전달 방식 — 모험가의 근·원 받피 배율과 매칭된다 */
export type DamageType = "melee" | "ranged";

/** 피해 성질 — 몬스터 경감 / 오벨리스크 반사 판정에 쓰인다 */
export type DamageNature = "physical" | "magic" | "holy";

export type UnitType = "trap" | "monster";
export type TrapForm = "floor" | "wall" | "ambush" | "decoy";
export type MonsterForm = "ground" | "air";
export type UnitForm = TrapForm | MonsterForm;

/** 1: 1차 조합 / 2: 속성 모듈 이식 또는 특수 변이체 / 3: 추후 확장 */
export type Star = 1 | 2 | 3;
export type UnitRank = Star | "legendary";

/** 공격 / 효과 범위 */
export type AreaShape =
  | { kind: "single" }
  /** size x size 정사각형 (1 = 자기 타일) */
  | { kind: "square"; size: number }
  /** 직선 관통. splashRadius 가 있으면 끝점(또는 첫 피격점)에서 폭발 */
  | { kind: "line"; length: number; splashRadius?: number }
  /** 전방 부채꼴 */
  | { kind: "cone"; length: number }
  /** 반경 원형 */
  | { kind: "radius"; radius: number }
  /** 진행 방향에 수직인 가로 줄 */
  | { kind: "row"; width: number };

/** 공격 대상 우선순위 */
export type TargetPriority =
  | "stepper" // 해당 타일을 밟은 대상
  | "nearest"
  | "front" // 전열 우선
  | "back" // 후열 우선
  | "backRanged" // 후열 원거리 딜러 우선
  | "ranged" // 원거리 공격자 우선
  | "farthest"; // 가장 멀리 있는 대상

/** 함정 발동 방식 */
export type TriggerMode =
  | "cooldown" // 쿨다운마다 재발동
  | "continuous" // 상시 (cd 0) — 범위 내 대상에게 1초 간격 틱 피해
  | "once"; // 1회용

/* ------------------------------------------------------------------ */
/* 효과                                                                */
/* ------------------------------------------------------------------ */

export type UnitEffect =
  /** 화상: dps 고정 피해 또는 maxHpPercent(초당 최대체력 비율) */
  | { kind: "burn"; duration: number; dps?: number; maxHpPercent?: number; ignoreDefense?: boolean }
  /** 경직 / 기절 */
  | { kind: "stun"; duration: number }
  /** 중독: 기본적으로 방어 무시 도트 */
  | { kind: "poison"; duration: number; dps: number; ignoreDefense: boolean; healReduction?: number }
  /** 받는 피해 증가 (취약/저주) */
  | { kind: "vulnerable"; duration: number; amount: number }
  /** 둔화: 이동속도(및 공격속도) 감소 */
  | { kind: "slow"; duration: number; moveSpeed: number; attackSpeed?: number }
  /** 속박: everyNthHit 이 있으면 N타마다 발동 */
  | { kind: "root"; duration: number; everyNthHit?: number }
  | { kind: "knockback"; tiles: number }
  /** 방어력 감소 */
  | { kind: "armorBreak"; duration: number; amount: number }
  /** 치유 감소 */
  | { kind: "healReduction"; duration: number; amount: number }
  /** 공격속도 감소 오라 / 디버프 */
  | { kind: "attackSpeedDown"; amount: number; target: "backRow" | "target"; duration?: number }
  /** 연쇄 공격 */
  | { kind: "chain"; targets: number; radius: number; damageRatio: number }
  /** 다연발: atk 를 hits 회로 나누어 타격 */
  | { kind: "multiHit"; hits: number }
  /** 흡혈 */
  | { kind: "lifesteal"; ratio: number }
  /** 초당 체력 재생 */
  | { kind: "regen"; hpPerSecond: number }
  /** 근접 피격 시 공격자에게 반격 피해 */
  | { kind: "counterShock"; damage: number; element: Element; stunDuration?: number }
  /** 받은 피해의 일정 비율 반사 */
  | { kind: "damageReflect"; ratio: number }
  /** 사망 시 폭발 / 장판 */
  | {
      kind: "deathBurst";
      area: AreaShape;
      damage: number;
      element: Element;
      lingering?: { duration: number; dps: number };
    }
  /** 자폭 (1회용 몬스터) */
  | { kind: "selfDestruct"; area: AreaShape; targetPriority: TargetPriority }
  /** 미끼 유인: 시야 내 모험가를 끌어당기고 delay 초 지연 */
  | { kind: "lure"; sightRange: number; delay: number }
  /** 근접 기습: 첫 공격 피해 배율 */
  | { kind: "ambushStrike"; triggerRange: number; damageMultiplier: number }
  /** 지정 대상 뒤로 순간이동 후 강타 */
  | { kind: "teleportStrike"; uses: number; target: TargetPriority }
  /** 범위 내 마법 공격 시전자에게 고정 반사 피해 */
  | { kind: "magicReflect"; radius: number; damage: number }
  /** 범위 내 회복을 피해로 반전 */
  | { kind: "healInversion"; area: AreaShape; ratio: number }
  /** 주변 하위 함정 해제 불가 보호막 */
  | { kind: "disarmShield"; area: AreaShape; maxStar: Star }
  /** 파티 전체를 가장 먼 미끼 앞으로 워프 */
  | { kind: "partyWarp"; destination: "farthestDecoy" }
  /** 스탯 배율 (모듈 [강화] 등) */
  | { kind: "statBoost"; hpMultiplier: number; atkMultiplier: number };

/** 받는 피해 경감률 (0.6 = 60% 경감) */
export interface DamageReduction {
  all?: number;
  physical?: number;
  magic?: number;
  holy?: number;
}

/* ------------------------------------------------------------------ */
/* 1차 조합 유닛 (★1)                                                  */
/* ------------------------------------------------------------------ */

interface BaseUnitDef {
  id: string;
  /** 레시피 도감 번호 (1~60) */
  no: number;
  name: string;
  emoji: string;
  star: 1;
  ingredients: readonly [MaterialId, MaterialId];
  element: Element;
  damageType: DamageType;
  atk: number;
  targetPriority: TargetPriority;
  effects: UnitEffect[];
  description: string;
}

export interface TrapDef extends BaseUnitDef {
  type: "trap";
  form: TrapForm;
  triggerMode: TriggerMode;
  /** 쿨다운(초). continuous = 0, once = null */
  cooldown: number | null;
  area: AreaShape;
}

export interface MonsterDef extends BaseUnitDef {
  type: "monster";
  form: MonsterForm;
  hp: number;
  /** aspd — 공격 간격(초). 1회용 자폭 유닛은 null */
  attackInterval: number | null;
  range: number;
  undead: boolean;
  oneShot?: boolean;
  /** 이동 불가 (포탑) */
  immobile?: boolean;
  damageReduction?: DamageReduction;
}

export type RecipeDef = TrapDef | MonsterDef;

/* ------------------------------------------------------------------ */
/* ★2 — 속성 모듈 / 특수 변이체                                         */
/* ------------------------------------------------------------------ */

export interface ElementModuleDef {
  element: Element;
  /** 접두사, 예: "작열" → [작열] 화염 장판, 중첩 시 [극·작열] */
  tag: string;
  emoji: string;
  effects: UnitEffect[];
  description: string;
  /** 몬스터에 이식 시 언데드화 여부 (true: 언데드로, false: 비언데드 유지, undefined: 변화 없음) */
  setsUndead?: boolean;
}

export interface ModuleStackRule {
  /** 같은 속성 중첩 시 접두사 앞에 붙는 글자 */
  prefix: string;
  /** 효과 배율 */
  effectMultiplier: number;
}

/** 조합 요구 조건: element 는 ★2 유닛에 이식된 모듈 속성 ('any' = 무관) */
export interface UnitRequirement {
  form: UnitForm;
  element: Element | "any";
}

export interface MutantDef {
  id: string;
  name: string;
  emoji: string;
  star: 2;
  type: "monster";
  form: MonsterForm;
  element: Element;
  damageType: DamageType;
  /** 베이스 ★1 레시피 id + 추가 재료 조건 */
  base: string;
  partner: { star: 1; element: Element };
  hp: number;
  atk: number;
  attackInterval: number;
  range: number;
  undead: boolean;
  targetPriority: TargetPriority;
  effects: UnitEffect[];
  description: string;
}

/* ------------------------------------------------------------------ */
/* 전설                                                                */
/* ------------------------------------------------------------------ */

interface BaseLegendaryDef {
  id: string;
  name: string;
  emoji: string;
  rank: "legendary";
  element: Element;
  damageType: DamageType;
  requires: readonly [UnitRequirement, UnitRequirement];
  counters: AdventurerClass;
  /** 도적 해제 불가 */
  disarmable: false;
  atk: number;
  targetPriority: TargetPriority;
  effects: UnitEffect[];
  description: string;
}

export interface LegendaryTrapDef extends BaseLegendaryDef {
  type: "trap";
  form: TrapForm;
  triggerMode: TriggerMode;
  cooldown: number | null;
  area: AreaShape;
}

export interface LegendaryMonsterDef extends BaseLegendaryDef {
  type: "monster";
  form: MonsterForm;
  hp: number;
  attackInterval: number;
  range: number;
  undead: boolean;
  /** 모듈 이식 등으로 언데드 여부가 바뀌지 않음 */
  undeadLocked?: boolean;
  damageReduction?: DamageReduction;
}

export type LegendaryDef = LegendaryTrapDef | LegendaryMonsterDef;

/* ------------------------------------------------------------------ */
/* 모험가                                                              */
/* ------------------------------------------------------------------ */

export type AdventurerClass =
  | "warrior"
  | "paladin"
  | "archer"
  | "mage"
  | "cleric"
  | "rogue"
  | "pathfinder";

export type PartyRow = "front" | "back";

export interface AdventurerDef {
  id: AdventurerClass;
  name: string;
  emoji: string;
  row: PartyRow;
  hp: number;
  atk: number;
  /** aspd — 공격 간격(초). 공격하지 않는 직업은 null */
  attackInterval: number | null;
  range: number;
  damageType: DamageType;
  attackNature: DamageNature | null;
  /** 받는 피해 배율 */
  damageTaken: { melee: number; ranged: number };
  /** 언데드 대상 피해 배율 */
  vsUndead?: { multiplier: number; withLivingCleric?: number };
  heal?: { amount: number; cooldown: number; maxCasts: number };
  /** 파티 아군의 언데드 대상 공격력 버프 */
  allyUndeadDamageBonus?: number;
  disarm?: {
    detectRange: number;
    /** 별 등급별 해제 시간(초). 없는 등급/전설은 해제 불가 */
    timeByStar: Partial<Record<Star, number>>;
  };
  ignoresDecoys?: boolean;
  ignoresFakeRooms?: boolean;
  shortestPath?: boolean;
  description: string;
}

/* ------------------------------------------------------------------ */
/* 스테이지                                                            */
/* ------------------------------------------------------------------ */

/**
 * 맵 타일 문자
 * - '#': 벽 (통행/바닥 배치 불가, 인접 복도에 벽면 함정 설치 가능)
 * - '.': 복도 (통행 가능, 바닥·매복 함정 / 몬스터 배치 가능)
 * - 'E': 침입구 (모험가 시작점)
 * - 'T': 던전 코어 (모험가 목표 지점)
 * - 'f': 페이크 룸 (막다른 가짜 방 — 미끼 유인 장소, 패스파인더는 무시)
 */
export type TileChar = "#" | "." | "E" | "T" | "f";

export interface StageDef {
  stage: number;
  name: string;
  description: string;
  width: number;
  height: number;
  /** height 개의 문자열, 각 길이 width */
  layout: readonly string[];
  slots: { trap: number; monster: number };
  /** 스테이지 시작 시 지급되는 기본 재료 수 */
  materialCount: number;
  /** 침입 순서대로의 파티 구성 */
  party: readonly AdventurerClass[];
  tips?: string[];
}
