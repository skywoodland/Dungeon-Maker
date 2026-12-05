/**
 * v7 고급 스프라이트 — 군주 · 몬스터 · 모험가 · 보스를 하나씩 다시 그린 버전.
 * 단위 공간 (반지름 ≈ 1, 아래가 +y, 오른쪽을 바라봄, 발끝 ≈ y 0.9).
 * 원칙
 *  - 2.5등신 치비 비율: 큰 머리 · 표정 있는 눈(홍채 그라디언트 + 반짝임 2개)
 *  - 잉크 외곽선 + 그라디언트 기본색 + 셀 그늘 조각 + 가장자리 하이라이트 선
 *  - 재질 표현: 털 뭉치 · 금속 광택 띠 · 천 주름 · 보석 발광
 *  - 숨쉬기 · 망토 펄럭임 · 떠다니는 입자 같은 대기 애니메이션
 */

type C = CanvasRenderingContext2D;

const INK = "#140d14";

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

/** 매끈한 닫힌 곡선 (점들을 지나는 2차 곡선) */
function blob(c: C, pts: number[]) {
  const n = pts.length / 2;
  c.beginPath();
  const mx = (i: number) => (pts[(i % n) * 2] + pts[((i + 1) % n) * 2]) / 2;
  const my = (i: number) => (pts[(i % n) * 2 + 1] + pts[((i + 1) % n) * 2 + 1]) / 2;
  c.moveTo(mx(n - 1), my(n - 1));
  for (let i = 0; i < n; i++) c.quadraticCurveTo(pts[i * 2], pts[i * 2 + 1], mx(i), my(i));
  c.closePath();
}

function rad(c: C, x: number, y: number, r: number, hi: string, mid: string, lo: string) {
  const g = c.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.04, x, y, r * 1.05);
  g.addColorStop(0, hi);
  g.addColorStop(0.5, mid);
  g.addColorStop(1, lo);
  return g;
}

function lin(c: C, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  for (const [k, col] of stops) g.addColorStop(k, col);
  return g;
}

/** 금속 띠 — 위에서 아래로 밝음/어두움이 번갈아 나오는 광택 */
function metal(c: C, y0: number, y1: number, hi: string, mid: string, lo: string) {
  return lin(c, 0, y0, 0, y1, [
    [0, hi],
    [0.35, mid],
    [0.5, lo],
    [0.62, mid],
    [1, lo],
  ]);
}

function spec(c: C, x: number, y: number, rx: number, ry: number, a = 0.75, rot = -0.5) {
  c.save();
  ell(c, x, y, rx, ry, rot);
  c.fillStyle = `rgba(255,255,255,${a})`;
  c.fill();
  c.restore();
}

/** 외곽선 있는 굵은 선 */
function limb(c: C, pts: number[], w: number, color: string | CanvasGradient, cap: CanvasLineCap = "round") {
  c.save();
  c.lineCap = cap;
  c.lineJoin = "round";
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  if (pts.length === 6) c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]);
  else for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  const lw = c.lineWidth;
  c.lineWidth = w + lw * 2;
  c.strokeStyle = INK;
  c.stroke();
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
  c.restore();
}

/** 가산 발광 (테두리 없는 빛무리) */
function halo(c: C, x: number, y: number, r: number, color: string, a = 1) {
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha *= a;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  circ(c, x, y, r);
  c.fill();
  c.restore();
}

/** 빛나는 보석 (다이아몬드 컷) */
function jewel(c: C, x: number, y: number, r: number, hi: string, mid: string, lo: string, glowColor?: string) {
  if (glowColor) halo(c, x, y, r * 3, glowColor, 0.8);
  poly(c, [x, y - r, x + r * 0.8, y, x, y + r, x - r * 0.8, y]);
  fill(c, lin(c, x - r, y - r, x + r, y + r, [[0, hi], [0.5, mid], [1, lo]]));
  poly(c, [x, y - r, x + r * 0.8, y, x, y]);
  c.fillStyle = "rgba(255,255,255,0.35)";
  c.fill();
  spec(c, x - r * 0.25, y - r * 0.35, r * 0.18, r * 0.1, 0.9);
}

/** 4갈래 반짝이 */
function twinkle(c: C, x: number, y: number, r: number, color = "#ffffff", a = 1) {
  c.save();
  c.globalCompositeOperation = "lighter";
  c.globalAlpha *= a;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x + r * 0.15, y - r * 0.15, x + r, y);
  c.quadraticCurveTo(x + r * 0.15, y + r * 0.15, x, y + r);
  c.quadraticCurveTo(x - r * 0.15, y + r * 0.15, x - r, y);
  c.quadraticCurveTo(x - r * 0.15, y - r * 0.15, x, y - r);
  c.fill();
  c.restore();
}

/**
 * 표정 있는 큰 눈: 흰자 + 그라디언트 홍채 + 동공 + 반짝임 2개 + 윗눈꺼풀 선.
 * brow: 눈썹 기울기(+ 면 화난 눈), lid: 윗눈꺼풀이 덮는 정도(0~0.6)
 */
function eyeHQ(c: C, x: number, y: number, r: number, iris: string, irisLo: string, opts: { look?: number; brow?: number; lid?: number; side?: number; glowEye?: boolean } = {}) {
  const look = opts.look ?? 0.22;
  const side = opts.side ?? 1;
  c.save();
  // 작게 그려질 때 외곽선이 눈을 덮지 않도록 눈 크기에 비례해 제한
  c.lineWidth = Math.min(c.lineWidth, r * 0.2);
  ell(c, x, y, r * 0.86, r);
  fill(c, "#fffdf8");
  c.save();
  ell(c, x, y, r * 0.86, r);
  c.clip();
  const ix = x + r * look;
  const iy = y + r * 0.1;
  circ(c, ix, iy, r * 0.66);
  const g = c.createRadialGradient(ix, iy - r * 0.35, r * 0.05, ix, iy, r * 0.7);
  g.addColorStop(0, opts.glowEye ? "#ffffff" : iris);
  g.addColorStop(0.55, iris);
  g.addColorStop(1, irisLo);
  c.fillStyle = g;
  c.fill();
  circ(c, ix, iy + r * 0.04, r * 0.3);
  c.fillStyle = opts.glowEye ? irisLo : INK;
  c.fill();
  // 아래쪽 반사광
  ell(c, ix, iy + r * 0.42, r * 0.36, r * 0.14);
  c.fillStyle = "rgba(255,255,255,0.35)";
  c.fill();
  // 윗눈꺼풀 그늘
  const lid = opts.lid ?? 0.12;
  c.fillStyle = "rgba(40,20,40,0.28)";
  c.fillRect(x - r, y - r, r * 2, r * (0.5 + lid));
  c.restore();
  // 반짝임
  circ(c, ix - r * 0.28, iy - r * 0.32, r * 0.22);
  c.fillStyle = "#fff";
  c.fill();
  circ(c, ix + r * 0.22, iy + r * 0.18, r * 0.09);
  c.fill();
  // 윗눈꺼풀 굵은 선 (속눈썹)
  c.lineCap = "round";
  c.strokeStyle = INK;
  const lw = c.lineWidth;
  c.lineWidth = lw * 2.2;
  c.beginPath();
  c.ellipse(x, y, r * 0.9, r * 1.04, 0, Math.PI * 1.08, Math.PI * 1.92);
  c.stroke();
  c.lineWidth = lw;
  // 눈썹
  if (opts.brow !== undefined) {
    c.lineWidth = lw * 2.6;
    c.beginPath();
    c.moveTo(x - r * 0.9 * side, y - r * 1.25 - opts.brow * r * 0.5);
    c.lineTo(x + r * 0.9 * side, y - r * 1.25 + opts.brow * r * 0.5);
    c.stroke();
    c.lineWidth = lw;
  }
  c.restore();
}

/** 빛나는 몬스터 눈 (흰자 없음) */
function glowEye(c: C, x: number, y: number, r: number, color: string, slant = 0.3) {
  c.save();
  c.translate(x, y);
  c.rotate(slant);
  ell(c, 0, 0, r * 1.3, r * 0.75);
  fill(c, "#120608", null);
  ell(c, 0, 0, r * 0.95, r * 0.5);
  c.fillStyle = color;
  c.fill();
  ell(c, -r * 0.2, -r * 0.12, r * 0.35, r * 0.2);
  c.fillStyle = "#fffbe6";
  c.fill();
  c.restore();
  halo(c, x, y, r * 2.4, color, 0.7);
}

