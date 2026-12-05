"use client";

/**
 * 타이틀 일러스트 (v8) — "충돌" 구도.
 * 왼쪽은 노을빛 모험가 원정대, 오른쪽은 푸른 독기의 던전 군단, 가운데서 불꽃이 튄다.
 * 720x405 가상 좌표. 정적인 배경은 한 번 그려 두고, 인물 · 불씨만 30fps 로 다시 그린다.
 */
import { useEffect, useRef } from "react";

import { ENEMIES } from "@/data/balance";
import type { EnemyId } from "@/types/game";

import { drawSpriteLit, type SpriteId } from "../stage/sprites";

const W = 720;
const H = 405;
type C = CanvasRenderingContext2D;

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function mountains(c: C, x0: number, x1: number, base: number, amp: number, seed: number, fill: string | CanvasGradient) {
  const r = rng(seed);
  c.beginPath();
  c.moveTo(x0, H);
  c.lineTo(x0, base);
  let x = x0;
  while (x < x1) {
    const w = 30 + r() * 60;
    const peak = base - amp * (0.4 + r() * 0.6);
    c.lineTo(x + w * 0.5, peak);
    c.lineTo(x + w, base - r() * amp * 0.3);
    x += w;
  }
  c.lineTo(x1, H);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

function paintStatic(c: C) {
  // 왼쪽 노을 하늘 · 오른쪽 독기 하늘 — 대각선으로 갈린다
  const left = c.createLinearGradient(0, 0, 0, H);
  left.addColorStop(0, "#3a1a10");
  left.addColorStop(0.35, "#c8682a");
  left.addColorStop(0.6, "#f6b45a");
  left.addColorStop(1, "#5a2410");
  const right = c.createLinearGradient(0, 0, 0, H);
  right.addColorStop(0, "#081a1e");
  right.addColorStop(0.35, "#1f5a58");
  right.addColorStop(0.6, "#3a9a7a");
  right.addColorStop(1, "#0a1a1c");
  c.fillStyle = left;
  c.fillRect(0, 0, W, H);
  c.save();
  c.beginPath();
  c.moveTo(400, 0);
  c.lineTo(W, 0);
  c.lineTo(W, H);
  c.lineTo(320, H);
  c.closePath();
  c.clip();
  c.fillStyle = right;
  c.fillRect(0, 0, W, H);
  // 보랏빛 독기 구름
  for (let i = 0; i < 14; i++) {
    const r = rng(i * 7 + 3);
    const x = 380 + r() * 360;
    const y = 40 + r() * 200;
    const g = c.createRadialGradient(x, y, 0, x, y, 60 + r() * 60);
    g.addColorStop(0, "rgba(140,90,200,0.35)");
    g.addColorStop(1, "rgba(140,90,200,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }
  c.restore();
  // 왼쪽 햇살 구름
  for (let i = 0; i < 12; i++) {
    const r = rng(i * 11 + 5);
    const x = r() * 380;
    const y = 30 + r() * 160;
    const g = c.createRadialGradient(x, y, 0, x, y, 50 + r() * 60);
    g.addColorStop(0, "rgba(255,230,170,0.35)");
    g.addColorStop(1, "rgba(255,230,170,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }
  // 산 (먼 → 가까운)
  const ml = c.createLinearGradient(0, 150, 0, H);
  ml.addColorStop(0, "#a8502a");
  ml.addColorStop(1, "#4a1a0a");
  mountains(c, -20, 380, 250, 90, 3, ml);
  const mr = c.createLinearGradient(0, 150, 0, H);
  mr.addColorStop(0, "#2a6a62");
  mr.addColorStop(1, "#0a2224");
  mountains(c, 340, W + 20, 250, 110, 9, mr);
  // 왼쪽 성채 실루엣 · 오른쪽 던전 탑 실루엣
  c.fillStyle = "rgba(60,20,8,0.75)";
  c.fillRect(40, 175, 24, 80);
  c.fillRect(70, 195, 40, 60);
  c.beginPath();
  c.moveTo(36, 175);
  c.lineTo(52, 145);
  c.lineTo(68, 175);
  c.fill();
  c.fillStyle = "rgba(8,30,32,0.8)";
  c.beginPath();
  c.moveTo(640, 255);
  c.lineTo(648, 140);
  c.lineTo(660, 120);
  c.lineTo(672, 140);
  c.lineTo(680, 255);
  c.fill();
  c.fillRect(600, 200, 34, 55);
  // 땅
  const gl = c.createLinearGradient(0, 260, 0, H);
  gl.addColorStop(0, "#7a3a18");
  gl.addColorStop(1, "#2a0e04");
  c.fillStyle = gl;
  c.beginPath();
  c.moveTo(0, 275);
  c.quadraticCurveTo(200, 255, 360, 280);
  c.lineTo(360, H);
  c.lineTo(0, H);
  c.fill();
  const gr = c.createLinearGradient(0, 260, 0, H);
  gr.addColorStop(0, "#1f4a40");
  gr.addColorStop(1, "#061412");
  c.fillStyle = gr;
  c.beginPath();
  c.moveTo(360, 280);
  c.quadraticCurveTo(520, 255, W, 270);
  c.lineTo(W, H);
  c.lineTo(360, H);
  c.fill();
}

const HEROES: [SpriteId, number, number, number][] = [
  // id, x, y(발), 크기
  ["knight", 245, 335, 38],
  ["berserker", 175, 352, 42],
  ["archer", 95, 312, 28],
  ["mage", 60, 345, 30],
  ["paladin", 120, 380, 40],
  ["recruit", 30, 300, 22],
];
const MONSTERS: [SpriteId, number, number, number][] = [
  ["troll", 470, 340, 44],
  ["mud-golem", 560, 360, 46],
  ["lich", 640, 320, 32],
  ["goblin", 420, 368, 30],
  ["skeleton-mage", 690, 360, 30],
  ["bat", 600, 230, 22],
];

function paintFrame(c: C, t: number) {
  // 가운데 충돌 섬광
  c.save();
  c.globalCompositeOperation = "lighter";
  const p = 0.6 + Math.sin(t * 3) * 0.2;
  const g = c.createRadialGradient(345, 320, 4, 345, 320, 180);
  g.addColorStop(0, `rgba(255,250,220,${0.9 * p})`);
  g.addColorStop(0.2, `rgba(255,200,90,${0.5 * p})`);
  g.addColorStop(1, "rgba(255,120,40,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // 불꽃 튀김
  for (let i = 0; i < 36; i++) {
    const r = rng(i * 17 + 1);
    const life = (t * (0.5 + r() * 0.6) + r()) % 1;
    const a = -Math.PI / 2 + (r() - 0.5) * 2.6;
    const d = life * (60 + r() * 120);
    const x = 345 + Math.cos(a) * d;
    const y = 320 + Math.sin(a) * d * 0.8 + life * life * 40;
    c.globalAlpha = (1 - life) * 0.9;
    c.fillStyle = i % 3 ? "#ffd27a" : "#ffffff";
    c.beginPath();
    c.arc(x, y, 1.2 + r() * 1.8, 0, Math.PI * 2);
    c.fill();
  }
  // 떠오르는 불씨 (양쪽 색이 다름)
  for (let i = 0; i < 40; i++) {
    const r = rng(i * 29 + 5);
    const k = (t * (0.08 + r() * 0.1) + r()) % 1;
    const left = i % 2 === 0;
    const x = (left ? r() * 360 : 360 + r() * 360) + Math.sin(t + i) * 8;
    const y = H - k * H;
    c.globalAlpha = Math.sin(k * Math.PI) * 0.8;
    c.fillStyle = left ? "#ffb347" : "#7dffcf";
    c.beginPath();
    c.arc(x, y, 1 + r() * 1.5, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();

  // 인물 (뒤 → 앞 순서)
  const all = [...HEROES.map((h) => ({ h, flip: false })), ...MONSTERS.map((h) => ({ h, flip: true }))].sort((a, b) => a.h[2] - b.h[2]);
  for (const { h, flip } of all) {
    const [id, x, y, r] = h;
    const bob = Math.sin(t * 4 + x) * 1.5;
    c.save();
    c.translate(x, y - r * 0.9 + bob);
    // 바닥 그림자
    c.fillStyle = "rgba(0,0,0,0.35)";
    c.beginPath();
    c.ellipse(0, r * 0.9, r * 0.8, r * 0.18, 0, 0, Math.PI * 2);
    c.fill();
    drawSpriteLit(c, id, r, { t: t + x * 0.01, flip });
    c.restore();
  }
}

/** 처치 기록 방패 — 하단 양옆에 작게 */
function paintTrophies(c: C, trophies: readonly string[]) {
  const list = trophies.filter((id) => id in ENEMIES).slice(0, 12);
  list.forEach((id, i) => {
    const x = 26 + i * 18;
    const y = 22;
    const e = ENEMIES[id as EnemyId];
    c.save();
    c.translate(x, y);
    c.fillStyle = e.cls === "BOSS" ? "#7a1a12" : e.cls === "HERO" ? "#1e2a5a" : "#4a3018";
    c.strokeStyle = e.cls === "BOSS" ? "#ffd04a" : "#c9a46a";
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(-7, -8);
    c.lineTo(7, -8);
    c.lineTo(7, 1);
    c.quadraticCurveTo(6, 7, 0, 10);
    c.quadraticCurveTo(-6, 7, -7, 1);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  });
}

export function TitleClashArt({ trophies = [] }: { trophies?: readonly string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = trophies.join(",");
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    let raf = 0;
    let k = 1;
    let stat: HTMLCanvasElement | null = null;
    const list = key ? key.split(",") : [];
    const resize = () => {
      const box = cv.getBoundingClientRect();
      k = Math.min(2, Math.max(1, (box.width / W) * (window.devicePixelRatio || 1)));
      cv.width = Math.round(W * k);
      cv.height = Math.round(H * k);
      stat = document.createElement("canvas");
      stat.width = cv.width;
      stat.height = cv.height;
      const sc = stat.getContext("2d")!;
      sc.scale(k, k);
      paintStatic(sc);
      paintTrophies(sc, list);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    const t0 = performance.now();
    let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 32) return;
      last = now;
      const c = cv.getContext("2d")!;
      c.setTransform(1, 0, 0, 1, 0, 0);
      if (stat) c.drawImage(stat, 0, 0);
      c.setTransform(k, 0, 0, k, 0, 0);
      paintFrame(c, (now - t0) / 1000);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [key]);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 size-full" aria-hidden />;
}
