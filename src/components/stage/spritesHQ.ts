/**
 * 고퀄 스프라이트 (v6 그래픽) — 몬스터 · 군주 · 주요 모험가를 다시 그린 버전.
 * 단위 공간 (반지름 ≈ 1, 아래가 +y, 오른쪽을 바라봄). drawSprite 가 먼저 여기를 찾고, 없으면 옛 그림을 쓴다.
 * 원칙: 잉크 외곽선 + 3톤 음영(밝은 면 · 기본 · 그늘) + 하이라이트 점 + 재질 디테일(비늘 · 털 · 금속 리벳 · 천 주름).
 */

type C = CanvasRenderingContext2D;

const INK = "#120c10";

/* ------------------------------------------------------------------ */
/* 프리미티브                                                            */
/* ------------------------------------------------------------------ */

function fill(c: C, f: string | CanvasGradient, stroke: string | null = INK) {
  c.fillStyle = f;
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

/** 3톤 구형 음영 — 왼쪽 위가 밝다 */
function rad(c: C, x: number, y: number, r: number, hi: string, mid: string, lo: string) {
  const g = c.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.04, x, y, r * 1.05);
  g.addColorStop(0, hi);
  g.addColorStop(0.45, mid);
  g.addColorStop(1, lo);
  return g;
}

function lin(c: C, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [k, col] of stops) g.addColorStop(k, col);
  return g;
}

/** 반짝이는 하이라이트 */
function spec(c: C, x: number, y: number, rx: number, ry: number, a = 0.75, rot = -0.5) {
  c.save();
  ell(c, x, y, rx, ry, rot);
  c.fillStyle = `rgba(255,255,255,${a})`;
  c.fill();
  c.restore();
}

/** 외곽선 있는 굵은 선 (팔 · 다리 · 꼬리 · 무기 자루) */
function limb(c: C, pts: number[], w: number, color: string, cap: CanvasLineCap = "round") {
  c.save();
  c.lineCap = cap;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  const lw = c.lineWidth;
  c.lineWidth = w + lw * 2;
  c.strokeStyle = INK;
  c.stroke();
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
  c.restore();
}

/** 외곽선 있는 곡선 (꼬리 · 뿌리) — 2차 곡선 */
function curve(c: C, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w: number, color: string) {
  c.save();
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(cx, cy, x1, y1);
  const lw = c.lineWidth;
  c.lineWidth = w + lw * 2;
  c.strokeStyle = INK;
  c.stroke();
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
  c.restore();
}

function glow(c: C, x: number, y: number, r: number, color: string, core = "#ffffff") {
  c.save();
  c.globalCompositeOperation = "lighter";
  const g = c.createRadialGradient(x, y, 0, x, y, r * 2.6);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  circ(c, x, y, r * 2.6);
  c.fill();
  c.restore();
  circ(c, x, y, r);
  c.fillStyle = color;
  c.fill();
  circ(c, x - r * 0.25, y - r * 0.25, r * 0.45);
  c.fillStyle = core;
  c.fill();
}

/** 만화풍 눈 (흰자 + 동공 + 반짝임) */
function cartoonEye(c: C, x: number, y: number, r: number, iris: string, look = 0.25) {
  ell(c, x, y, r, r * 1.12);
  fill(c, "#fffdf7");
  circ(c, x + r * look, y + r * 0.08, r * 0.62);
  c.fillStyle = iris;
  c.fill();
  circ(c, x + r * look, y + r * 0.08, r * 0.32);
  c.fillStyle = INK;
  c.fill();
  circ(c, x + r * (look - 0.28), y - r * 0.3, r * 0.22);
  c.fillStyle = "#fff";
  c.fill();
}

/** 빛나는 몬스터 눈 */
function evilEye(c: C, x: number, y: number, r: number, color: string, slant = 0.25) {
  c.save();
  c.translate(x, y);
  c.rotate(slant);
  ell(c, 0, 0, r * 1.25, r * 0.8);
  fill(c, "#1b0b0b", null);
  c.restore();
  glow(c, x, y, r * 0.62, color, "#fffbe6");
}

/** 바닥에 닿는 발 */
function foot(c: C, x: number, y: number, w: number, color: string) {
  ell(c, x, y, w, w * 0.55);
  fill(c, color);
}

/* ------------------------------------------------------------------ */
/* 몬스터                                                               */
/* ------------------------------------------------------------------ */

function goblin(c: C, t: number) {
  const bob = Math.abs(Math.sin(t * 6)) * 0.03;
  c.translate(0, -bob);
  // 다리
  limb(c, [-0.18, 0.55, -0.22, 0.86], 0.15, "#4d7c0f");
  limb(c, [0.16, 0.55, 0.22, 0.86], 0.15, "#4d7c0f");
  foot(c, -0.26, 0.9, 0.13, "#3f2a14");
  foot(c, 0.26, 0.9, 0.13, "#3f2a14");
  // 누더기 조끼 몸통
  poly(c, [-0.36, 0.05, 0.36, 0.05, 0.44, 0.62, 0.2, 0.7, 0, 0.6, -0.2, 0.7, -0.44, 0.62]);
  fill(c, rad(c, 0, 0.3, 0.55, "#b07a45", "#7c4a21", "#3f2410"));
  limb(c, [-0.3, 0.42, 0.32, 0.42], 0.06, "#3f2410", "butt");
  circ(c, 0.08, 0.42, 0.05);
  fill(c, "#d4a017");
  // 왼팔
  limb(c, [-0.36, 0.14, -0.55, 0.42], 0.13, "#65a30d");
  circ(c, -0.56, 0.46, 0.08);
  fill(c, "#84cc16");
  // 귀 (큰 뾰족 귀)
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.32, -0.38);
    c.quadraticCurveTo(s * 0.78, -0.62, s * 1.05, -0.52 + Math.sin(t * 3 + s) * 0.03);
    c.quadraticCurveTo(s * 0.72, -0.28, s * 0.36, -0.12);
    c.closePath();
    fill(c, rad(c, s * 0.6, -0.42, 0.45, "#bef264", "#84cc16", "#3f6212"));
    c.beginPath();
    c.moveTo(s * 0.4, -0.32);
    c.quadraticCurveTo(s * 0.72, -0.5, s * 0.92, -0.5);
    c.quadraticCurveTo(s * 0.68, -0.34, s * 0.42, -0.2);
    c.closePath();
    c.fillStyle = "rgba(190,24,93,0.35)";
    c.fill();
  }
  // 머리
  ell(c, 0, -0.26, 0.42, 0.38);
  fill(c, rad(c, 0, -0.26, 0.46, "#d9f99d", "#84cc16", "#3f6212"));
  // 매부리코
  c.beginPath();
  c.moveTo(0.03, -0.24);
  c.quadraticCurveTo(0.24, -0.17, 0.13, -0.08);
  c.quadraticCurveTo(0.06, -0.09, 0.01, -0.14);
  c.closePath();
  fill(c, "#65a30d");
  // 눈
  evilEye(c, -0.14, -0.34, 0.085, "#fde047", 0.3);
  evilEye(c, 0.16, -0.36, 0.085, "#fde047", -0.3);
  // 이빨 미소
  c.beginPath();
  c.moveTo(-0.2, -0.04);
  c.quadraticCurveTo(0.02, 0.06, 0.24, -0.06);
  c.strokeStyle = INK;
  c.stroke();
  poly(c, [-0.1, -0.01, -0.06, 0.07, -0.02, 0.01]);
  fill(c, "#fffbeb", null);
  poly(c, [0.1, -0.01, 0.13, 0.06, 0.16, -0.02]);
  fill(c, "#fffbeb", null);
  spec(c, -0.18, -0.48, 0.1, 0.05, 0.45);
  // 단검 (오른손)
  const sw = Math.sin(t * 4) * 0.12;
  c.save();
  c.translate(0.5, 0.36);
  c.rotate(-0.55 + sw);
  poly(c, [-0.045, 0, 0.045, 0, 0.035, -0.5, 0, -0.62, -0.035, -0.5]);
  fill(c, lin(c, -0.05, 0, 0.05, 0, [[0, "#f8fafc"], [0.5, "#cbd5e1"], [1, "#64748b"]]));
  limb(c, [-0.12, 0, 0.12, 0], 0.05, "#78350f", "butt");
  limb(c, [0, 0.02, 0, 0.16], 0.06, "#451a03", "butt");
  c.restore();
  circ(c, 0.5, 0.38, 0.08);
  fill(c, "#84cc16");
}

function troll(c: C, t: number) {
  const sw = Math.sin(t * 3) * 0.1;
  // 다리
  limb(c, [-0.28, 0.5, -0.32, 0.85], 0.24, "#3f6212");
  limb(c, [0.26, 0.5, 0.3, 0.85], 0.24, "#3f6212");
  foot(c, -0.36, 0.9, 0.18, "#365314");
  foot(c, 0.36, 0.9, 0.18, "#365314");
  // 큰 배
  ell(c, 0, 0.28, 0.62, 0.52);
  fill(c, rad(c, 0, 0.25, 0.65, "#a3e635", "#65a30d", "#1a2e05"));
  ell(c, 0.02, 0.38, 0.36, 0.3);
  fill(c, rad(c, 0, 0.36, 0.38, "#ecfccb", "#bef264", "#65a30d"), null);
  // 허리 가죽
  rrect(c, -0.6, 0.48, 1.2, 0.16, 0.06);
  fill(c, lin(c, 0, 0.48, 0, 0.64, [[0, "#92400e"], [1, "#451a03"]]));
  for (const x of [-0.4, -0.1, 0.2, 0.45]) {
    poly(c, [x - 0.06, 0.62, x + 0.06, 0.62, x, 0.78]);
    fill(c, "#78350f");
  }
  // 왼팔 (늘어진)
  limb(c, [-0.55, 0.0, -0.78, 0.45], 0.2, "#4d7c0f");
  circ(c, -0.8, 0.52, 0.13);
  fill(c, rad(c, -0.8, 0.52, 0.13, "#bef264", "#65a30d", "#365314"));
  // 머리 (작고 앞으로 나온)
  ell(c, 0.05, -0.38, 0.34, 0.3);
  fill(c, rad(c, 0.05, -0.38, 0.36, "#bef264", "#65a30d", "#1a2e05"));
  // 이마 혹
  ell(c, 0.02, -0.56, 0.2, 0.08);
  fill(c, "#4d7c0f");
  // 털 (모히칸)
  for (let i = 0; i < 4; i++) {
    poly(c, [-0.12 + i * 0.08, -0.62, -0.06 + i * 0.08, -0.86 - (i % 2) * 0.06, 0.0 + i * 0.08, -0.62]);
    fill(c, "#1a2e05");
  }
  evilEye(c, -0.06, -0.42, 0.07, "#fde047", 0.4);
  evilEye(c, 0.17, -0.42, 0.07, "#fde047", -0.4);
  // 아래턱 송곳니
  ell(c, 0.06, -0.2, 0.22, 0.1);
  fill(c, "#4d7c0f");
  for (const s of [-1, 1]) {
    poly(c, [0.06 + s * 0.12, -0.2, 0.06 + s * 0.17, -0.38, 0.06 + s * 0.06, -0.22]);
    fill(c, "#fefce8");
  }
  // 오른팔 + 몽둥이
  c.save();
  c.translate(0.58, 0.05);
  c.rotate(0.35 + sw);
  limb(c, [0, 0, 0.12, 0.35], 0.2, "#4d7c0f");
  c.translate(0.14, 0.38);
  c.rotate(-0.15);
  c.beginPath();
  c.moveTo(-0.07, 0.08);
  c.lineTo(0.07, 0.08);
  c.lineTo(0.17, -0.7);
  c.quadraticCurveTo(0, -0.88, -0.17, -0.7);
  c.closePath();
  fill(c, lin(c, -0.17, 0, 0.17, 0, [[0, "#b45309"], [0.5, "#92400e"], [1, "#451a03"]]));
  for (const [x, y] of [
    [-0.1, -0.55],
    [0.1, -0.42],
    [-0.04, -0.7],
  ]) {
    poly(c, [x, y, x + 0.12 * Math.sign(x || 1), y - 0.04, x, y - 0.08]);
    fill(c, "#d6d3d1");
  }
  c.restore();
  circ(c, 0.72, 0.42, 0.13);
  fill(c, rad(c, 0.72, 0.42, 0.13, "#bef264", "#65a30d", "#365314"));
}

function mudGolem(c: C, t: number) {
  const drip = (t * 0.7) % 1;
  // 다리 기둥
  for (const s of [-1, 1]) {
    rrect(c, s * 0.32 - 0.17, 0.42, 0.34, 0.48, 0.1);
    fill(c, rad(c, s * 0.32, 0.6, 0.35, "#b5793a", "#7c4a1c", "#3b2008"));
  }
  // 몸통 (울퉁불퉁)
  c.beginPath();
  c.moveTo(-0.62, -0.25);
  c.quadraticCurveTo(-0.8, 0.2, -0.6, 0.55);
  c.quadraticCurveTo(0, 0.72, 0.6, 0.55);
  c.quadraticCurveTo(0.82, 0.15, 0.62, -0.25);
  c.quadraticCurveTo(0, -0.45, -0.62, -0.25);
  c.closePath();
  fill(c, rad(c, 0, 0.1, 0.8, "#c98a45", "#8a5524", "#3b2008"));
  // 박힌 돌 · 풀
  for (const [x, y, r, col] of [
    [-0.3, 0.1, 0.11, "#78716c"],
    [0.32, 0.28, 0.09, "#a8a29e"],
    [0.05, 0.45, 0.07, "#57534e"],
    [-0.42, 0.42, 0.06, "#a8a29e"],
  ] as [number, number, number, string][]) {
    ell(c, x, y, r, r * 0.8, 0.3);
    fill(c, rad(c, x, y, r, "#e7e5e4", col, "#292524"));
  }
  for (const x of [-0.45, -0.38, 0.4]) {
    limb(c, [x, -0.3, x + 0.03, -0.42], 0.025, "#65a30d");
  }
  // 흘러내리는 진흙
  for (const [x, ph] of [
    [-0.2, 0],
    [0.4, 0.5],
  ]) {
    const k = (drip + ph) % 1;
    c.beginPath();
    c.moveTo(x - 0.05, 0.5);
    c.quadraticCurveTo(x - 0.05, 0.6 + k * 0.2, x, 0.62 + k * 0.22);
    c.quadraticCurveTo(x + 0.05, 0.6 + k * 0.2, x + 0.05, 0.5);
    c.closePath();
    fill(c, "#6b3f16", null);
  }
  // 어깨 바위
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.45, -0.38);
    c.lineTo(s * 0.88, -0.28);
    c.lineTo(s * 0.98, 0.05);
    c.lineTo(s * 0.72, 0.2);
    c.lineTo(s * 0.45, 0.05);
    c.closePath();
    fill(c, rad(c, s * 0.7, -0.15, 0.4, "#d6d3d1", "#78716c", "#292524"));
    limb(c, [s * 0.6, -0.3, s * 0.72, -0.05], 0.02, "#44403c");
  }
  // 팔 (주먹)
  for (const s of [-1, 1]) {
    limb(c, [s * 0.78, 0.1, s * 0.85, 0.42], 0.24, "#8a5524");
    circ(c, s * 0.86, 0.5, 0.18);
    fill(c, rad(c, s * 0.86, 0.5, 0.18, "#c98a45", "#8a5524", "#3b2008"));
  }
  // 머리
  c.beginPath();
  c.moveTo(-0.3, -0.38);
  c.quadraticCurveTo(-0.34, -0.78, 0, -0.82);
  c.quadraticCurveTo(0.34, -0.78, 0.3, -0.38);
  c.closePath();
  fill(c, rad(c, 0, -0.6, 0.4, "#d79a55", "#8a5524", "#3b2008"));
  // 눈 구멍 + 빛
  for (const s of [-1, 1]) {
    ell(c, s * 0.12, -0.6, 0.08, 0.06);
    fill(c, "#1c0f05", null);
    glow(c, s * 0.12, -0.6, 0.04, "#fde047");
  }
  limb(c, [-0.1, -0.46, 0.1, -0.46], 0.025, "#3b2008");
  spec(c, -0.28, -0.05, 0.14, 0.06, 0.25);
}