/** 털 뭉치 실루엣 — 타원 둘레를 따라 뾰족한 털 끝 n 개 */
function furBlob(c: C, x: number, y: number, rx: number, ry: number, n: number, depth: number, rot = 0, seed = 0) {
  c.beginPath();
  for (let i = 0; i <= n; i++) {
    const a0 = rot + (i / n) * Math.PI * 2;
    const a1 = rot + ((i + 0.5) / n) * Math.PI * 2;
    const jitter = 1 + Math.sin(i * 2.3 + seed) * 0.12;
    const ox = x + Math.cos(a0) * rx * (1 - depth);
    const oy = y + Math.sin(a0) * ry * (1 - depth);
    const tx = x + Math.cos(a1) * rx * jitter;
    const ty = y + Math.sin(a1) * ry * jitter;
    if (i === 0) c.moveTo(ox, oy);
    else c.quadraticCurveTo(x + Math.cos(a0 - 0.25 / n * 6) * rx * 0.98, y + Math.sin(a0 - 0.25 / n * 6) * ry * 0.98, ox, oy);
    if (i < n) c.quadraticCurveTo(x + Math.cos(a1 - 0.2) * rx, y + Math.sin(a1 - 0.2) * ry, tx, ty);
  }
  c.closePath();
}

/** 떠다니는 입자 (눈송이 · 불씨 · 포자) */
function motes(c: C, t: number, n: number, color: string, spread: number, rise: number, size: number, seed = 0) {
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) {
    const s1 = Math.abs(Math.sin(i * 12.9898 + seed) * 43758.5453) % 1;
    const s2 = Math.abs(Math.sin(i * 78.233 + seed) * 12345.678) % 1;
    const k = (t * (0.25 + s1 * 0.3) + s2) % 1;
    const x = (s1 - 0.5) * spread * 2 + Math.sin(t * 1.5 + i) * 0.06;
    const y = 0.7 - k * rise;
    c.globalAlpha = Math.sin(k * Math.PI) * 0.9;
    c.fillStyle = color;
    circ(c, x, y, size * (0.6 + s2 * 0.6));
    c.fill();
  }
  c.restore();
}

/** 망토 (어깨에서 아래로 펄럭) */
function cape(c: C, t: number, x0: number, x1: number, y0: number, len: number, col: [string, string, string], sway = 0.06) {
  const w = Math.sin(t * 2.6) * sway;
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(x0 - 0.18, y0 + len * 0.5, x0 - 0.12 + w, y0 + len);
  for (let i = 1; i <= 4; i++) {
    const xx = x0 - 0.12 + w + ((x1 + 0.12 - (x0 - 0.12)) * i) / 4;
    c.quadraticCurveTo(xx - 0.06, y0 + len - 0.08 + (i % 2) * 0.04, xx, y0 + len + (i % 2 ? -0.02 : 0.02) + w * 0.3);
  }
  c.quadraticCurveTo(x1 + 0.18, y0 + len * 0.5, x1, y0);
  c.closePath();
  fill(c, lin(c, x0, y0, x1, y0 + len, [[0, col[0]], [0.5, col[1]], [1, col[2]]]));
  // 주름
  c.save();
  c.strokeStyle = "rgba(0,0,0,0.25)";
  for (let i = 1; i < 4; i++) {
    const xx = x0 + ((x1 - x0) * i) / 4;
    c.beginPath();
    c.moveTo(xx, y0 + 0.1);
    c.quadraticCurveTo(xx + w, y0 + len * 0.6, xx + w * 1.4 + (i - 2) * 0.04, y0 + len - 0.06);
    c.stroke();
  }
  c.restore();
}

/** 왕관 (군주 · 보스 공용) */
function crownHQ(c: C, x: number, y: number, w: number, h: number, gem: string, t: number) {
  c.beginPath();
  c.moveTo(x - w, y);
  c.lineTo(x - w * 1.05, y - h * 0.75);
  c.lineTo(x - w * 0.55, y - h * 0.35);
  c.lineTo(x - w * 0.28, y - h);
  c.lineTo(x, y - h * 0.4);
  c.lineTo(x + w * 0.28, y - h);
  c.lineTo(x + w * 0.55, y - h * 0.35);
  c.lineTo(x + w * 1.05, y - h * 0.75);
  c.lineTo(x + w, y);
  c.closePath();
  fill(c, metal(c, y - h, y, "#fff7d6", "#f2c14e", "#9a6512"));
  c.beginPath();
  c.rect(x - w, y - h * 0.18, w * 2, h * 0.22);
  fill(c, lin(c, 0, y - h * 0.18, 0, y + h * 0.04, [[0, "#ffe9a8"], [1, "#a8700f"]]));
  for (const k of [-0.28, 0.28]) {
    circ(c, x + w * k, y - h, h * 0.1);
    fill(c, "#fff7d6");
  }
  jewel(c, x, y - h * 0.12, h * 0.2, "#ffd1dc", gem, "#4a0520", gem);
  twinkle(c, x + w * 0.6, y - h * 0.7, h * 0.25 * (0.6 + Math.sin(t * 3) * 0.4));
}

/* ------------------------------------------------------------------ */
/* 군주 1 · 펜리르 — 얼음 왕관을 쓴 서리 늑대왕                             */
/* ------------------------------------------------------------------ */

