/**
 * 벡터 실루엣 스프라이트 — 외부 이미지 없이 Canvas 2D 경로로 그린다.
 *
 * - 모든 스프라이트는 원점 중심, 단위 공간(반경 1 ≈ footprint x spriteScale)에서 그린 뒤 r 배 확대한다.
 * - 정면(아래) 기준 3/4 탑다운 치비 토큰. 좌우 방향은 flip 으로 뒤집는다.
 * - 함정은 "앞" 이 +x 방향 (벽 부착 시 통로 방향으로 회전), 터렛 머리는 aim 각도로 회전한다.
 */

/** 스프라이트 이름 — 몬스터 · 군주 · 함정 · 모험가 정의의 sprite 필드 */
export type SpriteId = string;

export interface SpriteOpts {
  t: number;
  /** 왼쪽을 바라봄 (좌우 반전) */
  flip?: boolean;
  /** 터렛 조준 각도 (라디안, 월드 기준) */
  aim?: number;
  /** 이 스프라이트가 그려지는 회전 (함정 판 회전) — aim 보정용 */
  baseRotation?: number;
  /** 매복(은신) 상태 */
  hidden?: boolean;
  /** 움직임 없는 기본 자세 (캐시 굽기용) */
  still?: boolean;
}

import { drawHQ } from "./spritesHQ";
import { SPRITE_FOOT, drawSpriteAura, drawSpriteImage, spriteImage, spritePose } from "./spriteImages";

type C = CanvasRenderingContext2D;

const INK = "#0d0a0c";

/* ------------------------------------------------------------------ */
/* 프리미티브 (단위 공간)                                                 */
/* ------------------------------------------------------------------ */

function fs(c: C, fill: string | CanvasGradient, stroke: string | null = INK) {
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.stroke();
  }
}

function circ(c: C, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
}

function ell(c: C, x: number, y: number, rx: number, ry: number, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

function poly(c: C, pts: number[]) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
}

function rrect(c: C, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function seg(c: C, x1: number, y1: number, x2: number, y2: number, color: string, w?: number) {
  c.save();
  if (w) c.lineWidth = w;
  c.strokeStyle = color;
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
  c.restore();
}

function glowDot(c: C, x: number, y: number, r: number, color: string) {
  c.save();
  c.shadowColor = color;
  c.shadowBlur = 4;
  circ(c, x, y, r);
  c.fillStyle = color;
  c.fill();
  c.restore();
}

function radial(c: C, x: number, y: number, r: number, inner: string, outer: string) {
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  return g;
}

/** 두 눈 */
function eyes(c: C, y: number, gap: number, r: number, color: string, glow = false) {
  for (const s of [-1, 1]) {
    if (glow) glowDot(c, s * gap, y, r, color);
    else {
      circ(c, s * gap, y, r);
      c.fillStyle = color;
      c.fill();
    }
  }
}

/* ------------------------------------------------------------------ */
/* 몬스터                                                               */
/* ------------------------------------------------------------------ */

function golem(c: C, body: string, dark: string, eye: string, variant: "mud" | "stone" | "iron") {
  // 어깨 바위
  for (const s of [-1, 1]) {
    circ(c, s * 0.68, -0.12, 0.36);
    fs(c, radial(c, s * 0.68, -0.12, 0.36, body, dark));
  }
  // 몸통
  poly(c, [-0.62, -0.35, 0.62, -0.35, 0.78, 0.55, 0.4, 0.9, -0.4, 0.9, -0.78, 0.55]);
  fs(c, radial(c, 0, 0.2, 0.9, body, dark));
  // 머리
  rrect(c, -0.32, -0.82, 0.64, 0.5, 0.14);
  fs(c, radial(c, 0, -0.6, 0.4, body, dark));
  eyes(c, -0.58, 0.13, 0.07, eye, true);
  if (variant === "mud") {
    c.fillStyle = dark;
    for (const [x, y, r] of [
      [-0.35, 0.35, 0.09],
      [0.25, 0.15, 0.07],
      [0.1, 0.6, 0.1],
    ]) {
      circ(c, x, y, r);
      c.fill();
    }
  } else if (variant === "stone") {
    seg(c, -0.2, -0.2, 0.05, 0.25, dark);
    seg(c, 0.05, 0.25, -0.1, 0.55, dark);
    seg(c, 0.3, 0.05, 0.45, 0.4, dark);
  } else {
    // 철판 + 리벳
    seg(c, -0.6, 0.15, 0.6, 0.15, dark);
    c.fillStyle = "#e5e7eb";
    for (const x of [-0.45, -0.15, 0.15, 0.45]) {
      circ(c, x, 0.02, 0.045);
      c.fill();
    }
    poly(c, [-0.2, 0.3, 0.2, 0.3, 0.12, 0.6, -0.12, 0.6]);
    fs(c, "#f97316", dark);
  }
}

function goblinoid(c: C, skin: string, dark: string, kind: "goblin" | "hob" | "troll", t: number) {
  const w = kind === "troll" ? 1.12 : kind === "hob" ? 1.05 : 1;
  // 몸 (어깨)
  ell(c, 0, 0.48, 0.62 * w, 0.42);
  fs(c, kind === "goblin" ? "#7c4a21" : kind === "hob" ? "#57534e" : "#4d7c0f");
  // 귀
  for (const s of [-1, 1]) {
    poly(c, [s * 0.42, -0.35, s * (kind === "troll" ? 0.85 : 1.08), -0.55, s * 0.5, -0.05]);
    fs(c, skin);
  }
  // 머리
  circ(c, 0, -0.18, 0.56 * w);
  fs(c, radial(c, 0, -0.18, 0.56 * w, skin, dark));
  eyes(c, -0.26, 0.2, 0.09, kind === "troll" ? "#fde047" : "#fef08a", true);
  // 입 / 송곳니
  if (kind === "troll") {
    for (const s of [-1, 1]) {
      poly(c, [s * 0.18, 0.02, s * 0.27, -0.18, s * 0.08, 0.02]);
      fs(c, "#fefce8");
    }
    // 머리털
    poly(c, [-0.2, -0.7, 0, -0.95, 0.2, -0.7]);
    fs(c, "#1a2e05");
  } else {
    seg(c, -0.16, 0.0, 0.16, 0.0, INK);
    poly(c, [-0.08, 0, -0.04, 0.08, 0, 0]);
    fs(c, "#fff", null);
  }
  if (kind === "hob") {
    // 투구 띠
    c.beginPath();
    c.arc(0, -0.18, 0.59, Math.PI * 1.08, Math.PI * 1.92);
    c.lineWidth *= 2.2;
    c.strokeStyle = "#a8a29e";
    c.stroke();
    c.lineWidth /= 2.2;
  }
  // 무기
  const sw = Math.sin(t * 4) * 0.08;
  if (kind === "troll") {
    // 몽둥이
    c.save();
    c.translate(0.72, 0.25);
    c.rotate(0.5 + sw);
    rrect(c, -0.08, -0.7, 0.16, 0.8, 0.07);
    fs(c, "#78350f");
    circ(c, 0, -0.68, 0.17);
    fs(c, "#92400e");
    c.restore();
  } else {
    c.save();
    c.translate(0.66, 0.3);
    c.rotate(-0.4 + sw);
    poly(c, [-0.05, 0, 0.05, 0, 0.03, -0.55, 0, -0.65, -0.03, -0.55]);
    fs(c, "#e5e7eb");
    seg(c, -0.13, 0, 0.13, 0, "#78350f");
    c.restore();
  }
}

function skull(c: C, y: number, r: number, eye: string, glow: boolean) {
  circ(c, 0, y, r);
  fs(c, radial(c, 0, y, r, "#fafaf9", "#a8a29e"));
  rrect(c, -r * 0.5, y + r * 0.6, r, r * 0.42, r * 0.12);
  fs(c, "#d6d3d1");
  for (const s of [-1, 1]) {
    ell(c, s * r * 0.38, y + r * 0.05, r * 0.22, r * 0.26);
    c.fillStyle = "#1c1917";
    c.fill();
    if (glow) glowDot(c, s * r * 0.38, y + r * 0.08, r * 0.09, eye);
  }
  poly(c, [0, y + r * 0.32, -r * 0.08, y + r * 0.48, r * 0.08, y + r * 0.48]);
  c.fillStyle = "#1c1917";
  c.fill();
}

function skeleton(c: C, kind: "warrior" | "mage" | "lich", t: number) {
  // 갈비뼈 몸
  if (kind === "warrior") {
    ell(c, 0, 0.45, 0.42, 0.36);
    fs(c, "#d6d3d1");
    for (let i = 0; i < 3; i++) seg(c, -0.3, 0.3 + i * 0.12, 0.3, 0.3 + i * 0.12, "#57534e");
  } else {
    // 로브
    poly(c, [-0.5, 0.1, 0.5, 0.1, 0.75, 0.95, -0.75, 0.95]);
    fs(c, kind === "lich" ? radial(c, 0, 0.5, 0.9, "#7e22ce", "#3b0764") : radial(c, 0, 0.5, 0.9, "#4338ca", "#1e1b4b"));
  }
  if (kind === "mage") {
    // 후드
    circ(c, 0, -0.28, 0.62);
    fs(c, "#312e81");
  }
  skull(c, -0.28, 0.48, kind === "lich" ? "#4ade80" : "#60a5fa", kind !== "warrior");
  if (kind === "lich") {
    // 왕관
    poly(c, [-0.4, -0.62, -0.42, -0.95, -0.2, -0.75, 0, -1.02, 0.2, -0.75, 0.42, -0.95, 0.4, -0.62]);
    fs(c, "#facc15");
    glowDot(c, 0, -0.8, 0.06, "#4ade80");
  }
  if (kind === "warrior") {
    // 방패 + 검
    circ(c, -0.62, 0.38, 0.3);
    fs(c, radial(c, -0.62, 0.38, 0.3, "#a16207", "#713f12"));
    circ(c, -0.62, 0.38, 0.08);
    fs(c, "#d6d3d1", null);
    c.save();
    c.translate(0.6, 0.4);
    c.rotate(-0.3 + Math.sin(t * 4) * 0.1);
    poly(c, [-0.05, 0, 0.05, 0, 0.04, -0.7, 0, -0.8, -0.04, -0.7]);
    fs(c, "#e7e5e4");
    seg(c, -0.15, 0, 0.15, 0, "#78716c");
    c.restore();
  } else {
    // 지팡이 + 구슬
    seg(c, 0.68, 0.9, 0.68, -0.5, "#78350f", 0.1);
    const pulse = 0.12 + Math.sin(t * 5) * 0.025;
    glowDot(c, 0.68, -0.56, pulse, kind === "lich" ? "#4ade80" : "#60a5fa");
  }
}

function spider(c: C, body: string, dark: string, mark: string | null, t: number, giant = false) {
  const wig = Math.sin(t * 12) * 0.06;
  // 다리 8개
  c.save();
  c.lineWidth *= giant ? 2.4 : 2;
  c.strokeStyle = dark;
  c.lineCap = "round";
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const by = -0.3 + i * 0.16;
      const ky = -0.6 + i * 0.38 + (i % 2 ? wig : -wig);
      c.beginPath();
      c.moveTo(s * 0.2, by);
      c.lineTo(s * 0.7, ky - 0.18);
      c.lineTo(s * 1.0, ky + 0.2);
      c.stroke();
    }
  }
  c.restore();
  // 복부
  ell(c, 0, 0.38, 0.5, 0.56);
  fs(c, radial(c, 0, 0.38, 0.56, body, dark));
  if (mark) {
    poly(c, [0, 0.12, 0.13, 0.36, 0, 0.6, -0.13, 0.36]);
    fs(c, mark, null);
  }
  // 두흉부
  circ(c, 0, -0.32, 0.34);
  fs(c, radial(c, 0, -0.32, 0.34, body, dark));
  // 눈 (4개)
  for (const [x, y, r] of [
    [-0.13, -0.42, 0.065],
    [0.13, -0.42, 0.065],
    [-0.06, -0.3, 0.045],
    [0.06, -0.3, 0.045],
  ])
    glowDot(c, x, y, r, "#ef4444");
  // 송곳니
  for (const s of [-1, 1]) {
    poly(c, [s * 0.05, -0.08, s * 0.12, -0.08, s * 0.07, 0.06]);
    fs(c, "#e7e5e4", null);
  }
}