function skull(c: C, x: number, y: number, r: number, eye: string) {
  c.beginPath();
  c.arc(x, y, r, Math.PI * 0.85, Math.PI * 2.15);
  c.lineTo(x + r * 0.55, y + r * 0.95);
  c.lineTo(x - r * 0.55, y + r * 0.95);
  c.closePath();
  fill(c, rad(c, x, y, r, "#ffffff", "#e7e5e4", "#8f8a84"));
  for (const s of [-1, 1]) {
    ell(c, x + s * r * 0.38, y + r * 0.05, r * 0.24, r * 0.28, s * -0.2);
    fill(c, "#1c1917", null);
    glow(c, x + s * r * 0.38, y + r * 0.1, r * 0.1, eye);
  }
  poly(c, [x, y + r * 0.38, x - r * 0.09, y + r * 0.56, x + r * 0.09, y + r * 0.56]);
  fill(c, "#1c1917", null);
  for (let i = -2; i <= 2; i++) {
    c.beginPath();
    c.moveTo(x + i * r * 0.17, y + r * 0.72);
    c.lineTo(x + i * r * 0.17, y + r * 0.92);
    c.strokeStyle = "#57534e";
    c.stroke();
  }
  spec(c, x - r * 0.4, y - r * 0.5, r * 0.25, r * 0.12, 0.6);
}

function skeletonMage(c: C, t: number, lich: boolean) {
  const robeHi = lich ? "#c084fc" : "#818cf8";
  const robe = lich ? "#7e22ce" : "#4338ca";
  const robeLo = lich ? "#2e0854" : "#1e1b4b";
  const eye = lich ? "#4ade80" : "#60a5fa";
  const hover = Math.sin(t * 2.5) * 0.04;
  c.translate(0, hover);
  // 너덜너덜한 로브
  c.beginPath();
  c.moveTo(-0.38, -0.1);
  c.lineTo(0.38, -0.1);
  c.quadraticCurveTo(0.58, 0.4, 0.72, 0.9);
  for (let i = 0; i <= 6; i++) {
    const x = 0.72 - (i / 6) * 1.44;
    c.lineTo(x + 0.06, 0.82 + (i % 2) * 0.12);
  }
  c.quadraticCurveTo(-0.58, 0.4, -0.38, -0.1);
  c.closePath();
  fill(c, rad(c, 0, 0.35, 0.85, robeHi, robe, robeLo));
  // 주름
  for (const x of [-0.25, 0.05, 0.3]) {
    c.beginPath();
    c.moveTo(x, 0.05);
    c.quadraticCurveTo(x - 0.06, 0.45, x + 0.02, 0.82);
    c.strokeStyle = "rgba(0,0,0,0.35)";
    c.stroke();
  }
  // 금테 + 룬 띠
  limb(c, [-0.46, 0.5, 0.48, 0.5], 0.07, lich ? "#eab308" : "#a5b4fc", "butt");
  // 해골 손 (뼈)
  limb(c, [-0.35, 0.05, -0.52, 0.32], 0.05, "#e7e5e4");
  // 후드
  if (!lich) {
    c.beginPath();
    c.moveTo(-0.46, 0.0);
    c.quadraticCurveTo(-0.6, -0.55, 0, -0.85);
    c.quadraticCurveTo(0.6, -0.55, 0.46, 0.0);
    c.quadraticCurveTo(0, -0.12, -0.46, 0.0);
    c.closePath();
    fill(c, rad(c, 0, -0.4, 0.6, robeHi, robe, robeLo));
  }
  skull(c, 0, -0.34, 0.3, eye);
  if (lich) {
    // 왕관 (보석 박힌)
    c.beginPath();
    c.moveTo(-0.3, -0.56);
    c.lineTo(-0.34, -0.86);
    c.lineTo(-0.17, -0.7);
    c.lineTo(0, -0.95);
    c.lineTo(0.17, -0.7);
    c.lineTo(0.34, -0.86);
    c.lineTo(0.3, -0.56);
    c.closePath();
    fill(c, lin(c, 0, -0.95, 0, -0.56, [[0, "#fef08a"], [0.5, "#eab308"], [1, "#854d0e"]]));
    glow(c, 0, -0.68, 0.045, "#4ade80");
    for (const s of [-1, 1]) glow(c, s * 0.2, -0.64, 0.03, "#f472b6");
    // 어깨 가시 망토
    for (const s of [-1, 1]) {
      poly(c, [s * 0.3, -0.12, s * 0.62, -0.32, s * 0.52, 0.02]);
      fill(c, rad(c, s * 0.5, -0.15, 0.25, "#e9d5ff", "#7e22ce", "#2e0854"));
    }
  }
  // 지팡이
  limb(c, [0.6, 0.9, 0.6, -0.42], 0.075, "#5b3a1a");
  limb(c, [0.6, 0.2, 0.6, 0.35], 0.09, "#a16207", "butt");
  const pul = 0.11 + Math.sin(t * 5) * 0.02;
  if (lich) {
    // 해골 장식 + 초록 불꽃
    c.beginPath();
    c.moveTo(0.48, -0.42);
    c.quadraticCurveTo(0.6, -0.62, 0.72, -0.42);
    c.strokeStyle = INK;
    c.stroke();
    glow(c, 0.6, -0.58, pul, eye);
  } else {
    for (const s of [-1, 1]) curve(c, 0.6, -0.4, 0.6 + s * 0.16, -0.5, 0.6 + s * 0.06, -0.66, 0.035, "#5b3a1a");
    glow(c, 0.6, -0.56, pul, eye);
  }
  // 오른손 (지팡이 쥔 뼈)
  limb(c, [0.35, 0.05, 0.58, 0.18], 0.05, "#e7e5e4");
  // 떠다니는 룬 조각
  c.save();
  c.globalAlpha *= 0.7;
  for (let i = 0; i < 3; i++) {
    const a = t * 1.5 + i * 2.1;
    const x = Math.cos(a) * 0.62;
    const y = 0.2 + Math.sin(a) * 0.2;
    rrect(c, x - 0.035, y - 0.035, 0.07, 0.07, 0.01);
    c.fillStyle = eye;
    c.fill();
  }
  c.restore();
}

function batWing(c: C, s: number, span: number, flap: number, col: string, lo: string, bone: string) {
  const tipY = -0.55 - flap;
  c.beginPath();
  c.moveTo(s * 0.18, -0.12);
  c.quadraticCurveTo(s * span * 0.5, -0.5 - flap * 0.6, s * span, tipY);
  c.quadraticCurveTo(s * (span - 0.05), 0.0, s * (span * 0.92), 0.28 - flap * 0.3);
  c.quadraticCurveTo(s * span * 0.78, 0.08, s * span * 0.62, 0.3 - flap * 0.15);
  c.quadraticCurveTo(s * span * 0.5, 0.1, s * span * 0.36, 0.28);
  c.quadraticCurveTo(s * 0.3, 0.12, s * 0.16, 0.18);
  c.closePath();
  fill(c, rad(c, s * span * 0.5, -0.15, span * 0.7, col, col, lo));
  // 날개 뼈
  c.save();
  c.strokeStyle = bone;
  const lw = c.lineWidth;
  c.lineWidth = lw * 1.4;
  for (const [ex, ey] of [
    [span * 0.92, 0.28 - flap * 0.3],
    [span * 0.62, 0.3 - flap * 0.15],
    [span * 0.36, 0.28],
  ]) {
    c.beginPath();
    c.moveTo(s * span * 0.55, -0.4 - flap * 0.55);
    c.lineTo(s * ex, ey);
    c.stroke();
  }
  c.beginPath();
  c.moveTo(s * 0.18, -0.12);
  c.quadraticCurveTo(s * span * 0.5, -0.5 - flap * 0.6, s * span, tipY);
  c.stroke();
  c.restore();
  // 날개 발톱
  poly(c, [s * span * 0.55, -0.42 - flap * 0.55, s * (span * 0.55 + 0.06), -0.56 - flap * 0.55, s * (span * 0.55 + 0.1), -0.44 - flap * 0.55]);
  fill(c, "#f5f5f4");
}

function bat(c: C, t: number) {
  const flap = Math.sin(t * 14) * 0.24;
  for (const s of [-1, 1]) batWing(c, s, 1.08, flap, "#6b5b55", "#1c1412", "#2a201c");
  // 몸 (털)
  ell(c, 0, 0.12, 0.28, 0.38);
  fill(c, rad(c, 0, 0.1, 0.4, "#8a7a72", "#5a4a44", "#1c1412"));
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.moveTo(-0.16 + i * 0.08, 0.3);
    c.lineTo(-0.14 + i * 0.08, 0.4);
    c.strokeStyle = "rgba(0,0,0,0.35)";
    c.stroke();
  }
  // 발
  for (const s of [-1, 1]) limb(c, [s * 0.1, 0.45, s * 0.12, 0.6], 0.05, "#3a2a24");
  // 머리 + 큰 귀
  for (const s of [-1, 1]) {
    poly(c, [s * 0.08, -0.36, s * 0.3, -0.78, s * 0.3, -0.3]);
    fill(c, rad(c, s * 0.24, -0.5, 0.25, "#9a8a82", "#5a4a44", "#1c1412"));
    poly(c, [s * 0.14, -0.38, s * 0.27, -0.66, s * 0.26, -0.36]);
    fill(c, "#d4868f", null);
  }
  ell(c, 0, -0.28, 0.25, 0.22);
  fill(c, rad(c, 0, -0.28, 0.26, "#a0908a", "#5a4a44", "#1c1412"));
  ell(c, 0.02, -0.2, 0.08, 0.06);
  fill(c, "#3a2a24", null);
  evilEye(c, -0.1, -0.32, 0.06, "#f87171", 0.3);
  evilEye(c, 0.11, -0.32, 0.06, "#f87171", -0.3);
  for (const s of [-1, 1]) {
    poly(c, [s * 0.03, -0.14, s * 0.08, -0.14, s * 0.055, -0.04]);
    fill(c, "#fff", null);
  }
}

function gargoyle(c: C, t: number) {
  const flap = Math.sin(t * 7) * 0.2;
  for (const s of [-1, 1]) batWing(c, s, 1.16, flap, "#8b8b93", "#27272a", "#3f3f46");
  // 웅크린 다리
  for (const s of [-1, 1]) {
    ell(c, s * 0.26, 0.55, 0.18, 0.24, s * 0.3);
    fill(c, rad(c, s * 0.26, 0.55, 0.25, "#d4d4d8", "#71717a", "#27272a"));
    for (let i = 0; i < 3; i++) {
      poly(c, [s * (0.16 + i * 0.08), 0.76, s * (0.19 + i * 0.08), 0.88, s * (0.22 + i * 0.08), 0.76]);
      fill(c, "#e4e4e7");
    }
  }
  // 몸통 (근육 돌)
  c.beginPath();
  c.moveTo(-0.34, -0.15);
  c.quadraticCurveTo(-0.42, 0.35, -0.2, 0.55);
  c.lineTo(0.2, 0.55);
  c.quadraticCurveTo(0.42, 0.35, 0.34, -0.15);
  c.closePath();
  fill(c, rad(c, 0, 0.15, 0.55, "#d4d4d8", "#8b8b93", "#27272a"));
  limb(c, [0, -0.05, 0, 0.42], 0.015, "#3f3f46");
  for (const y of [0.12, 0.28]) limb(c, [-0.14, y, 0.14, y], 0.015, "#3f3f46");
  // 금 · 이끼
  limb(c, [0.18, -0.05, 0.1, 0.18, 0.2, 0.3], 0.018, "#27272a");
  ell(c, -0.2, 0.4, 0.07, 0.04);
  fill(c, "#4d7c0f", null);
  // 머리 + 뿔
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.12, -0.44);
    c.quadraticCurveTo(s * 0.42, -0.62, s * 0.36, -0.92);
    c.quadraticCurveTo(s * 0.3, -0.62, s * 0.06, -0.52);
    c.closePath();
    fill(c, lin(c, 0, -0.92, 0, -0.44, [[0, "#fafaf9"], [1, "#a8a29e"]]));
  }
  c.beginPath();
  c.moveTo(-0.26, -0.48);
  c.lineTo(0.26, -0.48);
  c.lineTo(0.22, -0.16);
  c.lineTo(0.08, -0.06);
  c.lineTo(-0.08, -0.06);
  c.lineTo(-0.22, -0.16);
  c.closePath();
  fill(c, rad(c, 0, -0.3, 0.32, "#e4e4e7", "#8b8b93", "#27272a"));
  evilEye(c, -0.1, -0.33, 0.055, "#fbbf24", 0.35);
  evilEye(c, 0.1, -0.33, 0.055, "#fbbf24", -0.35);
  limb(c, [-0.08, -0.14, 0.08, -0.14], 0.02, INK);
  for (const s of [-1, 1]) {
    poly(c, [s * 0.05, -0.15, s * 0.09, -0.15, s * 0.07, -0.07]);
    fill(c, "#fff", null);
  }
}

