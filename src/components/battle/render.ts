/**
 * 전투 캔버스 렌더러 (SPEC_V4 §4, §11)
 *
 * - 지형(바위 지면 · 통로 · 장식 · 입구)은 맵마다 한 번 오프스크린 캔버스에 그려 둔다.
 * - 매 프레임: 코어 · 보조 코어 · 함정 · 유닛(y 정렬) · 투사체 · 장판 · 이펙트 · 떠오르는 숫자.
 * - 화면 공간: 입구 해골(화면 밖이면 가장자리 화살표), 조준 원, 배치 미리보기.
 */

import { MONSTERS, TRAPS } from "@/data/balance";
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
import type { CardRef, Vec2 } from "@/types/game";

import { drawSprite, drawSpriteLit } from "../stage/sprites";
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

function hpBar(c: C, x: number, y: number, w: number, frac: number, color: string, zoom: number) {
  const h = Math.max(3, 4 / zoom);
  c.fillStyle = "rgba(0,0,0,0.75)";
  c.fillRect(x - w / 2 - 1 / zoom, y - 1 / zoom, w + 2 / zoom, h + 2 / zoom);
  c.fillStyle = color;
  c.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, frac)), h);
}

const TIER_ROMAN = ["", "Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ"];

/** 떠 있는 다면 수정 — 왼쪽 밝은 면 · 오른쪽 어두운 면 · 안쪽 빛 */
export function gem(c: C, x: number, y: number, h: number, w: number, hi: string, mid: string, lo: string, pulse: number) {
  const top = { x, y: y - h * 0.62 };
  const bot = { x, y: y + h * 0.38 };
  const l = { x: x - w, y: y - h * 0.1 };
  const r = { x: x + w, y: y - h * 0.1 };
  const cl = { x: x - w * 0.35, y: y - h * 0.18 };
  const cr = { x: x + w * 0.35, y: y - h * 0.18 };
  const face = (pts: { x: number; y: number }[], fill: string | CanvasGradient) => {
    c.beginPath();
    pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  };
  face([top, l, cl], hi);
  face([top, cl, cr], mid);
  face([top, cr, r], lo);
  face([l, bot, cl], mid);
  face([cl, bot, cr], lo);
  face([cr, bot, r], lo);
  // 안쪽 빛
  const g = c.createRadialGradient(x, y - h * 0.1, 0, x, y - h * 0.1, w * 1.1);
  g.addColorStop(0, `rgba(255,255,255,${0.35 + pulse * 0.35})`);
  g.addColorStop(1, "rgba(255,255,255,0)");
  face([top, r, bot, l], g);
  c.strokeStyle = "rgba(10,6,20,0.9)";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(top.x, top.y);
  c.lineTo(r.x, r.y);
  c.lineTo(bot.x, bot.y);
  c.lineTo(l.x, l.y);
  c.closePath();
  c.stroke();
  c.strokeStyle = "rgba(255,255,255,0.35)";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(l.x, l.y);
  c.lineTo(cl.x, cl.y);
  c.lineTo(cr.x, cr.y);
  c.lineTo(r.x, r.y);
  c.moveTo(cl.x, cl.y);
  c.lineTo(top.x, top.y);
  c.lineTo(cr.x, cr.y);
  c.stroke();
}

