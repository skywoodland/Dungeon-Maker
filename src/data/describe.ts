/**
 * 설명 텍스트 (v5 UI/UX) — 카드 역할 · 적 특성 · 상성 · 용어집
 * 화면 곳곳의 정보 바 · 툴팁 · 도감이 같은 문장을 쓰도록 한 곳에 모은다.
 */

import { CARD_ELEMENT, ELEMENT_INFO, ENEMY_AFFINITY, affinityText } from "./affinity";
import { ENEMIES, MONSTERS, TRAPS } from "./balance";
import type { CardRef, Element, EnemyId, Mods, MonsterRole, TrapKind } from "../types/game";
import { cardKey } from "../types/game";

/* ------------------------------------------------------------------ */
/* 카드                                                                 */
/* ------------------------------------------------------------------ */

const ROLE_TEXT: Record<MonsterRole, string> = {
  BLOCKER: "저지형",
  RANGED: "원거리",
  FLYER: "비행",
  LEAPER: "도약",
  SUMMONER: "소환사",
  DIVER: "급습",
};

const TRAP_KIND_TEXT: Record<TrapKind, string> = {
  TURRET: "포탑",
  AMBUSH: "매복 함정",
  FLOOR: "바닥 함정",
  CRUSHER: "압착 함정",
};

const ZONE_TEXT = { PATH: "길 위", SIDE: "길옆", AIR: "공중" } as const;

export interface CardBrief {
  role: string;
  zone: string;
  nature: string;
  /** "비행 적 공격 가능" 등 짧은 태그 */
  tags: string[];
  /** 상성 한 줄 */
  strongVs: string;
}

export function cardBrief(card: CardRef): CardBrief {
  if (card.kind === "MONSTER") {
    const d = MONSTERS[card.id];
    const tags: string[] = [];
    if (d.block > 0) tags.push(`저지 ${d.block}`);
    if (d.canHitAir) tags.push("대공");
    if (d.aoe > 0) tags.push("광역");
    return {
      role: ROLE_TEXT[d.role],
      zone: ZONE_TEXT[d.zone],
      nature: d.nature === "MAGIC" ? "마법 피해" : "물리 피해",
      tags,
      strongVs: strongVsText(CARD_ELEMENT[cardKey(card)], d.canHitAir, d.role),
    };
  }
  const d = TRAPS[card.id];
  const tags: string[] = [];
  if (d.canHitAir) tags.push("대공");
  if (d.kind === "AMBUSH") tags.push(`재장전 ${d.period}초`);
  if (d.aoe > 0 && d.kind !== "TURRET") tags.push("광역");
  return {
    role: TRAP_KIND_TEXT[d.kind],
    zone: ZONE_TEXT[d.zone],
    nature: d.nature === "MAGIC" ? "마법 피해" : "물리 피해",
    tags,
    strongVs: strongVsText(CARD_ELEMENT[cardKey(card)], d.canHitAir, d.kind === "TURRET" ? "RANGED" : "BLOCKER"),
  };
}

/** 이 속성이 약점인 적 · 막히는 적 (보스 제외) */
function elementTargets(el: Element) {
  const ids = (Object.keys(ENEMY_AFFINITY) as EnemyId[]).filter((id) => ENEMIES[id].cls !== "BOSS" && !ENEMIES[id].cart);
  return {
    weak: ids.filter((id) => ENEMY_AFFINITY[id].weak?.includes(el)).map((id) => ENEMIES[id].name),
    blocked: ids.filter((id) => ENEMY_AFFINITY[id].resist?.includes(el) || ENEMY_AFFINITY[id].immune?.includes(el)).map((id) => ENEMIES[id].name),
  };
}

function strongVsText(el: Element, air: boolean, role: MonsterRole): string {
  const parts: string[] = [];
  const t = elementTargets(el);
  parts.push(`${ELEMENT_INFO[el].name} — ${t.weak.slice(0, 3).join(" · ")}에 강함`);
  if (t.blocked.length) parts.push(`${t.blocked.slice(0, 2).join(" · ")}에 약함`);
  if (air) parts.push("그리폰도 맞힘");
  else if (role !== "FLYER") parts.push("비행 적은 못 맞힘");
  return parts.join(" · ");
}

/* ------------------------------------------------------------------ */
/* 적                                                                   */
/* ------------------------------------------------------------------ */

export interface EnemyTag {
  icon: string;
  text: string;
}

