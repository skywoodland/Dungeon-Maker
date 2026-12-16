"use client";

import { ArrowUp, Download, RotateCcw, Share, SquarePlus } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import {
  canPromptInstall,
  closeIosGuide,
  detectInAppBrowser,
  isIos,
  isIosGuideClosed,
  isStandalone,
  promptInstall,
  subscribeInstall,
} from "@/engine/pwa";

import { fameOf, fameTitle } from "@/data/trophies";
import { useGameStore } from "@/store/useGameStore";

import { Dialog, GameButton, SideIcon, tapFeedback } from "../ui/GameUI";
import { GameIcon } from "../ui/GameIcons";
import { TitleEmblem } from "../ui/TitleEmblem";
import { TitleClashArt } from "./TitleClash";
import { asset } from "@/lib/basePath";
import { armResume, clearSnap, loadSnap } from "@/lib/battleSnap";

const noSubscribe = () => () => {};

/** Android·PC: 설치 프롬프트가 준비되면 첫 화면에 바로 '앱으로 설치' 버튼 */
function InstallButton() {
  const show = useSyncExternalStore(subscribeInstall, () => canPromptInstall() && !isStandalone(), () => false);
  if (!show) return null;
  return (
    <GameButton variant="primary" className="h-9 px-3 text-[12px]" onClick={() => void promptInstall()}>
      <Download className="size-3.5" /> 앱으로 설치 · 전체 화면
    </GameButton>
  );
}

/**
 * iPhone Safari: 설치 프롬프트가 없으므로 공유 → '홈 화면에 추가' 단계를 짚어 준다.
 * 가로 화면 Safari 는 툴바가 위쪽에 있어 화살표는 위를 가리킨다. 한 번 닫으면 다시 띄우지 않는다.
 */
function IosInstallGuide() {
  const eligible = useSyncExternalStore(
    noSubscribe,
    () => isIos() && !isStandalone() && !detectInAppBrowser() && !isIosGuideClosed(),
    () => false,
  );
  const [closed, setClosed] = useState(false);
  if (!eligible || closed) return null;
  const close = () => {
    closeIosGuide();
    setClosed(true);
  };
  return (
    <div className="absolute inset-0 z-20 bg-black/55" onClick={close}>
      <div className="absolute top-1 right-[150px] flex flex-col items-center text-amber-300">
        <ArrowUp className="size-7 animate-bounce" strokeWidth={3} />
        <span className="text-[11.5px] font-bold">Safari 공유 버튼</span>
      </div>
      <div
        className="absolute top-1/2 left-1/2 w-[400px] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-amber-700/60 bg-gradient-to-b from-stone-900 to-black p-4 text-bone shadow-[0_0_40px_rgb(0_0_0/0.8)]"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-center text-[15px] font-black text-amber-200">앱처럼 전체 화면으로 즐기기</p>
        <p className="mt-0.5 text-center text-[12px] text-ash">주소창 없이 홈 화면 아이콘으로 바로 실행돼요</p>
        <ol className="mt-3 flex gap-2 text-[12px] leading-snug">
          <li className="flex flex-1 flex-col items-center gap-1.5 rounded-lg bg-black/40 p-2 text-center">
            <span className="flex size-9 items-center justify-center rounded-lg bg-stone-800 text-sky-400">
              <Share className="size-5" />
            </span>
            <span>
              <b className="text-amber-200">1.</b> Safari <b>공유</b> 버튼
              <br />
              <span className="text-[11.5px] text-ash">(안 보이면 ⋯ 메뉴 → 공유)</span>
            </span>
          </li>
          <li className="flex flex-1 flex-col items-center gap-1.5 rounded-lg bg-black/40 p-2 text-center">
            <span className="flex size-9 items-center justify-center rounded-lg bg-stone-800 text-bone">
              <SquarePlus className="size-5" />
            </span>
            <span>
              <b className="text-amber-200">2.</b> <b>홈 화면에 추가</b>
              <br />
              <span className="text-[11.5px] text-ash">(목록을 아래로 내려서)</span>
            </span>
          </li>
          <li className="flex flex-1 flex-col items-center gap-1.5 rounded-lg bg-black/40 p-2 text-center">
            <span className="flex size-9 items-center justify-center overflow-hidden rounded-lg bg-stone-800">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={asset("/icons/icon-192.png")} alt="" className="size-9" />
            </span>
            <span>
              <b className="text-amber-200">3.</b> 홈 화면 <b>아이콘</b>으로 실행
            </span>
          </li>
        </ol>
        <GameButton className="mt-3 h-9 w-full text-xs" onClick={close}>
          확인
        </GameButton>
      </div>
    </div>
  );
}