function wings(c: C, color: string, dark: string, span: number, flap: number, membrane = true) {
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.25, -0.15);
    c.lineTo(s * span, -0.55 - flap);
    c.quadraticCurveTo(s * (span - 0.15), 0.05, s * (span - 0.05), 0.3 - flap * 0.3);
    if (membrane) {
      c.quadraticCurveTo(s * (span - 0.3), 0.05, s * (span * 0.62), 0.3);
      c.quadraticCurveTo(s * (span * 0.5), 0.05, s * (span * 0.35), 0.28);
    }
    c.lineTo(s * 0.2, 0.15);
    c.closePath();
    fs(c, radial(c, s * span * 0.6, -0.1, span * 0.6, color, dark));
  }
}

function bat(c: C, kind: "bat" | "vamp" | "gargoyle", t: number) {
  const flap = Math.sin(t * (kind === "gargoyle" ? 8 : 14)) * 0.22;
  const col = kind === "bat" ? "#57534e" : kind === "vamp" ? "#7f1d1d" : "#71717a";
  const dark = kind === "bat" ? "#1c1917" : kind === "vamp" ? "#350a0a" : "#27272a";
  wings(c, col, dark, kind === "gargoyle" ? 1.15 : 1.08, flap);
  // 몸
  ell(c, 0, 0.12, 0.3, 0.42);
  fs(c, radial(c, 0, 0.1, 0.42, col, dark));
  // 머리 + 귀/뿔
  for (const s of [-1, 1]) {
    poly(c, kind === "gargoyle" ? [s * 0.12, -0.4, s * 0.36, -0.82, s * 0.28, -0.32] : [s * 0.1, -0.38, s * 0.26, -0.72, s * 0.28, -0.3]);
    fs(c, kind === "gargoyle" ? "#d6d3d1" : col);
  }
  circ(c, 0, -0.3, 0.26);
  fs(c, radial(c, 0, -0.3, 0.26, col, dark));
  eyes(c, -0.33, 0.1, 0.055, kind === "gargoyle" ? "#fbbf24" : "#f87171", true);
  if (kind !== "gargoyle") {
    for (const s of [-1, 1]) {
      poly(c, [s * 0.03, -0.2, s * 0.09, -0.2, s * 0.06, -0.1]);
      fs(c, "#fff", null);
    }
  }
}

function dullahan(c: C, t: number) {
  // 망토
  poly(c, [-0.5, -0.3, 0.5, -0.3, 0.8, 0.95, -0.8, 0.95]);
  fs(c, radial(c, 0, 0.3, 1, "#3f3f46", "#09090b"));
  // 갑주
  rrect(c, -0.48, -0.42, 0.96, 0.95, 0.22);
  fs(c, radial(c, 0, 0, 0.8, "#94a3b8", "#334155"));
  seg(c, 0, -0.35, 0, 0.45, "#1e293b");
  for (const s of [-1, 1]) {
    circ(c, s * 0.52, -0.3, 0.24);
    fs(c, radial(c, s * 0.52, -0.3, 0.24, "#cbd5e1", "#475569"));
  }
  // 목 없는 자리의 영혼 불꽃
  const fl = Math.sin(t * 10) * 0.06;
  poly(c, [-0.18, -0.42, 0, -0.95 - fl, 0.18, -0.42]);
  c.save();
  c.shadowColor = "#a855f7";
  c.shadowBlur = 6;
  fs(c, "#c084fc", null);
  poly(c, [-0.09, -0.42, 0, -0.75 + fl, 0.09, -0.42]);
  fs(c, "#f5d0fe", null);
  c.restore();
  // 대검
  c.save();
  c.translate(0.72, 0.5);
  c.rotate(-0.5);
  poly(c, [-0.08, 0, 0.08, 0, 0.06, -1.05, 0, -1.2, -0.06, -1.05]);
  fs(c, "#e2e8f0");
  seg(c, -0.2, 0, 0.2, 0, "#7c3aed", 0.09);
  c.restore();
}

