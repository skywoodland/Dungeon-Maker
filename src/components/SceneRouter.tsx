"use client";

/**
 * 전역 씬 머신 라우터 (SPEC §1.2) — URL 라우팅 / 상단 탭 없음.
 * currentScene 하나만 마운트한다. 페이드는 GameViewport 오버레이가 담당.
 */

import { useGameStore } from "@/store/useGameStore";

import { DungeonStage } from "./DungeonStage";
import { BarracksScene } from "./scenes/BarracksScene";
import { LoadingScene } from "./scenes/LoadingScene";
import { StageSelectScene } from "./scenes/StageSelectScene";
import { TitleScene } from "./scenes/TitleScene";

export function SceneRouter() {
  const scene = useGameStore((s) => s.currentScene);
  const stage = useGameStore((s) => s.selectedStage);
  // 스테이지가 바뀌면(다음 스테이지) 새 인스턴스로 배치 프리셋을 다시 불러온다
  const stageId = stage ? `${stage.difficulty}-${stage.index}` : "none";
  switch (scene) {
    case "LOADING":
      return <LoadingScene />;
    case "TITLE":
      return <TitleScene />;
    case "STAGE_SELECT":
      return <StageSelectScene />;
    case "BARRACKS":
      return <BarracksScene />;
    // DEPLOY → BATTLE → RESULT(→ 재도전 DEPLOY) 는 같은 인스턴스(Canvas 유지)로 심리스 전환
    case "DEPLOY":
    case "BATTLE":
    case "RESULT":
      return <DungeonStage key={stageId} mode={scene} />;
  }
}
