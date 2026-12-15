"use client";

/**
 * 16:9 가로형 모바일 게임 뷰포트 (SPEC_V4 §1.1)
 *
 * - 루트: h-dvh w-screen overflow-hidden select-none + 레터박스 #0a0a0c
 * - 스테이지: 가상 좌표 720x405 를 화면에 맞춰 transform: scale 로 확대/축소 (모든 씬은 720x405 기준으로 설계)
 * - 씬 전환: 0.2초 검은 페이드 오버레이 (store.transitioning)
 * - 도감 / 설정: 씬을 이탈하지 않는 오버레이 모달
 */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { LETTERBOX_COLOR, SCENE_FADE_SEC, VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from "@/data/balance";
import { initBgm, setBgm, syncBgmSettings, type BgmTrack } from "@/engine/bgm";
import { autoFullscreenOnFirstTouch, initPwa, tryLandscapeLock } from "@/engine/pwa";
import { initSound, syncSoundSettings } from "@/engine/sound";
import type { Scene } from "@/types/game";
import { useGameStore } from "@/store/useGameStore";

import { InAppBrowserGate } from "./InAppBrowserGate";
import { MissionsModal } from "./modals/MissionsModal";
import { TreasuryModal } from "./modals/TreasuryModal";
import { CodexModal } from "./modals/CodexModal";
import { SettingsModal } from "./modals/SettingsModal";

/** 네이티브 스크롤을 허용하는 영역 (그 밖의 한 손가락 드래그는 브라우저 기본 동작 차단) */
const NATIVE_SCROLL_SELECTOR = ".game-scroll, .dock-scroll, input, textarea, select";

/**
 * 모바일 브라우저 기본 제스처 차단 — 게임 입력(pointer 이벤트)은 그대로 둔다.
 * - iOS Safari 는 viewport `user-scalable=no` 를 무시하므로 gesture* / 멀티터치 touchmove 를 직접 막는다.
 * - 스크롤 영역 밖 드래그는 당겨서 새로고침 · 러버밴드 · 주소창 접힘을 일으키지 않도록 막는다.
 *   (touchmove 를 막아도 pointermove 는 계속 발생하므로 드래그 배치에는 영향 없음)
 * - 데스크톱 트랙패드 핀치(ctrl+wheel)로 페이지가 확대되지 않도록 막는다.
 */
function guardTouchGestures(): () => void {
  const prevent = (e: Event) => e.preventDefault();
  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length > 1) {
      e.preventDefault();
      return;
    }
    const target = e.target instanceof Element ? e.target : null;
    if (!target?.closest(NATIVE_SCROLL_SELECTOR) && e.cancelable) e.preventDefault();
  };
  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey) e.preventDefault();
  };
  const active = { passive: false } as const;
  const gestures = ["gesturestart", "gesturechange", "gestureend"] as const;
  gestures.forEach((g) => document.addEventListener(g, prevent, active));
  document.addEventListener("touchmove", onTouchMove, active);
  document.addEventListener("dblclick", prevent, active);
  document.addEventListener("wheel", onWheel, active);
  return () => {
    gestures.forEach((g) => document.removeEventListener(g, prevent));
    document.removeEventListener("touchmove", onTouchMove);
    document.removeEventListener("dblclick", prevent);
    document.removeEventListener("wheel", onWheel);
  };
}

/** 탭으로 인정하는 손가락 이동 허용치 (화면 px) — 브라우저 click 판정(약 10px)보다 너그럽게 */
const TAP_SLOP_PX = 18;

/**
 * 모바일 탭 보정 — 모든 버튼에 적용.
 * 브라우저의 click 은 손가락이 조금만 미끄러지거나 버튼 밖에서 떼면 조용히 취소돼
 * 작은 버튼(특히 화면 맨 위)이 "잘 안 눌린다". 터치를 직접 추적해
 * 누른 버튼 근처(18px 이내)에서 떼면 그 버튼을 확실히 click 하고, 브라우저 click 은 막아 두 번 눌리지 않게 한다.
 * - 스크롤로 넘어가면(pointercancel) · 많이 움직이면 취소 → 목록 스크롤은 그대로
 * - 직접 포인터를 처리하는 요소는 data-raw-pointer 로 제외
 */