function vampire(c: C, t: number) {
  const sway = Math.sin(t * 3) * 0.05;
  // 망토
  poly(c, [-0.35, -0.4, 0.35, -0.4, 0.95 + sway, 0.85, 0.4, 0.7, 0, 0.95, -0.4, 0.7, -0.95 - sway, 0.85]);
  fs(c, radial(c, 0, 0.3, 1, "#991b1b", "#1c0505"));
  // 깃
  for (const s of [-1, 1]) {
    poly(c, [s * 0.12, -0.18, s * 0.5, -0.62, s * 0.42, -0.08]);
    fs(c, "#450a0a");
  }
  // 몸
  ell(c, 0, 0.25, 0.3, 0.42);
  fs(c, "#18181b");
  // 얼굴
  circ(c, 0, -0.32, 0.3);
  fs(c, radial(c, 0, -0.32, 0.3, "#f5f5f4", "#a8a29e"));
  // 머리카락 (V 이마선)
  c.beginPath();
  c.moveTo(-0.3, -0.34);
  c.arc(0, -0.32, 0.31, Math.PI, Math.PI * 2);
  c.lineTo(0.3, -0.34);
  c.lineTo(0, -0.42);
  c.closePath();
  fs(c, "#0a0a0a");
  eyes(c, -0.3, 0.11, 0.05, "#ef4444", true);
  for (const s of [-1, 1]) {
    poly(c, [s * 0.03, -0.18, s * 0.08, -0.18, s * 0.055, -0.1]);
    fs(c, "#fff", null);
  }
}

function balrog(c: C, t: number) {
  const fl = Math.sin(t * 9) * 0.08;
  // 화염 날개
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.25, -0.2);
    c.quadraticCurveTo(s * 0.9, -1.0 - fl, s * 1.2, -0.4);
    c.quadraticCurveTo(s * 0.95, -0.2, s * 1.1, 0.15 + fl);
    c.quadraticCurveTo(s * 0.7, 0.05, s * 0.25, 0.25);
    c.closePath();
    const g = c.createLinearGradient(0, -1, s * 1.1, 0.3);
    g.addColorStop(0, "#fef08a");
    g.addColorStop(0.5, "#f97316");
    g.addColorStop(1, "#7f1d1d");
    c.save();
    c.shadowColor = "#f97316";
    c.shadowBlur = 6;
    fs(c, g, "#450a0a");
    c.restore();
  }
  // 몸
  poly(c, [-0.45, -0.3, 0.45, -0.3, 0.55, 0.6, 0.2, 0.92, -0.2, 0.92, -0.55, 0.6]);
  fs(c, radial(c, 0, 0.2, 0.9, "#57534e", "#0c0a09"));
  // 용암 균열
  seg(c, -0.2, -0.1, 0.05, 0.3, "#fb923c");
  seg(c, 0.05, 0.3, -0.05, 0.6, "#fb923c");
  seg(c, 0.25, 0.0, 0.32, 0.35, "#fb923c");
  // 머리 + 뿔
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.18, -0.6);
    c.quadraticCurveTo(s * 0.55, -0.75, s * 0.48, -1.05);
    c.quadraticCurveTo(s * 0.4, -0.78, s * 0.08, -0.72);
    c.closePath();
    fs(c, "#d6d3d1");
  }
  circ(c, 0, -0.52, 0.27);
  fs(c, radial(c, 0, -0.52, 0.27, "#44403c", "#0c0a09"));
  eyes(c, -0.54, 0.1, 0.06, "#fde047", true);
}

/* ------------------------------------------------------------------ */
/* 아군 보스                                                            */
/* ------------------------------------------------------------------ */

function fenrir(c: C, t: number) {
  // 꼬리
  c.beginPath();
  c.moveTo(0.2, 0.6);
  c.quadraticCurveTo(0.95, 0.9 + Math.sin(t * 6) * 0.08, 0.9, 0.3);
  c.quadraticCurveTo(0.6, 0.6, 0.15, 0.4);
  c.closePath();
  fs(c, "#cbd5e1");
  // 몸
  ell(c, 0, 0.35, 0.55, 0.55);
  fs(c, radial(c, 0, 0.3, 0.6, "#e2e8f0", "#64748b"));
  // 귀
  for (const s of [-1, 1]) {
    poly(c, [s * 0.15, -0.6, s * 0.48, -1.0, s * 0.5, -0.45]);
    fs(c, "#94a3b8");
    poly(c, [s * 0.24, -0.6, s * 0.44, -0.86, s * 0.44, -0.52]);
    fs(c, "#1e293b", null);
  }
  // 머리
  poly(c, [-0.5, -0.55, 0.5, -0.55, 0.42, -0.05, 0.16, 0.25, -0.16, 0.25, -0.42, -0.05]);
  fs(c, radial(c, 0, -0.3, 0.6, "#f8fafc", "#94a3b8"));
  // 주둥이
  poly(c, [-0.14, -0.05, 0.14, -0.05, 0.08, 0.22, -0.08, 0.22]);
  fs(c, "#e2e8f0");
  circ(c, 0, 0.2, 0.06);
  fs(c, INK, null);
  eyes(c, -0.28, 0.2, 0.065, "#38bdf8", true);
  // 서리 갈기
  for (let i = -2; i <= 2; i++) {
    poly(c, [i * 0.16 - 0.06, -0.5, i * 0.16, -0.68 - (i === 0 ? 0.08 : 0), i * 0.16 + 0.06, -0.5]);
    fs(c, "#bae6fd", null);
  }
}

function chimera(c: C, t: number) {
  // 뱀 꼬리
  c.save();
  c.lineWidth *= 3.5;
  c.strokeStyle = "#4d7c0f";
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(0.3, 0.6);
  c.bezierCurveTo(0.9, 0.9, 1.0, 0.2 + Math.sin(t * 5) * 0.1, 0.8, -0.1);
  c.stroke();
  c.restore();
  circ(c, 0.8, -0.14, 0.12);
  fs(c, "#65a30d");
  // 몸
  ell(c, 0, 0.4, 0.6, 0.5);
  fs(c, radial(c, 0, 0.4, 0.6, "#fbbf24", "#92400e"));
  // 갈기
  c.beginPath();
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = i % 2 ? 0.72 : 0.56;
    const x = Math.cos(a) * rr;
    const y = -0.25 + Math.sin(a) * rr;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
  fs(c, radial(c, 0, -0.25, 0.72, "#ea580c", "#7c2d12"));
  // 사자 얼굴
  circ(c, 0, -0.22, 0.4);
  fs(c, radial(c, 0, -0.22, 0.4, "#fde68a", "#d97706"));
  // 염소 뿔
  c.beginPath();
  c.moveTo(-0.25, -0.55);
  c.quadraticCurveTo(-0.7, -0.95, -0.4, -1.0);
  c.quadraticCurveTo(-0.45, -0.8, -0.12, -0.58);
  c.closePath();
  fs(c, "#e7e5e4");
  eyes(c, -0.28, 0.15, 0.06, "#a3e635", true);
  poly(c, [-0.08, -0.1, 0.08, -0.1, 0, 0.0]);
  fs(c, "#7c2d12", null);
  seg(c, -0.14, 0.04, 0.14, 0.04, "#7c2d12");
}

function colossus(c: C, t: number) {
  // 다리 받침
  for (const s of [-1, 1]) {
    rrect(c, s * 0.55 - 0.18, 0.4, 0.36, 0.5, 0.06);
    fs(c, "#475569");
  }
  // 육각 몸체
  const hex: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    hex.push(Math.cos(a) * 0.85, Math.sin(a) * 0.78);
  }
  poly(c, hex);
  fs(c, radial(c, 0, 0, 0.9, "#94a3b8", "#1e293b"));
  // 룬 링
  c.save();
  c.strokeStyle = "rgba(125,211,252,0.85)";
  c.setLineDash([0.12, 0.08]);
  c.lineDashOffset = -t * 0.6;
  circ(c, 0, 0, 0.55);
  c.stroke();
  c.restore();
  // 코어 눈
  const p = 0.2 + Math.sin(t * 4) * 0.03;
  circ(c, 0, 0, 0.32);
  fs(c, "#0f172a");
  glowDot(c, 0, 0, p, "#7dd3fc");
  circ(c, 0, 0, p * 0.4);
  c.fillStyle = "#f0f9ff";
  c.fill();
  // 어깨 포신
  for (const s of [-1, 1]) {
    rrect(c, s * 0.8 - 0.14, -0.62, 0.28, 0.5, 0.06);
    fs(c, "#64748b");
    glowDot(c, s * 0.8, -0.58, 0.06, "#7dd3fc");
  }
}

