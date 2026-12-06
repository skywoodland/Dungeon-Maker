/**
 * 속성 상성 (v6) — 카드마다 공격 속성이 하나, 모험가마다 약점 · 저항 · 면역이 있다.
 * 스테이지마다 주력 적이 달라서, 출격 전에 덱을 바꿔 끼우는 것이 전략의 중심이 된다.
 *
 * 약점 x1.75 · 저항 x0.5 · 면역 x0.1 (군주는 속성 없음 — 언제나 그대로 들어간다)
 */

import { ENEMIES, MONSTERS, TRAPS } from "./balance";
import { groupMembers } from "./stages";
import type { Affinity, Branch, CardRef, Element, EnemyId, StageDef, StatusId } from "../types/game";
import { cardKey } from "../types/game";

export const WEAK_MUL = 1.75;
export const RESIST_MUL = 0.5;
export const IMMUNE_MUL = 0.1;

export const ELEMENTS: Element[] = ["SLASH", "PIERCE", "CRUSH", "FIRE", "VENOM", "SHOCK", "DARK", "BLAST"];

export const ELEMENT_INFO: Record<Element, { name: string; icon: string; color: string }> = {
  SLASH: { name: "베기", icon: "⚔", color: "#e2e8f0" },
  PIERCE: { name: "관통", icon: "➶", color: "#fcd34d" },
  CRUSH: { name: "타격", icon: "⬣", color: "#d6a77a" },
  FIRE: { name: "화염", icon: "♨", color: "#fb923c" },
  VENOM: { name: "독", icon: "☣", color: "#a3e635" },
  SHOCK: { name: "번개", icon: "ϟ", color: "#7dd3fc" },
  DARK: { name: "암흑", icon: "☾", color: "#c4b5fd" },
  BLAST: { name: "폭발", icon: "✹", color: "#f87171" },
};

/** 카드 기본 속성 */
export const CARD_ELEMENT: Record<string, Element> = {
  "MONSTER:goblin": "SLASH",
  "MONSTER:mud-golem": "CRUSH",
  "MONSTER:skeleton-mage": "DARK",
  "MONSTER:bat": "SLASH",
  "MONSTER:spider": "VENOM",
  "MONSTER:troll": "CRUSH",
  "MONSTER:lich": "DARK",
  "MONSTER:gargoyle": "CRUSH",
  "MONSTER:dullahan": "SLASH",
  "MONSTER:vampire": "DARK",
  "TRAP:arrow-turret": "PIERCE",
  "TRAP:mine": "BLAST",
  "TRAP:spike-floor": "PIERCE",
  "TRAP:flame-turret": "FIRE",
  "TRAP:poison-gas": "VENOM",
  "TRAP:lightning-trap": "SHOCK",
  "TRAP:crusher-wall": "CRUSH",
};

/** 지속 피해의 속성 */
export const STATUS_ELEMENT: Partial<Record<StatusId, Element>> = { BLEED: "SLASH", POISON: "VENOM", BURN: "FIRE" };

/** 모험가 상성 */
export const ENEMY_AFFINITY: Record<EnemyId, Affinity> = {
  recruit: { weak: ["FIRE", "BLAST"] },
  knight: { weak: ["CRUSH", "SHOCK"], resist: ["PIERCE"] },
  archer: { weak: ["SLASH", "FIRE"] },
  mage: { weak: ["PIERCE", "SLASH"], resist: ["DARK"] },
  priest: { weak: ["DARK", "PIERCE"], resist: ["VENOM"] },
  thief: { weak: ["BLAST", "VENOM"] },
  shieldbearer: { weak: ["CRUSH", "VENOM"], immune: ["PIERCE"] },
  griffin: { weak: ["PIERCE", "SHOCK"] },
  sapper: { weak: ["SLASH", "DARK"], immune: ["BLAST"] },
  berserker: { weak: ["SHOCK", "FIRE"] },
  hunter: { weak: ["DARK", "VENOM"] },
  "treasure-cart": {},
  paladin: { weak: ["SHOCK", "VENOM"], immune: ["DARK"] },
  ranger: { weak: ["SLASH", "DARK"], resist: ["PIERCE"] },
  archmage: { weak: ["SLASH", "PIERCE"], resist: ["FIRE"] },
  saint: { weak: ["DARK", "PIERCE"], immune: ["VENOM"] },
  "boss-grom": { weak: ["VENOM"], resist: ["SLASH"] },
  "boss-sylva": { weak: ["SLASH"], resist: ["PIERCE"] },
  "boss-orvin": { weak: ["PIERCE"], resist: ["FIRE", "SHOCK"] },
  "boss-elia": { weak: ["DARK"], resist: ["FIRE"] },
  "boss-leon": { weak: ["VENOM"], resist: ["DARK"] },
};

export function affinityMul(enemy: EnemyId, el: Element | null | undefined): number {
  if (!el) return 1;
  const a = ENEMY_AFFINITY[enemy];
  if (!a) return 1;
  if (a.immune?.includes(el)) return IMMUNE_MUL;
  if (a.weak?.includes(el)) return WEAK_MUL;
  if (a.resist?.includes(el)) return RESIST_MUL;
  return 1;
}

/** 카드 속성 (Ⅳ 갈래가 바꾸면 그 속성) */
export function cardElement(card: CardRef, branch?: Branch): Element {
  if (branch) {
    const def = card.kind === "MONSTER" ? MONSTERS[card.id] : TRAPS[card.id];
    const e = def.branches[branch].mods.element;
    if (e) return e;
  }
  return CARD_ELEMENT[cardKey(card)] ?? "SLASH";
}