function fenrir(c: C, t: number) {
  const br = Math.sin(t * 2) * 0.018;
  const tailW = Math.sin(t * 3) * 0.08;
  // 발밑 서리 원
  c.save();
  c.globalAlpha *= 0.55;
  ell(c, 0, 0.9, 0.72, 0.14);
  c.fillStyle = lin(c, -0.7, 0, 0.7, 0, [[0, "rgba(125,211,252,0)"], [0.5, "rgba(186,230,253,0.7)"], [1, "rgba(125,211,252,0)"]]);
  c.fill();
  c.restore();
  // 꼬리 — 털 뭉치를 이어 붙인 풍성한 꼬리 (끝으로 갈수록 희고 얼음빛)
  const tailPts: [number, number, number][] = [];
  for (let i = 0; i <= 6; i++) {
    const k = i / 6;
    const x = 0.3 + k * 0.62 + Math.sin(k * 3) * 0.1 + tailW * k * k;
    const y = 0.62 - k * 0.66 + Math.sin(k * Math.PI) * 0.12;
    tailPts.push([x, y, 0.14 + Math.sin(k * Math.PI) * 0.08]);
  }
  // 1) 뭉치 전체 외곽선을 먼저 굵게 → 2) 그 위에 채우기 = 하나로 이어진 실루엣
  c.save();
  c.strokeStyle = INK;
  c.lineWidth *= 3.6;
  for (let i = 0; i < tailPts.length; i++) {
    const [x, y, r] = tailPts[i];
    furBlob(c, x, y, r * 1.1, r, 8, 0.28, i * 0.7, i);
    c.stroke();
  }
  c.restore();
  for (let i = 0; i < tailPts.length; i++) {
    const [x, y, r] = tailPts[i];
    furBlob(c, x, y, r * 1.1, r, 8, 0.28, i * 0.7, i);
    const k = i / (tailPts.length - 1);
    fill(c, rad(c, x, y, r * 1.2, "#ffffff", k > 0.6 ? "#e0f2fe" : "#dfe6ee", k > 0.6 ? "#7dd3fc" : "#8592a6"), null);
  }
  const [tx, ty] = tailPts[tailPts.length - 1];
  halo(c, tx, ty, 0.26, "rgba(125,211,252,0.85)", 0.6 + Math.sin(t * 3) * 0.25);
  twinkle(c, tx + 0.06, ty - 0.08, 0.06 * (0.6 + Math.sin(t * 4) * 0.4));
  // 뒷다리 (앉은 자세 — 큰 허벅지)
  for (const s of [-1, 1]) {
    ell(c, s * 0.36, 0.64, 0.24, 0.24, s * 0.4);
    fill(c, rad(c, s * 0.36, 0.6, 0.3, "#ffffff", "#cbd5e1", "#475569"));
    // 뒷발
    ell(c, s * 0.46, 0.86, 0.15, 0.07);
    fill(c, lin(c, 0, 0.8, 0, 0.93, [[0, "#f1f5f9"], [1, "#94a3b8"]]));
  }
  // 몸통
  ell(c, 0, 0.36 + br, 0.42, 0.44);
  fill(c, rad(c, 0, 0.3, 0.5, "#ffffff", "#d7dee8", "#526077"));
  // 앞다리 + 얼음 발찌
  for (const s of [-1, 1]) {
    limb(c, [s * 0.17, 0.36, s * 0.2, 0.84], 0.17, lin(c, 0, 0.36, 0, 0.84, [[0, "#f8fafc"], [1, "#a5b4c8"]]));
    // 발
    ell(c, s * 0.21, 0.88, 0.12, 0.065);
    fill(c, "#e2e8f0");
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.moveTo(s * 0.21 + i * 0.05, 0.86);
      c.lineTo(s * 0.21 + i * 0.05, 0.92);
      c.strokeStyle = "rgba(51,65,85,0.7)";
      c.stroke();
    }
    // 발찌 (얼음 고리 + 금테)
    ell(c, s * 0.2, 0.68, 0.11, 0.045);
    fill(c, lin(c, 0, 0.64, 0, 0.72, [[0, "#e0f2fe"], [0.5, "#38bdf8"], [1, "#075985"]]));
    ell(c, s * 0.2, 0.66, 0.11, 0.02);
    c.strokeStyle = "#fcd34d";
    c.stroke();
  }
  // 가슴 갈기 — 겹겹의 흰 털
  for (let layer = 0; layer < 2; layer++) {
    const yy = 0.05 + layer * 0.12;
    furBlob(c, 0, yy + br, 0.34 - layer * 0.06, 0.24 - layer * 0.04, 9, 0.32, Math.PI * 0.1, layer * 3);
    fill(c, rad(c, 0, yy - 0.05, 0.35, "#ffffff", "#eef2f7", "#94a3b8"), layer ? null : INK);
  }
  // 어깨 갑주 — 얼음 결정 + 금 테두리 + 룬
  for (const s of [-1, 1]) {
    const sp = () => poly(c, [s * 0.22, -0.06, s * 0.6, -0.02, s * 0.62, 0.2, s * 0.42, 0.3, s * 0.24, 0.18]);
    sp();
    fill(c, lin(c, s * 0.22, -0.06, s * 0.6, 0.3, [[0, "#f0f9ff"], [0.45, "#7dd3fc"], [1, "#0c4a6e"]]));
    sp();
    c.save();
    c.strokeStyle = "#f2c14e";
    c.lineWidth *= 1.6;
    c.stroke();
    c.restore();
    // 결정 뿔
    poly(c, [s * 0.38, -0.02, s * 0.48, -0.36, s * 0.56, -0.02]);
    fill(c, lin(c, 0, -0.36, 0, -0.02, [[0, "#ffffff"], [1, "#38bdf8"]]));
    poly(c, [s * 0.52, 0.0, s * 0.66, -0.2, s * 0.62, 0.04]);
    fill(c, lin(c, 0, -0.2, 0, 0.04, [[0, "#ffffff"], [1, "#0ea5e9"]]));
    // 룬 빛
    halo(c, s * 0.42, 0.12, 0.1, "rgba(56,189,248,0.9)", 0.8 + Math.sin(t * 3 + s) * 0.2);
    c.save();
    c.strokeStyle = "#e0f2fe";
    c.beginPath();
    c.moveTo(s * 0.38, 0.06);
    c.lineTo(s * 0.44, 0.12);
    c.lineTo(s * 0.38, 0.18);
    c.moveTo(s * 0.45, 0.06);
    c.lineTo(s * 0.45, 0.18);
    c.stroke();
    c.restore();
  }
  // 목걸이 메달
  jewel(c, 0, 0.2 + br, 0.07, "#e0f2fe", "#38bdf8", "#0c4a6e", "rgba(56,189,248,0.8)");
  // ---- 머리 ----
  c.save();
  c.translate(0, br * 0.5);
  // 귀 (안쪽 분홍빛 + 털)
  for (const s of [-1, 1]) {
    const ear = () => {
      c.beginPath();
      c.moveTo(s * 0.12, -0.66);
      c.quadraticCurveTo(s * 0.3, -1.02, s * 0.44, -1.06);
      c.quadraticCurveTo(s * 0.52, -0.8, s * 0.48, -0.5);
      c.closePath();
    };
    ear();
    fill(c, lin(c, 0, -1.06, 0, -0.5, [[0, "#ffffff"], [1, "#94a3b8"]]));
    c.beginPath();
    c.moveTo(s * 0.2, -0.66);
    c.quadraticCurveTo(s * 0.32, -0.92, s * 0.42, -0.94);
    c.quadraticCurveTo(s * 0.46, -0.78, s * 0.44, -0.58);
    c.closePath();
    c.fillStyle = lin(c, 0, -0.94, 0, -0.58, [[0, "#64748b"], [1, "#fbcfe8"]]);
    c.fill();
  }
  // 볼 갈기 (양옆으로 뻗은 털)
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.34, -0.5);
    c.quadraticCurveTo(s * 0.62, -0.42, s * 0.7, -0.28);
    c.lineTo(s * 0.54, -0.26);
    c.quadraticCurveTo(s * 0.68, -0.14, s * 0.62, 0.0);
    c.lineTo(s * 0.46, -0.06);
    c.quadraticCurveTo(s * 0.5, 0.06, s * 0.4, 0.12);
    c.lineTo(s * 0.26, -0.04);
    c.closePath();
    fill(c, lin(c, s * 0.3, -0.5, s * 0.6, 0.1, [[0, "#ffffff"], [1, "#b8c4d4"]]));
  }
  // 얼굴
  const face = () => {
    c.beginPath();
    c.moveTo(-0.4, -0.5);
    c.bezierCurveTo(-0.38, -0.78, 0.38, -0.78, 0.4, -0.5);
    c.bezierCurveTo(0.44, -0.3, 0.32, -0.1, 0.18, 0.06);
    c.lineTo(-0.18, 0.06);
    c.bezierCurveTo(-0.32, -0.1, -0.44, -0.3, -0.4, -0.5);
    c.closePath();
  };
  face();
  fill(c, rad(c, 0, -0.38, 0.5, "#ffffff", "#e5eaf1", "#7b889c"));
  // 이마 → 코 회색 무늬 (늑대 마스크)
  c.save();
  face();
  c.clip();
  c.beginPath();
  c.moveTo(-0.36, -0.62);
  c.quadraticCurveTo(0, -0.72, 0.36, -0.62);
  c.quadraticCurveTo(0.26, -0.44, 0.1, -0.4);
  c.lineTo(0.06, -0.12);
  c.lineTo(-0.06, -0.12);
  c.lineTo(-0.1, -0.4);
  c.quadraticCurveTo(-0.26, -0.44, -0.36, -0.62);
  c.closePath();
  c.fillStyle = lin(c, 0, -0.72, 0, -0.12, [[0, "#64748b"], [1, "rgba(148,163,184,0.2)"]]);
  c.fill();
  c.restore();
  // 이마 룬 (빛나는 얼음 문장)
  halo(c, 0, -0.56, 0.14, "rgba(56,189,248,0.95)", 0.9);
  poly(c, [0, -0.66, 0.05, -0.56, 0, -0.46, -0.05, -0.56]);
  fill(c, lin(c, 0, -0.66, 0, -0.46, [[0, "#ffffff"], [1, "#38bdf8"]]), null);
  // 주둥이
  const snout = () => {
    c.beginPath();
    c.moveTo(-0.17, -0.2);
    c.quadraticCurveTo(0, -0.26, 0.17, -0.2);
    c.quadraticCurveTo(0.2, 0.06, 0, 0.14);
    c.quadraticCurveTo(-0.2, 0.06, -0.17, -0.2);
    c.closePath();
  };
  snout();
  fill(c, rad(c, 0, -0.06, 0.22, "#ffffff", "#f1f5f9", "#a3b0c2"));
  // 코
  c.beginPath();
  c.moveTo(-0.07, -0.06);
  c.quadraticCurveTo(0, -0.1, 0.07, -0.06);
  c.quadraticCurveTo(0.05, 0.02, 0, 0.03);
  c.quadraticCurveTo(-0.05, 0.02, -0.07, -0.06);
  c.closePath();
  fill(c, lin(c, 0, -0.1, 0, 0.03, [[0, "#475569"], [1, "#0f172a"]]));
  spec(c, -0.02, -0.05, 0.025, 0.012, 0.9, 0);
  // 입 + 송곳니
  c.beginPath();
  c.moveTo(-0.09, 0.07);
  c.quadraticCurveTo(0, 0.12, 0.09, 0.07);
  c.stroke();
  for (const s of [-1, 1]) {
    poly(c, [s * 0.06, 0.08, s * 0.08, 0.17, s * 0.1, 0.08]);
    fill(c, "#ffffff");
  }
  // 눈 — 날카로운 얼음빛 (위 눈꺼풀 덮개로 위엄 있게)
  eyeHQ(c, -0.19, -0.34, 0.085, "#7dd3fc", "#075985", { look: 0.15, lid: 0.3, brow: 0.8, side: 1, glowEye: true });
  eyeHQ(c, 0.19, -0.34, 0.085, "#7dd3fc", "#075985", { look: 0.15, lid: 0.3, brow: -0.8, side: 1, glowEye: true });
  halo(c, -0.19, -0.34, 0.16, "rgba(125,211,252,0.6)", 0.6);
  halo(c, 0.19, -0.34, 0.16, "rgba(125,211,252,0.6)", 0.6);
  // 얼음 왕관 — 결정 5개 + 금 띠
  c.beginPath();
  c.moveTo(-0.3, -0.7);
  c.quadraticCurveTo(0, -0.8, 0.3, -0.7);
  c.lineTo(0.28, -0.64);
  c.quadraticCurveTo(0, -0.73, -0.28, -0.64);
  c.closePath();
  fill(c, metal(c, -0.8, -0.64, "#fff7d6", "#f2c14e", "#9a6512"));
  const crystals: [number, number, number][] = [
    [-0.24, 0.14, -0.3],
    [-0.12, 0.2, -0.12],
    [0, 0.3, 0],
    [0.12, 0.2, 0.12],
    [0.24, 0.14, 0.3],
  ];
  for (const [x, h, tilt] of crystals) {
    const base = -0.72 - Math.abs(x) * -0.1;
    c.save();
    c.translate(x, base);
    c.rotate(tilt * 0.5);
    poly(c, [-0.045, 0, 0, -h, 0.045, 0]);
    fill(c, lin(c, 0, -h, 0, 0, [[0, "#ffffff"], [0.5, "#bae6fd"], [1, "#0284c7"]]));
    poly(c, [0, 0, 0, -h, 0.045, 0]);
    c.fillStyle = "rgba(255,255,255,0.35)";
    c.fill();
    c.restore();
  }
  halo(c, 0, -0.98, 0.16, "rgba(186,230,253,0.9)", 0.6 + Math.sin(t * 2.5) * 0.3);
  twinkle(c, 0.02, -1.02, 0.08 * (0.6 + Math.sin(t * 3) * 0.4));
  c.restore();
  // 서리 입김 + 눈송이
  c.save();
  c.globalAlpha *= 0.4 + Math.sin(t * 2) * 0.15;
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.5 + i * 0.33) % 1;
    circ(c, 0.12 + k * 0.3, 0.16 - k * 0.12, 0.03 + k * 0.05);
    c.fillStyle = "#e0f2fe";
    c.fill();
  }
  c.restore();
  motes(c, t, 8, "#e0f2fe", 0.8, 1.7, 0.025, 1);
}