function spider(c: C, t: number) {
  const wig = Math.sin(t * 12) * 0.06;
  // 다리 8개 (관절 2개, 털)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const by = -0.32 + i * 0.15;
      const ky = -0.62 + i * 0.36 + (i % 2 ? wig : -wig);
      const pts = [s * 0.18, by, s * 0.62, ky - 0.2, s * 0.86, ky + 0.02, s * 1.02, ky + 0.3];
      limb(c, pts, 0.075, "#3a3330");
      c.save();
      c.strokeStyle = "rgba(255,255,255,0.18)";
      c.beginPath();
      c.moveTo(s * 0.2, by - 0.02);
      c.lineTo(s * 0.6, ky - 0.22);
      c.stroke();
      c.restore();
      circ(c, s * 0.62, ky - 0.2, 0.05);
      fill(c, "#57504b");
    }
  }
  // 복부 (줄무늬 + 털)
  ell(c, 0, 0.42, 0.48, 0.52);
  fill(c, rad(c, 0, 0.4, 0.55, "#6b625c", "#3a3330", "#0f0c0b"));
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.ellipse(0, 0.22 + i * 0.18, 0.4 - i * 0.06, 0.06, 0, 0, Math.PI);
    c.strokeStyle = "#b45309";
    c.lineWidth *= 1.6;
    c.stroke();
    c.lineWidth /= 1.6;
  }
  spec(c, -0.18, 0.18, 0.12, 0.06, 0.35);
  // 두흉부
  ell(c, 0, -0.3, 0.32, 0.28);
  fill(c, rad(c, 0, -0.3, 0.34, "#7a716a", "#3a3330", "#0f0c0b"));
  // 눈 8개
  for (const [x, y, r] of [
    [-0.12, -0.38, 0.065],
    [0.12, -0.38, 0.065],
    [-0.05, -0.3, 0.05],
    [0.05, -0.3, 0.05],
    [-0.21, -0.32, 0.035],
    [0.21, -0.32, 0.035],
    [-0.17, -0.44, 0.03],
    [0.17, -0.44, 0.03],
  ]) {
    circ(c, x, y, r);
    fill(c, "#7f1d1d", null);
    glow(c, x, y, r * 0.6, "#ef4444", "#fecaca");
  }
  // 협각
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.06, -0.1);
    c.quadraticCurveTo(s * 0.16, 0.0, s * 0.06, 0.1);
    c.quadraticCurveTo(s * 0.08, 0.0, s * 0.02, -0.08);
    c.closePath();
    fill(c, "#e7e5e4");
  }
}

function dullahan(c: C, t: number) {
  const fl = Math.sin(t * 10) * 0.06;
  // 망토 (찢어진)
  c.beginPath();
  c.moveTo(-0.46, -0.3);
  c.lineTo(0.46, -0.3);
  c.lineTo(0.78, 0.92);
  for (let i = 0; i <= 5; i++) c.lineTo(0.78 - (i / 5) * 1.56 + (i % 2 ? 0.08 : 0), 0.82 + (i % 2) * 0.14);
  c.closePath();
  fill(c, rad(c, 0, 0.3, 1, "#52525b", "#27272a", "#020203"));
  // 다리 갑주
  for (const s of [-1, 1]) {
    rrect(c, s * 0.22 - 0.12, 0.4, 0.24, 0.48, 0.06);
    fill(c, lin(c, s * 0.22 - 0.12, 0, s * 0.22 + 0.12, 0, [[0, "#cbd5e1"], [0.5, "#64748b"], [1, "#1e293b"]]));
    foot(c, s * 0.26, 0.9, 0.15, "#334155");
  }
  // 흉갑
  c.beginPath();
  c.moveTo(-0.46, -0.4);
  c.lineTo(0.46, -0.4);
  c.lineTo(0.42, 0.25);
  c.quadraticCurveTo(0, 0.55, -0.42, 0.25);
  c.closePath();
  fill(c, rad(c, 0, -0.05, 0.7, "#e2e8f0", "#64748b", "#0f172a"));
  limb(c, [0, -0.36, 0, 0.36], 0.03, "#0f172a");
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.06, -0.3);
    c.quadraticCurveTo(s * 0.3, -0.2, s * 0.36, 0.1);
    c.strokeStyle = "rgba(15,23,42,0.6)";
    c.stroke();
  }
  // 보라 문장
  poly(c, [0, -0.15, 0.1, 0.0, 0, 0.18, -0.1, 0.0]);
  fill(c, "#7c3aed");
  // 견갑 (가시)
  for (const s of [-1, 1]) {
    c.beginPath();
    c.arc(s * 0.5, -0.32, 0.24, Math.PI, Math.PI * 2);
    c.lineTo(s * 0.74, -0.2);
    c.lineTo(s * 0.26, -0.2);
    c.closePath();
    fill(c, rad(c, s * 0.5, -0.4, 0.26, "#f1f5f9", "#64748b", "#0f172a"));
    poly(c, [s * 0.42, -0.52, s * 0.5, -0.72, s * 0.58, -0.52]);
    fill(c, "#cbd5e1");
  }
  // 목의 영혼 불꽃
  c.save();
  c.globalCompositeOperation = "lighter";
  const g = c.createRadialGradient(0, -0.55, 0, 0, -0.55, 0.45);
  g.addColorStop(0, "rgba(192,132,252,0.6)");
  g.addColorStop(1, "rgba(192,132,252,0)");
  c.fillStyle = g;
  circ(c, 0, -0.55, 0.45);
  c.fill();
  c.restore();
  c.beginPath();
  c.moveTo(-0.18, -0.4);
  c.quadraticCurveTo(-0.2, -0.7, 0.02, -0.98 - fl);
  c.quadraticCurveTo(0.2, -0.7, 0.18, -0.4);
  c.closePath();
  fill(c, lin(c, 0, -1, 0, -0.4, [[0, "rgba(243,232,255,0.2)"], [0.4, "#c084fc"], [1, "#7c3aed"]]), null);
  c.beginPath();
  c.moveTo(-0.08, -0.4);
  c.quadraticCurveTo(-0.08, -0.6, 0.01, -0.76 + fl);
  c.quadraticCurveTo(0.08, -0.6, 0.08, -0.4);
  c.closePath();
  fill(c, "#faf5ff", null);
  // 옆구리에 낀 투구 (머리)
  c.save();
  c.translate(-0.56, 0.22);
  circ(c, 0, 0, 0.2);
  fill(c, rad(c, 0, 0, 0.2, "#e2e8f0", "#64748b", "#0f172a"));
  rrect(c, -0.14, -0.04, 0.28, 0.06, 0.02);
  fill(c, "#0f172a", null);
  glow(c, -0.06, -0.01, 0.025, "#c084fc");
  glow(c, 0.06, -0.01, 0.025, "#c084fc");
  c.restore();
  // 대검
  c.save();
  c.translate(0.66, 0.42);
  c.rotate(-0.45 + Math.sin(t * 2) * 0.05);
  poly(c, [-0.085, 0, 0.085, 0, 0.065, -1.08, 0, -1.22, -0.065, -1.08]);
  fill(c, lin(c, -0.085, 0, 0.085, 0, [[0, "#f8fafc"], [0.5, "#cbd5e1"], [1, "#475569"]]));
  limb(c, [0, -0.1, 0, -1.0], 0.012, "rgba(124,58,237,0.7)");
  limb(c, [-0.2, 0, 0.2, 0], 0.07, "#4c1d95", "butt");
  limb(c, [0, 0.02, 0, 0.22], 0.07, "#1e1b4b", "butt");
  glow(c, 0, 0, 0.035, "#c084fc");
  c.restore();
}

function vampire(c: C, t: number) {
  const sway = Math.sin(t * 3) * 0.05;
  // 망토 (박쥐 날개 모양 끝단)
  c.beginPath();
  c.moveTo(-0.32, -0.42);
  c.lineTo(0.32, -0.42);
  c.quadraticCurveTo(0.8, 0.1, 0.96 + sway, 0.86);
  c.quadraticCurveTo(0.7, 0.72, 0.5, 0.9);
  c.quadraticCurveTo(0.25, 0.74, 0, 0.94);
  c.quadraticCurveTo(-0.25, 0.74, -0.5, 0.9);
  c.quadraticCurveTo(-0.7, 0.72, -0.96 - sway, 0.86);
  c.quadraticCurveTo(-0.8, 0.1, -0.32, -0.42);
  c.closePath();
  fill(c, rad(c, 0, 0.2, 1, "#1f1f23", "#0f0f12", "#000"));
  // 안감 (붉은)
  c.beginPath();
  c.moveTo(-0.22, -0.3);
  c.lineTo(0.22, -0.3);
  c.quadraticCurveTo(0.55, 0.2, 0.7 + sway, 0.78);
  c.quadraticCurveTo(0.3, 0.62, 0, 0.82);
  c.quadraticCurveTo(-0.3, 0.62, -0.7 - sway, 0.78);
  c.quadraticCurveTo(-0.55, 0.2, -0.22, -0.3);
  c.closePath();
  fill(c, rad(c, 0, 0.25, 0.8, "#ef4444", "#991b1b", "#3b0606"), null);
  // 몸 (조끼 + 셔츠)
  c.beginPath();
  c.moveTo(-0.24, -0.15);
  c.lineTo(0.24, -0.15);
  c.lineTo(0.28, 0.62);
  c.lineTo(-0.28, 0.62);
  c.closePath();
  fill(c, lin(c, -0.28, 0, 0.28, 0, [[0, "#3f3f46"], [0.5, "#18181b"], [1, "#09090b"]]));
  poly(c, [-0.1, -0.15, 0.1, -0.15, 0, 0.25]);
  fill(c, "#f5f5f4");
  poly(c, [-0.05, 0.0, 0.05, 0.0, 0, 0.1]);
  fill(c, "#dc2626", null);
  for (const y of [0.32, 0.44]) {
    circ(c, 0, y, 0.025);
    c.fillStyle = "#eab308";
    c.fill();
  }
  // 높은 깃
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.1, -0.15);
    c.quadraticCurveTo(s * 0.5, -0.4, s * 0.46, -0.72);
    c.quadraticCurveTo(s * 0.32, -0.42, s * 0.3, -0.1);
    c.closePath();
    fill(c, rad(c, s * 0.35, -0.4, 0.3, "#b91c1c", "#7f1d1d", "#350a0a"));
  }
  // 얼굴
  ell(c, 0, -0.38, 0.24, 0.27);
  fill(c, rad(c, 0, -0.38, 0.28, "#ffffff", "#e7e5e4", "#a8a29e"));
  // 머리카락 (뒤로 넘긴 + 피크)
  c.beginPath();
  c.moveTo(-0.26, -0.36);
  c.quadraticCurveTo(-0.3, -0.72, 0, -0.7);
  c.quadraticCurveTo(0.3, -0.72, 0.26, -0.36);
  c.quadraticCurveTo(0.2, -0.52, 0.06, -0.52);
  c.lineTo(0, -0.44);
  c.lineTo(-0.06, -0.52);
  c.quadraticCurveTo(-0.2, -0.52, -0.26, -0.36);
  c.closePath();
  fill(c, lin(c, 0, -0.72, 0, -0.4, [[0, "#3f3f46"], [1, "#09090b"]]));
  spec(c, -0.1, -0.64, 0.08, 0.03, 0.35, -0.2);
  evilEye(c, -0.09, -0.38, 0.045, "#ef4444", 0.35);
  evilEye(c, 0.09, -0.38, 0.045, "#ef4444", -0.35);
  c.beginPath();
  c.moveTo(-0.08, -0.25);
  c.quadraticCurveTo(0, -0.22, 0.08, -0.25);
  c.strokeStyle = "#7f1d1d";
  c.stroke();
  for (const s of [-1, 1]) {
    poly(c, [s * 0.025, -0.25, s * 0.06, -0.25, s * 0.045, -0.17]);
    fill(c, "#fff", null);
  }
  // 손 (마력 구체)
  circ(c, 0.42, 0.25, 0.07);
  fill(c, "#e7e5e4");
  glow(c, 0.48, 0.12, 0.07 + Math.sin(t * 4) * 0.015, "#dc2626", "#fecaca");
}

/* ------------------------------------------------------------------ */
/* 군주                                                                 */
/* ------------------------------------------------------------------ */

function fenrir(c: C, t: number) {
  const breathe = Math.sin(t * 2) * 0.02;
  // 꼬리 (풍성)
  c.beginPath();
  c.moveTo(0.25, 0.55);
  c.quadraticCurveTo(0.95, 0.95 + Math.sin(t * 5) * 0.08, 1.0, 0.25);
  c.quadraticCurveTo(0.9, 0.42, 0.82, 0.3);
  c.quadraticCurveTo(0.82, 0.55, 0.62, 0.55);
  c.quadraticCurveTo(0.45, 0.48, 0.2, 0.38);
  c.closePath();
  fill(c, rad(c, 0.7, 0.5, 0.45, "#ffffff", "#cbd5e1", "#475569"));
  // 뒷다리
  for (const s of [-1, 1]) {
    ell(c, s * 0.34, 0.62, 0.2, 0.26, s * 0.2);
    fill(c, rad(c, s * 0.34, 0.6, 0.28, "#f1f5f9", "#94a3b8", "#334155"));
  }
  // 몸 (털 가슴)
  ell(c, 0, 0.32 + breathe, 0.5, 0.5);
  fill(c, rad(c, 0, 0.3, 0.55, "#f8fafc", "#cbd5e1", "#475569"));
  // 가슴 털 (지그재그)
  c.beginPath();
  c.moveTo(-0.3, 0.0);
  for (let i = 0; i <= 6; i++) c.lineTo(-0.3 + i * 0.1, 0.32 + (i % 2) * 0.12);
  c.lineTo(0.3, 0.0);
  c.closePath();
  fill(c, "#ffffff", null);
  // 앞다리 + 발톱
  for (const s of [-1, 1]) {
    limb(c, [s * 0.18, 0.4, s * 0.2, 0.84], 0.17, "#e2e8f0");
    foot(c, s * 0.21, 0.88, 0.12, "#cbd5e1");
    for (let i = -1; i <= 1; i++) {
      poly(c, [s * 0.21 + i * 0.06, 0.9, s * 0.21 + i * 0.06 + 0.015, 0.98, s * 0.21 + i * 0.06 + 0.03, 0.9]);
      fill(c, "#1e293b", null);
    }
  }
  // 얼음 갑주 (어깨)
  for (const s of [-1, 1]) {
    poly(c, [s * 0.3, -0.05, s * 0.62, 0.0, s * 0.56, 0.22, s * 0.32, 0.18]);
    fill(c, lin(c, s * 0.3, -0.05, s * 0.6, 0.22, [[0, "#e0f2fe"], [0.5, "#7dd3fc"], [1, "#0369a1"]]));
    poly(c, [s * 0.4, -0.02, s * 0.5, -0.28, s * 0.56, 0.0]);
    fill(c, "#bae6fd");
  }
  // 귀
  for (const s of [-1, 1]) {
    poly(c, [s * 0.12, -0.6, s * 0.42, -1.0, s * 0.48, -0.48]);
    fill(c, rad(c, s * 0.34, -0.7, 0.3, "#f8fafc", "#94a3b8", "#334155"));
    poly(c, [s * 0.22, -0.6, s * 0.4, -0.86, s * 0.42, -0.52]);
    fill(c, "#475569", null);
  }
  // 머리 (갈기 + 주둥이)
  c.beginPath();
  c.moveTo(-0.5, -0.5);
  c.lineTo(-0.36, -0.68);
  c.quadraticCurveTo(0, -0.78, 0.36, -0.68);
  c.lineTo(0.5, -0.5);
  c.lineTo(0.46, -0.18);
  c.lineTo(0.18, 0.2);
  c.lineTo(-0.18, 0.2);
  c.lineTo(-0.46, -0.18);
  c.closePath();
  fill(c, rad(c, 0, -0.32, 0.6, "#ffffff", "#cbd5e1", "#475569"));
  // 볼 털
  for (const s of [-1, 1]) {
    poly(c, [s * 0.44, -0.3, s * 0.62, -0.12, s * 0.44, -0.08, s * 0.56, 0.06, s * 0.36, 0.02]);
    fill(c, "#f1f5f9");
  }
  // 이마 문양
  poly(c, [0, -0.62, 0.06, -0.46, 0, -0.36, -0.06, -0.46]);
  fill(c, "#38bdf8", null);
  // 주둥이
  c.beginPath();
  c.moveTo(-0.16, -0.12);
  c.lineTo(0.16, -0.12);
  c.quadraticCurveTo(0.14, 0.18, 0, 0.24);
  c.quadraticCurveTo(-0.14, 0.18, -0.16, -0.12);
  c.closePath();
  fill(c, rad(c, 0, 0.0, 0.2, "#ffffff", "#e2e8f0", "#94a3b8"));
  ell(c, 0, 0.12, 0.07, 0.05);
  fill(c, "#0f172a");
  spec(c, -0.02, 0.1, 0.025, 0.015, 0.8);
  // 송곳니
  for (const s of [-1, 1]) {
    poly(c, [s * 0.07, 0.17, s * 0.1, 0.3, s * 0.12, 0.17]);
    fill(c, "#fff");
  }
  // 눈 (얼음빛)
  evilEye(c, -0.2, -0.3, 0.075, "#38bdf8", 0.4);
  evilEye(c, 0.2, -0.3, 0.075, "#38bdf8", -0.4);
  // 서리 갈기 결정
  for (let i = -2; i <= 2; i++) {
    poly(c, [i * 0.15 - 0.06, -0.66, i * 0.15, -0.88 - (i === 0 ? 0.08 : 0) - Math.abs(i) * -0.03, i * 0.15 + 0.06, -0.66]);
    fill(c, lin(c, 0, -0.95, 0, -0.66, [[0, "#f0f9ff"], [1, "#38bdf8"]]));
  }
  // 입김
  c.save();
  c.globalAlpha *= 0.35 + Math.sin(t * 2) * 0.15;
  for (let i = 0; i < 3; i++) {
    circ(c, 0.12 + i * 0.08, 0.3 + i * 0.03, 0.05 + i * 0.02);
    c.fillStyle = "#e0f2fe";
    c.fill();
  }
  c.restore();
}

