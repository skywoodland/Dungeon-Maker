"use client";

/** 맵 미니어처 — 경로 그래프 + 입구 / 보조 코어 / 메인 코어 (월드맵 미리보기용 SVG) */

import { PATH_WIDTH, resolveMap } from "@/data/maps";

import { cx } from "./GameUI";

const THEME_FLOOR: Record<string, string> = {
  moss: "#3a3a2a",
  canyon: "#4a2f22",
  crystal: "#2a3046",
  cathedral: "#3a3438",
  lava: "#3f2420",
};

export function MapThumb({ mapId, className, boss }: { mapId: string; className?: string; boss?: boolean }) {
  const map = resolveMap(mapId);
  const { width, height, theme } = map.def;
  const pad = 60;
  return (
    <svg viewBox={`${-pad} ${-pad} ${width + pad * 2} ${height + pad * 2}`} className={cx("block", className)} aria-hidden preserveAspectRatio="xMidYMid meet">
      <rect x={-pad} y={-pad} width={width + pad * 2} height={height + pad * 2} fill="#0e0c11" />
      {map.routes.map((r) => (
        <polyline
          key={r.id}
          points={r.points.map((p) => `${p.x},${p.y}`).join(" ")}
          fill="none"
          stroke={boss ? "#4a2626" : THEME_FLOOR[theme] ?? "#3a2f27"}
          strokeWidth={PATH_WIDTH}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {map.routes.map((r) => (
        <polyline key={`d${r.id}`} points={r.points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="rgba(240,162,58,0.45)" strokeWidth="10" strokeDasharray="30 40" />
      ))}
      {map.spawns.map((sp) => (
        <circle key={sp.id} cx={sp.pos.x} cy={sp.pos.y} r="48" fill="#e0533f" stroke="#2a0a08" strokeWidth="10" />
      ))}
      {map.subCores.map((sc) => (
        <circle key={sc.id} cx={sc.pos.x} cy={sc.pos.y} r="40" fill="#38bdf8" stroke="#0c2a3a" strokeWidth="10" />
      ))}
      <circle cx={map.core.x} cy={map.core.y} r="62" fill="#8b7bff" stroke="#d6ccff" strokeWidth="12" />
    </svg>
  );
}