function worldtree(c: C, t: number) {
  // 뿌리
  c.save();
  c.lineWidth *= 3;
  c.strokeStyle = "#3b2414";
  c.lineCap = "round";
  for (const [x, y] of [
    [-0.9, 0.85],
    [-0.45, 0.98],
    [0.45, 0.98],
    [0.9, 0.85],
  ]) {
    c.beginPath();
    c.moveTo(0, 0.45);
    c.quadraticCurveTo(x * 0.5, 0.55, x, y);
    c.stroke();
  }
  c.restore();
  // 줄기
  poly(c, [-0.2, 0.6, 0.2, 0.6, 0.15, -0.1, -0.15, -0.1]);
  fs(c, "#57361e");
  // 수관 (타락한 보라 잎)
  const sway = Math.sin(t * 1.5) * 0.03;
  for (const [x, y, r] of [
    [-0.5, -0.35, 0.42],
    [0.5, -0.35, 0.42],
    [0, -0.62, 0.5],
    [-0.2, -0.15, 0.4],
    [0.25, -0.12, 0.38],
  ]) {
    circ(c, x + sway, y, r);
    fs(c, radial(c, x, y, r, "#a855f7", "#3b0764"));
  }
  // 독 열매
  for (const [x, y] of [
    [-0.45, -0.3],
    [0.35, -0.5],
    [0.1, -0.15],
    [-0.1, -0.7],
  ])
    glowDot(c, x + sway, y, 0.07, "#a3e635");
}

function dragon(c: C, t: number) {
  const flap = Math.sin(t * 5) * 0.18;
  // 꼬리
  c.beginPath();
  c.moveTo(-0.15, 0.6);
  c.quadraticCurveTo(0.2, 1.15, 0.65, 0.95);
  c.lineTo(0.75, 1.05);
  c.lineTo(0.7, 0.85);
  c.quadraticCurveTo(0.25, 0.9, 0.15, 0.55);
  c.closePath();
  fs(c, "#991b1b");
  wings(c, "#dc2626", "#450a0a", 1.25, flap);
  // 몸
  ell(c, 0, 0.25, 0.42, 0.55);
  fs(c, radial(c, 0, 0.2, 0.6, "#ef4444", "#7f1d1d"));
  // 배 비늘
  ell(c, 0, 0.32, 0.2, 0.38);
  fs(c, "#fcd34d", null);
  // 목 + 머리
  poly(c, [-0.16, -0.25, 0.16, -0.25, 0.22, -0.7, -0.22, -0.7]);
  fs(c, "#b91c1c");
  for (const s of [-1, 1]) {
    poly(c, [s * 0.12, -0.82, s * 0.32, -1.08, s * 0.24, -0.76]);
    fs(c, "#fef3c7");
  }
  poly(c, [-0.24, -0.86, 0.24, -0.86, 0.15, -0.5, -0.15, -0.5]);
  fs(c, radial(c, 0, -0.7, 0.3, "#f87171", "#991b1b"));
  eyes(c, -0.75, 0.1, 0.045, "#fde047", true);
  // 등 가시
  for (let i = 0; i < 3; i++) {
    poly(c, [-0.06, -0.1 + i * 0.25, 0, -0.22 + i * 0.25, 0.06, -0.1 + i * 0.25]);
    fs(c, "#fef3c7", null);
  }
}

/* ------------------------------------------------------------------ */
/* 함정 (앞 = +x)                                                        */
/* ------------------------------------------------------------------ */

function turretBase(c: C, color: string) {
  const oct: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    oct.push(Math.cos(a) * 0.8, Math.sin(a) * 0.8);
  }
  poly(c, oct);
  fs(c, radial(c, 0, 0, 0.8, "#78716c", "#292524"));
  circ(c, 0, 0, 0.5);
  fs(c, "#1c1917", color);
}

function withAim(c: C, o: SpriteOpts, draw: () => void) {
  c.save();
  if (o.aim !== undefined) c.rotate(o.aim - (o.baseRotation ?? 0));
  draw();
  c.restore();
}

function arrowTurret(c: C, o: SpriteOpts) {
  turretBase(c, "#f59e0b");
  withAim(c, o, () => {
    // 석궁
    c.beginPath();
    c.arc(0.15, 0, 0.62, -1.1, 1.1);
    c.save();
    c.lineWidth *= 2.4;
    c.strokeStyle = "#92400e";
    c.stroke();
    c.restore();
    seg(c, 0.15 + Math.cos(1.1) * 0.62, -Math.sin(1.1) * 0.62, 0.15 + Math.cos(1.1) * 0.62, Math.sin(1.1) * 0.62, "#e7e5e4");
    rrect(c, -0.35, -0.1, 1.05, 0.2, 0.05);
    fs(c, "#a16207");
    poly(c, [0.7, -0.12, 0.95, 0, 0.7, 0.12]);
    fs(c, "#e5e7eb");
  });
}

function flameTurret(c: C, o: SpriteOpts) {
  turretBase(c, "#f97316");
  withAim(c, o, () => {
    rrect(c, -0.2, -0.18, 1.0, 0.36, 0.08);
    fs(c, radial(c, 0.3, 0, 0.6, "#a8a29e", "#44403c"));
    rrect(c, 0.7, -0.24, 0.18, 0.48, 0.05);
    fs(c, "#292524");
    const fl = 0.08 + Math.sin(o.t * 14) * 0.03;
    glowDot(c, 0.92, 0, fl + 0.06, "#fb923c");
    // 연료통
    circ(c, -0.25, 0, 0.26);
    fs(c, "#b91c1c");
  });
}

function mine(c: C, t: number) {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    poly(c, [Math.cos(a - 0.2) * 0.55, Math.sin(a - 0.2) * 0.55, Math.cos(a) * 0.95, Math.sin(a) * 0.95, Math.cos(a + 0.2) * 0.55, Math.sin(a + 0.2) * 0.55]);
    fs(c, "#57534e");
  }
  circ(c, 0, 0, 0.62);
  fs(c, radial(c, 0, 0, 0.62, "#57534e", "#0c0a09"));
  circ(c, 0, 0, 0.32);
  fs(c, "#292524", "#78716c");
  const on = Math.sin(t * 6) > 0;
  glowDot(c, 0, 0, 0.14, on ? "#ef4444" : "#7f1d1d");
}

function spikeFloor(c: C) {
  rrect(c, -0.85, -0.85, 1.7, 1.7, 0.18);
  fs(c, radial(c, 0, 0, 1.1, "#57534e", "#1c1917"));
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const x = i * 0.5;
      const y = j * 0.5;
      poly(c, [x - 0.16, y + 0.14, x, y - 0.2, x + 0.16, y + 0.14]);
      const g = c.createLinearGradient(x, y - 0.2, x, y + 0.14);
      g.addColorStop(0, "#f5f5f4");
      g.addColorStop(1, "#78716c");
      fs(c, g);
    }
  }
}

function poisonGas(c: C, t: number) {
  // 깡통
  rrect(c, -0.55, -0.7, 1.1, 1.4, 0.3);
  fs(c, radial(c, 0, 0, 0.9, "#84cc16", "#365314"));
  seg(c, -0.55, -0.25, 0.55, -0.25, "#1a2e05");
  seg(c, -0.55, 0.3, 0.55, 0.3, "#1a2e05");
  // 해골 표식
  circ(c, 0, 0.02, 0.2);
  fs(c, "#ecfccb", null);
  eyes(c, 0.0, 0.08, 0.045, "#1a2e05");
  // 밸브
  rrect(c, -0.12, -0.92, 0.24, 0.26, 0.05);
  fs(c, "#a8a29e");
  // 새어 나오는 가스
  const k = (t * 0.8) % 1;
  c.save();
  c.globalAlpha *= 0.6 * (1 - k);
  circ(c, 0.15 + k * 0.3, -0.95 - k * 0.4, 0.12 + k * 0.15);
  c.fillStyle = "#bef264";
  c.fill();
  c.restore();
}

function lightningTrap(c: C, t: number) {
  circ(c, 0, 0, 0.78);
  fs(c, radial(c, 0, 0, 0.78, "#52525b", "#18181b"));
  // 코일
  c.save();
  c.strokeStyle = "#ca8a04";
  for (let i = 0; i < 3; i++) {
    circ(c, 0, 0, 0.3 + i * 0.14);
    c.stroke();
  }
  c.restore();
  // 번개 표식
  poly(c, [0.08, -0.55, -0.22, 0.05, -0.02, 0.05, -0.1, 0.55, 0.24, -0.08, 0.03, -0.08]);
  c.save();
  c.shadowColor = "#fde047";
  c.shadowBlur = 5 + Math.sin(t * 20) * 2;
  fs(c, "#fde047", "#713f12");
  c.restore();
}

