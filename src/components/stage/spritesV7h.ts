/**
 * v7 고급 스프라이트 — 모험가 17종 + 보스 5종.
 * 공용 인체 리그(hero) 위에 직업별 머리 · 몸 · 손 장비를 얹는다.
 * 좌표 규칙은 spritesV7.ts 와 같다 (단위 반지름 1, 오른쪽을 바라봄, 발끝 y≈0.9).
 */
import { INK, cape, circ, crownHQ, ell, eyeHQ, fill, halo, jewel, limb, lin, metal, motes, poly, rad, spec, twinkle } from "./spritesV7";

type C = CanvasRenderingContext2D;
type P3 = [string, string, string];
type Item = (c: C, t: number, x: number, y: number) => void;
type Layer = (c: C, t: number) => void;

const SKIN: P3 = ["#fff3e8", "#f5c6a2", "#b07052"];
const STEEL: P3 = ["#f8fafc", "#94a3b8", "#1e293b"];
const GOLD: P3 = ["#fff7d6", "#eab308", "#713f12"];
const LEATHER: P3 = ["#c8915c", "#7c4a21", "#2e1607"];

interface Spec {
  skin?: P3;
  hair?: P3;
  hairStyle?: "short" | "long" | "spiky" | "none" | "bun";
  eye?: [string, string];
  brow?: number;
  lid?: number;
  mouth?: "smile" | "grin" | "grim" | "open" | "none";
  beard?: P3;
  body: "tunic" | "robe" | "plate";
  cloth: P3;
  trim?: string;
  pants?: P3;
  boots?: P3;
  belt?: boolean;
  sleeve?: string;
  back?: Layer;
  chest?: Layer;
  side?: Layer;
  headBack?: Layer;
  head?: Layer;
  hand?: Item;
  handFront?: Item;
  backHand?: Item;
  handPos?: [number, number];
  over?: Layer;
  bulk?: number;
}

/* ------------------------------------------------------------------ */
/* 공용 리그                                                            */
/* ------------------------------------------------------------------ */

function fist(c: C, x: number, y: number, r: number, p: P3 = SKIN) {
  circ(c, x, y, r);
  fill(c, rad(c, x - r * 0.3, y - r * 0.3, r * 1.2, p[0], p[1], p[2]));
}

function bootHQ(c: C, x: number, y: number, p: P3) {
  c.beginPath();
  c.moveTo(x - 0.08, y - 0.1);
  c.lineTo(x + 0.06, y - 0.1);
  c.quadraticCurveTo(x + 0.16, y - 0.02, x + 0.15, y + 0.04);
  c.lineTo(x - 0.09, y + 0.04);
  c.closePath();
  fill(c, lin(c, 0, y - 0.1, 0, y + 0.04, [[0, p[0]], [0.5, p[1]], [1, p[2]]]));
  spec(c, x + 0.04, y - 0.05, 0.04, 0.015, 0.4, 0);
}

function torso(c: C, o: Spec) {
  const [hi, mid, lo] = o.cloth;
  const b = o.bulk ?? 1;
  if (o.body === "robe") {
    const path = () => {
      c.beginPath();
      c.moveTo(-0.22 * b, -0.12);
      c.lineTo(0.22 * b, -0.12);
      c.quadraticCurveTo(0.34 * b, 0.4, 0.42 * b, 0.86);
      c.quadraticCurveTo(0.2, 0.9, 0, 0.86);
      c.quadraticCurveTo(-0.2, 0.9, -0.42 * b, 0.86);
      c.quadraticCurveTo(-0.34 * b, 0.4, -0.22 * b, -0.12);
      c.closePath();
    };
    path();
    fill(c, lin(c, -0.4, 0, 0.4, 0, [[0, lo], [0.35, mid], [0.6, hi], [1, lo]]));
    c.save();
    path();
    c.clip();
    // 주름
    c.strokeStyle = "rgba(0,0,0,0.22)";
    for (const x of [-0.2, 0.18, 0.3]) {
      c.beginPath();
      c.moveTo(x * 0.5, 0.2);
      c.quadraticCurveTo(x * 0.9, 0.5, x * 1.2, 0.86);
      c.stroke();
    }
    // 앞섶 장식 띠
    if (o.trim) {
      c.fillStyle = o.trim;
      c.fillRect(-0.05, -0.12, 0.1, 1.0);
      c.fillStyle = "rgba(255,255,255,0.35)";
      c.fillRect(-0.05, -0.12, 0.02, 1.0);
      c.fillStyle = o.trim;
      c.fillRect(-0.5, 0.78, 1, 0.06);
    }
    // 바닥 그늘
    c.fillStyle = "rgba(0,0,0,0.25)";
    c.fillRect(-0.5, 0.8, 1, 0.1);
    c.restore();
    return;
  }
  if (o.body === "plate") {
    // 갑옷 치마 (태싯)
    for (const s of [-1, 0, 1]) {
      c.beginPath();
      c.roundRect(s * 0.15 - 0.09, 0.32, 0.18, 0.22, 0.04);
      fill(c, metal(c, 0.32, 0.54, STEEL[0], o.cloth[1], STEEL[2]));
    }
    const path = () => {
      c.beginPath();
      c.moveTo(-0.26 * b, -0.12);
      c.lineTo(0.26 * b, -0.12);
      c.quadraticCurveTo(0.3 * b, 0.12, 0.24 * b, 0.36);
      c.quadraticCurveTo(0, 0.44, -0.24 * b, 0.36);
      c.quadraticCurveTo(-0.3 * b, 0.12, -0.26 * b, -0.12);
      c.closePath();
    };
    path();
    fill(c, metal(c, -0.12, 0.42, hi, mid, lo));
    c.save();
    path();
    c.clip();
    c.strokeStyle = "rgba(255,255,255,0.5)";
    c.beginPath();
    c.moveTo(0.02, -0.12);
    c.lineTo(0.02, 0.42);
    c.stroke();
    c.fillStyle = "rgba(0,0,0,0.25)";
    c.fillRect(-0.4, 0.2, 0.8, 0.02);
    c.fillStyle = "rgba(255,255,255,0.3)";
    ell(c, -0.1, 0.0, 0.08, 0.14, 0.3);
    c.fill();
    if (o.trim) {
      c.strokeStyle = o.trim;
      c.lineWidth *= 2.5;
      path();
      c.stroke();
    }
    c.restore();
    return;
  }
  // tunic
  const path = () => {
    c.beginPath();
    c.moveTo(-0.24 * b, -0.12);
    c.lineTo(0.24 * b, -0.12);
    c.quadraticCurveTo(0.3 * b, 0.2, 0.28 * b, 0.54);
    for (let i = 1; i <= 4; i++) c.lineTo(0.28 * b - i * 0.14 * b, 0.54 + (i % 2 ? 0.05 : 0));
    c.quadraticCurveTo(-0.3 * b, 0.2, -0.24 * b, -0.12);
    c.closePath();
  };
  path();
  fill(c, rad(c, -0.06, 0.1, 0.55, hi, mid, lo));
  c.save();
  path();
  c.clip();
  c.strokeStyle = "rgba(0,0,0,0.2)";
  c.beginPath();
  c.moveTo(-0.12, 0.34);
  c.quadraticCurveTo(-0.14, 0.46, -0.16, 0.58);
  c.moveTo(0.14, 0.34);
  c.quadraticCurveTo(0.16, 0.46, 0.18, 0.58);
  c.stroke();
  if (o.trim) {
    c.fillStyle = o.trim;
    c.fillRect(-0.4, 0.48, 0.8, 0.05);
    c.beginPath();
    c.moveTo(-0.1, -0.12);
    c.lineTo(0, 0.04);
    c.lineTo(0.1, -0.12);
    c.lineWidth *= 2.5;
    c.strokeStyle = o.trim;
    c.stroke();
  }
  c.restore();
  if (o.belt !== false) {
    limb(c, [-0.28 * b, 0.32, 0.28 * b, 0.32], 0.06, lin(c, 0, 0.29, 0, 0.35, [[0, "#6b3f1d"], [1, "#2b1607"]]), "butt");
    c.beginPath();
    c.roundRect(0.0, 0.28, 0.09, 0.08, 0.015);
    fill(c, metal(c, 0.28, 0.36, GOLD[0], GOLD[1], GOLD[2]));
  }
}