/** 웨이브 미리보기 · 정보 바에 붙는 특성 태그 */
export function enemyTags(id: EnemyId): EnemyTag[] {
  const e = ENEMIES[id];
  const out: EnemyTag[] = [];
  if (e.cart) out.push({ icon: "$", text: `보물 · 처치 시 마력 +${e.cart}, 놓쳐도 손해 없음` });
  if (e.cls === "BOSS") out.push({ icon: "☠", text: "보스 · 통과 시 즉시 패배" });
  else if (e.cls === "HERO") out.push({ icon: "★", text: `영웅 · 통과 시 생명 -${e.lives}` });
  if (e.flying) out.push({ icon: "✈", text: "비행 · 저지 불가" });
  if (e.heal) out.push({ icon: "✚", text: "아군 회복" });
  if (e.thief) out.push({ icon: "$", text: "보조 코어를 노림" });
  if (e.sapper) out.push({ icon: "⚒", text: "포탑을 부수러 감" });
  if (e.lordHunter) out.push({ icon: "⚔", text: "군주를 쫓음" });
  if (e.armor >= 0.3) out.push({ icon: "▣", text: `물리 방어 ${Math.round(e.armor * 100)}%` });
  if (e.magicResist >= 0.3) out.push({ icon: "◇", text: `마법 방어 ${Math.round(e.magicResist * 100)}%` });
  if (e.evasion) out.push({ icon: "≈", text: `회피 ${Math.round(e.evasion * 100)}%` });
  if (e.berserk) out.push({ icon: "!", text: "체력 절반 이하에서 광폭" });
  if (e.auraDR) out.push({ icon: "◎", text: "주변 아군 피해 감소" });
  return out;
}

/** 약점 한 줄 — 속성 상성 + 상대 요령 */
export function enemyWeakness(id: EnemyId): string {
  const e = ENEMIES[id];
  if (e.cart) return "저지되지 않으니 포탑 · 함정 · 군주로 잡기";
  const tip = enemyTip(id);
  return tip ? `${affinityText(id)} · ${tip}` : affinityText(id);
}

function enemyTip(id: EnemyId): string {
  const e = ENEMIES[id];
  if (e.flying) return "대공 카드(해골 술사 · 박쥐 · 화살탑 등)로 상대";
  if (e.heal) return "먼저 처치하거나 독가스로 회복 반감";
  if (e.armor >= 0.3 && e.magicResist < 0.3) return "마법 피해에 약함";
  if (e.magicResist >= 0.3 && e.armor < 0.3) return "물리 피해에 약함";
  if (e.thief) return "보조 코어 앞에 저지형 배치";
  if (e.sapper) return "포탑 앞에 저지형을 두어 붙잡기";
  if (e.lordHunter) return "군주를 저지형 뒤에 두면 길목에서 붙잡힘";
  if (e.cls === "BOSS") return "군주 스킬 · Ⅳ 단계 집중";
  return "";
}

/* ------------------------------------------------------------------ */
/* 용어집                                                               */
/* ------------------------------------------------------------------ */

export const GLOSSARY: { term: string; text: string }[] = [
  { term: "마력 ◆", text: "전투 중 쓰는 자원. 시간이 지나면 차고, 적을 처치하면 더 얻어요. 소환 · 강화 · 군주 강화 · 재건에 써요." },
  { term: "지휘", text: "동시에 둘 수 있는 개체 수의 한도. 카드마다 지휘 칸을 차지해요. 보조 코어를 지키면 한도가 늘어나요." },
  { term: "저지", text: "길 위 몬스터가 붙잡아 둘 수 있는 적의 수. 붙잡힌 적은 멈춰서 싸워요. 비행 적은 저지할 수 없어요." },
  { term: "속성 상성", text: "카드마다 속성(베기 · 관통 · 타격 · 화염 · 독 · 번개 · 암흑 · 폭발)이 하나 있어요. 약점이면 피해 1.75배, 저항이면 절반, 면역이면 거의 안 들어가요. 출격 카드의 위협 · 추천을 보고 덱을 바꿔 끼우세요. 군주는 속성 없이 언제나 그대로." },
  { term: "물리 / 마법 피해", text: "물리는 갑옷(물리 방어)에, 마법은 마법 방어에 깎여요. 속성 상성과 함께 곱해져요." },
  { term: "대공", text: "비행 적(그리폰)을 공격할 수 있는 능력. 해골 술사 · 박쥐 · 가고일 · 화살탑 등이 가졌어요." },
  { term: "단계 Ⅰ~Ⅳ", text: "전투 중 마력으로 올리는 강화 단계. Ⅳ는 골드로 미리 해금한 두 갈래(A/B) 중 하나로 진화해요." },
  { term: "군주", text: "판마다 한 명 데려가는 엘리트. 직접 이동시키고, 마력으로 Ⅳ까지 강화하고, 스킬 두 개를 써요." },
  { term: "보조 코어", text: "갈림길의 작은 수정. 살아 있으면 마력 재생과 지휘가 늘어나요. 무너지면 재건할 수 있어요." },
  { term: "조기 호출", text: "입구 해골을 눌러 다음 웨이브를 일찍 부르기. 남은 시간만큼 마력과 골드 보너스, 대신 웨이브가 겹쳐요." },
  { term: "생명 · 별", text: "적이 코어에 닿으면 생명이 줄어요. 남은 생명으로 별을 받아요 (일반: 5 이상 ★2, 9 이상 ★3). 보스가 닿으면 즉시 패배." },
  { term: "특성 · 별", text: "얻은 별(일반 + 영웅, 스테이지마다 최고 기록)로 특성 트리를 찍어요. 별은 기록에서 깎이지 않고, 초기화하면 모두 돌아와요." },
  { term: "골드", text: "몬스터 · 함정 해금, Ⅳ 갈래, 군주, 외형, 전리품 전당에 써요. 능력치를 영구히 올리는 데는 쓰지 않아요." },
  { term: "파티", text: "선두 · 딜러 · 지원으로 묶여 함께 오는 모험가. 서로 가까우면 받는 피해가 줄고, 선두를 막은 몬스터를 함께 공격해요." },
  { term: "도전 과제", text: "판마다 하나씩 있는 추가 목표. 처음 달성하면 골드를 받아요. 월드맵 정보 칸에서 확인." },
];