function crusherWall(c: C) {
  // 벽 쪽 석판 (앞 = +x 로 튀어나옴)
  rrect(c, -0.75, -0.9, 1.3, 1.8, 0.12);
  fs(c, radial(c, -0.1, 0, 1.0, "#a8a29e", "#44403c"));
  seg(c, -0.75, -0.3, 0.55, -0.3, "#292524");
  seg(c, -0.75, 0.3, 0.55, 0.3, "#292524");
  // 앞면 이빨
  for (let i = 0; i < 4; i++) {
    const y = -0.7 + i * 0.47;
    poly(c, [0.55, y - 0.18, 0.85, y, 0.55, y + 0.18]);
    fs(c, "#e7e5e4");
  }
  // 경고 화살표
  poly(c, [-0.45, -0.15, -0.1, -0.15, -0.1, -0.32, 0.25, 0, -0.1, 0.32, -0.1, 0.15, -0.45, 0.15]);
  fs(c, "#f97316", null);
}

/* ------------------------------------------------------------------ */
/* 모험가 (적)                                                          */
/* ------------------------------------------------------------------ */

/** 사람형 공통 몸 + 얼굴 */
function humanBody(c: C, robe: string, robeDark: string, longRobe: boolean) {
  if (longRobe) poly(c, [-0.42, -0.05, 0.42, -0.05, 0.62, 0.92, -0.62, 0.92]);
  else {
    c.beginPath();
    c.ellipse(0, 0.45, 0.52, 0.46, 0, 0, Math.PI * 2);
  }
  fs(c, radial(c, 0, 0.4, 0.8, robe, robeDark));
}

function face(c: C, y: number, r: number) {
  circ(c, 0, y, r);
  fs(c, radial(c, 0, y, r, "#fde5c7", "#c89a72"));
  eyes(c, y + r * 0.05, r * 0.38, r * 0.12, INK);
}

function knight(c: C, t: number) {
  humanBody(c, "#94a3b8", "#334155", false);
  // 헬름
  circ(c, 0, -0.3, 0.48);
  fs(c, radial(c, 0, -0.3, 0.48, "#e2e8f0", "#475569"));
  rrect(c, -0.32, -0.36, 0.64, 0.12, 0.04);
  fs(c, "#0f172a", null);
  // 깃털
  poly(c, [-0.06, -0.72, 0.06, -0.72, 0.18, -1.0, -0.02, -0.92]);
  fs(c, "#dc2626");
  // 방패
  poly(c, [-0.88, 0.05, -0.38, 0.05, -0.4, 0.55, -0.63, 0.8, -0.86, 0.55]);
  fs(c, radial(c, -0.63, 0.35, 0.5, "#ef4444", "#7f1d1d"));
  seg(c, -0.63, 0.12, -0.63, 0.65, "#fde68a");
  // 검
  c.save();
  c.translate(0.62, 0.45);
  c.rotate(-0.25 + Math.sin(t * 4) * 0.08);
  poly(c, [-0.05, 0, 0.05, 0, 0.04, -0.68, 0, -0.78, -0.04, -0.68]);
  fs(c, "#f1f5f9");
  seg(c, -0.15, 0, 0.15, 0, "#a16207");
  c.restore();
}

function archer(c: C, kind: "archer" | "ranger") {
  const cloak = kind === "archer" ? "#15803d" : "#14532d";
  humanBody(c, cloak, kind === "archer" ? "#052e16" : "#020f07", false);
  // 후드
  circ(c, 0, -0.3, 0.5);
  fs(c, radial(c, 0, -0.3, 0.5, kind === "archer" ? "#22c55e" : "#166534", "#052e16"));
  face(c, -0.22, 0.3);
  poly(c, [-0.35, -0.55, 0, -0.95, 0.35, -0.55]);
  fs(c, kind === "archer" ? "#16a34a" : "#14532d");
  // 활
  c.beginPath();
  c.arc(0.35, 0.3, 0.55, -1.2, 1.2);
  c.save();
  c.lineWidth *= 2.2;
  c.strokeStyle = "#a16207";
  c.stroke();
  c.restore();
  seg(c, 0.35 + Math.cos(1.2) * 0.55, 0.3 - Math.sin(1.2) * 0.55, 0.35 + Math.cos(1.2) * 0.55, 0.3 + Math.sin(1.2) * 0.55, "#e7e5e4");
  if (kind === "ranger") {
    // 화살통 (2발)
    for (const dx of [-0.08, 0.08]) {
      seg(c, -0.55 + dx, 0.5, -0.45 + dx, -0.15, "#d6d3d1");
      poly(c, [-0.47 + dx, -0.12, -0.44 + dx, -0.25, -0.41 + dx, -0.12]);
      fs(c, "#ef4444", null);
    }
    // 망토 브로치
    glowDot(c, 0, 0.15, 0.07, "#fbbf24");
  }
}

function caster(c: C, kind: "mage" | "archmage", t: number) {
  const robe = kind === "mage" ? "#1d4ed8" : "#7e22ce";
  const dark = kind === "mage" ? "#172554" : "#3b0764";
  humanBody(c, robe, dark, true);
  face(c, -0.2, 0.3);
  // 고깔모자 (챙 + 꼭대기)
  ell(c, 0, -0.38, 0.58, 0.2);
  fs(c, robe);
  poly(c, [-0.3, -0.42, 0.3, -0.42, 0.18, -0.9, 0.38, -1.05, 0.05, -0.98]);
  fs(c, radial(c, 0, -0.7, 0.5, robe, dark));
  if (kind === "archmage") {
    glowDot(c, 0.04, -0.66, 0.07, "#fde047");
  }
  // 지팡이
  seg(c, -0.62, 0.9, -0.62, -0.35, "#78350f", 0.1);
  const p = 0.12 + Math.sin(t * 5) * 0.025;
  glowDot(c, -0.62, -0.42, p, kind === "mage" ? "#93c5fd" : "#e879f9");
}

function healer(c: C, kind: "healer" | "saint", t: number) {
  humanBody(c, "#f5f5f4", "#a8a29e", true);
  if (kind === "saint") {
    // 후광
    c.save();
    c.shadowColor = "#fde047";
    c.shadowBlur = 6;
    ell(c, 0, -0.78, 0.36, 0.11);
    c.strokeStyle = "#fde047";
    c.lineWidth *= 2;
    c.stroke();
    c.restore();
  }
  // 두건
  circ(c, 0, -0.28, 0.46);
  fs(c, kind === "saint" ? radial(c, 0, -0.28, 0.46, "#fefce8", "#fde68a") : radial(c, 0, -0.28, 0.46, "#ffffff", "#d6d3d1"));
  face(c, -0.2, 0.28);
  // 십자
  const cx = 0;
  const cy = 0.45;
  rrect(c, cx - 0.07, cy - 0.22, 0.14, 0.44, 0.03);
  fs(c, kind === "saint" ? "#eab308" : "#22c55e", null);
  rrect(c, cx - 0.2, cy - 0.08, 0.4, 0.14, 0.03);
  fs(c, kind === "saint" ? "#eab308" : "#22c55e", null);
  if (kind === "saint") {
    const k = (t * 0.9) % 1;
    c.save();
    c.globalAlpha *= 0.7 * (1 - k);
    for (const s of [-1, 1]) glowDot(c, s * (0.55 + k * 0.1), 0.2 - k * 0.6, 0.05, "#fef08a");
    c.restore();
  }
}

function paladin(c: C) {
  // 망토
  poly(c, [-0.4, -0.1, 0.4, -0.1, 0.7, 0.92, -0.7, 0.92]);
  fs(c, "#f5f5f4");
  humanBody(c, "#fbbf24", "#92400e", false);
  // 황금 헬름
  circ(c, 0, -0.32, 0.46);
  fs(c, radial(c, 0, -0.32, 0.46, "#fef3c7", "#b45309"));
  rrect(c, -0.06, -0.62, 0.12, 0.5, 0.03);
  fs(c, "#78350f", null);
  rrect(c, -0.3, -0.38, 0.6, 0.1, 0.03);
  fs(c, "#78350f", null);
  // 탑 실드
  rrect(c, -0.95, -0.1, 0.55, 0.95, 0.12);
  fs(c, radial(c, -0.68, 0.35, 0.6, "#f8fafc", "#94a3b8"));
  rrect(c, -0.71, 0.0, 0.06, 0.7, 0.02);
  fs(c, "#eab308", null);
  rrect(c, -0.88, 0.2, 0.4, 0.07, 0.02);
  fs(c, "#eab308", null);
  // 메이스
  seg(c, 0.62, 0.7, 0.62, 0.0, "#78350f", 0.09);
  circ(c, 0.62, -0.05, 0.15);
  fs(c, "#e5e7eb");
}


/* ------------------------------------------------------------------ */
/* v4 신규 모험가                                                        */
/* ------------------------------------------------------------------ */

