/**
 * 스킬 4종 (SPEC §10)
 *
 * - 일반 1-10 / 2-10 / 3-10 / 4-10 최초 클리어 시 1개씩 획득 (강화 없음)
 * - 최대 2개 사전 장착, 스테이지(전투)당 스킬마다 1회 사용
 * - 준비 시간: 웨이브 진행 시간(정비 단계 제외) 누적이 준비 시간에 도달해야 사용 가능
 * - 피해 = 대상 최대 HP 비율 (일반 모험가 최대 20%, 영웅·층 보스 최대 10%)
 */

import type { SkillId } from "../types/game";

export interface SkillDef {
  id: SkillId;
  name: string;
  /** 성격 한 줄 */
  role: string;
  description: string;
  /** 획득 조건: 일반 스테이지 S 최초 클리어 */
  unlockStage: number;
  /** 준비 시간 (웨이브 진행 초) */
  readySec: number;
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
    unlockStage: 10,
    readySec: 20,
    radius: 55,
    basicRatio: 0.2,
    heroRatio: 0.1,
  },
  "chain-lightning": {
    id: "chain-lightning",
    name: "천둥번개",
    role: "연쇄 · 다수 견제",
    description: "지정 지점에서 가장 가까운 모험가에게 낙뢰 후 최대 6명까지 튕긴다. 튕길 때마다 피해 20% 감소.",
    unlockStage: 20,
    readySec: 15,
    radius: 90,
    basicRatio: 0.16,
    heroRatio: 0.08,
  },
  "frost-storm": {
    id: "frost-storm",
    name: "서리 폭풍",
    role: "둔화 · 발 묶기",
    description: "지정 범위를 얼려 피해를 주고 5초간 이동속도를 60% 낮춘다.",
    unlockStage: 30,
    readySec: 25,
    radius: 85,
    basicRatio: 0.08,
    heroRatio: 0.04,
  },
  tornado: {
    id: "tornado",
    name: "토네이도",
    role: "광범위 · 밀어내기",
    description: "넓은 범위에 2초간 회오리가 몰아쳐 모험가를 경로 뒤로 밀어내고 피해를 준다.",
    unlockStage: 40,
    readySec: 30,
    radius: 140,
    basicRatio: 0.1,
    heroRatio: 0.05,
  },
};

export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

/** 장착 가능 수 */
export const MAX_EQUIPPED_SKILLS = 2;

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

/** 일반 S 최초 클리어 기록으로 획득한 스킬 */
export function unlockedSkills(isCleared: (stage: number) => boolean): SkillId[] {
  return SKILL_IDS.filter((id) => isCleared(SKILLS[id].unlockStage));
}
