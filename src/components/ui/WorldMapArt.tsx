"use client";

/**
 * 월드맵 채색 지도 (v8) — 이미지 없이 캔버스로 그린 밝은 판타지 지도.
 * 챕터 테마마다 땅 · 숲 · 물 · 바위 · 수정 · 폐허 · 용암을 깔고, 스테이지를 잇는 흙길과 가장자리 구름을 얹는다.
 */
import { useEffect, useRef } from "react";

import type { MapTheme } from "@/types/game";

type Pt = { x: number; y: number };
type C = CanvasRenderingContext2D;

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const PAL: Record<MapTheme, { g0: string; g1: string; light: string; dark: string; road: string; roadEdge: string }> = {
  moss: { g0: "#8fcf55", g1: "#3f8a2c", light: "rgba(230,255,160,0.5)", dark: "rgba(20,60,15,0.5)", road: "#d9b27a", roadEdge: "#6b4a26" },
  canyon: { g0: "#f0a860", g1: "#a84e22", light: "rgba(255,230,170,0.5)", dark: "rgba(90,25,5,0.5)", road: "#f2d29a", roadEdge: "#7a3a14" },
  crystal: { g0: "#7a78d8", g1: "#2e2a6e", light: "rgba(200,220,255,0.45)", dark: "rgba(15,10,50,0.55)", road: "#b8b0e8", roadEdge: "#2a2058" },
  cathedral: { g0: "#a8c27a", g1: "#5a6a46", light: "rgba(255,245,210,0.45)", dark: "rgba(30,30,25,0.5)", road: "#e6d8b8", roadEdge: "#6a5a40" },
  lava: { g0: "#6a3a30", g1: "#26120e", light: "rgba(255,170,90,0.35)", dark: "rgba(10,0,0,0.6)", road: "#b08a70", roadEdge: "#2a140c" },
};

function curve(pts: Pt[], steps = 24): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const mx = (a.x + b.x) / 2;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      // 큐빅 (a, (mx,a.y), (mx,b.y), b)
      const x = u * u * u * a.x + 3 * u * u * t * mx + 3 * u * t * t * mx + t * t * t * b.x;
      const y = u * u * u * a.y + 3 * u * u * t * a.y + 3 * u * t * t * b.y + t * t * t * b.y;
      out.push({ x, y });
    }
  }
  return out;
}

function nearRoad(road: Pt[], x: number, y: number, r: number) {
  for (const p of road) if ((p.x - x) ** 2 + (p.y - y) ** 2 < r * r) return true;
  return false;
}