function headSkin(c: C, y = -0.32, r = 0.4, skin = "#f2c9a0") {
  circ(c, 0, y, r);
  fs(c, radial(c, 0, y, r, "#fde7cf", skin));
  eyes(c, y + 0.04, 0.14, 0.05, INK);
}

function recruit(c: C, t: number) {
  humanBody(c, "#a3a380", "#4d4d33", false);
  headSkin(c);
  // 가죽 모자
  ell(c, 0, -0.55, 0.42, 0.18);
  fs(c, "#78350f");
  // 창
  c.save();
  c.translate(0.6, 0.5);
  c.rotate(-0.15 + Math.sin(t * 5) * 0.05);
  seg(c, 0, 0.2, 0, -0.95, "#92400e", 0.08);
  poly(c, [-0.08, -0.9, 0.08, -0.9, 0, -1.15]);
  fs(c, "#e5e7eb");
  c.restore();
}

function thief(c: C, t: number) {
  humanBody(c, "#3f3f46", "#09090b", false);
  // 두건
  circ(c, 0, -0.32, 0.46);
  fs(c, radial(c, 0, -0.32, 0.46, "#52525b", "#18181b"));
  rrect(c, -0.3, -0.4, 0.6, 0.14, 0.05);
  fs(c, "#f2c9a0", null);
  eyes(c, -0.33, 0.13, 0.05, "#fde047", true);
  // 단검 두 자루
  for (const sx of [-1, 1]) {
    c.save();
    c.translate(sx * 0.55, 0.45);
    c.rotate(sx * (0.5 + Math.sin(t * 7 + sx) * 0.15));
    poly(c, [-0.04, 0, 0.04, 0, 0, -0.45]);
    fs(c, "#e5e7eb");
    c.restore();
  }
  // 금화 주머니
  circ(c, 0.25, 0.75, 0.16);
  fs(c, "#ca8a04");
}

function treasureCart(c: C, t: number) {
  // 바퀴
  for (const sx of [-1, 1]) {
    circ(c, sx * 0.55, 0.62, 0.26);
    fs(c, "#3f2a16");
    c.save();
    c.translate(sx * 0.55, 0.62);
    c.rotate(t * 8);
    poly(c, [-0.2, -0.03, 0.2, -0.03, 0.2, 0.03, -0.2, 0.03]);
    fs(c, "#a16207", null);
    c.restore();
  }
  // 수레 몸통
  rrect(c, -0.8, -0.05, 1.6, 0.62, 0.1);
  fs(c, "#7c4a1e");
  rrect(c, -0.8, 0.12, 1.6, 0.1, 0.03);
  fs(c, "#facc15", null);
  // 금화 더미
  ell(c, 0, -0.12, 0.62, 0.3);
  fs(c, radial(c, -0.1, -0.25, 0.6, "#fde047", "#ca8a04"));
  for (const [x, y] of [[-0.3, -0.25], [0.15, -0.32], [0.4, -0.15]] as const) {
    circ(c, x, y + Math.sin(t * 5 + x * 9) * 0.02, 0.1);
    fs(c, "#fef08a");
  }
}

function hunter(c: C, t: number) {
  humanBody(c, "#57412b", "#1c1309", false);
  // 깃털 달린 넓은 모자
  ell(c, 0, -0.62, 0.62, 0.14);
  fs(c, "#292017");
  circ(c, 0, -0.32, 0.4);
  fs(c, radial(c, 0, -0.32, 0.4, "#fde7cf", "#d6a77a"));
  rrect(c, -0.3, -0.42, 0.6, 0.12, 0.04);
  fs(c, "#7f1d1d", null);
  eyes(c, -0.3, 0.13, 0.05, "#fca5a5", true);
  poly(c, [0.3, -0.7, 0.62, -1.05, 0.42, -0.66]);
  fs(c, "#dc2626");
  // 사슬 올가미
  c.save();
  c.translate(0.62, 0.35);
  c.rotate(Math.sin(t * 6) * 0.35);
  seg(c, 0, 0, 0.35, -0.5, "#a8a29e", 0.06);
  circ(c, 0.38, -0.56, 0.12);
  fs(c, "#d6d3d1");
  c.restore();
  // 현상금 쪽지
  rrect(c, -0.6, 0.25, 0.3, 0.36, 0.04);
  fs(c, "#fef3c7", "#78350f");
}

function shieldbearer(c: C) {
  humanBody(c, "#64748b", "#1e293b", false);
  circ(c, 0, -0.32, 0.46);
  fs(c, radial(c, 0, -0.32, 0.46, "#cbd5e1", "#334155"));
  rrect(c, -0.3, -0.36, 0.6, 0.1, 0.03);
  fs(c, "#0f172a", null);
  // 거대한 방패 (정면)
  rrect(c, -0.78, -0.05, 1.56, 1.0, 0.18);
  fs(c, radial(c, 0, 0.4, 0.9, "#94a3b8", "#334155"));
  rrect(c, -0.06, 0.0, 0.12, 0.9, 0.03);
  fs(c, "#eab308", null);
  for (const [x, y] of [[-0.55, 0.15], [0.55, 0.15], [-0.55, 0.78], [0.55, 0.78]]) {
    circ(c, x, y, 0.06);
    fs(c, "#e2e8f0", null);
  }
}

function griffin(c: C, t: number) {
  const flap = Math.sin(t * 9) * 0.35;
  // 날개
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    c.rotate(-flap * 0.6);
    poly(c, [0.2, -0.1, 1.15, -0.65, 1.25, -0.2, 1.05, 0.15, 0.7, 0.25, 0.25, 0.3]);
    fs(c, radial(c, 0.7, -0.1, 0.8, "#fde68a", "#a16207"));
    c.restore();
  }
  // 몸통 (사자)
  ell(c, 0, 0.35, 0.45, 0.5);
  fs(c, radial(c, 0, 0.35, 0.6, "#fbbf24", "#92400e"));
  // 독수리 머리
  circ(c, 0, -0.3, 0.36);
  fs(c, radial(c, 0, -0.3, 0.36, "#ffffff", "#cbd5e1"));
  poly(c, [-0.1, -0.2, 0.1, -0.2, 0, 0.05]);
  fs(c, "#f59e0b");
  eyes(c, -0.36, 0.13, 0.05, INK);
  // 기수
  circ(c, 0, 0.2, 0.2);
  fs(c, "#3b82f6");
}

function sapper(c: C, t: number) {
  humanBody(c, "#78716c", "#292524", false);
  headSkin(c, -0.32, 0.4, "#d6a77a");
  // 고글
  for (const s of [-1, 1]) {
    circ(c, s * 0.15, -0.3, 0.1);
    fs(c, "#38bdf8");
  }
  seg(c, -0.4, -0.3, 0.4, -0.3, "#422006", 0.06);
  // 폭탄
  circ(c, 0.55, 0.45, 0.25);
  fs(c, radial(c, 0.55, 0.45, 0.25, "#52525b", "#09090b"));
  glowDot(c, 0.66, 0.2, 0.07 + Math.abs(Math.sin(t * 12)) * 0.04, "#f97316");
  // 곡괭이
  seg(c, -0.6, 0.8, -0.5, 0.0, "#92400e", 0.08);
  poly(c, [-0.85, 0.05, -0.15, -0.12, -0.5, 0.05]);
  fs(c, "#a1a1aa");
}

function berserker(c: C, t: number) {
  humanBody(c, "#b45309", "#451a03", false);
  headSkin(c, -0.32, 0.42, "#e0a070");
  // 뿔 투구
  ell(c, 0, -0.55, 0.45, 0.2);
  fs(c, "#57534e");
  for (const s of [-1, 1]) {
    poly(c, [s * 0.35, -0.6, s * 0.7, -0.95, s * 0.48, -0.55]);
    fs(c, "#f5f5f4");
  }
  // 수염
  poly(c, [-0.25, -0.15, 0.25, -0.15, 0, 0.15]);
  fs(c, "#c2410c");
  // 쌍도끼
  for (const s of [-1, 1]) {
    c.save();
    c.translate(s * 0.62, 0.45);
    c.rotate(s * (0.3 + Math.sin(t * 8) * 0.2));
    seg(c, 0, 0.2, 0, -0.6, "#78350f", 0.08);
    poly(c, [0, -0.6, s * 0.35, -0.75, s * 0.35, -0.35, 0, -0.42]);
    fs(c, "#d4d4d8");
    c.restore();
  }
}

