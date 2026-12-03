"use client";

import { Hammer, Map as MapIcon } from "lucide-react";

import { useGameStore } from "@/store/useGameStore";
import type { Scene } from "@/types/game";

import { GameButton, OverlayButtons, SceneTopBar } from "../ui/GameUI";

const TITLE: Partial<Record<Scene, string>> = { DEPLOY: "던전 배치", BATTLE: "전투", RESULT: "결과" };

/** 다음 단계(배치/전투/결과)에서 구현될 씬의 임시 화면 */
export function PendingScene({ scene }: { scene: Scene }) {
  const changeScene = useGameStore((s) => s.changeScene);
  const selected = useGameStore((s) => s.selectedStage);
  return (
    <div className="absolute inset-0 flex flex-col bg-crypt">
      <SceneTopBar title={TITLE[scene] ?? scene} onBack={() => changeScene("BARRACKS")} right={<OverlayButtons />} />
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-8 text-center">
        <MapIcon className="size-10 text-amber-500/70" />
        <p className="text-[15px] font-extrabold text-bone">{TITLE[scene]} 준비 중</p>
        <p className="text-[11px] text-ash">
          {selected ? `출전 스테이지 S=${selected.index} (${selected.difficulty === "ADVANCED" ? "고급" : "일반"})` : ""}
          <br />
          자유 배치 Canvas 는 다음 단계에서 구현됩니다.
        </p>
      </div>
      <div className="flex gap-2 p-3">
        <GameButton className="h-12 flex-1 text-sm" onClick={() => changeScene("STAGE_SELECT")}>
          <MapIcon className="size-4" /> 스테이지
        </GameButton>
        <GameButton variant="primary" className="h-12 flex-1 text-sm" onClick={() => changeScene("BARRACKS")}>
          <Hammer className="size-4" /> 병영
        </GameButton>
      </div>
    </div>
  );
}