/** 돌 제단 */
export function dais(c: C, x: number, y: number, rx: number, ry: number, glow: string, t: number) {
  c.fillStyle = "rgba(0,0,0,0.5)";
  c.beginPath();
  c.ellipse(x + 4, y + ry * 0.9, rx * 1.1, ry * 1.1, 0, 0, Math.PI * 2);
  c.fill();
  // 옆면
  const side = c.createLinearGradient(x - rx, 0, x + rx, 0);
  side.addColorStop(0, "#4a4440");
  side.addColorStop(0.5, "#2c2724");
  side.addColorStop(1, "#1a1715");
  c.fillStyle = side;
  c.beginPath();
  c.ellipse(x, y + ry * 0.55, rx, ry, 0, 0, Math.PI);
  c.lineTo(x - rx, y);
  c.ellipse(x, y, rx, ry, 0, Math.PI, 0, true);
  c.closePath();
  c.fill();
  // 윗면
  const topg = c.createRadialGradient(x - rx * 0.3, y - ry * 0.3, 0, x, y, rx);
  topg.addColorStop(0, "#6b625a");
  topg.addColorStop(1, "#38322e");
  c.fillStyle = topg;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "rgba(10,8,8,0.9)";
  c.lineWidth = 2;
  c.stroke();
  // 도는 룬 고리
  c.save();
  c.strokeStyle = glow;
  c.lineWidth = 2.2;
  c.setLineDash([7, 5]);
  c.lineDashOffset = -t * 18;
  c.beginPath();
  c.ellipse(x, y, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
  c.stroke();
  c.restore();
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
  c.save();
  c.globalAlpha = 1 - k;
  switch (f.kind) {
    case "HIT": {
      // 타격 스파크: 중심 섬광 + 사방으로 튀는 선
      const y = f.pos.y - 6 - (f.lift ?? 0);
      const e = 1 - (1 - k) ** 2;
      c.globalAlpha = 1 - k * k;
      c.fillStyle = "#ffffff";
      c.beginPath();
      c.arc(f.pos.x, y, (f.r * 0.55) * (1 - k), 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = f.color;
      c.lineCap = "round";
      c.lineWidth = f.r > 12 ? 2.6 : 1.8;
      const n = f.r > 12 ? 7 : 5;
      const a0 = f.angle ?? 0;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const a = a0 + (i / n) * Math.PI * 2;
        const r0 = f.r * (0.3 + 0.7 * e);
        const r1 = r0 + f.r * 0.7 * (1 - k);
        c.moveTo(f.pos.x + Math.cos(a) * r0, y + Math.sin(a) * r0);
        c.lineTo(f.pos.x + Math.cos(a) * r1, y + Math.sin(a) * r1);
      }
      c.stroke();
      break;
    }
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
      if (f.sprite) drawCorpse(c, f, k);
      // 적 처치 + 처치 연출 외형 장착
      if (f.color === "#fef3c7" && ui.loadout?.death) {
        deathStyle(c, s.map.core, f, k, ui.loadout.death);
        break;
      }
      {
        // 파편 튐 (포물선) + 영혼 한 줄기
        const e = 1 - (1 - k) ** 2;
        const n = f.sprite ? 8 : 5;
        c.fillStyle = f.color;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + i * 0.7;
          const d = f.r * (0.6 + (i % 3) * 0.25) * e;
          const px = f.pos.x + Math.cos(a) * d;
          const py = f.pos.y - (f.lift ?? 0) - 6 + Math.sin(a) * d * 0.6 - Math.sin(k * Math.PI) * 10 + k * k * 8;
          const sz = (i % 2 ? 2 : 2.8) * (1 - k * 0.6);
          c.fillRect(px - sz / 2, py - sz / 2, sz, sz);
        }
        if (f.sprite) {
          c.globalAlpha = Math.max(0, 0.7 * (1 - k)) * Math.min(1, k * 4);
          c.fillStyle = "#e9d5ff";
          const gy = f.pos.y - (f.lift ?? 0) - 14 - e * 26;
          const gx = f.pos.x + Math.sin(k * 9) * 3;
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
    if (age < 0) continue;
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
function drawVignette(c: C) {
  const g = c.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.35, VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.62);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(1, "rgba(0,0,0,0.42)");
  c.fillStyle = g;
  c.fillRect(0, 0, VIEW_W, VIEW_H);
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
  c.imageSmoothingQuality = "high";
  c.drawImage(getTerrain(s.map).cv, 0, 0, s.map.def.width, s.map.def.height);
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
  c.drawImage(getTerrain(s.map).cv, 0, 0, mw, mh);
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