function face(c: C, t: number, o: Spec) {
  const sk = o.skin ?? SKIN;
  const hair = o.hair ?? ["#a16207", "#5b3410", "#1f0f04"];
  const style = o.hairStyle ?? "short";
  const hairFill = (y0: number, y1: number) => lin(c, 0, y0, 0, y1, [[0, hair[0]], [0.45, hair[1]], [1, hair[2]]]);
  // 뒷머리
  if (style === "long") {
    c.beginPath();
    c.moveTo(-0.3, -0.5);
    c.quadraticCurveTo(-0.42, -0.1, -0.34 + Math.sin(t * 2) * 0.02, 0.16);
    c.quadraticCurveTo(-0.1, 0.1, 0.02, 0.04);
    c.quadraticCurveTo(0.2, 0.08, 0.3, -0.1);
    c.lineTo(0.3, -0.5);
    c.closePath();
    fill(c, hairFill(-0.5, 0.16));
  }
  if (style === "bun") {
    circ(c, -0.2, -0.66, 0.11);
    fill(c, rad(c, -0.22, -0.7, 0.13, hair[0], hair[1], hair[2]));
  }
  // 귀
  ell(c, -0.27, -0.36, 0.06, 0.08);
  fill(c, rad(c, -0.27, -0.36, 0.08, sk[0], sk[1], sk[2]));
  // 얼굴
  ell(c, 0, -0.4, 0.3, 0.29);
  fill(c, rad(c, 0.04, -0.46, 0.38, sk[0], sk[1], sk[2]));
  // 볼 홍조
  for (const x of [-0.12, 0.22]) {
    ell(c, x, -0.29, 0.055, 0.03);
    c.fillStyle = "rgba(244,63,94,0.22)";
    c.fill();
  }
  // 눈
  const [ir, irLo] = o.eye ?? ["#60a5fa", "#1e3a8a"];
  const br = o.brow;
  eyeHQ(c, -0.05, -0.38, 0.068, ir, irLo, { look: 0.3, brow: br === undefined ? undefined : br, lid: o.lid });
  eyeHQ(c, 0.15, -0.38, 0.062, ir, irLo, { look: 0.3, brow: br === undefined ? undefined : -br, lid: o.lid });
  // 코
  c.save();
  c.strokeStyle = "rgba(120,60,40,0.6)";
  c.beginPath();
  c.moveTo(0.07, -0.32);
  c.quadraticCurveTo(0.1, -0.28, 0.06, -0.27);
  c.stroke();
  c.restore();
  // 입
  const m = o.mouth ?? "smile";
  c.save();
  c.lineCap = "round";
  if (m === "smile") {
    c.beginPath();
    c.moveTo(0.0, -0.22);
    c.quadraticCurveTo(0.06, -0.18, 0.12, -0.22);
    c.stroke();
  } else if (m === "grin" || m === "open") {
    c.beginPath();
    c.moveTo(-0.01, -0.23);
    c.quadraticCurveTo(0.06, m === "open" ? -0.12 : -0.15, 0.14, -0.23);
    c.closePath();
    fill(c, "#7f1d1d");
    c.beginPath();
    c.moveTo(0.0, -0.225);
    c.lineTo(0.13, -0.225);
    c.lineTo(0.12, -0.205);
    c.lineTo(0.01, -0.205);
    c.closePath();
    c.fillStyle = "#fff";
    c.fill();
  } else if (m === "grim") {
    c.beginPath();
    c.moveTo(0.0, -0.21);
    c.lineTo(0.13, -0.22);
    c.stroke();
  }
  c.restore();
  // 수염
  if (o.beard) {
    const bd = o.beard;
    c.beginPath();
    c.moveTo(-0.24, -0.34);
    c.quadraticCurveTo(-0.2, -0.24, -0.06, -0.24);
    c.quadraticCurveTo(0.06, -0.2, 0.2, -0.26);
    c.quadraticCurveTo(0.26, -0.3, 0.28, -0.36);
    c.quadraticCurveTo(0.3, -0.06, 0.06, 0.06 + Math.sin(t * 2) * 0.01);
    c.quadraticCurveTo(-0.22, -0.02, -0.24, -0.34);
    c.closePath();
    fill(c, lin(c, 0, -0.36, 0, 0.06, [[0, bd[0]], [0.5, bd[1]], [1, bd[2]]]));
    c.save();
    c.strokeStyle = "rgba(0,0,0,0.18)";
    for (const x of [-0.08, 0.04, 0.16]) {
      c.beginPath();
      c.moveTo(x, -0.2);
      c.quadraticCurveTo(x + 0.02, -0.08, x - 0.02, 0.0);
      c.stroke();
    }
    c.restore();
    // 콧수염
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(0.06, -0.26);
      c.quadraticCurveTo(0.06 + s * 0.1, -0.28, 0.06 + s * 0.16, -0.2);
      c.quadraticCurveTo(0.06 + s * 0.08, -0.22, 0.06, -0.22);
      fill(c, bd[0]);
    }
  }
  // 앞머리
  if (style === "short" || style === "long" || style === "bun") {
    c.beginPath();
    c.moveTo(-0.31, -0.36);
    c.bezierCurveTo(-0.36, -0.76, 0.34, -0.78, 0.31, -0.42);
    c.lineTo(0.26, -0.48);
    c.lineTo(0.2, -0.44);
    c.lineTo(0.12, -0.52);
    c.lineTo(0.04, -0.47);
    c.lineTo(-0.04, -0.54);
    c.lineTo(-0.12, -0.48);
    c.quadraticCurveTo(-0.24, -0.5, -0.26, -0.3);
    c.closePath();
    fill(c, hairFill(-0.7, -0.3));
    // 천사의 고리 하이라이트
    c.save();
    c.strokeStyle = "rgba(255,255,255,0.45)";
    c.lineWidth *= 2;
    c.beginPath();
    c.arc(0, -0.5, 0.2, -2.6, -1.4);
    c.stroke();
    c.restore();
  } else if (style === "spiky") {
    c.beginPath();
    c.moveTo(-0.32, -0.34);
    const pts = [-0.36, -0.62, -0.24, -0.6, -0.22, -0.8, -0.08, -0.66, 0.02, -0.86, 0.1, -0.66, 0.24, -0.78, 0.24, -0.58, 0.36, -0.54, 0.3, -0.44];
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.lineTo(0.18, -0.48);
    c.lineTo(0.08, -0.54);
    c.lineTo(-0.04, -0.48);
    c.lineTo(-0.16, -0.52);
    c.quadraticCurveTo(-0.24, -0.46, -0.26, -0.3);
    c.closePath();
    fill(c, hairFill(-0.86, -0.3));
  }
}

function hero(c: C, t: number, o: Spec) {
  const bob = Math.abs(Math.sin(t * 5)) * 0.022;
  const step = Math.sin(t * 5) * 0.025;
  const sleeve = o.sleeve ?? o.cloth[1];
  const pants = o.pants ?? ["#6b5b4b", "#3f3226", "#17110b"];
  const boots = o.boots ?? LEATHER;
  o.back?.(c, t);
  // 다리
  if (o.body !== "robe") {
    for (const s of [-1, 1]) {
      const sx = s * 0.11 + s * step;
      limb(c, [s * 0.1, 0.46, sx, 0.78], 0.13, lin(c, 0, 0.46, 0, 0.8, [[0, pants[0]], [0.5, pants[1]], [1, pants[2]]]));
      bootHQ(c, sx, 0.86, boots);
    }
  } else {
    for (const s of [-1, 1]) bootHQ(c, s * 0.14, 0.88, boots);
  }
  c.save();
  c.translate(0, -bob);
  // 뒷팔
  const [bhx, bhy] = [-0.32, 0.26];
  limb(c, [-0.2, -0.04, -0.34, 0.1, bhx, bhy], 0.11, sleeve);
  o.backHand?.(c, t, bhx, bhy);
  fist(c, bhx, bhy, 0.065, o.skin ?? SKIN);
  torso(c, o);
  o.chest?.(c, t);
  o.side?.(c, t);
  // 머리
  c.save();
  c.translate(0, Math.sin(t * 5 + 0.6) * 0.008);
  o.headBack?.(c, t);
  face(c, t, o);
  o.head?.(c, t);
  c.restore();
  // 앞팔 + 무기
  const [hx, hy] = o.handPos ?? [0.34, 0.22];
  o.hand?.(c, t, hx, hy);
  limb(c, [0.21, -0.02, Math.max(0.3, (0.21 + hx) / 2 + 0.06), Math.max(hy, 0.0) + 0.1, hx, hy], 0.11, sleeve);
  fist(c, hx, hy, 0.066, o.skin ?? SKIN);
  o.handFront?.(c, t, hx, hy);
  o.over?.(c, t);
  c.restore();
}

/* ------------------------------------------------------------------ */
/* 장비                                                                  */
/* ------------------------------------------------------------------ */

function pauldrons(c: C, p: P3, big = 1, trim?: string) {
  for (const s of [-1, 1]) {
    c.beginPath();
    c.ellipse(s * 0.25, -0.08, 0.15 * big, 0.11 * big, s * 0.35, Math.PI, 0);
    c.quadraticCurveTo(s * 0.25 + 0.15 * big, 0.0, s * 0.25, 0.02);
    c.quadraticCurveTo(s * 0.25 - 0.15 * big, 0.0, s * 0.25 - 0.15 * big, -0.08);
    c.closePath();
    fill(c, metal(c, -0.2, 0.02, p[0], p[1], p[2]));
    if (trim) {
      c.save();
      c.strokeStyle = trim;
      c.lineWidth *= 2;
      c.beginPath();
      c.ellipse(s * 0.25, -0.06, 0.13 * big, 0.08 * big, s * 0.35, Math.PI * 1.1, Math.PI * 1.9);
      c.stroke();
      c.restore();
    }
  }
}

function sword(c: C, x: number, y: number, ang: number, len: number, opt: { glow?: string; gold?: boolean; wide?: number } = {}) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  const w = opt.wide ?? 0.05;
  poly(c, [-w, 0, w, 0, w * 0.8, -len, 0, -len - w * 2, -w * 0.8, -len]);
  fill(c, lin(c, -w, 0, w, 0, [[0, "#ffffff"], [0.5, "#cbd5e1"], [0.51, "#94a3b8"], [1, "#475569"]]));
  if (opt.glow) {
    c.save();
    c.globalCompositeOperation = "lighter";
    c.strokeStyle = opt.glow;
    c.lineWidth *= 3;
    c.beginPath();
    c.moveTo(0, -0.04);
    c.lineTo(0, -len);
    c.stroke();
    c.restore();
    halo(c, 0, -len * 0.6, len * 0.5, opt.glow, 0.4);
  }
  const g = opt.gold ?? true;
  poly(c, [-0.13, -0.02, 0.13, -0.02, 0.15, 0.03, -0.15, 0.03]);
  fill(c, metal(c, -0.02, 0.03, g ? GOLD[0] : STEEL[0], g ? GOLD[1] : STEEL[1], g ? GOLD[2] : STEEL[2]));
  limb(c, [0, 0.03, 0, 0.15], 0.045, "#3b2412");
  circ(c, 0, 0.17, 0.03);
  fill(c, metal(c, 0.14, 0.2, GOLD[0], GOLD[1], GOLD[2]));
  c.restore();
}

function staff(c: C, t: number, x: number, y: number, orb: P3, glow: string, top: "fork" | "crescent" | "cross" | "plain" = "fork", len = 0.62) {
  limb(c, [x, y + 0.5, x, y - len], 0.05, lin(c, x - 0.03, 0, x + 0.03, 0, [[0, "#a16207"], [1, "#3b1d06"]]));
  for (const yy of [y - 0.1, y + 0.2]) {
    c.beginPath();
    c.rect(x - 0.035, yy, 0.07, 0.03);
    fill(c, metal(c, yy, yy + 0.03, GOLD[0], GOLD[1], GOLD[2]));
  }
  const oy = y - len - 0.08;
  c.save();
  c.strokeStyle = INK;
  if (top === "fork") {
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(x, y - len + 0.04);
      c.quadraticCurveTo(x + s * 0.14, oy, x + s * 0.04, oy - 0.1);
      c.lineWidth *= 3;
      c.strokeStyle = "#5b3410";
      c.stroke();
      c.lineWidth /= 3;
    }
  } else if (top === "crescent") {
    c.beginPath();
    c.arc(x, oy, 0.13, 0.5, Math.PI * 2 - 0.5 + Math.PI, false);
    c.lineWidth *= 4;
    c.strokeStyle = GOLD[1];
    c.stroke();
    c.lineWidth /= 4;
  } else if (top === "cross") {
    poly(c, [x - 0.025, oy - 0.2, x + 0.025, oy - 0.2, x + 0.025, oy + 0.05, x - 0.025, oy + 0.05]);
    fill(c, metal(c, oy - 0.2, oy + 0.05, GOLD[0], GOLD[1], GOLD[2]));
    poly(c, [x - 0.1, oy - 0.12, x + 0.1, oy - 0.12, x + 0.1, oy - 0.08, x - 0.1, oy - 0.08]);
    fill(c, metal(c, oy - 0.12, oy - 0.08, GOLD[0], GOLD[1], GOLD[2]));
  }
  c.restore();
  halo(c, x, oy, 0.24, glow, 0.7 + Math.sin(t * 4) * 0.3);
  circ(c, x, oy, 0.075);
  fill(c, rad(c, x - 0.02, oy - 0.02, 0.09, orb[0], orb[1], orb[2]));
  twinkle(c, x - 0.025, oy - 0.03, 0.05);
}