function blob(c: C, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function tree(c: C, x: number, y: number, s: number, hue: [string, string, string]) {
  // 그림자
  c.fillStyle = "rgba(10,30,5,0.35)";
  c.beginPath();
  c.ellipse(x + s * 0.3, y + s * 0.15, s * 1.0, s * 0.45, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#4a2c14";
  c.fillRect(x - s * 0.12, y - s * 0.3, s * 0.24, s * 0.4);
  const puffs: [number, number, number][] = [
    [0, -s * 0.9, s * 0.62],
    [-s * 0.5, -s * 0.55, s * 0.5],
    [s * 0.5, -s * 0.55, s * 0.5],
    [0, -s * 0.45, s * 0.55],
  ];
  c.fillStyle = "#1a2e0a";
  for (const [dx, dy, r] of puffs) {
    c.beginPath();
    c.arc(x + dx, y + dy, r + 1.4, 0, Math.PI * 2);
    c.fill();
  }
  for (const [dx, dy, r] of puffs) {
    const g = c.createRadialGradient(x + dx - r * 0.35, y + dy - r * 0.4, r * 0.1, x + dx, y + dy, r);
    g.addColorStop(0, hue[0]);
    g.addColorStop(0.55, hue[1]);
    g.addColorStop(1, hue[2]);
    c.fillStyle = g;
    c.beginPath();
    c.arc(x + dx, y + dy, r, 0, Math.PI * 2);
    c.fill();
  }
}

function rock(c: C, x: number, y: number, s: number, light: string, mid: string, dark: string) {
  c.fillStyle = "rgba(0,0,0,0.3)";
  c.beginPath();
  c.ellipse(x + s * 0.2, y + s * 0.35, s, s * 0.4, 0, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.moveTo(x - s, y + s * 0.3);
  c.lineTo(x - s * 0.7, y - s * 0.5);
  c.lineTo(x - s * 0.1, y - s * 0.8);
  c.lineTo(x + s * 0.7, y - s * 0.4);
  c.lineTo(x + s, y + s * 0.3);
  c.closePath();
  const g = c.createLinearGradient(x - s, y - s, x + s, y + s);
  g.addColorStop(0, light);
  g.addColorStop(0.5, mid);
  g.addColorStop(1, dark);
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = "rgba(20,12,6,0.85)";
  c.lineWidth = 1.4;
  c.stroke();
}

function water(c: C, x: number, y: number, rx: number, ry: number, deep: string, shallow: string) {
  c.fillStyle = "rgba(255,250,220,0.55)";
  c.beginPath();
  c.ellipse(x, y, rx + 4, ry + 3, 0, 0, Math.PI * 2);
  c.fill();
  const g = c.createRadialGradient(x - rx * 0.2, y - ry * 0.2, 2, x, y, rx);
  g.addColorStop(0, shallow);
  g.addColorStop(1, deep);
  c.fillStyle = g;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "rgba(255,255,255,0.55)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.ellipse(x - rx * 0.15, y - ry * 0.2, rx * 0.5, ry * 0.3, 0, Math.PI * 1.1, Math.PI * 1.7);
  c.stroke();
}

function crystalCluster(c: C, x: number, y: number, s: number, hue: [string, string, string], glow: string) {
  blob(c, x, y - s * 0.6, s * 2.2, glow);
  const shards: [number, number, number, number][] = [
    [-0.5, 0, 0.35, -0.3],
    [0.45, 0, 0.32, 0.25],
    [0, 0, 0.42, 0],
  ];
  for (const [dx, dy, w, lean] of shards) {
    const bx = x + dx * s;
    const by = y + dy * s;
    const h = s * (1.4 + w);
    c.beginPath();
    c.moveTo(bx - w * s, by);
    c.lineTo(bx - w * s * 0.7 + lean * s, by - h * 0.8);
    c.lineTo(bx + lean * s, by - h);
    c.lineTo(bx + w * s * 0.7 + lean * s, by - h * 0.8);
    c.lineTo(bx + w * s, by);
    c.closePath();
    const g = c.createLinearGradient(bx - w * s, by - h, bx + w * s, by);
    g.addColorStop(0, hue[0]);
    g.addColorStop(0.5, hue[1]);
    g.addColorStop(1, hue[2]);
    c.fillStyle = g;
    c.fill();
    c.strokeStyle = "rgba(10,5,30,0.9)";
    c.lineWidth = 1.3;
    c.stroke();
    c.strokeStyle = "rgba(255,255,255,0.7)";
    c.beginPath();
    c.moveTo(bx - w * s * 0.4 + lean * s * 0.5, by - h * 0.15);
    c.lineTo(bx + lean * s * 0.9, by - h * 0.92);
    c.stroke();
  }
}

function mesa(c: C, x: number, y: number, w: number, h: number) {
  c.fillStyle = "rgba(60,15,0,0.35)";
  c.beginPath();
  c.ellipse(x + w * 0.1, y + 4, w * 0.6, h * 0.25, 0, 0, Math.PI * 2);
  c.fill();
  // 옆면 (줄무늬)
  c.beginPath();
  c.moveTo(x - w / 2, y);
  c.lineTo(x - w * 0.42, y - h);
  c.lineTo(x + w * 0.42, y - h);
  c.lineTo(x + w / 2, y);
  c.closePath();
  const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, "#f5b070");
  g.addColorStop(0.5, "#c0602a");
  g.addColorStop(1, "#7a2e10");
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = "rgba(60,15,0,0.9)";
  c.lineWidth = 1.5;
  c.stroke();
  c.strokeStyle = "rgba(120,40,10,0.5)";
  for (let i = 1; i < 4; i++) {
    c.beginPath();
    c.moveTo(x - w * (0.5 - i * 0.02), y - (h * i) / 4);
    c.lineTo(x + w * (0.5 - i * 0.02), y - (h * i) / 4);
    c.stroke();
  }
  // 윗면
  c.beginPath();
  c.ellipse(x, y - h, w * 0.42, h * 0.16, 0, 0, Math.PI * 2);
  c.fillStyle = "#ffd29a";
  c.fill();
  c.strokeStyle = "rgba(60,15,0,0.9)";
  c.stroke();
  c.fillStyle = "#6a9a3a";
  c.beginPath();
  c.ellipse(x - w * 0.1, y - h - 1, w * 0.12, h * 0.06, 0, 0, Math.PI * 2);
  c.fill();
}

function pillar(c: C, x: number, y: number, h: number, broken: boolean) {
  c.fillStyle = "rgba(20,20,10,0.35)";
  c.beginPath();
  c.ellipse(x + 5, y + 2, 12, 4, 0, 0, Math.PI * 2);
  c.fill();
  const w = 9;
  const g = c.createLinearGradient(x - w, 0, x + w, 0);
  g.addColorStop(0, "#fffaf0");
  g.addColorStop(0.5, "#d8ccb0");
  g.addColorStop(1, "#8a7e64");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x - w, y);
  c.lineTo(x - w, y - h);
  if (broken) {
    c.lineTo(x - 3, y - h - 5);
    c.lineTo(x + 2, y - h + 2);
    c.lineTo(x + w, y - h - 3);
  } else c.lineTo(x + w, y - h);
  c.lineTo(x + w, y);
  c.closePath();
  c.fill();
  c.strokeStyle = "rgba(40,30,15,0.9)";
  c.lineWidth = 1.3;
  c.stroke();
  c.strokeStyle = "rgba(90,80,60,0.5)";
  for (const dx of [-4, 0, 4]) {
    c.beginPath();
    c.moveTo(x + dx, y - 2);
    c.lineTo(x + dx, y - h + 3);
    c.stroke();
  }
  c.fillStyle = "#e8dcc0";
  c.fillRect(x - w - 3, y - 4, w * 2 + 6, 5);
  c.strokeRect(x - w - 3, y - 4, w * 2 + 6, 5);
  if (!broken) {
    c.fillRect(x - w - 3, y - h - 4, w * 2 + 6, 5);
    c.strokeRect(x - w - 3, y - h - 4, w * 2 + 6, 5);
  }
}

function cloud(c: C, x: number, y: number, s: number) {
  const puffs: [number, number, number][] = [
    [0, 0, 1],
    [-0.9, 0.2, 0.75],
    [0.9, 0.25, 0.8],
    [-0.4, -0.45, 0.7],
    [0.45, -0.4, 0.75],
    [1.6, 0.4, 0.55],
    [-1.6, 0.4, 0.5],
  ];
  c.fillStyle = "rgba(60,70,110,0.25)";
  for (const [dx, dy, r] of puffs) {
    c.beginPath();
    c.arc(x + dx * s + 4, y + dy * s + 6, r * s, 0, Math.PI * 2);
    c.fill();
  }
  for (const [dx, dy, r] of puffs) {
    const g = c.createRadialGradient(x + dx * s - r * s * 0.3, y + dy * s - r * s * 0.4, 1, x + dx * s, y + dy * s, r * s);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.7, "#eef0ff");
    g.addColorStop(1, "#c4c8e4");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2);
    c.fill();
  }
}

