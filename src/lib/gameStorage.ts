/**
 * 만능 세이브 어댑터 — 모든 게임이 공용으로 사용
 *
 * 현재: 브라우저 localStorage (`arcade_save_${gameId}`)
 * 5단계: 로그인 상태면 `/api/saves` DB 호출로 이 파일의 내부 구현만 교체한다.
 *        외부 인터페이스(async 함수 시그니처)는 그대로 유지되므로 게임 코드는 수정할 필요가 없다.
 */

const STORAGE_PREFIX = "arcade_save_";
const SAVE_VERSION = 1;

/** 저장소에 실제로 기록되는 봉투 형식 (DB 스키마와 동일하게 유지할 것) */
export interface SaveEnvelope<T> {
  version: number;
  gameId: string;
  data: T;
  bestScore: number | null;
  updatedAt: string;
}

function storageKey(gameId: string): string {
  return `${STORAGE_PREFIX}${gameId}`;
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    // 프라이빗 모드 / 차단된 저장소
    return null;
  }
}

async function readEnvelope<T>(gameId: string): Promise<SaveEnvelope<T> | null> {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(storageKey(gameId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SaveEnvelope<T>;
    if (!parsed || typeof parsed !== "object" || parsed.gameId !== gameId) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * 게임 세이브 불러오기
 * @param gameId 레지스트리의 게임 id
 * @param fallback 세이브가 없거나 손상되었을 때 반환할 기본값
 */
export async function loadGameSave<T>(gameId: string, fallback: T): Promise<T> {
  const envelope = await readEnvelope<T>(gameId);
  return envelope ? envelope.data : fallback;
}

/**
 * 게임 진행 상황 저장
 * @param bestScore 넘기면 기존 최고 점수와 비교해 더 높은 값만 유지한다
 */
export async function saveGameProgress<T>(
  gameId: string,
  saveData: T,
  bestScore?: number,
): Promise<void> {
  const storage = getStorage();
  if (!storage) return;

  const previous = await readEnvelope<T>(gameId);
  const prevBest = previous?.bestScore ?? null;
  const nextBest =
    bestScore === undefined ? prevBest : prevBest === null ? bestScore : Math.max(prevBest, bestScore);

  const envelope: SaveEnvelope<T> = {
    version: SAVE_VERSION,
    gameId,
    data: saveData,
    bestScore: nextBest,
    updatedAt: new Date().toISOString(),
  };

  try {
    storage.setItem(storageKey(gameId), JSON.stringify(envelope));
  } catch {
    // 용량 초과 등 — 세이브 실패가 게임 진행을 막지 않도록 무시
  }
}

/** 최고 점수 조회 (로비 카드 표시용) */
export async function loadBestScore(gameId: string): Promise<number | null> {
  const envelope = await readEnvelope<unknown>(gameId);
  return envelope?.bestScore ?? null;
}

/** 세이브 삭제 */
export async function clearGameSave(gameId: string): Promise<void> {
  getStorage()?.removeItem(storageKey(gameId));
}