/** TITLE — [새 게임] / [이어하기] (세이브 없으면 비활성) */
export function TitleScene() {
  const hasSave = useGameStore((s) => s.hasProgress());
  const changeScene = useGameStore((s) => s.changeScene);
  const resetSave = useGameStore((s) => s.resetSave);
  const trophies = useGameStore((s) => s.trophies);
  const openOverlay = useGameStore((s) => s.openOverlay);
  const fame = fameOf(trophies);
  const [confirming, setConfirming] = useState(false);
  const cancelNewGame = () => setConfirming(false);
  const confirmNewGame = () => {
    resetSave();
    setConfirming(false);
  };

  const onNewGame = () => {
    if (hasSave) setConfirming(true);
    else changeScene("WORLD");
  };

  const [snap] = useState(() => loadSnap());
  const startStage = useGameStore((s) => s.startStage);
  const resumeBattle = () => {
    if (!snap) return;
    armResume(snap.stageKey);
    if (!startStage(snap.ref)) clearSnap();
  };
  const primary = hasSave ? () => changeScene("WORLD") : onNewGame;
  return (
    <div className="absolute inset-0 flex flex-col items-center">
      <TitleClashArt trophies={trophies} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[30%] bg-gradient-to-t from-black/60 to-transparent" />

      <div className="relative flex w-full items-start justify-between p-2">
        <InstallButton />
        <div className="ml-auto flex gap-1">
          <SideIcon icon="book" label="도감" onClick={() => openOverlay("CODEX")} />
          <SideIcon icon="gear" label="환경설정" onClick={() => openOverlay("SETTINGS")} />
        </div>
      </div>

      <div className="relative -mt-12">
        <TitleEmblem />
      </div>

      {/* 사슬에 매달린 나무 간판 버튼 */}
      <div className="relative mt-1 flex flex-col items-center">
        <svg width="210" height="20" viewBox="0 0 210 20" aria-hidden className="-mb-1">
          {[34, 176].map((x) => (
            <g key={x}>
              {[0, 1, 2].map((i) => (
                <ellipse key={i} cx={x} cy={3 + i * 6} rx="3" ry="4" fill="none" stroke="#1a0e05" strokeWidth="3.4" />
              ))}
              {[0, 1, 2].map((i) => (
                <ellipse key={`h${i}`} cx={x} cy={3 + i * 6} rx="3" ry="4" fill="none" stroke="#c9ccd4" strokeWidth="1.6" />
              ))}
            </g>
          ))}
        </svg>
        <button
          type="button"
          onPointerDown={() => tapFeedback()}
          onClick={primary}
          className="ec-btn ec-btn-gold h-[64px] w-[260px] animate-pulse-glow rounded-[32px] text-[26px]"
        >
          <span className="absolute top-1.5 left-2 size-2 rounded-full bg-gradient-to-b from-[#fff3c4] to-[#8a5a14] ring-1 ring-black" />
          <span className="absolute top-1.5 right-2 size-2 rounded-full bg-gradient-to-b from-[#fff3c4] to-[#8a5a14] ring-1 ring-black" />
          {hasSave ? "이어하기" : "게임 시작"}
        </button>
        {snap ? (
          <button type="button" onPointerDown={() => tapFeedback()} onClick={resumeBattle} className="ec-btn ec-btn-gold mt-2 h-9 w-[260px] text-[14px]">
            {`▶ 이어서 하기 · ${Math.floor((snap.ref.index - 1) / 4) + 1}-${((snap.ref.index - 1) % 4) + 1} 웨이브 ${snap.snap.wave}`}
          </button>
        ) : null}
        {hasSave ? (
          <button type="button" onPointerDown={() => tapFeedback()} onClick={onNewGame} className="ec-btn ec-btn-dark mt-2 h-8 w-[130px] text-[13px]">
            새 게임
          </button>
        ) : null}
      </div>

      {fame > 0 ? (
        <div className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full border-2 border-[#120b06] bg-gradient-to-b from-[#4a3a2a] to-[#1f1812] py-0.5 pr-2.5 pl-1">
          <GameIcon name="trophy" size={18} />
          <span className="ec-text text-[12px]">
            {fameTitle(fame).title} · 명성 {fame}
          </span>
        </div>
      ) : null}
      <p className="ec-text absolute bottom-2 left-1/2 -translate-x-1/2 text-[11.5px] whitespace-nowrap text-stone-200/80">
        {hasSave ? "저장된 던전이 있습니다" : "던전을 지키는 군주가 되어 보세요"} · v4.0
      </p>

      <IosInstallGuide />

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
                  changeScene("WORLD");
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