export function paintWorldMap(c: C, W: number, H: number, theme: MapTheme, nodes: Pt[], seed: number) {
  const P = PAL[theme];
  const r = rng(seed);
  // 바탕
  const bg = c.createLinearGradient(0, 0, W * 0.3, H);
  bg.addColorStop(0, P.g0);
  bg.addColorStop(1, P.g1);
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) blob(c, r() * W, r() * H, 30 + r() * 110, r() < 0.5 ? P.light : P.dark);

  const road = curve([{ x: -30, y: nodes[0].y + 30 }, ...nodes, { x: W + 30, y: nodes[nodes.length - 1].y - 30 }]);
  const free = (x: number, y: number, m: number) => !nearRoad(road, x, y, m);

  // 테마 지형
  if (theme === "moss") {
    water(c, W * 0.5, H * 0.82, 60, 22, "#1a6aa0", "#7ad6f0");
    water(c, W * 0.86, H * 0.55, 38, 16, "#1a6aa0", "#7ad6f0");
    for (let i = 0; i < 70; i++) {
      const x = r() * W;
      const y = r() * H;
      if (!free(x, y, 46) || (Math.abs(x - W * 0.5) < 80 && Math.abs(y - H * 0.82) < 34)) continue;
      tree(c, x, y, 9 + r() * 9, r() < 0.3 ? ["#d8f080", "#7ab83a", "#2e6418"] : ["#a8e060", "#4a9a2a", "#1e4e10"]);
    }
    for (let i = 0; i < 10; i++) {
      const x = r() * W;
      const y = r() * H;
      if (free(x, y, 30)) rock(c, x, y, 6 + r() * 6, "#f2f0e4", "#a8a49a", "#5a5650");
    }
  } else if (theme === "canyon") {
    // 마른 강
    c.strokeStyle = "rgba(120,40,10,0.45)";
    c.lineWidth = 26;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(W * 0.05, H * 0.05);
    c.bezierCurveTo(W * 0.3, H * 0.4, W * 0.6, H * 0.0, W * 0.95, H * 0.3);
    c.stroke();
    const items: [number, number][] = [];
    for (let i = 0; i < 26; i++) items.push([r() * W, r() * H]);
    items.sort((a, b) => a[1] - b[1]);
    for (const [x, y] of items) if (free(x, y, 60)) mesa(c, x, y, 34 + r() * 30, 18 + r() * 22);
    for (let i = 0; i < 30; i++) {
      const x = r() * W;
      const y = r() * H;
      if (free(x, y, 34)) tree(c, x, y, 5 + r() * 4, ["#e0d070", "#9a8a2a", "#4a3a10"]);
    }
  } else if (theme === "crystal") {
    // 청록 물길
    for (const [y0, y1] of [
      [H * 0.92, H * 0.7],
      [H * 0.15, H * 0.05],
    ]) {
      c.strokeStyle = "rgba(255,255,255,0.4)";
      c.lineWidth = 22;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(-10, y0);
      c.bezierCurveTo(W * 0.3, y0 - 40, W * 0.6, y1 + 50, W + 10, y1);
      c.stroke();
      c.strokeStyle = "#2ad0d8";
      c.lineWidth = 16;
      c.stroke();
      c.strokeStyle = "rgba(200,255,255,0.7)";
      c.lineWidth = 3;
      c.stroke();
    }
    for (let i = 0; i < 22; i++) {
      const x = r() * W;
      const y = r() * H;
      if (free(x, y, 44)) rock(c, x, y, 10 + r() * 12, "#a8a8e0", "#5a5aa0", "#24204a");
    }
    for (let i = 0; i < 22; i++) {
      const x = r() * W;
      const y = r() * H;
      if (free(x, y, 40))
        crystalCluster(c, x, y, 7 + r() * 7, r() < 0.5 ? ["#f0f8ff", "#58d8f0", "#10508a"] : ["#fbeaff", "#c070ff", "#4a1490"], r() < 0.5 ? "rgba(90,220,255,0.35)" : "rgba(190,110,255,0.35)");
    }
  } else if (theme === "cathedral") {
    // 깔린 돌 바닥 조각
    for (let i = 0; i < 18; i++) {
      const x = r() * W;
      const y = r() * H;
      if (!free(x, y, 40)) continue;
      c.fillStyle = "rgba(230,220,195,0.6)";
      c.strokeStyle = "rgba(80,70,50,0.6)";
      c.lineWidth = 1;
      for (let k = 0; k < 6; k++) {
        const px = x + (k % 3) * 14 - 14;
        const py = y + Math.floor(k / 3) * 10;
        c.fillRect(px, py, 13, 9);
        c.strokeRect(px, py, 13, 9);
      }
    }
    for (let i = 0; i < 40; i++) {
      const x = r() * W;
      const y = r() * H;
      if (free(x, y, 40)) tree(c, x, y, 7 + r() * 7, ["#c8e080", "#6a9a3a", "#2a4a14"]);
    }
    const ps: [number, number][] = [];
    for (let i = 0; i < 16; i++) ps.push([r() * W, r() * H]);
    ps.sort((a, b) => a[1] - b[1]);
    for (const [x, y] of ps) if (free(x, y, 44)) pillar(c, x, y, 22 + r() * 22, r() < 0.6);
  } else {
    // 용암 강
    for (const [y0, y1, w] of [
      [H * 0.85, H * 0.6, 20],
      [H * 0.1, H * 0.25, 14],
    ] as [number, number, number][]) {
      c.lineCap = "round";
      c.strokeStyle = "rgba(255,120,30,0.25)";
      c.lineWidth = w * 3;
      c.beginPath();
      c.moveTo(-10, y0);
      c.bezierCurveTo(W * 0.35, y0 + 30, W * 0.6, y1 - 40, W + 10, y1);
      c.stroke();
      c.strokeStyle = "#ff5a14";
      c.lineWidth = w;
      c.stroke();
      c.strokeStyle = "#ffd25a";
      c.lineWidth = w * 0.4;
      c.stroke();
    }
    for (let i = 0; i < 30; i++) {
      const x = r() * W;
      const y = r() * H;
      if (free(x, y, 40)) rock(c, x, y, 8 + r() * 14, "#7a5a50", "#3a2420", "#120806");
    }
    for (let i = 0; i < 24; i++) blob(c, r() * W, r() * H, 20 + r() * 30, "rgba(255,110,30,0.22)");
  }

  // 흙길
  c.lineCap = "round";
  c.lineJoin = "round";
  const stroke = (w: number, col: string) => {
    c.strokeStyle = col;
    c.lineWidth = w;
    c.beginPath();
    road.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.stroke();
  };
  stroke(30, "rgba(0,0,0,0.25)");
  stroke(26, P.roadEdge);
  stroke(21, P.road);
  stroke(8, "rgba(255,255,255,0.22)");
  // 길 위 자갈 점
  c.fillStyle = "rgba(90,60,30,0.35)";
  for (let i = 0; i < road.length; i += 3) {
    const p = road[i];
    c.beginPath();
    c.arc(p.x + (r() - 0.5) * 14, p.y + (r() - 0.5) * 14, 1.2 + r() * 1.5, 0, Math.PI * 2);
    c.fill();
  }

  // 가장자리 구름 (판타지 지도 테두리)
  const cl: [number, number, number][] = [
    [-10, 20, 34],
    [70, -6, 26],
    [W - 60, -4, 30],
    [W + 6, 60, 30],
    [-14, H - 80, 28],
    [W + 10, H - 120, 26],
  ];
  if (theme !== "lava" && theme !== "crystal") for (const [x, y, s] of cl) cloud(c, x, y, s);
  else {
    // 동굴 · 용암은 구름 대신 어둠
    const v = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, theme === "lava" ? "rgba(20,0,0,0.55)" : "rgba(5,0,25,0.55)");
    c.fillStyle = v;
    c.fillRect(0, 0, W, H);
  }
}

export function WorldMapArt({ theme, nodes, className, seed = 7 }: { theme: MapTheme; nodes: Pt[]; className?: string; seed?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const draw = () => {
      const box = cv.getBoundingClientRect();
      const lw = cv.offsetWidth || 720;
      const lh = cv.offsetHeight || 405;
      const scale = box.width / lw || 1;
      const k = Math.min(3, (window.devicePixelRatio || 1) * scale);
      cv.width = Math.round(lw * k);
      cv.height = Math.round(lh * k);
      const c = cv.getContext("2d")!;
      c.setTransform(k * (lw / 720), 0, 0, k * (lh / 405), 0, 0);
      paintWorldMap(c, 720, 405, theme, nodes, seed);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [theme, nodes, seed]);
  return <canvas ref={ref} className={className} aria-hidden />;
}
