/**
 * 외형 상점 (SPEC §8.6) — 골드로 사는 순수 외형. 능력치는 전혀 바뀌지 않는다.
 * 매주(월요일) 진열이 바뀐다: 코어 1 · 처치 연출 1 · 몬스터/함정 외형 4. 산 외형은 언제든 장착.
 */

import type { MonsterId, TrapId } from "../types/game";
import { MONSTERS, TRAPS } from "./balance";
import { weekKey } from "./modes";

export type CosmeticKind = "CORE" | "DEATH" | "MONSTER" | "TRAP";
export type DeathStyle = "SOULS" | "COINS" | "FLAMES" | "FROST";

export interface CoreColors {
  hi: string;
  mid: string;
  lo: string;
  /** 빛 "r,g,b" */
  glow: string;
}

export interface CosmeticDef {
  id: string;
  kind: CosmeticKind;
  name: string;
  desc: string;
  price: number;
  /** 장착 칸 — "core" · "death" · "m:<몬스터>" · "t:<함정>" */
  slot: string;
  /** 몬스터 · 함정 외형: 색조 (CSS 색) */
  recolor?: string;
  core?: CoreColors;
  death?: DeathStyle;
}

export const DEFAULT_CORE: CoreColors = { hi: "#f3e8ff", mid: "#a78bfa", lo: "#5b21b6", glow: "167,139,250" };

const CORES: CosmeticDef[] = [
  { id: "core-gold", kind: "CORE", name: "황금 성배의 심장", desc: "탐욕스러운 금빛 수정", price: 5200, slot: "core", core: { hi: "#fffbeb", mid: "#fbbf24", lo: "#92400e", glow: "251,191,36" } },
  { id: "core-emerald", kind: "CORE", name: "세계수의 씨앗", desc: "숲의 숨결을 품은 녹옥", price: 4600, slot: "core", core: { hi: "#ecfdf5", mid: "#34d399", lo: "#065f46", glow: "52,211,153" } },
  { id: "core-abyss", kind: "CORE", name: "심연의 눈", desc: "바닥 없는 푸른 어둠", price: 5800, slot: "core", core: { hi: "#ecfeff", mid: "#22d3ee", lo: "#164e63", glow: "34,211,238" } },
  { id: "core-blood", kind: "CORE", name: "혈석", desc: "뛰는 심장처럼 맥동하는 붉은 돌", price: 6400, slot: "core", core: { hi: "#ffe4e6", mid: "#e11d48", lo: "#4c0519", glow: "225,29,72" } },
];

const DEATHS: CosmeticDef[] = [
  { id: "death-souls", kind: "DEATH", name: "영혼 흡수", desc: "쓰러진 모험가의 영혼이 코어로 빨려 든다", price: 3600, slot: "death", death: "SOULS" },
  { id: "death-coins", kind: "DEATH", name: "금화 폭죽", desc: "처치할 때마다 금화가 튄다", price: 3200, slot: "death", death: "COINS" },
  { id: "death-flames", kind: "DEATH", name: "지옥불", desc: "검은 불꽃으로 타오르며 사라진다", price: 4000, slot: "death", death: "FLAMES" },
  { id: "death-frost", kind: "DEATH", name: "서리 파편", desc: "얼어붙어 산산이 부서진다", price: 3800, slot: "death", death: "FROST" },
];

const MONSTER_SKINS: Partial<Record<MonsterId, [string, string, string]>> = {
  goblin: ["독안개 고블린", "#4ade80", "늪지 독에 절은 피부"],
  "mud-golem": ["흑요석 골렘", "#475569", "화산 유리로 굳은 몸"],
  "skeleton-mage": ["망령 술사", "#22d3ee", "푸른 귀화를 두른 해골"],
  bat: ["핏빛 박쥐 떼", "#dc2626", "피에 굶주린 붉은 날개"],
  spider: ["수정 거미", "#c084fc", "광맥을 먹고 자란 보랏빛 껍질"],
  troll: ["서리 트롤", "#7dd3fc", "만년설 동굴의 트롤"],
  lich: ["황금 리치", "#facc15", "왕관만 남은 옛 왕"],
  gargoyle: ["청동 가고일", "#d97706", "성당 지붕에서 떼어 온 조각"],
  dullahan: ["유령 듀라한", "#a5b4fc", "반쯤 투명한 망령 기사"],
  vampire: ["백야의 뱀파이어", "#f1f5f9", "창백한 은빛 귀족"],
};

