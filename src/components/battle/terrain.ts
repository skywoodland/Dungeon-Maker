/**
 * 지형 베이크 — 도트판 (12-15 PIXEL-10 작업자2). 예전 붓 그림 · AI 바닥 무늬(public/terrain)는 지웠다.
 *
 * 맵마다 한 번, 그림 1픽셀 = 월드 2단위인 작은 캔버스에 한 칸씩 찍고 imageSmoothing 없이 키워 그린다.
 * 층: 바닥(값 노이즈 + 바이어 디더 4톤) → 테마 무늬 → 길에서 멀수록 어둡게(4단계 디더)
 *     → 연석 → 자갈길(보로노이 돌) → 마법진 → 장식 도트 → 입구 동굴
 * 배치는 여전히 연속 좌표(SPEC_V4 §0.2) — 격자는 그림의 픽셀일 뿐 칸이 아니다.
 */

import { mulberry32 } from "@/data/maps";
import { Grid, bayer, hex, shade, mix } from "@/lib/pxcore";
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

// 어두운 던전 + 금빛 마력 (SPEC_V4 §0.4). 바닥은 채도를 낮춰 유닛 도트가 앞으로 나오게.
export const THEMES: Record<MapTheme, Palette> = {
  moss: { ground: "#3e5a2c", ground2: "#4c6c32", speck: "#6e9040", edge: "#1e2c16", path: "#9a7a52", path2: "#b49066", accent: "#a3e635", stone: "#6e6c5e", stoneHi: "#aaa690", dark: "14,22,10", light: "255,214,140" },
  canyon: { ground: "#7a4628", ground2: "#8e5430", speck: "#a86a3c", edge: "#3a1c0c", path: "#c09062", path2: "#d6a878", accent: "#f97316", stone: "#7a4e32", stoneHi: "#b8865e", dark: "36,14,6", light: "255,200,120" },
  crystal: { ground: "#26345e", ground2: "#2e3e6e", speck: "#44609e", edge: "#10162e", path: "#62709a", path2: "#7a88b0", accent: "#7dd3fc", stone: "#505c84", stoneHi: "#8e9cc4", dark: "8,10,28", light: "140,210,255" },
  cathedral: { ground: "#423c48", ground2: "#4e4656", speck: "#645a6c", edge: "#1e1a24", path: "#827880", path2: "#9a8f98", accent: "#fde68a", stone: "#625a64", stoneHi: "#a0969e", dark: "14,10,18", light: "255,226,160" },
  lava: { ground: "#341a10", ground2: "#442214", speck: "#5e2c18", edge: "#160704", path: "#664030", path2: "#7c503a", accent: "#ef4444", stone: "#523628", stoneHi: "#866250", dark: "18,6,2", light: "255,130,50" },
};

/** 길에서 먼 곳을 가리는 어둠의 진하기 */
const CAVE_DARK: Record<MapTheme, number> = { moss: 0.42, canyon: 0.36, crystal: 0.52, cathedral: 0.48, lava: 0.6 };

/** 그림 1픽셀이 덮는 월드 단위 */
export const TERRAIN_PX = 2;

interface Baked {
  cv: HTMLCanvasElement;
  /** 월드 1단위 = k 픽셀 */
  k: number;
}

let cacheKey = "";
let cacheVal: Baked | null = null;

export function getTerrain(map: ResolvedMap): Baked {
  const key = map.def.id;
  if (cacheKey === key && cacheVal) return cacheVal;
  const cv = bakePixel(map, true);
  cacheKey = key;
  cacheVal = { cv, k: 1 / TERRAIN_PX };
  return cacheVal;
}