function kiteShield(c: C, x: number, y: number, s: number, face: P3, rim: P3, emblem?: (c: C) => void) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  const path = (k: number) => {
    c.beginPath();
    c.moveTo(-0.2 * k, -0.26 * k);
    c.quadraticCurveTo(0, -0.32 * k, 0.2 * k, -0.26 * k);
    c.quadraticCurveTo(0.22 * k, 0.12 * k, 0, 0.36 * k);
    c.quadraticCurveTo(-0.22 * k, 0.12 * k, -0.2 * k, -0.26 * k);
    c.closePath();
  };
  path(1);
  fill(c, metal(c, -0.3, 0.36, rim[0], rim[1], rim[2]));
  path(0.82);
  fill(c, rad(c, -0.06, -0.1, 0.35, face[0], face[1], face[2]));
  emblem?.(c);
  spec(c, -0.08, -0.14, 0.06, 0.03, 0.55);
  c.restore();
}

function hood(col: P3, opts: { peak?: boolean } = {}): { back: Layer; front: Layer } {
  return {
    back: (c) => {
      ell(c, -0.02, -0.4, 0.38, 0.38);
      fill(c, rad(c, -0.06, -0.5, 0.42, col[0], col[1], col[2]));
    },
    front: (c) => {
      c.beginPath();
      c.moveTo(-0.36, -0.2);
      c.bezierCurveTo(-0.42, -0.86, 0.38, -0.92, 0.36, -0.34);
      if (opts.peak) {
        c.lineTo(0.4, -0.3);
      }
      c.quadraticCurveTo(0.3, -0.56, 0.02, -0.6);
      c.quadraticCurveTo(-0.26, -0.58, -0.3, -0.24);
      c.closePath();
      fill(c, lin(c, 0, -0.86, 0, -0.2, [[0, col[0]], [0.5, col[1]], [1, col[2]]]));
      c.save();
      c.strokeStyle = "rgba(255,255,255,0.25)";
      c.beginPath();
      c.moveTo(-0.26, -0.3);
      c.quadraticCurveTo(-0.24, -0.58, 0.02, -0.62);
      c.stroke();
      c.restore();
    },
  };
}

function bow(c: C, t: number, x: number, y: number, col: P3, glow?: string) {
  const pull = (Math.sin(t * 3) * 0.5 + 0.5) * 0.08;
  c.save();
  c.translate(x + 0.06, y - 0.04);
  // 활대
  c.beginPath();
  c.moveTo(-0.06, -0.46);
  c.quadraticCurveTo(0.28, -0.3, 0.12, 0);
  c.quadraticCurveTo(0.28, 0.3, -0.06, 0.46);
  c.lineWidth *= 3.6;
  c.strokeStyle = INK;
  c.stroke();
  c.lineWidth /= 1.8;
  c.strokeStyle = lin(c, 0, -0.46, 0, 0.46, [[0, col[0]], [0.5, col[1]], [1, col[0]]]);
  c.stroke();
  c.lineWidth /= 2;
  // 시위 + 화살
  c.strokeStyle = "rgba(255,255,255,0.85)";
  c.beginPath();
  c.moveTo(-0.06, -0.46);
  c.lineTo(-0.1 - pull, 0);
  c.lineTo(-0.06, 0.46);
  c.stroke();
  limb(c, [-0.12 - pull, 0, 0.44, 0], 0.025, "#7c4a21");
  poly(c, [0.44, -0.04, 0.54, 0, 0.44, 0.04]);
  fill(c, metal(c, -0.04, 0.04, STEEL[0], STEEL[1], STEEL[2]));
  for (const s of [-1, 1]) {
    poly(c, [-0.1 - pull, 0, -0.04 - pull, s * 0.05, 0.0 - pull, 0]);
    fill(c, "#ef4444", null);
  }
  if (glow) halo(c, 0.44, 0, 0.16, glow, 0.8);
  c.restore();
}

function quiver(c: C, col: P3 = LEATHER) {
  c.save();
  c.translate(-0.26, -0.02);
  c.rotate(-0.4);
  for (let i = 0; i < 3; i++) {
    limb(c, [-0.04 + i * 0.04, -0.12, -0.04 + i * 0.04, -0.3], 0.02, "#a16207");
    poly(c, [-0.07 + i * 0.04, -0.3, -0.04 + i * 0.04, -0.4, -0.01 + i * 0.04, -0.3]);
    fill(c, i === 1 ? "#facc15" : "#ef4444", null);
  }
  c.beginPath();
  c.roundRect(-0.09, -0.16, 0.18, 0.46, 0.05);
  fill(c, lin(c, -0.09, 0, 0.09, 0, [[0, col[0]], [0.5, col[1]], [1, col[2]]]));
  c.fillStyle = GOLD[1];
  c.fillRect(-0.09, -0.12, 0.18, 0.03);
  c.restore();
}

function axeHead(c: C, x: number, y: number, ang: number, len: number, double: boolean, glow?: string) {
  c.save();
  c.translate(x, y);
  c.rotate(ang);
  limb(c, [0, 0.16, 0, -len], 0.05, lin(c, -0.03, 0, 0.03, 0, [[0, "#a16207"], [1, "#3b1d06"]]));
  const blade = (s: number) => {
    c.beginPath();
    c.moveTo(s * 0.02, -len + 0.04);
    c.quadraticCurveTo(s * 0.18, -len + 0.0, s * 0.28, -len - 0.08);
    c.quadraticCurveTo(s * 0.34, -len + 0.14, s * 0.26, -len + 0.34);
    c.quadraticCurveTo(s * 0.16, -len + 0.22, s * 0.02, -len + 0.22);
    c.closePath();
    fill(c, lin(c, 0, -len - 0.08, s * 0.3, -len + 0.3, [[0, "#ffffff"], [0.4, "#cbd5e1"], [1, "#475569"]]));
    c.save();
    c.strokeStyle = "rgba(255,255,255,0.8)";
    c.beginPath();
    c.moveTo(s * 0.27, -len - 0.04);
    c.quadraticCurveTo(s * 0.32, -len + 0.14, s * 0.25, -len + 0.3);
    c.stroke();
    c.restore();
  };
  blade(1);
  if (double) blade(-1);
  c.beginPath();
  c.rect(-0.04, -len + 0.02, 0.08, 0.22);
  fill(c, metal(c, -len, -len + 0.24, GOLD[0], GOLD[1], GOLD[2]));
  if (glow) halo(c, 0.1, -len + 0.1, 0.3, glow, 0.6);
  c.restore();
}

/* ------------------------------------------------------------------ */
/* 직업별                                                                */
/* ------------------------------------------------------------------ */

function recruit(c: C, t: number) {
  hero(c, t, {
    body: "tunic",
    cloth: ["#e7d3b0", "#a68a64", "#4a3a22"],
    trim: "#7c2d12",
    hair: ["#d6a35c", "#8a5a24", "#3b2008"],
    eye: ["#a16207", "#422006"],
    mouth: "open",
    chest: (c) => {
      // 가죽 조끼
      for (const s of [-1, 1]) {
        poly(c, [s * 0.06, -0.12, s * 0.24, -0.12, s * 0.27, 0.3, s * 0.08, 0.3]);
        fill(c, lin(c, 0, -0.12, 0, 0.3, [[0, "#b45309"], [1, "#451a03"]]));
      }
    },
    head: (c) => {
      // 둥근 쇠모자
      c.beginPath();
      c.moveTo(-0.34, -0.48);
      c.bezierCurveTo(-0.3, -0.84, 0.3, -0.84, 0.34, -0.48);
      c.quadraticCurveTo(0, -0.56, -0.34, -0.48);
      c.closePath();
      fill(c, metal(c, -0.8, -0.48, STEEL[0], STEEL[1], STEEL[2]));
      ell(c, 0, -0.48, 0.38, 0.05);
      fill(c, metal(c, -0.53, -0.43, STEEL[0], STEEL[1], STEEL[2]));
      spec(c, -0.12, -0.7, 0.08, 0.03, 0.6);
    },
    hand: (c, t, x, y) => {
      // 창
      limb(c, [x, y + 0.6, x + 0.02, y - 0.62], 0.04, lin(c, x - 0.02, 0, x + 0.02, 0, [[0, "#a16207"], [1, "#451a03"]]));
      poly(c, [x - 0.05, y - 0.6, x + 0.02, y - 0.86, x + 0.09, y - 0.6, x + 0.02, y - 0.55]);
      fill(c, lin(c, x - 0.05, 0, x + 0.09, 0, [[0, "#ffffff"], [0.5, "#cbd5e1"], [1, "#475569"]]));
      poly(c, [x - 0.02, y - 0.56, x + 0.06, y - 0.56, x + 0.08, y - 0.5, x - 0.04, y - 0.5]);
      fill(c, "#b91c1c");
    },
  });
}