function chimera(c: C, t: number) {
  // 뱀 꼬리 (비늘 + 머리)
  const ty = Math.sin(t * 5) * 0.1;
  curve(c, 0.3, 0.6, 1.05, 0.75, 0.85, -0.05 + ty, 0.13, "#4d7c0f");
  c.save();
  c.setLineDash([0.04, 0.06]);
  c.beginPath();
  c.moveTo(0.3, 0.6);
  c.quadraticCurveTo(1.05, 0.75, 0.85, -0.05 + ty);
  c.strokeStyle = "#a3e635";
  c.stroke();
  c.restore();
  ell(c, 0.86, -0.14 + ty, 0.13, 0.1, -0.4);
  fill(c, rad(c, 0.86, -0.14 + ty, 0.14, "#bef264", "#65a30d", "#1a2e05"));
  glow(c, 0.9, -0.17 + ty, 0.022, "#fde047");
  limb(c, [0.96, -0.1 + ty, 1.06, -0.06 + ty], 0.012, "#dc2626");
  // 박쥐 날개 (작은)
  batWing(c, -1, 0.95, Math.sin(t * 6) * 0.1, "#9a3412", "#431407", "#431407");
  // 뒷다리
  for (const s of [-1, 1]) {
    ell(c, s * 0.38, 0.62, 0.2, 0.26);
    fill(c, rad(c, s * 0.38, 0.6, 0.28, "#fcd34d", "#d97706", "#78350f"));
  }
  // 몸
  ell(c, 0, 0.4, 0.56, 0.46);
  fill(c, rad(c, 0, 0.38, 0.6, "#fde68a", "#f59e0b", "#78350f"));
  // 앞발
  for (const s of [-1, 1]) {
    limb(c, [s * 0.2, 0.5, s * 0.22, 0.84], 0.17, "#f59e0b");
    foot(c, s * 0.23, 0.88, 0.12, "#d97706");
    for (let i = -1; i <= 1; i++) {
      poly(c, [s * 0.23 + i * 0.055, 0.9, s * 0.23 + i * 0.055 + 0.012, 0.97, s * 0.23 + i * 0.055 + 0.024, 0.9]);
      fill(c, "#fff", null);
    }
  }
  // 갈기 (불꽃처럼)
  c.beginPath();
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = i % 2 ? 0.74 + Math.sin(t * 6 + i) * 0.03 : 0.54;
    const x = Math.cos(a) * rr;
    const y = -0.22 + Math.sin(a) * rr * 0.95;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
  fill(c, rad(c, 0, -0.22, 0.76, "#fdba74", "#ea580c", "#7c2d12"));
  // 염소 머리 (뒤 왼쪽)
  c.save();
  c.translate(-0.48, -0.52);
  ell(c, 0, 0, 0.16, 0.13);
  fill(c, rad(c, 0, 0, 0.16, "#f5f5f4", "#a8a29e", "#44403c"));
  c.beginPath();
  c.moveTo(-0.02, -0.08);
  c.quadraticCurveTo(-0.3, -0.35, -0.12, -0.42);
  c.quadraticCurveTo(-0.12, -0.25, 0.06, -0.1);
  c.closePath();
  fill(c, lin(c, 0, -0.42, 0, -0.08, [[0, "#fafaf9"], [1, "#78716c"]]));
  glow(c, -0.05, 0.0, 0.025, "#a855f7");
  c.restore();
  // 사자 얼굴
  ell(c, 0, -0.2, 0.38, 0.36);
  fill(c, rad(c, 0, -0.2, 0.4, "#fef3c7", "#fbbf24", "#b45309"));
  // 주둥이
  ell(c, 0, -0.05, 0.18, 0.13);
  fill(c, rad(c, 0, -0.05, 0.18, "#fffbeb", "#fde68a", "#d97706"));
  poly(c, [-0.07, -0.13, 0.07, -0.13, 0, -0.05]);
  fill(c, "#7c2d12");
  c.beginPath();
  c.moveTo(0, -0.05);
  c.lineTo(0, 0.0);
  c.moveTo(-0.1, 0.03);
  c.quadraticCurveTo(0, 0.08, 0.1, 0.03);
  c.strokeStyle = INK;
  c.stroke();
  for (const s of [-1, 1]) {
    poly(c, [s * 0.04, 0.02, s * 0.07, 0.12, s * 0.1, 0.02]);
    fill(c, "#fff", null);
  }
  evilEye(c, -0.15, -0.28, 0.065, "#a3e635", 0.35);
  evilEye(c, 0.15, -0.28, 0.065, "#a3e635", -0.35);
  // 이마 주름
  limb(c, [-0.08, -0.42, 0.08, -0.42], 0.015, "#b45309");
}

function colossus(c: C, t: number) {
  const hum = Math.sin(t * 2) * 0.02;
  c.translate(0, hum);
  // 다리 (돌 블록)
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.32, 0.38);
    c.lineTo(s * 0.72, 0.38);
    c.lineTo(s * 0.78, 0.92);
    c.lineTo(s * 0.26, 0.92);
    c.closePath();
    fill(c, lin(c, s * 0.26, 0, s * 0.78, 0, [[0, "#94a3b8"], [0.5, "#64748b"], [1, "#1e293b"]]));
    limb(c, [s * 0.3, 0.62, s * 0.76, 0.62], 0.025, "#0f172a", "butt");
    glow(c, s * 0.52, 0.78, 0.03, "#7dd3fc");
  }
  // 떠 있는 팔 블록
  for (const s of [-1, 1]) {
    const fy = Math.sin(t * 2 + s) * 0.04;
    c.beginPath();
    c.moveTo(s * 0.82, -0.1 + fy);
    c.lineTo(s * 1.05, 0.0 + fy);
    c.lineTo(s * 1.0, 0.5 + fy);
    c.lineTo(s * 0.8, 0.55 + fy);
    c.closePath();
    fill(c, lin(c, s * 0.8, 0, s * 1.05, 0, [[0, "#cbd5e1"], [1, "#334155"]]));
    glow(c, s * 0.92, 0.22 + fy, 0.035, "#7dd3fc");
  }
  // 육각 몸체 (베벨)
  const hex = (r: number, ry: number) => {
    const pts: number[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      pts.push(Math.cos(a) * r, Math.sin(a) * ry);
    }
    return pts;
  };
  poly(c, hex(0.84, 0.76));
  fill(c, rad(c, 0, 0, 0.9, "#e2e8f0", "#64748b", "#0f172a"));
  poly(c, hex(0.66, 0.6));
  fill(c, rad(c, 0, 0, 0.7, "#94a3b8", "#475569", "#1e293b"));
  // 룬 문양
  c.save();
  c.strokeStyle = "rgba(125,211,252,0.9)";
  c.shadowColor = "#38bdf8";
  c.shadowBlur = 4;
  c.setLineDash([0.1, 0.07]);
  c.lineDashOffset = -t * 0.6;
  circ(c, 0, 0, 0.5);
  c.stroke();
  c.setLineDash([]);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + t * 0.4;
    c.beginPath();
    c.moveTo(Math.cos(a) * 0.38, Math.sin(a) * 0.38);
    c.lineTo(Math.cos(a) * 0.46, Math.sin(a) * 0.46);
    c.stroke();
  }
  c.restore();
  // 코어 렌즈
  const p = 0.19 + Math.sin(t * 4) * 0.025;
  circ(c, 0, 0, 0.3);
  fill(c, "#020617");
  circ(c, 0, 0, 0.3);
  c.save();
  c.clip();
  const lg = c.createRadialGradient(0, 0, 0, 0, 0, 0.3);
  lg.addColorStop(0, "#e0f2fe");
  lg.addColorStop(0.35, "#38bdf8");
  lg.addColorStop(1, "#0c4a6e");
  c.fillStyle = lg;
  circ(c, 0, 0, p * 1.4);
  c.fill();
  c.restore();
  glow(c, 0, 0, p * 0.45, "#bae6fd");
  // 머리 (관측 탑)
  rrect(c, -0.22, -1.02, 0.44, 0.3, 0.06);
  fill(c, lin(c, -0.22, 0, 0.22, 0, [[0, "#cbd5e1"], [1, "#334155"]]));
  rrect(c, -0.16, -0.92, 0.32, 0.08, 0.02);
  fill(c, "#020617", null);
  glow(c, (Math.sin(t * 1.5) * 0.1), -0.88, 0.03, "#7dd3fc");
  // 어깨 수정
  for (const s of [-1, 1]) {
    poly(c, [s * 0.62, -0.5, s * 0.72, -0.84, s * 0.82, -0.5]);
    fill(c, lin(c, 0, -0.84, 0, -0.5, [[0, "#f0f9ff"], [0.5, "#7dd3fc"], [1, "#0369a1"]]));
  }
}

function worldtree(c: C, t: number) {
  const sway = Math.sin(t * 1.5) * 0.03;
  // 뿌리 (꿈틀)
  for (const [x, y, k] of [
    [-0.95, 0.85, 0],
    [-0.5, 0.98, 1],
    [0.5, 0.98, 2],
    [0.95, 0.85, 3],
  ]) {
    const w = Math.sin(t * 2 + k) * 0.05;
    curve(c, x * 0.1, 0.45, x * 0.5, 0.5 + w, x, y, 0.13, "#4a2c17");
  }
  // 줄기 (뒤틀린)
  c.beginPath();
  c.moveTo(-0.26, 0.7);
  c.quadraticCurveTo(-0.1, 0.3, -0.2, -0.1);
  c.lineTo(0.18, -0.1);
  c.quadraticCurveTo(0.08, 0.3, 0.26, 0.7);
  c.closePath();
  fill(c, lin(c, -0.26, 0, 0.26, 0, [[0, "#7c4a2a"], [0.5, "#57361e"], [1, "#2a170a"]]));
  // 껍질 결
  for (const x of [-0.1, 0.04]) {
    c.beginPath();
    c.moveTo(x, 0.6);
    c.quadraticCurveTo(x + 0.06, 0.25, x - 0.02, -0.05);
    c.strokeStyle = "#2a170a";
    c.stroke();
  }
  // 얼굴 (줄기의 옹이)
  ell(c, -0.06, 0.2, 0.06, 0.04, 0.2);
  fill(c, "#1a0f06", null);
  ell(c, 0.08, 0.2, 0.06, 0.04, -0.2);
  fill(c, "#1a0f06", null);
  glow(c, -0.06, 0.2, 0.025, "#a3e635");
  glow(c, 0.08, 0.2, 0.025, "#a3e635");
  c.beginPath();
  c.ellipse(0.01, 0.38, 0.08, 0.05, 0, 0, Math.PI);
  c.fillStyle = "#1a0f06";
  c.fill();
  // 가지
  limb(c, [-0.15, -0.05, -0.55, -0.35], 0.08, "#57361e");
  limb(c, [0.12, -0.05, 0.52, -0.3], 0.08, "#57361e");
  // 수관 (타락한 보라 잎 덩어리)
  const blobs: [number, number, number][] = [
    [-0.55, -0.38, 0.36],
    [0.55, -0.36, 0.36],
    [0, -0.68, 0.44],
    [-0.28, -0.16, 0.32],
    [0.3, -0.12, 0.3],
    [-0.3, -0.62, 0.3],
    [0.3, -0.64, 0.3],
  ];
  for (const [x, y, r] of blobs) {
    circ(c, x + sway, y, r);
    fill(c, rad(c, x + sway, y, r, "#e9d5ff", "#9333ea", "#2e0854"));
  }
  // 잎 결
  c.save();
  c.strokeStyle = "rgba(46,8,84,0.6)";
  for (const [x, y, r] of blobs) {
    c.beginPath();
    c.arc(x + sway + r * 0.1, y + r * 0.15, r * 0.55, 0.3, 2.2);
    c.stroke();
  }
  c.restore();
  // 독 열매 · 포자
  for (const [x, y] of [
    [-0.5, -0.32],
    [0.38, -0.5],
    [0.12, -0.16],
    [-0.12, -0.74],
    [0.6, -0.22],
  ])
    glow(c, x + sway, y, 0.055, "#a3e635", "#ecfccb");
  c.save();
  c.globalAlpha *= 0.6;
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.4 + i * 0.25) % 1;
    circ(c, Math.sin(i * 2.3 + t) * 0.6, -0.5 - k * 0.6, 0.025);
    c.fillStyle = "#d9f99d";
    c.fill();
  }
  c.restore();
}

