import { loadGameSave, saveGameProgress } from "@/lib/gameStorage";
import { STAGE_COUNT } from "./data/stages";

/**
 * 던전 제작자 디펜스 세이브 데이터
 * 저장/불러오기는 반드시 공용 세이브 어댑터(`@/lib/gameStorage`)를 거친다.
 * (5단계에서 DB 저장으로 교체되어도 이 파일은 수정할 필요가 없다)
 */

export const GAME_ID = "dungeon-defense";

export interface DungeonDefenseSave {
  /** 클리어한 스테이지 번호 목록 */
  clearedStages: number[];
  /** 최고 클리어 단계 (0 = 기록 없음) */
  bestStage: number;
  /** 🧪 테스트 모드: 전 스테이지 해금 */
  testMode: boolean;
}

export const EMPTY_SAVE: DungeonDefenseSave = { clearedStages: [], bestStage: 0, testMode: false };

function sanitize(raw: Partial<DungeonDefenseSave> | null | undefined): DungeonDefenseSave {
  const cleared = Array.isArray(raw?.clearedStages)
    ? [...new Set(raw.clearedStages.filter((n) => Number.isInteger(n) && n >= 1 && n <= STAGE_COUNT))].sort((a, b) => a - b)
    : [];
  const best = Math.max(0, Math.min(STAGE_COUNT, Number(raw?.bestStage) || 0), ...cleared);
  return { clearedStages: cleared, bestStage: best, testMode: !!raw?.testMode };
}

export async function loadDungeonSave(): Promise<DungeonDefenseSave> {
  return sanitize(await loadGameSave<Partial<DungeonDefenseSave>>(GAME_ID, EMPTY_SAVE));
}

export async function writeDungeonSave(save: DungeonDefenseSave): Promise<void> {
  const clean = sanitize(save);
  // bestScore = 최고 클리어 단계 → 로비 카드 표시에 사용
  await saveGameProgress(GAME_ID, clean, clean.bestStage);
}

/** 스테이지 클리어 기록 반영 (순수 함수) */
export function withStageCleared(save: DungeonDefenseSave, stage: number): DungeonDefenseSave {
  return sanitize({
    ...save,
    clearedStages: [...save.clearedStages, stage],
    bestStage: Math.max(save.bestStage, stage),
  });
}

/** 선택 가능한 최고 스테이지 */
export function maxUnlockedStage(save: DungeonDefenseSave): number {
  return save.testMode ? STAGE_COUNT : Math.min(STAGE_COUNT, save.bestStage + 1);
}
