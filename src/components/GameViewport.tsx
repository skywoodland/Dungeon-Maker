"use client";

/**
 * 9:16 모바일 게임 뷰포트 (SPEC §1.1)
 *
 * - 루트: h-dvh w-screen overflow-hidden select-none + 레터박스 #0a0a0c
 * - 스테이지: 가상 좌표 360x640 을 화면에 맞춰 transform: scale 로 확대/축소 (모든 씬은 360x640 기준으로 설계)
 * - 씬 전환: 0.2초 검은 페이드 오버레이 (store.transitioning)
 * - 도감 / 설정: 씬을 이탈하지 않는 오버레이 모달
 */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { LETTERBOX_COLOR, SCENE_FADE_SEC, VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from "@/data/balance";
import { initSound, syncSoundSettings } from "@/engine/sound";
import { useGameStore } from "@/store/useGameStore";

import { CodexModal } from "./modals/CodexModal";
import { SettingsModal } from "./modals/SettingsModal";

export function GameViewport({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number | null>(null);

  const transitioning = useGameStore((s) => s.transitioning);
  const overlay = useGameStore((s) => s.overlay);
  const muted = useGameStore((s) => s.settings.muted);
  const sfxVolume = useGameStore((s) => s.settings.sfxVolume);

  // Web Audio 효과음: 첫 입력 시 컨텍스트 해제 + 설정 모달 음소거/볼륨 연동
  useEffect(() => initSound(), []);
  useEffect(() => syncSoundSettings({ muted, sfxVolume }), [muted, sfxVolume]);

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = el;
      setScale(Math.min(w / VIRTUAL_WIDTH, h / VIRTUAL_HEIGHT));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={rootRef}
      className="relative h-dvh w-screen overflow-hidden select-none bg-[#0a0a0c]"
      style={{ backgroundColor: LETTERBOX_COLOR }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        className="absolute top-1/2 left-1/2 overflow-hidden bg-abyss text-bone shadow-[0_0_60px_rgb(0_0_0/0.9)]"
        style={{
          width: VIRTUAL_WIDTH,
          height: VIRTUAL_HEIGHT,
          transform: `translate(-50%, -50%) scale(${scale ?? 1})`,
          visibility: scale === null ? "hidden" : "visible",
        }}
      >
        {/* 현재 씬 */}
        <div className="absolute inset-0">{children}</div>

        {/* 공통 오버레이 모달 (씬 유지) */}
        {overlay === "SETTINGS" ? <SettingsModal /> : null}
        {overlay === "CODEX" ? <CodexModal /> : null}

        {/* 씬 전환 페이드 (0.2초) — 전환 중에는 입력 차단 */}
        <div
          aria-hidden
          className="absolute inset-0 z-[100] bg-black transition-opacity ease-linear"
          style={{
            opacity: transitioning ? 1 : 0,
            transitionDuration: `${SCENE_FADE_SEC}s`,
            pointerEvents: transitioning ? "auto" : "none",
          }}
        />
      </div>
    </div>
  );
}