function knight(c: C, t: number) {
  hero(c, t, {
    body: "plate",
    cloth: STEEL,
    trim: "#facc15",
    hair: ["#7c4a21", "#4a2a10", "#1a0d04"],
    eye: ["#38bdf8", "#0c4a6e"],
    brow: 0.4,
    mouth: "grim",
    pants: STEEL,
    boots: STEEL,
    sleeve: "#64748b",
    back: (c, t) => cape(c, t, -0.22, 0.22, -0.1, 0.9, ["#ef4444", "#b91c1c", "#450a0a"]),
    chest: (c) => {
      // 사자 문장 휘장
      poly(c, [-0.12, -0.1, 0.14, -0.1, 0.14, 0.28, 0.01, 0.36, -0.12, 0.28]);
      fill(c, lin(c, 0, -0.1, 0, 0.36, [[0, "#dc2626"], [1, "#7f1d1d"]]));
      jewel(c, 0.01, 0.1, 0.05, "#fef3c7", "#facc15", "#713f12");
      pauldrons(c, STEEL, 1, "#facc15");
    },
    side: (c) =>
      kiteShield(c, -0.3, 0.16, 1, ["#ef4444", "#b91c1c", "#450a0a"], GOLD, (c) => {
        poly(c, [0, -0.16, 0.06, 0.0, 0, 0.18, -0.06, 0.0]);
        fill(c, metal(c, -0.16, 0.18, GOLD[0], GOLD[1], GOLD[2]));
      }),
    head: (c, t) => {
      // 열린 투구 + 볏
      c.beginPath();
      c.moveTo(-0.34, -0.26);
      c.lineTo(-0.34, -0.5);
      c.bezierCurveTo(-0.32, -0.88, 0.32, -0.88, 0.34, -0.5);
      c.lineTo(0.34, -0.42);
      c.quadraticCurveTo(0.1, -0.58, -0.2, -0.5);
      c.lineTo(-0.2, -0.22);
      c.closePath();
      fill(c, metal(c, -0.84, -0.22, STEEL[0], STEEL[1], STEEL[2]));
      limb(c, [0.0, -0.84, 0.0, -0.56], 0.05, metal(c, -0.84, -0.56, GOLD[0], GOLD[1], GOLD[2]), "butt");
      spec(c, -0.14, -0.7, 0.07, 0.03, 0.65);
      // 깃털
      c.beginPath();
      c.moveTo(0, -0.84);
      c.quadraticCurveTo(-0.28, -1.02, -0.52 + Math.sin(t * 3) * 0.03, -0.86);
      c.quadraticCurveTo(-0.28, -0.88, -0.02, -0.76);
      fill(c, lin(c, 0, -1.0, -0.5, -0.8, [[0, "#f87171"], [1, "#991b1b"]]));
    },
    hand: (c, t, x, y) => sword(c, x, y, -0.25 + Math.sin(t * 2.5) * 0.06, 0.62),
  });
}

function archer(c: C, t: number, ranger: boolean) {
  const cl: P3 = ranger ? ["#4ade80", "#166534", "#052e16"] : ["#86efac", "#15803d", "#052e16"];
  const h = hood(ranger ? ["#4d7c0f", "#365314", "#1a2e05"] : ["#4ade80", "#15803d", "#052e16"], { peak: true });
  hero(c, t, {
    body: "tunic",
    cloth: ranger ? ["#d6b48a", "#8a6440", "#3b2410"] : ["#e7cfa5", "#a37e52", "#4a3420"],
    trim: cl[1],
    hair: ranger ? ["#fdba74", "#c2410c", "#431407"] : ["#a16207", "#5b3410", "#1f0f04"],
    hairStyle: ranger ? "long" : "short",
    eye: ["#4ade80", "#14532d"],
    brow: ranger ? 0.3 : undefined,
    pants: ["#57534e", "#292524", "#0c0a09"],
    back: (c, t) => {
      cape(c, t, -0.24, 0.16, -0.1, 0.78, cl, 0.05);
      quiver(c);
    },
    headBack: h.back,
    head: (c) => {
      h.front(c, t);
      if (ranger) {
        // 깃털 장식
        c.beginPath();
        c.moveTo(0.24, -0.66);
        c.quadraticCurveTo(0.5, -0.9, 0.44, -1.0);
        c.quadraticCurveTo(0.36, -0.82, 0.2, -0.62);
        fill(c, lin(c, 0.2, -0.6, 0.44, -1.0, [[0, "#fef3c7"], [1, "#f59e0b"]]));
      }
    },
    chest: (c) => {
      limb(c, [-0.22, -0.1, 0.2, 0.3], 0.04, "#5b3410");
      if (ranger) jewel(c, -0.12, -0.02, 0.035, "#fef3c7", "#f59e0b", "#78350f");
    },
    handPos: [0.4, 0.12],
    hand: (c, t, x, y) => bow(c, t, x, y, ranger ? ["#fde68a", "#a16207", "#422006"] : ["#d6a35c", "#7c4a21", "#2e1607"], ranger ? "rgba(250,204,21,0.8)" : undefined),
  });
}

function wizardHat(c: C, t: number, col: P3, band: string, star: string, tall = 1) {
  const tip = Math.sin(t * 2) * 0.04;
  ell(c, 0, -0.56, 0.48, 0.1);
  fill(c, lin(c, 0, -0.66, 0, -0.46, [[0, col[0]], [1, col[2]]]));
  c.beginPath();
  c.moveTo(-0.28, -0.58);
  c.quadraticCurveTo(-0.16, -0.9 * tall, 0.1, -1.12 * tall);
  c.quadraticCurveTo(0.34 + tip, -1.12 * tall, 0.44 + tip, -1.0 * tall);
  c.quadraticCurveTo(0.28, -1.02 * tall, 0.2, -0.92 * tall);
  c.quadraticCurveTo(0.24, -0.76, 0.3, -0.58);
  c.quadraticCurveTo(0, -0.64, -0.28, -0.58);
  c.closePath();
  fill(c, lin(c, -0.3, -1.1, 0.3, -0.58, [[0, col[0]], [0.5, col[1]], [1, col[2]]]));
  c.beginPath();
  c.moveTo(-0.28, -0.6);
  c.quadraticCurveTo(0, -0.66, 0.3, -0.6);
  c.lineTo(0.28, -0.68);
  c.quadraticCurveTo(0, -0.74, -0.26, -0.68);
  c.closePath();
  fill(c, metal(c, -0.74, -0.6, GOLD[0], band, GOLD[2]));
  jewel(c, 0.02, -0.66, 0.04, "#ffffff", star, "#1e1b4b", star);
  for (const [x, y, r] of [
    [-0.08, -0.84, 0.03],
    [0.12, -0.96, 0.022],
  ] as [number, number, number][])
    twinkle(c, x, y, r, "#fef9c3", 0.9);
}

function caster(c: C, t: number, arch: boolean) {
  const robe: P3 = arch ? ["#c084fc", "#7e22ce", "#2e1065"] : ["#60a5fa", "#1d4ed8", "#0b1a4d"];
  const orb: P3 = arch ? ["#fdf4ff", "#e879f9", "#701a75"] : ["#eff6ff", "#60a5fa", "#1e3a8a"];
  const glow = arch ? "rgba(232,121,249,0.9)" : "rgba(96,165,250,0.9)";
  hero(c, t, {
    body: "robe",
    cloth: robe,
    trim: "#facc15",
    hair: ["#ffffff", "#d4d4d8", "#71717a"],
    hairStyle: "none",
    beard: ["#ffffff", "#e4e4e7", "#a1a1aa"],
    eye: arch ? ["#e879f9", "#701a75"] : ["#60a5fa", "#1e3a8a"],
    brow: 0.2,
    lid: 0.3,
    mouth: "none",
    boots: ["#6b21a8", "#3b0764", "#1e0533"],
    back: arch ? (c, t) => {
      // 떠다니는 룬 고리
      c.save();
      c.globalCompositeOperation = "lighter";
      c.strokeStyle = glow;
      c.lineWidth *= 1.5;
      c.beginPath();
      c.ellipse(0, 0.86, 0.6, 0.14, 0, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 6; i++) {
        const a = t * 0.8 + (i / 6) * Math.PI * 2;
        twinkle(c, Math.cos(a) * 0.6, 0.86 + Math.sin(a) * 0.14, 0.035, "#f5d0fe");
      }
      c.restore();
    } : undefined,
    chest: (c) => {
      // 망토 어깨 + 브로치
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(0, -0.14);
        c.quadraticCurveTo(s * 0.3, -0.16, s * 0.34, 0.08);
        c.quadraticCurveTo(s * 0.18, 0.04, 0, 0.02);
        c.closePath();
        fill(c, lin(c, 0, -0.16, 0, 0.08, [[0, robe[0]], [1, robe[2]]]));
      }
      jewel(c, 0, 0.0, 0.045, orb[0], orb[1], orb[2], glow);
    },
    head: (c, t) => wizardHat(c, t, robe, GOLD[1], orb[1], arch ? 1.08 : 1),
    hand: (c, t, x, y) => staff(c, t, x + 0.02, y, orb, glow, arch ? "crescent" : "fork"),
    backHand: arch
      ? (c, t, x, y) => {
          // 펼친 마도서
          c.save();
          c.translate(x - 0.02, y - 0.04);
          c.rotate(-0.2);
          for (const s of [-1, 1]) {
            poly(c, [0, 0, s * 0.16, -0.04, s * 0.16, 0.1, 0, 0.14]);
            fill(c, s < 0 ? "#fef3c7" : "#fde68a");
          }
          c.restore();
          halo(c, x - 0.02, y - 0.04, 0.2, glow, 0.5 + Math.sin(t * 5) * 0.2);
        }
      : undefined,
    over: arch ? (c, t) => motes(c, t, 6, "#f0abfc", 0.55, 1.5, 0.02, 21) : undefined,
  });
}

function healer(c: C, t: number, saint: boolean) {
  const accent = saint ? "#eab308" : "#16a34a";
  const orb: P3 = saint ? ["#fffbeb", "#fde047", "#a16207"] : ["#f0fdf4", "#4ade80", "#14532d"];
  const glow = saint ? "rgba(253,224,71,0.9)" : "rgba(74,222,128,0.9)";
  const h = hood(["#ffffff", "#e7e5e4", "#a8a29e"]);
  hero(c, t, {
    body: "robe",
    cloth: ["#ffffff", "#e7e5e4", "#8f8a85"],
    trim: accent,
    hair: saint ? ["#fef9c3", "#facc15", "#a16207"] : ["#a16207", "#5b3410", "#1f0f04"],
    hairStyle: "long",
    eye: saint ? ["#fbbf24", "#78350f"] : ["#22c55e", "#14532d"],
    boots: ["#e7e5e4", "#a8a29e", "#44403c"],
    back: saint ? (c, t) => {
      // 빛의 날개
      for (const s of [-1, 1]) {
        c.save();
        c.globalAlpha *= 0.9;
        for (let i = 0; i < 4; i++) {
          const a = -0.4 - i * 0.28 + Math.sin(t * 2) * 0.05;
          c.beginPath();
          c.ellipse(s * (0.3 + i * 0.08), -0.1 - i * 0.04, 0.34 - i * 0.04, 0.08, s * a, 0, Math.PI * 2);
          fill(c, lin(c, 0, -0.3, s * 0.6, 0, [[0, "#ffffff"], [1, "#fde68a"]]));
        }
        c.restore();
      }
      halo(c, 0, -0.2, 0.8, "rgba(254,240,138,0.6)", 0.5);
    } : undefined,
    headBack: h.back,
    head: (c, t) => {
      h.front(c, t);
      c.save();
      c.strokeStyle = accent;
      c.lineWidth *= 2.5;
      c.beginPath();
      c.moveTo(-0.3, -0.24);
      c.quadraticCurveTo(-0.26, -0.6, 0.02, -0.62);
      c.quadraticCurveTo(0.3, -0.58, 0.34, -0.36);
      c.stroke();
      c.restore();
      if (saint) {
        // 후광
        const y = -0.98 + Math.sin(t * 2.4) * 0.02;
        halo(c, 0, y, 0.32, "rgba(254,240,138,0.9)", 0.8);
        c.save();
        c.lineWidth *= 3.5;
        c.strokeStyle = INK;
        c.beginPath();
        c.ellipse(0, y, 0.24, 0.07, 0, 0, Math.PI * 2);
        c.stroke();
        c.lineWidth /= 1.75;
        c.strokeStyle = "#fde047";
        c.stroke();
        c.restore();
      }
    },
    chest: (c) => {
      // 영대 + 십자 문장
      for (const s of [-1, 1]) {
        c.beginPath();
        c.rect(s * 0.12 - 0.035, -0.12, 0.07, 0.86);
        fill(c, lin(c, 0, -0.12, 0, 0.74, [[0, accent], [1, saint ? "#713f12" : "#14532d"]]));
      }
      poly(c, [-0.03, 0.12, 0.03, 0.12, 0.03, 0.18, 0.09, 0.18, 0.09, 0.24, 0.03, 0.24, 0.03, 0.34, -0.03, 0.34, -0.03, 0.24, -0.09, 0.24, -0.09, 0.18, -0.03, 0.18]);
      fill(c, metal(c, 0.12, 0.34, GOLD[0], GOLD[1], GOLD[2]));
    },
    hand: (c, t, x, y) => staff(c, t, x + 0.02, y, orb, glow, "cross", 0.58),
    over: (c, t) => motes(c, t, saint ? 7 : 4, saint ? "#fef08a" : "#86efac", 0.5, 1.4, 0.02, 5),
  });
}