function dragon(c: C, t: number) {
  const flap = Math.sin(t * 4) * 0.16;
  const breathe = Math.sin(t * 2) * 0.015;
  const RED = ["#fca5a5", "#dc2626", "#450a0a"] as const;
  // 꼬리 — 길게 휘어 감기는 S자 + 화살촉 끝
  c.beginPath();
  c.moveTo(-0.16, 0.55);
  c.bezierCurveTo(-0.2, 1.05, 0.55, 1.12, 0.78, 0.86);
  c.lineTo(0.98, 0.9);
  c.lineTo(0.88, 0.74);
  c.lineTo(0.72, 0.78);
  c.bezierCurveTo(0.5, 0.94, 0.12, 0.9, 0.16, 0.5);
  c.closePath();
  fill(c, lin(c, 0, 0.5, 0.9, 1, [[0, "#ef4444"], [0.6, "#991b1b"], [1, "#450a0a"]]));
  // 날개 — 막은 빛이 비치는 반투명 그라디언트, 뼈는 굵은 곡선
  for (const sd of [-1, 1]) {
    const tipX = sd * 1.32;
    const tipY = -0.72 - flap;
    const elbowX = sd * 0.7;
    const elbowY = -0.5 - flap * 0.6;
    c.beginPath();
    c.moveTo(sd * 0.2, -0.18);
    c.quadraticCurveTo(elbowX, elbowY - 0.12, tipX, tipY);
    c.quadraticCurveTo(sd * 1.22, -0.2, sd * 1.18, 0.18 - flap * 0.3);
    c.quadraticCurveTo(sd * 1.0, 0.0, sd * 0.9, 0.3 - flap * 0.2);
    c.quadraticCurveTo(sd * 0.74, 0.08, sd * 0.6, 0.32 - flap * 0.1);
    c.quadraticCurveTo(sd * 0.46, 0.12, sd * 0.32, 0.3);
    c.quadraticCurveTo(sd * 0.26, 0.08, sd * 0.18, 0.12);
    c.closePath();
    const mg = c.createRadialGradient(elbowX, elbowY, 0.05, sd * 0.7, -0.1, 0.8);
    mg.addColorStop(0, "#fb7185");
    mg.addColorStop(0.45, "#be123c");
    mg.addColorStop(1, "#4c0519");
    fill(c, mg);
    // 막 결 (밝은 혈관)
    c.save();
    c.globalAlpha *= 0.45;
    c.strokeStyle = "#fecdd3";
    c.lineWidth *= 0.6;
    for (const [ex, ey] of [
      [1.18, 0.18 - flap * 0.3],
      [0.9, 0.3 - flap * 0.2],
      [0.6, 0.32 - flap * 0.1],
    ]) {
      c.beginPath();
      c.moveTo(elbowX + sd * 0.04, elbowY + 0.06);
      c.quadraticCurveTo(sd * (ex - 0.08), (elbowY + ey) / 2, sd * ex, ey);
      c.stroke();
    }
    c.restore();
    // 날개 뼈 (팔 + 손가락)
    c.save();
    c.lineCap = "round";
    c.strokeStyle = "#3b0a0a";
    c.lineWidth *= 2.4;
    c.beginPath();
    c.moveTo(sd * 0.2, -0.18);
    c.quadraticCurveTo(elbowX, elbowY - 0.12, tipX, tipY);
    c.stroke();
    c.lineWidth *= 0.5;
    for (const [ex, ey] of [
      [1.18, 0.18 - flap * 0.3],
      [0.9, 0.3 - flap * 0.2],
      [0.6, 0.32 - flap * 0.1],
    ]) {
      c.beginPath();
      c.moveTo(elbowX, elbowY);
      c.lineTo(sd * ex, ey);
      c.stroke();
    }
    c.restore();
    // 엄지 발톱
    poly(c, [elbowX, elbowY - 0.04, elbowX + sd * 0.05, elbowY - 0.2, elbowX + sd * 0.11, elbowY - 0.05]);
    fill(c, "#fef3c7");
  }
  // 뒷다리 (굵은 허벅지 + 발톱)
  for (const sd of [-1, 1]) {
    ell(c, sd * 0.3, 0.58, 0.2, 0.26, sd * 0.35);
    fill(c, rad(c, sd * 0.3, 0.55, 0.28, RED[0], RED[1], RED[2]));
    ell(c, sd * 0.36, 0.84, 0.13, 0.06);
    fill(c, "#7f1d1d");
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.moveTo(sd * 0.36 + i * 0.06 - 0.02, 0.86);
      c.quadraticCurveTo(sd * 0.36 + i * 0.07, 0.98, sd * 0.36 + i * 0.07 + 0.03, 0.88);
      c.closePath();
      fill(c, "#fffbeb");
    }
  }
  // 몸통 (가슴이 부푼 배 모양)
  c.beginPath();
  c.moveTo(-0.22, -0.2);
  c.bezierCurveTo(-0.5, -0.05, -0.5, 0.6, -0.12, 0.74);
  c.quadraticCurveTo(0, 0.78, 0.12, 0.74);
  c.bezierCurveTo(0.5, 0.6, 0.5, -0.05, 0.22, -0.2);
  c.closePath();
  fill(c, rad(c, 0, 0.22 + breathe, 0.6, RED[0], RED[1], RED[2]));
  // 등 비늘 (반달 무늬)
  c.save();
  c.strokeStyle = "rgba(69,10,10,0.55)";
  c.lineWidth *= 0.6;
  for (let row = 0; row < 4; row++) {
    for (const sd of [-1, 1]) {
      const x = sd * (0.3 - row * 0.015);
      const y = 0.02 + row * 0.15;
      c.beginPath();
      c.arc(x, y, 0.05, 0.2, Math.PI - 0.2);
      c.stroke();
    }
  }
  c.restore();
  // 배 비늘판 (금빛, 아래로 갈수록 좁아짐)
  for (let i = 0; i < 6; i++) {
    const y = -0.1 + i * 0.12 + breathe;
    const w = 0.19 - Math.abs(i - 2) * 0.022;
    c.beginPath();
    c.moveTo(-w, y);
    c.quadraticCurveTo(0, y - 0.03, w, y);
    c.quadraticCurveTo(w * 0.95, y + 0.1, 0, y + 0.115);
    c.quadraticCurveTo(-w * 0.95, y + 0.1, -w, y);
    c.closePath();
    fill(c, lin(c, 0, y, 0, y + 0.11, [[0, "#fff7d6"], [0.5, "#fbbf24"], [1, "#b45309"]]));
  }
  // 앞발 (가슴 앞에 모은 발톱)
  for (const sd of [-1, 1]) {
    limb(c, [sd * 0.3, 0.06, sd * 0.36, 0.28, sd * 0.24, 0.4], 0.11, "#b91c1c");
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.moveTo(sd * 0.24 + i * 0.035, 0.42);
      c.quadraticCurveTo(sd * 0.2 + i * 0.04, 0.5, sd * 0.18 + i * 0.04, 0.46);
      c.lineTo(sd * 0.21 + i * 0.035, 0.4);
      c.closePath();
      fill(c, "#fffbeb", null);
    }
  }
  // 목 (비늘판 이어짐)
  c.beginPath();
  c.moveTo(-0.17, -0.18);
  c.quadraticCurveTo(-0.24, -0.46, -0.15, -0.62);
  c.lineTo(0.15, -0.62);
  c.quadraticCurveTo(0.24, -0.46, 0.17, -0.18);
  c.closePath();
  fill(c, rad(c, 0, -0.4, 0.32, RED[0], RED[1], RED[2]));
  for (let i = 0; i < 3; i++) {
    const y = -0.58 + i * 0.13;
    c.beginPath();
    c.moveTo(-0.08, y);
    c.quadraticCurveTo(0, y - 0.02, 0.08, y);
    c.quadraticCurveTo(0.07, y + 0.09, 0, y + 0.1);
    c.quadraticCurveTo(-0.07, y + 0.09, -0.08, y);
    c.closePath();
    fill(c, lin(c, 0, y, 0, y + 0.1, [[0, "#fde68a"], [1, "#d97706"]]), null);
  }
  // 뿔 — 뒤로 길게 휘고 마디가 있음
  for (const sd of [-1, 1]) {
    c.beginPath();
    c.moveTo(sd * 0.1, -0.86);
    c.bezierCurveTo(sd * 0.28, -0.98, sd * 0.42, -1.08, sd * 0.46, -1.24);
    c.bezierCurveTo(sd * 0.34, -1.06, sd * 0.24, -0.96, sd * 0.2, -0.78);
    c.closePath();
    fill(c, lin(c, 0, -1.24, 0, -0.78, [[0, "#fffbeb"], [0.5, "#d6c08a"], [1, "#6b4a1c"]]));
    // 볼 가시
    poly(c, [sd * 0.2, -0.66, sd * 0.38, -0.7, sd * 0.22, -0.6]);
    fill(c, "#fca5a5");
  }
  // 머리 — 넓은 이마 · 앞으로 좁아지는 주둥이 · 두꺼운 턱
  c.beginPath();
  c.moveTo(-0.25, -0.86);
  c.bezierCurveTo(-0.1, -0.98, 0.1, -0.98, 0.25, -0.86);
  c.bezierCurveTo(0.3, -0.74, 0.24, -0.62, 0.15, -0.54);
  c.quadraticCurveTo(0.08, -0.44, 0, -0.43);
  c.quadraticCurveTo(-0.08, -0.44, -0.15, -0.54);
  c.bezierCurveTo(-0.24, -0.62, -0.3, -0.74, -0.25, -0.86);
  c.closePath();
  fill(c, rad(c, 0, -0.74, 0.32, "#fecaca", "#dc2626", "#450a0a"));
  // 주둥이 윗면 밝은 판 + 이빨
  c.beginPath();
  c.moveTo(-0.09, -0.66);
  c.quadraticCurveTo(0, -0.7, 0.09, -0.66);
  c.lineTo(0.06, -0.5);
  c.quadraticCurveTo(0, -0.47, -0.06, -0.5);
  c.closePath();
  fill(c, "rgba(254,202,202,0.55)", null);
  for (const sd of [-1, 1]) {
    poly(c, [sd * 0.1, -0.52, sd * 0.07, -0.44, sd * 0.05, -0.52]);
    fill(c, "#fffbeb");
  }
  // 콧구멍 + 콧김 연기 (불씨 섞임)
  for (const sd of [-1, 1]) {
    ell(c, sd * 0.045, -0.53, 0.022, 0.014, sd * 0.4);
    fill(c, INK, null);
  }
  c.save();
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.7 + i * 0.25) % 1;
    c.globalAlpha = 0.45 * (1 - k);
    circ(c, Math.sin(i * 3 + t) * 0.06, -0.5 - k * 0.36, 0.025 + k * 0.06);
    c.fillStyle = i % 2 ? "#a8a29e" : "#fb923c";
    c.fill();
  }
  c.restore();
  // 눈썹 능선 + 빛나는 눈
  for (const sd of [-1, 1]) {
    poly(c, [sd * 0.03, -0.8, sd * 0.24, -0.86, sd * 0.22, -0.76]);
    fill(c, "#7f1d1d", null);
  }
  c.save();
  c.globalCompositeOperation = "lighter";
  for (const sd of [-1, 1]) {
    const g = c.createRadialGradient(sd * 0.12, -0.74, 0, sd * 0.12, -0.74, 0.12);
    g.addColorStop(0, "rgba(253,224,71,0.7)");
    g.addColorStop(1, "rgba(253,224,71,0)");
    c.fillStyle = g;
    circ(c, sd * 0.12, -0.74, 0.12);
    c.fill();
  }
  c.restore();
  evilEye(c, -0.12, -0.74, 0.05, "#fde047", 0.35);
  evilEye(c, 0.12, -0.74, 0.05, "#fde047", -0.35);
  spec(c, -0.16, -0.02, 0.1, 0.05, 0.35);
  spec(c, -0.1, -0.86, 0.06, 0.025, 0.5);
}

/* ------------------------------------------------------------------ */
/* 모험가                                                               */
/* ------------------------------------------------------------------ */

/** 사람 기본 — 다리 · 부츠 · 몸통 · 팔 */
function humanBase(c: C, t: number, tunic: [string, string, string], pants: string, boots: string, opts: { robe?: boolean; belt?: string } = {}) {
  const step = Math.sin(t * 7) * 0.05;
  if (!opts.robe) {
    limb(c, [-0.14, 0.45, -0.16 + step, 0.82], 0.16, pants);
    limb(c, [0.14, 0.45, 0.16 - step, 0.82], 0.16, pants);
    foot(c, -0.18 + step, 0.88, 0.13, boots);
    foot(c, 0.18 - step, 0.88, 0.13, boots);
  }
  if (opts.robe) {
    c.beginPath();
    c.moveTo(-0.3, -0.05);
    c.lineTo(0.3, -0.05);
    c.quadraticCurveTo(0.5, 0.45, 0.56, 0.9);
    c.quadraticCurveTo(0, 0.98, -0.56, 0.9);
    c.quadraticCurveTo(-0.5, 0.45, -0.3, -0.05);
    c.closePath();
  } else {
    c.beginPath();
    c.moveTo(-0.32, -0.05);
    c.lineTo(0.32, -0.05);
    c.lineTo(0.38, 0.55);
    c.quadraticCurveTo(0, 0.62, -0.38, 0.55);
    c.closePath();
  }
  fill(c, rad(c, 0, 0.3, 0.6, tunic[0], tunic[1], tunic[2]));
  if (opts.belt) {
    limb(c, [-0.36, 0.36, 0.36, 0.36], 0.07, opts.belt, "butt");
    rrect(c, -0.06, 0.32, 0.12, 0.08, 0.015);
    fill(c, "#eab308");
  }
}

function humanHead(c: C, y: number, r: number, hair: string | null, skin = "#f6cfa8") {
  ell(c, 0, y, r, r * 1.02);
  fill(c, rad(c, 0, y, r, "#fff1e2", skin, "#b9825a"));
  // 볼 터치
  c.save();
  c.fillStyle = "rgba(244,114,114,0.3)";
  for (const s of [-1, 1]) {
    ell(c, s * r * 0.52, y + r * 0.32, r * 0.16, r * 0.1);
    c.fill();
  }
  c.restore();
  cartoonEye(c, -r * 0.33, y + r * 0.05, r * 0.17, "#3b2a1a");
  cartoonEye(c, r * 0.33, y + r * 0.05, r * 0.17, "#3b2a1a");
  if (hair) {
    c.beginPath();
    c.moveTo(-r * 1.02, y + r * 0.1);
    c.quadraticCurveTo(-r * 1.1, y - r * 1.15, 0, y - r * 1.05);
    c.quadraticCurveTo(r * 1.1, y - r * 1.15, r * 1.02, y + r * 0.1);
    c.quadraticCurveTo(r * 0.7, y - r * 0.5, r * 0.15, y - r * 0.45);
    c.lineTo(0, y - r * 0.3);
    c.lineTo(-r * 0.2, y - r * 0.5);
    c.quadraticCurveTo(-r * 0.75, y - r * 0.45, -r * 1.02, y + r * 0.1);
    c.closePath();
    fill(c, rad(c, 0, y - r * 0.6, r, hair, hair, "#1c1208"));
    spec(c, -r * 0.4, y - r * 0.7, r * 0.25, r * 0.08, 0.35, -0.3);
  }
}

function hand(c: C, x: number, y: number, r = 0.075, skin = "#f6cfa8") {
  circ(c, x, y, r);
  fill(c, rad(c, x, y, r, "#fff1e2", skin, "#b9825a"));
}

