"use client";

/**
 * 월드맵 챕터 그림 (v5 그래픽) — 전투 지형과 같은 붓으로 챕터 테마 동굴을 그린다.
 * 노드 위치(380x300 기준)를 잇는 자갈길 + 테마 장식 + 가장자리 어둠.
 */
import { useEffect, useRef } from "react";

import type { MapTheme, Vec2 } from "@/types/game";

import { chapterArtMap, paintTerrain } from "../battle/terrain";

export function ChapterArt({ theme, nodes, className }: { theme: MapTheme; nodes: Vec2[]; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const draw = () => {
      const box = cv.getBoundingClientRect();
      const W = Math.max(50, Math.round(box.width));
      const H = Math.max(50, Math.round(box.height));
      // 뷰포트 transform(scale)까지 반영한 선명도
      const scale = box.width / (cv.offsetWidth || box.width);
      const k = Math.min(3, (window.devicePixelRatio || 1) * scale);
      const lw = cv.offsetWidth || W;
      const lh = cv.offsetHeight || H;
      cv.width = Math.round(lw * k);
      cv.height = Math.round(lh * k);
      const c = cv.getContext("2d")!;
      const pts = nodes.map((p) => ({ x: (p.x / 380) * lw, y: (p.y / 300) * lh }));
      const map = chapterArtMap(theme, lw, lh, pts, theme.length * 977 + 13);
      paintTerrain(c, map, k, { spawns: false });
      // 가장자리 어둠
      c.setTransform(1, 0, 0, 1, 0, 0);
      const g = c.createRadialGradient(cv.width / 2, cv.height / 2, Math.min(cv.width, cv.height) * 0.3, cv.width / 2, cv.height / 2, Math.max(cv.width, cv.height) * 0.65);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,0.6)");
      c.fillStyle = g;
      c.fillRect(0, 0, cv.width, cv.height);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [theme, nodes]);
  return <canvas ref={ref} className={className} aria-hidden />;
}