function thief(c: C, t: number) {
  const h = hood(["#57534e", "#292524", "#0c0a09"], { peak: true });
  hero(c, t, {
    body: "tunic",
    cloth: ["#57534e", "#292524", "#0c0a09"],
    trim: "#7c3aed",
    hairStyle: "none",
    eye: ["#facc15", "#713f12"],
    brow: 0.6,
    lid: 0.3,
    mouth: "none",
    pants: ["#44403c", "#1c1917", "#0c0a09"],
    boots: ["#57534e", "#1c1917", "#000000"],
    back: (c, t) => cape(c, t, -0.22, 0.16, -0.1, 0.66, ["#44403c", "#1c1917", "#000000"], 0.08),
    headBack: h.back,
    head: (c, t) => {
      // 복면
      c.beginPath();
      c.moveTo(-0.29, -0.32);
      c.quadraticCurveTo(0.04, -0.28, 0.31, -0.33);
      c.quadraticCurveTo(0.3, -0.12, 0.04, -0.1);
      c.quadraticCurveTo(-0.26, -0.12, -0.29, -0.32);
      c.closePath();
      fill(c, lin(c, 0, -0.33, 0, -0.1, [[0, "#3f3f46"], [1, "#09090b"]]));
      h.front(c, t);
    },
    chest: (c) => {
      limb(c, [-0.22, -0.1, 0.22, 0.28], 0.04, "#1c1917");
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.roundRect(-0.16 + i * 0.12, 0.0 + i * 0.1 - 0.02, 0.05, 0.08, 0.01);
        fill(c, metal(c, i * 0.1 - 0.02, i * 0.1 + 0.06, STEEL[0], STEEL[1], STEEL[2]));
      }
      // 돈주머니
      ell(c, 0.18, 0.4, 0.06, 0.07);
      fill(c, rad(c, 0.17, 0.38, 0.08, "#fde68a", "#ca8a04", "#713f12"));
    },
    backHand: (c, t, x, y) => sword(c, x, y, -2.5, 0.3, { gold: false, wide: 0.035 }),
    hand: (c, t, x, y) => sword(c, x, y, 0.5 + Math.sin(t * 6) * 0.1, 0.32, { gold: false, wide: 0.035, glow: "rgba(167,139,250,0.7)" }),
  });
}

function shieldbearer(c: C, t: number) {
  hero(c, t, {
    body: "plate",
    cloth: ["#e2e8f0", "#64748b", "#0f172a"],
    hair: ["#78350f", "#451a03", "#1c0a02"],
    eye: ["#a16207", "#422006"],
    brow: 0.5,
    mouth: "grim",
    pants: STEEL,
    boots: STEEL,
    sleeve: "#475569",
    bulk: 1.1,
    chest: (c) => pauldrons(c, STEEL, 1.15),
    head: (c) => {
      // 케틀 헬름 (챙 넓은 철모)
      c.beginPath();
      c.moveTo(-0.3, -0.46);
      c.bezierCurveTo(-0.3, -0.86, 0.3, -0.86, 0.3, -0.46);
      c.closePath();
      fill(c, metal(c, -0.86, -0.46, STEEL[0], STEEL[1], STEEL[2]));
      ell(c, 0, -0.47, 0.44, 0.07);
      fill(c, metal(c, -0.54, -0.4, STEEL[0], STEEL[1], STEEL[2]));
      limb(c, [0, -0.8, 0, -0.54], 0.04, "rgba(255,255,255,0.4)", "butt");
    },
    handPos: [0.3, 0.2],
    handFront: (c) => {
      // 거대한 탑 방패 (몸 앞)
      c.save();
      c.translate(0.14, 0.24);
      const path = (k: number) => {
        c.beginPath();
        c.roundRect(-0.26 * k, -0.4 * k, 0.52 * k, 0.8 * k, 0.08 * k);
      };
      path(1);
      fill(c, metal(c, -0.4, 0.4, STEEL[0], STEEL[1], STEEL[2]));
      path(0.86);
      fill(c, lin(c, -0.2, -0.3, 0.2, 0.3, [[0, "#93c5fd"], [0.5, "#2563eb"], [1, "#172554"]]));
      // 성 문장
      poly(c, [-0.1, 0.12, -0.1, -0.06, -0.06, -0.06, -0.06, -0.1, -0.02, -0.1, -0.02, -0.06, 0.02, -0.06, 0.02, -0.1, 0.06, -0.1, 0.06, -0.06, 0.1, -0.06, 0.1, 0.12]);
      fill(c, metal(c, -0.1, 0.12, GOLD[0], GOLD[1], GOLD[2]));
      for (const [x, y] of [
        [-0.18, -0.3],
        [0.18, -0.3],
        [-0.18, 0.3],
        [0.18, 0.3],
      ]) {
        circ(c, x, y, 0.025);
        fill(c, rad(c, x, y, 0.03, "#ffffff", "#cbd5e1", "#334155"), null);
      }
      spec(c, -0.14, -0.22, 0.05, 0.12, 0.45, 0);
      c.restore();
    },
  });
}

function paladin(c: C, t: number, king = false) {
  const pal: P3 = king ? ["#ffffff", "#e2e8f0", "#64748b"] : GOLD;
  hero(c, t, {
    body: "plate",
    cloth: pal,
    trim: king ? "#facc15" : "#ffffff",
    hair: king ? ["#fde68a", "#ca8a04", "#713f12"] : ["#fde68a", "#d97706", "#78350f"],
    hairStyle: king ? "long" : "short",
    eye: ["#38bdf8", "#0c4a6e"],
    brow: 0.3,
    mouth: king ? "grim" : "smile",
    pants: pal,
    boots: pal,
    sleeve: king ? "#94a3b8" : "#ca8a04",
    bulk: 1.05,
    back: (c, t) => cape(c, t, -0.24, 0.24, -0.1, 0.92, king ? ["#60a5fa", "#1d4ed8", "#172554"] : ["#ffffff", "#e5e7eb", "#9ca3af"]),
    chest: (c) => {
      // 태양 문장
      halo(c, 0.01, 0.1, 0.16, "rgba(254,240,138,0.8)", 0.7);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        poly(c, [0.01 + Math.cos(a) * 0.05, 0.1 + Math.sin(a) * 0.05, 0.01 + Math.cos(a + 0.2) * 0.11, 0.1 + Math.sin(a + 0.2) * 0.11, 0.01 + Math.cos(a + 0.4) * 0.05, 0.1 + Math.sin(a + 0.4) * 0.05]);
        fill(c, "#fef9c3", null);
      }
      jewel(c, 0.01, 0.1, 0.045, "#ffffff", "#38bdf8", "#0c4a6e", "rgba(56,189,248,0.7)");
      pauldrons(c, pal, 1.2, king ? "#facc15" : "#ffffff");
    },
    side: (c) =>
      kiteShield(c, -0.32, 0.18, 1.05, ["#ffffff", "#e5e7eb", "#9ca3af"], GOLD, (c) => {
        poly(c, [-0.025, -0.18, 0.025, -0.18, 0.025, -0.04, 0.1, -0.04, 0.1, 0.01, 0.025, 0.01, 0.025, 0.22, -0.025, 0.22, -0.025, 0.01, -0.1, 0.01, -0.1, -0.04, -0.025, -0.04]);
        fill(c, metal(c, -0.18, 0.22, GOLD[0], GOLD[1], GOLD[2]));
      }),
    head: (c, t) => {
      if (king) return;
      // 날개 달린 금관 투구
      c.beginPath();
      c.moveTo(-0.33, -0.3);
      c.lineTo(-0.33, -0.5);
      c.bezierCurveTo(-0.31, -0.86, 0.31, -0.86, 0.33, -0.5);
      c.lineTo(0.33, -0.44);
      c.quadraticCurveTo(0.1, -0.58, -0.2, -0.5);
      c.lineTo(-0.2, -0.26);
      c.closePath();
      fill(c, metal(c, -0.84, -0.26, GOLD[0], GOLD[1], GOLD[2]));
      jewel(c, 0.06, -0.62, 0.04, "#ffffff", "#38bdf8", "#0c4a6e");
      for (const s of [-1, 1]) {
        const fl = Math.sin(t * 3) * 0.03;
        c.beginPath();
        c.moveTo(s * 0.28, -0.6);
        c.quadraticCurveTo(s * 0.5, -0.84 - fl, s * 0.6, -1.0 - fl);
        c.quadraticCurveTo(s * 0.5, -0.86, s * 0.56, -0.8 - fl);
        c.quadraticCurveTo(s * 0.44, -0.74, s * 0.48, -0.66);
        c.quadraticCurveTo(s * 0.38, -0.66, s * 0.3, -0.5);
        c.closePath();
        fill(c, lin(c, 0, -1.0, 0, -0.5, [[0, "#ffffff"], [1, "#cbd5e1"]]));
      }
    },
    hand: king
      ? (c, t, x, y) => sword(c, x, y, -0.15 + Math.sin(t * 2) * 0.04, 0.9, { glow: "rgba(254,240,138,0.9)", wide: 0.065 })
      : (c, t, x, y) => {
          // 성스러운 메이스
          c.save();
          c.translate(x, y);
          c.rotate(-0.2 + Math.sin(t * 2.5) * 0.06);
          limb(c, [0, 0.14, 0, -0.48], 0.045, metal(c, -0.48, 0.14, GOLD[0], GOLD[1], GOLD[2]));
          halo(c, 0, -0.56, 0.2, "rgba(254,240,138,0.8)", 0.6);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + 0.3;
            poly(c, [Math.cos(a - 0.4) * 0.08, -0.56 + Math.sin(a - 0.4) * 0.08, Math.cos(a) * 0.15, -0.56 + Math.sin(a) * 0.15, Math.cos(a + 0.4) * 0.08, -0.56 + Math.sin(a + 0.4) * 0.08]);
            fill(c, metal(c, -0.7, -0.4, STEEL[0], STEEL[1], STEEL[2]));
          }
          circ(c, 0, -0.56, 0.09);
          fill(c, metal(c, -0.65, -0.47, STEEL[0], STEEL[1], STEEL[2]));
          c.restore();
        },
  });
}