function sword(c: C, x: number, y: number, ang: number, len = 0.7, blade = "#f1f5f9", hilt = "#a16207") {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  poly(c, [-0.05, 0, 0.05, 0, 0.045, -len, 0, -len - 0.1, -0.045, -len]);
  fill(c, lin(c, -0.05, 0, 0.05, 0, [[0, "#ffffff"], [0.45, blade], [1, "#64748b"]]));
  limb(c, [0, -0.05, 0, -len + 0.05], 0.012, "rgba(100,116,139,0.6)");
  limb(c, [-0.15, 0, 0.15, 0], 0.055, hilt, "butt");
  limb(c, [0, 0.02, 0, 0.16], 0.05, "#451a03", "butt");
  circ(c, 0, 0.18, 0.04);
  fill(c, "#eab308");
  c.restore();
}

function recruit(c: C, t: number) {
  humanBase(c, t, ["#d6d3a8", "#a3a380", "#4d4d33"], "#5b4a32", "#3f2a14", { belt: "#78350f" });
  // 가죽 조끼
  poly(c, [-0.3, 0.0, -0.06, 0.0, -0.1, 0.5, -0.34, 0.5]);
  fill(c, "#92400e");
  poly(c, [0.3, 0.0, 0.06, 0.0, 0.1, 0.5, 0.34, 0.5]);
  fill(c, "#92400e");
  hand(c, -0.4, 0.4);
  humanHead(c, -0.32, 0.3, "#a16207");
  // 냄비 투구
  c.beginPath();
  c.ellipse(0, -0.48, 0.36, 0.2, 0, Math.PI, 0);
  c.closePath();
  fill(c, rad(c, 0, -0.55, 0.36, "#e5e7eb", "#9ca3af", "#4b5563"));
  limb(c, [-0.4, -0.48, 0.4, -0.48], 0.05, "#6b7280", "butt");
  // 창
  c.save();
  c.translate(0.42, 0.42);
  c.rotate(-0.12 + Math.sin(t * 5) * 0.05);
  limb(c, [0, 0.36, 0, -0.95], 0.065, "#92400e");
  poly(c, [-0.08, -0.9, 0.08, -0.9, 0.05, -1.05, 0, -1.2, -0.05, -1.05]);
  fill(c, lin(c, -0.08, 0, 0.08, 0, [[0, "#ffffff"], [1, "#94a3b8"]]));
  limb(c, [-0.06, -0.88, 0.06, -0.88], 0.04, "#7f1d1d", "butt");
  c.restore();
  hand(c, 0.42, 0.38);
}

function knight(c: C, t: number) {
  humanBase(c, t, ["#e2e8f0", "#94a3b8", "#334155"], "#64748b", "#334155");
  // 흉갑 디테일
  c.beginPath();
  c.moveTo(-0.24, 0.0);
  c.quadraticCurveTo(0, 0.08, 0.24, 0.0);
  c.lineTo(0.2, 0.4);
  c.quadraticCurveTo(0, 0.48, -0.2, 0.4);
  c.closePath();
  fill(c, rad(c, 0, 0.15, 0.35, "#ffffff", "#cbd5e1", "#475569"));
  limb(c, [0, 0.04, 0, 0.42], 0.015, "#475569");
  // 서코트 (붉은 천)
  poly(c, [-0.12, 0.42, 0.12, 0.42, 0.16, 0.66, 0, 0.6, -0.16, 0.66]);
  fill(c, "#b91c1c");
  // 견갑
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(s * 0.34, 0.02, 0.17, 0.12, s * 0.3, 0, Math.PI * 2);
    fill(c, rad(c, s * 0.34, 0.0, 0.18, "#ffffff", "#cbd5e1", "#475569"));
  }
  // 투구 (그레이트 헬름)
  c.beginPath();
  c.moveTo(-0.3, -0.12);
  c.lineTo(-0.32, -0.5);
  c.quadraticCurveTo(0, -0.8, 0.32, -0.5);
  c.lineTo(0.3, -0.12);
  c.quadraticCurveTo(0, -0.04, -0.3, -0.12);
  c.closePath();
  fill(c, rad(c, 0, -0.4, 0.42, "#ffffff", "#cbd5e1", "#334155"));
  rrect(c, -0.24, -0.42, 0.48, 0.07, 0.02);
  fill(c, "#0f172a", null);
  limb(c, [0, -0.35, 0, -0.14], 0.03, "#475569");
  for (const y of [-0.28, -0.2]) for (const s of [-1, 1]) {
    circ(c, s * 0.12, y, 0.018);
    c.fillStyle = "#0f172a";
    c.fill();
  }
  spec(c, -0.15, -0.58, 0.08, 0.04, 0.7);
  // 깃털
  c.beginPath();
  c.moveTo(0.02, -0.7);
  c.quadraticCurveTo(0.25, -1.05, 0.42, -0.9 + Math.sin(t * 4) * 0.03);
  c.quadraticCurveTo(0.22, -0.88, 0.1, -0.66);
  c.closePath();
  fill(c, rad(c, 0.2, -0.85, 0.25, "#fca5a5", "#dc2626", "#7f1d1d"));
  // 방패 (문장)
  c.beginPath();
  c.moveTo(-0.82, 0.0);
  c.lineTo(-0.36, 0.0);
  c.lineTo(-0.36, 0.38);
  c.quadraticCurveTo(-0.4, 0.7, -0.59, 0.82);
  c.quadraticCurveTo(-0.78, 0.7, -0.82, 0.38);
  c.closePath();
  fill(c, rad(c, -0.6, 0.3, 0.5, "#fca5a5", "#dc2626", "#7f1d1d"));
  c.beginPath();
  c.moveTo(-0.76, 0.06);
  c.lineTo(-0.42, 0.06);
  c.lineTo(-0.42, 0.38);
  c.quadraticCurveTo(-0.45, 0.62, -0.59, 0.73);
  c.quadraticCurveTo(-0.73, 0.62, -0.76, 0.38);
  c.closePath();
  c.strokeStyle = "#fde68a";
  c.stroke();
  // 사자 문장 (간단)
  poly(c, [-0.59, 0.18, -0.52, 0.32, -0.59, 0.5, -0.66, 0.32]);
  fill(c, "#fde68a", null);
  // 검
  sword(c, 0.46, 0.42, -0.25 + Math.sin(t * 4) * 0.08, 0.72);
  hand(c, 0.46, 0.42, 0.08, "#cbd5e1");
}

function archer(c: C, t: number, ranger: boolean) {
  const cloakHi = ranger ? "#4ade80" : "#86efac";
  const cloak = ranger ? "#166534" : "#16a34a";
  const cloakLo = ranger ? "#022c16" : "#052e16";
  humanBase(c, t, ["#d6b98c", "#a1793f", "#4a3416"], "#3f3f46", "#3f2a14", { belt: "#451a03" });
  // 망토
  c.beginPath();
  c.moveTo(-0.34, -0.1);
  c.quadraticCurveTo(-0.55, 0.4, -0.5, 0.75);
  c.lineTo(-0.2, 0.62);
  c.lineTo(-0.26, 0.05);
  c.closePath();
  fill(c, rad(c, -0.4, 0.3, 0.5, cloakHi, cloak, cloakLo));
  // 화살통 (등)
  c.save();
  c.translate(-0.36, 0.1);
  c.rotate(-0.4);
  rrect(c, -0.08, -0.15, 0.16, 0.5, 0.05);
  fill(c, lin(c, -0.08, 0, 0.08, 0, [[0, "#b45309"], [1, "#451a03"]]));
  for (const dx of [-0.04, 0.03]) {
    limb(c, [dx, -0.15, dx, -0.32], 0.02, "#d6d3d1");
    poly(c, [dx - 0.04, -0.3, dx, -0.42, dx + 0.04, -0.3]);
    fill(c, ranger ? "#fbbf24" : "#ef4444", null);
  }
  c.restore();
  humanHead(c, -0.3, 0.29, ranger ? "#d97706" : "#78350f");
  // 후드
  c.beginPath();
  c.moveTo(-0.36, -0.2);
  c.quadraticCurveTo(-0.42, -0.72, 0.02, -0.8);
  c.quadraticCurveTo(0.2, -0.82, 0.38, -0.66);
  c.quadraticCurveTo(0.42, -0.4, 0.36, -0.2);
  c.quadraticCurveTo(0.3, -0.55, 0, -0.56);
  c.quadraticCurveTo(-0.3, -0.55, -0.36, -0.2);
  c.closePath();
  fill(c, rad(c, 0, -0.55, 0.45, cloakHi, cloak, cloakLo));
  if (ranger) {
    // 은빛 깃털 장식
    poly(c, [0.3, -0.66, 0.5, -0.9, 0.42, -0.62]);
    fill(c, "#e5e7eb");
    glow(c, 0, 0.0, 0.04, "#fbbf24");
  }
  // 활 (당기는 중)
  const pull = (Math.sin(t * 2.5) * 0.5 + 0.5) * 0.12;
  c.save();
  c.translate(0.52, 0.22);
  c.beginPath();
  c.moveTo(-0.05, -0.56);
  c.quadraticCurveTo(0.32, 0, -0.05, 0.56);
  const lw = c.lineWidth;
  c.lineWidth = lw * 3.4;
  c.strokeStyle = INK;
  c.stroke();
  c.lineWidth = lw * 2;
  c.strokeStyle = ranger ? "#e5e7eb" : "#a16207";
  c.stroke();
  c.lineWidth = lw;
  c.beginPath();
  c.moveTo(-0.05, -0.56);
  c.lineTo(-0.18 - pull, 0);
  c.lineTo(-0.05, 0.56);
  c.strokeStyle = "#f5f5f4";
  c.stroke();
  // 화살
  limb(c, [-0.18 - pull, 0, 0.32, 0], 0.02, "#d6d3d1");
  poly(c, [0.32, -0.04, 0.42, 0, 0.32, 0.04]);
  fill(c, "#e5e7eb");
  c.restore();
  hand(c, 0.52 + 0.15, 0.22);
  hand(c, 0.34 - pull, 0.22);
}

function caster(c: C, t: number, arch: boolean) {
  const robe: [string, string, string] = arch ? ["#d8b4fe", "#7e22ce", "#2e0854"] : ["#93c5fd", "#1d4ed8", "#0b1a4a"];
  humanBase(c, t, robe, "#000", "#000", { robe: true });
  // 로브 앞단 장식
  limb(c, [0, 0.0, 0, 0.9], 0.08, arch ? "#eab308" : "#fbbf24", "butt");
  for (let i = 0; i < 3; i++) {
    poly(c, [0, 0.2 + i * 0.22, 0.04, 0.26 + i * 0.22, 0, 0.32 + i * 0.22, -0.04, 0.26 + i * 0.22]);
    fill(c, arch ? "#7e22ce" : "#1d4ed8", null);
  }
  // 소매
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.28, 0.0);
    c.quadraticCurveTo(s * 0.52, 0.2, s * 0.5, 0.42);
    c.lineTo(s * 0.32, 0.4);
    c.closePath();
    fill(c, rad(c, s * 0.4, 0.2, 0.3, robe[0], robe[1], robe[2]));
  }
  humanHead(c, -0.28, 0.27, null);
  // 수염
  c.beginPath();
  c.moveTo(-0.2, -0.2);
  c.quadraticCurveTo(-0.16, 0.18, 0, 0.3);
  c.quadraticCurveTo(0.16, 0.18, 0.2, -0.2);
  c.quadraticCurveTo(0, -0.1, -0.2, -0.2);
  c.closePath();
  fill(c, rad(c, 0, 0.0, 0.3, "#ffffff", "#e5e7eb", "#9ca3af"));
  // 고깔모자 (꺾인)
  ell(c, 0, -0.48, 0.5, 0.13);
  fill(c, rad(c, 0, -0.5, 0.5, robe[0], robe[1], robe[2]));
  c.beginPath();
  c.moveTo(-0.28, -0.5);
  c.quadraticCurveTo(-0.12, -0.9, 0.1, -1.02);
  c.quadraticCurveTo(0.3, -1.08, 0.44, -0.96);
  c.quadraticCurveTo(0.24, -0.9, 0.24, -0.78);
  c.lineTo(0.28, -0.5);
  c.closePath();
  fill(c, rad(c, 0, -0.75, 0.5, robe[0], robe[1], robe[2]));
  limb(c, [-0.27, -0.56, 0.27, -0.56], 0.05, arch ? "#eab308" : "#fbbf24", "butt");
  // 별 장식
  glow(c, 0.02, -0.74, 0.035, arch ? "#fde047" : "#e0f2fe");
  // 지팡이 + 수정
  limb(c, [-0.55, 0.9, -0.55, -0.32], 0.07, "#5b3a1a");
  for (const s of [-1, 1]) curve(c, -0.55, -0.3, -0.55 + s * 0.14, -0.42, -0.55 + s * 0.04, -0.58, 0.03, "#5b3a1a");
  const p = 0.1 + Math.sin(t * 5) * 0.02;
  poly(c, [-0.55, -0.62, -0.49, -0.48, -0.55, -0.36, -0.61, -0.48]);
  fill(c, arch ? "#e879f9" : "#93c5fd");
  glow(c, -0.55, -0.48, p, arch ? "rgba(232,121,249,0.9)" : "rgba(147,197,253,0.9)");
  hand(c, -0.5, 0.36);
  hand(c, 0.46, 0.4);
  if (arch) {
    // 떠다니는 마법서
    c.save();
    c.translate(0.62, 0.05 + Math.sin(t * 2) * 0.05);
    c.rotate(-0.2);
    rrect(c, -0.16, -0.12, 0.32, 0.22, 0.03);
    fill(c, "#7f1d1d");
    rrect(c, -0.14, -0.1, 0.28, 0.17, 0.02);
    fill(c, "#fef3c7", null);
    limb(c, [0, -0.1, 0, 0.07], 0.01, "#a16207");
    c.restore();
  }
}

function healer(c: C, t: number, saint: boolean) {
  humanBase(c, t, ["#ffffff", "#f5f5f4", "#a8a29e"], "#000", "#000", { robe: true });
  // 스톨라 (금/초록)
  const st = saint ? "#eab308" : "#16a34a";
  for (const s of [-1, 1]) limb(c, [s * 0.14, 0.0, s * 0.18, 0.86], 0.08, st, "butt");
  // 십자
  rrect(c, -0.05, 0.25, 0.1, 0.32, 0.02);
  fill(c, saint ? "#fde047" : "#22c55e");
  rrect(c, -0.15, 0.34, 0.3, 0.09, 0.02);
  fill(c, saint ? "#fde047" : "#22c55e");
  if (saint) {
    c.save();
    c.globalCompositeOperation = "lighter";
    const g = c.createRadialGradient(0, -0.75, 0, 0, -0.75, 0.6);
    g.addColorStop(0, "rgba(253,224,71,0.45)");
    g.addColorStop(1, "rgba(253,224,71,0)");
    c.fillStyle = g;
    circ(c, 0, -0.75, 0.6);
    c.fill();
    c.restore();
    ell(c, 0, -0.78, 0.34, 0.1);
    c.save();
    const lw = c.lineWidth;
    c.lineWidth = lw * 3;
    c.strokeStyle = "#fde047";
    c.shadowColor = "#fde047";
    c.shadowBlur = 6;
    c.stroke();
    c.restore();
  }
  humanHead(c, -0.28, 0.27, saint ? "#fbbf24" : "#a16207");
  // 베일
  c.beginPath();
  c.moveTo(-0.34, 0.05);
  c.quadraticCurveTo(-0.42, -0.62, 0, -0.66);
  c.quadraticCurveTo(0.42, -0.62, 0.34, 0.05);
  c.quadraticCurveTo(0.3, -0.35, 0.24, -0.42);
  c.quadraticCurveTo(0, -0.5, -0.24, -0.42);
  c.quadraticCurveTo(-0.3, -0.35, -0.34, 0.05);
  c.closePath();
  fill(c, rad(c, 0, -0.4, 0.5, "#ffffff", saint ? "#fef9c3" : "#f5f5f4", saint ? "#ca8a04" : "#a8a29e"));
  // 지팡이 (성배 머리)
  limb(c, [0.48, 0.9, 0.48, -0.25], 0.06, saint ? "#fef3c7" : "#a16207");
  circ(c, 0.48, -0.34, 0.1);
  fill(c, saint ? "#fde047" : "#e5e7eb");
  glow(c, 0.48, -0.34, 0.05 + Math.sin(t * 4) * 0.01, saint ? "#fef08a" : "#86efac");
  hand(c, 0.44, 0.34);
  // 기도 손 (빛)
  hand(c, -0.36, 0.3);
  const k = (t * 0.9) % 1;
  c.save();
  c.globalAlpha *= 0.8 * (1 - k);
  glow(c, -0.36, 0.2 - k * 0.5, 0.04, saint ? "#fef08a" : "#86efac");
  c.restore();
}