/* ------------------------------------------------------------------ */
/* 군주 2 · 키메라 — 사자 · 염소 · 뱀이 한 몸인 불꽃 왕                       */
/* ------------------------------------------------------------------ */

function chimera(c: C, t: number) {
  const br = Math.sin(t * 2.2) * 0.02;
  const snake = Math.sin(t * 3);
  // 뱀 꼬리 (뒤에서 위로 솟아 혀를 날름)
  c.save();
  const tailPts = [0.3, 0.6, 0.95 + snake * 0.05, 0.6, 0.86, 0.0 + snake * 0.04];
  limb(c, tailPts, 0.13, lin(c, 0.3, 0.6, 0.86, 0, [[0, "#3f6212"], [0.5, "#65a30d"], [1, "#a3e635"]]));
  // 비늘 점
  c.fillStyle = "rgba(20,40,10,0.5)";
  for (let i = 1; i < 6; i++) {
    const k = i / 6;
    const x = (1 - k) * (1 - k) * 0.3 + 2 * (1 - k) * k * (0.95 + snake * 0.05) + k * k * 0.86;
    const y = (1 - k) * (1 - k) * 0.6 + 2 * (1 - k) * k * 0.6 + k * k * (0.0 + snake * 0.04);
    circ(c, x, y, 0.018);
    c.fill();
  }
  // 뱀 머리
  const hx = 0.86;
  const hy = -0.06 + snake * 0.04;
  ell(c, hx + 0.04, hy, 0.13, 0.09, -0.4);
  fill(c, rad(c, hx + 0.04, hy, 0.15, "#d9f99d", "#65a30d", "#1a2e05"));
  glowEye(c, hx + 0.07, hy - 0.04, 0.025, "#facc15", -0.4);
  // 혀
  if (Math.sin(t * 6) > 0.2) {
    c.save();
    c.strokeStyle = "#e11d48";
    c.lineWidth *= 1.4;
    c.beginPath();
    c.moveTo(hx + 0.15, hy - 0.06);
    c.lineTo(hx + 0.24, hy - 0.12);
    c.lineTo(hx + 0.28, hy - 0.1);
    c.moveTo(hx + 0.24, hy - 0.12);
    c.lineTo(hx + 0.27, hy - 0.16);
    c.stroke();
    c.restore();
  }
  c.restore();
  // 박쥐 날개 (작은 용 날개 — 등 뒤)
  for (const s of [-1, 1]) {
    const flap = Math.sin(t * 4 + s) * 0.08;
    c.beginPath();
    c.moveTo(s * 0.2, 0.0);
    c.quadraticCurveTo(s * 0.6, -0.5 - flap, s * 0.95, -0.42 - flap);
    c.quadraticCurveTo(s * 0.86, -0.18, s * 0.82, 0.0);
    c.quadraticCurveTo(s * 0.66, -0.1, s * 0.56, 0.08);
    c.quadraticCurveTo(s * 0.44, -0.02, s * 0.34, 0.14);
    c.closePath();
    fill(c, lin(c, s * 0.2, -0.5, s * 0.9, 0.1, [[0, "#9a3412"], [0.5, "#c2410c"], [1, "#431407"]]));
    c.save();
    c.strokeStyle = "rgba(254,215,170,0.5)";
    c.beginPath();
    c.moveTo(s * 0.55, -0.36 - flap);
    c.lineTo(s * 0.82, 0.0);
    c.moveTo(s * 0.55, -0.36 - flap);
    c.lineTo(s * 0.56, 0.08);
    c.stroke();
    c.restore();
  }
  // 뒷다리
  for (const s of [-1, 1]) {
    ell(c, s * 0.36, 0.64, 0.22, 0.24, s * 0.35);
    fill(c, rad(c, s * 0.36, 0.6, 0.28, "#fde68a", "#d97706", "#78350f"));
    ell(c, s * 0.44, 0.87, 0.14, 0.065);
    fill(c, "#b45309");
  }
  // 몸통 (사자)
  ell(c, 0, 0.38 + br, 0.42, 0.42);
  fill(c, rad(c, 0, 0.32, 0.5, "#fef3c7", "#f59e0b", "#7c2d12"));
  // 배 무늬
  ell(c, 0, 0.48 + br, 0.22, 0.28);
  c.fillStyle = "rgba(255,247,214,0.55)";
  c.fill();
  // 앞다리 (사자 발 + 발톱)
  for (const s of [-1, 1]) {
    limb(c, [s * 0.18, 0.4, s * 0.21, 0.82], 0.17, lin(c, 0, 0.4, 0, 0.82, [[0, "#fbbf24"], [1, "#b45309"]]));
    ell(c, s * 0.22, 0.87, 0.13, 0.07);
    fill(c, rad(c, s * 0.22, 0.86, 0.13, "#fde68a", "#d97706", "#78350f"));
    for (let i = -1; i <= 1; i++) {
      poly(c, [s * 0.22 + i * 0.05 - 0.012, 0.9, s * 0.22 + i * 0.05, 0.97, s * 0.22 + i * 0.05 + 0.012, 0.9]);
      fill(c, "#fffbeb", null);
    }
  }
  // 염소 머리 (왼쪽 어깨에서 솟음, 작고 뒤쪽)
  c.save();
  c.translate(-0.42, -0.12);
  c.rotate(-0.25);
  // 염소 뿔 (나선)
  c.beginPath();
  c.moveTo(-0.02, -0.16);
  c.bezierCurveTo(-0.2, -0.42, -0.4, -0.2, -0.26, -0.06);
  c.bezierCurveTo(-0.3, -0.16, -0.18, -0.26, -0.08, -0.12);
  c.closePath();
  fill(c, lin(c, -0.4, -0.4, 0, 0, [[0, "#f5f5f4"], [1, "#78716c"]]));
  ell(c, 0, 0, 0.14, 0.17);
  fill(c, rad(c, 0, -0.02, 0.18, "#f5f5f4", "#a8a29e", "#44403c"));
  // 염소 수염
  poly(c, [-0.04, 0.14, 0, 0.26, 0.04, 0.14]);
  fill(c, "#d6d3d1");
  glowEye(c, -0.04, -0.03, 0.022, "#f97316", 0.2);
  glowEye(c, 0.05, -0.03, 0.022, "#f97316", -0.2);
  c.restore();
  // ---- 사자 머리 (불꽃 갈기) ----
  c.save();
  c.translate(0.04, br * 0.5);
  // 불꽃 갈기 — 바깥(빨강) · 안쪽(주황) · 심(노랑) 3겹, 일렁임
  const mane = (rr: number, n: number, col: CanvasGradient, phase: number) => {
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      const flick = Math.sin(t * 7 + i * 1.7 + phase) * 0.05;
      const r0 = rr * 0.72;
      const r1 = rr + flick + (i % 2) * 0.05;
      const am = a + Math.PI / n;
      if (i === 0) c.moveTo(Math.cos(a) * r0, -0.38 + Math.sin(a) * r0 * 0.95);
      c.quadraticCurveTo(Math.cos(a + 0.1) * r1, -0.38 + Math.sin(a + 0.1) * r1 * 0.95 - 0.04, Math.cos(am) * r1 * 1.08, -0.38 + Math.sin(am) * r1 * 1.02 - 0.06);
      c.quadraticCurveTo(Math.cos(am + 0.15) * r0 * 1.05, -0.38 + Math.sin(am + 0.15) * r0, Math.cos(a + (2 * Math.PI) / n) * r0, -0.38 + Math.sin(a + (2 * Math.PI) / n) * r0 * 0.95);
    }
    c.closePath();
    c.fillStyle = col;
    c.fill();
  };
  halo(c, 0, -0.38, 0.85, "rgba(251,146,60,0.55)", 0.8);
  mane(0.62, 12, rad(c, 0, -0.38, 0.7, "#fb923c", "#dc2626", "#7f1d1d"), 0);
  c.save();
  c.strokeStyle = INK;
  c.stroke();
  c.restore();
  mane(0.52, 11, rad(c, 0, -0.42, 0.55, "#fde68a", "#f97316", "#b91c1c"), 2);
  mane(0.42, 10, rad(c, 0, -0.42, 0.45, "#fffbeb", "#fbbf24", "#ea580c"), 4);
  // 얼굴
  const face = () => {
    c.beginPath();
    c.moveTo(-0.3, -0.5);
    c.bezierCurveTo(-0.28, -0.72, 0.28, -0.72, 0.3, -0.5);
    c.bezierCurveTo(0.34, -0.3, 0.24, -0.1, 0, -0.06);
    c.bezierCurveTo(-0.24, -0.1, -0.34, -0.3, -0.3, -0.5);
    c.closePath();
  };
  face();
  fill(c, rad(c, 0, -0.44, 0.38, "#fff7db", "#fcd34d", "#b45309"));
  // 귀
  for (const s of [-1, 1]) {
    circ(c, s * 0.26, -0.66, 0.08);
    fill(c, rad(c, s * 0.26, -0.66, 0.09, "#fde68a", "#d97706", "#78350f"));
    circ(c, s * 0.26, -0.65, 0.04);
    c.fillStyle = "#9a3412";
    c.fill();
  }
  // 주둥이 + 코
  ell(c, 0, -0.22, 0.16, 0.11);
  fill(c, rad(c, 0, -0.24, 0.17, "#fffbeb", "#fde68a", "#d97706"));
  c.beginPath();
  c.moveTo(-0.07, -0.3);
  c.lineTo(0.07, -0.3);
  c.lineTo(0, -0.22);
  c.closePath();
  fill(c, lin(c, 0, -0.3, 0, -0.22, [[0, "#7c2d12"], [1, "#3b0a0a"]]));
  spec(c, -0.02, -0.29, 0.02, 0.01, 0.8, 0);
  // 입 (으르렁 — 송곳니)
  c.beginPath();
  c.moveTo(-0.1, -0.16);
  c.quadraticCurveTo(0, -0.1, 0.1, -0.16);
  c.quadraticCurveTo(0, -0.06, -0.1, -0.16);
  fill(c, "#7f1d1d");
  for (const s of [-1, 1]) {
    poly(c, [s * 0.04, -0.15, s * 0.06, -0.08, s * 0.08, -0.15]);
    fill(c, "#fff", null);
  }
  // 수염 점
  c.fillStyle = "rgba(120,53,15,0.6)";
  for (const s of [-1, 1])
    for (let i = 0; i < 3; i++) {
      circ(c, s * (0.08 + i * 0.03), -0.21 + (i % 2) * 0.02, 0.008);
      c.fill();
    }
  // 눈 — 불타는 금빛 (날카롭게)
  eyeHQ(c, -0.13, -0.44, 0.07, "#fde047", "#c2410c", { look: 0.2, lid: 0.32, brow: 0.9, glowEye: true });
  eyeHQ(c, 0.13, -0.44, 0.07, "#fde047", "#c2410c", { look: 0.2, lid: 0.32, brow: -0.9, glowEye: true });
  // 이마 불꽃 문장
  halo(c, 0, -0.62, 0.12, "rgba(253,224,71,0.9)", 0.8);
  c.beginPath();
  c.moveTo(0, -0.72 - Math.sin(t * 8) * 0.01);
  c.quadraticCurveTo(0.05, -0.62, 0, -0.56);
  c.quadraticCurveTo(-0.05, -0.62, 0, -0.72);
  fill(c, lin(c, 0, -0.72, 0, -0.56, [[0, "#fffbeb"], [1, "#f97316"]]), null);
  c.restore();
  motes(c, t, 9, "#fdba74", 0.75, 1.8, 0.022, 7);
}