/** 지형 전체를 그린다 (c 는 비어 있는 캔버스, k = 픽셀/월드) — 월드맵 챕터 그림용 */
export function paintTerrain(c: C, map: ResolvedMap, k: number, opts: { spawns?: boolean } = {}) {
  const pc = bakePixel(map, opts.spawns !== false);
  c.save();
  c.imageSmoothingEnabled = false;
  c.drawImage(pc, 0, 0, pc.width * TERRAIN_PX * k, pc.height * TERRAIN_PX * k);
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
/* 노이즈                                                               */
/* ------------------------------------------------------------------ */

function h2(x: number, y: number, s: number): number {
  let n = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  n = n ^ (n >>> 16);
  return ((n >>> 0) % 10000) / 10000;
}
function vnoise(x: number, y: number, s: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = h2(xi, yi, s);
  const b = h2(xi + 1, yi, s);
  const c = h2(xi, yi + 1, s);
  const d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/* ------------------------------------------------------------------ */
/* 굽기                                                                 */
/* ------------------------------------------------------------------ */

function strokeRoutes(c: C, map: ResolvedMap, width: number, color: string) {
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  c.lineWidth = width;
  c.strokeStyle = color;
  for (const r of map.routes) {
    c.beginPath();
    r.points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.stroke();
  }
  c.restore();
}

type RGB = [number, number, number];

function bakePixel(map: ResolvedMap, spawns: boolean): HTMLCanvasElement {
  const { width: w, height: h, theme } = map.def;
  const W = Math.ceil(w / TERRAIN_PX);
  const H = Math.ceil(h / TERRAIN_PX);
  const pal = THEMES[theme];
  const pw = map.def.pathWidth;

  // 1) 거리 고리 마스크: R = 길에서 가까운 정도(0..8), G = 코어 빛 구멍(0..6), B = 입구 동굴(0..6)
  const mk = document.createElement("canvas");
  mk.width = W;
  mk.height = H;
  const m = mk.getContext("2d", { willReadFrequently: true })!;
  m.fillStyle = "#000";
  m.fillRect(0, 0, W, H);
  m.scale(1 / TERRAIN_PX, 1 / TERRAIN_PX);
  m.globalCompositeOperation = "lighten";
  const rings: [number, number][] = [[520, 1], [380, 2], [260, 3], [170, 4], [100, 5], [50, 6], [14, 7], [0, 8]];
  for (const [ex, v] of rings) strokeRoutes(m, map, pw + ex, `rgb(${v * 30},0,0)`);
  const holes: [Vec2, number][] = [[map.core, 260], ...map.subCores.map((s) => [s.pos, 170] as [Vec2, number])];
  for (const [p, r] of holes)
    for (let i = 1; i <= 6; i++) {
      m.fillStyle = `rgb(0,${i * 30},0)`;
      m.beginPath();
      m.arc(p.x, p.y, r * (1 - (i - 1) / 6.5), 0, Math.PI * 2);
      m.fill();
    }
  if (spawns)
    for (const sp of map.spawns)
      for (let i = 1; i <= 6; i++) {
        m.fillStyle = `rgb(0,0,${i * 30})`;
        m.beginPath();
        m.arc(sp.pos.x, sp.pos.y, 104 * (1 - (i - 1) / 6.2), 0, Math.PI * 2);
        m.fill();
      }
  const md = m.getImageData(0, 0, W, H).data;

  // 2) 색 표 (어둠 5단계 × 톤)
  const dk = hex("#" + pal.dark.split(",").map((v) => (+v).toString(16).padStart(2, "0")).join(""));
  const darkK = CAVE_DARK[theme];
  const dim = (c: string, step: number): RGB => {
    const a = hex(c);
    const t = Math.min(0.92, darkK * 1.6 * (step / 4));
    return [a[0] + (dk[0] - a[0]) * t, a[1] + (dk[1] - a[1]) * t, a[2] + (dk[2] - a[2]) * t];
  };
  const gTones = [shade(pal.ground, 0.84), pal.ground, pal.ground2, pal.speck];
  const G: RGB[][] = [0, 1, 2, 3, 4].map((s) => gTones.map((c) => dim(c, s)));
  const pTones = [shade(pal.path, 0.86), pal.path, pal.path2, shade(pal.path2, 1.12)];
  const mortar = hex(shade(pal.edge, 1.25));
  const curb = [hex(pal.edge), hex(pal.stone), hex(pal.stoneHi)];
  const acc = hex(pal.accent);
  const lavaC = [hex("#ff5a1e"), hex("#ffb03c")];

  const img = new ImageData(W, H);
  const d = img.data;
  const seed = (w * 31 + h * 7 + theme.length) | 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const lvl = Math.round(md[i] / 30);
      const hole = Math.round(md[i + 1] / 30);
      const cave = Math.round(md[i + 2] / 30);
      const b = bayer(x, y);
      let col: RGB;
      if (lvl >= 8) {
        // 자갈길: 5px 보로노이 돌
        const cx = Math.floor(x / 5);
        const cy = Math.floor(y / 5);
        let d1 = 1e9;
        let d2 = 1e9;
        let best = 0;
        let bx = 0;
        let by = 0;
        for (let j = -1; j <= 1; j++)
          for (let k = -1; k <= 1; k++) {
            const px = (cx + k) * 5 + h2(cx + k, cy + j, seed) * 5;
            const py = (cy + j) * 5 + h2(cx + k, cy + j, seed + 7) * 5;
            const dd = (x + 0.5 - px) ** 2 + (y + 0.5 - py) ** 2;
            if (dd < d1) {
              d2 = d1;
              d1 = dd;
              best = h2(cx + k, cy + j, seed + 3);
              bx = px;
              by = py;
            } else if (dd < d2) d2 = dd;
          }
        if (Math.sqrt(d2) - Math.sqrt(d1) < 0.9) col = mortar;
        else {
          let tone = best < 0.3 ? 0 : best < 0.7 ? 1 : 2;
          if (y + 0.5 - by < -1.2 && x + 0.5 - bx < 1) tone = Math.min(3, tone + 1);
          col = hex(pTones[tone]);
        }
      } else if (lvl === 7) {
        // 연석: 바깥쪽 어두운 테두리 + 돌 알갱이
        const r = h2(x >> 1, y >> 1, seed + 11);
        col = r < 0.55 ? curb[0] : r < 0.85 ? curb[1] : curb[2];
      } else {
        // 바닥: 큰 얼룩 + 잔결 노이즈를 4톤으로 디더
        let n = vnoise(x / 28, y / 28, seed) * 0.72 + vnoise(x / 7, y / 7, seed + 1) * 0.28;
        if (theme === "canyon") n = n * 0.6 + (Math.sin(y / 6 + vnoise(x / 30, y / 30, seed + 2) * 6) * 0.5 + 0.5) * 0.4;
        let tone = Math.min(3, Math.max(0, Math.floor((n - 0.12) * 4.2 + (b - 0.5) * 0.7)));
        if (h2(x, y, seed + 5) > 0.993) tone = 3;
        // 어둠: 길 고리 · 코어 빛 중 밝은 쪽
        const lit = Math.max(lvl, hole);
        const dark = Math.max(0, Math.min(4, (6 - lit) * 0.8 + (b - 0.5) * 0.9));
        col = G[Math.round(dark)][tone];
        if (theme === "cathedral" && ((x % 16 === 0) || (y % 16 === 0)) && lit >= 3) col = G[Math.round(dark)][0];
        if (theme === "crystal" && Math.abs(vnoise(x / 16, y / 16, seed + 9) - 0.5) < 0.012 && lit >= 2) col = b > 0.5 ? acc : G[Math.round(dark)][3];
        if (theme === "lava") {
          const v = Math.abs(vnoise(x / 24, y / 24, seed + 4) - 0.5);
          if (v < 0.014) col = lavaC[v < 0.006 ? 1 : 0];
        }
      }
      // 입구 동굴: 가운데로 갈수록 검고 붉은 기운
      if (cave > 0) {
        const t = Math.min(1, (cave / 6) * 1.1 + (b - 0.5) * 0.25);
        const deep: RGB = cave >= 5 ? [8, 2, 2] : [34, 8, 6];
        col = [col[0] + (deep[0] - col[0]) * t, col[1] + (deep[1] - col[1]) * t, col[2] + (deep[2] - col[2]) * t];
      }
      d[i] = col[0];
      d[i + 1] = col[1];
      d[i + 2] = col[2];
      d[i + 3] = 255;
    }
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const c = cv.getContext("2d")!;
  c.putImageData(img, 0, 0);
  c.imageSmoothingEnabled = false;

  // 3) 테마 풀 · 마법진 · 장식 · 입구 바위
  const rnd = mulberry32(seed);
  if (theme === "moss") tufts(c, W, H, md, rnd);
  drawRunes(c, map);
  drawDecor(c, map.decor, pal, theme);
  if (spawns) drawSpawnRocks(c, map, pal);
  return cv;
}

/* ------------------------------------------------------------------ */
/* 도트 장식                                                             */
/* ------------------------------------------------------------------ */

const sprCache = new Map<string, HTMLCanvasElement>();
function sprite(key: string, build: () => Grid): HTMLCanvasElement {
  let s = sprCache.get(key);
  if (!s) {
    s = build().canvas();
    sprCache.set(key, s);
  }
  return s;
}
/** 발(아래 가운데) 기준으로 찍기 */
function put(c: C, s: HTMLCanvasElement, x: number, y: number) {
  c.drawImage(s, Math.round(x - s.width / 2), Math.round(y - s.height));
}

function tufts(c: C, W: number, H: number, md: Uint8ClampedArray, rnd: () => number) {
  const t = sprite("tuft", () => {
    const g = new Grid(5, 4);
    g.set(1, 1, "#7aa448");
    g.set(2, 0, "#8cbc52");
    g.set(3, 1, "#7aa448");
    g.rect(1, 2, 3, 2, "#5a8236");
    return g;
  });
  for (let i = 0; i < (W * H) / 900; i++) {
    const x = Math.floor(rnd() * W);
    const y = Math.floor(rnd() * H);
    const lvl = Math.round(md[(y * W + x) * 4] / 30);
    if (lvl >= 3 && lvl <= 6) put(c, t, x, y);
  }
}

function drawRunes(c: C, map: ResolvedMap) {
  const circles: [Vec2, number, string][] = [[map.core, 74, "#a78bfa"], ...map.subCores.map((s) => [s.pos, 50, "#7dd3fc"] as [Vec2, number, string])];
  for (const [p, r, col] of circles) {
    const key = `rune${r}${col}`;
    const s = sprite(key, () => {
      const R = Math.round(r / TERRAIN_PX);
      const g = new Grid(R * 2 + 4, Math.round(R * 1.1) + 4);
      const cx = g.w / 2;
      const cy = g.h / 2;
      for (let y = 0; y < g.h; y++)
        for (let x = 0; x < g.w; x++) {
          const dx = (x + 0.5 - cx) / R;
          const dy = (y + 0.5 - cy) / (R * 0.55);
          const dd = Math.sqrt(dx * dx + dy * dy);
          if (Math.abs(dd - 1) < 0.05 || Math.abs(dd - 0.8) < 0.04) g.set(x, y, col);
          else if (dd < 0.8 && bayer(x, y) > 0.82) g.set(x, y, shade(col, 0.7) + "99");
        }
      for (let i = 0; i < 16; i += 2) {
        const a = (i / 16) * Math.PI * 2;
        g.set(cx + Math.cos(a) * R * 0.9, cy + Math.sin(a) * R * 0.5, mix(col, "#ffffff", 0.5));
      }
      return g;
    });
    c.drawImage(s, Math.round(p.x / TERRAIN_PX - s.width / 2), Math.round((p.y + r * 0.18) / TERRAIN_PX - s.height / 2));
  }
}

function rockG(n: number, pal: Palette, v: number): Grid {
  const g = new Grid(n + 2, Math.ceil(n * 0.8) + 2);
  const cx = g.w / 2;
  g.ell(cx, g.h - 1 - n * 0.32, n / 2, n * 0.36, pal.stone);
  g.ell(cx - n * 0.12, g.h - 1 - n * 0.42, n * 0.28, n * 0.2, pal.stoneHi);
  if (v > 0.5) g.line(cx, g.h - 2 - n * 0.5, cx + n * 0.2, g.h - 2, shade(pal.stone, 0.7));
  g.shadeEdge(0.78);
  g.outline();
  return g;
}

function decorSprite(kind: Decor["kind"], n: number, pal: Palette, theme: MapTheme, v: number): Grid {
  switch (kind) {
    case "rock":
      return rockG(n, pal, v);
    case "pillar": {
      const g = new Grid(10, 26);
      g.rect(1, 22, 8, 3, pal.stone);
      g.rect(2, 4, 6, 18, pal.stoneHi);
      g.rect(2, 4, 2, 18, shade(pal.stoneHi, 1.12));
      g.rect(1, 2, 8, 3, pal.stone);
      if (v > 0.5) g.rect(4, 0, 3, 2, pal.stone);
      for (const y of [9, 15]) g.rect(2, y, 6, 1, shade(pal.stoneHi, 0.8));
      g.shadeEdge(0.8);
      return g.outline();
    }
    case "crystal": {
      const col = theme === "lava" ? "#ff6a4a" : theme === "crystal" ? "#8ad8ff" : "#b48cff";
      const g = new Grid(12, 16);
      g.tri([[4, 15], [8, 15], [6, 1]], col);
      g.tri([[1, 15], [5, 15], [2, 6]], shade(col, 0.8));
      g.tri([[7, 15], [11, 15], [10, 5]], shade(col, 0.9));
      g.line(5, 4, 5, 13, mix(col, "#ffffff", 0.6));
      g.shadeEdge(0.8);
      return g.outline();
    }
    case "bones": {
      const g = new Grid(12, 8);
      g.line(1, 6, 9, 3, "#ddd4bc");
      g.set(0, 6, "#ddd4bc");
      g.set(10, 2, "#ddd4bc");
      g.ell(8, 4.5, 2, 2, "#ece4cf");
      g.set(8, 4, "#2a2020");
      return g.outline();
    }
    case "pool": {
      const lava = theme === "lava";
      const g = new Grid(n + 4, Math.ceil(n * 0.6) + 3);
      const cx = g.w / 2;
      const cy = g.h / 2;
      g.ell(cx, cy, n / 2 + 1, n * 0.3 + 1, pal.edge);
      g.ell(cx, cy, n / 2, n * 0.3, lava ? "#e0481e" : "#1e4660");
      g.ell(cx - n * 0.1, cy - 1, n * 0.25, n * 0.1, lava ? "#ffb03c" : "#3e7a9a");
      return g;
    }
    case "torch": {
      const g = new Grid(6, 16);
      g.rect(2, 6, 2, 10, "#5c3a22");
      g.rect(1, 5, 4, 2, "#3a2a1a");
      g.tri([[1, 5], [5, 5], [3, 0]], "#ff9a3c");
      g.set(3, 3, "#ffe08a");
      return g.outline();
    }
    case "mushroom": {
      const g = new Grid(10, 8);
      g.rect(4, 4, 2, 4, "#e8dcc4");
      g.ell(5, 3.5, 4, 2.5, v > 0.5 ? "#c8463a" : "#8a6ad6");
      g.set(3, 3, "#ffffff");
      g.set(6, 2, "#ffffff");
      return g.outline();
    }
    default:
      return rockG(n, pal, v);
  }
}

function drawDecor(c: C, decor: Decor[], pal: Palette, theme: MapTheme) {
  const list = [...decor].sort((a, b) => a.pos.y - b.pos.y);
  for (const dc of list) {
    const v = (dc.seed % 1000) / 1000;
    const n = Math.max(4, Math.round((dc.r * 2.4) / TERRAIN_PX));
    const key = `${theme}|${dc.kind}|${dc.kind === "rock" || dc.kind === "pool" ? n : 0}|${v > 0.5 ? 1 : 0}`;
    let s = sprite(key, () => decorSprite(dc.kind, n, pal, theme, v));
    if (dc.seed % 2 === 1 && dc.kind !== "pool") s = flipped(s);
    // 접지 그림자 (도트 반투명)
    c.fillStyle = "rgba(0,0,0,0.35)";
    const sw = Math.round(s.width * 0.7);
    c.fillRect(Math.round(dc.pos.x / TERRAIN_PX - sw / 2), Math.round(dc.pos.y / TERRAIN_PX + dc.r * 0.45 / TERRAIN_PX), sw, 2);
    put(c, s, dc.pos.x / TERRAIN_PX, (dc.pos.y + dc.r * 0.55) / TERRAIN_PX);
  }
}

const flipCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function flipped(s: HTMLCanvasElement): HTMLCanvasElement {
  let f = flipCache.get(s);
  if (!f) {
    f = document.createElement("canvas");
    f.width = s.width;
    f.height = s.height;
    const x = f.getContext("2d")!;
    x.translate(s.width, 0);
    x.scale(-1, 1);
    x.drawImage(s, 0, 0);
    flipCache.set(s, f);
  }
  return f;
}

function drawSpawnRocks(c: C, map: ResolvedMap, pal: Palette) {
  for (const sp of map.spawns) {
    const rnd = mulberry32(Math.round(sp.pos.x * 13 + sp.pos.y));
    const list: [number, number, number][] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const dd = 58 + rnd() * 14;
      list.push([sp.pos.x + Math.cos(a) * dd, sp.pos.y + Math.sin(a) * dd * 0.8, Math.round((9 + rnd() * 8) * 2.2 / TERRAIN_PX)]);
    }
    list.sort((a, b) => a[1] - b[1]);
    for (const [x, y, n] of list) put(c, sprite(`${map.def.theme}|sr${n}`, () => rockG(n, pal, 0.7)), x / TERRAIN_PX, y / TERRAIN_PX + n * 0.4);
  }
}