function thief(c: C, t: number) {
  humanBase(c, t, ["#71717a", "#3f3f46", "#09090b"], "#27272a", "#18181b", { belt: "#451a03" });
  // 금화 주머니
  circ(c, 0.22, 0.48, 0.1);
  fill(c, rad(c, 0.22, 0.48, 0.1, "#fde68a", "#ca8a04", "#713f12"));
  limb(c, [0.17, 0.39, 0.27, 0.39], 0.03, "#451a03", "butt");
  humanHead(c, -0.3, 0.28, null);
  // 두건 + 복면
  c.beginPath();
  c.moveTo(-0.32, -0.12);
  c.quadraticCurveTo(-0.38, -0.7, 0, -0.72);
  c.quadraticCurveTo(0.38, -0.7, 0.32, -0.12);
  c.lineTo(0.3, -0.32);
  c.lineTo(-0.3, -0.32);
  c.closePath();
  fill(c, rad(c, 0, -0.45, 0.45, "#71717a", "#3f3f46", "#09090b"));
  c.beginPath();
  c.moveTo(-0.3, -0.2);
  c.lineTo(0.3, -0.2);
  c.quadraticCurveTo(0.28, 0.02, 0, 0.04);
  c.quadraticCurveTo(-0.28, 0.02, -0.3, -0.2);
  c.closePath();
  fill(c, rad(c, 0, -0.1, 0.3, "#52525b", "#27272a", "#09090b"));
  // 두건 꼬리
  c.beginPath();
  c.moveTo(-0.3, -0.5);
  c.quadraticCurveTo(-0.6, -0.55 + Math.sin(t * 6) * 0.05, -0.72, -0.4);
  c.quadraticCurveTo(-0.55, -0.45, -0.3, -0.38);
  c.closePath();
  fill(c, "#3f3f46");
  // 단검 두 자루
  for (const sx of [-1, 1]) {
    c.save();
    c.translate(sx * 0.44, 0.4);
    c.rotate(sx * (0.6 + Math.sin(t * 7 + sx) * 0.15));
    poly(c, [-0.035, 0, 0.035, 0, 0.02, -0.4, 0, -0.48, -0.02, -0.4]);
    fill(c, lin(c, -0.04, 0, 0.04, 0, [[0, "#ffffff"], [1, "#94a3b8"]]));
    limb(c, [-0.08, 0, 0.08, 0], 0.035, "#7f1d1d", "butt");
    c.restore();
    hand(c, sx * 0.44, 0.4, 0.065);
  }
}

function shieldbearer(c: C, t: number) {
  humanBase(c, t, ["#cbd5e1", "#64748b", "#1e293b"], "#475569", "#1e293b");
  humanHead(c, -0.32, 0.28, null);
  // 투구 (뺨 가리개)
  c.beginPath();
  c.moveTo(-0.32, -0.15);
  c.quadraticCurveTo(-0.36, -0.72, 0, -0.74);
  c.quadraticCurveTo(0.36, -0.72, 0.32, -0.15);
  c.lineTo(0.2, -0.15);
  c.lineTo(0.2, -0.4);
  c.lineTo(-0.2, -0.4);
  c.lineTo(-0.2, -0.15);
  c.closePath();
  fill(c, rad(c, 0, -0.5, 0.42, "#f1f5f9", "#94a3b8", "#334155"));
  limb(c, [0, -0.72, 0, -0.42], 0.04, "#64748b", "butt");
  // 탑 실드 (앞)
  rrect(c, -0.2, -0.2, 0.78, 1.08, 0.12);
  fill(c, lin(c, -0.2, 0, 0.58, 0, [[0, "#e2e8f0"], [0.4, "#94a3b8"], [1, "#334155"]]));
  rrect(c, -0.12, -0.12, 0.62, 0.92, 0.08);
  c.strokeStyle = "#475569";
  c.stroke();
  for (const [x, y] of [
    [-0.08, -0.08],
    [0.46, -0.08],
    [-0.08, 0.76],
    [0.46, 0.76],
  ]) {
    circ(c, x, y, 0.03);
    fill(c, "#f8fafc", null);
  }
  // 성채 문양
  poly(c, [0.04, 0.22, 0.34, 0.22, 0.34, 0.5, 0.04, 0.5]);
  fill(c, "#1d4ed8");
  for (let i = 0; i < 3; i++) {
    rrect(c, 0.05 + i * 0.11, 0.14, 0.07, 0.09, 0.01);
    fill(c, "#1d4ed8");
  }
  spec(c, 0.0, 0.0, 0.08, 0.2, 0.35, 0);
}

function paladin(c: C, t: number) {
  // 망토
  c.beginPath();
  c.moveTo(-0.32, -0.08);
  c.lineTo(0.32, -0.08);
  c.quadraticCurveTo(0.7, 0.5, 0.66 + Math.sin(t * 3) * 0.03, 0.94);
  c.quadraticCurveTo(0, 0.86, -0.66, 0.94);
  c.quadraticCurveTo(-0.7, 0.5, -0.32, -0.08);
  c.closePath();
  fill(c, rad(c, 0, 0.4, 0.8, "#ffffff", "#e5e7eb", "#9ca3af"));
  humanBase(c, t, ["#fef3c7", "#fbbf24", "#92400e"], "#b45309", "#78350f");
  // 흉갑 문양 (태양)
  circ(c, 0, 0.22, 0.1);
  fill(c, "#fffbeb");
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    limb(c, [Math.cos(a) * 0.12, 0.22 + Math.sin(a) * 0.12, Math.cos(a) * 0.17, 0.22 + Math.sin(a) * 0.17], 0.02, "#fffbeb");
  }
  // 견갑
  for (const s of [-1, 1]) {
    ell(c, s * 0.36, 0.0, 0.18, 0.13, s * 0.3);
    fill(c, rad(c, s * 0.36, -0.02, 0.2, "#fffbeb", "#fbbf24", "#92400e"));
  }
  // 황금 투구 (날개 장식)
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.26, -0.5);
    c.quadraticCurveTo(s * 0.56, -0.7, s * 0.6, -0.92);
    c.quadraticCurveTo(s * 0.44, -0.72, s * 0.3, -0.66);
    c.closePath();
    fill(c, rad(c, s * 0.45, -0.7, 0.25, "#ffffff", "#e5e7eb", "#9ca3af"));
  }
  c.beginPath();
  c.moveTo(-0.3, -0.12);
  c.lineTo(-0.32, -0.5);
  c.quadraticCurveTo(0, -0.82, 0.32, -0.5);
  c.lineTo(0.3, -0.12);
  c.quadraticCurveTo(0, -0.04, -0.3, -0.12);
  c.closePath();
  fill(c, rad(c, 0, -0.4, 0.42, "#fffbeb", "#fbbf24", "#78350f"));
  // T자 바이저
  rrect(c, -0.22, -0.42, 0.44, 0.07, 0.02);
  fill(c, "#451a03", null);
  rrect(c, -0.035, -0.42, 0.07, 0.26, 0.02);
  fill(c, "#451a03", null);
  spec(c, -0.15, -0.58, 0.08, 0.04, 0.7);
  // 탑 실드
  rrect(c, -0.9, -0.08, 0.52, 0.94, 0.12);
  fill(c, lin(c, -0.9, 0, -0.38, 0, [[0, "#ffffff"], [0.5, "#e2e8f0"], [1, "#94a3b8"]]));
  rrect(c, -0.67, 0.0, 0.06, 0.72, 0.02);
  fill(c, "#eab308", null);
  rrect(c, -0.84, 0.22, 0.4, 0.07, 0.02);
  fill(c, "#eab308", null);
  glow(c, -0.64, 0.25, 0.035, "#fde047");
  // 메이스
  c.save();
  c.translate(0.5, 0.45);
  c.rotate(-0.2 + Math.sin(t * 4) * 0.08);
  limb(c, [0, 0.15, 0, -0.6], 0.07, "#78350f");
  circ(c, 0, -0.66, 0.15);
  fill(c, rad(c, 0, -0.66, 0.16, "#ffffff", "#d1d5db", "#4b5563"));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    poly(c, [Math.cos(a - 0.3) * 0.13, -0.66 + Math.sin(a - 0.3) * 0.13, Math.cos(a) * 0.24, -0.66 + Math.sin(a) * 0.24, Math.cos(a + 0.3) * 0.13, -0.66 + Math.sin(a + 0.3) * 0.13]);
    fill(c, "#e5e7eb");
  }
  c.restore();
  hand(c, 0.5, 0.45, 0.08, "#fbbf24");
}


function berserker(c: C, t: number) {
  humanBase(c, t, ["#fdba74", "#c2410c", "#431407"], "#57534e", "#292524", { belt: "#292524" });
  // 맨 가슴 + 털 망토
  c.beginPath();
  c.moveTo(-0.2, 0.0);
  c.lineTo(0.2, 0.0);
  c.lineTo(0.16, 0.34);
  c.lineTo(-0.16, 0.34);
  c.closePath();
  fill(c, rad(c, 0, 0.15, 0.3, "#fde2c4", "#e0a070", "#8a5530"));
  limb(c, [0, 0.06, 0, 0.3], 0.012, "#8a5530");
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.16, -0.1);
    c.quadraticCurveTo(s * 0.56, -0.12, s * 0.5, 0.2);
    c.lineTo(s * 0.42, 0.12);
    c.lineTo(s * 0.36, 0.26);
    c.lineTo(s * 0.2, 0.1);
    c.closePath();
    fill(c, rad(c, s * 0.38, 0.05, 0.3, "#e7e5e4", "#a8a29e", "#44403c"));
  }
  // 문신
  limb(c, [-0.12, 0.12, -0.05, 0.2], 0.02, "#1d4ed8");
  humanHead(c, -0.32, 0.29, null, "#e8b088");
  // 성난 눈썹
  for (const s of [-1, 1]) limb(c, [s * 0.04, -0.37, s * 0.18, -0.42], 0.035, INK);
  // 수염 (땋은)
  c.beginPath();
  c.moveTo(-0.24, -0.2);
  c.quadraticCurveTo(-0.2, 0.05, 0, 0.18);
  c.quadraticCurveTo(0.2, 0.05, 0.24, -0.2);
  c.quadraticCurveTo(0, -0.12, -0.24, -0.2);
  c.closePath();
  fill(c, rad(c, 0, -0.05, 0.25, "#fb923c", "#c2410c", "#7c2d12"));
  limb(c, [0, 0.12, 0, 0.3], 0.06, "#c2410c");
  circ(c, 0, 0.3, 0.035);
  fill(c, "#eab308");
  // 뿔 투구
  c.beginPath();
  c.ellipse(0, -0.5, 0.32, 0.22, 0, Math.PI, 0);
  c.closePath();
  fill(c, rad(c, 0, -0.56, 0.32, "#d6d3d1", "#78716c", "#292524"));
  limb(c, [-0.33, -0.5, 0.33, -0.5], 0.05, "#a16207", "butt");
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.26, -0.56);
    c.quadraticCurveTo(s * 0.62, -0.58, s * 0.6, -0.96);
    c.quadraticCurveTo(s * 0.48, -0.66, s * 0.22, -0.66);
    c.closePath();
    fill(c, lin(c, 0, -0.96, 0, -0.56, [[0, "#fffbeb"], [1, "#a8a29e"]]));
  }
  // 쌍도끼
  for (const s of [-1, 1]) {
    c.save();
    c.translate(s * 0.48, 0.42);
    c.rotate(s * (0.35 + Math.sin(t * 8 + s) * 0.22));
    limb(c, [0, 0.2, 0, -0.62], 0.06, "#78350f");
    c.beginPath();
    c.moveTo(0, -0.62);
    c.quadraticCurveTo(s * 0.42, -0.78, s * 0.38, -0.32);
    c.quadraticCurveTo(s * 0.2, -0.42, 0, -0.42);
    c.closePath();
    fill(c, lin(c, 0, 0, s * 0.4, 0, [[0, "#64748b"], [0.7, "#e2e8f0"], [1, "#ffffff"]]));
    c.restore();
    hand(c, s * 0.48, 0.42, 0.075, "#e8b088");
  }
}

function sapper(c: C, t: number) {
  humanBase(c, t, ["#a8a29e", "#78716c", "#292524"], "#57534e", "#292524", { belt: "#451a03" });
  // 다이너마이트 띠
  for (let i = 0; i < 3; i++) {
    rrect(c, -0.26 + i * 0.1, 0.06, 0.07, 0.22, 0.02);
    fill(c, "#dc2626");
  }
  humanHead(c, -0.32, 0.28, null, "#d9a479");
  // 탄 자국 + 가죽 모자
  c.beginPath();
  c.ellipse(0, -0.48, 0.32, 0.18, 0, Math.PI, 0);
  c.closePath();
  fill(c, rad(c, 0, -0.55, 0.32, "#a16207", "#78350f", "#3b1f08"));
  // 고글
  limb(c, [-0.3, -0.36, 0.3, -0.36], 0.05, "#3b1f08", "butt");
  for (const s of [-1, 1]) {
    circ(c, s * 0.12, -0.36, 0.09);
    fill(c, rad(c, s * 0.12, -0.36, 0.09, "#e0f2fe", "#38bdf8", "#0c4a6e"));
    spec(c, s * 0.12 - 0.03, -0.39, 0.03, 0.015, 0.9);
  }
  // 그을음 수염
  c.save();
  c.fillStyle = "rgba(41,37,36,0.55)";
  ell(c, 0, -0.14, 0.16, 0.07);
  c.fill();
  c.restore();
  // 폭탄 (불붙은 심지)
  circ(c, 0.48, 0.42, 0.22);
  fill(c, rad(c, 0.48, 0.42, 0.22, "#71717a", "#27272a", "#000"));
  spec(c, 0.4, 0.34, 0.06, 0.03, 0.5);
  rrect(c, 0.42, 0.16, 0.12, 0.07, 0.02);
  fill(c, "#52525b");
  curve(c, 0.48, 0.16, 0.56, 0.06, 0.6, 0.02, 0.025, "#a16207");
  glow(c, 0.61, 0.0, 0.04 + Math.abs(Math.sin(t * 12)) * 0.03, "#f97316", "#fef08a");
  hand(c, 0.32, 0.46, 0.07, "#d9a479");
  // 곡괭이 (등)
  c.save();
  c.translate(-0.44, 0.3);
  c.rotate(-0.3);
  limb(c, [0, 0.4, 0, -0.42], 0.06, "#92400e");
  c.beginPath();
  c.moveTo(-0.36, -0.36);
  c.quadraticCurveTo(0, -0.56, 0.36, -0.36);
  c.quadraticCurveTo(0, -0.46, -0.36, -0.36);
  c.closePath();
  fill(c, lin(c, 0, -0.56, 0, -0.36, [[0, "#e4e4e7"], [1, "#52525b"]]));
  c.restore();
  hand(c, -0.44, 0.3, 0.07, "#d9a479");
}