/* ------------------------------------------------------------------ */
/* 군주 3 · 비전 거상 — 룬이 흐르는 마법 골렘                                */
/* ------------------------------------------------------------------ */

function colossus(c: C, t: number) {
  const hover = Math.sin(t * 1.8) * 0.03;
  const pulse = 0.65 + Math.sin(t * 3) * 0.35;
  // 발밑 마법진
  c.save();
  c.translate(0, 0.9);
  c.scale(1, 0.28);
  c.rotate(t * 0.6);
  c.strokeStyle = `rgba(103,232,249,${0.5 * pulse})`;
  c.lineWidth *= 1.4;
  circ(c, 0, 0, 0.7);
  c.stroke();
  circ(c, 0, 0, 0.55);
  c.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    c.beginPath();
    c.moveTo(Math.cos(a) * 0.55, Math.sin(a) * 0.55);
    c.lineTo(Math.cos(a + 2.1) * 0.55, Math.sin(a + 2.1) * 0.55);
    c.stroke();
  }
  c.restore();
  c.save();
  c.translate(0, -hover);
  // 떠 있는 돌 조각 (공전)
  for (let i = 0; i < 4; i++) {
    const a = t * 0.9 + (i / 4) * Math.PI * 2;
    const x = Math.cos(a) * 0.82;
    const y = 0.1 + Math.sin(a) * 0.18;
    if (Math.sin(a) < 0) {
      poly(c, [x - 0.06, y, x, y - 0.08, x + 0.07, y - 0.01, x + 0.02, y + 0.07]);
      fill(c, lin(c, x, y - 0.08, x, y + 0.07, [[0, "#a5b4fc"], [1, "#312e81"]]));
    }
  }
  // 다리 (두꺼운 돌기둥)
  for (const s of [-1, 1]) {
    const leg = () => poly(c, [s * 0.12, 0.46, s * 0.38, 0.46, s * 0.4, 0.82, s * 0.44, 0.92, s * 0.08, 0.92, s * 0.12, 0.82]);
    leg();
    fill(c, lin(c, s * 0.1, 0.46, s * 0.42, 0.92, [[0, "#64748b"], [0.5, "#475569"], [1, "#1e293b"]]));
    // 무릎 금속 판
    poly(c, [s * 0.14, 0.58, s * 0.38, 0.58, s * 0.36, 0.68, s * 0.16, 0.68]);
    fill(c, metal(c, 0.58, 0.68, "#fef3c7", "#d4a24a", "#6b4a1c"));
    // 룬 선
    halo(c, s * 0.26, 0.8, 0.08, "rgba(103,232,249,0.9)", pulse);
  }
  // 몸통 — 육중한 사다리꼴 돌 + 금 테두리
  const torso = () => poly(c, [-0.56, -0.18, 0.56, -0.18, 0.46, 0.5, -0.46, 0.5]);
  torso();
  fill(c, lin(c, -0.5, -0.2, 0.5, 0.5, [[0, "#94a3b8"], [0.45, "#64748b"], [1, "#1e293b"]]));
  // 돌 결 (균열)
  c.save();
  torso();
  c.clip();
  c.strokeStyle = "rgba(15,23,42,0.5)";
  c.beginPath();
  c.moveTo(-0.5, 0.1);
  c.lineTo(-0.3, 0.16);
  c.lineTo(-0.34, 0.32);
  c.moveTo(0.48, 0.0);
  c.lineTo(0.32, 0.08);
  c.lineTo(0.36, 0.26);
  c.stroke();
  // 위쪽 빛
  c.fillStyle = "rgba(255,255,255,0.14)";
  c.fillRect(-0.6, -0.2, 1.2, 0.08);
  c.restore();
  torso();
  c.save();
  c.strokeStyle = "#d4a24a";
  c.lineWidth *= 1.8;
  c.stroke();
  c.restore();
  // 가슴 코어 — 회전하는 마력 수정
  halo(c, 0, 0.14, 0.42, "rgba(34,211,238,0.85)", pulse);
  circ(c, 0, 0.14, 0.17);
  fill(c, metal(c, -0.03, 0.31, "#fff7d6", "#d4a24a", "#5b3d16"));
  circ(c, 0, 0.14, 0.12);
  fill(c, rad(c, 0, 0.14, 0.13, "#ecfeff", "#22d3ee", "#164e63"));
  c.save();
  c.translate(0, 0.14);
  c.rotate(t * 1.5);
  c.strokeStyle = "rgba(236,254,255,0.9)";
  c.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    c.moveTo(Math.cos(a) * 0.04, Math.sin(a) * 0.04);
    c.lineTo(Math.cos(a) * 0.1, Math.sin(a) * 0.1);
  }
  c.stroke();
  c.restore();
  twinkle(c, -0.04, 0.1, 0.06 * pulse);
  // 몸통 룬 (흐르는 빛)
  c.save();
  c.globalCompositeOperation = "lighter";
  c.strokeStyle = `rgba(103,232,249,${0.6 + pulse * 0.4})`;
  c.lineWidth *= 1.3;
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.2, 0.0);
    c.lineTo(s * 0.34, 0.0);
    c.lineTo(s * 0.34, 0.14);
    c.lineTo(s * 0.26, 0.22);
    c.moveTo(s * 0.18, 0.34);
    c.lineTo(s * 0.34, 0.38);
    c.stroke();
  }
  c.restore();
  // 팔 (어깨 구체 + 거대한 주먹, 둥실)
  for (const s of [-1, 1]) {
    const ay = Math.sin(t * 1.8 + s) * 0.03;
    // 위팔
    poly(c, [s * 0.56, -0.1, s * 0.74, -0.02, s * 0.72, 0.3 + ay, s * 0.56, 0.3 + ay]);
    fill(c, lin(c, s * 0.56, -0.1, s * 0.74, 0.3, [[0, "#64748b"], [1, "#1e293b"]]));
    // 주먹 (돌 + 금 너클)
    const fist = () => {
      c.beginPath();
      c.roundRect(s > 0 ? 0.54 : -0.84, 0.3 + ay, 0.3, 0.26, 0.06);
    };
    fist();
    fill(c, lin(c, 0, 0.3, 0, 0.56, [[0, "#94a3b8"], [1, "#334155"]]));
    c.beginPath();
    c.rect(s > 0 ? 0.54 : -0.84, 0.3 + ay, 0.3, 0.07);
    fill(c, metal(c, 0.3 + ay, 0.37 + ay, "#fef3c7", "#d4a24a", "#6b4a1c"));
    halo(c, s * 0.69, 0.46 + ay, 0.1, "rgba(103,232,249,0.8)", pulse);
    // 어깨 구체 (금속 + 보석)
    circ(c, s * 0.6, -0.14, 0.16);
    fill(c, rad(c, s * 0.6, -0.14, 0.17, "#fef3c7", "#c99a4a", "#4a3213"));
    jewel(c, s * 0.6, -0.15, 0.06, "#ecfeff", "#22d3ee", "#155e75");
  }
  // 머리 — 투구형 돌 얼굴 + 빛나는 눈 띠
  c.save();
  c.translate(0, -0.38);
  const head = () => {
    c.beginPath();
    c.moveTo(-0.24, 0.16);
    c.lineTo(-0.28, -0.12);
    c.quadraticCurveTo(0, -0.34, 0.28, -0.12);
    c.lineTo(0.24, 0.16);
    c.closePath();
  };
  head();
  fill(c, lin(c, 0, -0.3, 0, 0.16, [[0, "#cbd5e1"], [0.5, "#64748b"], [1, "#1e293b"]]));
  // 투구 금 장식 (볏 + 뿔)
  poly(c, [-0.04, -0.24, 0, -0.5, 0.04, -0.24]);
  fill(c, metal(c, -0.5, -0.24, "#fff7d6", "#d4a24a", "#6b4a1c"));
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.24, -0.08);
    c.quadraticCurveTo(s * 0.46, -0.2, s * 0.44, -0.42);
    c.quadraticCurveTo(s * 0.36, -0.22, s * 0.26, -0.18);
    c.closePath();
    fill(c, metal(c, -0.42, -0.08, "#fff7d6", "#d4a24a", "#6b4a1c"));
  }
  // 눈 띠 (바이저)
  c.beginPath();
  c.roundRect(-0.2, -0.06, 0.4, 0.09, 0.04);
  fill(c, "#0b1220");
  halo(c, 0, -0.015, 0.3, "rgba(34,211,238,0.9)", pulse);
  c.save();
  c.globalCompositeOperation = "lighter";
  for (const s of [-1, 1]) {
    ell(c, s * 0.09, -0.015, 0.055, 0.025);
    c.fillStyle = "#a5f3fc";
    c.fill();
  }
  c.restore();
  // 턱 판
  poly(c, [-0.14, 0.08, 0.14, 0.08, 0.1, 0.16, -0.1, 0.16]);
  fill(c, metal(c, 0.08, 0.16, "#fef3c7", "#d4a24a", "#6b4a1c"));
  c.restore();
  // 앞쪽 공전 돌
  for (let i = 0; i < 4; i++) {
    const a = t * 0.9 + (i / 4) * Math.PI * 2;
    const x = Math.cos(a) * 0.82;
    const y = 0.1 + Math.sin(a) * 0.18;
    if (Math.sin(a) >= 0) {
      poly(c, [x - 0.06, y, x, y - 0.08, x + 0.07, y - 0.01, x + 0.02, y + 0.07]);
      fill(c, lin(c, x, y - 0.08, x, y + 0.07, [[0, "#c7d2fe"], [1, "#3730a3"]]));
      halo(c, x, y, 0.08, "rgba(129,140,248,0.8)", 0.6);
    }
  }
  c.restore();
  motes(c, t, 7, "#67e8f9", 0.7, 1.6, 0.02, 3);
}

