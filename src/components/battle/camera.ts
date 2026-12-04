/**
 * 전투 카메라 (SPEC_V4 §4.1) — 가상 화면 720x405 위에 월드 맵을 확대/이동해서 보여 준다.
 * zoom = 월드 1 단위가 가상 화면에서 차지하는 px. 최소 = 맵 전체가 보이는 배율.
 */

import { VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from "@/data/balance";
import type { Vec2 } from "@/types/game";

export const VIEW_W = VIRTUAL_WIDTH;
export const VIEW_H = VIRTUAL_HEIGHT;
export const MAX_ZOOM = 1.6;

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export function fitZoom(mapW: number, mapH: number): number {
  return Math.min(VIEW_W / mapW, VIEW_H / mapH);
}

export function clampCamera(c: Camera, mapW: number, mapH: number): Camera {
  const minZ = fitZoom(mapW, mapH);
  const zoom = Math.max(minZ, Math.min(MAX_ZOOM, c.zoom));
  const halfW = VIEW_W / 2 / zoom;
  const halfH = VIEW_H / 2 / zoom;
  // 맵 바깥으로 너무 나가지 않게 (가장자리 여유 80)
  const pad = 80;
  const clampAxis = (v: number, half: number, size: number) => {
    const lo = half - pad;
    const hi = size - half + pad;
    if (lo > hi) return size / 2;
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