function berserker(c: C, t: number, boss = false) {
  hero(c, t, {
    body: "tunic",
    cloth: ["#fca5a5", "#c2410c", "#431407"],
    belt: true,
    skin: ["#ffe4d0", "#e8a87c", "#8a4a2a"],
    hairStyle: "none",
    beard: boss ? ["#fca5a5", "#dc2626", "#450a0a"] : ["#fdba74", "#c2410c", "#431407"],
    eye: ["#ef4444", "#450a0a"],
    brow: 0.9,
    mouth: "none",
    pants: ["#78716c", "#44403c", "#1c1917"],
    bulk: 1.15,
    sleeve: "#e8a87c",
    back: boss ? (c, t) => cape(c, t, -0.26, 0.26, -0.1, 0.9, ["#7f1d1d", "#450a0a", "#1c0505"], 0.08) : undefined,
    chest: (c) => {
      // 털가죽 어깨 + 가슴 끈
      for (const s of [-1, 1]) {
        ell(c, s * 0.24, -0.08, 0.16, 0.1, s * 0.3);
        fill(c, rad(c, s * 0.24, -0.12, 0.18, "#e7e5e4", "#a8a29e", "#44403c"));
        c.save();
        c.strokeStyle = "rgba(0,0,0,0.25)";
        for (let i = -2; i <= 2; i++) {
          c.beginPath();
          c.moveTo(s * 0.24 + i * 0.04, -0.12);
          c.lineTo(s * 0.24 + i * 0.05, -0.0);
          c.stroke();
        }
        c.restore();
      }
      limb(c, [-0.2, -0.06, 0.22, 0.28], 0.05, "#5b3410");
      for (let i = 0; i < 3; i++) {
        circ(c, -0.12 + i * 0.13, 0.0 + i * 0.1, 0.022);
        fill(c, metal(c, -0.02 + i * 0.1, 0.02 + i * 0.1, STEEL[0], STEEL[1], STEEL[2]), null);
      }
    },
    head: (c) => {
      // 뿔 투구
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(s * 0.26, -0.56);
        c.quadraticCurveTo(s * 0.6, -0.6, s * 0.62, -0.96);
        c.quadraticCurveTo(s * 0.5, -0.74, s * 0.26, -0.72);
        c.closePath();
        fill(c, lin(c, 0, -0.96, 0, -0.56, [[0, "#ffffff"], [0.6, "#e7e5e4"], [1, "#a8a29e"]]));
      }
      c.beginPath();
      c.moveTo(-0.32, -0.46);
      c.bezierCurveTo(-0.3, -0.84, 0.3, -0.84, 0.32, -0.46);
      c.quadraticCurveTo(0, -0.54, -0.32, -0.46);
      c.closePath();
      fill(c, metal(c, -0.8, -0.46, STEEL[0], "#78716c", STEEL[2]));
      c.beginPath();
      c.rect(-0.32, -0.52, 0.64, 0.06);
      fill(c, metal(c, -0.52, -0.46, GOLD[0], GOLD[1], GOLD[2]));
      // 코 가리개
      poly(c, [0.04, -0.5, 0.1, -0.5, 0.09, -0.3, 0.05, -0.3]);
      fill(c, metal(c, -0.5, -0.3, STEEL[0], STEEL[1], STEEL[2]));
    },
    backHand: (c, t, x, y) => axeHead(c, x, y, -0.5 - Math.sin(t * 4) * 0.08, 0.5, false),
    hand: (c, t, x, y) => axeHead(c, x, y, boss ? 0.2 + Math.sin(t * 3) * 0.08 : 0.4 + Math.sin(t * 4) * 0.08, boss ? 0.66 : 0.5, boss, boss ? "rgba(239,68,68,0.8)" : undefined),
  });
}

function sapper(c: C, t: number) {
  hero(c, t, {
    body: "tunic",
    cloth: ["#a8a29e", "#57534e", "#1c1917"],
    trim: "#f59e0b",
    hairStyle: "none",
    beard: ["#d6a35c", "#8a5a24", "#3b2008"],
    eye: ["#7dd3fc", "#0c4a6e"],
    mouth: "none",
    pants: ["#78716c", "#44403c", "#1c1917"],
    chest: (c) => {
      // 다이너마이트 띠
      limb(c, [-0.24, 0.08, 0.24, 0.08], 0.09, "#3f2a14", "butt");
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.roundRect(-0.18 + i * 0.1, 0.0, 0.06, 0.16, 0.02);
        fill(c, lin(c, -0.18 + i * 0.1, 0, -0.12 + i * 0.1, 0, [[0, "#fca5a5"], [0.5, "#dc2626"], [1, "#7f1d1d"]]));
      }
    },
    head: (c) => {
      // 가죽 모자 + 고글
      c.beginPath();
      c.moveTo(-0.32, -0.46);
      c.bezierCurveTo(-0.3, -0.82, 0.3, -0.82, 0.32, -0.46);
      c.quadraticCurveTo(0.5, -0.46, 0.46, -0.42);
      c.quadraticCurveTo(0, -0.48, -0.32, -0.42);
      c.closePath();
      fill(c, lin(c, 0, -0.8, 0, -0.42, [[0, "#c8915c"], [1, "#4a2a10"]]));
      limb(c, [-0.3, -0.42, 0.3, -0.42], 0.05, "#1c1917", "butt");
      for (const [x, r] of [
        [-0.05, 0.085],
        [0.15, 0.078],
      ]) {
        circ(c, x, -0.4, r);
        fill(c, metal(c, -0.4 - r, -0.4 + r, GOLD[0], GOLD[1], GOLD[2]));
        circ(c, x, -0.4, r * 0.72);
        fill(c, rad(c, x - r * 0.3, -0.44, r, "#e0f2fe", "#38bdf8", "#0c4a6e"), null);
        spec(c, x - r * 0.25, -0.42 - r * 0.2, r * 0.3, r * 0.14, 0.9);
      }
    },
    backHand: (c, t, x, y) => {
      // 곡괭이
      c.save();
      c.translate(x, y);
      c.rotate(-0.4);
      limb(c, [0, 0.16, 0, -0.5], 0.045, lin(c, -0.03, 0, 0.03, 0, [[0, "#a16207"], [1, "#3b1d06"]]));
      c.beginPath();
      c.moveTo(-0.3, -0.38);
      c.quadraticCurveTo(0, -0.6, 0.3, -0.38);
      c.quadraticCurveTo(0, -0.5, -0.3, -0.38);
      fill(c, metal(c, -0.56, -0.38, STEEL[0], STEEL[1], STEEL[2]));
      c.restore();
    },
    handPos: [0.34, 0.26],
    handFront: (c, t, x, y) => {
      // 폭탄 + 타는 심지
      circ(c, x + 0.08, y + 0.04, 0.13);
      fill(c, rad(c, x + 0.04, y - 0.01, 0.16, "#64748b", "#1e293b", "#020617"));
      spec(c, x + 0.03, y - 0.02, 0.04, 0.025, 0.7);
      c.beginPath();
      c.rect(x + 0.04, y - 0.12, 0.07, 0.05);
      fill(c, metal(c, y - 0.12, y - 0.07, STEEL[0], STEEL[1], STEEL[2]));
      c.save();
      c.strokeStyle = "#a16207";
      c.lineWidth *= 2;
      c.beginPath();
      c.moveTo(x + 0.075, y - 0.12);
      c.quadraticCurveTo(x + 0.1, y - 0.22, x + 0.16, y - 0.22);
      c.stroke();
      c.restore();
      halo(c, x + 0.16, y - 0.22, 0.12, "rgba(251,146,60,0.95)", 0.6 + Math.sin(t * 20) * 0.4);
      twinkle(c, x + 0.16, y - 0.22, 0.05, "#fef08a");
    },
  });
}

