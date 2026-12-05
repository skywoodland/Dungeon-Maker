"use client";

/**
 * 타이틀 일러스트 (v5 그래픽) — "던전의 심장" 대전당.
 * 원근 석조 홀 · 가운데 떠 있는 심장 수정 · 왼쪽 용 군주 · 오른쪽 펜리르 · 멀리 횃불 든 모험가 원정대.
 * 720x405 가상 좌표에 그리고, 화면 배율에 맞춰 선명하게 다시 그린다.
 */
import { useEffect, useRef } from "react";

import { dais, gem } from "../battle/render";
import { ENEMIES } from "@/data/balance";
import type { EnemyId } from "@/types/game";

import { drawSpriteLit, type SpriteId } from "../stage/sprites";

const W = 720;
const H = 405;
const VP = { x: 360, y: 168 };

type C = CanvasRenderingContext2D;

function paintStatic(c: C) {
  // 배경 — 깊은 동굴
  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#070508");
  bg.addColorStop(0.45, "#140d0c");
  bg.addColorStop(1, "#0a0708");
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);

  // 안쪽 벽 · 아치 세 겹 (멀수록 어둡다)
  for (let layer = 3; layer >= 1; layer--) {
    const s = layer / 3;
    const aw = 160 + (3 - layer) * 150;
    const ah = 120 + (3 - layer) * 95;
    const base = VP.y + 30 + (3 - layer) * 55;
    const shade = 18 + (3 - layer) * 10;
    c.fillStyle = `rgb(${shade + 8},${shade},${shade - 4})`;
    c.beginPath();
    c.moveTo(VP.x - aw / 2 - 60 * s, base);
    c.lineTo(VP.x - aw / 2 - 60 * s, base - ah - 80);
    c.lineTo(VP.x + aw / 2 + 60 * s, base - ah - 80);
    c.lineTo(VP.x + aw / 2 + 60 * s, base);
    c.closePath();
    c.fill();
    // 아치 구멍
    c.fillStyle = layer === 3 ? "#030203" : `rgba(5,3,4,${0.9 - (3 - layer) * 0.25})`;
    c.beginPath();
    c.moveTo(VP.x - aw / 2, base);
    c.lineTo(VP.x - aw / 2, base - ah * 0.55);
    c.ellipse(VP.x, base - ah * 0.55, aw / 2, ah * 0.45, 0, Math.PI, 0);
    c.lineTo(VP.x + aw / 2, base);
    c.closePath();
    c.fill();
    // 아치 돌
    c.strokeStyle = `rgba(0,0,0,0.6)`;
    c.lineWidth = 1.5;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI + (i / 10) * Math.PI;
      const x1 = VP.x + Math.cos(a) * (aw / 2);
      const y1 = base - ah * 0.55 + Math.sin(a) * ah * 0.45;
      const x2 = VP.x + Math.cos(a) * (aw / 2 + 16);
      const y2 = base - ah * 0.55 + Math.sin(a) * (ah * 0.45 + 16);
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
    }
    c.strokeStyle = `rgba(255,220,180,${0.05 + (3 - layer) * 0.02})`;
    c.beginPath();
    c.ellipse(VP.x, base - ah * 0.55, aw / 2 + 8, ah * 0.45 + 8, 0, Math.PI, 0);
    c.stroke();
  }

  // 바닥 — 원근 석판
  const floorTop = 232;
  const fg = c.createLinearGradient(0, floorTop, 0, H);
  fg.addColorStop(0, "#1a1210");
  fg.addColorStop(1, "#0c0908");
  c.fillStyle = fg;
  c.fillRect(0, floorTop, W, H - floorTop);
  c.strokeStyle = "rgba(0,0,0,0.55)";
  c.lineWidth = 1.2;
  for (let i = -12; i <= 12; i++) {
    c.beginPath();
    c.moveTo(VP.x + i * 14, floorTop);
    c.lineTo(VP.x + i * 95, H);
    c.stroke();
  }
  let y = floorTop;
  let gap = 6;
  while (y < H) {
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(W, y);
    c.stroke();
    y += gap;
    gap *= 1.35;
  }
  c.strokeStyle = "rgba(255,230,200,0.04)";
  for (let i = -12; i <= 12; i++) {
    c.beginPath();
    c.moveTo(VP.x + i * 14 + 1, floorTop);
    c.lineTo(VP.x + i * 95 + 2, H);
    c.stroke();
  }

  // 기둥 (좌우 두 쌍)
  for (const [x, w, top, bottom] of [
    [70, 46, 0, 405],
    [650, 46, 0, 405],
    [205, 26, 60, 262],
    [515, 26, 60, 262],
  ] as const) {
    const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    g.addColorStop(0, "#3a302a");
    g.addColorStop(0.35, "#5e5047");
    g.addColorStop(1, "#1a1513");
    c.fillStyle = g;
    c.fillRect(x - w / 2, top, w, bottom - top);
    c.fillStyle = "rgba(0,0,0,0.35)";
    for (let k = -1; k <= 1; k++) c.fillRect(x + k * w * 0.25 - 0.8, top, 1.6, bottom - top);
    c.fillStyle = "#4a3f38";
    c.fillRect(x - w * 0.7, bottom - 14, w * 1.4, 14);
    if (top > 0) c.fillRect(x - w * 0.7, top, w * 1.4, 10);
    // 사슬 · 깃발
    if (top > 0) {
      c.fillStyle = "#5b1414";
      c.beginPath();
      c.moveTo(x - w * 0.45, top + 18);
      c.lineTo(x + w * 0.45, top + 18);
      c.lineTo(x + w * 0.45, top + 92);
      c.lineTo(x, top + 80);
      c.lineTo(x - w * 0.45, top + 92);
      c.closePath();
      c.fill();
      c.strokeStyle = "#c9a227";
      c.lineWidth = 1;
      c.stroke();
      c.fillStyle = "#c9a227";
      c.beginPath();
      c.arc(x, top + 44, 5, 0, Math.PI * 2);
      c.fill();
    }
  }

  // 바닥 룬 원
  c.save();
  c.translate(360, 240);
  c.scale(1, 0.32);
  c.strokeStyle = "rgba(167,139,250,0.4)";
  c.lineWidth = 3;
  c.beginPath();
  c.arc(0, 0, 150, 0, Math.PI * 2);
  c.stroke();
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(0, 0, 120, 0, Math.PI * 2);
  c.stroke();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    c.fillStyle = "rgba(167,139,250,0.5)";
    c.fillRect(Math.cos(a) * 128 - 3, Math.sin(a) * 128 - 3, 6, 6);
  }
  c.restore();
}

