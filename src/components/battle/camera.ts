/**
 * 전투 카메라 (SPEC_V4 §4.1) — 가상 화면 720x405 위에 월드 맵을 확대/이동해서 보여 준다.
 * zoom = 월드 1 단위가 가상 화면에서 차지하는 px. 최소 = 맵 전체가 보이는 배율.
 */

import { VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from "@/data/balance";
import type { Vec2 } from "@/types/game";

export const VIEW_W = VIRTUAL_WIDTH;
export const VIEW_H = VIRTUAL_HEIGHT;
/** 12-17 ①: 1.6 → 2.4 (싸움을 크게 볼 수 있게) */
export const MAX_ZOOM = 2.4;

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

/**
 * 최소 배율 — 화면이 맵으로 꽉 차는 배율 (맵 바깥의 빈 공간이 보이지 않는다).
 * 맵은 모두 16:9 근처라 이 배율에서 사실상 맵 전체가 보인다.
 */
export function fitZoom(mapW: number, mapH: number): number {
  return Math.max(VIEW_W / mapW, VIEW_H / mapH);
}

/** 배율만 허용 범위(맵이 화면을 꽉 채우는 배율 ~ MAX_ZOOM)로 자른다 */
export function clampZoom(zoom: number, mapW: number, mapH: number): number {
  return Math.max(fitZoom(mapW, mapH), Math.min(MAX_ZOOM, zoom));
}

export function clampCamera(c: Camera, mapW: number, mapH: number): Camera {
  const zoom = clampZoom(c.zoom, mapW, mapH);
  const halfW = VIEW_W / 2 / zoom;
  const halfH = VIEW_H / 2 / zoom;
  // 화면 가장자리가 맵 경계를 넘지 않게 — 맵 바깥(검은 영역)이 보이지 않는다
  const clampAxis = (v: number, half: number, size: number) => {
    const lo = half;
    const hi = size - half;
    if (lo >= hi) return size / 2;
    return Math.max(lo, Math.min(hi, v));
  };
  return { zoom, x: clampAxis(c.x, halfW, mapW), y: clampAxis(c.y, halfH, mapH) };
}

export function worldToScreen(c: Camera, p: Vec2): Vec2 {
  return { x: (p.x - c.x) * c.zoom + VIEW_W / 2, y: (p.y - c.y) * c.zoom + VIEW_H / 2 };
}

export function screenToWorld(c: Camera, p: Vec2): Vec2 {
  return { x: (p.x - VIEW_W / 2) / c.zoom + c.x, y: (p.y - VIEW_H / 2) / c.zoom + c.y };
}

/** 화면 점 p 를 고정한 채 배율을 바꾼다 */
export function zoomAt(c: Camera, p: Vec2, zoom: number): Camera {
  const w = screenToWorld(c, p);
  return { zoom, x: w.x - (p.x - VIEW_W / 2) / zoom, y: w.y - (p.y - VIEW_H / 2) / zoom };
}
