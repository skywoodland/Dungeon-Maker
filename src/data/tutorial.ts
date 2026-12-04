/**
 * 1-1 튜토리얼 (SPEC_V3 §2.4) — 최초 클리어 전 1-1 에서 단계 배너와 추천 배치 마커로 안내한다.
 * 추천 배치는 시작 마력 14 안에서만 (화살 포탑 5 + 머드 골렘 4 + 고블린 4 = 13).
 * 좌표는 드롭 지점(가로형 맵 월드 1000x400)이며 실제 위치는 배치 규칙으로 다시 판정한다.
 */
import type { PlaceableRef } from "../engine/placement";
import type { Vec2 } from "../types/game";

export interface TutorialSpot {
  ref: PlaceableRef;
  at: Vec2;
}

export const TUTORIAL_SPOTS: TutorialSpot[] = [
  { ref: { kind: "TRAP", id: "arrow-turret" }, at: { x: 420, y: 250 } },
  { ref: { kind: "MONSTER", id: "mud-golem" }, at: { x: 420, y: 310 } },
  { ref: { kind: "MONSTER", id: "goblin" }, at: { x: 385, y: 330 } },
];

export const TUTORIAL_STAGE_KEY = "NORMAL-1";

/** 단계 배너 문구 */
export const TUTORIAL_STEPS = [
  "카드를 끌어 몬스터를 배치하세요",
  "[전투 시작]을 누르세요",
  "마력이 차면 카드를 끌어 실시간으로 소환하세요",
  "빈 바닥을 탭하면 군주가 그곳으로 이동합니다",
  "[다음 웨이브]로 일찍 부르면 보너스 마력!",
] as const;
