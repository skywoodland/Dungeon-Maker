/**
 * 지형 베이크 (v5 그래픽) — 맵마다 한 번 고해상도 오프스크린 캔버스에 그린다.
 *
 * 층: 바닥 바탕 → 큰 얼룩 → 테마 무늬(이끼 · 지층 · 수정 맥 · 성당 타일 · 용암 균열) → 잔결
 *     → 동굴 벽 어둠(통로에서 멀수록 어둡게) → 통로(그림자 · 연석 · 자갈) → 마법진 → 장식 → 입구 동굴
 * 고해상도: 확대해도 뭉개지지 않게 최대 2배 (모바일 캔버스 면적 한도 안).
 */

import { mulberry32 } from "@/data/maps";
import { drawDecorArt, terrainArtSettled, terrainPattern, type DecorArt } from "./terrainArt";
import type { Decor, MapTheme, ResolvedMap, Vec2 } from "@/types/game";

type C = CanvasRenderingContext2D;

export interface Palette {
  ground: string;
  ground2: string;
  speck: string;
  edge: string;
  path: string;
  path2: string;
  accent: string;
  /** 연석 · 돌 */
  stone: string;
  stoneHi: string;
  /** 동굴 어둠 색 */
  dark: string;
  /** 빛 색 (횃불 · 수정 · 용암) */
  light: string;
}

// (v8) 채색 일러스트풍 — 밝고 채도 높은 바닥 · 따뜻한 길. 용암만 빛 대비를 위해 어둡게 둔다.
export const THEMES: Record<MapTheme, Palette> = {
  moss: { ground: "#47692a", ground2: "#578034", speck: "#7aa040", edge: "#24351a", path: "#a58456", path2: "#c29d6c", accent: "#a3e635", stone: "#7d7d6c", stoneHi: "#bdb8a2", dark: "18,30,10", light: "255,214,140" },
  canyon: { ground: "#9a5a30", ground2: "#b0693a", speck: "#c8844a", edge: "#4a2410", path: "#d2a26c", path2: "#e6ba86", accent: "#f97316", stone: "#8a5a3a", stoneHi: "#c8946a", dark: "44,18,6", light: "255,200,120" },
  crystal: { ground: "#2c3d6e", ground2: "#36497e", speck: "#4c66a6", edge: "#141c38", path: "#6c7ca4", path2: "#8696bc", accent: "#7dd3fc", stone: "#5a6890", stoneHi: "#9aaad0", dark: "8,12,32", light: "140,210,255" },
  cathedral: { ground: "#4c4652", ground2: "#5c5462", speck: "#706878", edge: "#24202a", path: "#8c828a", path2: "#a69ca4", accent: "#fde68a", stone: "#6e6670", stoneHi: "#aca2aa", dark: "16,12,20", light: "255,226,160" },
  lava: { ground: "#3c1c10", ground2: "#502614", speck: "#6c3018", edge: "#1a0804", path: "#70462e", path2: "#88573c", accent: "#ef4444", stone: "#5a3a2a", stoneHi: "#8e6a54", dark: "20,6,2", light: "255,130,50" },
};

/** 길에서 먼 곳을 가리는 어둠의 진하기 (v8: 밝은 채색풍이라 옅게) */
const CAVE_DARK: Record<MapTheme, number> = { moss: 0.38, canyon: 0.32, crystal: 0.5, cathedral: 0.45, lava: 0.62 };

interface Baked {
  cv: HTMLCanvasElement;
  /** 월드 1단위 = k 픽셀 */
  k: number;
}

let cacheKey = "";
let cacheVal: Baked | null = null;

/** 모바일 캔버스 면적 한도(약 16.7M px) 안에서 최대 2배 */
function bakeScale(w: number, h: number): number {
  return Math.max(1, Math.min(2, Math.sqrt(13_000_000 / (w * h))));
}

export function getTerrain(map: ResolvedMap): Baked {
  // 일러스트(바닥 · 길 · 장식)가 다 받아지면 한 번 더 굽는다 — 받는 중엔 코드 그림
  const key = `${map.def.id}|${terrainArtSettled(map.def.theme) ? "art" : "plain"}`;
  if (cacheKey === key && cacheVal) return cacheVal;
  const { width: w, height: h } = map.def;
  const k = bakeScale(w, h);
  const cv = document.createElement("canvas");
  cv.width = Math.round(w * k);
  cv.height = Math.round(h * k);
  paintTerrain(cv.getContext("2d")!, map, k);
  cacheKey = key;
  cacheVal = { cv, k };
  return cacheVal;
}

/** 지형 전체를 그린다 (c 는 비어 있는 캔버스, k = 픽셀/월드) */
export function paintTerrain(c: C, map: ResolvedMap, k: number, opts: { spawns?: boolean } = {}) {
  const { width: w, height: h, theme } = map.def;
  c.save();
  c.scale(k, k);
  const pal = THEMES[theme];
  const rnd = mulberry32(w * 31 + h * 7 + theme.length);
  if (!drawGroundArt(c, map, pal, rnd)) {
    drawGround(c, map, pal, rnd);
    drawThemeFloor(c, map, pal, theme, rnd);
    drawGrain(c, w, h, pal, rnd);
  }
  drawFlora(c, w, h, theme, rnd);
  drawCaveDarkness(c, map, pal, k);
  drawPath(c, map, pal, rnd, k);
  if (opts.spawns !== false) drawRunes(c, map, pal);
  drawDecor(c, map.decor, pal, theme);
  if (opts.spawns !== false) drawSpawns(c, map, pal);
  c.restore();
}

