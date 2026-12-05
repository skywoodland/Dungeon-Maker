"use client";

import { useEffect, useRef } from "react";

import { drawSpriteLit, type SpriteId } from "../stage/sprites";
import { cx } from "./GameUI";

/** Canvas 벡터 스프라이트를 DOM 아이콘으로 쓰는 토큰 (RESULT MVP · 해금 배너) */
export function SpriteToken({ id, size = 40, className, animate = true }: { id: SpriteId; size?: number; className?: string; animate?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    // 뷰포트 transform: scale 까지 반영한 선명도
    const vp = canvas.getBoundingClientRect().width / size || 1;
    const k = Math.min(4, (window.devicePixelRatio || 1) * vp);
    canvas.width = Math.round(size * k);
    canvas.height = Math.round(size * k);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const t0 = performance.now();
    const frame = () => {
      const t = (performance.now() - t0) / 1000;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(k, 0, 0, k, (size * k) / 2, (size * k) / 2);
      drawSpriteLit(ctx, id, size * 0.36, { t });
      if (animate) raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [id, size, animate]);

  return <canvas ref={ref} className={cx("block shrink-0", className)} style={{ width: size, height: size }} />;
}