function paintFrame(c: C, t: number) {
  const pulse = 0.5 + Math.sin(t * 2) * 0.5;

  // 심장 빛 (덧셈)
  c.save();
  c.globalCompositeOperation = "lighter";
  const glow = c.createRadialGradient(360, 190, 10, 360, 190, 260);
  glow.addColorStop(0, `rgba(160,120,255,${0.32 + pulse * 0.1})`);
  glow.addColorStop(0.4, "rgba(120,80,230,0.1)");
  glow.addColorStop(1, "rgba(120,80,230,0)");
  c.fillStyle = glow;
  c.fillRect(0, 0, W, H);
  // 빛줄기
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i - 2) * 0.32 + Math.sin(t * 0.4 + i) * 0.05;
    const L = 320;
    const g = c.createLinearGradient(360, 190, 360 + Math.cos(a) * L, 190 + Math.sin(a) * L);
    g.addColorStop(0, `rgba(200,170,255,${0.12 + pulse * 0.05})`);
    g.addColorStop(1, "rgba(200,170,255,0)");
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(360, 190);
    c.lineTo(360 + Math.cos(a - 0.07) * L, 190 + Math.sin(a - 0.07) * L);
    c.lineTo(360 + Math.cos(a + 0.07) * L, 190 + Math.sin(a + 0.07) * L);
    c.closePath();
    c.fill();
  }
  c.restore();

  // 멀리서 오는 모험가 (횃불 실루엣)
  const march = (t * 6) % 40;
  const party: [string, number][] = [
    ["knight", 0],
    ["archer", 1],
    ["mage", 2],
    ["paladin", 3],
  ];
  for (const [id, i] of party) {
    const x = 560 - march * 0.4 - i * 15;
    const y = 238 + i * 2;
    c.save();
    c.translate(x, y + Math.abs(Math.sin(t * 6 + i)) * -1.2);
    drawSpriteLit(c, id, 7, { t: t + i, flip: true }, 0, "rgba(10,6,8,0.78)");
    c.restore();
    if (i === 0 || i === 2) {
      c.save();
      c.globalCompositeOperation = "lighter";
      const tg = c.createRadialGradient(x - 6, y - 10, 0, x - 6, y - 10, 26);
      tg.addColorStop(0, `rgba(255,170,70,${0.45 + Math.sin(t * 13 + i) * 0.1})`);
      tg.addColorStop(1, "rgba(255,170,70,0)");
      c.fillStyle = tg;
      c.beginPath();
      c.arc(x - 6, y - 10, 26, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "rgba(255,220,140,0.95)";
      c.beginPath();
      c.arc(x - 6, y - 11, 1.8, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }

  // 심장 수정
  dais(c, 360, 226, 54, 18, "rgba(167,139,250,0.8)", t);
  for (let i = 0; i < 3; i++) {
    const a = t * 0.9 + (i * Math.PI * 2) / 3;
    if (Math.sin(a) > 0) continue;
    gem(c, 360 + Math.cos(a) * 56, 192 + Math.sin(a) * 12, 14, 5, "#ede9fe", "#a78bfa", "#4c1d95", pulse);
  }
  gem(c, 360, 186 + Math.sin(t * 1.6) * 3, 66, 24, "#f5f3ff", "#a78bfa", "#5b21b6", pulse);
  for (let i = 0; i < 3; i++) {
    const a = t * 0.9 + (i * Math.PI * 2) / 3;
    if (Math.sin(a) <= 0) continue;
    gem(c, 360 + Math.cos(a) * 56, 192 + Math.sin(a) * 12, 14, 5, "#ede9fe", "#a78bfa", "#4c1d95", pulse);
  }

  // 군주들 — 왼쪽 용, 오른쪽 펜리르
  const bob = Math.sin(t * 1.4) * 3;
  c.save();
  c.translate(138, 262 + bob);
  drawSpriteLit(c, "dragon", 78, { t, flip: false });
  c.restore();
  c.save();
  c.translate(622, 322);
  drawSpriteLit(c, "fenrir", 44, { t, flip: true });
  c.restore();
  c.save();
  c.translate(548, 356);
  drawSpriteLit(c, "lich", 26, { t: t + 1, flip: true });
  c.restore();

  // 횃불 (안쪽 기둥)
  for (const x of [205, 515]) {
    const f = 0.8 + Math.sin(t * 11 + x) * 0.1 + Math.sin(t * 27 + x) * 0.07;
    c.save();
    c.globalCompositeOperation = "lighter";
    const g = c.createRadialGradient(x, 120, 0, x, 120, 110 * f);
    g.addColorStop(0, `rgba(255,170,70,${0.4 * f})`);
    g.addColorStop(1, "rgba(255,120,30,0)");
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, 120, 110 * f, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.fillStyle = "#2b211c";
    c.fillRect(x - 3, 118, 6, 16);
    const fh = 12 + Math.sin(t * 15 + x) * 3;
    const fl = c.createLinearGradient(x, 118 - fh, x, 120);
    fl.addColorStop(0, "rgba(255,240,180,0)");
    fl.addColorStop(0.35, "#ffd27a");
    fl.addColorStop(1, "#ff6a1a");
    c.fillStyle = fl;
    c.beginPath();
    c.moveTo(x - 5, 119);
    c.quadraticCurveTo(x - 5, 119 - fh * 0.6, x + Math.sin(t * 9 + x) * 2, 118 - fh);
    c.quadraticCurveTo(x + 5, 119 - fh * 0.6, x + 5, 119);
    c.closePath();
    c.fill();
  }

  // 떠오르는 마력 입자 · 불씨
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 46; i++) {
    const sx = ((i * 0.618034 * 720) % 720) + Math.sin(t * 0.5 + i) * 10;
    const sp = 10 + (i % 6) * 5;
    const yy = H - (((t * sp + i * 53) % (H + 40)) - 20);
    const purple = i % 3 === 0;
    const a = 0.3 + 0.3 * Math.sin(t * 2 + i);
    c.fillStyle = purple ? `rgba(196,170,255,${a})` : `rgba(255,170,80,${a})`;
    c.beginPath();
    c.arc(sx, yy, 0.8 + (i % 3) * 0.6, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();

  // 바닥 안개
  for (let i = 0; i < 3; i++) {
    const off = Math.sin(t * 0.2 + i * 2) * 40;
    const g = c.createLinearGradient(0, 330 + i * 20, 0, H);
    g.addColorStop(0, "rgba(40,30,50,0)");
    g.addColorStop(1, "rgba(40,30,50,0.25)");
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(360 + off, H, 460, 70 + i * 10, 0, Math.PI, 0);
    c.fill();
  }

  // 비네트
  const v = c.createRadialGradient(360, 200, 150, 360, 200, 470);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.78)");
  c.fillStyle = v;
  c.fillRect(0, 0, W, H);
}

/** 전리품 전당 진열품 — 좌우 벽에 방패 명판으로 건다 (보스는 금테) */
function paintTrophies(c: C, trophies: readonly string[]) {
  const list = trophies.filter((id) => id in ENEMIES).slice(0, 24);
  list.forEach((id, i) => {
    const left = i % 2 === 0;
    const j = Math.floor(i / 2);
    const col = j % 3;
    const row = Math.floor(j / 3);
    const x = left ? 108 + col * 30 : 612 - col * 30;
    const y = 70 + row * 38;
    const e = ENEMIES[id as EnemyId];
    const boss = e.cls === "BOSS";
    const hero = e.cls === "HERO";
    c.save();
    c.translate(x, y);
    c.fillStyle = "rgba(0,0,0,0.45)";
    shield(c, 1.5, 2.5, 12);
    c.fill();
    const g = c.createLinearGradient(-11, -12, 11, 14);
    g.addColorStop(0, boss ? "#5b1a1a" : hero ? "#1e2a4a" : "#3b2a1c");
    g.addColorStop(1, boss ? "#2a0a0a" : hero ? "#0d1426" : "#1c130c");
    c.fillStyle = g;
    shield(c, 0, 0, 12);
    c.fill();
    c.strokeStyle = boss ? "#fbbf24" : hero ? "#93c5fd" : "#a8875a";
    c.lineWidth = boss ? 1.8 : 1.2;
    c.stroke();
    drawSpriteLit(c, e.sprite as SpriteId, 6.5, { t: 0 });
    c.restore();
  });
}

function shield(c: C, x: number, y: number, r: number) {
  c.beginPath();
  c.moveTo(x - r * 0.9, y - r);
  c.lineTo(x + r * 0.9, y - r);
  c.lineTo(x + r * 0.9, y + r * 0.1);
  c.quadraticCurveTo(x + r * 0.8, y + r * 0.8, x, y + r * 1.15);
  c.quadraticCurveTo(x - r * 0.8, y + r * 0.8, x - r * 0.9, y + r * 0.1);
  c.closePath();
}

export function TitleArt({ trophies = [] }: { trophies?: readonly string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const trophyRef = useRef(trophies);
  const key = trophies.join(",");
  useEffect(() => {
    trophyRef.current = trophies;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    let raf = 0;
    let k = 1;
    let stat: HTMLCanvasElement | null = null;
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
      paintTrophies(sc, trophyRef.current);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    const t0 = performance.now();
    let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 32) return; // 30fps 면 충분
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <canvas ref={ref} className="pointer-events-none absolute inset-0 size-full" aria-hidden />;
}