function rescueTaps(): () => void {
  let press: { id: number; x: number; y: number; el: HTMLElement } | null = null;
  let fired: { el: HTMLElement; t: number } | null = null;
  const onDown = (e: PointerEvent) => {
    press = null;
    if (e.pointerType === "mouse" || !e.isPrimary) return;
    const el = e.target instanceof Element ? (e.target.closest("button, [role=button]") as HTMLElement | null) : null;
    if (!el || el.closest("[data-raw-pointer]") || (el as HTMLButtonElement).disabled) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, el };
  };
  const onMove = (e: PointerEvent) => {
    if (press && press.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > TAP_SLOP_PX) press = null;
  };
  const onCancel = (e: PointerEvent) => {
    if (press?.id === e.pointerId) press = null;
  };
  const onUp = (e: PointerEvent) => {
    const pr = press;
    if (!pr || pr.id !== e.pointerId) return;
    press = null;
    if (Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > TAP_SLOP_PX) return;
    fired = { el: pr.el, t: performance.now() };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const f = fired;
    fired = null;
    if (!f || performance.now() - f.t > 500) return;
    // 브라우저 click(및 화면이 바뀐 뒤 엉뚱한 곳에 떨어지는 유령 click) 차단 후 직접 실행
    if (e.cancelable) e.preventDefault();
    if (f.el.isConnected && !(f.el as HTMLButtonElement).disabled) f.el.click();
  };
  const cap = { capture: true } as const;
  document.addEventListener("pointerdown", onDown, cap);
  document.addEventListener("pointermove", onMove, cap);
  document.addEventListener("pointercancel", onCancel, cap);
  document.addEventListener("pointerup", onUp, cap);
  document.addEventListener("touchend", onTouchEnd, { capture: true, passive: false });
  return () => {
    document.removeEventListener("pointerdown", onDown, cap);
    document.removeEventListener("pointermove", onMove, cap);
    document.removeEventListener("pointercancel", onCancel, cap);
    document.removeEventListener("pointerup", onUp, cap);
    document.removeEventListener("touchend", onTouchEnd, cap);
  };
}

/** 씬별 배경음 — 배치·전투는 같은 곡을 이어서 재생 */
const SCENE_BGM: Record<Scene, BgmTrack | null> = {
  LOADING: null,
  TITLE: "LOBBY",
  WORLD: "LOBBY",
  LEGION: "BARRACKS",
  TALENT: "BARRACKS",
  BATTLE: "BATTLE",
};