const TRAP_SKINS: Partial<Record<TrapId, [string, string, string]>> = {
  "arrow-turret": ["흑단 화살탑", "#57534e", "검게 그을린 망루"],
  mine: ["룬 지뢰", "#a78bfa", "보랏빛 룬이 새겨진 지뢰"],
  "spike-floor": ["녹슨 가시", "#b45309", "피로 녹슨 쇠꼬챙이"],
  "flame-turret": ["청염 화염탑", "#38bdf8", "푸른 불을 뿜는 탑"],
  "poison-gas": ["역병 안개", "#a3e635", "썩은 연두빛 독기"],
  "lightning-trap": ["홍뢰 함정", "#f43f5e", "붉은 번개를 머금은 피뢰침"],
  "crusher-wall": ["황금 압착 벽", "#eab308", "보물고 문을 뜯어 만든 벽"],
};

export const COSMETICS: CosmeticDef[] = [
  ...CORES,
  ...DEATHS,
  ...(Object.entries(MONSTER_SKINS) as [MonsterId, [string, string, string]][]).map(([id, [name, color, desc]]) => ({
    id: `m-${id}`,
    kind: "MONSTER" as const,
    name,
    desc,
    price: 1800 + Math.round(MONSTERS[id].unlock.afterStage * 120 / 100) * 100,
    slot: `m:${id}`,
    recolor: color,
  })),
  ...(Object.entries(TRAP_SKINS) as [TrapId, [string, string, string]][]).map(([id, [name, color, desc]]) => ({
    id: `t-${id}`,
    kind: "TRAP" as const,
    name,
    desc,
    price: 1600 + Math.round(TRAPS[id].unlock.afterStage * 120 / 100) * 100,
    slot: `t:${id}`,
    recolor: color,
  })),
];

export const COSMETIC_MAP: Record<string, CosmeticDef> = Object.fromEntries(COSMETICS.map((c) => [c.id, c]));

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 이번 주 진열 — 코어 1 · 처치 연출 1 · 몬스터/함정 외형 4 (주 키로 고정) */
export function weeklyShelf(week = weekKey()): CosmeticDef[] {
  const pick = <T,>(list: T[], n: number, salt: string): T[] => {
    const arr = [...list].map((x, i) => ({ x, k: hash(`${week}:${salt}:${i}`) }));
    arr.sort((a, b) => a.k - b.k);
    return arr.slice(0, n).map((a) => a.x);
  };
  const units = COSMETICS.filter((c) => c.kind === "MONSTER" || c.kind === "TRAP");
  return [...pick(CORES, 1, "core"), ...pick(DEATHS, 1, "death"), ...pick(units, 4, "unit")];
}

/** 다음 진열까지 남은 일수 (월요일 0시 기준) */
export function daysToNextShelf(d = new Date()): number {
  const day = (d.getDay() + 6) % 7;
  return 7 - day;
}

/** 전투 렌더러가 쓰는 장착 외형 묶음 */
export interface CosmeticLoadout {
  core: CoreColors;
  death?: DeathStyle;
  /** 몬스터 · 함정 defId → 색조 */
  recolor: Record<string, string>;
}

export function loadoutOf(equipped: Partial<Record<string, string>>): CosmeticLoadout {
  const out: CosmeticLoadout = { core: DEFAULT_CORE, recolor: {} };
  for (const [slot, id] of Object.entries(equipped)) {
    const c = id ? COSMETIC_MAP[id] : undefined;
    if (!c || c.slot !== slot) continue;
    if (c.core) out.core = c.core;
    if (c.death) out.death = c.death;
    if (c.recolor) out.recolor[slot.slice(2)] = c.recolor;
  }
  return out;
}
