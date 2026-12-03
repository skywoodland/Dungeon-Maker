"use client";

/**
 * 전역 씬 머신 라우터 (SPEC §1.2) — URL 라우팅 / 상단 탭 없음.
 * currentScene 하나만 마운트한다. 페이드는 GameViewport 오버레이가 담당.
 */

import { useGameStore } from "@/store/useGameStore";

import { DungeonStage } from "./DungeonStage";
import { BarracksScene } from "./scenes/BarracksScene";
import { LoadingScene } from "./scenes/LoadingScene";
import { PendingScene } from "./scenes/PendingScene";
import { StageSelectScene } from "./scenes/StageSelectScene";
import { TitleScene } from "./scenes/TitleScene";

export function SceneRouter() {
  const scene = useGameStore((s) => s.currentScene);
  switch (scene) {
    case "LOADING":
      return <LoadingScene />;
    case "TITLE":
      return <TitleScene />;
    case "STAGE_SELECT":
      return <StageSelectScene />;
    case "BARRACKS":
      return <BarracksScene />;
    // DEPLOY ↔ BATTLE 은 같은 위치·같은 컴포넌트 → 같은 인스턴스(Canvas 유지)로 심리스 전환
    case "DEPLOY":
    case "BATTLE":
      return <DungeonStage mode={scene} />;
    case "RESULT":
      return <PendingScene scene={scene} />;
  }
}
