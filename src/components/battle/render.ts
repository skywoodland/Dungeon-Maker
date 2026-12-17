/**
 * 전투 캔버스 렌더러 (SPEC_V4 §4, §11)
 *
 * - 지형(바위 지면 · 통로 · 장식 · 입구)은 맵마다 한 번 오프스크린 캔버스에 그려 둔다.
 * - 매 프레임: 코어 · 보조 코어 · 함정 · 유닛(y 정렬) · 투사체 · 장판 · 이펙트 · 떠오르는 숫자.
 * - 화면 공간: 입구 해골(화면 밖이면 가장자리 화살표), 조준 원, 배치 미리보기.
 */

import { ENEMIES, MONSTERS, TRAPS } from "@/data/balance";
import {
  canCallWave,
  lanePos,
  lordUnit,
  nextWaveIn,
  nextWaveSpawns,
  rebuildCost,
  trapPower,
  unitById,
  type BattleState,
  type Fx,
  type Trap,
  type Unit,
} from "@/engine/battle";
import type { CardRef, EnemyId, Vec2 } from "@/types/game";

import { drawSprite, drawSpriteLit } from "../stage/sprites";
import { Grid, mix as pxMix } from "@/lib/pxcore";
import { beam, bolt, cracks, dustRing, embers, glow, lightPillar, lightenA, magicCircle, rgba, seeded, shockRing, sparkles } from "./fxkit";
import { DEFAULT_CORE, type CosmeticLoadout, type DeathStyle } from "@/data/cosmetics";
import { VIEW_H, VIEW_W, worldToScreen, type Camera } from "./camera";
import { THEMES, getTerrain } from "./terrain";

type C = CanvasRenderingContext2D;

/* ------------------------------------------------------------------ */
/* 입구 해골 (화면 공간)                                                  */
/* ------------------------------------------------------------------ */

export interface SkullMarker {
  spawn: string;
  /** 화면 좌표 (가장자리로 당긴 값) */
  x: number;
  y: number;
  offscreen: boolean;
  angle: number;
  active: boolean;
}

const EDGE_PAD = 26;
const HUD_TOP = 38;
const HUD_BOTTOM = 86;

export function skullMarkers(s: BattleState, cam: Camera): SkullMarker[] {
  if (s.waveIdx >= s.stage.waves.length || s.outcome) return [];
  const next = new Set(nextWaveSpawns(s));
  return s.map.spawns
    .filter((sp) => next.has(sp.id))
    .map((sp) => {
      const p = worldToScreen(cam, sp.pos);
      const cx = VIEW_W / 2;
      const cy = VIEW_H / 2;
      const minX = EDGE_PAD;
      const maxX = VIEW_W - EDGE_PAD;
      const minY = HUD_TOP + EDGE_PAD - 8;
      const maxY = VIEW_H - HUD_BOTTOM;
      const off = p.x < minX || p.x > maxX || p.y < minY || p.y > maxY;
      let x = p.x;
      let y = p.y;
      if (off) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const tx = dx > 0 ? (maxX - cx) / dx : dx < 0 ? (minX - cx) / dx : Infinity;
        const ty = dy > 0 ? (maxY - cy) / dy : dy < 0 ? (minY - cy) / dy : Infinity;
        const t = Math.min(tx, ty);
        x = cx + dx * t;
        y = cy + dy * t;
      }
      return { spawn: sp.id, x, y, offscreen: off, angle: Math.atan2(p.y - y, p.x - x), active: canCallWave(s) };
    });
}

function drawSkull(c: C, m: SkullMarker, s: BattleState, t: number, selected: boolean) {
  const next = nextWaveIn(s) ?? 0;
  const total = s.waveIdx === 0 ? 40 : 30;
  const frac = Math.max(0, Math.min(1, 1 - next / total));
  c.save();
  c.translate(m.x, m.y);
  if (m.offscreen) {
    c.save();
    c.rotate(m.angle);
    c.fillStyle = "#ef4444";
    c.beginPath();
    c.moveTo(26, 0);
    c.lineTo(16, -8);
    c.lineTo(16, 8);
    c.closePath();
    c.fill();
    c.restore();
  }
  const pulse = m.active ? 1 + Math.sin(t * 6) * 0.06 : 1;
  c.scale(pulse, pulse);
  // 고리
  c.lineWidth = 3.5;
  c.strokeStyle = "rgba(0,0,0,0.7)";
  c.beginPath();
  c.arc(0, 0, 16, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = m.active ? "#fbbf24" : "#a8a29e";
  c.beginPath();
  c.arc(0, 0, 16, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
  c.stroke();
  // 해골
  c.fillStyle = selected ? "#fde68a" : m.active ? "#f5f5f4" : "#a8a29e";
  c.beginPath();
  c.arc(0, -1.5, 9, 0, Math.PI * 2);
  c.fill();
  c.fillRect(-5, 4, 10, 6);
  c.fillStyle = "#1c1917";
  c.beginPath();
  c.arc(-3.4, -2, 2.6, 0, Math.PI * 2);
  c.arc(3.4, -2, 2.6, 0, Math.PI * 2);
  c.fill();
  c.fillRect(-3, 6, 1.4, 4);
  c.fillRect(-0.7, 6, 1.4, 4);
  c.fillRect(1.6, 6, 1.4, 4);
  c.restore();
}

/* ------------------------------------------------------------------ */
/* 프레임                                                               */
/* ------------------------------------------------------------------ */

export interface RenderUi {
  /** 선택한 아군 uid (원형 메뉴) */
  selectedUid: number | null;
  /** 원형 메뉴가 열린 월드 좌표 */
  ringPos: Vec2 | null;
  /** 선택한 카드 + 놓일 좌표 */
  preview: { card: CardRef; pos: Vec2 } | null;
  /** 카드를 끌거나 고른 중 — 놓일 자리 미리보기 (ok=false 면 빨간 X) */
  ghost?: { card: CardRef; pos: Vec2; ok: boolean } | null;
  /** 카드를 끌거나 고른 중 — 놓을 수 있는 구역 강조 */
  zoneHint?: "PATH" | "SIDE" | "AIR" | null;
  /** 군주를 끌어 이동시키는 중 — 손가락 위치 */
  lordDrag?: Vec2 | null;
  /** 스킬 조준 반경 + 커서 */
  aim: { radius: number; pos: Vec2 | null } | null;
  rally: { uid: number; pos: Vec2 | null } | null;
  lordSelected: boolean;
  selectedSkull: string | null;
  flashSubCore: string | null;
  screenFx: boolean;
  /** 군주 외형 색조 (색만) */
  lordRecolor?: string;
  /** 장착한 외형 (코어 · 처치 연출 · 몬스터/함정 색조) */
  loadout?: CosmeticLoadout;
}

function onScreen(cam: Camera, p: Vec2, r: number): boolean {
  const halfW = VIEW_W / 2 / cam.zoom + r;
  const halfH = VIEW_H / 2 / cam.zoom + r;
  return Math.abs(p.x - cam.x) < halfW && Math.abs(p.y - cam.y) < halfH;
}

function ring(c: C, p: Vec2, r: number, stroke: string, fill?: string, width = 2, dash?: number[]) {
  c.save();
  c.beginPath();
  c.arc(p.x, p.y, r, 0, Math.PI * 2);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (dash) c.setLineDash(dash);
  c.lineWidth = width;
  c.strokeStyle = stroke;
  c.stroke();
  c.restore();
}

/** 체력이 깎인 뒤 천천히 따라 줄어드는 흰 잔상 (렌더 전용 상태) */
const HP_TRAIL = new Map<number, { v: number; t: number }>();

function hpBar(c: C, x: number, y: number, w: number, frac: number, color: string, zoom: number, uid = -1, now = 0) {
  const h = Math.max(3, 4.5 / zoom);
  const f = Math.max(0, Math.min(1, frac));
  const b = 1 / zoom;
  const x0 = x - w / 2;
  // 테두리 + 바탕
  c.fillStyle = "rgba(8,5,10,0.9)";
  c.beginPath();
  c.roundRect(x0 - b, y - b, w + 2 * b, h + 2 * b, h * 0.5 + b);
  c.fill();
  // 잔상
  if (uid >= 0) {
    let tr = HP_TRAIL.get(uid);
    if (!tr || tr.v < f) tr = { v: f, t: now };
    else if (now - tr.t > 0.35) tr.v = Math.max(f, tr.v - (now - tr.t - 0.35) * 0.02 - 0.012);
    if (HP_TRAIL.size > 600) HP_TRAIL.clear();
    HP_TRAIL.set(uid, tr);
    if (tr.v > f + 0.002) {
      c.fillStyle = "rgba(255,240,220,0.85)";
      c.beginPath();
      c.roundRect(x0 + w * f, y, w * (tr.v - f), h, [0, h * 0.5, h * 0.5, 0]);
      c.fill();
    }
  }
  if (f > 0) {
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, lightenA(color.startsWith("#") ? color : "#ffffff", 0.45, 1));
    g.addColorStop(0.5, color);
    g.addColorStop(1, rgba(color.startsWith("#") ? color : "#000000", 0.75));
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(x0, y, w * f, h, h * 0.5);
    c.fill();
    // 윗면 광택
    c.fillStyle = "rgba(255,255,255,0.35)";
    c.fillRect(x0 + h * 0.4, y + h * 0.12, Math.max(0, w * f - h * 0.8), h * 0.28);
  }
  // 칸 눈금 (긴 바에만)
  if (w > 30) {
    c.fillStyle = "rgba(0,0,0,0.35)";
    const n = Math.min(10, Math.floor(w / 10));
    for (let i = 1; i < n; i++) c.fillRect(x0 + (w * i) / n - b * 0.4, y, b * 0.8, h);
  }
}

const TIER_ROMAN = ["", "Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ"];

/* (12-15 PIXEL-10) 수정 · 제단은 도트로 — 크기 · 색 · 빛 단계마다 한 번 찍어 캐시 */
const pxCache = new Map<string, HTMLCanvasElement>();
function pxSprite(key: string, build: () => Grid): HTMLCanvasElement {
  let s = pxCache.get(key);
  if (!s) {
    s = build().canvas();
    pxCache.set(key, s);
  }
  return s;
}
function rgbaToHex(s: string): [string, number] {
  const m = /rgba?\(([^)]+)\)/.exec(s);
  if (!m) return [s, 1];
  const p = m[1].split(",").map((v) => parseFloat(v));
  return ["#" + p.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join(""), p[3] ?? 1];
}

