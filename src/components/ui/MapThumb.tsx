"use client";

/** 가로형 맵 미니어처 — 바닥 다각형 + 경로 + 입구/코어 (스테이지 선택 · 미리보기용 SVG) */

import { MAPS } from "@/data/maps";
import type { MapId } from "@/types/game";

import { cx } from "./GameUI";

export function MapThumb({ mapId, className, boss }: { mapId: MapId; className?: string; boss?: boolean }) {
  const map = MAPS[mapId];
  const floor = map.floorPolygons.map((poly) => `M${poly.map((p) => `${p.x},${p.y}`).join("L")}Z`).join(" ");
  return (
    <svg viewBox={`-10 -10 ${map.width + 20} ${map.height + 20}`} className={cx("block", className)} aria-hidden preserveAspectRatio="xMidYMid meet">
      <rect x="-10" y="-10" width={map.width + 20} height={map.height + 20} fill="#0e0c11" />
      <path d={floor} fill={boss ? "#3a2224" : "#3a2f27"} stroke={boss ? "#c2413c" : "#a8875e"} strokeWidth="10" strokeLinejoin="round" paintOrder="stroke" />
      {Object.values(map.waypoints).map((r, i) => (
        <polyline key={i} points={r.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="rgba(240,162,58,0.55)" strokeWidth="8" strokeDasharray="18 22" />
      ))}
      {map.spawnPoints.map((sp) => (
        <circle key={sp.id} cx={sp.position.x + 16} cy={sp.position.y} r="22" fill="#e0533f" />
      ))}
      <circle cx={map.corePoint.x} cy={map.corePoint.y} r="30" fill="#8b7bff" stroke="#d6ccff" strokeWidth="6" />
    </svg>
  );
}