/* ------------------------------------------------------------------ */
/* 결과 화면 — 피해 기여 · 개선 팁                                       */
/* ------------------------------------------------------------------ */

export interface DamageRow {
  name: string;
  value: number;
  pct: number;
}

/** damageBy 키("LORD" / "MONSTER:id" / "TRAP:id" / "STATUS") → 이름 */
export function damageKeyName(key: string, lordName: string): string {
  if (key === "LORD") return `군주 ${lordName}`;
  if (key === "STATUS") return "상태이상 (화상·독)";
  if (key === "GIMMICK") return "맵 기믹 (용암)";
  const [kind, id] = key.split(":");
  if (kind === "MONSTER") return MONSTERS[id as keyof typeof MONSTERS]?.name ?? id;
  if (kind === "TRAP") return TRAPS[id as keyof typeof TRAPS]?.name ?? id;
  return key;
}

export function topDamage(damageBy: Record<string, number>, lordName: string, n = 3): DamageRow[] {
  const total = Object.values(damageBy).reduce((a, b) => a + b, 0) || 1;
  return Object.entries(damageBy)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, v]) => ({ name: damageKeyName(k, lordName), value: Math.round(v), pct: Math.round((v / total) * 100) }));
}

/** 가장 많이 통과한 적을 보고 고르는 한 줄 팁 */
export function leakTip(leaksBy: Record<string, number>): string | null {
  const top = Object.entries(leaksBy).sort((a, b) => b[1] - a[1])[0];
  if (!top) return null;
  const id = top[0] as EnemyId;
  const e = ENEMIES[id];
  if (!e) return null;
  return `${e.name}이(가) ${top[1]}번 뚫었어요 — ${enemyWeakness(id)}.`;
}

/* ------------------------------------------------------------------ */
/* Ⅳ 갈래 비교 — 언제 고르면 좋은가                                       */
/* ------------------------------------------------------------------ */


export function branchHint(mods: Mods): string {
  const k = new Set(Object.keys(mods));
  const out: string[] = [];
  if (k.has("aoe") || k.has("aoeMul") || k.has("nthAoe") || k.has("chain") || k.has("burstCount") || k.has("multiShot")) out.push("무리 상대");
  if (k.has("atkMul") || k.has("crit") || k.has("execute") || k.has("firstHitMul")) out.push("강한 적 · 보스");
  if (k.has("hpMul") || k.has("armor") || k.has("magicResist") || k.has("blockAdd") || k.has("undyingSec") || k.has("regen") || k.has("lifesteal") || k.has("killHeal")) out.push("오래 버티기");
  if (k.has("slow") || k.has("stun") || k.has("nthStun") || k.has("knockback")) out.push("발 묶기");
  if (k.has("knockback")) out.push("가시 바닥 연계");
  if (k.has("onHit") || k.has("fireZone") || k.has("bleedStacks") || k.has("diveBleed") || k.has("vulnerable")) out.push("지속 피해");
  if (k.has("antiAirMul")) out.push("비행 적");
  if (k.has("summonAdd") || k.has("summonPower")) out.push("머릿수");
  if (k.has("aspdMul") || k.has("rangeMul")) out.push("화력 · 사거리");
  return out.slice(0, 3).join(" · ") || "범용";
}