/** 떠 있는 다면 수정 — 왼쪽 밝은 면 · 오른쪽 어두운 면 · 안쪽 빛 (도트) */
export function gem(c: C, x: number, y: number, h: number, w: number, hi: string, mid: string, lo: string, pulse: number) {
  const H = Math.max(7, Math.min(44, Math.round(h / 2)));
  const ps = h / H;
  const Wh = Math.max(2, Math.round(w / ps));
  const pq = Math.round(Math.max(0, Math.min(1, pulse)) * 3);
  const spr = pxSprite(`gem${H}|${Wh}|${hi}${mid}${lo}|${pq}`, () => {
    const g = new Grid(Wh * 2 + 3, H + 2);
    const cx = Wh + 1;
    const mid0 = Math.round(H * 0.52);
    for (let yy = 0; yy < H; yy++) {
      const half = yy <= mid0 ? (Wh * yy) / mid0 : (Wh * (H - 1 - yy)) / (H - 1 - mid0);
      for (let dx = -Math.floor(half); dx <= Math.floor(half); dx++) {
        const up = yy <= mid0;
        const k = dx / Math.max(1, half);
        const col = up ? (k < -0.33 ? hi : k < 0.33 ? mid : lo) : k < 0 ? mid : lo;
        g.set(cx + dx, yy + 1, col);
      }
    }
    // 안쪽 빛 · 모서리 반짝
    const glow = pxMix(mid, "#ffffff", 0.25 + pq * 0.15);
    for (let yy = Math.round(H * 0.3); yy < Math.round(H * 0.62); yy++) for (let dx = -1; dx <= 1; dx++) if (g.get(cx + dx, yy + 1)) g.set(cx + dx, yy + 1, glow);
    g.line(cx - 1, 2, cx - Math.round(Wh * 0.6), Math.round(H * 0.45), pxMix(hi, "#ffffff", 0.6));
    g.outline("#0a0614");
    return g;
  });
  const prev = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = false;
  c.drawImage(spr, x - (Wh + 1.5) * ps, y - h * 0.62 - ps, spr.width * ps, spr.height * ps);
  c.imageSmoothingEnabled = prev;
}

/** 돌 제단 (도트) — 도는 룬 고리는 4단계 미리 찍어 둔다 */
export function dais(c: C, x: number, y: number, rx: number, ry: number, glow: string, t: number) {
  const R = Math.max(6, Math.min(60, Math.round(rx / 2)));
  const ps = rx / R;
  const Ry = Math.max(3, Math.round(ry / ps));
  const ph = Math.floor(t * 6) % 4;
  const [gc, ga] = rgbaToHex(glow);
  const spr = pxSprite(`dais${R}|${Ry}|${gc}|${ph}`, () => {
    const side = Math.max(2, Math.round(Ry * 0.55));
    const g = new Grid(R * 2 + 3, Ry * 2 + side + 3);
    const cx = R + 1.5;
    const cy = Ry + 1.5;
    for (let s = side; s >= 1; s--) g.ell(cx, cy + s, R, Ry, s > side / 2 ? "#1f1b19" : "#2c2724");
    g.ell(cx, cy, R, Ry, "#4a443e");
    g.ell(cx - R * 0.15, cy - Ry * 0.2, R * 0.7, Ry * 0.6, "#5e5650");
    for (let i = 0; i < 24; i++) {
      if ((i + ph) % 4 >= 2) continue;
      const a = (i / 24) * Math.PI * 2;
      g.set(cx - 0.5 + Math.cos(a) * R * 0.72, cy - 0.5 + Math.sin(a) * Ry * 0.72, gc);
    }
    g.outline("#0a0808");
    return g;
  });
  // 그림자
  c.fillStyle = "rgba(0,0,0,0.45)";
  c.beginPath();
  c.ellipse(x + 4, y + ry * 0.9, rx * 1.1, ry * 1.1, 0, 0, Math.PI * 2);
  c.fill();
  const prev = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = false;
  c.save();
  c.globalAlpha *= Math.max(0.6, ga);
  c.drawImage(spr, x - (R + 1.5) * ps, y - (Ry + 1.5) * ps, spr.width * ps, spr.height * ps);
  c.restore();
  c.imageSmoothingEnabled = prev;
}

