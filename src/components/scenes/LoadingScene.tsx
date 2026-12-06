"use client";

import { useEffect, useState } from "react";

import { useGameStore } from "@/store/useGameStore";

import { DungeonBackdrop } from "./DungeonBackdrop";
import { TitleEmblem } from "../ui/TitleEmblem";

const LOADING_MS = 1600;

const TIPS = [
  "빈 바닥을 누르면 원형 메뉴가 열립니다. 길 위엔 몬스터, 길옆엔 포탑.",
  "보조 코어가 무너지면 마력 재생과 지휘 한도가 줄어듭니다. 잔해를 눌러 재건하세요.",
  "군주는 쓰러져도 60초 뒤 부활합니다. 싸우지 않을 때는 체력이 빠르게 찹니다.",
  "조기 호출은 골드를 더 주지만 웨이브가 겹칩니다. 욕심에는 대가가 따릅니다.",
  "도적은 저지를 피해 빠르게 달립니다. 포탑으로 잡으세요.",
  "공병은 포탑을 노립니다. 포탑 앞에 저지형 몬스터를 두세요.",
  "Ⅲ단계부터 Ⅳ 두 갈래 중 하나로 진화합니다. 갈래는 군단에서 골드로 해금합니다.",
  "특성 초기화는 무료입니다. 마음껏 실험하세요.",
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
        <TitleEmblem small />
      </div>

      <div className="relative mt-auto mb-[40px] w-[340px]">
        <div className="mb-1.5 flex justify-between font-mono text-[11.5px] text-amber-200/70">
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
          <span className="mr-1.5 text-[11.5px] font-extrabold text-amber-400">TIP</span>
          <span className="text-[12px] text-bone/80">{tip}</span>
        </div>
      </div>
    </div>
  );
}
