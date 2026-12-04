/**
 * 전투 캔버스 렌더러 (SPEC_V4 §4, §11)
 *
 * - 지형(바위 지면 · 통로 · 장식 · 입구)은 맵마다 한 번 오프스크린 캔버스에 그려 둔다.
 * - 매 프레임: 코어 · 보조 코어 · 함정 · 유닛(y 정렬) · 투사체 · 장판 · 이펙트 · 떠오르는 숫자.
 * - 화면 공간: 입구 해골(화면 밖이면 가장자리 화살표), 조준 원, 배치 미리보기.
 */

import { MONSTERS, TRAPS } from "@/data/balance";
import { mulberry32 } from "@/data/maps";
import {
  canCallWave,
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
import type { CardRef, MapTheme, ResolvedMap, Vec2 } from "@/types/game";

import { drawSprite } from "../stage/sprites";
import { VIEW_H, VIEW_W, worldToScreen, type Camera } from "./camera";

type C = CanvasRenderingContext2D;

/* ------------------------------------------------------------------ */
/* 테마                                                                 */
/* ------------------------------------------------------------------ */

interface Palette {
  ground: string;
  ground2: string;
  speck: string;
  edge: string;
  path: string;
  path2: string;
  accent: string;
}

const THEMES: Record<MapTheme, Palette> = {
  moss: { ground: "#1b1f14", ground2: "#252b1b", speck: "#3a4426", edge: "#14110b", path: "#4c4231", path2: "#5c513c", accent: "#84cc16" },
  canyon: { ground: "#24150f", ground2: "#321d14", speck: "#4a2a1b", edge: "#140a06", path: "#6b4b33", path2: "#7d5a3e", accent: "#f97316" },
  crystal: { ground: "#10141f", ground2: "#171d2c", speck: "#24304a", edge: "#080a12", path: "#3b4258", path2: "#4a5370", accent: "#60a5fa" },
  cathedral: { ground: "#1a161b", ground2: "#231e25", speck: "#352c37", edge: "#0c0a0d", path: "#4c4349", path2: "#5d5359", accent: "#fde68a" },
  lava: { ground: "#1a0d0a", ground2: "#26130e", speck: "#3d1a10", edge: "#0a0403", path: "#4a2c22", path2: "#5c3628", accent: "#ef4444" },
};

/* ------------------------------------------------------------------ */
/* 지형 (오프스크린)                                                     */
/* ------------------------------------------------------------------ */

const terrainCache = new Map<string, HTMLCanvasElement>();

function strokeRoutes(c: C, map: ResolvedMap, width: number, color: string, dash?: number[]) {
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

function drawDecor(c: C, map: ResolvedMap, pal: Palette) {
  for (const d of map.decor) {
    const rnd = mulberry32(d.seed);
    const { x, y } = d.pos;
    const r = d.r;
    c.save();
    switch (d.kind) {
      case "rock": {
        c.beginPath();
        const n = 7;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          const rr = r * (0.75 + rnd() * 0.35);
          const px = x + Math.cos(a) * rr;
          const py = y + Math.sin(a) * rr * 0.8;
          if (i) c.lineTo(px, py);
          else c.moveTo(px, py);
        }
        c.closePath();
        const g = c.createLinearGradient(x, y - r, x, y + r);
        g.addColorStop(0, "#6b6560");
        g.addColorStop(1, "#2a2624");
        c.fillStyle = g;
        c.fill();
        c.strokeStyle = "#0d0a0c";
        c.lineWidth = 3;
        c.stroke();
        break;
      }
      case "pillar": {
        c.fillStyle = "rgba(0,0,0,0.4)";
        c.beginPath();
        c.ellipse(x + 6, y + r * 0.6, r, r * 0.45, 0, 0, Math.PI * 2);
        c.fill();
        const g = c.createLinearGradient(x - r, 0, x + r, 0);
        g.addColorStop(0, "#57534e");
        g.addColorStop(0.5, "#a8a29e");
        g.addColorStop(1, "#44403c");
        c.fillStyle = g;
        c.fillRect(x - r * 0.6, y - r * 1.6, r * 1.2, r * 2);
        c.fillStyle = "#78716c";
        c.fillRect(x - r * 0.8, y - r * 1.75, r * 1.6, r * 0.3);
        c.fillRect(x - r * 0.8, y + r * 0.3, r * 1.6, r * 0.3);
        break;
      }
      case "crystal": {
        for (let k = 0; k < 3; k++) {
          const ox = (rnd() - 0.5) * r;
          const h = r * (0.9 + rnd() * 0.8);
          c.beginPath();
          c.moveTo(x + ox - r * 0.3, y);
          c.lineTo(x + ox, y - h);
          c.lineTo(x + ox + r * 0.3, y);
          c.closePath();
          c.fillStyle = pal.accent;
          c.globalAlpha = 0.75;
          c.fill();
          c.globalAlpha = 1;
          c.strokeStyle = "#0d0a0c";
          c.lineWidth = 2;
          c.stroke();
        }
        break;
      }
      case "bones": {
        c.strokeStyle = "#d6d3d1";
        c.lineWidth = 4;
        c.lineCap = "round";
        for (let k = 0; k < 3; k++) {
          const a = rnd() * Math.PI;
          c.beginPath();
          c.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.4);
          c.lineTo(x - Math.cos(a) * r * 0.6, y - Math.sin(a) * r * 0.4);
          c.stroke();
        }
        c.fillStyle = "#e7e5e4";
        c.beginPath();
        c.arc(x + r * 0.3, y - r * 0.2, r * 0.28, 0, Math.PI * 2);
        c.fill();
        break;
      }
      case "pool": {
        c.fillStyle = pal.accent === "#ef4444" ? "#7f1d1d" : "#0c2a2e";
        c.beginPath();
        c.ellipse(x, y, r, r * 0.6, 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = pal.accent === "#ef4444" ? "#f97316" : "#155e75";
        c.lineWidth = 3;
        c.stroke();
        break;
      }
      case "torch": {
        c.fillStyle = "#44403c";
        c.fillRect(x - 3, y - 10, 6, 18);
        break;
      }
      case "mushroom": {
        for (let k = 0; k < 3; k++) {
          const ox = (rnd() - 0.5) * r * 1.2;
          const oy = (rnd() - 0.5) * r * 0.6;
          c.fillStyle = "#e7e5e4";
          c.fillRect(x + ox - 2, y + oy - 2, 4, 8);
          c.fillStyle = rnd() < 0.5 ? "#a855f7" : "#22d3ee";
          c.beginPath();
          c.ellipse(x + ox, y + oy - 3, r * 0.3, r * 0.2, 0, Math.PI, 0);
          c.fill();
        }
        break;
      }
    }
    c.restore();
  }
}

export function getTerrain(map: ResolvedMap): HTMLCanvasElement {
  const key = map.def.id;
  const hit = terrainCache.get(key);
  if (hit) return hit;
  const { width: w, height: h, theme } = map.def;
  const pal = THEMES[theme];
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d")!;
  // 지면
  const g = c.createRadialGradient(w / 2, h / 2, 100, w / 2, h / 2, Math.max(w, h) * 0.7);
  g.addColorStop(0, pal.ground2);
  g.addColorStop(1, pal.ground);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  const rnd = mulberry32(w * 31 + h);
  for (let i = 0; i < (w * h) / 900; i++) {
    c.fillStyle = rnd() < 0.5 ? pal.speck : "rgba(0,0,0,0.35)";
    const s = 2 + rnd() * 6;
    c.fillRect(rnd() * w, rnd() * h, s, s * 0.7);
  }
  // 바위 결 (큰 반점)
  for (let i = 0; i < (w * h) / 60000; i++) {
    c.fillStyle = "rgba(0,0,0,0.18)";
    c.beginPath();
    c.ellipse(rnd() * w, rnd() * h, 40 + rnd() * 120, 20 + rnd() * 60, rnd() * Math.PI, 0, Math.PI * 2);
    c.fill();
  }
  // 통로
  const pw = map.def.pathWidth;
  strokeRoutes(c, map, pw + 26, "rgba(0,0,0,0.45)");
  strokeRoutes(c, map, pw + 10, pal.edge);
  strokeRoutes(c, map, pw, pal.path);
  strokeRoutes(c, map, pw * 0.55, pal.path2);
  // 통로 자갈
  c.save();
  for (const r of map.routes) {
    for (let i = 0; i < r.points.length - 1; i++) {
      const a = r.points[i];
      const b = r.points[i + 1];
      for (let k = 0; k < 4; k++) {
        const t = rnd();
        const off = (rnd() - 0.5) * pw * 0.8;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const l = Math.hypot(dx, dy) || 1;
        c.fillStyle = rnd() < 0.5 ? "rgba(0,0,0,0.25)" : "rgba(255,255,255,0.06)";
        c.beginPath();
        c.arc(a.x + dx * t - (dy / l) * off, a.y + dy * t + (dx / l) * off, 2 + rnd() * 4, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  c.restore();
  // 진행 방향 표시
  strokeRoutes(c, map, 4, "rgba(240,162,58,0.16)", [18, 30]);
  drawDecor(c, map, pal);
  // 입구 (동굴 입)
  for (const sp of map.spawns) {
    const gg = c.createRadialGradient(sp.pos.x, sp.pos.y, 10, sp.pos.x, sp.pos.y, 90);
    gg.addColorStop(0, "rgba(0,0,0,0.95)");
    gg.addColorStop(0.6, "rgba(40,8,6,0.6)");
    gg.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = gg;
    c.beginPath();
    c.arc(sp.pos.x, sp.pos.y, 90, 0, Math.PI * 2);
    c.fill();
  }
  terrainCache.set(key, cv);
  return cv;
}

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
  /** 스킬 조준 반경 + 커서 */
  aim: { radius: number; pos: Vec2 | null } | null;
  rally: { uid: number; pos: Vec2 | null } | null;
  lordSelected: boolean;
  selectedSkull: string | null;
  flashSubCore: string | null;
  screenFx: boolean;
  /** 군주 외형 필터 (v5, 색만) */
  lordFilter?: string;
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

function hpBar(c: C, x: number, y: number, w: number, frac: number, color: string, zoom: number) {
  const h = Math.max(3, 4 / zoom);
  c.fillStyle = "rgba(0,0,0,0.75)";
  c.fillRect(x - w / 2 - 1 / zoom, y - 1 / zoom, w + 2 / zoom, h + 2 / zoom);
  c.fillStyle = color;
  c.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, frac)), h);
}

const TIER_ROMAN = ["", "Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ"];

function drawCore(c: C, s: BattleState, t: number) {
  const p = s.map.core;
  const k = s.lives / s.maxLives;
  const glow = c.createRadialGradient(p.x, p.y, 10, p.x, p.y, 120);
  glow.addColorStop(0, `rgba(139,123,255,${0.45 + Math.sin(t * 2) * 0.1})`);
  glow.addColorStop(1, "rgba(139,123,255,0)");
  c.fillStyle = glow;
  c.beginPath();
  c.arc(p.x, p.y, 120, 0, Math.PI * 2);
  c.fill();
  // 받침
  c.fillStyle = "#292524";
  c.beginPath();
  c.ellipse(p.x, p.y + 18, 54, 22, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#0d0a0c";
  c.lineWidth = 3;
  c.stroke();
  // 수정
  c.save();
  c.translate(p.x, p.y - 8 + Math.sin(t * 2) * 3);
  const g = c.createLinearGradient(0, -50, 0, 30);
  g.addColorStop(0, "#e9d5ff");
  g.addColorStop(1, k > 0.35 ? "#6d28d9" : "#991b1b");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, -52);
  c.lineTo(24, -6);
  c.lineTo(0, 30);
  c.lineTo(-24, -6);
  c.closePath();
  c.fill();
  c.strokeStyle = "#0d0a0c";
  c.lineWidth = 3;
  c.stroke();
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
    const glow = c.createRadialGradient(p.x, p.y, 6, p.x, p.y, 80);
    glow.addColorStop(0, flash ? "rgba(239,68,68,0.55)" : "rgba(56,189,248,0.4)");
    glow.addColorStop(1, "rgba(56,189,248,0)");
    c.fillStyle = glow;
    c.beginPath();
    c.arc(p.x, p.y, 80, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#292524";
    c.beginPath();
    c.ellipse(p.x, p.y + 12, 36, 15, 0, 0, Math.PI * 2);
    c.fill();
    c.save();
    c.translate(p.x, p.y - 4 + Math.sin(t * 2.5 + p.x) * 2);
    c.globalAlpha = sc.state === "BUILDING" ? 0.5 : 1;
    c.fillStyle = flash ? "#fca5a5" : "#7dd3fc";
    c.beginPath();
    c.moveTo(0, -34);
    c.lineTo(15, -4);
    c.lineTo(0, 20);
    c.lineTo(-15, -4);
    c.closePath();
    c.fill();
    c.strokeStyle = "#0d0a0c";
    c.lineWidth = 2.5;
    c.stroke();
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

function drawTrap(c: C, s: BattleState, tr: Trap, t: number, zoom: number, selected: boolean) {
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
  drawSprite(c, tr.defId, tr.size * (1 + (tr.tier - 1) * 0.12), { t, hidden: !armed });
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
  c.fillStyle = tier === 4 ? (branch === "A" ? "#c2410c" : "#0f766e") : tier === 3 ? "#7c3aed" : tier === 2 ? "#15803d" : "#57534e";
  c.beginPath();
  c.roundRect(-8, -5, 16, 10, 3);
  c.fill();
  c.fillStyle = "#fff";
  c.font = "bold 8px system-ui";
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
  if (u.isBoss || u.isHero) ring(c, { x: u.pos.x, y: u.pos.y + u.size * 0.4 }, u.size * 1.15, u.isBoss ? "rgba(239,68,68,0.8)" : "rgba(251,191,36,0.7)", undefined, 2, [4, 3]);

  const sx = r * zoom;
  c.save();
  c.translate(u.pos.x, u.pos.y - fly);
  // 공격 · 피격 반동
  const atkK = s.time - u.attackT < 0.15 ? 1 - (s.time - u.attackT) / 0.15 : 0;
  if (atkK) c.translate(u.facing * atkK * 3, 0);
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
    const skin = u.kind === "LORD" ? ui.lordFilter : undefined;
    if (skin) c.filter = skin;
    drawSprite(c, u.sprite, r, { t: t + u.uid * 0.37, flip: u.kind !== "TURRET" && u.facing < 0, aim, baseRotation: 0 });
    if (skin) c.filter = "none";
  }
  if (s.time - u.hurtT < 0.12) {
    c.globalCompositeOperation = "lighter";
    c.fillStyle = "rgba(255,80,80,0.35)";
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();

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
    hpBar(c, u.pos.x, u.pos.y - fly - r - 4, w, u.hp / u.maxHp, color, zoom);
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
      case "ARROW":
        c.strokeStyle = p.side === "ALLY" ? "#fef3c7" : "#fca5a5";
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(-9, 0);
        c.lineTo(5, 0);
        c.stroke();
        c.fillStyle = c.strokeStyle;
        c.beginPath();
        c.moveTo(7, 0);
        c.lineTo(3, -2.5);
        c.lineTo(3, 2.5);
        c.fill();
        break;
      case "STONE":
        c.fillStyle = "#78716c";
        c.beginPath();
        c.arc(0, 0, 5, 0, Math.PI * 2);
        c.fill();
        break;
      default: {
        const col = p.style === "FIRE" ? "#fb923c" : p.style === "HOLY" ? "#fde68a" : p.style === "BOLT" ? "#67e8f9" : p.side === "ALLY" ? "#c084fc" : "#f472b6";
        c.shadowColor = col;
        c.shadowBlur = 8;
        c.fillStyle = col;
        c.beginPath();
        c.arc(0, 0, p.aoe > 0 ? 6 : 4, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }
}

const ZONE_COLOR: Record<string, string> = {
  POISON: "rgba(132,204,22,0.22)",
  FIRE: "rgba(249,115,22,0.25)",
  SPRING: "rgba(52,211,153,0.22)",
  METEOR_WARN: "rgba(239,68,68,0.18)",
  ENEMY_METEOR: "rgba(239,68,68,0.22)",
};

function drawZones(c: C, s: BattleState, t: number) {
  for (const z of s.zones) {
    const fill = ZONE_COLOR[z.kind] ?? "rgba(255,255,255,0.1)";
    const warn = z.kind === "METEOR_WARN" || z.kind === "ENEMY_METEOR";
    ring(c, z.pos, z.radius, warn ? `rgba(239,68,68,${0.6 + Math.sin(t * 20) * 0.3})` : fill.replace(/0\.\d+\)$/, "0.6)"), fill, 2, warn ? [6, 4] : undefined);
  }
}

function drawFx(c: C, s: BattleState, f: Fx) {
  const k = Math.max(0, Math.min(1, (s.time - f.t0) / f.dur));
  c.save();
  c.globalAlpha = 1 - k;
  switch (f.kind) {
    case "HIT":
      ring(c, f.pos, 4 + f.r * k, f.color, undefined, 2);
      break;
    case "BOOM":
    case "SLAM":
      ring(c, f.pos, f.r * (0.3 + 0.7 * k), f.color, `${f.color}55`, 3);
      break;
    case "SUMMON":
    case "UPGRADE":
    case "HEAL":
    case "SHIELD":
      ring(c, f.pos, f.r * (0.5 + 0.5 * k), f.color, undefined, f.kind === "UPGRADE" ? 4 : 2.5);
      if (f.kind === "UPGRADE") {
        c.fillStyle = f.color;
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + k * 2;
          c.beginPath();
          c.arc(f.pos.x + Math.cos(a) * f.r * 0.6, f.pos.y + Math.sin(a) * f.r * 0.6 - k * 20, 2.5, 0, Math.PI * 2);
          c.fill();
        }
      }
      break;
    case "ROAR":
    case "WAVE":
      ring(c, f.pos, f.r * k, f.color, undefined, 4);
      break;
    case "DEATH":
      c.fillStyle = f.color;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        c.beginPath();
        c.arc(f.pos.x + Math.cos(a) * f.r * k, f.pos.y + Math.sin(a) * f.r * k - k * 10, 2.5, 0, Math.PI * 2);
        c.fill();
      }
      break;
    case "ZAP":
      if (f.points && f.points.length > 1) {
        c.strokeStyle = f.color;
        c.lineWidth = 3;
        c.shadowColor = f.color;
        c.shadowBlur = 10;
        c.beginPath();
        f.points.forEach((p, i) => {
          const jx = i ? (Math.sin(i * 13.7 + s.time * 40) * 6) : 0;
          if (i) c.lineTo(p.x + jx, p.y - jx);
          else c.moveTo(p.x, p.y);
        });
        c.stroke();
      }
      break;
    case "CONE": {
      const a = f.angle ?? 0;
      c.fillStyle = `${f.color}66`;
      c.beginPath();
      c.moveTo(f.pos.x, f.pos.y);
      c.arc(f.pos.x, f.pos.y, f.r, a - 0.5, a + 0.5);
      c.closePath();
      c.fill();
      break;
    }
    case "LINE":
    case "LEAP":
      if (f.to) {
        c.strokeStyle = f.color;
        c.lineWidth = f.kind === "LINE" ? Math.max(3, f.r * 0.25) : 3;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(f.pos.x, f.pos.y);
        c.lineTo(f.to.x, f.to.y);
        c.stroke();
      }
      break;
    case "BLINK":
      ring(c, f.pos, f.r * (1 - k), f.color, `${f.color}44`, 2);
      break;
  }
  c.restore();
}

function drawFloats(c: C, s: BattleState, zoom: number) {
  const k = 1 / Math.max(0.55, zoom);
  c.save();
  c.textAlign = "center";
  for (const f of s.floats) {
    const age = s.time - f.t0;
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
    if (ui.aim.pos) ring(c, ui.aim.pos, ui.aim.radius, "rgba(125,211,252,0.95)", "rgba(125,211,252,0.18)", 3);
    if (lord && !lord.dead) ring(c, lord.pos, 26, "rgba(125,211,252,0.6)", undefined, 2, [4, 4]);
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
  c.drawImage(getTerrain(s.map), 0, 0);

  drawZones(c, s, t);
  drawCore(c, s, t);
  drawSubCores(c, s, t, ui);
  for (const tr of s.traps) if (onScreen(cam, tr.pos, 120)) drawTrap(c, s, tr, t, cam.zoom, ui.selectedUid === tr.uid);

  drawParties(c, s, cam);
  const list = s.units.filter((u) => onScreen(cam, u.dead ? u.home : u.pos, 60));
  list.sort((a, b) => (a.flying === b.flying ? a.pos.y - b.pos.y : a.flying ? 1 : -1));
  for (const u of list) drawUnit(c, s, u, t, cam.zoom, ui);

  drawProjectiles(c, s);
  for (const f of s.effects) if (onScreen(cam, f.pos, f.r + 200)) drawFx(c, s, f);
  drawFloats(c, s, cam.zoom);
  drawOverlays(c, s, ui, t);

  // 화면 공간
  c.setTransform(pixelK, 0, 0, pixelK, 0, 0);
  for (const m of skullMarkers(s, cam)) drawSkull(c, m, s, t, ui.selectedSkull === m.spawn);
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

/* ------------------------------------------------------------------ */
/* 미니맵                                                               */
/* ------------------------------------------------------------------ */

export function drawMinimap(c: C, s: BattleState, cam: Camera, w: number, h: number, pixelK: number, flash: string | null) {
  const mw = s.map.def.width;
  const mh = s.map.def.height;
  const k = Math.min(w / mw, h / mh);
  const ox = (w - mw * k) / 2;
  const oy = (h - mh * k) / 2;
  c.setTransform(pixelK, 0, 0, pixelK, 0, 0);
  c.clearRect(0, 0, w, h);
  c.fillStyle = "rgba(10,8,12,0.92)";
  c.fillRect(0, 0, w, h);
  c.setTransform(pixelK * k, 0, 0, pixelK * k, pixelK * ox, pixelK * oy);
  c.drawImage(getTerrain(s.map), 0, 0);
  c.fillStyle = "rgba(0,0,0,0.25)";
  c.fillRect(0, 0, mw, mh);
  const dot = (p: Vec2, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(p.x, p.y, r / k, 0, Math.PI * 2);
    c.fill();
  };
  for (const sc of s.subCores) dot(sc.pos, 4, sc.state === "RUIN" ? "#57534e" : flash === sc.id && Math.floor(s.time * 6) % 2 ? "#ef4444" : "#38bdf8");
  dot(s.map.core, 5, "#a78bfa");
  for (const u of s.units) {
    if (u.dead) continue;
    if (u.side === "ENEMY") dot(u.pos, u.isBoss ? 3.5 : u.isHero ? 2.5 : 1.5, u.isBoss ? "#ff3b3b" : "#f87171");
    else if (u.kind === "LORD") dot(u.pos, 3, "#fbbf24");
    else dot(u.pos, 1.4, "#86efac");
  }
  // 보이는 영역
  const halfW = VIEW_W / 2 / cam.zoom;
  const halfH = VIEW_H / 2 / cam.zoom;
  c.strokeStyle = "#fde68a";
  c.lineWidth = 1.5 / k;
  c.strokeRect(cam.x - halfW, cam.y - halfH, halfW * 2, halfH * 2);
}

export function minimapToWorld(s: BattleState, w: number, h: number, p: Vec2): Vec2 {
  const mw = s.map.def.width;
  const mh = s.map.def.height;
  const k = Math.min(w / mw, h / mh);
  const ox = (w - mw * k) / 2;
  const oy = (h - mh * k) / 2;
  return { x: (p.x - ox) / k, y: (p.y - oy) / k };
}