/** 월드맵 챕터 그림용 가짜 맵 — 노드를 잇는 길과 테마 장식 */
export function chapterArtMap(theme: MapTheme, w: number, h: number, nodes: Vec2[], seed: number): ResolvedMap {
  const pts: Vec2[] = [];
  const full = [{ x: -40, y: nodes[0].y + 30 }, ...nodes, { x: w + 40, y: nodes[nodes.length - 1].y - 20 }];
  for (let i = 0; i < full.length - 1; i++) {
    const a = full[i];
    const b = full[i + 1];
    const n = 8;
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const bulge = Math.sin(Math.PI * t) * (i % 2 ? 18 : -18);
      const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      pts.push({ x: a.x + (b.x - a.x) * t - ((b.y - a.y) / L) * bulge, y: a.y + (b.y - a.y) * t + ((b.x - a.x) / L) * bulge });
    }
  }
  pts.push(full[full.length - 1]);
  const edges = pts.slice(1).map((b, i) => ({ a: pts[i], b }));
  const rnd = mulberry32(seed);
  const kinds: Decor["kind"][] =
    theme === "moss" ? ["rock", "mushroom", "rock", "bones", "pool"] : theme === "canyon" ? ["rock", "pillar", "rock", "bones"] : theme === "crystal" ? ["crystal", "rock", "crystal", "pool"] : theme === "cathedral" ? ["pillar", "torch", "bones", "rock"] : ["pool", "rock", "crystal", "pool"];
  const decor: Decor[] = [];
  for (let i = 0; i < 40 && decor.length < 16; i++) {
    const p = { x: 20 + rnd() * (w - 40), y: 20 + rnd() * (h - 40) };
    const near = Math.min(...pts.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
    if (near < 34) continue;
    decor.push({ kind: kinds[Math.floor(rnd() * kinds.length)], pos: p, r: 8 + rnd() * 9, seed: Math.floor(rnd() * 1e6) });
  }
  return {
    def: { id: `art-${theme}`, name: "", chapter: 1, theme, width: w, height: h, pathWidth: 24, nodes: {}, routes: [], spawns: [], core: "", subCores: [] },
    routes: [{ id: "r", nodes: [], points: pts, length: 0, subCores: [] } as unknown as ResolvedMap["routes"][number]],
    edges,
    core: nodes[nodes.length - 1],
    subCores: [],
    spawns: [],
    decor,
  };
}

/* ------------------------------------------------------------------ */
/* 바닥                                                                 */
/* ------------------------------------------------------------------ */

