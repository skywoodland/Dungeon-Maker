/**
 * 전리품 전당 (SPEC §8.7) — 물리친 모험가 · 영웅 · 보스의 전리품을 골드로 진열한다.
 * 전투에는 전혀 영향 없음. 진열할수록 '던전 명성'이 오르고 칭호와 타이틀 대전당 장식이 늘어난다.
 */

import type { EnemyId, SaveData } from "../types/game";
import { ENEMIES } from "./balance";
import { highestClearedNormal } from "./guides";

export interface TrophyDef {
  id: EnemyId;
  /** 전리품 이름 */
  name: string;
  price: number;
  /** 명성 점수 */
  fame: number;
  /** 이 스테이지를 일반으로 깨면 진열할 수 있다 */
  afterStage: number;
}

const RELIC_NAME: Partial<Record<EnemyId, string>> = {
  recruit: "견습생의 목검",
  knight: "부서진 기사 투구",
  archer: "꺾인 장궁",
  mage: "그을린 마법서",
  priest: "금 간 성배",
  thief: "도적의 단검",
  shieldbearer: "찌그러진 대방패",
  griffin: "그리폰 깃털 투구",
  sapper: "불발 화약통",
  berserker: "피 묻은 쌍도끼",
  hunter: "현상금 수배서",
  "treasure-cart": "텅 빈 보물 상자",
  paladin: "팔라딘의 성전 깃발",
  ranger: "레인저의 은빛 활",
  archmage: "대마법사의 지팡이",
  saint: "성녀의 묵주",
  "boss-grom": "용병왕의 왕관",
  "boss-sylva": "사냥꾼 여왕의 뿔피리",
  "boss-orvin": "대현자의 별 지팡이",
  "boss-elia": "대성녀의 후광",
  "boss-leon": "용사의 성검",
};

export const TROPHIES: TrophyDef[] = (Object.keys(ENEMIES) as EnemyId[])
  .map((id) => {
    const e = ENEMIES[id];
    const boss = e.cls === "BOSS";
    const hero = e.cls === "HERO";
    return {
      id,
      name: RELIC_NAME[id] ?? `${e.name}의 유품`,
      price: boss ? 4000 + e.firstStage * 250 : hero ? 2400 + e.firstStage * 80 : 700 + e.firstStage * 70,
      fame: boss ? 6 : hero ? 3 : 1,
      afterStage: Math.max(1, e.firstStage),
    };
  })
  .sort((a, b) => a.afterStage - b.afterStage || a.fame - b.fame);

export const TROPHY_MAP: Record<string, TrophyDef> = Object.fromEntries(TROPHIES.map((t) => [t.id, t]));

export function trophyOpen(save: Pick<SaveData, "stageRecords">, id: EnemyId): boolean {
  const t = TROPHY_MAP[id];
  return !!t && highestClearedNormal(save) >= t.afterStage;
}

export function fameOf(owned: readonly string[]): number {
  return owned.reduce((n, id) => n + (TROPHY_MAP[id]?.fame ?? 0), 0);
}

export const FAME_TITLES: { min: number; title: string }[] = [
  { min: 0, title: "이름 없는 던전" },
  { min: 4, title: "소문난 던전" },
  { min: 12, title: "악명 높은 던전" },
  { min: 24, title: "공포의 던전" },
  { min: 40, title: "전설의 던전" },
  { min: 50, title: "심연의 왕좌" },
];

export function fameTitle(fame: number): { title: string; next?: { min: number; title: string } } {
  let i = 0;
  for (let k = 0; k < FAME_TITLES.length; k++) if (fame >= FAME_TITLES[k].min) i = k;
  return { title: FAME_TITLES[i].title, next: FAME_TITLES[i + 1] };
}

export const FAME_MAX = TROPHIES.reduce((n, t) => n + t.fame, 0);
