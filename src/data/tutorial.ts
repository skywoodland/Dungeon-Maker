/**
 * 1-1 튜토리얼 추천 배치 (SPEC §2.4) — 최초 클리어 전 1-1 에서 맵 위 마커로 안내한다.
 * 좌표는 드롭 지점(가로형 맵 월드 1000x400)이며 실제 위치는 배치 규칙(바닥 클램핑 / 벽 스냅)으로 다시 판정한다.
 * 헤드리스 시뮬레이션(Lv.1, 정비 추가 배치 포함) 20회 전승·무통과를 확인한 배치 — 두 번째 굽이(아래쪽 굴길 입구)에 화력을 모은다.
 */
import type { PlaceableRef } from "../engine/placement";
import type { Vec2 } from "../types/game";

export interface TutorialSpot {
  ref: PlaceableRef;
  at: Vec2;
}

/** 전투 시작 전 배치 (함정 3 + 일반 6 — 1-1 쿼터 전부) */
export const TUTORIAL_SPOTS: TutorialSpot[] = [
  { ref: { kind: "TRAP", id: "arrow-turret" }, at: { x: 250, y: 300 } },
  { ref: { kind: "TRAP", id: "arrow-turret" }, at: { x: 420, y: 250 } },
  { ref: { kind: "TRAP", id: "mine" }, at: { x: 300, y: 200 } },
  { ref: { kind: "MONSTER", id: "mud-golem" }, at: { x: 420, y: 310 } },
  { ref: { kind: "MONSTER", id: "skeleton" }, at: { x: 385, y: 290 } },
  { ref: { kind: "MONSTER", id: "goblin" }, at: { x: 380, y: 335 } },
  { ref: { kind: "MONSTER", id: "spider" }, at: { x: 470, y: 365 } },
  { ref: { kind: "MONSTER", id: "bat" }, at: { x: 400, y: 320 } },
  { ref: { kind: "MONSTER", id: "skeleton" }, at: { x: 455, y: 300 } },
];

/** 정비 단계(웨이브 1·2·3 이후) 추가 배치 추천 */
export const TUTORIAL_WAVE_SPOTS: TutorialSpot[][] = [
  [
    { ref: { kind: "TRAP", id: "arrow-turret" }, at: { x: 330, y: 365 } },
    { ref: { kind: "MONSTER", id: "goblin" }, at: { x: 495, y: 320 } },
  ],
  [
    { ref: { kind: "TRAP", id: "mine" }, at: { x: 300, y: 150 } },
    { ref: { kind: "MONSTER", id: "mud-golem" }, at: { x: 530, y: 300 } },
  ],
  [
    { ref: { kind: "TRAP", id: "mine" }, at: { x: 230, y: 90 } },
    { ref: { kind: "MONSTER", id: "spider" }, at: { x: 560, y: 260 } },
  ],
];

export const TUTORIAL_STAGE_KEY = "NORMAL-1";