/** (v9) 일러스트 바닥 — 반복이 티 나지 않게 큰 명암 얼룩을 옅게 덮는다 */
function drawGroundArt(c: C, map: ResolvedMap, pal: Palette, rnd: () => number): boolean {
  const { width: w, height: h, theme } = map.def;
  const pat = terrainPattern(c, theme, "ground", 420);
  if (!pat) return false;
  c.fillStyle = pat;
  c.fillRect(0, 0, w, h);
  const n = Math.round((w * h) / 40000);
  for (let i = 0; i < n; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 90 + rnd() * 240;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const light = rnd() < 0.5;
    g.addColorStop(0, light ? hexA(pal.ground2, 0.22) : "rgba(0,0,0,0.2)");
    g.addColorStop(1, light ? hexA(pal.ground2, 0) : "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(x, y, r, r * (0.55 + rnd() * 0.4), rnd() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
  return true;
}

function drawGround(c: C, map: ResolvedMap, pal: Palette, rnd: () => number) {
  const { width: w, height: h } = map.def;
  c.fillStyle = pal.ground;
  c.fillRect(0, 0, w, h);
  // 큰 얼룩 — 밝고 어두운 덩어리로 바닥이 평평해 보이지 않게
  const n = Math.round((w * h) / 26000);
  for (let i = 0; i < n; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 60 + rnd() * 220;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const light = rnd() < 0.55;
    g.addColorStop(0, light ? hexA(pal.ground2, 0.55) : "rgba(0,0,0,0.28)");
    g.addColorStop(1, light ? hexA(pal.ground2, 0) : "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(x, y, r, r * (0.55 + rnd() * 0.4), rnd() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
}

function drawThemeFloor(c: C, map: ResolvedMap, pal: Palette, theme: MapTheme, rnd: () => number) {
  const { width: w, height: h } = map.def;
  const area = w * h;
  if (theme === "cathedral") {
    // 깨진 석판 타일
    const T = 72;
    for (let y = 0; y < h; y += T) {
      for (let x = (Math.floor(y / T) % 2) * (T / 2) - T / 2; x < w; x += T) {
        const v = rnd();
        c.fillStyle = v < 0.15 ? "rgba(0,0,0,0.22)" : v > 0.8 ? "rgba(255,240,230,0.035)" : "rgba(0,0,0,0.06)";
        c.fillRect(x + 2, y + 2, T - 4, T - 4);
        c.strokeStyle = "rgba(0,0,0,0.35)";
        c.lineWidth = 2;
        c.strokeRect(x + 1, y + 1, T - 2, T - 2);
        c.strokeStyle = "rgba(255,255,255,0.04)";
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(x + 3, y + T - 3);
        c.lineTo(x + 3, y + 3);
        c.lineTo(x + T - 3, y + 3);
        c.stroke();
        if (rnd() < 0.18) crack(c, x + rnd() * T, y + rnd() * T, 30 + rnd() * 40, rnd, "rgba(0,0,0,0.45)", 1.5);
      }
    }
    // 바랜 융단 자국
    c.fillStyle = "rgba(120,20,30,0.08)";
    c.fillRect(0, h * 0.42, w, h * 0.16);
    return;
  }
  if (theme === "canyon") {
    // 지층 띠
    for (let y = 0; y < h; y += 26 + rnd() * 40) {
      c.beginPath();
      const amp = 8 + rnd() * 18;
      const ph = rnd() * 10;
      for (let x = 0; x <= w; x += 40) {
        const yy = y + Math.sin(x / 260 + ph) * amp + Math.sin(x / 90 + ph * 2) * 3;
        if (x) c.lineTo(x, yy);
        else c.moveTo(x, yy);
      }
      c.strokeStyle = rnd() < 0.5 ? "rgba(255,170,110,0.05)" : "rgba(0,0,0,0.18)";
      c.lineWidth = 3 + rnd() * 10;
      c.stroke();
    }
    for (let i = 0; i < area / 50000; i++) crack(c, rnd() * w, rnd() * h, 50 + rnd() * 90, rnd, "rgba(0,0,0,0.4)", 2);
    return;
  }
  if (theme === "moss") {
    for (let i = 0; i < area / 9000; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      const r = 14 + rnd() * 50;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(110,150,40,${0.18 + rnd() * 0.15})`);
      g.addColorStop(1, "rgba(110,150,40,0)");
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    // 풀 · 이끼 술
    c.lineCap = "round";
    for (let i = 0; i < area / 2600; i++) {
      const x = rnd() * w;
      const y = rnd() * h;
      c.strokeStyle = rnd() < 0.5 ? "rgba(132,180,50,0.35)" : "rgba(80,120,30,0.4)";
      c.lineWidth = 1.4;
      c.beginPath();
      for (let b = 0; b < 3; b++) {
        c.moveTo(x + b * 2 - 2, y);
        c.lineTo(x + b * 3 - 3 + (rnd() - 0.5) * 3, y - 4 - rnd() * 5);
      }
      c.stroke();
    }
    for (let i = 0; i < area / 70000; i++) crack(c, rnd() * w, rnd() * h, 40 + rnd() * 60, rnd, "rgba(0,0,0,0.35)", 1.5);
    return;
  }
  if (theme === "crystal") {
    // 빛나는 광맥
    for (let i = 0; i < area / 60000; i++) {
      const pts = walk(rnd() * w, rnd() * h, 6 + Math.floor(rnd() * 6), 30, rnd);
      line(c, pts, "rgba(96,165,250,0.12)", 7);
      line(c, pts, "rgba(147,197,253,0.35)", 1.6);
    }
    // 반짝임
    for (let i = 0; i < area / 3500; i++) {
      c.fillStyle = `rgba(186,230,253,${0.15 + rnd() * 0.4})`;
      const x = rnd() * w;
      const y = rnd() * h;
      const s = 0.8 + rnd() * 1.6;
      c.fillRect(x - s / 2, y - s / 2, s, s);
    }
    for (let i = 0; i < area / 60000; i++) crack(c, rnd() * w, rnd() * h, 40 + rnd() * 70, rnd, "rgba(0,0,0,0.4)", 1.5);
    return;
  }
  // lava — 빛나는 용암 균열 + 현무암 판
  for (let i = 0; i < area / 22000; i++) {
    const pts = walk(rnd() * w, rnd() * h, 5 + Math.floor(rnd() * 7), 26, rnd);
    line(c, pts, "rgba(255,80,20,0.1)", 12);
    line(c, pts, "rgba(255,110,30,0.45)", 3);
    line(c, pts, "rgba(255,210,120,0.6)", 1);
  }
  for (let i = 0; i < area / 5000; i++) {
    c.fillStyle = "rgba(0,0,0,0.25)";
    const x = rnd() * w;
    const y = rnd() * h;
    c.beginPath();
    c.ellipse(x, y, 6 + rnd() * 16, 4 + rnd() * 8, rnd() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
}

function drawGrain(c: C, w: number, h: number, pal: Palette, rnd: () => number) {
  const n = Math.round((w * h) / 380);
  for (let i = 0; i < n; i++) {
    const v = rnd();
    c.fillStyle = v < 0.45 ? hexA(pal.speck, 0.7) : v < 0.85 ? "rgba(0,0,0,0.3)" : "rgba(255,255,255,0.05)";
    const s = 1 + rnd() * 3.2;
    c.fillRect(rnd() * w, rnd() * h, s, s * (0.5 + rnd() * 0.5));
  }
  // 자갈
  for (let i = 0; i < (w * h) / 6000; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 2 + rnd() * 4;
    c.fillStyle = "rgba(0,0,0,0.35)";
    c.beginPath();
    c.ellipse(x + 1, y + 1.5, r, r * 0.7, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = hexA(pal.stoneHi, 0.35);
    c.beginPath();
    c.ellipse(x, y, r, r * 0.7, 0, 0, Math.PI * 2);
    c.fill();
  }
}

/* ------------------------------------------------------------------ */
/* 동굴 벽 어둠 — 통로 · 코어에서 멀수록 어둡다                              */
/* ------------------------------------------------------------------ */

/** (v8) 풀포기 · 작은 꽃 — 채색 일러스트 느낌. 길은 나중에 그려 덮는다. */
function drawFlora(c: C, w: number, h: number, theme: MapTheme, rnd: () => number) {
  if (theme !== "moss" && theme !== "canyon") return;
  const n = Math.round((w * h) / (theme === "moss" ? 22000 : 50000));
  const u = 3.6; // 월드 단위 배율 (길 폭 110 기준)
  const blade = theme === "moss" ? ["#7fb83a", "#9ad04a", "#5e9a2a"] : ["#b8a04a", "#d0b860", "#8a7a3a"];
  const flowers = theme === "moss" ? ["#fff6d0", "#ffd84a", "#ff9ab8", "#b8d8ff"] : ["#ffd84a", "#ff8a4a", "#fff6d0"];
  c.save();
  c.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const s = (4 + rnd() * 5) * u;
    if (rnd() < 0.78) {
      // 풀포기 — 어두운 테두리 + 밝은 잎
      const blades = 3 + Math.floor(rnd() * 3);
      for (const [col, lw] of [["rgba(20,30,8,0.6)", 2.8 * u], [blade[i % blade.length], 1.5 * u]] as const) {
        c.strokeStyle = col;
        c.lineWidth = lw;
        c.beginPath();
        for (let b = 0; b < blades; b++) {
          const a = -Math.PI / 2 + (b / (blades - 1) - 0.5) * 1.3;
          c.moveTo(x + (b - blades / 2) * 1.2 * u, y);
          c.quadraticCurveTo(x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.6, x + Math.cos(a) * s, y + Math.sin(a) * s);
        }
        c.stroke();
      }
    } else {
      // 작은 꽃 무리
      const col = flowers[Math.floor(rnd() * flowers.length)];
      for (let f = 0; f < 3; f++) {
        const fx = x + (rnd() - 0.5) * 8 * u;
        const fy = y + (rnd() - 0.5) * 6 * u;
        c.fillStyle = "rgba(20,20,10,0.5)";
        c.beginPath();
        c.arc(fx, fy + 0.5 * u, 2.1 * u, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = col;
        c.beginPath();
        c.arc(fx, fy, 1.5 * u, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  c.restore();
}

function drawCaveDarkness(c: C, map: ResolvedMap, pal: Palette, k: number) {
  const { width: w, height: h } = map.def;
  const layer = document.createElement("canvas");
  // 어둠은 부드러운 값이라 반 해상도로 충분
  const lk = k * 0.5;
  layer.width = Math.round(w * lk);
  layer.height = Math.round(h * lk);
  const l = layer.getContext("2d")!;
  l.scale(lk, lk);
  l.fillStyle = `rgba(${pal.dark},${CAVE_DARK[map.def.theme]})`;
  l.fillRect(0, 0, w, h);
  l.globalCompositeOperation = "destination-out";
  const pw = map.def.pathWidth;
  const steps: [number, number][] = [
    [pw + 520, 0.12],
    [pw + 380, 0.16],
    [pw + 260, 0.22],
    [pw + 170, 0.3],
    [pw + 100, 0.45],
    [pw + 50, 0.7],
  ];
  for (const [wd, a] of steps) strokeRoutes(l, map, wd, `rgba(0,0,0,${a})`);
  const holes: [Vec2, number][] = [[map.core, 260], ...map.subCores.map((s) => [s.pos, 170] as [Vec2, number])];
  for (const [p, r] of holes) {
    const g = l.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, "rgba(0,0,0,0.85)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    l.fillStyle = g;
    l.beginPath();
    l.arc(p.x, p.y, r, 0, Math.PI * 2);
    l.fill();
  }
  c.drawImage(layer, 0, 0, w, h);
}

/* ------------------------------------------------------------------ */
/* 통로 — 그림자 · 연석 · 자갈                                             */
/* ------------------------------------------------------------------ */

function strokeRoutes(c: C, map: ResolvedMap, width: number, color: string | CanvasPattern, dash?: number[]) {
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  c.lineWidth = width;
  c.strokeStyle = color;
  if (dash) c.setLineDash(dash);
  for (const r of map.routes) {
    c.beginPath();
    r.points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.stroke();
  }
  c.restore();
}

/** 경로를 따라 간격 step으로 위치 · 방향을 돌려준다 (겹친 구간은 한 번만) */
function samplePath(map: ResolvedMap, step: number): { p: Vec2; dx: number; dy: number }[] {
  const out: { p: Vec2; dx: number; dy: number }[] = [];
  const seen = new Set<string>();
  for (const e of map.edges) {
    const key = `${e.a.x | 0},${e.a.y | 0}-${e.b.x | 0},${e.b.y | 0}`;
    const rev = `${e.b.x | 0},${e.b.y | 0}-${e.a.x | 0},${e.a.y | 0}`;
    if (seen.has(key) || seen.has(rev)) continue;
    seen.add(key);
    const len = Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y);
    if (len < 1) continue;
    const dx = (e.b.x - e.a.x) / len;
    const dy = (e.b.y - e.a.y) / len;
    for (let d = 0; d < len; d += step) out.push({ p: { x: e.a.x + dx * d, y: e.a.y + dy * d }, dx, dy });
  }
  return out;
}

function drawPath(c: C, map: ResolvedMap, pal: Palette, rnd: () => number, k: number) {
  const { width: w, height: h } = map.def;
  const pw = map.def.pathWidth;
  // 바닥에 드리운 그림자
  c.save();
  c.translate(0, 7);
  strokeRoutes(c, map, pw + 34, "rgba(0,0,0,0.45)");
  c.restore();
  strokeRoutes(c, map, pw + 16, pal.edge);

  // 자갈 — 통로 모양으로 잘라 그린다
  const layer = document.createElement("canvas");
  layer.width = Math.round(w * k);
  layer.height = Math.round(h * k);
  const l = layer.getContext("2d")!;
  l.scale(k, k);
  const pathPat = terrainPattern(l, map.def.theme, "path", 230);
  strokeRoutes(l, map, pw, pathPat ?? lighten(pal.path, -0.4));
  l.globalCompositeOperation = "source-atop";
  // 길 가장자리를 살짝 어둡게 — 길이 오목하게 보이게
  if (pathPat) {
    strokeRoutes(l, map, pw, "rgba(0,0,0,0.28)");
    strokeRoutes(l, map, pw - 14, pathPat);
  }
  const samples = pathPat ? [] : samplePath(map, 9);
  for (const s of samples) {
    const nx = -s.dy;
    const ny = s.dx;
    for (let off = -pw / 2 + 4; off < pw / 2; off += 9 + rnd() * 3) {
      const x = s.p.x + nx * off + (rnd() - 0.5) * 4;
      const y = s.p.y + ny * off + (rnd() - 0.5) * 4;
      const r = 3.6 + rnd() * 2.6;
      const shade = rnd();
      stone(l, x, y, r, shade < 0.5 ? pal.path : pal.path2, rnd);
    }
  }
  // 바퀴 자국 · 닳은 가운데
  l.globalCompositeOperation = "source-atop";
  strokeRoutes(l, map, pw * 0.5, "rgba(255,235,200,0.05)");
  c.drawImage(layer, 0, 0, w, h);

  // 연석 — 통로 양쪽 가장자리 돌
  for (const s of samplePath(map, 15)) {
    const nx = -s.dy;
    const ny = s.dx;
    for (const side of [-1, 1]) {
      if (rnd() < 0.12) continue;
      const off = side * (pw / 2 + 4);
      const x = s.p.x + nx * off;
      const y = s.p.y + ny * off;
      c.save();
      c.translate(x, y);
      c.rotate(Math.atan2(s.dy, s.dx) + (rnd() - 0.5) * 0.3);
      const L = 9 + rnd() * 5;
      const H = 6 + rnd() * 3;
      c.fillStyle = "rgba(0,0,0,0.5)";
      c.beginPath();
      c.roundRect(-L / 2 + 1, -H / 2 + 2, L, H, 2.5);
      c.fill();
      const g = c.createLinearGradient(0, -H / 2, 0, H / 2);
      g.addColorStop(0, pal.stoneHi);
      g.addColorStop(1, pal.stone);
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(-L / 2, -H / 2, L, H, 2.5);
      c.fill();
      c.restore();
    }
  }
  // 진행 방향 (희미한 화살표)
  c.save();
  c.fillStyle = "rgba(240,180,90,0.13)";
  for (const r of map.routes) {
    let acc = 40;
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1];
      const b = r.points[i];
      const L = Math.hypot(b.x - a.x, b.y - a.y);
      while (acc < L) {
        const t = acc / L;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        c.save();
        c.translate(x, y);
        c.rotate(ang);
        c.beginPath();
        c.moveTo(7, 0);
        c.lineTo(-5, -6);
        c.lineTo(-2, 0);
        c.lineTo(-5, 6);
        c.closePath();
        c.fill();
        c.restore();
        acc += 130;
      }
      acc -= L;
    }
  }
  c.restore();
}

function stone(c: C, x: number, y: number, r: number, base: string, rnd: () => number) {
  const n = 6;
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.4;
    const rr = r * (0.75 + rnd() * 0.3);
    pts.push(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85);
  }
  c.beginPath();
  for (let i = 0; i < n; i++) (i ? c.lineTo : c.moveTo).call(c, pts[i * 2], pts[i * 2 + 1]);
  c.closePath();
  c.fillStyle = "rgba(0,0,0,0.45)";
  c.save();
  c.translate(0.8, 1.3);
  c.fill();
  c.restore();
  const g = c.createLinearGradient(x - r, y - r, x + r, y + r);
  g.addColorStop(0, lighten(base, 0.06 + rnd() * 0.12));
  g.addColorStop(1, lighten(base, -0.22));
  c.fillStyle = g;
  c.fill();
}

/* ------------------------------------------------------------------ */
/* 마법진 (보조 코어 · 코어)                                               */
/* ------------------------------------------------------------------ */

function drawRunes(c: C, map: ResolvedMap, pal: Palette) {
  const circles: [Vec2, number, string][] = [[map.core, 74, "167,139,250"], ...map.subCores.map((s) => [s.pos, 50, "125,211,252"] as [Vec2, number, string])];
  for (const [p, r, col] of circles) {
    c.save();
    c.translate(p.x, p.y + r * 0.18);
    c.scale(1, 0.55);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 1.3);
    g.addColorStop(0, `rgba(${col},0.22)`);
    g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, r * 1.3, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = `rgba(${col},0.55)`;
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(0, 0, r * 0.8, 0, Math.PI * 2);
    c.stroke();
    // 룬 눈금
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      c.save();
      c.rotate(a);
      c.fillStyle = `rgba(${col},0.6)`;
      c.fillRect(r * 0.84, -1.5, r * 0.12, 3);
      if (i % 2 === 0) {
        c.beginPath();
        c.arc(r * 0.9, 0, 2.2, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
    // 별 모양
    c.strokeStyle = `rgba(${col},0.3)`;
    c.lineWidth = 1.2;
    c.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = (i * 2 * (Math.PI * 2)) / 5 - Math.PI / 2;
      const x = Math.cos(a) * r * 0.78;
      const y = Math.sin(a) * r * 0.78;
      if (i) c.lineTo(x, y);
      else c.moveTo(x, y);
    }
    c.stroke();
    c.restore();
  }
  void pal;
}

/* ------------------------------------------------------------------ */
/* 장식                                                                 */
/* ------------------------------------------------------------------ */

function drawDecor(c: C, decor: Decor[], pal: Palette, theme: MapTheme) {
  // 아래(y 큰 것)가 앞에 오게
  const list = [...decor].sort((a, b) => a.pos.y - b.pos.y);
  for (const d of list) {
    const rnd = mulberry32(d.seed);
    const { x, y } = d.pos;
    const r = d.r;
    c.save();
    // (v9) 일러스트 장식이 있으면 그것으로 (웅덩이 · 횃불은 빛 연출 때문에 코드 그림 유지)
    const art: DecorArt | null =
      d.kind === "crystal" ? (theme === "lava" ? "crystalred" : "crystal") : d.kind === "pillar" ? "pillar" : null;
    if (art && drawDecorArt(c, art, x, y, r, d.seed % 2 === 1, d.kind === "pillar" ? 2.4 : 3)) {
      c.restore();
      continue;
    }
    switch (d.kind) {
      case "rock":
        rock(c, x, y, r, pal, rnd);
        break;
      case "pillar":
        pillar(c, x, y, r, pal, rnd);
        break;
      case "crystal":
        crystalCluster(c, x, y, r, theme === "crystal" ? "#60a5fa" : theme === "lava" ? "#f87171" : theme === "moss" ? "#a3e635" : pal.accent, rnd);
        break;
      case "bones":
        bones(c, x, y, r, rnd);
        break;
      case "pool":
        pool(c, x, y, r, theme === "lava", rnd);
        break;
      case "torch":
        torchBase(c, x, y, pal);
        break;
      case "mushroom":
        mushrooms(c, x, y, r, rnd);
        break;
    }
    c.restore();
  }
}

function contactShadow(c: C, x: number, y: number, rx: number, ry: number, a = 0.5) {
  const g = c.createRadialGradient(x, y, 0, x, y, rx);
  g.addColorStop(0, `rgba(0,0,0,${a})`);
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}

function rock(c: C, x: number, y: number, r: number, pal: Palette, rnd: () => number) {
  contactShadow(c, x + r * 0.15, y + r * 0.45, r * 1.35, r * 0.6, 0.55);
  const n = 8;
  const pts: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (0.72 + rnd() * 0.38);
    pts.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr * 0.72 });
  }
  const top = { x: x - r * 0.15, y: y - r * 0.35 };
  // 면마다 다른 밝기 (왼쪽 위에서 빛)
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const mid = Math.atan2((a.y + b.y) / 2 - y, (a.x + b.x) / 2 - x);
    const lit = Math.cos(mid - (-Math.PI * 0.75));
    c.beginPath();
    c.moveTo(top.x, top.y);
    c.lineTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.closePath();
    c.fillStyle = lighten(pal.stone, lit * 0.35 - 0.05);
    c.fill();
  }
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.closePath();
  c.strokeStyle = "rgba(10,8,8,0.85)";
  c.lineWidth = 1.6;
  c.stroke();
  // 위쪽 하이라이트 · 이끼
  c.strokeStyle = hexA(pal.stoneHi, 0.6);
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(pts[4].x, pts[4].y);
  c.lineTo(pts[5].x, pts[5].y);
  c.lineTo(pts[6].x, pts[6].y);
  c.stroke();
  if (rnd() < 0.5) {
    c.fillStyle = hexA(pal.accent, 0.18);
    c.beginPath();
    c.ellipse(top.x, top.y - r * 0.1, r * 0.4, r * 0.18, 0, 0, Math.PI * 2);
    c.fill();
  }
}

function pillar(c: C, x: number, y: number, r: number, pal: Palette, rnd: () => number) {
  contactShadow(c, x + r * 0.4, y + r * 0.45, r * 1.5, r * 0.55, 0.6);
  const w = r * 1.15;
  const hgt = r * 2.4;
  const broken = rnd() < 0.4;
  const top = y - (broken ? hgt * 0.65 : hgt);
  const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, lighten(pal.stone, 0.25));
  g.addColorStop(0.45, lighten(pal.stoneHi, 0.1));
  g.addColorStop(1, lighten(pal.stone, -0.2));
  c.fillStyle = g;
  c.fillRect(x - w / 2, top, w, y - top);
  // 홈
  c.strokeStyle = "rgba(0,0,0,0.25)";
  c.lineWidth = 1;
  for (let k = -1; k <= 1; k++) {
    c.beginPath();
    c.moveTo(x + k * w * 0.25, top + 4);
    c.lineTo(x + k * w * 0.25, y - 3);
    c.stroke();
  }
  // 받침 · 머리
  c.fillStyle = lighten(pal.stone, 0.05);
  c.fillRect(x - w * 0.7, y - r * 0.3, w * 1.4, r * 0.35);
  if (!broken) {
    c.fillRect(x - w * 0.7, top - r * 0.3, w * 1.4, r * 0.32);
    c.fillStyle = "rgba(255,255,255,0.08)";
    c.fillRect(x - w * 0.7, top - r * 0.3, w * 1.4, r * 0.08);
  } else {
    c.fillStyle = lighten(pal.stone, -0.1);
    c.beginPath();
    c.moveTo(x - w / 2, top);
    c.lineTo(x - w * 0.1, top - r * 0.35);
    c.lineTo(x + w * 0.2, top - r * 0.1);
    c.lineTo(x + w / 2, top - r * 0.3);
    c.lineTo(x + w / 2, top);
    c.closePath();
    c.fill();
  }
  c.strokeStyle = "rgba(10,8,8,0.8)";
  c.lineWidth = 1.4;
  c.strokeRect(x - w / 2, top, w, y - top);
}

function crystalCluster(c: C, x: number, y: number, r: number, color: string, rnd: () => number) {
  const glow = c.createRadialGradient(x, y - r * 0.5, 0, x, y - r * 0.5, r * 3);
  glow.addColorStop(0, hexA(color, 0.3));
  glow.addColorStop(1, hexA(color, 0));
  c.fillStyle = glow;
  c.beginPath();
  c.arc(x, y - r * 0.5, r * 3, 0, Math.PI * 2);
  c.fill();
  contactShadow(c, x, y + 2, r * 1.2, r * 0.4, 0.5);
  const shards = 4 + Math.floor(rnd() * 3);
  const list = Array.from({ length: shards }, () => ({ ox: (rnd() - 0.5) * r * 1.4, h: r * (0.8 + rnd() * 1.2), w: r * (0.22 + rnd() * 0.18), lean: (rnd() - 0.5) * 0.6 }));
  list.sort((a, b) => b.h - a.h);
  for (const s of list) {
    const bx = x + s.ox;
    const tx = bx + s.lean * s.h;
    const ty = y - s.h;
    // 왼쪽 면 (밝음) · 오른쪽 면 (어두움)
    c.beginPath();
    c.moveTo(bx - s.w, y);
    c.lineTo(tx - s.w * 0.3, ty + s.w);
    c.lineTo(tx, ty);
    c.lineTo(bx, y + 1);
    c.closePath();
    c.fillStyle = lighten(color, 0.35);
    c.fill();
    c.beginPath();
    c.moveTo(bx, y + 1);
    c.lineTo(tx, ty);
    c.lineTo(tx + s.w * 0.3, ty + s.w);
    c.lineTo(bx + s.w, y);
    c.closePath();
    c.fillStyle = lighten(color, -0.25);
    c.fill();
    c.strokeStyle = "rgba(8,6,12,0.7)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(bx - s.w, y);
    c.lineTo(tx - s.w * 0.3, ty + s.w);
    c.lineTo(tx, ty);
    c.lineTo(tx + s.w * 0.3, ty + s.w);
    c.lineTo(bx + s.w, y);
    c.stroke();
    c.fillStyle = "rgba(255,255,255,0.7)";
    c.beginPath();
    c.arc(tx - s.w * 0.15, ty + s.w * 0.8, 1.2, 0, Math.PI * 2);
    c.fill();
  }
}

function bones(c: C, x: number, y: number, r: number, rnd: () => number) {
  contactShadow(c, x, y + 2, r * 1.1, r * 0.45, 0.35);
  c.lineCap = "round";
  for (let k = 0; k < 3; k++) {
    const a = rnd() * Math.PI;
    const L = r * (0.5 + rnd() * 0.3);
    const x1 = x + Math.cos(a) * L;
    const y1 = y + Math.sin(a) * L * 0.5;
    const x2 = x - Math.cos(a) * L;
    const y2 = y - Math.sin(a) * L * 0.5;
    c.strokeStyle = "rgba(0,0,0,0.5)";
    c.lineWidth = 4.5;
    c.beginPath();
    c.moveTo(x1, y1 + 1);
    c.lineTo(x2, y2 + 1);
    c.stroke();
    c.strokeStyle = "#d9d2c3";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    for (const [ex, ey] of [
      [x1, y1],
      [x2, y2],
    ]) {
      c.fillStyle = "#ece6d8";
      c.beginPath();
      c.arc(ex, ey, 2.4, 0, Math.PI * 2);
      c.fill();
    }
  }
  // 해골
  const sx = x + r * 0.35;
  const sy = y - r * 0.15;
  c.fillStyle = "#ece6d8";
  c.beginPath();
  c.arc(sx, sy, r * 0.3, 0, Math.PI * 2);
  c.fill();
  c.fillRect(sx - r * 0.18, sy + r * 0.1, r * 0.36, r * 0.22);
  c.fillStyle = "#1a1412";
  c.beginPath();
  c.arc(sx - r * 0.11, sy, r * 0.08, 0, Math.PI * 2);
  c.arc(sx + r * 0.11, sy, r * 0.08, 0, Math.PI * 2);
  c.fill();
}

function pool(c: C, x: number, y: number, r: number, lava: boolean, rnd: () => number) {
  if (lava) {
    const halo = c.createRadialGradient(x, y, r * 0.5, x, y, r * 2.4);
    halo.addColorStop(0, "rgba(255,100,30,0.35)");
    halo.addColorStop(1, "rgba(255,60,10,0)");
    c.fillStyle = halo;
    c.beginPath();
    c.ellipse(x, y, r * 2.4, r * 1.6, 0, 0, Math.PI * 2);
    c.fill();
  }
  // 둑 (어두운 테두리)
  c.fillStyle = lava ? "#1a0a06" : "#0a1416";
  c.beginPath();
  c.ellipse(x, y, r * 1.08, r * 0.68, 0, 0, Math.PI * 2);
  c.fill();
  const g = c.createRadialGradient(x - r * 0.2, y - r * 0.15, 0, x, y, r);
  if (lava) {
    g.addColorStop(0, "#fff1a8");
    g.addColorStop(0.3, "#fbbf24");
    g.addColorStop(0.65, "#f97316");
    g.addColorStop(1, "#9a1c0c");
  } else {
    g.addColorStop(0, "#2a6670");
    g.addColorStop(0.7, "#0f3a42");
    g.addColorStop(1, "#06191d");
  }
  c.fillStyle = g;
  c.beginPath();
  c.ellipse(x, y, r, r * 0.6, 0, 0, Math.PI * 2);
  c.fill();
  if (lava) {
    // 굳은 껍질 — 가장자리 따라 얇은 조각
    c.strokeStyle = "rgba(70,18,6,0.7)";
    c.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      const a0 = rnd() * Math.PI * 2;
      c.beginPath();
      c.ellipse(x, y, r * 0.86, r * 0.5, 0, a0, a0 + 0.5 + rnd() * 0.6);
      c.stroke();
    }
  } else {
    c.strokeStyle = "rgba(180,240,255,0.25)";
    c.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.ellipse(x - r * 0.15, y - r * 0.12, r * (0.25 + i * 0.18), r * (0.12 + i * 0.1), 0, Math.PI * 1.1, Math.PI * 1.7);
      c.stroke();
    }
  }
  c.strokeStyle = "rgba(0,0,0,0.6)";
  c.lineWidth = 2;
  c.beginPath();
  c.ellipse(x, y, r * 1.08, r * 0.68, 0, 0, Math.PI * 2);
  c.stroke();
}

function torchBase(c: C, x: number, y: number, pal: Palette) {
  const halo = c.createRadialGradient(x, y - 14, 0, x, y - 14, 80);
  halo.addColorStop(0, `rgba(${pal.light},0.28)`);
  halo.addColorStop(1, `rgba(${pal.light},0)`);
  c.fillStyle = halo;
  c.beginPath();
  c.arc(x, y - 14, 80, 0, Math.PI * 2);
  c.fill();
  contactShadow(c, x, y + 8, 10, 4, 0.6);
  c.fillStyle = "#2b2420";
  c.fillRect(x - 2.5, y - 12, 5, 20);
  c.fillStyle = "#57483c";
  c.fillRect(x - 5, y - 15, 10, 5);
  c.strokeStyle = "rgba(0,0,0,0.7)";
  c.lineWidth = 1;
  c.strokeRect(x - 5, y - 15, 10, 5);
}

function mushrooms(c: C, x: number, y: number, r: number, rnd: () => number) {
  for (let k = 0; k < 4; k++) {
    const ox = (rnd() - 0.5) * r * 1.4;
    const oy = (rnd() - 0.5) * r * 0.7;
    const s = 0.6 + rnd() * 0.6;
    const col = rnd() < 0.5 ? "#c084fc" : "#22d3ee";
    const px = x + ox;
    const py = y + oy;
    const halo = c.createRadialGradient(px, py - 4 * s, 0, px, py - 4 * s, 18 * s);
    halo.addColorStop(0, hexA(col, 0.35));
    halo.addColorStop(1, hexA(col, 0));
    c.fillStyle = halo;
    c.beginPath();
    c.arc(px, py - 4 * s, 18 * s, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#e7e1d6";
    c.fillRect(px - 1.6 * s, py - 4 * s, 3.2 * s, 7 * s);
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(px, py - 4 * s, r * 0.32 * s, r * 0.22 * s, 0, Math.PI, 0);
    c.fill();
    c.fillStyle = "rgba(255,255,255,0.6)";
    c.beginPath();
    c.arc(px - r * 0.1 * s, py - 4 * s - r * 0.1 * s, 1.1 * s, 0, Math.PI * 2);
    c.fill();
  }
}

/* ------------------------------------------------------------------ */
/* 입구 동굴                                                             */
/* ------------------------------------------------------------------ */

function drawSpawns(c: C, map: ResolvedMap, pal: Palette) {
  for (const sp of map.spawns) {
    const { x, y } = sp.pos;
    const gg = c.createRadialGradient(x, y, 8, x, y, 110);
    gg.addColorStop(0, "rgba(0,0,0,0.98)");
    gg.addColorStop(0.5, "rgba(20,4,4,0.75)");
    gg.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = gg;
    c.beginPath();
    c.arc(x, y, 110, 0, Math.PI * 2);
    c.fill();
    // 들쭉날쭉한 바위 테두리
    const rnd = mulberry32(Math.round(x * 13 + y));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const d = 58 + rnd() * 14;
      rock(c, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 9 + rnd() * 8, pal, rnd);
    }
    // 붉은 기운 (적이 오는 곳)
    const red = c.createRadialGradient(x, y, 0, x, y, 50);
    red.addColorStop(0, "rgba(200,40,30,0.2)");
    red.addColorStop(1, "rgba(200,40,30,0)");
    c.fillStyle = red;
    c.beginPath();
    c.arc(x, y, 50, 0, Math.PI * 2);
    c.fill();
  }
}

/* ------------------------------------------------------------------ */
/* 도구                                                                 */
/* ------------------------------------------------------------------ */

function walk(x: number, y: number, n: number, step: number, rnd: () => number): Vec2[] {
  const pts: Vec2[] = [{ x, y }];
  let a = rnd() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    a += (rnd() - 0.5) * 1.3;
    x += Math.cos(a) * step * (0.6 + rnd() * 0.8);
    y += Math.sin(a) * step * (0.6 + rnd() * 0.8);
    pts.push({ x, y });
  }
  return pts;
}

function line(c: C, pts: Vec2[], color: string, width: number) {
  c.save();
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.stroke();
  c.restore();
}

function crack(c: C, x: number, y: number, len: number, rnd: () => number, color: string, width: number) {
  const pts = walk(x, y, Math.max(3, Math.round(len / 12)), 12, rnd);
  line(c, pts, color, width);
  if (rnd() < 0.6) {
    const m = pts[Math.floor(pts.length / 2)];
    line(c, walk(m.x, m.y, 3, 9, rnd), color, width * 0.7);
  }
}

export function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export function lighten(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
