"use client";

/**
 * 전역 씬 머신 라우터 (SPEC_V4 §1.2) — URL 라우팅 / 상단 탭 없음.
 * currentScene 하나만 마운트한다. 페이드는 GameViewport 오버레이가 담당.
 */

import { useGameStore } from "@/store/useGameStore";

import { BattleScene } from "./battle/BattleScene";
import { LegionScene } from "./scenes/LegionScene";
import { LoadingScene } from "./scenes/LoadingScene";
import { TalentScene } from "./scenes/TalentScene";
import { TitleScene } from "./scenes/TitleScene";
import { WorldScene } from "./scenes/WorldScene";

export function SceneRouter() {
  const scene = useGameStore((s) => s.currentScene);
  const stage = useGameStore((s) => s.selectedStage);
  const nonce = useGameStore((s) => s.battleNonce);
  switch (scene) {
    case "LOADING":
      return <LoadingScene />;
    case "TITLE":
      return <TitleScene />;
    case "WORLD":
      return <WorldScene />;
    case "LEGION":
      return <LegionScene />;
    case "TALENT":
      return <TalentScene />;
    case "BATTLE":
      // 다시 시작 · 다음 스테이지는 새 인스턴스
      return stage ? <BattleScene key={`${stage.difficulty}-${stage.index}-${nonce}`} stage={stage} /> : null;
  }
}