function hunter(c: C, t: number) {
  hero(c, t, {
    body: "tunic",
    cloth: ["#a8875c", "#5b4128", "#1f140a"],
    trim: "#b91c1c",
    hair: ["#57534e", "#292524", "#0c0a09"],
    eye: ["#f59e0b", "#78350f"],
    brow: 0.6,
    lid: 0.25,
    mouth: "grim",
    pants: ["#57534e", "#292524", "#0c0a09"],
    back: (c, t) => cape(c, t, -0.24, 0.18, -0.08, 0.78, ["#78563a", "#44301e", "#1a0f06"], 0.07),
    chest: (c) => {
      // 탄띠 + 붉은 스카프
      limb(c, [-0.22, -0.1, 0.24, 0.32], 0.05, "#3f2a14");
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.roundRect(-0.16 + i * 0.1, -0.06 + i * 0.09, 0.03, 0.06, 0.01);
        fill(c, metal(c, -0.06 + i * 0.09, i * 0.09, GOLD[0], GOLD[1], GOLD[2]), null);
      }
      c.beginPath();
      c.moveTo(-0.22, -0.14);
      c.quadraticCurveTo(0.02, -0.04, 0.24, -0.14);
      c.lineTo(0.22, -0.06);
      c.quadraticCurveTo(0, 0.04, -0.22, -0.06);
      c.closePath();
      fill(c, lin(c, 0, -0.14, 0, 0.04, [[0, "#ef4444"], [1, "#7f1d1d"]]));
    },
    head: (c, t) => {
      // 챙 넓은 사냥꾼 모자 + 깃털
      ell(c, 0, -0.54, 0.5, 0.09, -0.06);
      fill(c, lin(c, 0, -0.63, 0, -0.45, [[0, "#57534e"], [1, "#0c0a09"]]));
      c.beginPath();
      c.moveTo(-0.26, -0.56);
      c.bezierCurveTo(-0.26, -0.9, 0.24, -0.92, 0.26, -0.58);
      c.quadraticCurveTo(0, -0.62, -0.26, -0.56);
      c.closePath();
      fill(c, lin(c, 0, -0.9, 0, -0.56, [[0, "#78716c"], [1, "#1c1917"]]));
      limb(c, [-0.26, -0.6, 0.26, -0.62], 0.05, "#7f1d1d", "butt");
      c.beginPath();
      c.moveTo(0.18, -0.64);
      c.quadraticCurveTo(0.5, -0.84, 0.62 + Math.sin(t * 3) * 0.03, -1.0);
      c.quadraticCurveTo(0.46, -0.78, 0.16, -0.6);
      fill(c, lin(c, 0.16, -0.6, 0.6, -1.0, [[0, "#7f1d1d"], [1, "#f87171"]]));
      // 흉터
      c.save();
      c.strokeStyle = "rgba(127,29,29,0.7)";
      c.beginPath();
      c.moveTo(0.2, -0.46);
      c.lineTo(0.12, -0.3);
      c.stroke();
      c.restore();
    },
    backHand: (c, t, x, y) => {
      // 현상수배 전단
      c.save();
      c.translate(x - 0.06, y);
      c.rotate(-0.15);
      c.beginPath();
      c.rect(-0.1, -0.12, 0.2, 0.26);
      fill(c, lin(c, 0, -0.12, 0, 0.14, [[0, "#fef3c7"], [1, "#d6b48a"]]));
      circ(c, 0, -0.03, 0.05);
      fill(c, "#7c2d12", null);
      c.fillStyle = "#7c2d12";
      c.fillRect(-0.06, 0.05, 0.12, 0.02);
      c.fillRect(-0.06, 0.09, 0.08, 0.015);
      c.restore();
    },
    hand: (c, t, x, y) => {
      // 사슬 올가미
      c.save();
      for (let i = 0; i < 6; i++) {
        const k = i / 5;
        const px = x + 0.03 + k * 0.45;
        const py = y - 0.02 - Math.sin(k * Math.PI) * 0.16 - k * 0.12 + Math.sin(t * 4 + i) * 0.015;
        ell(c, px, py, 0.035, 0.025, k);
        c.lineWidth *= 1.6;
        c.strokeStyle = INK;
        c.stroke();
        c.lineWidth /= 1.6;
        c.strokeStyle = "#cbd5e1";
        c.stroke();
      }
      c.lineWidth *= 3;
      c.beginPath();
      c.arc(x + 0.56, y - 0.22, 0.09, 0, Math.PI * 2);
      c.strokeStyle = INK;
      c.stroke();
      c.lineWidth /= 1.8;
      c.strokeStyle = metal(c, y - 0.31, y - 0.13, STEEL[0], STEEL[1], STEEL[2]);
      c.stroke();
      c.restore();
    },
  });
}

/* ------------------------------------------------------------------ */
/* 그리폰 기수 · 보물 수레                                                */
/* ------------------------------------------------------------------ */

function featherWing(c: C, t: number, s: number, flap: number, col: P3) {
  c.save();
  c.translate(-0.16, 0.04);
  const tx = s * 0.8;
  const ty = -0.8 - flap;
  const rx = s * 0.12;
  const ry = 0.14;
  const wingPath = (k: number) => {
    const TX = rx + (tx - rx) * k;
    const TY = 0.0 + (ty - 0.0) * k;
    c.beginPath();
    c.moveTo(s * 0.06, -0.12);
    c.quadraticCurveTo(s * 0.2, -0.5 * k - flap * k, TX, TY);
    const n = 6;
    for (let i = 1; i <= n; i++) {
      const k0 = (i - 1) / n;
      const k1 = i / n;
      const x0 = TX + (rx - TX) * k0;
      const y0 = TY + (ry - TY) * k0;
      const x1 = TX + (rx - TX) * k1;
      const y1 = TY + (ry - TY) * k1;
      // 바깥쪽(아래·뒤)으로 볼록한 깃 끝
      const mx = (x0 + x1) / 2 + s * 0.1 * k;
      const my = (y0 + y1) / 2 + 0.07 * k;
      c.quadraticCurveTo(mx, my, x1, y1);
    }
    c.closePath();
  };
  wingPath(1);
  fill(c, lin(c, rx, ry, tx, ty, [[0, col[1]], [0.5, col[0]], [1, col[2]]]));
  c.save();
  wingPath(1);
  c.clip();
  c.strokeStyle = "rgba(90,60,20,0.35)";
  for (let i = 1; i < 6; i++) {
    const k = i / 6;
    const ex = tx + (rx - tx) * k + s * 0.06;
    const ey = ty + (ry - ty) * k + 0.05;
    c.beginPath();
    c.moveTo(s * 0.12 + (tx - s * 0.12) * 0.35 * (1 - k), -0.2 - 0.25 * (1 - k));
    c.lineTo(ex, ey);
    c.stroke();
  }
  c.restore();
  // 덮깃 (안쪽 밝은 층)
  wingPath(0.58);
  fill(c, lin(c, 0, -0.5, 0, 0.1, [[0, "#ffffff"], [1, col[1]]]));
  spec(c, s * 0.24, -0.34 - flap * 0.5, 0.08, 0.03, 0.5, s * -0.8);
  c.restore();
}

function griffin(c: C, t: number) {
  const flap = Math.sin(t * 6) * 0.25;
  const bob = Math.sin(t * 6) * 0.04;
  c.translate(0, bob);
  const fur: P3 = ["#fde68a", "#d97706", "#78350f"];
  const wingC: P3 = ["#ffffff", "#e7d3b0", "#8a6a3a"];
  featherWing(c, t, -1, flap, wingC);
  // 꼬리
  limb(c, [-0.34, 0.36, -0.7, 0.4, -0.76, 0.12], 0.05, fur[1]);
  ell(c, -0.76, 0.1, 0.06, 0.09);
  fill(c, rad(c, -0.76, 0.08, 0.1, "#a16207", "#78350f", "#2e1607"));
  // 뒷다리
  for (const x of [-0.34, -0.16]) {
    limb(c, [x, 0.4, x - 0.06, 0.62, x + 0.02, 0.82], 0.14, lin(c, 0, 0.4, 0, 0.82, [[0, fur[1]], [1, fur[2]]]));
    ell(c, x + 0.04, 0.86, 0.08, 0.04);
    fill(c, fur[2]);
  }
  // 몸통 (사자)
  ell(c, -0.06, 0.3, 0.46, 0.26, -0.08);
  fill(c, rad(c, -0.14, 0.2, 0.5, fur[0], fur[1], fur[2]));
  featherWing(c, t, 1, flap, wingC);
  // 기수
  c.save();
  c.translate(-0.08, -0.1);
  c.scale(0.66, 0.66);
  poly(c, [-0.24, -0.1, 0.24, -0.1, 0.28, 0.42, -0.28, 0.42]);
  fill(c, metal(c, -0.1, 0.42, "#dbeafe", "#2563eb", "#172554"));
  face(c, t, { body: "plate", cloth: STEEL, hairStyle: "none", eye: ["#38bdf8", "#0c4a6e"], brow: 0.4, mouth: "grim" });
  c.beginPath();
  c.moveTo(-0.33, -0.3);
  c.bezierCurveTo(-0.32, -0.86, 0.32, -0.86, 0.33, -0.48);
  c.quadraticCurveTo(0.1, -0.58, -0.2, -0.5);
  c.lineTo(-0.2, -0.26);
  c.closePath();
  fill(c, metal(c, -0.84, -0.26, STEEL[0], STEEL[1], STEEL[2]));
  // 창
  limb(c, [0.1, 0.4, 0.9, -0.5], 0.06, lin(c, 0, 0.4, 0, -0.5, [[0, "#78350f"], [1, "#d6a35c"]]));
  poly(c, [0.86, -0.42, 1.06, -0.66, 0.94, -0.38]);
  fill(c, metal(c, -0.66, -0.38, STEEL[0], STEEL[1], STEEL[2]));
  c.restore();
  // 앞다리 (독수리 발톱)
  for (const x of [0.18, 0.32]) {
    limb(c, [x, 0.42, x + 0.05, 0.62, x + 0.02, 0.8], 0.11, lin(c, 0, 0.36, 0, 0.8, [[0, "#fde68a"], [1, "#a16207"]]));
    for (let i = -1; i <= 1; i++) {
      poly(c, [x + i * 0.04, 0.8, x + i * 0.05 + 0.03, 0.9, x + i * 0.04 + 0.03, 0.8]);
      fill(c, "#1c1917", null);
    }
  }
  // 목 깃털 + 머리
  c.save();
  c.translate(0.34, 0.0);
  // 목 깃털 갈기 (비늘처럼 겹친 깃)
  c.beginPath();
  c.moveTo(-0.16, -0.02);
  c.quadraticCurveTo(-0.2, 0.2, -0.08, 0.34);
  for (let i = 0; i < 4; i++) c.quadraticCurveTo(-0.02 + i * 0.05, 0.3 - i * 0.02, 0.0 + i * 0.05, 0.36 - i * 0.04);
  c.quadraticCurveTo(0.2, 0.1, 0.14, -0.02);
  c.closePath();
  fill(c, lin(c, 0, -0.02, 0, 0.36, [[0, "#ffffff"], [1, "#cbd5e1"]]));
  ell(c, 0.02, -0.08, 0.2, 0.18);
  fill(c, rad(c, -0.02, -0.12, 0.24, "#ffffff", "#f1f5f9", "#94a3b8"));
  // 부리
  c.beginPath();
  c.moveTo(0.14, -0.14);
  c.quadraticCurveTo(0.36, -0.14, 0.34, 0.0);
  c.quadraticCurveTo(0.28, -0.04, 0.16, -0.02);
  c.closePath();
  fill(c, lin(c, 0.14, -0.14, 0.34, 0, [[0, "#fde047"], [1, "#b45309"]]));
  eyeHQ(c, 0.08, -0.12, 0.05, "#f59e0b", "#78350f", { look: 0.3, brow: -0.6 });
  // 귀 깃
  poly(c, [-0.1, -0.2, -0.26, -0.34, -0.06, -0.26]);
  fill(c, "#f1f5f9");
  c.restore();
}

