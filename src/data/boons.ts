/**
 * 웨이브 보상 카드 (12-17 재미 개선 ②) — 웨이브를 하나 넘길 때마다 3장 중 1장을 고른다.
 * 그 판에서만 유효하다 (판이 끝나면 사라짐 — 영구 강화 · 유물 아님, SPEC_V4 §0.2).
 * 같은 카드를 다시 고르면 효과가 겹친다. 판마다 뽑히는 카드가 달라서 빌드가 갈린다.
 */

import type { CardRef } from "../types/game";

export type BoonId =
  | "fury"
  | "hide"
  | "double"
  | "mana"
  | "pulse"
  | "bounty"
  | "sharp"
  | "blast"
  | "rearm"
  | "command"
  | "revive"
  | "wall"
  | "lordfury"
  | "lordhp"
  | "discount"
  | "merc"
  | "greed"
  | "repair"
  | "pack"
  | "ignite";

export interface BoonDef {
  id: BoonId;
  name: string;
  /** 한 줄 효과 (숫자 그대로) */
  desc: string;
  /** 카드 위 큰 기호 */
  icon: string;
  color: string;
  /** 뽑힐 무게 */
  weight: number;
  /** 한 판에 고를 수 있는 최대 횟수 */
  max: number;
  /** 어떤 덱에서 쓸모 있는지 — 없으면 언제나 */
  needs?: "TRAP" | "TURRET" | "AMBUSH" | "MONSTER" | "SUBCORE";
}

export const BOONS: Record<BoonId, BoonDef> = {
  fury: { id: "fury", name: "군단의 분노", desc: "몬스터 공격 +30%", icon: "⚔", color: "#f87171", weight: 10, max: 3, needs: "MONSTER" },
  hide: { id: "hide", name: "두꺼운 가죽", desc: "몬스터 체력 +30%", icon: "⛨", color: "#d6a77a", weight: 9, max: 3, needs: "MONSTER" },
  double: { id: "double", name: "이중 뇌관", desc: "매복 함정이 한 번 더 터짐", icon: "✹", color: "#fb923c", weight: 8, max: 2, needs: "AMBUSH" },
  mana: { id: "mana", name: "마력 샘", desc: "지금 마력 +100 (챕터 배율)", icon: "◆", color: "#c4b5fd", weight: 10, max: 9 },
  pulse: { id: "pulse", name: "고동치는 심장", desc: "마력 재생 +0.5/초", icon: "♥", color: "#f0abfc", weight: 8, max: 3 },
  bounty: { id: "bounty", name: "현상금 사냥", desc: "처치 마력 +25%", icon: "$", color: "#fde047", weight: 8, max: 3 },
  sharp: { id: "sharp", name: "날 선 화살촉", desc: "포탑 공격 +35%", icon: "➶", color: "#fcd34d", weight: 9, max: 3, needs: "TURRET" },
  blast: { id: "blast", name: "큰 화약통", desc: "함정 범위 +25%", icon: "◎", color: "#fdba74", weight: 7, max: 2, needs: "TRAP" },
  rearm: { id: "rearm", name: "기름칠한 톱니", desc: "함정 재장전 -30%", icon: "⟳", color: "#fde68a", weight: 7, max: 2, needs: "AMBUSH" },
  command: { id: "command", name: "지휘 깃발", desc: "지휘 한도 +4", icon: "⚑", color: "#93c5fd", weight: 8, max: 3 },
  revive: { id: "revive", name: "빠른 부활", desc: "몬스터 부활 시간 -40%", icon: "✚", color: "#86efac", weight: 6, max: 2, needs: "MONSTER" },
  wall: { id: "wall", name: "방패벽", desc: "몬스터 저지 수 +1", icon: "▣", color: "#cbd5e1", weight: 6, max: 2, needs: "MONSTER" },
  lordfury: { id: "lordfury", name: "군주의 격노", desc: "군주 스킬 위력 +40% · 대기 초기화", icon: "♛", color: "#fbbf24", weight: 7, max: 3 },
  lordhp: { id: "lordhp", name: "군주의 갑옷", desc: "군주 체력 +40% · 즉시 부활/회복", icon: "♜", color: "#a5b4fc", weight: 6, max: 2 },
  discount: { id: "discount", name: "길드 뒷거래", desc: "소환 · 강화 비용 -15%", icon: "%", color: "#4ade80", weight: 7, max: 2 },
  merc: { id: "merc", name: "임시 용병", desc: "덱 밖 카드 1장을 이번 판에 추가", icon: "✦", color: "#67e8f9", weight: 7, max: 2 },
  greed: { id: "greed", name: "탐욕의 계약", desc: "조기 호출 마력 +60%", icon: "☠", color: "#fca5a5", weight: 6, max: 2 },
  repair: { id: "repair", name: "응급 수리", desc: "보조 코어 회복 · 재건, 생명 +1", icon: "⌂", color: "#7dd3fc", weight: 5, max: 3, needs: "SUBCORE" },
  pack: { id: "pack", name: "패거리 깃발", desc: "패거리 보너스 2배", icon: "⚇", color: "#facc15", weight: 6, max: 1, needs: "MONSTER" },
  ignite: { id: "ignite", name: "인화성 기름", desc: "속성 연쇄 피해 +60%", icon: "♨", color: "#fb7185", weight: 6, max: 2 },
};

export const BOON_IDS = Object.keys(BOONS) as BoonId[];

/** 웨이브 사이에 고른 카드의 기록 (임시 용병은 어느 카드를 받았는지도) */
export interface BoonPick {
  id: BoonId;
  card?: CardRef;
}
