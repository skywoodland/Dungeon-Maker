"use client";

/** 뒤로 가기(LPBack, 게임 천국 공통 장치): 열린 창 닫기 → 전투 중 Esc(= 일시정지 열기/닫기) → 화면 한 단계 위 → 타이틀이면 허브. */

import { useEffect } from "react";

import { useGameStore } from "@/store/useGameStore";

type LPBackApi = { set(fn: () => boolean): void };

export function BackBridge() {
  useEffect(() => {
    const lp = (window as unknown as { LPBack?: LPBackApi }).LPBack;
    if (!lp) return;
    lp.set(() => {
      const s = useGameStore.getState();
      if (s.overlay) {
        s.closeOverlay();
        return true;
      }
      switch (s.currentScene) {
        case "BATTLE":
          if (s.lastResult) {
            s.changeScene("WORLD"); // 결과 화면 → 지도
            return true;
          }
          window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
          return true;
        case "LEGION":
        case "TALENT":
          s.changeScene("WORLD");
          return true;
        case "WORLD":
          s.changeScene("TITLE");
          return true;
        default:
          return false;
      }
    });
  }, []);
  return null;
}