function treasureCart(c: C, t: number) {
  const roll = t * 3;
  const shake = Math.abs(Math.sin(t * 9)) * 0.01;
  c.translate(0, -shake);
  // 금화 더미
  c.beginPath();
  c.moveTo(-0.6, -0.04);
  c.quadraticCurveTo(-0.4, -0.5, 0, -0.52);
  c.quadraticCurveTo(0.4, -0.5, 0.6, -0.04);
  c.closePath();
  fill(c, rad(c, -0.1, -0.36, 0.7, "#fff7d6", "#facc15", "#a16207"));
  const coins: [number, number][] = [
    [-0.36, -0.16],
    [-0.18, -0.34],
    [0.04, -0.42],
    [0.24, -0.3],
    [0.4, -0.14],
    [-0.04, -0.2],
    [0.16, -0.12],
    [-0.24, -0.06],
  ];
  for (const [x, y] of coins) {
    ell(c, x, y, 0.07, 0.04, 0.2);
    fill(c, metal(c, y - 0.04, y + 0.04, GOLD[0], GOLD[1], GOLD[2]));
  }
  jewel(c, -0.08, -0.3, 0.045, "#fecdd3", "#e11d48", "#4c0519", "rgba(244,63,94,0.8)");
  jewel(c, 0.3, -0.22, 0.04, "#dbeafe", "#3b82f6", "#172554", "rgba(96,165,250,0.8)");
  jewel(c, 0.12, -0.44, 0.035, "#dcfce7", "#22c55e", "#14532d");
  // 왕관 하나 꽂힘
  crownHQ(c, -0.34, -0.24, 0.1, 0.12, "#a855f7", t);
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.8 + i / 3) % 1;
    c.save();
    c.globalAlpha *= Math.sin(k * Math.PI);
    twinkle(c, -0.3 + i * 0.3, -0.5 - k * 0.2, 0.06, "#fef9c3");
    c.restore();
  }
  // 수레 몸체
  const box = () => {
    c.beginPath();
    c.moveTo(-0.68, -0.08);
    c.lineTo(0.68, -0.08);
    c.lineTo(0.6, 0.46);
    c.lineTo(-0.6, 0.46);
    c.closePath();
  };
  box();
  fill(c, lin(c, 0, -0.08, 0, 0.46, [[0, "#b07a45"], [0.5, "#7c4a21"], [1, "#3b1d06"]]));
  c.save();
  box();
  c.clip();
  c.strokeStyle = "rgba(30,15,5,0.55)";
  for (let i = 1; i < 4; i++) {
    c.beginPath();
    c.moveTo(-0.7, -0.08 + i * 0.135);
    c.lineTo(0.7, -0.08 + i * 0.135);
    c.stroke();
  }
  c.fillStyle = "rgba(255,255,255,0.12)";
  c.fillRect(-0.7, -0.08, 1.4, 0.04);
  c.restore();
  for (const x of [-0.56, 0, 0.56]) {
    c.beginPath();
    c.rect(x - 0.04, -0.1, 0.08, 0.56);
    fill(c, metal(c, -0.1, 0.46, STEEL[0], STEEL[1], STEEL[2]));
    for (const y of [0.0, 0.36]) {
      circ(c, x, y, 0.018);
      fill(c, "#e2e8f0", null);
    }
  }
  limb(c, [-0.72, -0.08, 0.72, -0.08], 0.05, metal(c, -0.1, -0.06, GOLD[0], GOLD[1], GOLD[2]), "butt");
  // 바퀴
  for (const x of [-0.42, 0.42]) {
    circ(c, x, 0.62, 0.24);
    fill(c, lin(c, 0, 0.38, 0, 0.86, [[0, "#a16207"], [1, "#3b1d06"]]));
    c.save();
    c.lineWidth *= 3;
    c.strokeStyle = metal(c, 0.38, 0.86, STEEL[0], STEEL[1], STEEL[2]);
    circ(c, x, 0.62, 0.22);
    c.stroke();
    c.restore();
    c.save();
    c.strokeStyle = "#2e1607";
    c.lineWidth *= 1.8;
    for (let i = 0; i < 6; i++) {
      const a = roll + (i / 6) * Math.PI * 2;
      c.beginPath();
      c.moveTo(x, 0.62);
      c.lineTo(x + Math.cos(a) * 0.19, 0.62 + Math.sin(a) * 0.19);
      c.stroke();
    }
    c.restore();
    circ(c, x, 0.62, 0.05);
    fill(c, metal(c, 0.57, 0.67, GOLD[0], GOLD[1], GOLD[2]));
  }
}

/* ------------------------------------------------------------------ */
/* 보스                                                                 */
/* ------------------------------------------------------------------ */

function bossAura(c: C, t: number, color: string, ring: string) {
  halo(c, 0, 0.1, 1.15, color, 0.45 + Math.sin(t * 2.5) * 0.12);
  c.save();
  c.globalCompositeOperation = "lighter";
  c.strokeStyle = ring;
  c.lineWidth *= 1.6;
  c.beginPath();
  c.ellipse(0, 0.88, 0.72, 0.16, 0, 0, Math.PI * 2);
  c.stroke();
  c.setLineDash([0.06, 0.08]);
  c.lineDashOffset = -t * 0.3;
  c.beginPath();
  c.ellipse(0, 0.88, 0.58, 0.12, 0, 0, Math.PI * 2);
  c.stroke();
  c.setLineDash([]);
  c.restore();
}

function bossCrown(c: C, t: number, y: number, gem: string) {
  halo(c, 0.02, y - 0.06, 0.22, "rgba(254,240,138,0.8)", 0.5 + Math.sin(t * 3) * 0.2);
  crownHQ(c, 0.02, y, 0.18, 0.2, gem, t);
}

function bossGrom(c: C, t: number) {
  bossAura(c, t, "rgba(239,68,68,0.9)", "rgba(248,113,113,0.8)");
  berserker(c, t, true);
  bossCrown(c, t, -0.82, "#ef4444");
  motes(c, t, 6, "#fb923c", 0.6, 1.4, 0.022, 31);
}

function bossSylva(c: C, t: number) {
  bossAura(c, t, "rgba(34,197,94,0.9)", "rgba(134,239,172,0.8)");
  hero(c, t, {
    body: "tunic",
    cloth: ["#bbf7d0", "#16a34a", "#052e16"],
    trim: "#facc15",
    hair: ["#fef9c3", "#fde047", "#a16207"],
    hairStyle: "long",
    eye: ["#4ade80", "#14532d"],
    brow: 0.25,
    pants: ["#365314", "#1a2e05", "#0a1402"],
    boots: ["#fde68a", "#a16207", "#422006"],
    back: (c, t) => {
      cape(c, t, -0.26, 0.2, -0.1, 0.9, ["#4ade80", "#15803d", "#052e16"], 0.07);
      quiver(c, ["#fde68a", "#a16207", "#422006"]);
    },
    chest: (c) => {
      // 잎사귀 견갑
      for (const s of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          c.beginPath();
          c.ellipse(s * (0.18 + i * 0.06), -0.1 + i * 0.03, 0.1, 0.04, s * (0.4 + i * 0.3), 0, Math.PI * 2);
          fill(c, lin(c, 0, -0.14, 0, -0.02, [[0, "#86efac"], [1, "#166534"]]));
        }
      }
      jewel(c, 0.0, 0.0, 0.045, "#dcfce7", "#22c55e", "#14532d", "rgba(74,222,128,0.8)");
    },
    head: (c) => {
      // 엘프 귀 + 잎 왕관
      poly(c, [-0.26, -0.4, -0.5, -0.56, -0.3, -0.3]);
      fill(c, rad(c, -0.3, -0.4, 0.2, SKIN[0], SKIN[1], SKIN[2]));
      for (let i = -2; i <= 2; i++) {
        c.beginPath();
        c.ellipse(i * 0.11, -0.66 - (2 - Math.abs(i)) * 0.03, 0.05, 0.1, i * 0.3, 0, Math.PI * 2);
        fill(c, lin(c, 0, -0.8, 0, -0.56, [[0, "#bbf7d0"], [1, "#15803d"]]));
      }
      jewel(c, 0, -0.66, 0.035, "#ffffff", "#facc15", "#713f12", "rgba(250,204,21,0.9)");
    },
    handPos: [0.4, 0.12],
    hand: (c, t, x, y) => bow(c, t, x, y, ["#fef9c3", "#eab308", "#713f12"], "rgba(74,222,128,0.95)"),
  });
  motes(c, t, 7, "#86efac", 0.6, 1.5, 0.02, 41);
}

function bossOrvin(c: C, t: number) {
  bossAura(c, t, "rgba(168,85,247,0.9)", "rgba(216,180,254,0.8)");
  // 공전하는 마법 구슬
  for (let i = 0; i < 3; i++) {
    const a = t * 1.4 + (i / 3) * Math.PI * 2;
    const x = Math.cos(a) * 0.62;
    const y = -0.1 + Math.sin(a) * 0.2;
    if (Math.sin(a) < 0) {
      halo(c, x, y, 0.14, "rgba(232,121,249,0.9)", 0.8);
      circ(c, x, y, 0.05);
      fill(c, rad(c, x, y, 0.06, "#fdf4ff", "#e879f9", "#701a75"));
    }
  }
  caster(c, t, true);
  bossCrown(c, t, -1.16, "#a855f7");
  for (let i = 0; i < 3; i++) {
    const a = t * 1.4 + (i / 3) * Math.PI * 2;
    const x = Math.cos(a) * 0.62;
    const y = -0.1 + Math.sin(a) * 0.2;
    if (Math.sin(a) >= 0) {
      halo(c, x, y, 0.16, "rgba(232,121,249,0.9)", 0.9);
      circ(c, x, y, 0.06);
      fill(c, rad(c, x, y, 0.07, "#fdf4ff", "#e879f9", "#701a75"));
    }
  }
}

function bossElia(c: C, t: number) {
  bossAura(c, t, "rgba(253,224,71,0.9)", "rgba(254,240,138,0.9)");
  healer(c, t, true);
  bossCrown(c, t, -0.62, "#38bdf8");
}

function bossLeon(c: C, t: number) {
  bossAura(c, t, "rgba(248,250,252,0.9)", "rgba(254,240,138,0.8)");
  paladin(c, t, true);
  bossCrown(c, t, -0.68, "#ef4444");
}

/* ------------------------------------------------------------------ */
/* 등록                                                                 */
/* ------------------------------------------------------------------ */

export function drawV7Hero(c: C, id: string, t: number): boolean {
  switch (id) {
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
      bossGrom(c, t);
      return true;
    case "boss-sylva":
      bossSylva(c, t);
      return true;
    case "boss-orvin":
      bossOrvin(c, t);
      return true;
    case "boss-elia":
      bossElia(c, t);
      return true;
    case "boss-leon":
      bossLeon(c, t);
      return true;
  }
  return false;
}