/** 보스: 기본 모험가 위에 왕관 · 오라 */
function bossAura(c: C, color: string, t: number) {
  c.save();
  c.globalAlpha = 0.35 + Math.sin(t * 3) * 0.1;
  circ(c, 0, 0.1, 1.1);
  const g = c.createRadialGradient(0, 0.1, 0.2, 0, 0.1, 1.1);
  g.addColorStop(0, color);
  g.addColorStop(1, "transparent");
  c.fillStyle = g;
  c.fill();
  c.restore();
}

function crown(c: C, y = -0.78) {
  poly(c, [-0.3, y + 0.12, -0.3, y - 0.08, -0.15, y + 0.02, 0, y - 0.14, 0.15, y + 0.02, 0.3, y - 0.08, 0.3, y + 0.12]);
  fs(c, "#facc15");
  glowDot(c, 0, y - 0.02, 0.05, "#ef4444");
}

/* ------------------------------------------------------------------ */
/* 진입점                                                               */
/* ------------------------------------------------------------------ */

/** 스프라이트 그리기 — (0,0) 중심, 반경 r */
export function drawSprite(ctx: C, id: SpriteId, r: number, o: SpriteOpts) {
  const t = o.t;
  ctx.save();
  ctx.scale(r, r);
  if (o.flip) ctx.scale(-1, 1);
  ctx.lineWidth = Math.max(0.06, 1.15 / r);
  ctx.lineJoin = "round";
  // 고퀄 그림: 크게 그릴 때 외곽선이 너무 두꺼워지지 않게 (≈1~2.2px)
  const hqLw = ctx.lineWidth;
  ctx.lineWidth = Math.max(Math.min(0.06, 2.2 / r), 1.0 / r);
  const im = spriteImage(id);
  if (im) {
    drawSpriteImage(ctx, id, im, t, o.still);
    ctx.restore();
    return;
  }
  if (drawHQ(ctx, id, t)) {
    ctx.restore();
    return;
  }
  ctx.lineWidth = hqLw;
  switch (id) {
    case "mud-golem":
      golem(ctx, "#a16207", "#422006", "#fde047", "mud");
      break;
    case "stone-golem":
      golem(ctx, "#a8a29e", "#3f3f46", "#38bdf8", "stone");
      break;
    case "iron-golem":
      golem(ctx, "#cbd5e1", "#334155", "#f97316", "iron");
      break;
    case "goblin":
      goblinoid(ctx, "#84cc16", "#365314", "goblin", t);
      break;
    case "hobgoblin":
      goblinoid(ctx, "#ea8a3c", "#7c2d12", "hob", t);
      break;
    case "troll":
      goblinoid(ctx, "#65a30d", "#1a2e05", "troll", t);
      break;
    case "recruit":
      recruit(ctx, t);
      break;
    case "thief":
      thief(ctx, t);
      break;
    case "hunter":
      hunter(ctx, t);
      break;
    case "treasure-cart":
      treasureCart(ctx, t);
      break;
    case "shieldbearer":
      shieldbearer(ctx);
      break;
    case "griffin":
      griffin(ctx, t);
      break;
    case "sapper":
      sapper(ctx, t);
      break;
    case "berserker":
      berserker(ctx, t);
      break;
    case "priest":
      healer(ctx, "healer", t);
      break;
    case "boss-grom":
      bossAura(ctx, "#ef4444", t);
      berserker(ctx, t);
      crown(ctx, -0.95);
      break;
    case "boss-sylva":
      bossAura(ctx, "#22c55e", t);
      archer(ctx, "ranger");
      crown(ctx);
      break;
    case "boss-orvin":
      bossAura(ctx, "#a855f7", t);
      caster(ctx, "archmage", t);
      crown(ctx, -0.95);
      break;
    case "boss-elia":
      bossAura(ctx, "#fde047", t);
      healer(ctx, "saint", t);
      crown(ctx, -0.9);
      break;
    case "boss-leon":
      bossAura(ctx, "#f8fafc", t);
      paladin(ctx);
      crown(ctx, -0.85);
      break;
    case "skeleton":
      skeleton(ctx, "warrior", t);
      break;
    case "skeleton-mage":
      skeleton(ctx, "mage", t);
      break;
    case "lich":
      skeleton(ctx, "lich", t);
      break;
    case "spider":
      spider(ctx, "#57534e", "#1c1917", null, t);
      break;
    case "venom-spider":
      spider(ctx, "#4d7c0f", "#1a2e05", "#a3e635", t);
      break;
    case "giant-spider":
      spider(ctx, "#27272a", "#09090b", "#dc2626", t, true);
      break;
    case "bat":
      bat(ctx, "bat", t);
      break;
    case "vampire-bat":
      bat(ctx, "vamp", t);
      break;
    case "gargoyle":
      bat(ctx, "gargoyle", t);
      break;
    case "dullahan":
      dullahan(ctx, t);
      break;
    case "vampire":
      vampire(ctx, t);
      break;
    case "balrog":
      balrog(ctx, t);
      break;
    case "fenrir":
      fenrir(ctx, t);
      break;
    case "chimera":
      chimera(ctx, t);
      break;
    case "arcane-colossus":
      colossus(ctx, t);
      break;
    case "corrupted-worldtree":
      worldtree(ctx, t);
      break;
    case "dragon":
      dragon(ctx, t);
      break;
    case "arrow-turret":
      arrowTurret(ctx, o);
      break;
    case "flame-turret":
      flameTurret(ctx, o);
      break;
    case "mine":
      mine(ctx, t);
      break;
    case "spike-floor":
      spikeFloor(ctx);
      break;
    case "poison-gas":
      poisonGas(ctx, t);
      break;
    case "lightning-trap":
      lightningTrap(ctx, t);
      break;
    case "crusher-wall":
      crusherWall(ctx);
      break;
    case "fire-tripwire":
      // 선분 자체는 drawEntity 가 그린다 — 앵커만
      circ(ctx, 0, 0, 0.6);
      fs(ctx, "#2a1a10", "#f97316");
      break;
    case "knight":
      knight(ctx, t);
      break;
    case "archer":
      archer(ctx, "archer");
      break;
    case "ranger":
      archer(ctx, "ranger");
      break;
    case "mage":
      caster(ctx, "mage", t);
      break;
    case "archmage":
      caster(ctx, "archmage", t);
      break;
    case "healer":
      healer(ctx, "healer", t);
      break;
    case "saint":
      healer(ctx, "saint", t);
      break;
    case "paladin":
      paladin(ctx);
      break;
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 입체 음영 (v5 그래픽)                                                  */
/* 스프라이트를 작은 캔버스에 그린 뒤, 모양 안에만 왼쪽 위 빛 · 오른쪽 아래 그늘을 */
/* 덧칠해 평면 실루엣에 부피감을 준다. 피격 시 하얗게 번쩍인다.              */
/* ------------------------------------------------------------------ */

let rimCv: HTMLCanvasElement | null = null;

/** 실루엣 가장자리만 뽑아 색을 입힌다 (모양을 비켜 겹친 뒤 빼기) */
function rimLight(s: C, side: number) {
  if (!scratch) return;
  if (!rimCv) rimCv = document.createElement("canvas");
  if (rimCv.width < side || rimCv.height < side) {
    rimCv.width = rimCv.height = Math.max(side, 160);
  }
  const m = rimCv.getContext("2d")!;
  const o = Math.min(3.2, Math.max(1.2, side * 0.012));
  const band = (dx: number, dy: number, color: string) => {
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = "copy";
    m.drawImage(scratch!, 0, 0, side, side, 0, 0, side, side);
    m.globalCompositeOperation = "destination-out";
    m.drawImage(scratch!, 0, 0, side, side, dx, dy, side, side);
    m.globalCompositeOperation = "source-in";
    m.fillStyle = color;
    m.fillRect(0, 0, side, side);
    s.globalCompositeOperation = "source-atop";
    s.drawImage(rimCv!, 0, 0, side, side, 0, 0, side, side);
  };
  band(-o, -o, "rgba(167,139,250,0.5)");
  band(o, o, "rgba(255,240,200,0.3)");
}

let scratch: HTMLCanvasElement | null = null;
let scratchMask: HTMLCanvasElement | null = null;
const EXT = 1.9;

/**
 * @param tint 실루엣 덧칠 (반투명 색을 모양 위에 깐다)
 * @param recolor 외형 색조 — 명암은 두고 색상 · 채도만 바꾼다 (ctx.filter 없이, Safari 호환)
 */
/** 외곽선 두께 (오프스크린 한 변 대비) · 색 */
const OUTLINE_FRAC = 0.015;
const OUTLINE_INK = "#1a0e05";
let scratchSil: HTMLCanvasElement | null = null;
let scratchOut: HTMLCanvasElement | null = null;

/*
 * (성능) 그림 스프라이트는 모양이 변하지 않으므로 조명 · 림 라이트 · 외곽선까지 입힌 결과를
 * 크기 단계별로 한 번만 구워 두고 재사용한다. 예전엔 유닛마다 매 프레임 20번 가까이
 * 큰 캔버스를 겹쳐 그려 폰에서 전투가 버벅였다. 숨쉬기 · 둥실 · 오라 · 피격 번쩍임은 그릴 때 따로 입힌다.
 */
type LitBake = { cv: HTMLCanvasElement; side: number; white?: HTMLCanvasElement };
const LIT_CACHE = new Map<string, LitBake>();
const LIT_MAX = 180;
const LIT_STEP = Math.log(1.12);

function litBucket(side: number, cap: number): number {
  return Math.min(cap, Math.ceil(Math.exp(Math.ceil(Math.log(side) / LIT_STEP) * LIT_STEP)));
}

function drawCachedLit(ctx: C, id: SpriteId, im: HTMLImageElement, r: number, o: SpriteOpts, side: number, cap: number, flash: number, recolor?: string) {
  const bs = litBucket(side, cap);
  const key = `${id}|${recolor ?? ""}|${o.flip ? 1 : 0}|${bs}`;
  const half = r * EXT;
  let e = LIT_CACHE.get(key);
  if (e) {
    LIT_CACHE.delete(key);
    LIT_CACHE.set(key, e);
  } else {
    const cv = document.createElement("canvas");
    cv.width = cv.height = bs;
    const b = cv.getContext("2d")!;
    b.setTransform(bs / (2 * half), 0, 0, bs / (2 * half), bs / 2, bs / 2);
    drawSpriteLit(b, id, r, { t: 0, flip: o.flip, still: true }, 0, undefined, recolor);
    e = { cv, side: bs };
    LIT_CACHE.set(key, e);
    if (LIT_CACHE.size > LIT_MAX) {
      const old = LIT_CACHE.keys().next().value;
      if (old !== undefined) LIT_CACHE.delete(old);
    }
  }
  ctx.save();
  ctx.scale(r, r);
  drawSpriteAura(ctx, id, o.t);
  ctx.restore();
  const { bob, breathe } = spritePose(id, o.t);
  ctx.save();
  ctx.translate(0, (SPRITE_FOOT + bob) * r);
  ctx.scale(1 - breathe * 0.5, 1 + breathe);
  ctx.translate(0, -SPRITE_FOOT * r);
  ctx.drawImage(e.cv, 0, 0, e.side, e.side, -half, -half, half * 2, half * 2);
  if (flash > 0) {
    if (!e.white) {
      const w = document.createElement("canvas");
      w.width = w.height = e.side;
      const wc = w.getContext("2d")!;
      wc.drawImage(e.cv, 0, 0);
      wc.globalCompositeOperation = "source-in";
      wc.fillStyle = "rgb(255,236,230)";
      wc.fillRect(0, 0, e.side, e.side);
      e.white = w;
    }
    ctx.globalAlpha *= Math.min(1, flash);
    ctx.drawImage(e.white, 0, 0, e.side, e.side, -half, -half, half * 2, half * 2);
  }
  ctx.restore();
  void im;
}

export function drawSpriteLit(ctx: C, id: SpriteId, r: number, o: SpriteOpts, flash = 0, tint?: string, recolor?: string) {
  const m = ctx.getTransform();
  const px = Math.hypot(m.a, m.b);
  const cap = tint !== undefined || r > 40 ? 640 : 384;
  const side = Math.min(cap, Math.ceil(r * EXT * 2 * px));
  if (side < 14 || typeof document === "undefined") {
    drawSprite(ctx, id, r, o);
    return;
  }
  if (!o.still && tint === undefined) {
    const im = spriteImage(id);
    if (im) {
      drawCachedLit(ctx, id, im, r, o, side, cap, flash, recolor);
      return;
    }
  }
  if (!scratch) scratch = document.createElement("canvas");
  // 캔버스 기본 크기는 300x150 — 높이까지 확인하지 않으면 아래쪽(다리)이 잘린다
  if (scratch.width < side || scratch.height < side) {
    scratch.width = Math.max(side, 160);
    scratch.height = scratch.width;
  }
  const s = scratch.getContext("2d")!;
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.globalCompositeOperation = "source-over";
  s.clearRect(0, 0, side + 2, side + 2);
  const sc = side / (r * EXT * 2);
  s.setTransform(sc, 0, 0, sc, side / 2, side / 2);
  drawSprite(s, id, r, o);
  s.setTransform(1, 0, 0, 1, 0, 0);
  if (recolor) {
    if (!scratchMask) scratchMask = document.createElement("canvas");
    if (scratchMask.width < scratch.width || scratchMask.height < scratch.height) {
      scratchMask.width = scratch.width;
      scratchMask.height = scratch.height;
    }
    const mk = scratchMask.getContext("2d")!;
    mk.setTransform(1, 0, 0, 1, 0, 0);
    mk.globalCompositeOperation = "copy";
    mk.drawImage(scratch, 0, 0, side, side, 0, 0, side, side);
    s.globalCompositeOperation = "color";
    s.globalAlpha = 0.9;
    s.fillStyle = recolor;
    s.fillRect(0, 0, side, side);
    s.globalAlpha = 1;
    s.globalCompositeOperation = "destination-in";
    s.drawImage(scratchMask, 0, 0, side, side, 0, 0, side, side);
  }
  s.globalCompositeOperation = "source-atop";
  // (v7) 스튜디오 조명: 왼쪽 위 키 라이트 + 아래쪽 앰비언트 오클루전
  const g = s.createRadialGradient(side * 0.34, side * 0.26, 0, side * 0.34, side * 0.26, side * 0.62);
  g.addColorStop(0, "rgba(255,244,214,0.30)");
  g.addColorStop(0.5, "rgba(255,240,210,0.06)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  s.fillStyle = g;
  s.fillRect(0, 0, side, side);
  const ao = s.createLinearGradient(0, side * 0.45, 0, side * 0.82);
  ao.addColorStop(0, "rgba(14,6,30,0)");
  ao.addColorStop(1, "rgba(14,6,30,0.42)");
  s.fillStyle = ao;
  s.fillRect(0, 0, side, side);
  // 림 라이트: 오른쪽 아래 가장자리에 차가운 마력빛, 왼쪽 위 가장자리에 따뜻한 빛
  if (side >= 40) rimLight(s, side);
  if (flash > 0) {
    s.fillStyle = `rgba(255,236,230,${flash})`;
    s.fillRect(0, 0, side, side);
  }
  if (tint) {
    s.fillStyle = tint;
    s.fillRect(0, 0, side, side);
  }
  s.globalCompositeOperation = "source-over";
  const half = r * EXT;
  // (v8) 굵은 외곽선 — 실루엣을 사방으로 찍어 테두리를 두껍게 (채색 SD 일러스트 느낌)
  const d = side * OUTLINE_FRAC;
  if (d >= 0.8) {
    if (!scratchSil) scratchSil = document.createElement("canvas");
    if (!scratchOut) scratchOut = document.createElement("canvas");
    for (const cv of [scratchSil, scratchOut]) {
      if (cv.width < scratch.width || cv.height < scratch.height) {
        cv.width = scratch.width;
        cv.height = scratch.height;
      }
    }
    const sl = scratchSil.getContext("2d")!;
    sl.setTransform(1, 0, 0, 1, 0, 0);
    sl.globalCompositeOperation = "copy";
    sl.drawImage(scratch, 0, 0, side, side, 0, 0, side, side);
    sl.globalCompositeOperation = "source-in";
    sl.fillStyle = OUTLINE_INK;
    sl.fillRect(0, 0, side, side);
    sl.globalCompositeOperation = "source-over";
    const out = scratchOut.getContext("2d")!;
    out.setTransform(1, 0, 0, 1, 0, 0);
    out.globalCompositeOperation = "source-over";
    out.clearRect(0, 0, side + 2, side + 2);
    const n = d > 2.5 ? 12 : 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      out.drawImage(scratchSil, 0, 0, side, side, Math.cos(a) * d, Math.sin(a) * d, side, side);
    }
    out.drawImage(scratch, 0, 0, side, side, 0, 0, side, side);
    ctx.drawImage(scratchOut, 0, 0, side, side, -half, -half, half * 2, half * 2);
    return;
  }
  ctx.drawImage(scratch, 0, 0, side, side, -half, -half, half * 2, half * 2);
}