/* ------------------------------------------------------------------ */
/* 군주 4 · 타락한 세계수 — 보랏빛 열매와 뿌리 팔을 가진 나무 정령              */
/* ------------------------------------------------------------------ */

function worldtree(c: C, t: number) {
  const sway = Math.sin(t * 1.4) * 0.03;
  // 뿌리 (바닥으로 퍼짐)
  for (const [x0, x1, ww] of [
    [-0.12, -0.62, 0.1],
    [0.12, 0.66, 0.1],
    [-0.04, -0.3, 0.08],
    [0.06, 0.34, 0.08],
  ] as [number, number, number][]) {
    limb(c, [x0, 0.6, (x0 + x1) / 2, 0.86, x1, 0.92], ww, lin(c, 0, 0.6, 0, 0.92, [[0, "#57381e"], [1, "#2b1a0c"]]));
  }
  // 줄기 (사람 몸통처럼 — 껍질 결)
  const trunk = () => {
    c.beginPath();
    c.moveTo(-0.26, 0.7);
    c.bezierCurveTo(-0.3, 0.3, -0.2, 0.0, -0.22, -0.24);
    c.lineTo(0.22, -0.24);
    c.bezierCurveTo(0.2, 0.0, 0.3, 0.3, 0.26, 0.7);
    c.closePath();
  };
  trunk();
  fill(c, lin(c, -0.3, 0, 0.3, 0, [[0, "#3b2412"], [0.35, "#7c5530"], [0.6, "#5b3a1c"], [1, "#24150a"]]));
  c.save();
  trunk();
  c.clip();
  c.strokeStyle = "rgba(20,10,4,0.6)";
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    const x = -0.18 + i * 0.09;
    c.moveTo(x, 0.7);
    c.bezierCurveTo(x + 0.04, 0.4, x - 0.04, 0.1, x + 0.02, -0.24);
    c.stroke();
  }
  // 타락 균열 (보랏빛 맥동)
  c.globalCompositeOperation = "lighter";
  c.strokeStyle = `rgba(192,132,252,${0.6 + Math.sin(t * 3) * 0.3})`;
  c.lineWidth *= 1.6;
  c.beginPath();
  c.moveTo(-0.02, 0.62);
  c.lineTo(0.04, 0.44);
  c.lineTo(-0.03, 0.3);
  c.lineTo(0.05, 0.14);
  c.stroke();
  c.restore();
  // 가슴 심장 수정 (타락한 핵)
  halo(c, 0, 0.18, 0.34, "rgba(168,85,247,0.9)", 0.7 + Math.sin(t * 3) * 0.3);
  jewel(c, 0, 0.18, 0.1, "#f5d0fe", "#a855f7", "#3b0764");
  // 뿌리 팔 (가지 손)
  for (const s of [-1, 1]) {
    const a = Math.sin(t * 1.6 + s) * 0.04;
    limb(c, [s * 0.2, 0.0, s * 0.58, 0.04 + a, s * 0.66, 0.36 + a], 0.12, lin(c, 0, 0, 0, 0.4, [[0, "#6b4423"], [1, "#3b2412"]]));
    // 손가락 가지
    for (const [dx, dy] of [
      [0.08, 0.14],
      [-0.02, 0.16],
      [0.13, 0.06],
    ]) {
      limb(c, [s * 0.66, 0.36 + a, s * (0.66 + dx), 0.36 + a + dy], 0.035, "#4a2f17");
    }
    // 팔에 감긴 덩굴 + 잎
    for (let i = 0; i < 2; i++) {
      const lx = s * (0.36 + i * 0.16);
      const ly = 0.03 + i * 0.08 + a;
      c.beginPath();
      c.moveTo(lx, ly);
      c.quadraticCurveTo(lx + s * 0.06, ly - 0.08, lx + s * 0.1, ly - 0.02);
      c.quadraticCurveTo(lx + s * 0.04, ly + 0.02, lx, ly);
      fill(c, lin(c, lx, ly - 0.08, lx, ly, [[0, "#86efac"], [1, "#15803d"]]));
    }
  }
  // 얼굴 (줄기 위 — 나무껍질 가면)
  c.save();
  c.translate(sway * 0.5, 0);
  const face = () => {
    c.beginPath();
    c.moveTo(-0.24, -0.2);
    c.bezierCurveTo(-0.3, -0.5, 0.3, -0.5, 0.24, -0.2);
    c.quadraticCurveTo(0.22, 0.02, 0, 0.06);
    c.quadraticCurveTo(-0.22, 0.02, -0.24, -0.2);
    c.closePath();
  };
  face();
  fill(c, rad(c, 0, -0.24, 0.32, "#a87a4c", "#6b4423", "#2b1a0c"));
  // 껍질 주름
  c.save();
  face();
  c.clip();
  c.strokeStyle = "rgba(30,15,5,0.5)";
  c.beginPath();
  c.moveTo(-0.2, -0.38);
  c.quadraticCurveTo(-0.1, -0.34, 0, -0.38);
  c.moveTo(0.04, -0.4);
  c.quadraticCurveTo(0.12, -0.36, 0.2, -0.38);
  c.stroke();
  c.restore();
  // 눈 (속이 빈 구멍에서 빛나는 보랏빛)
  for (const s of [-1, 1]) {
    ell(c, s * 0.1, -0.22, 0.065, 0.05, s * 0.2);
    fill(c, "#120614", null);
    glowEye(c, s * 0.1, -0.22, 0.035, "#e879f9", s * 0.2);
  }
  // 입 (삐뚤한 구멍)
  c.beginPath();
  c.moveTo(-0.08, -0.06);
  c.quadraticCurveTo(0, -0.02, 0.09, -0.07);
  c.quadraticCurveTo(0.02, 0.0, -0.08, -0.06);
  fill(c, "#120614");
  // 수염 이끼
  for (let i = -2; i <= 2; i++) {
    c.beginPath();
    c.moveTo(i * 0.05, 0.03);
    c.quadraticCurveTo(i * 0.06, 0.12, i * 0.05 + Math.sin(t * 2 + i) * 0.02, 0.18);
    c.strokeStyle = "#4d7c0f";
    c.lineWidth *= 1.6;
    c.stroke();
    c.lineWidth /= 1.6;
  }
  c.restore();
  // 수관 (보랏빛 잎 덩어리 — 여러 뭉치, 위쪽이 밝음)
  c.save();
  c.translate(sway, 0);
  const clumps: [number, number, number][] = [
    [-0.5, -0.56, 0.3],
    [0.5, -0.56, 0.3],
    [-0.28, -0.82, 0.32],
    [0.3, -0.84, 0.32],
    [0, -0.98, 0.32],
    [0, -0.62, 0.3],
  ];
  for (const [x, y, r] of clumps) {
    furBlob(c, x, y, r, r * 0.86, 9, 0.18, 0.3, x * 10);
    fill(c, rad(c, x, y, r * 1.1, "#e9d5ff", "#9333ea", "#3b0764"));
  }
  // 잎 결 하이라이트
  c.save();
  c.globalCompositeOperation = "lighter";
  for (const [x, y, r] of clumps) {
    ell(c, x - r * 0.3, y - r * 0.35, r * 0.35, r * 0.18, -0.4);
    c.fillStyle = "rgba(245,208,254,0.25)";
    c.fill();
  }
  c.restore();
  // 빛나는 타락 열매
  for (const [x, y] of [
    [-0.46, -0.48],
    [0.4, -0.7],
    [-0.12, -0.92],
    [0.18, -0.5],
    [0.56, -0.44],
  ]) {
    const p = 0.7 + Math.sin(t * 3 + x * 9) * 0.3;
    halo(c, x, y, 0.12, "rgba(244,114,182,0.9)", p);
    circ(c, x, y, 0.045);
    fill(c, rad(c, x, y, 0.05, "#fdf2f8", "#ec4899", "#831843"));
  }
  c.restore();
  motes(c, t, 10, "#e9d5ff", 0.85, 1.9, 0.022, 5);
}

