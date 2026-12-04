/**
 * 설명 텍스트 (v5 UI/UX) — 카드 역할 · 적 특성 · 상성 · 용어집
 * 화면 곳곳의 정보 바 · 툴팁 · 도감이 같은 문장을 쓰도록 한 곳에 모은다.
 */

import { ENEMIES, MONSTERS, TRAPS } from "./balance";
import type { CardRef, EnemyId, MonsterRole, TrapKind } from "../types/game";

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
      strongVs: strongVsText(d.nature, d.canHitAir, d.role),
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
    strongVs: strongVsText(d.nature, d.canHitAir, d.kind === "TURRET" ? "RANGED" : "BLOCKER"),
  };
}

function strongVsText(nature: "PHYSICAL" | "MAGIC", air: boolean, role: MonsterRole): string {
  const parts: string[] = [];
  parts.push(nature === "MAGIC" ? "갑옷 두른 기사 · 방패병에 강함" : "마법사 · 사제 같은 경갑에 강함");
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

/** 약점 한 줄 */
export function enemyWeakness(id: EnemyId): string {
  const e = ENEMIES[id];
  if (e.flying) return "대공 카드(해골 술사 · 박쥐 · 화살탑 등)로 상대";
  if (e.heal) return "먼저 처치하거나 독가스로 회복 반감";
  if (e.armor >= 0.3 && e.magicResist < 0.3) return "마법 피해에 약함";
  if (e.magicResist >= 0.3 && e.armor < 0.3) return "물리 피해에 약함";
  if (e.thief) return "보조 코어 앞에 저지형 배치";
  if (e.sapper) return "포탑 앞에 저지형을 두어 붙잡기";
  if (e.lordHunter) return "군주를 저지형 뒤에 두면 길목에서 붙잡힘";
  if (e.cls === "BOSS") return "군주 스킬 · Ⅳ 단계 집중";
  return "어떤 피해든 잘 받음";
}

/* ------------------------------------------------------------------ */
/* 용어집                                                               */
/* ------------------------------------------------------------------ */

export const GLOSSARY: { term: string; text: string }[] = [
  { term: "마력 ◆", text: "전투 중 쓰는 자원. 시간이 지나면 차고, 적을 처치하면 더 얻어요. 소환 · 강화 · 군주 강화 · 재건에 써요." },
  { term: "지휘", text: "동시에 둘 수 있는 개체 수의 한도. 카드마다 지휘 칸을 차지해요. 보조 코어를 지키면 한도가 늘어나요." },
  { term: "저지", text: "길 위 몬스터가 붙잡아 둘 수 있는 적의 수. 붙잡힌 적은 멈춰서 싸워요. 비행 적은 저지할 수 없어요." },
  { term: "물리 / 마법 피해", text: "물리는 갑옷(물리 방어)에, 마법은 마법 방어에 깎여요. 기사 · 방패병은 마법으로, 마법사 · 사제는 물리로." },
  { term: "대공", text: "비행 적(그리폰)을 공격할 수 있는 능력. 해골 술사 · 박쥐 · 가고일 · 화살탑 등이 가졌어요." },
  { term: "단계 Ⅰ~Ⅳ", text: "전투 중 마력으로 올리는 강화 단계. Ⅳ는 골드로 미리 해금한 두 갈래(A/B) 중 하나로 진화해요." },
  { term: "군주", text: "판마다 한 명 데려가는 엘리트. 직접 이동시키고, 마력으로 Ⅳ까지 강화하고, 스킬 두 개를 써요." },
  { term: "보조 코어", text: "갈림길의 작은 수정. 살아 있으면 마력 재생과 지휘가 늘어나요. 무너지면 재건할 수 있어요." },
  { term: "조기 호출", text: "입구 해골을 눌러 다음 웨이브를 일찍 부르기. 남은 시간만큼 마력과 골드 보너스, 대신 웨이브가 겹쳐요." },
  { term: "생명 · 별", text: "적이 코어에 닿으면 생명이 줄어요. 남은 생명으로 별을 받아요 (일반: 5 이상 ★2, 9 이상 ★3). 보스가 닿으면 즉시 패배." },
  { term: "파티", text: "선두 · 딜러 · 지원으로 묶여 함께 오는 모험가. 서로 가까우면 받는 피해가 줄고, 선두를 막은 몬스터를 함께 공격해요." },
  { term: "도전 과제", text: "판마다 하나씩 있는 추가 목표. 처음 달성하면 골드를 받아요. 월드맵 정보 칸에서 확인." },
];
