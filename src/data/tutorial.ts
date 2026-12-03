/**
 * 1-1 튜토리얼 추천 배치 (SPEC §2.4) — 최초 클리어 전 1-1 에서 맵 위 마커로 안내한다.
 * 좌표는 드롭 지점(가상 360x640)이며 실제 위치는 배치 규칙(바닥 클램핑 / 벽 스냅)으로 다시 판정한다.
 * 헤드리스 시뮬레이션(Lv.1, 정비 추가 배치 포함) 20회 전승·무통과를 확인한 배치 — 두 번째 굽이에 화력을 모은다.
 */
import type { PlaceableRef } from "../engine/placement";
import type { Vec2 } from "../types/game";

export interface TutorialSpot {
  ref: PlaceableRef;
  at: Vec2;
}

/** 전투 시작 전 배치 */
export const TUTORIAL_SPOTS: TutorialSpot[] = [
  { ref: { kind: "TRAP", id: "arrow-turret" }, at: { x: 205, y: 234 } },
  { ref: { kind: "TRAP", id: "arrow-turret" }, at: { x: 303, y: 291 } },
  { ref: { kind: "MONSTER", id: "skeleton" }, at: { x: 235, y: 246 } },
  { ref: { kind: "MONSTER", id: "goblin" }, at: { x: 213, y: 262 } },
  { ref: { kind: "MONSTER", id: "spider" }, at: { x: 267, y: 279 } },
  { ref: { kind: "MONSTER", id: "bat" }, at: { x: 212, y: 250 } },
];

/** 정비 단계(웨이브 1·2·3 이후) 추가 배치 추천 */
export const TUTORIAL_WAVE_SPOTS: TutorialSpot[][] = [
  [
    { ref: { kind: "TRAP", id: "mine" }, at: { x: 277.65, y: 308.15 } },
    { ref: { kind: "MONSTER", id: "mud-golem" }, at: { x: 176.25, y: 297.51 } },
  ],
  [
    { ref: { kind: "TRAP", id: "arrow-turret" }, at: { x: 236.25, y: 226.24 } },
    { ref: { kind: "MONSTER", id: "skeleton" }, at: { x: 293.54, y: 263.88 } },
  ],
  [
    { ref: { kind: "TRAP", id: "mine" }, at: { x: 180.43, y: 230.5 } },
    { ref: { kind: "MONSTER", id: "goblin" }, at: { x: 228.44, y: 253.06 } },
  ],
];

export const TUTORIAL_STAGE_KEY = "NORMAL-1";
