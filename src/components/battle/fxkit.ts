/**
 * 고급 이펙트 도구 — 가산 발광 · 충격파 · 파편 · 광선 · 마법진.
 * 모두 결정적(시드 = 위치)이라 같은 장면은 같은 모양으로 그려진다.
 */
type C = CanvasRenderingContext2D;

const RGB_CACHE = new Map<string, [number, number, number]>();
export function rgb(hex: string): [number, number, number] {
  let v = RGB_CACHE.get(hex);
  if (v) return v;
  const h = hex.replace("#", "");
  const n = h.length === 3 ? h.split("").map((x) => x + x).join("") : h.slice(0, 6);
  v = [parseInt(n.slice(0, 2), 16) || 0, parseInt(n.slice(2, 4), 16) || 0, parseInt(n.slice(4, 6), 16) || 0];
  RGB_CACHE.set(hex, v);
  return v;
}
export function rgba(hex: string, a: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`;
}
/** 밝게 (흰색 쪽으로 섞기) */
export function lighten(hex: string, k: number): string {
  const [r, g, b] = rgb(hex);
  const m = (x: number) => Math.round(x + (255 - x) * k);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

export function lightenA(hex: string, k: number, a: number): string {
  const [r, g, b] = rgb(hex);
  const m = (x: number) => Math.round(x + (255 - x) * k);
  return `rgba(${m(r)},${m(g)},${m(b)},${Math.max(0, Math.min(1, a))})`;
}

/** 위치 기반 의사 난수 */
export function seeded(x: number, y: number, i: number): number {
  const v = Math.sin(x * 12.9898 + y * 78.233 + i * 37.719) * 43758.5453;
  return v - Math.floor(v);
}

/** 발광 텍스처 캐시 (색마다 한 장) — 프레임마다 그라디언트를 만들지 않게 */
const GLOW_TEX = new Map<string, HTMLCanvasElement>();
function glowTex(color: string): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null;
  let cv = GLOW_TEX.get(color);
  if (cv) return cv;
  cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const g = cv.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, rgba(color, 0.85));
  gr.addColorStop(0.35, rgba(color, 0.35));
  gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  GLOW_TEX.set(color, cv);
  return cv;
}

/** 가산 발광 원 (부드러운 빛) */
export function glow(c: C, x: number, y: number, r: number, color: string, a = 1) {
  if (r <= 0.5 || a <= 0.01) return;
  const tex = glowTex(color);
  if (!tex) return;
  const prevOp = c.globalCompositeOperation;
  const prevA = c.globalAlpha;
  c.globalCompositeOperation = "lighter";
  c.globalAlpha = prevA * Math.min(1, a);
  c.drawImage(tex, x - r, y - r, r * 2, r * 2);
  c.globalCompositeOperation = prevOp;
  c.globalAlpha = prevA;
}

/** 충격파 고리: 바깥쪽이 밝고 안쪽으로 번지는 띠 */
export function shockRing(c: C, x: number, y: number, r: number, width: number, color: string, a = 1, squash = 1) {
  if (r <= 1 || a <= 0.01) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  c.translate(x, y);
  c.scale(1, squash);
  const inner = Math.max(0, r - width);
  const g = c.createRadialGradient(0, 0, inner, 0, 0, r);
  g.addColorStop(0, rgba(color, 0));
  g.addColorStop(0.75, rgba(color, 0.45 * a));
  g.addColorStop(0.94, lightenA(color, 0.55, 0.95 * a));
  g.addColorStop(1, rgba(color, 0));
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** 사방으로 튀는 불티 · 파편 (포물선 낙하) */
export function embers(c: C, x: number, y: number, k: number, n: number, reach: number, color: string, size = 2.4, gravity = 26, additive = true) {
  const e = 1 - (1 - k) ** 2;
  c.save();
  if (additive) c.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) {
    const s1 = seeded(x, y, i);
    const s2 = seeded(y, x, i + 7);
    const a = s1 * Math.PI * 2;
    const d = reach * (0.45 + s2 * 0.7) * e;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d * 0.7 - Math.sin(k * Math.PI) * reach * 0.25 + k * k * gravity;
    const sz = size * (0.6 + s2 * 0.7) * (1 - k * 0.7);
    c.fillStyle = rgba(i % 3 === 0 ? "#ffffff" : color, (1 - k) * (0.6 + s1 * 0.4));
    c.beginPath();
    c.arc(px, py, sz, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

/** 위로 피어오르는 반짝이 */
export function sparkles(c: C, x: number, y: number, k: number, n: number, spread: number, rise: number, color: string) {
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let i = 0; i < n; i++) {
    const s1 = seeded(x, y, i * 3 + 1);
    const s2 = seeded(x, y, i * 3 + 2);
    const local = Math.min(1, Math.max(0, k * 1.3 - s1 * 0.3));
    if (local <= 0 || local >= 1) continue;
    const px = x + (s2 - 0.5) * spread * 2 + Math.sin(local * 6 + i) * 3;
    const py = y - local * rise * (0.6 + s1 * 0.6);
    const a = Math.sin(local * Math.PI);
    const sz = 1.6 + s2 * 1.8;
    c.fillStyle = rgba(color, a);
    star4(c, px, py, sz * 2.2, sz * 0.5);
    c.fillStyle = rgba("#ffffff", a);
    c.beginPath();
    c.arc(px, py, sz * 0.5, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

/** 4갈래 별 (반짝임) */
export function star4(c: C, x: number, y: number, r: number, w: number) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x + w, y - w, x + r, y);
  c.quadraticCurveTo(x + w, y + w, x, y + r);
  c.quadraticCurveTo(x - w, y + w, x - r, y);
  c.quadraticCurveTo(x - w, y - w, x, y - r);
  c.fill();
}

/** 빛기둥 (소환 · 강화) */
export function lightPillar(c: C, x: number, y: number, w: number, h: number, color: string, a: number) {
  if (a <= 0.01) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  const g = c.createLinearGradient(x, y - h, x, y);
  g.addColorStop(0, rgba(color, 0));
  g.addColorStop(0.6, rgba(color, 0.35 * a));
  g.addColorStop(1, rgba(color, 0.7 * a));
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(x - w * 0.5, y);
  c.lineTo(x - w * 0.32, y - h);
  c.lineTo(x + w * 0.32, y - h);
  c.lineTo(x + w * 0.5, y);
  c.closePath();
  c.fill();
  const g2 = c.createLinearGradient(x, y - h, x, y);
  g2.addColorStop(0, "rgba(255,255,255,0)");
  g2.addColorStop(1, `rgba(255,255,255,${0.55 * a})`);
  c.fillStyle = g2;
  c.fillRect(x - w * 0.1, y - h, w * 0.2, h);
  c.restore();
}

/** 바닥 마법진 (원근 납작) */
export function magicCircle(c: C, x: number, y: number, r: number, color: string, a: number, rot: number, squash = 0.55) {
  if (a <= 0.01 || r < 2) return;
  c.save();
  c.translate(x, y);
  c.scale(1, squash);
  c.globalCompositeOperation = "lighter";
  c.strokeStyle = rgba(color, 0.9 * a);
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.stroke();
  c.lineWidth = 1;
  c.beginPath();
  c.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  c.stroke();
  // 회전 룬 (육망성)
  c.rotate(rot);
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const a1 = (i / 6) * Math.PI * 2;
    const a2 = ((i + 2) / 6) * Math.PI * 2;
    c.moveTo(Math.cos(a1) * r * 0.78, Math.sin(a1) * r * 0.78);
    c.lineTo(Math.cos(a2) * r * 0.78, Math.sin(a2) * r * 0.78);
  }
  c.stroke();
  c.fillStyle = rgba(color, 0.9 * a);
  for (let i = 0; i < 12; i++) {
    const aa = (i / 12) * Math.PI * 2;
    c.fillRect(Math.cos(aa) * r * 0.89 - 1.2, Math.sin(aa) * r * 0.89 - 1.2, 2.4, 2.4);
  }
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, rgba(color, 0.25 * a));
  g.addColorStop(1, rgba(color, 0));
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

/** 지글거리는 번개 경로 (바깥 발광 + 흰 심) */
export function bolt(c: C, pts: { x: number; y: number }[], color: string, a: number, jitterT: number, width = 3) {
  if (pts.length < 2 || a <= 0.01) return;
  const path = () => {
    c.beginPath();
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      if (i === 0) c.moveTo(p.x, p.y);
      const seg = 4;
      for (let j = 1; j <= seg; j++) {
        const t = j / seg;
        const off = j === seg ? 0 : Math.sin(i * 13.7 + j * 5.1 + jitterT * 40) * 7;
        const nx = -(q.y - p.y);
        const ny = q.x - p.x;
        const l = Math.hypot(nx, ny) || 1;
        c.lineTo(p.x + (q.x - p.x) * t + (nx / l) * off, p.y + (q.y - p.y) * t + (ny / l) * off);
      }
    }
  };
  c.save();
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  c.lineJoin = "round";
  path();
  c.strokeStyle = rgba(color, 0.35 * a);
  c.lineWidth = width * 3.2;
  c.stroke();
  c.strokeStyle = rgba(color, 0.9 * a);
  c.lineWidth = width;
  c.stroke();
  c.strokeStyle = `rgba(255,255,255,${a})`;
  c.lineWidth = width * 0.4;
  c.stroke();
  c.restore();
}

/** 광선 (넓은 발광 + 흰 심, 끝으로 갈수록 가늘게) */
export function beam(c: C, x1: number, y1: number, x2: number, y2: number, w: number, color: string, a: number) {
  if (a <= 0.01) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  c.strokeStyle = rgba(color, 0.3 * a);
  c.lineWidth = w * 2.2;
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
  c.strokeStyle = rgba(color, 0.8 * a);
  c.lineWidth = w;
  c.stroke();
  c.strokeStyle = `rgba(255,255,255,${0.9 * a})`;
  c.lineWidth = Math.max(1, w * 0.35);
  c.stroke();
  c.restore();
}

/** 바닥 균열 (내려찍기) */
export function cracks(c: C, x: number, y: number, r: number, a: number, color = "#1c1917", glowColor?: string) {
  if (a <= 0.01) return;
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  const n = 7;
  for (let pass = 0; pass < (glowColor ? 2 : 1); pass++) {
    c.strokeStyle = pass === 0 ? rgba(color, 0.7 * a) : rgba(glowColor!, 0.8 * a);
    c.lineWidth = pass === 0 ? 2.4 : 1;
    if (pass === 1) c.globalCompositeOperation = "lighter";
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const base = (i / n) * Math.PI * 2 + seeded(x, y, i) * 0.6;
      let px = x;
      let py = y;
      c.moveTo(px, py);
      const steps = 3;
      for (let j = 1; j <= steps; j++) {
        const ang = base + (seeded(x, y, i * 10 + j) - 0.5) * 0.9;
        const d = (r / steps) * (0.7 + seeded(y, x, i * 10 + j) * 0.6);
        px += Math.cos(ang) * d;
        py += Math.sin(ang) * d * 0.6;
        c.lineTo(px, py);
      }
    }
    c.stroke();
  }
  c.restore();
}

/** 원근 바닥 먼지 고리 */
export function dustRing(c: C, x: number, y: number, r: number, a: number, color = "#d6d3d1") {
  if (a <= 0.01 || r < 2) return;
  c.save();
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2 + seeded(x, y, i) * 0.4;
    const px = x + Math.cos(ang) * r;
    const py = y + Math.sin(ang) * r * 0.5;
    const sz = r * 0.18 * (0.7 + seeded(y, x, i) * 0.6);
    c.fillStyle = rgba(color, 0.32 * a);
    c.beginPath();
    c.arc(px, py, sz, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}