/* ------------------------------------------------------------------ */
/* 등록                                                                 */
/* ------------------------------------------------------------------ */


/* ------------------------------------------------------------------ */
/* 용 — 금관을 쓴 화염 군주                                             */
/* ------------------------------------------------------------------ */

function dragonWing(c: C, t: number, s: number, front: boolean) {
  const flap = Math.sin(t * 3) * 0.08;
  const col = front ? ["#fb7185", "#be123c", "#3f0612"] : ["#e11d48", "#881337", "#2a030c"];
  const root: [number, number] = [s * 0.16, -0.06];
  const tips: [number, number][] = [
    [s * 0.62, -0.92 - flap],
    [s * 0.96, -0.56 - flap * 0.7],
    [s * 1.04, -0.12 - flap * 0.4],
    [s * 0.86, 0.22 - flap * 0.2],
  ];
  const elbow: [number, number] = [s * 0.5, -0.66 - flap];
  // 막
  c.beginPath();
  c.moveTo(root[0], root[1]);
  c.quadraticCurveTo(s * 0.3, -0.6 - flap, elbow[0], elbow[1]);
  c.lineTo(tips[0][0], tips[0][1]);
  for (let i = 1; i < tips.length; i++) {
    const [px, py] = tips[i - 1];
    const [x, y] = tips[i];
    c.quadraticCurveTo((px + x) / 2 - s * 0.1, (py + y) / 2 + 0.04, x, y);
  }
  c.quadraticCurveTo(s * 0.5, 0.12, s * 0.2, 0.24);
  c.closePath();
  const g = c.createRadialGradient(elbow[0], elbow[1], 0.05, elbow[0], elbow[1], 1.0);
  g.addColorStop(0, col[0]);
  g.addColorStop(0.55, col[1]);
  g.addColorStop(1, col[2]);
  fill(c, g);
  // 손가락 뼈
  for (const [x, y] of tips) limb(c, [elbow[0], elbow[1], x, y], 0.035, lin(c, elbow[0], elbow[1], x, y, [[0, "#fda4af"], [1, "#9f1239"]]));
  limb(c, [root[0], root[1], s * 0.3, -0.5 - flap, elbow[0], elbow[1]], 0.06, lin(c, 0, -0.6, 0, 0, [[0, "#fda4af"], [1, "#9f1239"]]));
  // 날개 발톱
  poly(c, [elbow[0] - 0.03, elbow[1], elbow[0] + s * 0.02, elbow[1] - 0.14, elbow[0] + s * 0.06, elbow[1] - 0.01]);
  fill(c, lin(c, 0, elbow[1] - 0.14, 0, elbow[1], [[0, "#ffffff"], [1, "#d6c08a"]]));
}