function drawCore(c: C, s: BattleState, t: number, ui: RenderUi) {
  const p = s.map.core;
  const k = s.lives / s.maxLives;
  const pulse = 0.5 + Math.sin(t * 2.4) * 0.5;
  const danger = k <= 0.35;
  const skin = ui.loadout?.core ?? DEFAULT_CORE;
  const col = danger ? "248,113,113" : skin.glow;
  // 바닥 빛
  c.save();
  c.globalCompositeOperation = "lighter";
  const glow = c.createRadialGradient(p.x, p.y + 10, 10, p.x, p.y + 10, 150);
  glow.addColorStop(0, `rgba(${col},${0.35 + pulse * 0.12})`);
  glow.addColorStop(1, `rgba(${col},0)`);
  c.fillStyle = glow;
  c.beginPath();
  c.arc(p.x, p.y + 10, 150, 0, Math.PI * 2);
  c.fill();
  c.restore();
  dais(c, p.x, p.y + 16, 50, 20, `rgba(${col},0.75)`, t);
  // 빛기둥
  c.save();
  c.globalCompositeOperation = "lighter";
  const beam = c.createLinearGradient(0, p.y - 150, 0, p.y + 10);
  beam.addColorStop(0, `rgba(${col},0)`);
  beam.addColorStop(1, `rgba(${col},${0.18 + pulse * 0.1})`);
  c.fillStyle = beam;
  c.beginPath();
  c.moveTo(p.x - 14, p.y + 10);
  c.lineTo(p.x - 30, p.y - 150);
  c.lineTo(p.x + 30, p.y - 150);
  c.lineTo(p.x + 14, p.y + 10);
  c.closePath();
  c.fill();
  c.restore();
  // 공전하는 조각 (뒤쪽 절반)
  const orbit = (front: boolean) => {
    for (let i = 0; i < 3; i++) {
      const a = t * 1.1 + (i * Math.PI * 2) / 3;
      const isFront = Math.sin(a) > 0;
      if (isFront !== front) continue;
      const ox = p.x + Math.cos(a) * 44;
      const oy = p.y - 18 + Math.sin(a) * 12;
      gem(c, ox, oy, 14, 4.5, danger ? "#fecaca" : skin.hi, danger ? "#f87171" : skin.mid, danger ? "#7f1d1d" : skin.lo, pulse);
    }
  };
  orbit(false);
  const bob = Math.sin(t * 2) * 3;
  gem(c, p.x, p.y - 26 + bob, 74, 26, danger ? "#fee2e2" : skin.hi, danger ? "#ef4444" : skin.mid, danger ? "#7f1d1d" : skin.lo, pulse);
  orbit(true);
  // 반짝임
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < 4; i++) {
    const ph = (t * 0.8 + i * 0.25) % 1;
    const a = i * 1.7 + Math.floor(t * 0.8 + i * 0.25) * 2.1;
    const sx = p.x + Math.cos(a) * 26;
    const sy = p.y - 30 + Math.sin(a) * 30 - ph * 20;
    c.fillStyle = `rgba(255,255,255,${0.8 * (1 - ph)})`;
    c.beginPath();
    c.arc(sx, sy, 1.6, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

function drawSubCores(c: C, s: BattleState, t: number, ui: RenderUi) {
  for (const sc of s.subCores) {
    const p = sc.pos;
    const flash = ui.flashSubCore === sc.id || s.time - sc.attackedAt < 0.5;
    if (sc.state === "RUIN") {
      c.fillStyle = "#3f3a36";
      for (let i = 0; i < 5; i++) {
        c.beginPath();
        c.arc(p.x + Math.cos(i * 1.7) * 18, p.y + Math.sin(i * 2.3) * 10, 9 + (i % 3) * 3, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = "rgba(0,0,0,0.55)";
      c.beginPath();
      c.arc(p.x, p.y, 34, 0, Math.PI * 2);
      c.fill();
      c.font = "bold 13px system-ui";
      c.textAlign = "center";
      c.fillStyle = s.cfg.features.rebuild ? "#fde68a" : "#a8a29e";
      c.fillText(s.cfg.features.rebuild ? `재건 ◆${rebuildCost(s)}` : "🔒 재건 1-2", p.x, p.y + 4);
      continue;
    }
    const pulse = 0.5 + Math.sin(t * 2.6 + p.x) * 0.5;
    c.save();
    c.globalCompositeOperation = "lighter";
    const glow = c.createRadialGradient(p.x, p.y, 6, p.x, p.y, 90);
    glow.addColorStop(0, flash ? "rgba(239,68,68,0.55)" : `rgba(56,189,248,${0.3 + pulse * 0.12})`);
    glow.addColorStop(1, "rgba(56,189,248,0)");
    c.fillStyle = glow;
    c.beginPath();
    c.arc(p.x, p.y, 90, 0, Math.PI * 2);
    c.fill();
    c.restore();
    dais(c, p.x, p.y + 12, 32, 13, flash ? "rgba(248,113,113,0.8)" : "rgba(125,211,252,0.7)", t);
    c.save();
    c.globalAlpha = sc.state === "BUILDING" ? 0.5 : 1;
    gem(c, p.x, p.y - 12 + Math.sin(t * 2.5 + p.x) * 2, 46, 15, flash ? "#fee2e2" : "#e0f2fe", flash ? "#f87171" : "#38bdf8", flash ? "#7f1d1d" : "#075985", pulse);
    c.restore();
    if (sc.state === "BUILDING") {
      ring(c, p, 40, "rgba(0,0,0,0.6)", undefined, 6);
      c.save();
      c.strokeStyle = "#fde68a";
      c.lineWidth = 6;
      c.beginPath();
      c.arc(p.x, p.y, 40, -Math.PI / 2, -Math.PI / 2 + (1 - sc.buildT / 10) * Math.PI * 2);
      c.stroke();
      c.restore();
    } else if (sc.hp < sc.maxHp) {
      hpBar(c, p.x, p.y + 30, 64, sc.hp / sc.maxHp, "#38bdf8", 1);
    }
  }
}

function drawTrap(c: C, s: BattleState, tr: Trap, t: number, zoom: number, selected: boolean, ui: RenderUi) {
  if (tr.bodyUid !== undefined) {
    // 압착 벽: 길 위 타격 지점 표시
    if (tr.strike) {
      const slam = s.time - tr.slamT < 0.35;
      c.save();
      c.strokeStyle = slam ? "#fca5a5" : "rgba(168,162,158,0.35)";
      c.setLineDash([6, 6]);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(tr.pos.x, tr.pos.y);
      c.lineTo(tr.strike.x, tr.strike.y);
      c.stroke();
      c.restore();
      if (slam) ring(c, tr.strike, trapPower(s, tr).aoe, "#f87171", "rgba(248,113,113,0.25)", 3);
    }
    return;
  }
  const def = TRAPS[tr.defId as keyof typeof TRAPS];
  const pw = trapPower(s, tr);
  if (def.kind === "FLOOR") {
    c.save();
    c.globalAlpha = 0.35;
    ring(c, tr.pos, pw.aoe, "rgba(0,0,0,0)", tr.defId === "poison-gas" ? "#65a30d" : "#78716c");
    c.restore();
  }
  const armed = tr.state === "ARMED" || def.kind === "FLOOR";
  c.save();
  c.translate(tr.pos.x, tr.pos.y);
  c.globalAlpha = armed ? 1 : 0.45;
  drawSpriteLit(c, tr.defId, tr.size * (1 + (tr.tier - 1) * 0.12), { t, hidden: !armed }, 0, undefined, ui.loadout?.recolor[tr.defId]);
  c.restore();
  if (tr.state === "FUSE") ring(c, tr.pos, pw.aoe, "#fbbf24", "rgba(251,191,36,0.15)", 2, [5, 5]);
  if (tr.state === "REARM" && pw.period > 0) {
    c.save();
    c.strokeStyle = "#fde68a";
    c.lineWidth = 2.5 / Math.max(0.5, zoom);
    c.beginPath();
    c.arc(tr.pos.x, tr.pos.y, tr.size + 5, -Math.PI / 2, -Math.PI / 2 + (1 - tr.timer / pw.period) * Math.PI * 2);
    c.stroke();
    c.restore();
  }
  if (selected) ring(c, tr.pos, tr.size + 8, "#fde047", undefined, 2.5);
  if (zoom > 0.42) tierBadge(c, tr.pos.x, tr.pos.y + tr.size + 4, tr.tier, tr.branch, zoom);
}

function tierBadge(c: C, x: number, y: number, tier: number, branch: string | undefined, zoom: number) {
  const k = 1 / Math.max(0.6, zoom);
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  const base = tier === 4 ? (branch === "A" ? "#ea580c" : "#0d9488") : tier === 3 ? "#7c3aed" : tier === 2 ? "#16a34a" : "#78716c";
  // 보석 배지: 금테 + 위 밝고 아래 어두운 그라디언트
  c.beginPath();
  c.moveTo(-9, 0);
  c.lineTo(-6, -5.5);
  c.lineTo(6, -5.5);
  c.lineTo(9, 0);
  c.lineTo(6, 5.5);
  c.lineTo(-6, 5.5);
  c.closePath();
  c.fillStyle = tier >= 3 ? "#f5d07a" : "#a8a29e";
  c.fill();
  c.save();
  c.translate(0, 0);
  c.scale(0.84, 0.8);
  c.beginPath();
  c.moveTo(-9, 0);
  c.lineTo(-6, -5.5);
  c.lineTo(6, -5.5);
  c.lineTo(9, 0);
  c.lineTo(6, 5.5);
  c.lineTo(-6, 5.5);
  c.closePath();
  const g = c.createLinearGradient(0, -5.5, 0, 5.5);
  g.addColorStop(0, lightenA(base, 0.5, 1));
  g.addColorStop(0.5, base);
  g.addColorStop(1, rgba(base, 0.8));
  c.fillStyle = g;
  c.fill();
  c.restore();
  if (tier === 4) glow(c, 0, 0, 14, base, 0.5);
  c.fillStyle = "#fff";
  c.shadowColor = "rgba(0,0,0,0.8)";
  c.shadowBlur = 2;
  c.font = "900 8px system-ui";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(tier === 4 ? `Ⅳ${branch ?? ""}` : TIER_ROMAN[tier], 0, 0.5);
  c.restore();
}

const STATUS_COLOR: Record<string, string> = {
  SLOW: "#60a5fa",
  POISON: "#84cc16",
  BURN: "#f97316",
  BLEED: "#dc2626",
  STUN: "#fde047",
  ROOT: "#65a30d",
  FEAR: "#a855f7",
};

function drawUnit(c: C, s: BattleState, u: Unit, t: number, zoom: number, ui: RenderUi) {
  const isLord = u.kind === "LORD";
  if (u.dead) {
    if (u.side !== "ALLY" || u.respawnAt === Infinity) return;
    // 부활 대기: 묘비 + 카운트다운
    const p = u.kind === "LORD" ? u.home : u.home;
    c.save();
    c.globalAlpha = 0.6;
    c.fillStyle = "#44403c";
    c.beginPath();
    c.roundRect(p.x - 7, p.y - 12, 14, 16, [7, 7, 2, 2]);
    c.fill();
    c.restore();
    if (zoom > 0.35) {
      c.save();
      c.font = `bold ${Math.round(11 / Math.max(0.6, zoom))}px system-ui`;
      c.textAlign = "center";
      c.fillStyle = "#e7e5e4";
      c.fillText(`${Math.ceil(u.respawnAt - s.time)}`, p.x, p.y - 16);
      c.restore();
    }
    return;
  }
  const r = u.size * u.spriteScale * 1.25;
  const fly = u.flying ? 14 + Math.sin(t * 4 + u.uid) * 3 : 0;
  // 그림자
  c.fillStyle = "rgba(0,0,0,0.38)";
  c.beginPath();
  c.ellipse(u.pos.x, u.pos.y + u.size * 0.55, u.size * (u.flying ? 0.7 : 0.95), u.size * 0.38, 0, 0, Math.PI * 2);
  c.fill();
  if (isLord) {
    ring(c, { x: u.pos.x, y: u.pos.y + u.size * 0.4 }, u.size * 1.2, ui.lordSelected ? "#fde047" : "rgba(251,191,36,0.7)", undefined, ui.lordSelected ? 3.5 : 2);
  }
  if (ui.selectedUid === u.uid) ring(c, u.pos, u.size + 8, "#fde047", undefined, 2.5);
  // 패거리 (12-17 ④): 같은 몬스터가 모이면 발밑에 금빛 고리 + 작은 ×n
  if (u.pack > 0 && u.kind === "MONSTER") {
    const pulse = 0.55 + 0.25 * Math.sin(t * 5 + u.uid);
    ring(c, { x: u.pos.x, y: u.pos.y + u.size * 0.5 }, u.size * (0.95 + 0.12 * u.pack), `rgba(250,204,21,${pulse})`, undefined, 1.5 + u.pack * 0.4, [3, 2]);
    if (zoom > 0.5) {
      c.save();
      c.font = `900 ${Math.round(9 / Math.max(0.6, zoom))}px system-ui`;
      c.textAlign = "left";
      c.lineWidth = 2.5 / Math.max(0.6, zoom);
      c.strokeStyle = "rgba(30,20,0,0.9)";
      const tx = u.pos.x + u.size * 0.8;
      const ty = u.pos.y + u.size * 0.75;
      c.strokeText(`×${u.pack + 1}`, tx, ty);
      c.fillStyle = "#facc15";
      c.fillText(`×${u.pack + 1}`, tx, ty);
      c.restore();
    }
  }
  if (u.isBoss || u.isHero) ring(c, { x: u.pos.x, y: u.pos.y + u.size * 0.4 }, u.size * 1.15, u.isBoss ? "rgba(239,68,68,0.8)" : "rgba(251,191,36,0.7)", undefined, 2, [4, 3]);

  const sx = r * zoom;
  c.save();
  c.translate(u.pos.x, u.pos.y - fly);
  // 공격 · 피격 반동
  const atkK = s.time - u.attackT < 0.15 ? 1 - (s.time - u.attackT) / 0.15 : 0;
  if (atkK) c.translate(u.facing * atkK * 3, 0);
  const hurtAge = s.time - u.hurtT;
  if (hurtAge < 0.14 && hurtAge >= 0 && sx >= 2.2) {
    const hk = 1 - hurtAge / 0.14;
    // 맞은 쪽 반대로 살짝 밀리고 납작해졌다 복원 (발 기준)
    c.translate(u.hurtDir * hk * (u.isBoss ? 1.5 : 3), 0);
    c.translate(0, u.size * 0.5);
    c.scale(1 + 0.14 * hk, 1 - 0.12 * hk);
    c.translate(0, -u.size * 0.5);
  }
  if (u.kind === "SUMMON" && u.side === "ALLY") c.globalAlpha = 0.85;
  if (sx < 2.2) {
    c.fillStyle = u.side === "ALLY" ? "#a78bfa" : u.isBoss ? "#ef4444" : "#fbbf24";
    c.beginPath();
    c.arc(0, 0, Math.max(2 / zoom, u.size * 0.8), 0, Math.PI * 2);
    c.fill();
  } else {
    let aim: number | undefined;
    if (u.kind === "TURRET") {
      const tg = u.target >= 0 ? unitById(s, u.target) : undefined;
      aim = tg ? Math.atan2(tg.pos.y - u.pos.y, tg.pos.x - u.pos.x) : -Math.PI / 2;
    }
    const recolor = u.side !== "ALLY" ? undefined : u.kind === "LORD" ? ui.lordRecolor : ui.loadout?.recolor[u.defId];
    const flash = hurtAge >= 0 && hurtAge < 0.12 ? (u.side === "ENEMY" ? 0.8 : 0.55) * (1 - hurtAge / 0.12) : 0;
    drawSpriteLit(c, u.sprite, r, { t: t + u.uid * 0.37, flip: u.kind !== "TURRET" && u.facing < 0, aim, baseRotation: 0 }, flash, undefined, recolor);
  }
  c.restore();
  if (sx >= 2.2) drawSwing(c, s, u, fly);

  if (u.shield > 0) ring(c, { x: u.pos.x, y: u.pos.y - fly }, u.size + 4, "rgba(125,211,252,0.9)", "rgba(125,211,252,0.12)", 2);

  // 상태이상 점
  if (u.statuses.length && zoom > 0.3) {
    let i = 0;
    for (const st of u.statuses) {
      if (i > 3) break;
      c.fillStyle = STATUS_COLOR[st.id] ?? "#fff";
      c.beginPath();
      c.arc(u.pos.x - 6 + i * 4.5, u.pos.y - fly - r - 7, 2.2 / Math.max(0.6, zoom), 0, Math.PI * 2);
      c.fill();
      i++;
    }
  }

  // HP 바
  const show = u.hp < u.maxHp || u.isBoss || u.isHero || isLord;
  if (show && zoom > 0.22) {
    const w = Math.max(18, u.size * 1.8) * (u.isBoss ? 1.6 : 1);
    const color = u.side === "ALLY" ? (isLord ? "#fbbf24" : "#4ade80") : u.isBoss ? "#ef4444" : "#f87171";
    hpBar(c, u.pos.x, u.pos.y - fly - r - 4, w, u.hp / u.maxHp, color, zoom, u.uid, s.time);
  }
  if (u.side === "ALLY" && u.card && zoom > 0.42) tierBadge(c, u.pos.x, u.pos.y + u.size + 5, u.tier, u.branch, zoom);
}

function drawProjectiles(c: C, s: BattleState) {
  for (const p of s.projectiles) {
    const tg = p.target >= 0 ? unitById(s, p.target) : undefined;
    const to = tg ? tg.pos : p.targetPos;
    const a = Math.atan2(to.y - p.pos.y, to.x - p.pos.x);
    c.save();
    c.translate(p.pos.x, p.pos.y);
    c.rotate(a);
    switch (p.style) {
      case "ARROW": {
        const col = p.side === "ALLY" ? "#fef3c7" : "#fca5a5";
        // 바람 꼬리
        c.globalCompositeOperation = "lighter";
        const g = c.createLinearGradient(-26, 0, 2, 0);
        g.addColorStop(0, rgba(col, 0));
        g.addColorStop(1, rgba(col, p.crit ? 0.9 : 0.55));
        c.strokeStyle = g;
        c.lineWidth = p.crit ? 3 : 2;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(-26, 0);
        c.lineTo(2, 0);
        c.stroke();
        c.globalCompositeOperation = "source-over";
        // 화살대 + 깃 + 촉
        c.strokeStyle = "#78350f";
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(-8, 0);
        c.lineTo(5, 0);
        c.stroke();
        c.fillStyle = p.side === "ALLY" ? "#e7e5e4" : "#fecaca";
        c.beginPath();
        c.moveTo(-8, 0);
        c.lineTo(-11, -2.6);
        c.lineTo(-6, 0);
        c.lineTo(-11, 2.6);
        c.closePath();
        c.fill();
        c.fillStyle = "#d6d3d1";
        c.strokeStyle = "#292524";
        c.lineWidth = 0.6;
        c.beginPath();
        c.moveTo(9, 0);
        c.lineTo(4, -2.8);
        c.lineTo(4, 2.8);
        c.closePath();
        c.fill();
        c.stroke();
        if (p.crit) glow(c, 6, 0, 8, "#fde047", 0.8);
        break;
      }
      case "STONE":
        c.fillStyle = "rgba(0,0,0,0.25)";
        c.beginPath();
        c.ellipse(0, 8, 5, 2, 0, 0, Math.PI * 2);
        c.fill();
        c.rotate(s.time * 12);
        {
          const g = c.createRadialGradient(-2, -2, 0.5, 0, 0, 6);
          g.addColorStop(0, "#d6d3d1");
          g.addColorStop(1, "#57534e");
          c.fillStyle = g;
        }
        c.beginPath();
        c.moveTo(5, 0);
        c.lineTo(2, 4.5);
        c.lineTo(-3.5, 4);
        c.lineTo(-5, -1);
        c.lineTo(-1, -5);
        c.lineTo(4, -3.5);
        c.closePath();
        c.fill();
        c.strokeStyle = "#1c1917";
        c.lineWidth = 0.8;
        c.stroke();
        break;
      default: {
        const col = p.style === "FIRE" ? "#fb923c" : p.style === "HOLY" ? "#fde68a" : p.style === "BOLT" ? "#67e8f9" : p.side === "ALLY" ? "#c084fc" : "#f472b6";
        const big = p.aoe > 0 ? 1.4 : 1;
        // 잔광 꼬리 (뒤로 갈수록 작고 흐리게)
        for (let i = 5; i >= 1; i--) {
          const wob = p.style === "FIRE" ? Math.sin(s.time * 30 + i * 1.7 + p.id) * 1.6 : 0;
          glow(c, -i * 5 * big, wob, (7 - i) * 1.5 * big, col, 0.55 * (1 - i / 6));
        }
        glow(c, 0, 0, 13 * big, col, 1);
        if (p.style === "HOLY") {
          c.fillStyle = "#fffbeb";
          c.rotate(-a + s.time * 4);
          c.beginPath();
          for (let i = 0; i < 8; i++) {
            const rr = i % 2 ? 2 * big : 6 * big;
            const aa = (i / 8) * Math.PI * 2;
            c.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr);
          }
          c.closePath();
          c.fill();
        } else {
          c.fillStyle = "#ffffff";
          c.beginPath();
          c.arc(0, 0, 2.4 * big, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = rgba(col, 0.9);
          c.lineWidth = 1.2;
          c.beginPath();
          c.arc(0, 0, 4.2 * big, s.time * 9, s.time * 9 + 2.2);
          c.stroke();
        }
      }
    }
    c.restore();
  }
}

/** 근접 공격 궤적 (초승달 베기) — 렌더 전용 */
function drawSwing(c: C, s: BattleState, u: Unit, fly: number) {
  const age = s.time - u.attackT;
  if (age < 0 || age > 0.18 || u.range > 40 || u.kind === "TURRET" || u.shape === "CONE" || u.shape === "LINE") return;
  const k = age / 0.18;
  const tg = u.target >= 0 ? unitById(s, u.target) : undefined;
  const dir = tg ? Math.atan2(tg.pos.y - u.pos.y, tg.pos.x - u.pos.x) : u.facing < 0 ? Math.PI : 0;
  const r = u.size + 10 + (u.isBoss ? 10 : 0);
  const sweep = 1.9;
  const start = dir - sweep / 2;
  const head = start + sweep * (1 - (1 - k) ** 2);
  const tail = Math.max(start, head - 1.2);
  const cx = u.pos.x;
  const cy = u.pos.y - fly - u.size * 0.3;
  const col = u.side === "ALLY" ? (u.kind === "LORD" ? "#fde68a" : "#e0e7ff") : "#fecaca";
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = 1 - k;
  const steps = 8;
  for (let i = 0; i < steps; i++) {
    const t0 = tail + ((head - tail) * i) / steps;
    const t1 = tail + ((head - tail) * (i + 1)) / steps;
    c.strokeStyle = rgba(col, (i + 1) / steps * 0.85);
    c.lineWidth = 1 + ((i + 1) / steps) * 4;
    c.lineCap = "round";
    c.beginPath();
    c.arc(cx, cy, r, t0, t1);
    c.stroke();
  }
  c.restore();
}


const ZONE_TINT: Record<string, string> = {
  POISON: "#84cc16",
  FIRE: "#f97316",
  SPRING: "#34d399",
  METEOR_WARN: "#ef4444",
  ENEMY_METEOR: "#ef4444",
};

function drawZones(c: C, s: BattleState, t: number) {
  for (const z of s.zones) {
    const col = ZONE_TINT[z.kind] ?? "#e7e5e4";
    const warn = z.kind === "METEOR_WARN" || z.kind === "ENEMY_METEOR";
    const { x, y } = z.pos;
    c.save();
    if (warn) {
      // 경고: 붉게 맥동 + 안쪽으로 조여드는 고리
      const pulse = 0.55 + Math.sin(t * 14) * 0.25;
      c.fillStyle = rgba(col, 0.16 + pulse * 0.1);
      c.beginPath();
      c.arc(x, y, z.radius, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba("#fca5a5", pulse);
      c.lineWidth = 2.5;
      c.setLineDash([10, 6]);
      c.lineDashOffset = -t * 30;
      c.stroke();
      c.setLineDash([]);
      const kk = (t * 1.6) % 1;
      c.strokeStyle = rgba(col, 0.8 * (1 - kk));
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, y, z.radius * (1 - kk * 0.85), 0, Math.PI * 2);
      c.stroke();
      // 떨어지는 운석
      const pk = Math.max(0, Math.min(1, z.t / (z.delay ?? z.dur)));
      if (pk < 1) {
        const mx = x + 120 * (1 - pk);
        const my = y - 260 * (1 - pk) - 6;
        const mcol = z.side === "ALLY" ? "#f97316" : "#ef4444";
        for (let i = 6; i >= 1; i--) glow(c, mx + i * 9, my - i * 19, (8 - i) * 2.4, mcol, 0.5 * (1 - i / 7));
        glow(c, mx, my, 22, mcol, 1);
        glow(c, mx, my, 9, "#fef3c7", 1);
        c.fillStyle = "rgba(0,0,0," + (0.15 + pk * 0.35) + ")";
        c.beginPath();
        c.ellipse(x, y, z.radius * 0.35 * pk + 4, (z.radius * 0.35 * pk + 4) * 0.5, 0, 0, Math.PI * 2);
        c.fill();
      }
      // 느낌표
      c.fillStyle = rgba("#fee2e2", pulse);
      c.font = "900 18px system-ui";
      c.textAlign = "center";
      c.fillText("!", x, y + 6);
    } else {
      const g = c.createRadialGradient(x, y, 0, x, y, z.radius);
      g.addColorStop(0, rgba(col, 0.28));
      g.addColorStop(0.75, rgba(col, 0.18));
      g.addColorStop(1, rgba(col, 0.04));
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, z.radius, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(col, 0.55);
      c.lineWidth = 1.6;
      c.stroke();
      // 떠오르는 기포 · 불씨 · 물방울
      c.globalCompositeOperation = "lighter";
      const n = Math.min(14, Math.round(z.radius / 7));
      for (let i = 0; i < n; i++) {
        const s1 = seeded(x, y, i);
        const s2 = seeded(y, x, i);
        const life = ((t * (z.kind === "FIRE" ? 0.9 : 0.5) + s1) % 1);
        const ang = s2 * Math.PI * 2;
        const d = Math.sqrt(s1) * z.radius * 0.85;
        const px = x + Math.cos(ang) * d;
        const py = y + Math.sin(ang) * d * 0.8 - life * (z.kind === "FIRE" ? 22 : 12);
        const a = Math.sin(life * Math.PI);
        if (z.kind === "FIRE") glow(c, px, py, 6, "#fb923c", a);
        c.fillStyle = z.kind === "FIRE" ? rgba("#fde68a", a * 0.8) : lightenA(col, 0.5, a * 0.8);
        c.beginPath();
        c.arc(px, py, z.kind === "FIRE" ? 1.4 : 2.2 * (1 - life * 0.5), 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }
}

/** 처치 연출 외형 (외형 상점) — 능력치 없음, 그림만 */
export function deathStyle(c: C, core: Vec2, f: Pick<Fx, "pos" | "r">, k: number, style: DeathStyle) {
  const { x, y } = f.pos;
  const fade = 1 - k;
  const seed = (f.pos.x * 13.1 + f.pos.y * 7.7) % 6.28;
  if (style === "SOULS") {
    c.save();
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 3; i++) {
      const kk = Math.min(1, k * 1.1 + i * 0.05);
      const sx = x + (core.x - x) * kk * kk * 0.35 + Math.sin(seed + i * 2 + k * 8) * 8;
      const sy = y - kk * 46 - i * 6 + (core.y - y) * kk * kk * 0.2;
      for (let j = 0; j < 4; j++) {
        const a = fade * (0.55 - j * 0.12);
        c.fillStyle = `rgba(196,181,253,${a})`;
        c.beginPath();
        c.arc(sx - j * 2, sy + j * 5, 5 - j, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = `rgba(255,255,255,${fade * 0.9})`;
      c.beginPath();
      c.arc(sx, sy, 1.8, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  } else if (style === "COINS") {
    for (let i = 0; i < 7; i++) {
      const a = seed + (i / 7) * Math.PI * 2;
      const vx = Math.cos(a) * 34;
      const vy = -46 - (i % 3) * 10;
      const tt = k * 0.9;
      const cx = x + vx * tt;
      const cy = y + vy * tt + 120 * tt * tt;
      const spin = Math.abs(Math.cos(k * 14 + i));
      c.fillStyle = `rgba(180,83,9,${fade})`;
      c.beginPath();
      c.ellipse(cx, cy + 0.6, 3.6 * spin + 0.6, 3.6, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = `rgba(252,211,77,${fade})`;
      c.beginPath();
      c.ellipse(cx, cy, 3.2 * spin + 0.5, 3.2, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = `rgba(255,251,235,${fade})`;
      c.fillRect(cx - 0.6 * spin, cy - 2, 1.2 * spin + 0.3, 1.4);
    }
  } else if (style === "FLAMES") {
    for (let i = 0; i < 5; i++) {
      const ox = x + (i - 2) * 6 + Math.sin(seed + i) * 2;
      const h = (16 + (i % 2) * 8) * (0.4 + k) * fade + 2;
      const g = c.createLinearGradient(ox, y - h, ox, y + 4);
      g.addColorStop(0, "rgba(76,29,149,0)");
      g.addColorStop(0.4, `rgba(124,58,237,${fade * 0.9})`);
      g.addColorStop(1, `rgba(251,146,60,${fade})`);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(ox - 4, y + 4);
      c.quadraticCurveTo(ox - 5, y - h * 0.5, ox + Math.sin(k * 20 + i) * 2, y - h);
      c.quadraticCurveTo(ox + 5, y - h * 0.5, ox + 4, y + 4);
      c.closePath();
      c.fill();
    }
    c.fillStyle = `rgba(20,10,30,${fade * 0.5})`;
    c.beginPath();
    c.ellipse(x, y + 4, 14, 4, 0, 0, Math.PI * 2);
    c.fill();
  } else {
    ring(c, f.pos, f.r * (0.4 + k), `rgba(224,242,254,${fade})`, `rgba(186,230,253,${fade * 0.15})`, 2);
    for (let i = 0; i < 7; i++) {
      const a = seed + (i / 7) * Math.PI * 2;
      const d = 6 + k * 30;
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d * 0.7 - k * 6;
      c.save();
      c.translate(px, py);
      c.rotate(a + k * 4);
      c.fillStyle = `rgba(186,230,253,${fade})`;
      c.strokeStyle = `rgba(255,255,255,${fade})`;
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(5, 0);
      c.lineTo(-3, 2.5);
      c.lineTo(-3, -2.5);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
  }
}

/** 처치된 적: 하얗게 번쩍 → 넘어지며 가라앉고 사라짐 */
function drawCorpse(c: C, f: Fx, k: number) {
  if (!f.sprite || !f.spriteR) return;
  const side = f.flip ? -1 : 1;
  c.save();
  c.globalAlpha = k < 0.55 ? 1 : Math.max(0, 1 - (k - 0.55) / 0.45);
  const fall = Math.min(1, k / 0.45);
  const fe = 1 - (1 - fall) ** 3;
  const lift = (f.lift ?? 0) * (1 - fe);
  c.translate(f.pos.x - side * fe * 4, f.pos.y - lift + f.spriteR * 0.35 + k * 4);
  c.rotate(-side * fe * 1.35);
  c.translate(0, -f.spriteR * 0.35);
  c.scale(1, 1 - 0.15 * k);
  drawSpriteLit(c, f.sprite as Parameters<typeof drawSpriteLit>[1], f.spriteR, { t: 0, flip: f.flip, baseRotation: 0 }, Math.max(0, 0.9 - k * 2.2));
  c.restore();
}

function drawFx(c: C, s: BattleState, f: Fx, ui: RenderUi) {
  const k = Math.max(0, Math.min(1, (s.time - f.t0) / f.dur));
  const { x, y } = f.pos;
  const e = 1 - (1 - k) ** 3; // ease-out
  const fade = 1 - k;
  c.save();
  switch (f.kind) {
    case "HIT": {
      // 타격 스파크: 가산 섬광 + 사방으로 튀는 선
      const hy = y - 6 - (f.lift ?? 0);
      const e2 = 1 - (1 - k) ** 2;
      glow(c, x, hy, f.r * 1.9 * (0.6 + 0.4 * e2), f.color, (1 - k) * 0.9);
      c.globalAlpha = 1 - k * k;
      c.fillStyle = "#ffffff";
      c.beginPath();
      c.arc(x, hy, f.r * 0.55 * (1 - k), 0, Math.PI * 2);
      c.fill();
      c.globalCompositeOperation = "lighter";
      c.strokeStyle = f.color;
      c.lineCap = "round";
      const n = f.r > 12 ? 8 : 5;
      const a0 = f.angle ?? 0;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * Math.PI * 2;
        const long = i % 2 === 0 ? 1 : 0.6;
        const r0 = f.r * (0.3 + 0.7 * e2);
        const r1 = r0 + f.r * 0.9 * long * (1 - k);
        c.lineWidth = (f.r > 12 ? 2.8 : 2) * (1 - k * 0.5);
        c.beginPath();
        c.moveTo(x + Math.cos(a) * r0, hy + Math.sin(a) * r0);
        c.lineTo(x + Math.cos(a) * r1, hy + Math.sin(a) * r1);
        c.stroke();
      }
      break;
    }
    case "COIN": {
      // 처치 보상: 동전이 튀어 올랐다 떨어진다 (12-17 ①)
      const n = Math.max(2, Math.round(f.r));
      const tt = k * f.dur;
      const base = y - 8 - (f.lift ?? 0);
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + ((i / Math.max(1, n - 1)) - 0.5) * 1.9 + Math.sin((f.angle ?? 0) + i * 2.1) * 0.25;
        const sp = 70 + ((i * 37) % 30);
        const cxp = x + Math.cos(a) * sp * tt;
        const cyp = base + Math.sin(a) * sp * tt + 260 * tt * tt;
        const spin = Math.abs(Math.cos(tt * 14 + i));
        c.globalAlpha = k < 0.7 ? 1 : Math.max(0, 1 - (k - 0.7) / 0.3);
        c.fillStyle = "#7c4a03";
        c.beginPath();
        c.ellipse(cxp, cyp, 3.4 * spin + 0.8, 3.4, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = f.color;
        c.beginPath();
        c.ellipse(cxp, cyp - 0.4, 2.6 * spin + 0.5, 2.6, 0, 0, Math.PI * 2);
        c.fill();
        if (spin > 0.6) {
          c.fillStyle = "#fffbe6";
          c.fillRect(cxp - 0.8, cyp - 2, 1.4, 1.4);
        }
      }
      break;
    }
    case "CHAIN": {
      // 속성 연쇄 (12-17 ④): 두 겹 고리가 퍼지고 번쩍이는 가시
      const cy0 = y - 6 - (f.lift ?? 0);
      glow(c, x, cy0, f.r * (1 + e), f.color, 0.7 * fade);
      c.globalCompositeOperation = "lighter";
      c.strokeStyle = f.color;
      c.globalAlpha = fade;
      c.lineWidth = 3 * fade + 1;
      c.beginPath();
      c.arc(x, cy0, f.r * (0.4 + 0.9 * e), 0, Math.PI * 2);
      c.stroke();
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(x, cy0, f.r * (0.2 + 0.5 * e), 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 6; i++) {
        const a = i * (Math.PI / 3) + k * 2;
        const r0 = f.r * 0.3 * e;
        const r1 = f.r * (0.6 + 0.8 * e);
        c.beginPath();
        c.moveTo(x + Math.cos(a) * r0, cy0 + Math.sin(a) * r0);
        c.lineTo(x + Math.cos(a + 0.25) * (r0 + r1) * 0.5, cy0 + Math.sin(a + 0.25) * (r0 + r1) * 0.5);
        c.lineTo(x + Math.cos(a) * r1, cy0 + Math.sin(a) * r1);
        c.stroke();
      }
      break;
    }
    case "BOOM": {
      // 폭발: 그을음 → 섬광 → 충격파 → 불티
      c.fillStyle = `rgba(20,12,8,${0.35 * fade})`;
      c.beginPath();
      c.ellipse(x, y + 2, f.r * 0.75, f.r * 0.4, 0, 0, Math.PI * 2);
      c.fill();
      glow(c, x, y - 4, f.r * (0.6 + 0.5 * e), f.color, Math.max(0, 1 - k * 1.6));
      glow(c, x, y - 4, f.r * 0.45 * (1 - k), "#ffffff", Math.max(0, 1 - k * 2.5));
      shockRing(c, x, y, f.r * (0.25 + 0.85 * e), Math.max(6, f.r * 0.28), f.color, fade, 0.8);
      embers(c, x, y - 4, k, 12, f.r * 0.9, f.color, 2.2);
      break;
    }
    case "SLAM": {
      cracks(c, x, y, f.r * 0.9, fade * 1.2, "#0c0a09", f.color === "#e5e7eb" ? undefined : f.color);
      dustRing(c, x, y, f.r * (0.4 + 0.7 * e), fade, "#d6d3d1");
      shockRing(c, x, y, f.r * (0.2 + 0.9 * e), Math.max(5, f.r * 0.2), f.color, fade * 0.8, 0.55);
      embers(c, x, y - 2, k, 9, f.r * 0.7, "#a8a29e", 2.2, 40, false);
      break;
    }
    case "SUMMON": {
      magicCircle(c, x, y + 4, f.r * (0.5 + 0.5 * e), f.color, fade * 1.2, s.time * 1.6);
      lightPillar(c, x, y + 4, f.r * 0.9, 70 + f.r, f.color, Math.sin(k * Math.PI));
      sparkles(c, x, y, k, 8, f.r * 0.6, 50, f.color);
      break;
    }
    case "UPGRADE": {
      magicCircle(c, x, y + 6, f.r * (0.6 + 0.4 * e), f.color, fade, -s.time * 2);
      lightPillar(c, x, y + 6, f.r * 1.1, 110, f.color, Math.sin(k * Math.PI) * 1.2);
      shockRing(c, x, y, f.r * (0.3 + 0.9 * e), 8, f.color, fade, 0.6);
      sparkles(c, x, y, k, 14, f.r * 0.7, 80, f.color);
      break;
    }
    case "HEAL": {
      glow(c, x, y - 4, f.r * (0.6 + 0.4 * e), "#86efac", fade * 0.6);
      shockRing(c, x, y, f.r * (0.4 + 0.6 * e), 6, f.color, fade * 0.8, 0.6);
      c.globalCompositeOperation = "lighter";
      const n = f.r > 40 ? 9 : 4;
      for (let i = 0; i < n; i++) {
        const lk = Math.min(1, Math.max(0, k * 1.4 - seeded(x, y, i) * 0.4));
        if (lk <= 0 || lk >= 1) continue;
        const px = x + (seeded(y, x, i) - 0.5) * f.r * 1.4;
        const py = y - lk * 34 - 4;
        const a = Math.sin(lk * Math.PI);
        c.fillStyle = rgba("#bbf7d0", a);
        c.fillRect(px - 1.2, py - 4, 2.4, 8);
        c.fillRect(px - 4, py - 1.2, 8, 2.4);
      }
      break;
    }
    case "SHIELD": {
      // 육각 보호막 돔
      const r = f.r * (0.8 + 0.2 * Math.min(1, k * 6));
      const a = k < 0.85 ? Math.min(1, k * 8) : (1 - k) / 0.15;
      c.globalCompositeOperation = "lighter";
      const g = c.createRadialGradient(x - r * 0.3, y - r * 0.5, r * 0.1, x, y - r * 0.2, r);
      g.addColorStop(0, rgba("#ffffff", 0.18 * a));
      g.addColorStop(0.7, rgba(f.color, 0.08 * a));
      g.addColorStop(1, rgba(f.color, 0.45 * a));
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y - r * 0.2, r, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = rgba(f.color, (0.5 + Math.sin(s.time * 6) * 0.2) * a);
      c.lineWidth = 1.5;
      c.stroke();
      // 회전하는 하이라이트
      c.strokeStyle = rgba("#ffffff", 0.6 * a);
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, y - r * 0.2, r * 0.92, s.time * 2, s.time * 2 + 0.8);
      c.stroke();
      break;
    }
    case "ROAR":
    case "WAVE": {
      for (let i = 0; i < 3; i++) {
        const kk = Math.max(0, Math.min(1, (k - i * 0.12) / 0.75));
        if (kk <= 0 || kk >= 1) continue;
        const ee = 1 - (1 - kk) ** 2;
        shockRing(c, x, y, f.r * ee, Math.max(6, f.r * 0.12), f.color, (1 - kk) * (i === 0 ? 1 : 0.6), 0.62);
      }
      if (f.kind === "ROAR") {
        glow(c, x, y - 8, f.r * 0.45, f.color, fade * 0.7);
        // 퍼지는 음파 줄
        c.globalCompositeOperation = "lighter";
        c.strokeStyle = rgba(f.color, fade * 0.7);
        c.lineWidth = 2;
        c.lineCap = "round";
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const r0 = f.r * (0.25 + 0.6 * e);
          c.beginPath();
          c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 * 0.62);
          c.lineTo(x + Math.cos(a) * (r0 + 12), y + Math.sin(a) * (r0 + 12) * 0.62);
          c.stroke();
        }
      }
      break;
    }
    case "DEATH":
      if (f.sprite) drawCorpse(c, f, k);
      // 적 처치 + 처치 연출 외형 장착
      if (f.color === "#fef3c7" && ui.loadout?.death) {
        deathStyle(c, s.map.core, f, k, ui.loadout.death);
        break;
      }
      {
        const ly = y - (f.lift ?? 0) - 6;
        if (k < 0.3) glow(c, x, ly, f.r * 1.6, f.sprite ? "#fde68a" : f.color, (0.3 - k) / 0.3 * 0.7);
        embers(c, x, ly, k, f.sprite ? 10 : 6, f.r * 1.1, f.color, 2.2, 18);
        if (f.sprite) {
          // 영혼 한 줄기
          c.globalCompositeOperation = "lighter";
          c.globalAlpha = Math.max(0, 0.8 * (1 - k)) * Math.min(1, k * 4);
          const gy = ly - 8 - e * 28;
          const gx = x + Math.sin(k * 9) * 3;
          glow(c, gx, gy, 9, "#c4b5fd", 0.7);
          c.fillStyle = "#ede9fe";
          c.beginPath();
          c.ellipse(gx, gy, 3.2, 4.5, 0, 0, Math.PI * 2);
          c.fill();
          c.beginPath();
          c.moveTo(gx - 3, gy + 2);
          c.quadraticCurveTo(gx, gy + 12, gx + Math.sin(k * 12) * 3, gy + 13);
          c.quadraticCurveTo(gx + 1, gy + 8, gx + 3, gy + 2);
          c.fill();
        }
      }
      break;
    case "ZAP":
      if (f.points && f.points.length > 1) {
        bolt(c, f.points, f.color, fade, s.time, 2.6);
        for (const p of f.points) glow(c, p.x, p.y, 16, f.color, fade * 0.8);
      }
      break;
    case "CONE": {
      const a = f.angle ?? 0;
      const reach = f.r * (0.55 + 0.45 * e);
      c.globalCompositeOperation = "lighter";
      const g = c.createRadialGradient(x, y, 0, x, y, reach);
      g.addColorStop(0, rgba(f.color, 0.05 * fade));
      g.addColorStop(0.7, rgba(f.color, 0.35 * fade));
      g.addColorStop(1, lightenA(f.color, 0.4, 0.75 * fade));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x, y);
      c.arc(x, y, reach, a - 0.55, a + 0.55);
      c.closePath();
      c.fill();
      // 날아가는 줄기
      c.strokeStyle = rgba("#ffffff", 0.6 * fade);
      c.lineWidth = 1.4;
      c.lineCap = "round";
      for (let i = 0; i < 5; i++) {
        const aa = a + (i / 4 - 0.5) * 0.9;
        const d = reach * (0.5 + 0.5 * seeded(x, y, i));
        c.beginPath();
        c.moveTo(x + Math.cos(aa) * d * 0.6, y + Math.sin(aa) * d * 0.6);
        c.lineTo(x + Math.cos(aa) * d, y + Math.sin(aa) * d);
        c.stroke();
      }
      break;
    }
    case "LINE":
      if (f.to) {
        const w = Math.max(4, f.r * 0.35) * (1 - k * 0.7);
        beam(c, x, y - 6, f.to.x, f.to.y - 6, w, f.color, fade);
        glow(c, f.to.x, f.to.y - 6, f.r * 0.9, f.color, fade);
        glow(c, x, y - 6, f.r * 0.6, f.color, fade * 0.6);
      }
      break;
    case "LEAP":
      if (f.to) {
        // 도약 잔상: 점선 호 + 착지 먼지
        const mx = (x + f.to.x) / 2;
        const my = Math.min(y, f.to.y) - 40;
        c.globalCompositeOperation = "lighter";
        c.strokeStyle = rgba(f.color, 0.7 * fade);
        c.lineWidth = 3;
        c.setLineDash([6, 6]);
        c.lineDashOffset = -s.time * 60;
        c.beginPath();
        c.moveTo(x, y);
        c.quadraticCurveTo(mx, my, f.to.x, f.to.y);
        c.stroke();
        c.setLineDash([]);
        c.globalCompositeOperation = "source-over";
        dustRing(c, f.to.x, f.to.y + 2, 10 + 22 * e, fade);
      }
      break;
    case "BLINK": {
      // 순간이동: 빨려드는 입자 + 섬광
      glow(c, x, y - 8, f.r * (1.2 - k), f.color, fade);
      c.globalCompositeOperation = "lighter";
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + seeded(x, y, i);
        const d = f.r * 1.4 * (1 - e);
        c.fillStyle = rgba(i % 2 ? "#ffffff" : f.color, fade);
        c.beginPath();
        c.arc(x + Math.cos(a) * d, y - 8 + Math.sin(a) * d * 0.8, 2, 0, Math.PI * 2);
        c.fill();
      }
      break;
    }
  }
  c.restore();
}

function drawFloats(c: C, s: BattleState, zoom: number) {
  const k = 1 / Math.max(0.55, zoom);
  c.save();
  c.textAlign = "center";
  for (const f of s.floats) {
    const age = s.time - f.t0;
    if (age < 0) continue;
    if (f.kind === "combo") {
      // 연속 처치: 튀어나와 잠시 머물다 위로 사라짐
      if (age > 1.1) continue;
      const pop = age < 0.12 ? 0.4 + (age / 0.12) * 0.9 : age < 0.2 ? 1.3 - ((age - 0.12) / 0.08) * 0.3 : 1;
      const y = f.pos.y - (age > 0.7 ? (age - 0.7) * 50 : 0);
      c.globalAlpha = age < 0.75 ? 1 : Math.max(0, 1 - (age - 0.75) / 0.35);
      c.save();
      c.translate(f.pos.x, y);
      c.scale(pop, pop);
      c.rotate(-0.06);
      c.font = `italic 900 ${Math.round(12 * f.size * k)}px system-ui`;
      glow(c, 0, -4 * k, 40 * k * f.size, f.color, 0.35);
      c.lineWidth = 4.5 * k;
      c.lineJoin = "round";
      c.strokeStyle = "rgba(40,10,0,0.95)";
      c.strokeText(f.text, 0, 0);
      const g = c.createLinearGradient(0, -10 * k * f.size, 0, 2 * k);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(1, f.color);
      c.fillStyle = g;
      c.fillText(f.text, 0, 0);
      c.restore();
      continue;
    }
    if (f.kind) {
      // 피해 숫자: 크게 튀어나왔다 줄어들며 위로 → 끝에서 흐려짐
      const life = f.kind === "crit" ? 0.95 : 0.75;
      if (age > life) continue;
      const a = age / life;
      const pop = age < 0.09 ? 1.75 - 0.75 * (age / 0.09) : 1;
      const rise = (1 - (1 - a) ** 2) * (f.kind === "crit" ? 30 : 22);
      c.globalAlpha = a < 0.6 ? 1 : Math.max(0, 1 - (a - 0.6) / 0.4);
      const x = f.pos.x + (f.kind === "crit" && age < 0.2 ? Math.sin(age * 90) * 1.5 * k : 0);
      const y = f.pos.y - rise;
      c.save();
      c.translate(x, y);
      c.scale(pop, pop);
      c.font = `900 ${Math.round(11 * f.size * k)}px system-ui`;
      c.lineWidth = (f.kind === "crit" ? 4 : 3) * k;
      c.lineJoin = "round";
      c.strokeStyle = f.kind === "crit" ? "rgba(69,10,10,0.95)" : "rgba(0,0,0,0.85)";
      c.strokeText(f.text, 0, 0);
      c.fillStyle = f.kind === "crit" ? "#fde047" : f.color;
      c.fillText(f.text, 0, 0);
      c.restore();
      continue;
    }
    c.globalAlpha = Math.max(0, 1 - age / 1.1);
    c.font = `900 ${Math.round(11 * f.size * k)}px system-ui`;
    c.lineWidth = 3 * k;
    c.strokeStyle = "rgba(0,0,0,0.85)";
    const y = f.pos.y - age * 26;
    c.strokeText(f.text, f.pos.x, y);
    c.fillStyle = f.color;
    c.fillText(f.text, f.pos.x, y);
  }
  c.restore();
}

/** 미리보기 · 조준 · 집결 표시 (월드 공간) */
function drawOverlays(c: C, s: BattleState, ui: RenderUi, t: number) {
  // 놓을 수 있는 구역 강조 (카드를 끌거나 고른 동안)
  if (ui.zoneHint && ui.zoneHint !== "AIR") {
    const half = s.map.def.pathWidth / 2;
    const pulse = 0.75 + Math.sin(t * 5) * 0.25;
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    const strokeEdges = (w: number, col: string, dash?: number[]) => {
      c.lineWidth = w;
      c.strokeStyle = col;
      c.setLineDash(dash ?? []);
      c.beginPath();
      for (const e of s.map.edges) {
        c.moveTo(e.a.x, e.a.y);
        c.lineTo(e.b.x, e.b.y);
      }
      c.stroke();
    };
    if (ui.zoneHint === "PATH") {
      strokeEdges((half - 10) * 2, `rgba(74,222,128,${0.2 * pulse})`);
    } else {
      strokeEdges((half + 110) * 2, `rgba(74,222,128,${0.14 * pulse})`);
      strokeEdges((half + 6) * 2, "rgba(20,12,8,0.45)");
    }
    c.restore();
  }
  if (ui.ghost) {
    const { card, pos, ok } = ui.ghost;
    if (ok) {
      const def = card.kind === "MONSTER" ? MONSTERS[card.id] : TRAPS[card.id];
      const reach = card.kind === "MONSTER" ? Math.max(MONSTERS[card.id].range, MONSTERS[card.id].detect) : Math.max(TRAPS[card.id].range, TRAPS[card.id].aoe, TRAPS[card.id].trigger);
      if (reach > 0) ring(c, pos, reach, "rgba(134,239,172,0.9)", "rgba(134,239,172,0.12)", 2, [8, 6]);
      ring(c, pos, def.size * 1.1, "#86efac", "rgba(134,239,172,0.25)", 2.5);
      c.save();
      c.globalAlpha = 0.7;
      c.translate(pos.x, pos.y);
      drawSprite(c, card.kind === "MONSTER" ? MONSTERS[card.id].sprites[0] : card.id, def.size * 1.05, { t });
      c.restore();
    } else {
      ring(c, pos, 18, "#f87171", "rgba(248,113,113,0.25)", 3);
      c.save();
      c.strokeStyle = "#fca5a5";
      c.lineWidth = 4;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(pos.x - 8, pos.y - 8);
      c.lineTo(pos.x + 8, pos.y + 8);
      c.moveTo(pos.x + 8, pos.y - 8);
      c.lineTo(pos.x - 8, pos.y + 8);
      c.stroke();
      c.restore();
    }
  }
  // 군주 이동: 끄는 중이면 손가락까지, 걷는 중이면 목적지까지 점선 + 깃발 고리
  {
    const lord = lordUnit(s);
    const dest = ui.lordDrag ?? (lord && !lord.dead ? lord.moveTo : null);
    if (lord && !lord.dead && dest) {
      c.save();
      c.strokeStyle = "rgba(253,224,71,0.9)";
      c.lineWidth = 3;
      c.setLineDash([10, 8]);
      c.lineDashOffset = -t * 40;
      c.beginPath();
      c.moveTo(lord.pos.x, lord.pos.y);
      c.lineTo(dest.x, dest.y);
      c.stroke();
      c.restore();
      const pr = 14 + Math.sin(t * 8) * 3;
      ring(c, dest, pr, "#fde047", "rgba(253,224,71,0.22)", 3);
      ring(c, dest, 5, "#fde047", "#fde047", 1);
    }
  }
  if (ui.ringPos && !ui.preview) {
    ring(c, ui.ringPos, 10, "#fde68a", "rgba(253,230,138,0.25)", 2);
  }
  if (ui.preview) {
    const { card, pos } = ui.preview;
    const def = card.kind === "MONSTER" ? MONSTERS[card.id] : TRAPS[card.id];
    const reach = card.kind === "MONSTER" ? Math.max(MONSTERS[card.id].range, MONSTERS[card.id].detect) : Math.max(TRAPS[card.id].range, TRAPS[card.id].aoe, TRAPS[card.id].trigger);
    if (reach > 0) ring(c, pos, reach, "rgba(253,230,138,0.85)", "rgba(253,230,138,0.12)", 2, [8, 6]);
    c.save();
    c.globalAlpha = 0.6;
    c.translate(pos.x, pos.y);
    drawSprite(c, card.kind === "MONSTER" ? MONSTERS[card.id].sprites[0] : card.id, def.size * 1.05, { t });
    c.restore();
  }
  if (ui.selectedUid !== null) {
    const u = unitById(s, ui.selectedUid);
    if (u && u.card) {
      const reach = Math.max(u.range, u.kind === "MONSTER" ? u.detect : 0);
      if (reach > 0) ring(c, u.post, reach, "rgba(253,230,138,0.7)", "rgba(253,230,138,0.08)", 2, [8, 6]);
    }
    const tr = s.traps.find((x) => x.uid === ui.selectedUid);
    if (tr) ring(c, tr.pos, Math.max(trapPower(s, tr).aoe, TRAPS[tr.defId as keyof typeof TRAPS].trigger), "rgba(253,230,138,0.7)", "rgba(253,230,138,0.08)", 2, [8, 6]);
  }
  if (ui.rally) {
    const u = unitById(s, ui.rally.uid);
    if (u) {
      ring(c, u.home, 160, "rgba(74,222,128,0.85)", "rgba(74,222,128,0.1)", 2, [8, 6]);
      if (ui.rally.pos) {
        c.save();
        c.strokeStyle = "#4ade80";
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(ui.rally.pos.x, ui.rally.pos.y);
        c.lineTo(ui.rally.pos.x, ui.rally.pos.y - 26);
        c.stroke();
        c.fillStyle = "#4ade80";
        c.fillRect(ui.rally.pos.x, ui.rally.pos.y - 26, 14, 9);
        c.restore();
      }
    }
  }
  if (ui.aim) {
    const lord = lordUnit(s);
    if (ui.aim.pos) {
      const { x, y } = ui.aim.pos;
      const r = ui.aim.radius;
      c.save();
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(125,211,252,0.05)");
      g.addColorStop(0.8, "rgba(125,211,252,0.16)");
      g.addColorStop(1, "rgba(125,211,252,0.35)");
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = "rgba(186,230,253,0.95)";
      c.lineWidth = 2.5;
      c.setLineDash([12, 6]);
      c.lineDashOffset = -t * 40;
      c.stroke();
      c.restore();
      magicCircle(c, x, y, r * 0.7, "#7dd3fc", 0.8, t * 1.2, 1);
    }
    if (lord && !lord.dead) {
      // 시전자 표시: 군주 발밑 마력 고리
      magicCircle(c, lord.pos.x, lord.pos.y + lord.size * 0.4, 30, "#7dd3fc", 0.7 + Math.sin(t * 6) * 0.2, -t * 2);
      glow(c, lord.pos.x, lord.pos.y - lord.size * 0.3, 34, "#38bdf8", 0.45);
    }
  }
  drawBossTelegraphs(c, s, t);
}

/** 보스 큰 기술 예고 — 쿨다운 0.9초 전부터 붉은 표시 (렌더 전용, 판정 불변) */
function drawBossTelegraphs(c: C, s: BattleState, t: number) {
  for (const u of s.units) {
    if (u.dead || u.side !== "ENEMY" || !u.isBoss) continue;
    const list = ENEMIES[u.defId as EnemyId]?.bossSkills;
    if (!list) continue;
    list.forEach((b, i) => {
      if (!("every" in b)) return;
      const left = u.bossCds[i];
      if (left === undefined || left > 0.9 || left <= 0) return;
      const k = 1 - left / 0.9; // 0 → 1 (곧 발동)
      const pulse = 0.6 + Math.sin(t * 24) * 0.3;
      c.save();
      if (b.kind === "CHARGE") {
        const r = s.map.routes[u.route];
        if (!r) {
          c.restore();
          return;
        }
        const end = Math.min(r.length - 40, u.dist + b.dist);
        // 돌진 경로: 붉은 띠가 앞으로 차오름
        c.lineCap = "round";
        c.lineJoin = "round";
        c.strokeStyle = `rgba(239,68,68,${0.22 + 0.2 * pulse})`;
        c.lineWidth = 44;
        c.beginPath();
        for (let d = u.dist; d <= end; d += 12) {
          const p = lanePos(r, d, u.lane);
          if (d === u.dist) c.moveTo(p.x, p.y);
          else c.lineTo(p.x, p.y);
        }
        c.stroke();
        c.strokeStyle = `rgba(254,202,202,${0.5 + 0.4 * pulse})`;
        c.lineWidth = 3;
        c.setLineDash([10, 8]);
        c.lineDashOffset = -t * 80;
        c.beginPath();
        const fillTo = u.dist + (end - u.dist) * k;
        for (let d = u.dist; d <= fillTo; d += 12) {
          const p = lanePos(r, d, u.lane);
          if (d === u.dist) c.moveTo(p.x, p.y);
          else c.lineTo(p.x, p.y);
        }
        c.stroke();
        c.setLineDash([]);
        const p = lanePos(r, end, u.lane);
        c.fillStyle = `rgba(254,226,226,${pulse})`;
        c.font = "900 16px system-ui";
        c.textAlign = "center";
        c.fillText("!", p.x, p.y + 6);
      } else {
        const col = b.kind === "MASS_HEAL" || b.kind === "REVIVE" ? "#fde68a" : b.kind === "SUMMON" ? "#fca5a5" : "#ef4444";
        const rr = "radius" in b ? b.radius : u.size * 2.6;
        ring(c, { x: u.pos.x, y: u.pos.y }, Math.min(rr, 140) * (0.5 + 0.5 * k), rgba(col, 0.5 + 0.4 * pulse), rgba(col, 0.12), 2.5, [8, 5]);
        glow(c, u.pos.x, u.pos.y - u.size, u.size * 2.2, col, 0.4 + 0.4 * k);
      }
      c.restore();
    });
  }
}

/** 파티: 파티원끼리 옅은 금색 줄로 잇고, 선두 발밑에 깃발 표시 (SPEC_V4 §10.4) */
function drawParties(c: C, s: BattleState, cam: Camera) {
  c.save();
  c.lineWidth = 1.4;
  c.setLineDash([4, 4]);
  for (const ids of s.parties.values()) {
    let lead: Unit | null = null;
    const alive: Unit[] = [];
    for (const id of ids) {
      const u = s.index.get(id);
      if (!u || u.dead) continue;
      alive.push(u);
      if (u.partyLead) lead = u;
    }
    if (alive.length < 2 || !onScreen(cam, alive[0].pos, 200)) continue;
    c.strokeStyle = "rgba(253, 224, 71, 0.35)";
    c.beginPath();
    c.moveTo(alive[0].pos.x, alive[0].pos.y + 4);
    for (const u of alive.slice(1)) c.lineTo(u.pos.x, u.pos.y + 4);
    c.stroke();
    if (lead) {
      c.setLineDash([]);
      c.fillStyle = "rgba(250, 204, 21, 0.85)";
      c.beginPath();
      c.moveTo(lead.pos.x - lead.size * 0.9, lead.pos.y - lead.size * 1.9);
      c.lineTo(lead.pos.x - lead.size * 0.9 + 9, lead.pos.y - lead.size * 1.9 + 3.5);
      c.lineTo(lead.pos.x - lead.size * 0.9, lead.pos.y - lead.size * 1.9 + 7);
      c.closePath();
      c.fill();
      c.setLineDash([4, 4]);
    }
  }
  c.restore();
}


/* ------------------------------------------------------------------ */
/* 실시간 조명 · 입자 (v5 그래픽)                                          */
/* ------------------------------------------------------------------ */

function drawAmbient(c: C, s: BattleState, cam: Camera, t: number) {
  const pal = THEMES[s.map.def.theme];
  const lava = s.map.def.theme === "lava";
  c.save();
  c.globalCompositeOperation = "lighter";
  for (const d of s.map.decor) {
    if (!onScreen(cam, d.pos, 120)) continue;
    const { x, y } = d.pos;
    if (d.kind === "torch") {
      const f = 0.75 + Math.sin(t * 11 + d.seed) * 0.12 + Math.sin(t * 23 + d.seed * 2) * 0.08;
      const g = c.createRadialGradient(x, y - 18, 0, x, y - 18, 70 * f);
      g.addColorStop(0, `rgba(${pal.light},${0.32 * f})`);
      g.addColorStop(1, `rgba(${pal.light},0)`);
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y - 18, 70 * f, 0, Math.PI * 2);
      c.fill();
      // 불꽃
      const fh = 9 + Math.sin(t * 14 + d.seed) * 2;
      const fg = c.createLinearGradient(x, y - 16 - fh, x, y - 14);
      fg.addColorStop(0, "rgba(255,240,180,0)");
      fg.addColorStop(0.3, "rgba(255,210,110,0.95)");
      fg.addColorStop(1, "rgba(255,90,20,0.9)");
      c.fillStyle = fg;
      c.beginPath();
      c.moveTo(x - 4, y - 15);
      c.quadraticCurveTo(x - 4, y - 16 - fh * 0.6, x + Math.sin(t * 9 + d.seed) * 1.5, y - 16 - fh);
      c.quadraticCurveTo(x + 4, y - 16 - fh * 0.6, x + 4, y - 15);
      c.closePath();
      c.fill();
    } else if (d.kind === "pool" && lava) {
      const f = 0.8 + Math.sin(t * 1.6 + d.seed) * 0.2;
      const g = c.createRadialGradient(x, y, 0, x, y, d.r * 1.8);
      g.addColorStop(0, `rgba(255,140,40,${0.22 * f})`);
      g.addColorStop(1, "rgba(255,80,20,0)");
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(x, y, d.r * 1.8, d.r * 1.2, 0, 0, Math.PI * 2);
      c.fill();
      // 거품
      const bt = (t * 0.7 + (d.seed % 97) / 97) % 1;
      const bx = x + Math.sin(d.seed + Math.floor(t * 0.7)) * d.r * 0.5;
      c.fillStyle = `rgba(255,230,140,${0.7 * (1 - bt)})`;
      c.beginPath();
      c.arc(bx, y - bt * 4, 1.5 + bt * 3, 0, Math.PI * 2);
      c.fill();
    } else if (d.kind === "crystal" || d.kind === "mushroom") {
      const f = 0.5 + Math.sin(t * 2.2 + d.seed) * 0.5;
      const col = d.kind === "crystal" ? (lava ? "248,113,113" : s.map.def.theme === "moss" ? "163,230,53" : "125,190,255") : "190,140,255";
      const g = c.createRadialGradient(x, y - d.r * 0.5, 0, x, y - d.r * 0.5, d.r * 2);
      g.addColorStop(0, `rgba(${col},${0.12 + f * 0.12})`);
      g.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y - d.r * 0.5, d.r * 2, 0, Math.PI * 2);
      c.fill();
    }
  }
  // 떠다니는 먼지 · 불씨 (화면 안에서만, 시간으로 결정)
  const vw = VIEW_W / cam.zoom;
  const vh = VIEW_H / cam.zoom;
  const x0 = cam.x - vw / 2;
  const y0 = cam.y - vh / 2;
  const n = 34;
  for (let i = 0; i < n; i++) {
    const sx = ((i * 0.6180339) % 1) * vw;
    const speed = lava ? 26 + (i % 5) * 6 : 6 + (i % 4) * 3;
    const yy = (((i * 0.3819 + 0.11) % 1) * vh - t * speed) % vh;
    const px = x0 + ((sx + Math.sin(t * 0.6 + i) * 14 + cam.x * 0.15) % vw + vw) % vw;
    const py = y0 + ((yy % vh) + vh) % vh;
    const a = 0.25 + 0.25 * Math.sin(t * 1.7 + i * 1.3);
    c.fillStyle = lava ? `rgba(255,${120 + (i % 3) * 40},40,${a + 0.2})` : `rgba(${pal.light},${a * 0.5})`;
    c.beginPath();
    c.arc(px, py, lava ? 1.4 + (i % 3) * 0.5 : 1 + (i % 3) * 0.4, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

/** 화면 가장자리 어둡게 (화면 공간) */
let vignetteCv: HTMLCanvasElement | null = null;
let gradeCv: HTMLCanvasElement | null = null;

function drawVignette(c: C) {
  // (v7) 색보정: 위쪽 따뜻한 횃불빛 · 아래쪽 차가운 마력빛 + 짙은 비네트
  // (성능) 그라디언트는 한 번만 만들어 둔 그림을 늘려 그린다
  if (!gradeCv || !vignetteCv) {
    gradeCv = document.createElement("canvas");
    gradeCv.width = 8;
    gradeCv.height = VIEW_H;
    const a = gradeCv.getContext("2d")!;
    const cg = a.createLinearGradient(0, 0, 0, VIEW_H);
    cg.addColorStop(0, "rgba(255,190,110,0.35)");
    cg.addColorStop(0.55, "rgba(128,128,128,0)");
    cg.addColorStop(1, "rgba(90,70,200,0.4)");
    a.fillStyle = cg;
    a.fillRect(0, 0, 8, VIEW_H);
    vignetteCv = document.createElement("canvas");
    vignetteCv.width = VIEW_W;
    vignetteCv.height = VIEW_H;
    const b = vignetteCv.getContext("2d")!;
    const g = b.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.32, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.64);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(0.7, "rgba(6,2,12,0.22)");
    g.addColorStop(1, "rgba(6,2,12,0.55)");
    b.fillStyle = g;
    b.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  c.save();
  c.globalCompositeOperation = "soft-light";
  c.drawImage(gradeCv, 0, 0, VIEW_W, VIEW_H);
  c.restore();
  c.drawImage(vignetteCv, 0, 0, VIEW_W, VIEW_H);
}

export function drawBattle(c: C, s: BattleState, cam: Camera, ui: RenderUi, pixelK: number) {
  const t = s.time;
  c.setTransform(pixelK, 0, 0, pixelK, 0, 0);
  c.fillStyle = "#07060a";
  c.fillRect(0, 0, VIEW_W, VIEW_H);

  // 월드 변환 (+ 화면 흔들림)
  let shx = 0;
  let shy = 0;
  if (ui.screenFx && s.shake > 0) {
    const k = s.shake * 7;
    shx = Math.sin(s.time * 91) * k;
    shy = Math.cos(s.time * 77) * k;
  }
  c.setTransform(pixelK * cam.zoom, 0, 0, pixelK * cam.zoom, pixelK * (VIEW_W / 2 - cam.x * cam.zoom + shx), pixelK * (VIEW_H / 2 - cam.y * cam.zoom + shy));
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = "medium";
  {
    // (성능) 지형 그림 전체 대신 화면에 보이는 부분만 잘라 그린다
    const tr = getTerrain(s.map);
    const mw = s.map.def.width;
    const mh = s.map.def.height;
    const hw = VIEW_W / 2 / cam.zoom + 24;
    const hh = VIEW_H / 2 / cam.zoom + 24;
    const x0 = Math.max(0, cam.x - hw);
    const y0 = Math.max(0, cam.y - hh);
    const x1 = Math.min(mw, cam.x + hw);
    const y1 = Math.min(mh, cam.y + hh);
    const k = tr.cv.width / mw;
    // 도트 지형: 정수 픽셀로 잘라 이웃 픽셀 그대로 키운다 (번짐 없음)
    const sx = Math.floor(x0 * k);
    const sy = Math.floor(y0 * k);
    const sw = Math.min(tr.cv.width - sx, Math.ceil(x1 * k) - sx);
    const sh = Math.min(tr.cv.height - sy, Math.ceil(y1 * k) - sy);
    c.imageSmoothingEnabled = false;
    if (sw > 0 && sh > 0) c.drawImage(tr.cv, sx, sy, sw, sh, sx / k, sy / k, sw / k, sh / k);
    c.imageSmoothingEnabled = true;
  }
  drawAmbient(c, s, cam, t);

  drawZones(c, s, t);
  drawCore(c, s, t, ui);
  drawSubCores(c, s, t, ui);
  for (const tr of s.traps) if (onScreen(cam, tr.pos, 120)) drawTrap(c, s, tr, t, cam.zoom, ui.selectedUid === tr.uid, ui);

  drawParties(c, s, cam);
  const list = s.units.filter((u) => onScreen(cam, u.dead ? u.home : u.pos, 60));
  list.sort((a, b) => (a.flying === b.flying ? a.pos.y - b.pos.y : a.flying ? 1 : -1));
  for (const u of list) drawUnit(c, s, u, t, cam.zoom, ui);

  drawProjectiles(c, s);
  for (const f of s.effects) if (onScreen(cam, f.pos, f.r + 200)) drawFx(c, s, f, ui);
  drawFloats(c, s, cam.zoom);
  drawOverlays(c, s, ui, t);

  // 화면 공간
  c.setTransform(pixelK, 0, 0, pixelK, 0, 0);
  drawVignette(c);
  for (const m of skullMarkers(s, cam)) drawSkull(c, m, s, t, ui.selectedSkull === m.spawn);
  // 공격받는 보조 코어 화면 밖 표시 (미니맵 대신)
  const edge = (wp: Vec2, color: string, label: string) => {
    const p = worldToScreen(cam, wp);
    if (p.x > 0 && p.x < VIEW_W && p.y > 0 && p.y < VIEW_H) return;
    const x = Math.max(18, Math.min(VIEW_W - 18, p.x));
    const y = Math.max(54, Math.min(VIEW_H - 84, p.y));
    const a = Math.atan2(p.y - y, p.x - x);
    const pulse = 0.6 + Math.sin(t * 12) * 0.4;
    c.save();
    c.translate(x, y);
    glow(c, 0, 0, 22, color, pulse);
    c.rotate(a);
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(12, 0);
    c.lineTo(0, -8);
    c.lineTo(0, 8);
    c.closePath();
    c.fill();
    c.rotate(-a);
    c.fillStyle = "#fff";
    c.font = "900 9px system-ui";
    c.textAlign = "center";
    c.fillText(label, -Math.cos(a) * 14, -Math.sin(a) * 14 + 3);
    c.restore();
  };
  for (const sc of s.subCores) if (sc.state !== "RUIN" && s.time - sc.attackedAt < 1.2) edge(sc.pos, "#38bdf8", "!");
  // 보스 · 영웅 화면 밖 표시
  for (const u of s.units) {
    if (u.side !== "ENEMY" || u.dead || !(u.isBoss || u.isHero)) continue;
    const p = worldToScreen(cam, u.pos);
    if (p.x > 0 && p.x < VIEW_W && p.y > 0 && p.y < VIEW_H) continue;
    const x = Math.max(14, Math.min(VIEW_W - 14, p.x));
    const y = Math.max(50, Math.min(VIEW_H - 80, p.y));
    c.fillStyle = u.isBoss ? "#ef4444" : "#fbbf24";
    c.beginPath();
    c.arc(x, y, 6, 0, Math.PI * 2);
    c.fill();
  }
}