export function GameViewport({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const safeRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number | null>(null);
  // 실제 보이는 화면 크기 (px). 폰에서 앱을 나갔다 오면 100dvh 가 옛 값(전체 화면 때 높이)에 머물러
  // 게임 화면이 아래로 밀리고 아래가 잘렸다 → 보이는 크기를 직접 재서 쓰고, 돌아올 때마다 다시 잰다.
  const [vp, setVp] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const measure = () => {
      const v = window.visualViewport;
      const w = Math.round(v?.width ?? window.innerWidth);
      const h = Math.round(Math.min(v?.height ?? window.innerHeight, window.innerHeight));
      setVp((p) => (p && p.w === w && p.h === h ? p : { w, h }));
      if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    };
    const timers: ReturnType<typeof setTimeout>[] = [];
    const remeasure = () => {
      measure();
      // 주소창 · 전체 화면 전환은 몇 백 ms 뒤에 크기가 확정되는 브라우저가 많다
      for (const ms of [120, 350, 800, 1500]) timers.push(setTimeout(measure, ms));
    };
    remeasure();
    const onVis = () => {
      if (!document.hidden) remeasure();
    };
    const evs = ["resize", "orientationchange", "pageshow", "focus"] as const;
    evs.forEach((e) => window.addEventListener(e, remeasure));
    window.visualViewport?.addEventListener("resize", remeasure);
    document.addEventListener("visibilitychange", onVis);
    document.addEventListener("fullscreenchange", remeasure);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, remeasure));
      window.visualViewport?.removeEventListener("resize", remeasure);
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("fullscreenchange", remeasure);
      timers.forEach(clearTimeout);
    };
  }, []);

  const transitioning = useGameStore((s) => s.transitioning);
  const overlay = useGameStore((s) => s.overlay);
  const muted = useGameStore((s) => s.settings.muted);
  const sfxVolume = useGameStore((s) => s.settings.sfxVolume);
  const bgmVolume = useGameStore((s) => s.settings.bgmVolume);
  const scene = useGameStore((s) => s.currentScene);
  const closeOverlay = useGameStore((s) => s.closeOverlay);

  // Web Audio 효과음: 첫 입력 시 컨텍스트 해제 + 설정 모달 음소거/볼륨 연동
  useEffect(() => initSound(), []);
  useEffect(() => syncSoundSettings({ muted, sfxVolume }), [muted, sfxVolume]);
  useEffect(() => guardTouchGestures(), []);
  useEffect(() => rescueTaps(), []);
  useEffect(() => initBgm(), []);
  useEffect(() => initPwa(), []);
  useEffect(() => autoFullscreenOnFirstTouch(), []);
  useEffect(() => syncBgmSettings({ muted, bgmVolume }), [muted, bgmVolume]);
  useEffect(() => setBgm(SCENE_BGM[scene]), [scene]);

  // 데스크톱: Esc 로 도감/설정 모달 닫기 (씬 내부 시트는 각 씬이 처리)
  useEffect(() => {
    if (!overlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeOverlay();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlay, closeOverlay]);

  useLayoutEffect(() => {
    const el = safeRef.current;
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
      className={vp ? "fixed top-0 left-0 overflow-hidden select-none bg-[#0a0a0c]" : "relative h-dvh w-screen overflow-hidden select-none bg-[#0a0a0c]"}
      style={{ backgroundColor: LETTERBOX_COLOR, overscrollBehavior: "none", ...(vp ? { width: vp.w, height: vp.h } : null) }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 노치·홈 인디케이터를 피한 안전 영역 — 게임 화면은 이 안에 맞춰 확대 */}
      <div
        ref={safeRef}
        aria-hidden
        className="pointer-events-none absolute"
        style={{
          top: "env(safe-area-inset-top)",
          right: "env(safe-area-inset-right)",
          bottom: "env(safe-area-inset-bottom)",
          left: "env(safe-area-inset-left)",
        }}
      />
      <div
        className="absolute overflow-hidden bg-abyss text-bone shadow-[0_0_60px_rgb(0_0_0/0.9)]"
        style={{
          width: VIRTUAL_WIDTH,
          height: VIRTUAL_HEIGHT,
          top: "calc(50% + (env(safe-area-inset-top) - env(safe-area-inset-bottom)) / 2)",
          left: "calc(50% + (env(safe-area-inset-left) - env(safe-area-inset-right)) / 2)",
          transform: `translate(-50%, -50%) scale(${scale ?? 1})`,
          visibility: scale === null ? "hidden" : "visible",
        }}
      >
        {/* 현재 씬 */}
        <div className="absolute inset-0">{children}</div>

        {/* 공통 오버레이 모달 (씬 유지) */}
        {overlay === "SETTINGS" ? <SettingsModal /> : null}
        {overlay === "CODEX" ? <CodexModal /> : null}
        {overlay === "MISSIONS" ? <MissionsModal /> : null}
        {overlay === "TREASURY" ? <TreasuryModal /> : null}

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

      {/* 카카오톡 등 인앱 브라우저 → 기본 브라우저로 전환 */}
      <InAppBrowserGate />

      {/* 모바일 세로 화면 안내 (가로 16:9 전용) */}
      <div className="rotate-hint fixed inset-0 z-[200] flex-col items-center justify-center gap-3 bg-black/95 text-center">
        <svg viewBox="0 0 48 48" className="size-16 animate-pulse text-amber-300" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          <rect x="4" y="14" width="36" height="20" rx="3" />
          <path d="M30 40a16 16 0 0 0 12-10M18 8A16 16 0 0 0 6 18" strokeLinecap="round" />
        </svg>
        <p className="text-[18px] font-black text-bone">가로로 돌려 주세요</p>
        <p className="text-[12px] text-ash">모험가 출입금지는 가로 화면 전용입니다</p>
        <button
          type="button"
          onClick={() => void tryLandscapeLock()}
          className="mt-2 min-h-[48px] rounded-xl border-2 border-amber-300 bg-amber-300/15 px-6 text-[16px] font-black text-amber-200"
        >
          눌러서 가로로 돌리기
        </button>
      </div>
    </div>
  );
}
