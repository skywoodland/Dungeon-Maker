/**
 * 유물 20종 (SPEC_V3 §11)
 *
 * - 일반 + 영웅 전체 별 합계 12개마다 1개씩 정해진 순서로 받는다 (랜덤 없음, 별은 소모되지 않음)
 * - 스테이지 선택 [유물] 모달에서 직접 [받기]
 * - 최대 2개 사전 착용, 착용한 유물만 전투에 적용
 */

import type { RelicId } from "../types/game";

export interface RelicDef {
  id: RelicId;
  name: string;
  /** 필요 별 (전체 합계) */
  stars: number;
  description: string;
}

const LIST: Omit<RelicDef, "stars">[] = [
  { id: "rusty-gear", name: "녹슨 덫 톱니", description: "모든 함정 공격력 +20%" },
  { id: "golem-heartstone", name: "골렘의 심장석", description: "지상 몬스터 HP +20%" },
  { id: "sharp-fang", name: "날카로운 송곳니", description: "출혈 지속 시간 +1초" },
  { id: "goblin-vault", name: "고블린 금고", description: "클리어 골드 +15%" },
  { id: "viper-fang", name: "독사의 이빨", description: "독 피해 +20% (독가스 장판 포함)" },
  { id: "bat-cloak", name: "박쥐 날개 망토", description: "공중 유닛 공격 속도 · 이동 속도 +10%" },
  { id: "mana-crystal", name: "마나 결정", description: "군주 스킬 재사용 대기 -25%" },
  { id: "ember-jar", name: "불씨 단지", description: "화상 지속 시간 +1초" },
  { id: "engineer-hammer", name: "공병의 망치", description: "터렛 HP +25%" },
  { id: "broken-crown", name: "부서진 왕관", description: "영웅 · 층 보스 대상 피해 +12% (스킬 제외)" },
  { id: "hunter-scope", name: "사냥꾼의 핏빛 조준경", description: "아군 치명타 확률 +10% · 치명타 피해 +25%" },
  { id: "chain-detonator", name: "연쇄 뇌관", description: "매복 함정 폭발 범위 +15%" },
  { id: "wraith-lantern", name: "망령의 등불", description: "아군 몬스터가 쓰러질 때 반경 60 안 모험가에게 그 몬스터 공격력 3배 피해" },
  { id: "mana-scale", name: "마석 저울", description: "클리어 마력석 +15%" },
  { id: "warlord-banner", name: "군주의 깃발", description: "군주 공격력 +15%" },
  { id: "guardian-seal", name: "수호 봉인", description: "전투당 첫 코어 통과 1회의 코어 피해 무효 (층 보스 제외 · 통과 수에는 포함)" },
  { id: "rebuild-gear", name: "재조립 톱니", description: "웨이브 시작마다 사라진 매복 함정 1개를 제자리에 재설치 (마력·지휘력 미사용)" },
  { id: "war-horn", name: "증원의 뿔피리", description: "지휘 한도 +2" },
  { id: "legion-pact", name: "군단의 맹약", description: "함정 · 몬스터 HP · 공격력 +10%" },
  { id: "abyss-eye", name: "심연의 눈", description: "웨이브가 넘어갈 때마다 아군 공격력 +1% 누적 (최대 +40%)" },
];

/** 유물 1개당 필요한 별 */
export const STARS_PER_RELIC = 12;
/** 사전 착용 가능 수 */
export const MAX_EQUIPPED_RELICS = 2;

export const RELICS: Record<RelicId, RelicDef> = Object.fromEntries(
  LIST.map((r, i) => [r.id, { ...r, stars: (i + 1) * STARS_PER_RELIC }]),
) as Record<RelicId, RelicDef>;

export const RELIC_IDS = LIST.map((r) => r.id);

/** 마지막 유물 — 받기 전까지 존재만 넌지시 알린다 */
export const FINAL_RELIC: RelicId = "abyss-eye";
export const FINAL_RELIC_HINT = "별 240개의 끝에서, 끝없는 웨이브를 견디게 하는 유물이 잠들어 있다…";

/* 효과 수치 */
export const RELIC_FX = {
  trapAtk: 0.2,
  groundHp: 0.2,
  bleedExtraSec: 1,
  goldBonus: 0.15,
  poisonDmg: 0.2,
  airSpeed: 0.1,
  skillReady: 0.25,
  burnExtraSec: 1,
  turretHp: 0.25,
  heroDmg: 0.12,
  critChance: 0.1,
  critDamage: 0.25,
  ambushAoe: 0.15,
  lanternRadius: 60,
  lanternAtkRatio: 3,
  manaBonus: 0.15,
  warHornCommand: 2,
  bossAtk: 0.15,
  legion: 0.1,
  abyssPerWave: 0.01,
  abyssMax: 0.4,
} as const;

/** 받을 수 있는 유물 = 별 합계 기준 순서대로 */
export function relicsEarned(totalStars: number): RelicId[] {
  return RELIC_IDS.filter((id) => totalStars >= RELICS[id].stars);
}
