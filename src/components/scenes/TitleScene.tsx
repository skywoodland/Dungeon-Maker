"use client";

import { Play, RotateCcw, Share, Swords, X } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { canFullscreen, isIos, isStandalone } from "@/engine/pwa";

import { useGameStore } from "@/store/useGameStore";

import { Dialog, GameButton, OverlayButtons } from "../ui/GameUI";
import { DungeonBackdrop, GameLogo } from "./DungeonBackdrop";

const noSubscribe = () => () => {};

/** iPhone Safari 는 전체 화면 API 가 없어 '홈 화면에 추가' 해야 주소창 없이 실행된다 */
function IosInstallHint() {
  const show = useSyncExternalStore(noSubscribe, () => isIos() && !isStandalone() && !canFullscreen(), () => false);
  const [closed, setClosed] = useState(false);
  if (!show || closed) return null;
  return (
    <div className="absolute top-3 left-3 z-10 flex max-w-[300px] items-start gap-2 rounded-lg border border-amber-700/50 bg-black/80 px-2.5 py-2 text-[10.5px] leading-snug text-bone shadow-lg">
      <Share className="mt-0.5 size-3.5 shrink-0 text-amber-300" />
      <p>
        <b className="text-amber-200">전체 화면으로 하려면</b>
        <br />
        Safari 공유 버튼 → <b>홈 화면에 추가</b> 후 홈 화면 아이콘으로 실행하세요.
      </p>
      <button type="button" aria-label="닫기" className="-mt-0.5 -mr-1 p-0.5 text-ash" onClick={() => setClosed(true)}>
        <X className="size-3.5" />
      </button>
    </div>
  );
}

/** TITLE — [새 게임] / [이어하기] (세이브 없으면 비활성) */
export function TitleScene() {
  const hasSave = useGameStore((s) => s.hasProgress());
  const changeScene = useGameStore((s) => s.changeScene);
  const requestNewGame = useGameStore((s) => s.requestNewGame);
  const confirming = useGameStore((s) => s.confirmingNewGame);
  const confirmNewGame = useGameStore((s) => s.confirmNewGame);
  const cancelNewGame = useGameStore((s) => s.cancelNewGame);

  const onNewGame = () => {
    if (requestNewGame()) changeScene("STAGE_SELECT");
  };

  return (
    <div className="absolute inset-0 flex flex-col items-center">
      <DungeonBackdrop />
      <IosInstallHint />

      <div className="relative flex w-full justify-end p-3">
        <OverlayButtons />
      </div>

      <div className="relative -mt-4">
        <GameLogo />
      </div>

      <div className="relative mt-auto mb-[34px] flex w-[248px] flex-col gap-2.5">
        {hasSave ? (
          <>
            <GameButton variant="primary" className="h-[52px] w-full text-[17px] animate-pulse-glow" onClick={() => changeScene("STAGE_SELECT")}>
              <Play className="size-4 fill-current" /> 이어하기
            </GameButton>
            <GameButton className="h-[52px] w-full text-[17px]" onClick={onNewGame}>
              <Swords className="size-4" /> 새 게임
            </GameButton>
          </>
        ) : (
          <>
            {/* 저장 데이터가 없으면 [새 게임]이 주 버튼, [이어하기]는 아래에 비활성 */}
            <GameButton variant="primary" className="h-[52px] w-full text-[17px] animate-pulse-glow" onClick={onNewGame}>
              <Swords className="size-4" /> 새 게임
            </GameButton>
            <GameButton className="h-[44px] w-full text-[15px]" disabled>
              <Play className="size-4 fill-current" /> 이어하기
            </GameButton>
          </>
        )}
        <p className="text-center text-[10px] text-ash/70">{hasSave ? "저장된 던전이 있습니다" : "저장된 던전이 없습니다"}</p>
      </div>

      <p className="absolute right-3 bottom-2 font-mono text-[9px] tracking-widest text-ash/40">v2.1 · LANDSCAPE 16:9</p>

      {confirming ? (
        <Dialog onClose={cancelNewGame}>
          <div className="flex flex-col items-center text-center">
            <RotateCcw className="size-7 text-red-400" />
            <p className="mt-2 text-[15px] font-extrabold text-bone">새 게임을 시작할까요?</p>
            <p className="mt-1 text-[12px] leading-snug text-ash">기존 던전 진행 기록이 모두 사라집니다.</p>
            <div className="mt-4 flex w-full gap-2">
              <GameButton className="h-10 flex-1 text-sm" onClick={cancelNewGame}>
                취소
              </GameButton>
              <GameButton
                variant="danger"
                className="h-10 flex-1 text-sm"
                onClick={() => {
                  confirmNewGame();
                  changeScene("STAGE_SELECT");
                }}
              >
                새로 시작
              </GameButton>
            </div>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}
