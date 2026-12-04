/**
 * 군주 스킬 6종 (SPEC_V3 §10)
 *
 * - 군주마다 고유 스킬 2개 (군주 정의의 skills 슬롯), 재사용 대기시간마다 반복 사용
 * - 전투 시작 시 대기시간의 절반부터 시작
 * - 피해 = 대상 최대 HP 비율 (일반 모험가 / 영웅·층 보스), 군주 Lv.20 이면 x1.5
 */

import type { SkillId } from "../types/game";

export interface SkillDef {
  id: SkillId;
  name: string;
  /** 성격 한 줄 */
  role: string;
  description: string;
  /** true 면 조준 없이 군주 위치에서 즉시 발동 (사냥의 포효) */
  selfCast?: boolean;
  /** 효과 반경 (px) — 연쇄 번개는 첫 대상 탐색 반경 */
  radius: number;
  /** 일반 모험가 대상 최대 HP 피해 비율 (합계) */
  basicRatio: number;
  /** 영웅 · 층 보스 대상 최대 HP 피해 비율 (합계) */
  heroRatio: number;
}

export const SKILLS: Record<SkillId, SkillDef> = {
  meteor: {
    id: "meteor",
    name: "메테오",
    role: "단일 범위 · 최대 피해",
    description: "지정한 좁은 지점에 0.8초 뒤 운석이 떨어진다. 범위는 좁지만 피해가 가장 크다.",
    radius: 55,
    basicRatio: 0.2,
    heroRatio: 0.1,
  },
  "chain-lightning": {
    id: "chain-lightning",
    name: "천둥번개",
    role: "연쇄 · 다수 견제",
    description: "지정 지점에서 가장 가까운 모험가에게 낙뢰 후 최대 6명까지 튕긴다. 튕길 때마다 피해 20% 감소.",
    radius: 90,
    basicRatio: 0.16,
    heroRatio: 0.08,
  },
  "frost-storm": {
    id: "frost-storm",
    name: "서리 폭풍",
    role: "둔화 · 발 묶기",
    description: "지정 범위를 얼려 피해를 주고 5초간 이동속도를 60% 낮춘다.",
    radius: 85,
    basicRatio: 0.08,
    heroRatio: 0.04,
  },
  tornado: {
    id: "tornado",
    name: "토네이도",
    role: "광범위 · 밀어내기",
    description: "넓은 범위에 2초간 회오리가 몰아쳐 모험가를 경로 뒤로 밀어내고 피해를 준다.",
    radius: 140,
    basicRatio: 0.1,
    heroRatio: 0.05,
  },
  roar: {
    id: "roar",
    name: "사냥의 포효",
    role: "강화 · 군단 공격력",
    description: "군주 주변 150 안의 아군 공격력을 6초간 35% 높인다.",
    selfCast: true,
    radius: 150,
    basicRatio: 0,
    heroRatio: 0,
  },
  entangle: {
    id: "entangle",
    name: "뿌리 속박",
    role: "제어 · 발 묶기",
    description: "지정 범위의 모험가를 2.5초간 뿌리로 묶고 피해를 준다.",
    radius: 90,
    basicRatio: 0.06,
    heroRatio: 0.03,
  },
};

export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

/** 사냥의 포효 */
export const ROAR_ATK_BONUS = 0.35;
export const ROAR_SEC = 6;
/** 뿌리 속박 */
export const ENTANGLE_ROOT_SEC = 2.5;
/** 군주 Lv.10 재사용 대기 -20%, Lv.20 위력 x1.5 */
export const LORD_LV10_COOLDOWN = 0.8;
export const LORD_LV20_POWER = 1.5;

/** 연쇄 번개: 최대 대상 수 / 튕김 거리 / 튕김당 감쇠 */
export const CHAIN_MAX_TARGETS = 6;
export const CHAIN_JUMP_RANGE = 110;
export const CHAIN_DECAY = 0.8;
/** 서리 폭풍 둔화 지속 */
export const FROST_SLOW_SEC = 5;
/** 토네이도 지속 / 초당 밀어내기 */
export const TORNADO_SEC = 2;
export const TORNADO_PUSH_PER_SEC = 22;
/** 메테오 낙하 지연 */
export const METEOR_DELAY_SEC = 0.8;
/** 조준 중 시간 배율 */
export const SKILL_AIM_TIME_SCALE = 0.3;

