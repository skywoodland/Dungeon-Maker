/**
 * 전투 맵 일러스트 (public/terrain/*.webp — 로컬 AI로 그린 바닥 · 길 무늬와 장식 스티커).
 * 아직 안 불러졌거나 실패하면 null → terrain.ts 가 기존 코드 그림으로 그린다.
 * 바닥 · 길 무늬는 이음매가 보이지 않게 상하좌우로 뒤집어 붙인 2x2 타일을 반복한다.
 */
import { asset } from "@/lib/basePath";
import type { MapTheme } from "@/types/game";

type C = CanvasRenderingContext2D;

const THEMES: MapTheme[] = ["moss", "canyon", "crystal", "cathedral", "lava"];
export const DECOR_ART = ["crystal", "crystalred", "pillar"] as const;
export type DecorArt = (typeof DECOR_ART)[number];

const imgs = new Map<string, HTMLImageElement>();
/** 끝난(성공 · 실패) 그림 수 — 테마 그림이 다 끝났는지 확인용 */
const done = new Set<string>();

function load(name: string): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  let im = imgs.get(name);
  if (!im) {
    im = new Image();
    im.decoding = "async";
    const fin = () => done.add(name);
    im.onload = fin;
    im.onerror = fin;
    im.src = asset(`/terrain/${name}.webp`);
    imgs.set(name, im);
  }
  return im;
}

function ready(im: HTMLImageElement | null | undefined): im is HTMLImageElement {
  return !!im && im.complete && im.naturalWidth > 0;
}

let preloaded = false;
/** 모든 테마 그림을 미리 받아 둔다 (첫 전투 전에 끝나 있도록) */
export function preloadTerrainArt() {
  if (preloaded || typeof Image === "undefined") return;
  preloaded = true;
  for (const t of THEMES) {
    load(`${t}-ground`);
    load(`${t}-path`);
  }
  for (const d of DECOR_ART) load(`d-${d}`);
}

function themeNames(theme: MapTheme): string[] {
  return [`${theme}-ground`, `${theme}-path`, ...DECOR_ART.map((d) => `d-${d}`)];
}

/** 이 테마의 그림이 모두 끝났는가 (성공이든 실패든) — 지형을 한 번만 굽기 위해 */
export function terrainArtSettled(theme: MapTheme): boolean {
  preloadTerrainArt();
  return themeNames(theme).every((n) => done.has(n) || ready(imgs.get(n)));
}

const tiles = new Map<string, HTMLCanvasElement>();
/** 상하좌우 뒤집어 붙인 2x2 이음매 없는 타일 */
function mirrorTile(name: string): HTMLCanvasElement | null {
  const cached = tiles.get(name);
  if (cached) return cached;
  const im = load(name);
  if (!ready(im) || typeof document === "undefined") return null;
  const w = im.naturalWidth;
  const h = im.naturalHeight;
  const cv = document.createElement("canvas");
  cv.width = w * 2;
  cv.height = h * 2;
  const g = cv.getContext("2d")!;
  for (const [sx, sy] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ] as const) {
    g.save();
    g.translate(sx < 0 ? w * 2 : 0, sy < 0 ? h * 2 : 0);
    g.scale(sx, sy);
    g.drawImage(im, 0, 0, w, h);
    g.restore();
  }
  tiles.set(name, cv);
  return cv;
}

/** 바닥 · 길 무늬 패턴. tileWorld = 원본 그림 한 장이 덮는 월드 크기 */
export function terrainPattern(c: C, theme: MapTheme, part: "ground" | "path", tileWorld: number): CanvasPattern | null {
  const tile = mirrorTile(`${theme}-${part}`);
  if (!tile) return null;
  const p = c.createPattern(tile, "repeat");
  if (!p) return null;
  const s = tileWorld / (tile.width / 2);
  p.setTransform(new DOMMatrix([s, 0, 0, s, 0, 0]));
  return p;
}

/** 장식 스티커 (발 기준 아래 가운데). 폭 = r * scale */
export function drawDecorArt(c: C, name: DecorArt, x: number, y: number, r: number, flip: boolean, scale = 2.9): boolean {
  const im = load(`d-${name}`);
  if (!ready(im)) return false;
  const w = r * scale;
  const h = (w * im.naturalHeight) / im.naturalWidth;
  // 접지 그림자
  const g = c.createRadialGradient(x, y + r * 0.45, 0, x, y + r * 0.45, w * 0.5);
  g.addColorStop(0, "rgba(0,0,0,0.45)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  c.beginPath();
  c.ellipse(x, y + r * 0.45, w * 0.5, w * 0.2, 0, 0, Math.PI * 2);
  c.fill();
  c.save();
  c.translate(x, y + r * 0.55);
  if (flip) c.scale(-1, 1);
  c.drawImage(im, -w / 2, -h, w, h);
  c.restore();
  return true;
}
