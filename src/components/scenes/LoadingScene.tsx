"use client";

import { useEffect, useState } from "react";

import { useGameStore } from "@/store/useGameStore";

import { DungeonBackdrop, GameLogo } from "./DungeonBackdrop";

const LOADING_MS = 1600;

const TIPS = [
  "공중 유닛은 지상 모험가를 저지하지 못합니다.",
  "일반 유닛을 최대 레벨(Lv.10)까지 키우면 상위 개체가 새로 해금됩니다.",
  "1회성 함정은 발동 후 사라지며, 유물 '재조립 톱니'가 있어야 다시 설치됩니다.",
  "기사는 터렛을 우선 노리고 1.5배 피해를 줍니다.",
  "궁수와 레인저는 공중 유닛을 먼저 요격합니다.",
  "X-10 보스전에는 아군 챕터 보스가 무료로 지급됩니다.",
  "웨이브를 막아 낼 때마다 정비 시간에 함정과 몬스터를 더 배치할 수 있습니다.",
];

/** LOADING — 세이브 하이드레이트 + 로딩 바 → 자동 TITLE */
export function LoadingScene() {
  const hydrate = useGameStore((s) => s.hydrate);
  const hydrated = useGameStore((s) => s.hydrated);
  const changeScene = useGameStore((s) => s.changeScene);
  const [progress, setProgress] = useState(0);
  const [tipOffset, setTipOffset] = useState(0);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    let raf = 0;
    const startAt = performance.now();
    // 팁은 클라이언트에서만 무작위 선택 (SSR 불일치 방지)
    const tipRaf = requestAnimationFrame(() => setTipOffset(Math.floor(Math.random() * TIPS.length)));
    const tick = (now: number) => {
      const p = Math.min(1, (now - startAt) / LOADING_MS);
      setProgress(1 - Math.pow(1 - p, 2.2)); // ease-out
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(tipRaf);
      cancelAnimationFrame(raf);
    };
  }, []);

  const done = progress >= 1 && hydrated;
  useEffect(() => {
    if (done) changeScene("TITLE");
  }, [done, changeScene]);

  const tip = TIPS[tipOffset];
  const pct = Math.round(progress * 100);

  return (
    <div className="absolute inset-0 flex flex-col items-center">
      <DungeonBackdrop intensity={0.55} />
      <div className="relative mt-[96px]">
        <GameLogo />
      </div>

      <div className="relative mt-auto mb-[40px] w-[340px]">
        <div className="mb-1.5 flex justify-between font-mono text-[10px] text-amber-200/70">
          <span>{pct < 40 ? "던전 문을 여는 중" : pct < 80 ? "몬스터 소집 중" : "횃불 점화 중"}...</span>
          <span className="tabular-nums">{pct}%</span>
        </div>
        <div className="relative h-3 overflow-hidden rounded-full border border-amber-800/60 bg-black/80 shadow-[inset_0_2px_4px_rgb(0_0_0)]">
          <div
            className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-orange-800 via-amber-500 to-yellow-200"
            style={{ width: `${pct}%` }}
          >
            <span className="absolute inset-y-0 w-1/3 animate-shimmer bg-gradient-to-r from-transparent via-white/40 to-transparent" />
          </div>
        </div>
        <div className="panel-stone mt-4 rounded-lg px-3 py-2 text-center">
          <span className="mr-1.5 text-[10px] font-extrabold text-amber-400">TIP</span>
          <span className="text-[11px] text-bone/80">{tip}</span>
        </div>
      </div>
    </div>
  );
}