function dragonV7(c: C, t: number) {
  const br = Math.sin(t * 2) * 0.015;
  const scale: [string, string, string] = ["#fca5a5", "#dc2626", "#450a0a"];
  const glowA = 0.6 + Math.sin(t * 4) * 0.25;
  // 발밑 불꽃 마법진
  c.save();
  c.globalCompositeOperation = "lighter";
  c.strokeStyle = "rgba(251,146,60,0.6)";
  c.beginPath();
  c.ellipse(0, 0.9, 0.66, 0.14, 0, 0, Math.PI * 2);
  c.stroke();
  c.restore();
  dragonWing(c, t, -1, false);
  dragonWing(c, t, 1, true);
  // 꼬리 (끝에 불꽃)
  const tw = Math.sin(t * 2.4) * 0.06;
  limb(c, [0.2, 0.62, 0.7, 0.86, 0.82 + tw, 0.5], 0.13, lin(c, 0.2, 0.6, 0.8, 0.5, [[0, scale[1]], [1, scale[2]]]));
  halo(c, 0.84 + tw, 0.4, 0.2, "rgba(251,146,60,0.9)", glowA);
  for (let i = 0; i < 3; i++) {
    const h = 0.26 - i * 0.07;
    const w = 0.09 - i * 0.025;
    const f = Math.sin(t * 9 + i) * 0.02;
    c.beginPath();
    c.moveTo(0.84 + tw - w, 0.5);
    c.quadraticCurveTo(0.84 + tw - w * 1.1, 0.5 - h * 0.5, 0.84 + tw + f, 0.5 - h);
    c.quadraticCurveTo(0.84 + tw + w * 1.1, 0.5 - h * 0.5, 0.84 + tw + w, 0.5);
    c.closePath();
    fill(c, i === 0 ? "#ef4444" : i === 1 ? "#fb923c" : "#fef08a", i === 0 ? INK : null);
  }
  // 뒷다리 (굵은 허벅지 + 발톱)
  for (const sx of [-1, 1]) {
    ell(c, sx * 0.26, 0.62, 0.17, 0.2, sx * 0.3);
    fill(c, rad(c, sx * 0.24, 0.56, 0.22, scale[0], scale[1], scale[2]));
    ell(c, sx * 0.3, 0.86, 0.14, 0.06);
    fill(c, rad(c, sx * 0.3, 0.84, 0.15, scale[0], scale[1], scale[2]));
    for (let i = -1; i <= 1; i++) {
      poly(c, [sx * 0.3 + i * 0.06 - 0.02, 0.88, sx * 0.3 + i * 0.06 + 0.02, 0.96, sx * 0.3 + i * 0.06 + 0.035, 0.88]);
      fill(c, "#fff7e6", null);
    }
  }
  c.save();
  c.translate(0, br);
  // 몸통
  const body = () => {
    c.beginPath();
    c.moveTo(-0.2, -0.14);
    c.bezierCurveTo(-0.46, 0.0, -0.44, 0.7, 0.0, 0.72);
    c.bezierCurveTo(0.44, 0.7, 0.46, 0.0, 0.2, -0.14);
    c.closePath();
  };
  body();
  fill(c, rad(c, -0.1, 0.12, 0.6, scale[0], scale[1], scale[2]));
  // 비늘 무늬
  c.save();
  body();
  c.clip();
  c.strokeStyle = "rgba(69,10,10,0.35)";
  for (let r = 0; r < 6; r++)
    for (let k = 0; k < 6; k++) {
      const x = -0.4 + k * 0.15 + (r % 2) * 0.075;
      const y = -0.08 + r * 0.13;
      c.beginPath();
      c.arc(x, y, 0.06, 0.2, Math.PI - 0.2);
      c.stroke();
    }
  c.restore();
  // 배 비늘판 (금빛 + 틈새 용암빛)
  halo(c, 0.02, 0.36, 0.34, "rgba(251,146,60,0.9)", glowA * 0.6);
  for (let i = 0; i < 5; i++) {
    const y = 0.06 + i * 0.12;
    const w = 0.2 - Math.abs(i - 1.6) * 0.025;
    c.beginPath();
    c.moveTo(-w, y);
    c.quadraticCurveTo(0, y - 0.05, w, y);
    c.quadraticCurveTo(w + 0.01, y + 0.08, 0, y + 0.1);
    c.quadraticCurveTo(-w - 0.01, y + 0.08, -w, y);
    c.closePath();
    fill(c, lin(c, 0, y - 0.05, 0, y + 0.1, [[0, "#fff7d6"], [0.45, "#fbbf24"], [1, "#9a3412"]]));
    spec(c, -w * 0.4, y + 0.01, w * 0.3, 0.015, 0.55, 0);
  }
  // 금 목걸이 + 루비
  c.beginPath();
  c.moveTo(-0.22, -0.1);
  c.quadraticCurveTo(0.02, 0.06, 0.24, -0.1);
  c.lineTo(0.22, -0.04);
  c.quadraticCurveTo(0.02, 0.12, -0.2, -0.04);
  c.closePath();
  fill(c, metal(c, -0.1, 0.1, "#fff7d6", "#eab308", "#713f12"));
  jewel(c, 0.02, 0.06, 0.055, "#ffe4e6", "#e11d48", "#4c0519", "rgba(244,63,94,0.9)");
  // 앞발
  for (const sx of [-1, 1]) {
    limb(c, [sx * 0.24, 0.08, sx * 0.3, 0.26, sx * 0.18, 0.36], 0.09, scale[1]);
    for (let i = -1; i <= 1; i++) {
      poly(c, [sx * 0.18 + i * 0.035, 0.38, sx * 0.18 + i * 0.035 + 0.015, 0.45, sx * 0.18 + i * 0.035 + 0.03, 0.38]);
      fill(c, "#fff7e6", null);
    }
  }
  c.restore();
  // 목
  limb(c, [0.0, 0.0, 0.02, -0.2, 0.06, -0.34], 0.22, lin(c, 0, -0.34, 0, 0, [[0, scale[1]], [1, scale[2]]]));
  for (let i = 0; i < 3; i++) {
    ell(c, 0.05, -0.08 - i * 0.09, 0.08, 0.035);
    fill(c, lin(c, 0, -0.12 - i * 0.09, 0, -0.04 - i * 0.09, [[0, "#fde68a"], [1, "#b45309"]]));
  }
  // 머리
  c.save();
  c.translate(0.06, -0.46 + br + Math.sin(t * 2 + 0.5) * 0.012);
  c.scale(1.25, 1.25);
  // 뿔 (뒤로 휘어짐)
  for (const sx of [-1, 1]) {
    c.beginPath();
    c.moveTo(sx * 0.14, -0.16);
    c.quadraticCurveTo(sx * 0.3, -0.4, sx * 0.22, -0.6);
    c.quadraticCurveTo(sx * 0.36, -0.42, sx * 0.26, -0.1);
    c.closePath();
    fill(c, lin(c, 0, -0.6, 0, -0.1, [[0, "#ffffff"], [0.5, "#f5e6c8"], [1, "#a8875c"]]));
    c.save();
    c.strokeStyle = "rgba(120,90,50,0.45)";
    for (let k = 1; k < 4; k++) {
      c.beginPath();
      c.moveTo(sx * (0.16 + k * 0.02), -0.16 - k * 0.1);
      c.lineTo(sx * (0.25 + k * 0.01), -0.14 - k * 0.1);
      c.stroke();
    }
    c.restore();
  }
  // 볼 지느러미
  for (const sx of [-1, 1]) {
    c.beginPath();
    c.moveTo(sx * 0.2, -0.02);
    c.lineTo(sx * 0.42, -0.12);
    c.lineTo(sx * 0.36, 0.0);
    c.lineTo(sx * 0.44, 0.06);
    c.lineTo(sx * 0.22, 0.1);
    c.closePath();
    fill(c, lin(c, sx * 0.2, 0, sx * 0.44, 0, [[0, "#f97316"], [1, "#7c2d12"]]));
  }
  // 머리 + 주둥이
  const head = () => {
    c.beginPath();
    c.moveTo(-0.24, -0.04);
    c.bezierCurveTo(-0.26, -0.32, 0.22, -0.34, 0.26, -0.1);
    c.quadraticCurveTo(0.42, -0.06, 0.42, 0.06);
    c.quadraticCurveTo(0.4, 0.2, 0.12, 0.2);
    c.quadraticCurveTo(-0.2, 0.22, -0.24, -0.04);
    c.closePath();
  };
  head();
  fill(c, rad(c, 0.0, -0.12, 0.42, scale[0], scale[1], scale[2]));
  // 주둥이 밝은 면
  ell(c, 0.24, 0.1, 0.16, 0.07, -0.1);
  c.fillStyle = "rgba(254,215,170,0.35)";
  c.fill();
  // 콧구멍 + 연기
  for (const [x, y] of [
    [0.32, 0.0],
    [0.38, 0.02],
  ]) {
    ell(c, x, y, 0.02, 0.012, 0.3);
    fill(c, "#3f0606", null);
  }
  for (let i = 0; i < 2; i++) {
    const k = (t * 0.9 + i * 0.5) % 1;
    c.save();
    c.globalAlpha *= (1 - k) * 0.55;
    circ(c, 0.4 + k * 0.12, -0.04 - k * 0.24, 0.03 + k * 0.05);
    c.fillStyle = "#d6d3d1";
    c.fill();
    c.restore();
  }
  // 입 (안쪽에서 불빛) + 이빨
  c.beginPath();
  c.moveTo(0.06, 0.12);
  c.quadraticCurveTo(0.24, 0.18, 0.4, 0.1);
  c.quadraticCurveTo(0.28, 0.24, 0.08, 0.16);
  c.closePath();
  fill(c, "#450a0a");
  halo(c, 0.26, 0.16, 0.12, "rgba(253,186,116,0.95)", glowA);
  for (const x of [0.14, 0.24, 0.34]) {
    poly(c, [x - 0.018, 0.13, x, 0.18, x + 0.018, 0.13]);
    fill(c, "#ffffff", null);
  }
  // 눈 (불꽃 홍채 · 매서운 눈썹 능선)
  eyeHQ(c, -0.05, -0.12, 0.075, "#fbbf24", "#9a3412", { look: 0.35, brow: 0.8, lid: 0.25, glowEye: true });
  eyeHQ(c, 0.15, -0.13, 0.068, "#fbbf24", "#9a3412", { look: 0.35, brow: -0.8, lid: 0.25, glowEye: true });
  halo(c, 0.05, -0.12, 0.26, "rgba(251,191,36,0.6)", 0.45);
  // 머리 위 비늘 볏
  for (let i = 0; i < 3; i++) {
    poly(c, [-0.16 + i * 0.08, -0.25 + i * 0.01, -0.12 + i * 0.08, -0.36 + i * 0.01, -0.08 + i * 0.08, -0.25 + i * 0.01]);
    fill(c, lin(c, 0, -0.36, 0, -0.25, [[0, "#fdba74"], [1, "#9a3412"]]));
  }
  // 금관
  halo(c, 0.02, -0.38, 0.22, "rgba(254,240,138,0.8)", 0.45 + Math.sin(t * 3) * 0.15);
  crownHQ(c, 0.02, -0.26, 0.16, 0.18, "#ef4444", t);
  c.restore();
  motes(c, t, 9, "#fdba74", 0.75, 1.6, 0.022, 17);
}

export function drawV7(c: C, id: string, t: number): boolean {
  switch (id) {
    case "dragon":
      dragonV7(c, t);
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
  }
  return false;
}



export { INK, blob, cape, circ, crownHQ, ell, eyeHQ, fill, furBlob, glowEye, halo, jewel, limb, lin, metal, motes, poly, rad, spec, twinkle };