function griffin(c: C, t: number) {
  const flap = Math.sin(t * 9) * 0.3;
  // 날개 (깃털 층)
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    c.rotate(-flap * 0.5);
    for (let layer = 0; layer < 2; layer++) {
      c.beginPath();
      c.moveTo(0.2, -0.1);
      const L = layer ? 0.95 : 1.22;
      c.quadraticCurveTo(L * 0.6, -0.75, L, -0.6);
      for (let i = 0; i <= 4; i++) {
        const k = i / 4;
        const x = L - k * (L - 0.3);
        const y = -0.6 + k * 0.85;
        c.lineTo(x + 0.06, y + 0.08);
        c.lineTo(x - 0.04, y + 0.1);
      }
      c.lineTo(0.22, 0.3);
      c.closePath();
      fill(c, layer ? rad(c, 0.5, -0.2, 0.6, "#ffffff", "#e7e5e4", "#a8a29e") : rad(c, 0.7, -0.2, 0.8, "#fef3c7", "#d6a54a", "#78350f"));
    }
    c.restore();
  }
  // 사자 몸 + 꼬리
  curve(c, 0.2, 0.6, 0.6, 0.95, 0.75, 0.7, 0.06, "#b45309");
  circ(c, 0.76, 0.68, 0.06);
  fill(c, "#78350f");
  ell(c, 0, 0.42, 0.4, 0.44);
  fill(c, rad(c, 0, 0.4, 0.5, "#fde68a", "#d97706", "#78350f"));
  for (const s of [-1, 1]) {
    limb(c, [s * 0.18, 0.6, s * 0.2, 0.86], 0.12, "#d97706");
    for (let i = -1; i <= 1; i++) {
      poly(c, [s * 0.2 + i * 0.04, 0.88, s * 0.2 + i * 0.04 + 0.01, 0.96, s * 0.2 + i * 0.04 + 0.02, 0.88]);
      fill(c, "#fef3c7", null);
    }
  }
  // 기수 (파란 망토 기사)
  c.beginPath();
  c.moveTo(-0.2, 0.0);
  c.lineTo(0.2, 0.0);
  c.lineTo(0.24, 0.35);
  c.lineTo(-0.24, 0.35);
  c.closePath();
  fill(c, rad(c, 0, 0.15, 0.3, "#93c5fd", "#2563eb", "#1e3a8a"));
  humanHead(c, -0.12, 0.15, null);
  c.beginPath();
  c.ellipse(0, -0.2, 0.17, 0.12, 0, Math.PI, 0);
  c.closePath();
  fill(c, rad(c, 0, -0.24, 0.17, "#ffffff", "#cbd5e1", "#475569"));
  limb(c, [0.2, 0.12, 0.42, -0.3], 0.03, "#92400e");
  poly(c, [0.4, -0.3, 0.48, -0.45, 0.46, -0.28]);
  fill(c, "#e5e7eb");
  // 독수리 머리 (앞)
  c.save();
  c.translate(0.32, 0.12);
  ell(c, 0, 0, 0.2, 0.18);
  fill(c, rad(c, 0, 0, 0.2, "#ffffff", "#f5f5f4", "#a8a29e"));
  c.beginPath();
  c.moveTo(0.14, -0.04);
  c.quadraticCurveTo(0.34, -0.02, 0.3, 0.12);
  c.quadraticCurveTo(0.22, 0.04, 0.14, 0.06);
  c.closePath();
  fill(c, lin(c, 0.14, 0, 0.34, 0, [[0, "#fbbf24"], [1, "#b45309"]]));
  evilEye(c, 0.06, -0.04, 0.035, "#f59e0b", -0.2);
  c.restore();
}

function hunter(c: C, t: number) {
  humanBase(c, t, ["#a68a64", "#57412b", "#1c1309"], "#3f2a14", "#1c1309", { belt: "#1c1309" });
  // 롱코트 자락
  for (const s of [-1, 1]) {
    poly(c, [s * 0.1, 0.4, s * 0.4, 0.4, s * 0.48, 0.72, s * 0.16, 0.66]);
    fill(c, "#57412b");
  }
  // 탄띠
  limb(c, [-0.3, -0.02, 0.28, 0.42], 0.06, "#292017", "butt");
  for (let i = 0; i < 4; i++) {
    circ(c, -0.2 + i * 0.13, 0.06 + i * 0.1, 0.025);
    fill(c, "#eab308", null);
  }
  humanHead(c, -0.32, 0.28, null, "#e0b48a");
  // 흉터 + 붉은 스카프
  limb(c, [0.1, -0.44, 0.18, -0.28], 0.018, "#9f1239");
  c.beginPath();
  c.moveTo(-0.28, -0.16);
  c.lineTo(0.28, -0.16);
  c.quadraticCurveTo(0.26, 0.04, 0, 0.06);
  c.quadraticCurveTo(-0.26, 0.04, -0.28, -0.16);
  c.closePath();
  fill(c, rad(c, 0, -0.08, 0.28, "#f87171", "#b91c1c", "#450a0a"));
  // 넓은 챙 모자 + 깃털
  ell(c, 0, -0.56, 0.56, 0.12);
  fill(c, rad(c, 0, -0.58, 0.56, "#57412b", "#292017", "#0c0805"));
  c.beginPath();
  c.moveTo(-0.26, -0.58);
  c.quadraticCurveTo(-0.24, -0.86, 0, -0.86);
  c.quadraticCurveTo(0.24, -0.86, 0.26, -0.58);
  c.closePath();
  fill(c, rad(c, 0, -0.72, 0.3, "#6b5236", "#292017", "#0c0805"));
  limb(c, [-0.26, -0.62, 0.26, -0.62], 0.04, "#7f1d1d", "butt");
  c.beginPath();
  c.moveTo(0.2, -0.66);
  c.quadraticCurveTo(0.5, -0.9, 0.62, -1.02);
  c.quadraticCurveTo(0.44, -0.78, 0.26, -0.6);
  c.closePath();
  fill(c, "#dc2626");
  // 사슬 올가미
  c.save();
  c.translate(0.46, 0.34);
  c.rotate(Math.sin(t * 6) * 0.35);
  for (let i = 0; i < 5; i++) {
    ell(c, i * 0.07, -i * 0.1, 0.04, 0.025, -0.9);
    c.strokeStyle = "#d6d3d1";
    c.stroke();
  }
  circ(c, 0.38, -0.56, 0.12);
  c.lineWidth *= 2;
  c.strokeStyle = "#a8a29e";
  c.stroke();
  c.lineWidth /= 2;
  c.restore();
  hand(c, 0.46, 0.34, 0.07, "#e0b48a");
  // 현상금 수배서
  c.save();
  c.translate(-0.48, 0.38);
  c.rotate(-0.15);
  rrect(c, -0.13, -0.17, 0.26, 0.34, 0.02);
  fill(c, "#fef3c7", "#78350f");
  circ(c, 0, -0.05, 0.06);
  fill(c, "#78350f", null);
  limb(c, [-0.08, 0.08, 0.08, 0.08], 0.015, "#78350f", "butt");
  limb(c, [-0.06, 0.12, 0.06, 0.12], 0.015, "#78350f", "butt");
  c.restore();
}

function treasureCart(c: C, t: number) {
  // 바퀴 (살)
  for (const sx of [-1, 1]) {
    circ(c, sx * 0.55, 0.62, 0.27);
    fill(c, rad(c, sx * 0.55, 0.62, 0.27, "#a16207", "#5b3a14", "#2a170a"));
    circ(c, sx * 0.55, 0.62, 0.2);
    c.strokeStyle = "#2a170a";
    c.stroke();
    c.save();
    c.translate(sx * 0.55, 0.62);
    c.rotate(t * 8);
    for (let i = 0; i < 3; i++) {
      c.rotate(Math.PI / 3);
      limb(c, [-0.18, 0, 0.18, 0], 0.035, "#78350f", "butt");
    }
    c.restore();
    circ(c, sx * 0.55, 0.62, 0.05);
    fill(c, "#d4d4d8");
  }
  // 수레 몸통 (나무판 + 쇠테)
  c.beginPath();
  c.moveTo(-0.84, -0.06);
  c.lineTo(0.84, -0.06);
  c.lineTo(0.74, 0.5);
  c.lineTo(-0.74, 0.5);
  c.closePath();
  fill(c, lin(c, 0, -0.06, 0, 0.5, [[0, "#b07a45"], [1, "#5b3a14"]]));
  for (const y of [0.12, 0.3]) limb(c, [-0.8, y, 0.8, y], 0.012, "#3b2008", "butt");
  for (const x of [-0.6, 0, 0.6]) {
    rrect(c, x - 0.05, -0.06, 0.1, 0.56, 0.02);
    fill(c, lin(c, x - 0.05, 0, x + 0.05, 0, [[0, "#e5e7eb"], [1, "#52525b"]]));
  }
  // 금화 더미 + 보석
  c.beginPath();
  c.moveTo(-0.78, -0.04);
  c.quadraticCurveTo(-0.5, -0.42, 0, -0.46);
  c.quadraticCurveTo(0.5, -0.42, 0.78, -0.04);
  c.closePath();
  fill(c, rad(c, -0.1, -0.25, 0.7, "#fef9c3", "#facc15", "#a16207"));
  for (const [x, y] of [
    [-0.42, -0.14],
    [-0.15, -0.3],
    [0.2, -0.34],
    [0.48, -0.12],
    [0.05, -0.12],
  ] as const) {
    ell(c, x, y + Math.sin(t * 5 + x * 9) * 0.015, 0.08, 0.05);
    fill(c, rad(c, x, y, 0.08, "#fffbeb", "#fde047", "#a16207"));
  }
  glow(c, -0.28, -0.24, 0.035, "#ef4444");
  glow(c, 0.34, -0.22, 0.035, "#22d3ee");
  spec(c, -0.2, -0.36, 0.1, 0.03, 0.6, -0.2);
}

/* ------------------------------------------------------------------ */
/* 보스 장식                                                             */
/* ------------------------------------------------------------------ */

function aura(c: C, color: string, t: number) {
  c.save();
  c.globalCompositeOperation = "lighter";
  const r = 1.15 + Math.sin(t * 3) * 0.05;
  const g = c.createRadialGradient(0, 0.2, 0.2, 0, 0.2, r);
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.7, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.globalAlpha *= 0.45;
  c.fillStyle = g;
  circ(c, 0, 0.2, r);
  c.fill();
  c.restore();
}

function crown(c: C, y: number) {
  c.beginPath();
  c.moveTo(-0.24, y + 0.14);
  c.lineTo(-0.28, y - 0.08);
  c.lineTo(-0.13, y + 0.03);
  c.lineTo(0, y - 0.14);
  c.lineTo(0.13, y + 0.03);
  c.lineTo(0.28, y - 0.08);
  c.lineTo(0.24, y + 0.14);
  c.closePath();
  fill(c, lin(c, 0, y - 0.14, 0, y + 0.14, [[0, "#fef08a"], [0.5, "#eab308"], [1, "#854d0e"]]));
  glow(c, 0, y + 0.05, 0.03, "#ef4444");
}

/* ------------------------------------------------------------------ */
/* 진입점                                                               */
/* ------------------------------------------------------------------ */

/** 고퀄 그림이 있으면 그리고 true. (ctx 는 이미 r 배율 · 좌우 반전 · 선 굵기가 잡힌 상태) */
export function drawHQ(c: C, id: string, t: number): boolean {
  switch (id) {
    case "goblin":
      goblin(c, t);
      return true;
    case "troll":
      troll(c, t);
      return true;
    case "mud-golem":
      mudGolem(c, t);
      return true;
    case "skeleton-mage":
      skeletonMage(c, t, false);
      return true;
    case "lich":
      skeletonMage(c, t, true);
      return true;
    case "bat":
      bat(c, t);
      return true;
    case "gargoyle":
      gargoyle(c, t);
      return true;
    case "spider":
      spider(c, t);
      return true;
    case "dullahan":
      dullahan(c, t);
      return true;
    case "vampire":
      vampire(c, t);
      return true;
    case "fenrir":
      fenrir(c, t);
      return true;
    case "chimera":
      chimera(c, t);
      return true;
    case "arcane-colossus":
      colossus(c, t);
      return true;
    case "corrupted-worldtree":
      worldtree(c, t);
      return true;
    case "dragon":
      dragon(c, t);
      return true;
    case "recruit":
      recruit(c, t);
      return true;
    case "knight":
      knight(c, t);
      return true;
    case "archer":
      archer(c, t, false);
      return true;
    case "ranger":
      archer(c, t, true);
      return true;
    case "mage":
      caster(c, t, false);
      return true;
    case "archmage":
      caster(c, t, true);
      return true;
    case "priest":
    case "healer":
      healer(c, t, false);
      return true;
    case "saint":
      healer(c, t, true);
      return true;
    case "thief":
      thief(c, t);
      return true;
    case "shieldbearer":
      shieldbearer(c, t);
      return true;
    case "paladin":
      paladin(c, t);
      return true;
    case "berserker":
      berserker(c, t);
      return true;
    case "sapper":
      sapper(c, t);
      return true;
    case "griffin":
      griffin(c, t);
      return true;
    case "hunter":
      hunter(c, t);
      return true;
    case "treasure-cart":
      treasureCart(c, t);
      return true;
    case "boss-grom":
      aura(c, "rgba(239,68,68,0.9)", t);
      berserker(c, t);
      crown(c, -1.0);
      return true;
    case "boss-sylva":
      aura(c, "rgba(34,197,94,0.9)", t);
      archer(c, t, true);
      crown(c, -0.86);
      return true;
    case "boss-orvin":
      aura(c, "rgba(168,85,247,0.9)", t);
      caster(c, t, true);
      crown(c, -1.08);
      return true;
    case "boss-elia":
      aura(c, "rgba(253,224,71,0.9)", t);
      healer(c, t, true);
      crown(c, -0.7);
      return true;
    case "boss-leon":
      aura(c, "rgba(248,250,252,0.9)", t);
      paladin(c, t);
      crown(c, -0.86);
      return true;
  }
  return false;
}