/** 적 상성 한 줄 (예: 약점 타격 · 번개 / 저항 베기 / 면역 관통) */
export function affinityText(enemy: EnemyId): string {
  const a = ENEMY_AFFINITY[enemy];
  const n = (l?: Element[]) => (l ?? []).map((e) => ELEMENT_INFO[e].name).join(" · ");
  const out: string[] = [];
  if (a.weak?.length) out.push(`약점 ${n(a.weak)}`);
  if (a.resist?.length) out.push(`저항 ${n(a.resist)}`);
  if (a.immune?.length) out.push(`면역 ${n(a.immune)}`);
  return out.join(" / ") || "상성 없음";
}

/* ------------------------------------------------------------------ */
/* 출격 전 정보 — 주요 위협 · 추천 카드                                  */
/* ------------------------------------------------------------------ */

/** 스테이지 적 위협 비중 (머릿수 x 현상금, 영웅 · 보스 가중) */
export function stageThreatWeights(st: StageDef): Map<EnemyId, number> {
  const m = new Map<EnemyId, number>();
  for (const w of st.waves)
    for (const g of w.groups)
      for (const id of groupMembers(g)) {
        const e = ENEMIES[id];
        if (e.cart) continue;
        const k = e.cls === "BOSS" ? 3 : e.cls === "HERO" ? 1.5 : 1;
        m.set(id, (m.get(id) ?? 0) + g.count * e.bounty * k);
        // 보스가 불러내는 졸개도 위협 (실바의 그리폰 등) — 전투 약 2분 동안 소환한다고 본다
        for (const sk of e.bossSkills ?? [])
          if (sk.kind === "SUMMON") {
            const n = Math.round(120 / sk.every) * sk.count;
            m.set(sk.enemy, (m.get(sk.enemy) ?? 0) + n * ENEMIES[sk.enemy].bounty * g.count);
          }
      }
  return m;
}

export interface Threat {
  enemy: EnemyId;
  share: number;
}

/** 주요 위협 (비중 순 상위 n) — 보스는 항상 포함 */
export function stageThreats(st: StageDef, n = 3): Threat[] {
  const m = stageThreatWeights(st);
  const total = [...m.values()].reduce((a, b) => a + b, 0) || 1;
  const list = [...m.entries()].map(([enemy, w]) => ({ enemy, share: w / total })).sort((a, b) => b.share - a.share);
  const out = list.slice(0, n);
  const boss = list.find((t) => ENEMIES[t.enemy].cls === "BOSS");
  if (boss && !out.includes(boss)) out[out.length - 1] = boss;
  return out;
}

export function cardHitsAir(card: CardRef): boolean {
  return card.kind === "MONSTER" ? MONSTERS[card.id].canHitAir : TRAPS[card.id].canHitAir;
}

function cardNature(card: CardRef) {
  return card.kind === "MONSTER" ? MONSTERS[card.id].nature : TRAPS[card.id].nature;
}

/** 이 카드가 스테이지 적에게 주는 평균 효율 (1 = 보통) */
export function cardFit(card: CardRef, weights: Map<EnemyId, number>): number {
  const el = cardElement(card);
  const air = cardHitsAir(card);
  const nature = cardNature(card);
  let sum = 0;
  let tot = 0;
  for (const [id, w] of weights) {
    const e = ENEMIES[id];
    tot += w;
    if (e.flying && !air) continue;
    const def = nature === "PHYSICAL" ? e.armor : e.magicResist;
    // 방어는 절반만 반영 (속성 상성이 주인공)
    sum += w * affinityMul(id, el) * (1 - def * 0.5);
  }
  return tot ? sum / tot : 1;
}

/** 비행 적 비중 (0~1) */
export function airShare(weights: Map<EnemyId, number>): number {
  let air = 0;
  let tot = 0;
  for (const [id, w] of weights) {
    tot += w;
    if (ENEMIES[id].flying) air += w;
  }
  return tot ? air / tot : 0;
}

/** 비행 적이 이만큼 넘으면 대공 카드를 꼭 챙기게 한다 */
export const AIR_ALERT = 0.08;

/** 추천 정렬 점수 — 비행 적이 많으면 대공 카드에 가산 */
export function cardScore(card: CardRef, weights: Map<EnemyId, number>, air = airShare(weights)): number {
  return cardFit(card, weights) + (air >= AIR_ALERT && cardHitsAir(card) ? 0.25 : 0);
}

/** 추천 카드 (보유 카드 중 효율 순 · 비행 적이 있으면 대공 1장 이상) */
export function recommendCards(st: StageDef, owned: CardRef[], n = 4): { card: CardRef; fit: number }[] {
  const w = stageThreatWeights(st);
  const air = airShare(w);
  const list = owned.map((card) => ({ card, fit: cardFit(card, w), score: cardScore(card, w, air) })).sort((a, b) => b.score - a.score);
  const out = list.slice(0, n);
  if (air >= AIR_ALERT && !out.some((x) => cardHitsAir(x.card))) {
    const aa = list.find((x) => cardHitsAir(x.card));
    if (aa) out[out.length - 1] = aa;
  }
  return out.map(({ card, fit }) => ({ card, fit }));
}

/** 이 스테이지에서 피해야 할 카드 (효율이 크게 떨어지는 것) */
export function weakCards(st: StageDef, owned: CardRef[], below = 0.75): CardRef[] {
  const w = stageThreatWeights(st);
  return owned.filter((card) => cardFit(card, w) < below);
}
