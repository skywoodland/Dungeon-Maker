/**
 * v7 고급 스프라이트 — 몬스터 10종 (+ 강화 외형 변형).
 * 좌표 규칙은 spritesV7.ts 와 같다 (단위 반지름 1, 오른쪽을 바라봄, 발끝 y≈0.9).
 */
import { INK, circ, ell, eyeHQ, fill, furBlob, glowEye, halo, jewel, limb, lin, metal, motes, poly, rad, spec, twinkle } from "./spritesV7";

type C = CanvasRenderingContext2D;

/** 발 (그라디언트 + 발가락 선) */
function boot(c: C, x: number, y: number, w: number, hi: string, lo: string) {
  ell(c, x, y, w, w * 0.55);
  fill(c, lin(c, 0, y - w * 0.5, 0, y + w * 0.5, [[0, hi], [1, lo]]));
  spec(c, x - w * 0.3, y - w * 0.2, w * 0.3, w * 0.12, 0.35, 0);
}

/** 그림자 진 손 */
function fist(c: C, x: number, y: number, r: number, hi: string, mid: string, lo: string) {
  circ(c, x, y, r);
  fill(c, rad(c, x, y, r, hi, mid, lo));
}

/* ------------------------------------------------------------------ */
/* 고블린 / 홉고블린                                                      */
/* ------------------------------------------------------------------ */

function goblin(c: C, t: number, hob: boolean) {
  const bob = Math.abs(Math.sin(t * 6)) * 0.035;
  const skin: [string, string, string] = hob ? ["#d9f99d", "#65a30d", "#1a3a05"] : ["#ecfccb", "#84cc16", "#365314"];
  c.translate(0, -bob);
  if (hob) c.scale(1.08, 1.08);
  // 다리
  for (const s of [-1, 1]) {
    limb(c, [s * 0.16, 0.52, s * 0.22, 0.84], 0.14, lin(c, 0, 0.5, 0, 0.84, [[0, skin[1]], [1, skin[2]]]));
    boot(c, s * 0.25, 0.88, 0.13, "#7c5a3a", "#2b1a0c");
  }
  // 몸통 — 누더기 가죽 조끼 + 허리띠
  const body = () => {
    c.beginPath();
    c.moveTo(-0.32, 0.02);
    c.quadraticCurveTo(0, -0.06, 0.32, 0.02);
    c.lineTo(0.4, 0.58);
    c.lineTo(0.24, 0.66);
    c.lineTo(0.12, 0.58);
    c.lineTo(0, 0.68);
    c.lineTo(-0.12, 0.58);
    c.lineTo(-0.24, 0.66);
    c.lineTo(-0.4, 0.58);
    c.closePath();
  };
  body();
  fill(c, rad(c, -0.05, 0.25, 0.55, hob ? "#94a3b8" : "#c08a55", hob ? "#475569" : "#7c4a21", hob ? "#0f172a" : "#3a1f0c"));
  // 바느질 자국
  c.save();
  body();
  c.clip();
  c.strokeStyle = hob ? "rgba(226,232,240,0.6)" : "rgba(253,230,138,0.55)";
  c.setLineDash([0.03, 0.025]);
  c.beginPath();
  c.moveTo(-0.06, 0.04);
  c.lineTo(-0.1, 0.4);
  c.stroke();
  c.setLineDash([]);
  if (hob) {
    // 홉고블린: 금속 흉갑 판
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.rect(-0.3, 0.06 + i * 0.1, 0.6, 0.08);
      c.fillStyle = metal(c, 0.06 + i * 0.1, 0.14 + i * 0.1, "#f1f5f9", "#94a3b8", "#334155");
      c.fill();
      c.strokeStyle = INK;
      c.stroke();
    }
  }
  c.restore();
  limb(c, [-0.36, 0.42, 0.36, 0.42], 0.065, "#3a1f0c", "butt");
  c.beginPath();
  c.roundRect(0.02, 0.38, 0.1, 0.08, 0.015);
  fill(c, metal(c, 0.38, 0.46, "#fff7d6", "#eab308", "#713f12"));
  // 뒷팔
  limb(c, [-0.32, 0.12, -0.5, 0.36, -0.46, 0.46], 0.12, skin[1]);
  fist(c, -0.46, 0.48, 0.08, ...skin);
  // 귀 (크고 뾰족, 안쪽 분홍 · 끝에 귀걸이)
  for (const s of [-1, 1]) {
    const flop = Math.sin(t * 3 + s) * 0.03;
    c.beginPath();
    c.moveTo(s * 0.3, -0.4);
    c.quadraticCurveTo(s * 0.76, -0.66 + flop, s * 1.04, -0.56 + flop);
    c.quadraticCurveTo(s * 0.74, -0.28, s * 0.34, -0.14);
    c.closePath();
    fill(c, rad(c, s * 0.6, -0.48, 0.45, skin[0], skin[1], skin[2]));
    c.beginPath();
    c.moveTo(s * 0.38, -0.34);
    c.quadraticCurveTo(s * 0.7, -0.52 + flop, s * 0.9, -0.52 + flop);
    c.quadraticCurveTo(s * 0.66, -0.34, s * 0.4, -0.22);
    c.closePath();
    c.fillStyle = "rgba(225,29,72,0.32)";
    c.fill();
    if (s < 0) {
      circ(c, s * 0.72, -0.4 + flop, 0.035);
      c.strokeStyle = "#facc15";
      c.stroke();
    }
  }
  // 머리
  const head = () => ell(c, 0, -0.27, 0.42, 0.37);
  head();
  fill(c, rad(c, -0.02, -0.3, 0.46, skin[0], skin[1], skin[2]));
  // 볼 홍조
  for (const s of [-1, 1]) {
    ell(c, s * 0.24, -0.16, 0.07, 0.035);
    c.fillStyle = "rgba(244,63,94,0.25)";
    c.fill();
  }
  // 코 (길고 혹 있는)
  c.beginPath();
  c.moveTo(0.02, -0.28);
  c.quadraticCurveTo(0.24, -0.24, 0.22, -0.14);
  c.quadraticCurveTo(0.12, -0.1, 0.02, -0.16);
  c.closePath();
  fill(c, rad(c, 0.1, -0.22, 0.14, skin[0], skin[1], skin[2]));
  // 눈 — 장난기 (한쪽 찡그림)
  eyeHQ(c, -0.13, -0.34, 0.085, "#fde047", "#a16207", { look: 0.3, brow: 0.7, lid: 0.15 });
  eyeHQ(c, 0.14, -0.35, 0.075, "#fde047", "#a16207", { look: 0.3, brow: -0.4, lid: 0.3 });
  // 입 — 씩 웃음 + 뻐드렁니
  c.beginPath();
  c.moveTo(-0.16, -0.08);
  c.quadraticCurveTo(0.02, 0.02, 0.18, -0.1);
  c.quadraticCurveTo(0.04, 0.06, -0.16, -0.08);
  fill(c, "#4c0519");
  poly(c, [-0.06, -0.06, -0.03, 0.0, 0.0, -0.05]);
  fill(c, "#fffbeb", null);
  poly(c, [0.08, -0.06, 0.1, -0.01, 0.12, -0.07]);
  fill(c, "#fffbeb", null);
  // 머리 장식
  if (hob) {
    // 투구 (뿔 달린 철모)
    c.beginPath();
    c.moveTo(-0.36, -0.42);
    c.quadraticCurveTo(0, -0.82, 0.36, -0.42);
    c.lineTo(0.32, -0.38);
    c.quadraticCurveTo(0, -0.5, -0.32, -0.38);
    c.closePath();
    fill(c, metal(c, -0.75, -0.38, "#f8fafc", "#94a3b8", "#1e293b"));
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 0.26, -0.6);
      c.quadraticCurveTo(s * 0.46, -0.82, s * 0.38, -0.98);
      c.quadraticCurveTo(s * 0.34, -0.8, s * 0.16, -0.66);
      c.closePath();
      fill(c, lin(c, 0, -0.98, 0, -0.6, [[0, "#fffbeb"], [1, "#a8a29e"]]));
    }
  } else {
    // 머리카락 몇 가닥
    c.save();
    c.strokeStyle = INK;
    c.lineWidth *= 1.4;
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.moveTo(i * 0.06, -0.62);
      c.quadraticCurveTo(i * 0.1 + 0.04, -0.78, i * 0.14 + 0.08, -0.74);
      c.stroke();
    }
    c.restore();
  }
  // 무기 — 녹슨 단검 (홉: 넓은 칼)
  c.save();
  c.translate(0.46, 0.3);
  c.rotate(0.75 + Math.sin(t * 6) * 0.08);
  const blade = hob ? 0.12 : 0.07;
  poly(c, [-blade / 2, 0, blade / 2, 0, blade * 0.3, -0.56, 0, -0.66, -blade * 0.3, -0.56]);
  fill(c, lin(c, -blade, 0, blade, 0, [[0, "#f8fafc"], [0.5, "#cbd5e1"], [1, "#64748b"]]));
  c.beginPath();
  c.moveTo(0, -0.02);
  c.lineTo(0, -0.58);
  c.strokeStyle = "rgba(255,255,255,0.6)";
  c.stroke();
  poly(c, [-0.1, 0.0, 0.1, 0.0, 0.1, 0.04, -0.1, 0.04]);
  fill(c, metal(c, 0, 0.04, "#fde68a", "#a16207", "#422006"));
  limb(c, [0, 0.04, 0, 0.16], 0.05, "#5b3a1c");
  c.restore();
  fist(c, 0.44, 0.3, 0.08, ...skin);
}

/* ------------------------------------------------------------------ */
/* 트롤 — 이끼 낀 거구 + 통나무 몽둥이                                       */
/* ------------------------------------------------------------------ */

function troll(c: C, t: number) {
  const br = Math.sin(t * 2) * 0.02;
  const swing = Math.sin(t * 2.5) * 0.06;
  const skin: [string, string, string] = ["#bef264", "#4d7c0f", "#1a2e05"];
  // 다리 (짧고 굵음)
  for (const s of [-1, 1]) {
    limb(c, [s * 0.22, 0.5, s * 0.28, 0.82], 0.22, lin(c, 0, 0.5, 0, 0.84, [[0, skin[1]], [1, skin[2]]]));
    ell(c, s * 0.3, 0.88, 0.17, 0.08);
    fill(c, rad(c, s * 0.3, 0.86, 0.18, skin[0], skin[1], skin[2]));
    for (let i = -1; i <= 1; i++) {
      circ(c, s * 0.3 + i * 0.07, 0.93, 0.025);
      fill(c, "#fef3c7", null);
    }
  }
  // 허리 천
  poly(c, [-0.44, 0.38, 0.44, 0.38, 0.4, 0.62, 0.2, 0.56, 0, 0.66, -0.2, 0.56, -0.4, 0.62]);
  fill(c, lin(c, 0, 0.38, 0, 0.66, [[0, "#a16207"], [1, "#3f2410"]]));
  limb(c, [-0.44, 0.4, 0.44, 0.4], 0.05, "#57381e", "butt");
  // 몸통 (불룩한 배 + 가슴털)
  ell(c, 0, 0.12 + br, 0.5, 0.36);
  fill(c, rad(c, -0.05, 0.05, 0.6, skin[0], skin[1], skin[2]));
  ell(c, 0.02, 0.22 + br, 0.28, 0.2);
  c.fillStyle = "rgba(236,252,203,0.35)";
  c.fill();
  // 이끼 반점
  c.fillStyle = "rgba(20,40,5,0.4)";
  for (const [x, y, r] of [
    [-0.3, -0.02, 0.05],
    [0.32, 0.08, 0.04],
    [-0.2, 0.3, 0.035],
  ] as [number, number, number][]) {
    circ(c, x, y + br, r);
    c.fill();
  }
  // 뒷팔
  limb(c, [-0.44, -0.04, -0.6, 0.3, -0.52, 0.5], 0.17, skin[1]);
  fist(c, -0.52, 0.52, 0.12, ...skin);
  // 머리 (작은 머리 · 큰 아래턱 · 엄니)
  c.save();
  c.translate(0.04, -0.34 + br);
  ell(c, 0, 0, 0.3, 0.26);
  fill(c, rad(c, -0.04, -0.04, 0.34, skin[0], skin[1], skin[2]));
  // 귀
  for (const s of [-1, 1]) {
    poly(c, [s * 0.26, -0.06, s * 0.46, -0.16, s * 0.3, 0.06]);
    fill(c, rad(c, s * 0.34, -0.06, 0.15, skin[0], skin[1], skin[2]));
  }
  // 모히칸 머리
  c.beginPath();
  c.moveTo(-0.12, -0.2);
  for (let i = 0; i <= 5; i++) c.lineTo(-0.12 + i * 0.05, -0.38 - (i % 2) * 0.06 - Math.sin(i) * 0.02);
  c.lineTo(0.14, -0.22);
  c.closePath();
  fill(c, lin(c, 0, -0.44, 0, -0.2, [[0, "#78350f"], [1, "#1c0f05"]]));
  // 눈썹 능선 + 작은 눈
  poly(c, [-0.24, -0.1, 0.24, -0.1, 0.2, -0.02, -0.2, -0.02]);
  fill(c, rad(c, 0, -0.06, 0.2, skin[1], skin[1], skin[2]), null);
  glowEye(c, -0.1, -0.02, 0.035, "#fbbf24", 0.25);
  glowEye(c, 0.1, -0.02, 0.035, "#fbbf24", -0.25);
  // 코
  ell(c, 0, 0.06, 0.07, 0.05);
  fill(c, rad(c, 0, 0.05, 0.08, skin[0], skin[1], skin[2]));
  // 아래턱 + 엄니
  c.beginPath();
  c.moveTo(-0.2, 0.08);
  c.quadraticCurveTo(0, 0.3, 0.2, 0.08);
  c.quadraticCurveTo(0, 0.18, -0.2, 0.08);
  fill(c, "#3f0d0d");
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.12, 0.16);
    c.quadraticCurveTo(s * 0.16, 0.02, s * 0.12, -0.02);
    c.quadraticCurveTo(s * 0.1, 0.06, s * 0.08, 0.16);
    c.closePath();
    fill(c, lin(c, 0, -0.02, 0, 0.16, [[0, "#ffffff"], [1, "#d6c08a"]]));
  }
  c.restore();
  // 몽둥이 (통나무 + 못)
  c.save();
  c.translate(0.52, 0.34);
  c.rotate(-0.7 + swing);
  c.beginPath();
  c.moveTo(-0.05, 0.1);
  c.lineTo(-0.1, -0.62);
  c.quadraticCurveTo(0, -0.76, 0.12, -0.64);
  c.lineTo(0.05, 0.1);
  c.closePath();
  fill(c, lin(c, -0.1, 0, 0.12, 0, [[0, "#a16207"], [0.5, "#78350f"], [1, "#3f1d06"]]));
  c.strokeStyle = "rgba(30,15,5,0.6)";
  c.beginPath();
  c.moveTo(-0.04, -0.1);
  c.lineTo(-0.06, -0.5);
  c.stroke();
  for (const [x, y] of [
    [-0.11, -0.5],
    [0.11, -0.56],
    [-0.08, -0.3],
    [0.08, -0.36],
  ]) {
    poly(c, [x, y - 0.025, x + Math.sign(x) * 0.07, y, x, y + 0.025]);
    fill(c, metal(c, y - 0.03, y + 0.03, "#f8fafc", "#94a3b8", "#334155"));
  }
  c.restore();
  limb(c, [0.42, -0.02, 0.58, 0.18, 0.52, 0.36], 0.17, skin[1]);
  fist(c, 0.52, 0.36, 0.12, ...skin);
}

/* ------------------------------------------------------------------ */
/* 골렘 — 진흙 / 돌 / 강철                                                */
/* ------------------------------------------------------------------ */

function golem(c: C, t: number, kind: "mud" | "stone" | "iron") {
  const br = Math.sin(t * 1.6) * 0.015;
  const pal = {
    mud: { hi: "#d6a774", mid: "#8b5a2b", lo: "#3b2410", core: "#f59e0b", glow: "rgba(251,191,36,0.9)" },
    stone: { hi: "#d6d3d1", mid: "#78716c", lo: "#292524", core: "#38bdf8", glow: "rgba(56,189,248,0.9)" },
    iron: { hi: "#f1f5f9", mid: "#64748b", lo: "#0f172a", core: "#f43f5e", glow: "rgba(244,63,94,0.9)" },
  }[kind];
  // 다리
  for (const s of [-1, 1]) {
    c.beginPath();
    c.roundRect(s > 0 ? 0.08 : -0.38, 0.46, 0.3, 0.42, 0.08);
    fill(c, lin(c, 0, 0.46, 0, 0.9, [[0, pal.mid], [1, pal.lo]]));
    ell(c, s * 0.23, 0.9, 0.2, 0.06);
    fill(c, pal.lo);
  }
  // 몸통 (둥근 바위 덩어리)
  const body = () => {
    c.beginPath();
    c.moveTo(-0.5, 0.0);
    c.bezierCurveTo(-0.56, -0.3, 0.56, -0.3, 0.5, 0.0);
    c.bezierCurveTo(0.56, 0.4, 0.3, 0.6, 0, 0.6);
    c.bezierCurveTo(-0.3, 0.6, -0.56, 0.4, -0.5, 0.0);
    c.closePath();
  };
  c.save();
  c.translate(0, br);
  body();
  fill(c, rad(c, -0.08, 0.06, 0.66, pal.hi, pal.mid, pal.lo));
  c.save();
  body();
  c.clip();
  if (kind === "mud") {
    // 진흙 방울 + 박힌 돌
    for (const [x, y, r] of [
      [-0.28, 0.1, 0.07],
      [0.26, 0.28, 0.06],
      [0.32, -0.06, 0.05],
      [-0.12, 0.42, 0.05],
    ] as [number, number, number][]) {
      ell(c, x, y, r, r * 0.8);
      fill(c, rad(c, x, y, r, "#e7e5e4", "#a8a29e", "#44403c"));
    }
    c.fillStyle = "rgba(60,30,10,0.4)";
    for (let i = 0; i < 4; i++) {
      ell(c, -0.36 + i * 0.24, 0.56, 0.06, 0.1);
      c.fill();
    }
  } else if (kind === "stone") {
    c.strokeStyle = "rgba(20,15,10,0.6)";
    c.lineWidth *= 1.3;
    c.beginPath();
    c.moveTo(-0.5, -0.02);
    c.lineTo(-0.2, 0.06);
    c.lineTo(-0.08, 0.3);
    c.lineTo(-0.3, 0.58);
    c.moveTo(0.5, 0.1);
    c.lineTo(0.22, 0.18);
    c.lineTo(0.12, 0.44);
    c.stroke();
    // 이끼
    c.fillStyle = "rgba(101,163,13,0.55)";
    ell(c, -0.3, -0.16, 0.14, 0.05);
    c.fill();
  } else {
    // 강철 판 + 리벳
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.rect(-0.6, -0.18 + i * 0.26, 1.2, 0.02);
      c.fillStyle = "rgba(15,23,42,0.7)";
      c.fill();
      for (let j = -2; j <= 2; j++) {
        circ(c, j * 0.2, -0.13 + i * 0.26, 0.02);
        fill(c, rad(c, j * 0.2, -0.13 + i * 0.26, 0.025, "#ffffff", "#94a3b8", "#1e293b"), null);
      }
    }
    c.fillStyle = "rgba(255,255,255,0.18)";
    c.fillRect(-0.6, -0.26, 1.2, 0.06);
  }
  c.restore();
  // 가슴 코어 룬
  halo(c, 0, 0.18, 0.3, pal.glow, 0.7 + Math.sin(t * 3) * 0.3);
  if (kind === "iron") {
    circ(c, 0, 0.18, 0.1);
    fill(c, metal(c, 0.08, 0.28, "#f8fafc", "#94a3b8", "#1e293b"));
    circ(c, 0, 0.18, 0.065);
    fill(c, rad(c, 0, 0.18, 0.07, "#ffe4e6", pal.core, "#4c0519"));
  } else {
    c.save();
    c.globalCompositeOperation = "lighter";
    c.strokeStyle = pal.core;
    c.lineWidth *= 2;
    c.beginPath();
    c.moveTo(-0.08, 0.1);
    c.lineTo(0, 0.26);
    c.lineTo(0.08, 0.1);
    c.moveTo(-0.06, 0.18);
    c.lineTo(0.06, 0.18);
    c.stroke();
    c.restore();
  }
  c.restore();
  // 팔 (거대한 주먹)
  for (const s of [-1, 1]) {
    const a = Math.sin(t * 1.6 + s) * 0.03;
    limb(c, [s * 0.46, -0.04, s * 0.62, 0.2 + a], 0.18, lin(c, 0, -0.04, 0, 0.3, [[0, pal.mid], [1, pal.lo]]));
    const fx = s * 0.64;
    const fy = 0.36 + a;
    if (kind === "iron") {
      c.beginPath();
      c.roundRect(fx - 0.15, fy - 0.12, 0.3, 0.26, 0.05);
      fill(c, metal(c, fy - 0.12, fy + 0.14, "#f8fafc", "#94a3b8", "#1e293b"));
    } else {
      ell(c, fx, fy, 0.16, 0.15);
      fill(c, rad(c, fx, fy, 0.18, pal.hi, pal.mid, pal.lo));
    }
    // 어깨 바위
    ell(c, s * 0.46, -0.08, 0.16, 0.13, s * 0.3);
    fill(c, rad(c, s * 0.46, -0.1, 0.18, pal.hi, pal.mid, pal.lo));
  }
  // 머리 (몸에 파묻힌 작은 머리 + 빛나는 눈)
  c.save();
  c.translate(0, -0.3 + br);
  c.beginPath();
  c.moveTo(-0.2, 0.08);
  c.bezierCurveTo(-0.24, -0.2, 0.24, -0.2, 0.2, 0.08);
  c.closePath();
  fill(c, rad(c, -0.04, -0.04, 0.26, pal.hi, pal.mid, pal.lo));
  c.beginPath();
  c.moveTo(-0.15, -0.04);
  c.lineTo(0.15, -0.04);
  c.lineTo(0.12, 0.02);
  c.lineTo(-0.12, 0.02);
  c.closePath();
  fill(c, "#0c0a09", null);
  glowEye(c, -0.07, -0.01, 0.03, pal.core, 0);
  glowEye(c, 0.07, -0.01, 0.03, pal.core, 0);
  if (kind === "iron") {
    // 투구 볏
    poly(c, [-0.03, -0.12, 0, -0.3, 0.03, -0.12]);
    fill(c, metal(c, -0.3, -0.12, "#fff7d6", "#d4a24a", "#6b4a1c"));
  }
  c.restore();
}

/* ------------------------------------------------------------------ */
/* 해골 술사 / 리치                                                       */
/* ------------------------------------------------------------------ */

function skullHQ(c: C, x: number, y: number, r: number, eye: string, t: number) {
  // 두개골
  c.beginPath();
  c.moveTo(x - r, y);
  c.bezierCurveTo(x - r * 1.05, y - r * 1.3, x + r * 1.05, y - r * 1.3, x + r, y);
  c.quadraticCurveTo(x + r * 0.9, y + r * 0.5, x + r * 0.5, y + r * 0.6);
  c.lineTo(x + r * 0.45, y + r * 0.95);
  c.lineTo(x - r * 0.45, y + r * 0.95);
  c.lineTo(x - r * 0.5, y + r * 0.6);
  c.quadraticCurveTo(x - r * 0.9, y + r * 0.5, x - r, y);
  c.closePath();
  fill(c, rad(c, x - r * 0.1, y - r * 0.3, r * 1.3, "#ffffff", "#e7e0cf", "#7c7262"));
  // 금 · 그늘
  c.save();
  c.strokeStyle = "rgba(60,50,40,0.6)";
  c.beginPath();
  c.moveTo(x + r * 0.3, y - r * 0.95);
  c.lineTo(x + r * 0.2, y - r * 0.6);
  c.lineTo(x + r * 0.36, y - r * 0.45);
  c.stroke();
  c.restore();
  // 눈구멍
  for (const s of [-1, 1]) {
    ell(c, x + s * r * 0.4, y - r * 0.05, r * 0.3, r * 0.34, s * 0.2);
    fill(c, "#140a12", null);
    halo(c, x + s * r * 0.4, y - r * 0.05, r * 0.6, eye, 0.8 + Math.sin(t * 4 + s) * 0.2);
    circ(c, x + s * r * 0.4, y - r * 0.02, r * 0.11);
    c.fillStyle = "#ffffff";
    c.fill();
  }
  // 코
  poly(c, [x, y + r * 0.22, x - r * 0.1, y + r * 0.42, x + r * 0.1, y + r * 0.42]);
  fill(c, "#140a12", null);
  // 이빨
  c.save();
  c.strokeStyle = "rgba(60,50,40,0.8)";
  for (let i = -2; i <= 2; i++) {
    c.beginPath();
    c.moveTo(x + i * r * 0.17, y + r * 0.62);
    c.lineTo(x + i * r * 0.17, y + r * 0.92);
    c.stroke();
  }
  c.restore();
  spec(c, x - r * 0.4, y - r * 0.7, r * 0.25, r * 0.12, 0.6);
}

function necro(c: C, t: number, lich: boolean) {
  const float = Math.sin(t * 2) * 0.04;
  const robe: [string, string, string] = lich ? ["#c4b5fd", "#6d28d9", "#1e0a3c"] : ["#93c5fd", "#1e40af", "#0b1535"];
  const eye = lich ? "rgba(74,222,128,0.95)" : "rgba(96,165,250,0.95)";
  c.translate(0, float);
  // 바닥 그림자 연기
  c.save();
  c.globalAlpha *= 0.5;
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.6 + i / 3) % 1;
    ell(c, (i - 1) * 0.2, 0.82 - k * 0.1, 0.16 + k * 0.1, 0.06);
    c.fillStyle = lich ? "rgba(74,222,128,0.35)" : "rgba(96,165,250,0.3)";
    c.fill();
  }
  c.restore();
  // 로브 (아래 찢어진 끝단)
  const r = () => {
    c.beginPath();
    c.moveTo(-0.26, -0.12);
    c.quadraticCurveTo(-0.44, 0.3, -0.48, 0.78);
    for (let i = 0; i <= 6; i++) c.lineTo(-0.48 + i * 0.16, 0.78 + (i % 2 ? -0.1 : 0.04) + Math.sin(t * 3 + i) * 0.02);
    c.quadraticCurveTo(0.44, 0.3, 0.26, -0.12);
    c.closePath();
  };
  r();
  fill(c, lin(c, -0.4, -0.1, 0.4, 0.8, [[0, robe[0]], [0.4, robe[1]], [1, robe[2]]]));
  c.save();
  r();
  c.clip();
  c.strokeStyle = "rgba(0,0,0,0.3)";
  for (const x of [-0.2, 0.0, 0.2]) {
    c.beginPath();
    c.moveTo(x * 0.6, 0.0);
    c.quadraticCurveTo(x, 0.4, x * 1.4, 0.8);
    c.stroke();
  }
  // 금 자수 띠
  c.fillStyle = lich ? "#fbbf24" : "#cbd5e1";
  c.fillRect(-0.04, 0.0, 0.08, 0.8);
  c.fillStyle = "rgba(0,0,0,0.3)";
  for (let i = 0; i < 5; i++) c.fillRect(-0.04, 0.08 + i * 0.15, 0.08, 0.02);
  c.restore();
  // 갈비뼈 보이는 가슴 (로브 틈)
  c.beginPath();
  c.moveTo(-0.14, -0.1);
  c.lineTo(0.14, -0.1);
  c.lineTo(0.06, 0.24);
  c.lineTo(-0.06, 0.24);
  c.closePath();
  fill(c, "#160a20");
  c.save();
  c.strokeStyle = "#e7e0cf";
  c.lineWidth *= 1.6;
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.moveTo(-0.1 + i * 0.02, -0.04 + i * 0.08);
    c.quadraticCurveTo(0, -0.0 + i * 0.08, 0.1 - i * 0.02, -0.04 + i * 0.08);
    c.stroke();
  }
  c.restore();
  // 어깨 견갑 (리치: 금 + 해골 장식)
  for (const s of [-1, 1]) {
    ell(c, s * 0.3, -0.12, 0.16, 0.1, s * 0.3);
    fill(c, lich ? metal(c, -0.22, -0.02, "#fff7d6", "#d4a24a", "#5b3d16") : lin(c, 0, -0.22, 0, -0.02, [[0, robe[0]], [1, robe[2]]]));
    if (lich) {
      poly(c, [s * 0.3, -0.2, s * 0.38, -0.36, s * 0.42, -0.18]);
      fill(c, "#e7e0cf");
    }
  }
  // 두건
  c.beginPath();
  c.moveTo(-0.34, -0.04);
  c.bezierCurveTo(-0.42, -0.62, 0.42, -0.62, 0.34, -0.04);
  c.quadraticCurveTo(0, 0.06, -0.34, -0.04);
  c.closePath();
  fill(c, lin(c, 0, -0.6, 0, 0, [[0, robe[0]], [0.5, robe[1]], [1, robe[2]]]));
  // 두건 안 그림자
  ell(c, 0, -0.24, 0.24, 0.24);
  fill(c, "#0a0510", null);
  skullHQ(c, 0, -0.26, 0.17, eye, t);
  if (lich) {
    // 왕관 (뾰족한 검은 금관)
    c.beginPath();
    c.moveTo(-0.2, -0.44);
    for (let i = 0; i <= 6; i++) c.lineTo(-0.2 + i * 0.066, -0.44 - (i % 2 ? 0.18 : 0.04));
    c.lineTo(0.2, -0.38);
    c.lineTo(-0.2, -0.38);
    c.closePath();
    fill(c, metal(c, -0.62, -0.38, "#fff7d6", "#d4a24a", "#5b3d16"));
    jewel(c, 0, -0.46, 0.04, "#dcfce7", "#22c55e", "#14532d", "rgba(74,222,128,0.9)");
  }
  // 뼈 손 + 지팡이
  c.save();
  c.translate(0.42, 0.1);
  limb(c, [0, -0.62, 0, 0.66], 0.05, lin(c, -0.03, 0, 0.03, 0, [[0, "#78350f"], [1, "#2b1a0c"]]));
  if (lich) {
    // 해골 + 날개 장식 끝
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(0, -0.66);
      c.quadraticCurveTo(s * 0.16, -0.82, s * 0.2, -0.66);
      c.quadraticCurveTo(s * 0.12, -0.68, 0, -0.6);
      fill(c, "#e7e0cf");
    }
  } else {
    // 갈퀴 장식
    c.beginPath();
    c.moveTo(-0.08, -0.6);
    c.quadraticCurveTo(-0.1, -0.8, 0, -0.84);
    c.quadraticCurveTo(0.1, -0.8, 0.08, -0.6);
    c.strokeStyle = INK;
    c.lineWidth *= 2;
    c.stroke();
    c.lineWidth /= 2;
  }
  const orb = lich ? ["#dcfce7", "#22c55e", "#052e16"] : ["#dbeafe", "#3b82f6", "#0b1f4d"];
  halo(c, 0, -0.74, 0.22, lich ? "rgba(74,222,128,0.9)" : "rgba(96,165,250,0.9)", 0.7 + Math.sin(t * 4) * 0.3);
  circ(c, 0, -0.74, 0.08);
  fill(c, rad(c, 0, -0.74, 0.09, orb[0], orb[1], orb[2]));
  twinkle(c, -0.03, -0.78, 0.05);
  c.restore();
  // 손 (뼈)
  for (const [x, y] of [
    [0.42, 0.06],
    [-0.36, 0.3],
  ]) {
    circ(c, x, y, 0.055);
    fill(c, rad(c, x, y, 0.06, "#ffffff", "#e7e0cf", "#7c7262"));
  }
  motes(c, t, 6, lich ? "#86efac" : "#93c5fd", 0.5, 1.4, 0.02, lich ? 11 : 13);
}

/* ------------------------------------------------------------------ */
/* 박쥐 / 흡혈 박쥐                                                       */
/* ------------------------------------------------------------------ */

function wing(c: C, s: number, span: number, flap: number, col: [string, string, string]) {
  const tipY = -0.5 - flap;
  c.beginPath();
  c.moveTo(s * 0.16, -0.08);
  c.quadraticCurveTo(s * span * 0.5, -0.5 - flap * 0.7, s * span, tipY);
  c.quadraticCurveTo(s * (span - 0.06), -0.05, s * span * 0.9, 0.24 - flap * 0.3);
  c.quadraticCurveTo(s * span * 0.76, 0.06, s * span * 0.6, 0.26 - flap * 0.15);
  c.quadraticCurveTo(s * span * 0.48, 0.08, s * span * 0.34, 0.24);
  c.quadraticCurveTo(s * 0.28, 0.1, s * 0.16, 0.14);
  c.closePath();
  const g = c.createRadialGradient(s * span * 0.5, -0.3, 0.02, s * span * 0.5, 0, span * 0.7);
  g.addColorStop(0, col[0]);
  g.addColorStop(0.5, col[1]);
  g.addColorStop(1, col[2]);
  fill(c, g);
  c.save();
  c.strokeStyle = "rgba(255,255,255,0.18)";
  c.lineWidth *= 1.2;
  for (const [ex, ey] of [
    [span * 0.9, 0.24 - flap * 0.3],
    [span * 0.6, 0.26 - flap * 0.15],
    [span * 0.34, 0.24],
  ]) {
    c.beginPath();
    c.moveTo(s * span * 0.52, -0.38 - flap * 0.6);
    c.lineTo(s * ex, ey);
    c.stroke();
  }
  c.restore();
  poly(c, [s * span * 0.52, -0.4 - flap * 0.6, s * (span * 0.52 + 0.05), -0.54 - flap * 0.6, s * (span * 0.52 + 0.09), -0.42 - flap * 0.6]);
  fill(c, "#f5f5f4");
}

function bat(c: C, t: number, vamp: boolean) {
  const flap = Math.sin(t * 14) * 0.26;
  const bob = Math.sin(t * 7) * 0.04;
  c.translate(0, bob);
  const wcol: [string, string, string] = vamp ? ["#be123c", "#7f1d1d", "#1c0508"] : ["#8b7b75", "#4a3c38", "#171110"];
  for (const s of [-1, 1]) wing(c, s, vamp ? 1.16 : 1.05, flap, wcol);
  // 몸 (털)
  furBlob(c, 0, 0.14, 0.27, 0.34, 12, 0.12, 0, 2);
  fill(c, rad(c, -0.04, 0.08, 0.36, vamp ? "#a8556a" : "#9c8a82", vamp ? "#4a1d2a" : "#4a3c38", "#140c0c"));
  // 가슴 털
  ell(c, 0, 0.18, 0.14, 0.18);
  c.fillStyle = vamp ? "rgba(254,205,211,0.25)" : "rgba(231,229,228,0.25)";
  c.fill();
  // 귀
  for (const s of [-1, 1]) {
    poly(c, [s * 0.08, -0.24, s * 0.26, -0.62, s * 0.3, -0.16]);
    fill(c, rad(c, s * 0.2, -0.36, 0.25, vamp ? "#a8556a" : "#9c8a82", vamp ? "#4a1d2a" : "#4a3c38", "#140c0c"));
    poly(c, [s * 0.14, -0.24, s * 0.24, -0.5, s * 0.26, -0.2]);
    c.fillStyle = "rgba(251,113,133,0.45)";
    c.fill();
  }
  // 얼굴
  ell(c, 0, -0.12, 0.22, 0.18);
  fill(c, rad(c, -0.03, -0.15, 0.24, vamp ? "#b4687c" : "#a8968e", vamp ? "#5a2234" : "#57463f", "#1c1210"));
  // 코 (돼지코)
  ell(c, 0, -0.06, 0.06, 0.04);
  fill(c, vamp ? "#be6b80" : "#8a7670");
  for (const s of [-1, 1]) {
    circ(c, s * 0.02, -0.06, 0.012);
    fill(c, INK, null);
  }
  // 눈
  glowEye(c, -0.09, -0.15, 0.04, vamp ? "#f43f5e" : "#fbbf24", 0.3);
  glowEye(c, 0.09, -0.15, 0.04, vamp ? "#f43f5e" : "#fbbf24", -0.3);
  // 송곳니
  for (const s of [-1, 1]) {
    poly(c, [s * 0.03, -0.02, s * 0.05, 0.06, s * 0.07, -0.02]);
    fill(c, "#ffffff");
  }
  // 발
  for (const s of [-1, 1]) {
    limb(c, [s * 0.08, 0.44, s * 0.1, 0.56], 0.035, "#2a201c");
  }
  if (vamp) motes(c, t, 4, "#fb7185", 0.4, 1.0, 0.018, 4);
}

/* ------------------------------------------------------------------ */
/* 가고일 — 날개 달린 석상                                                */
/* ------------------------------------------------------------------ */

function gargoyle(c: C, t: number) {
  const flap = Math.sin(t * 5) * 0.12;
  const hover = Math.sin(t * 2.5) * 0.04;
  c.translate(0, hover);
  for (const s of [-1, 1]) wing(c, s, 1.15, flap, ["#a8a29e", "#57534e", "#1c1917"]);
  // 다리 (웅크림)
  for (const s of [-1, 1]) {
    ell(c, s * 0.26, 0.56, 0.16, 0.2, s * 0.4);
    fill(c, rad(c, s * 0.26, 0.52, 0.2, "#d6d3d1", "#78716c", "#292524"));
    for (let i = -1; i <= 1; i++) {
      poly(c, [s * 0.3 + i * 0.05, 0.72, s * 0.31 + i * 0.05, 0.82, s * 0.33 + i * 0.05, 0.72]);
      fill(c, "#e7e5e4", null);
    }
  }
  // 꼬리 (뾰족 끝)
  limb(c, [0.16, 0.5, 0.56, 0.74, 0.7, 0.5], 0.06, "#57534e");
  poly(c, [0.66, 0.5, 0.76, 0.38, 0.8, 0.54]);
  fill(c, "#78716c");
  // 몸통
  ell(c, 0, 0.18, 0.32, 0.36);
  fill(c, rad(c, -0.05, 0.1, 0.42, "#e7e5e4", "#78716c", "#1c1917"));
  // 돌 균열 · 이끼
  c.save();
  ell(c, 0, 0.18, 0.32, 0.36);
  c.clip();
  c.strokeStyle = "rgba(20,15,10,0.6)";
  c.beginPath();
  c.moveTo(-0.2, -0.05);
  c.lineTo(-0.06, 0.12);
  c.lineTo(-0.14, 0.3);
  c.stroke();
  c.fillStyle = "rgba(101,163,13,0.45)";
  ell(c, 0.16, 0.36, 0.1, 0.04);
  c.fill();
  c.restore();
  // 팔
  for (const s of [-1, 1]) {
    limb(c, [s * 0.24, 0.02, s * 0.36, 0.28, s * 0.26, 0.42], 0.1, "#78716c");
    for (let i = -1; i <= 1; i++) {
      poly(c, [s * 0.26 + i * 0.04, 0.44, s * 0.27 + i * 0.04, 0.52, s * 0.29 + i * 0.04, 0.44]);
      fill(c, "#e7e5e4", null);
    }
  }
  // 머리 (뿔 + 주둥이)
  c.save();
  c.translate(0, -0.3);
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.12, -0.1);
    c.quadraticCurveTo(s * 0.36, -0.22, s * 0.32, -0.46);
    c.quadraticCurveTo(s * 0.26, -0.24, s * 0.2, -0.04);
    c.closePath();
    fill(c, lin(c, 0, -0.46, 0, 0, [[0, "#f5f5f4"], [1, "#57534e"]]));
  }
  ell(c, 0, 0, 0.24, 0.22);
  fill(c, rad(c, -0.04, -0.04, 0.28, "#f5f5f4", "#a8a29e", "#292524"));
  poly(c, [-0.2, -0.04, 0.2, -0.04, 0.16, 0.02, -0.16, 0.02]);
  fill(c, "rgba(41,37,36,0.6)", null);
  glowEye(c, -0.09, -0.02, 0.035, "#f97316", 0.35);
  glowEye(c, 0.09, -0.02, 0.035, "#f97316", -0.35);
  c.beginPath();
  c.moveTo(-0.12, 0.1);
  c.quadraticCurveTo(0, 0.18, 0.12, 0.1);
  c.quadraticCurveTo(0, 0.14, -0.12, 0.1);
  fill(c, "#1c1917");
  for (const s of [-1, 1]) {
    poly(c, [s * 0.06, 0.11, s * 0.075, 0.18, s * 0.09, 0.11]);
    fill(c, "#fff", null);
  }
  c.restore();
}

/* ------------------------------------------------------------------ */
/* 거미 / 독거미 / 대왕거미                                               */
/* ------------------------------------------------------------------ */

function spider(c: C, t: number, kind: "base" | "venom" | "giant") {
  const pal = {
    base: ["#78716c", "#3f3a36", "#0c0a09", "#ef4444"],
    venom: ["#a3e635", "#3f6212", "#0a1402", "#facc15"],
    giant: ["#a78bfa", "#3b0764", "#0b0414", "#f43f5e"],
  }[kind];
  const k = kind === "giant" ? 1.12 : 1;
  c.scale(k, k);
  const walk = t * 8;
  // 다리 8개 (허벅지 → 무릎이 몸 위로 솟고 → 정강이가 바닥으로)
  for (let i = 3; i >= 0; i--) {
    for (const s of [-1, 1]) {
      const ph = Math.sin(walk + i * 1.3 + (s > 0 ? Math.PI : 0)) * 0.04;
      const hx = s * 0.1;
      const hy = 0.22 + i * 0.04;
      const kx = s * (0.3 + i * 0.13);
      const ky = -0.16 + i * 0.11 + ph;
      const fx = s * (0.36 + i * 0.22);
      const fy = 0.8 + (i % 2) * 0.04;
      const g = lin(c, 0, ky, 0, fy, [[0, pal[0]], [0.4, pal[1]], [1, pal[2]]]);
      limb(c, [hx, hy, kx, ky], 0.07, g);
      limb(c, [kx, ky, fx, fy], 0.05, g);
      circ(c, kx, ky, 0.04);
      fill(c, rad(c, kx - 0.01, ky - 0.01, 0.045, pal[0], pal[1], pal[2]));
      // 털 마디
      c.save();
      c.strokeStyle = "rgba(0,0,0,0.5)";
      for (let k = 1; k <= 3; k++) {
        const mx = kx + (fx - kx) * k * 0.25;
        const my = ky + (fy - ky) * k * 0.25;
        c.beginPath();
        c.moveTo(mx - 0.025, my);
        c.lineTo(mx + 0.025, my);
        c.stroke();
      }
      c.restore();
    }
  }
  // 배 (무늬)
  ell(c, -0.06, 0.48, 0.34, 0.28, -0.1);
  fill(c, rad(c, -0.12, 0.4, 0.4, pal[0], pal[1], pal[2]));
  c.save();
  ell(c, -0.06, 0.48, 0.34, 0.28, -0.1);
  c.clip();
  c.fillStyle = kind === "venom" ? "rgba(250,204,21,0.8)" : kind === "giant" ? "rgba(244,63,94,0.75)" : "rgba(239,68,68,0.7)";
  // 모래시계 무늬
  poly(c, [-0.14, 0.38, 0.02, 0.38, -0.04, 0.48, 0.02, 0.6, -0.14, 0.6, -0.08, 0.48]);
  c.fill();
  c.strokeStyle = "rgba(255,255,255,0.12)";
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.arc(-0.06, 0.48, 0.08 + i * 0.06, -2.6, -1.6);
    c.stroke();
  }
  c.restore();
  spec(c, -0.2, 0.36, 0.08, 0.04, 0.45);
  // 머리가슴
  ell(c, 0.02, 0.18, 0.22, 0.2);
  fill(c, rad(c, -0.02, 0.14, 0.26, pal[0], pal[1], pal[2]));
  // 눈 무리 (큰 눈 2 + 작은 눈 4)
  for (const [x, y, r] of [
    [-0.06, 0.12, 0.04],
    [0.08, 0.12, 0.04],
    [-0.12, 0.06, 0.022],
    [0.14, 0.06, 0.022],
    [-0.02, 0.05, 0.02],
    [0.04, 0.05, 0.02],
  ] as [number, number, number][]) {
    circ(c, x, y, r);
    fill(c, rad(c, x, y, r, "#ffffff", pal[3], "#3b0606"), null);
    spec(c, x - r * 0.3, y - r * 0.3, r * 0.35, r * 0.25, 0.9, 0);
  }
  halo(c, 0.01, 0.12, 0.14, kind === "venom" ? "rgba(250,204,21,0.6)" : "rgba(244,63,94,0.55)", 0.6);
  // 엄니
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.06, 0.28);
    c.quadraticCurveTo(s * 0.1, 0.38, s * 0.03, 0.42);
    c.quadraticCurveTo(s * 0.05, 0.34, s * 0.02, 0.28);
    c.closePath();
    fill(c, kind === "venom" ? "#d9f99d" : "#f5f5f4");
  }
  if (kind === "venom") {
    const d = (t * 1.2) % 1;
    c.globalAlpha *= 1 - d;
    ell(c, 0.04, 0.44 + d * 0.2, 0.02, 0.03);
    c.fillStyle = "#a3e635";
    c.fill();
    c.globalAlpha /= Math.max(0.01, 1 - d);
  }
}

/* ------------------------------------------------------------------ */
/* 듀라한 — 머리를 옆구리에 낀 흑기사                                      */
/* ------------------------------------------------------------------ */

function dullahan(c: C, t: number) {
  const br = Math.sin(t * 2) * 0.015;
  const steel = (y0: number, y1: number) => metal(c, y0, y1, "#e2e8f0", "#64748b", "#0f172a");
  // 망토 (뒤)
  c.beginPath();
  c.moveTo(-0.34, -0.2);
  c.quadraticCurveTo(-0.6, 0.4, -0.5 + Math.sin(t * 2.4) * 0.05, 0.9);
  c.lineTo(0.4 + Math.sin(t * 2.4) * 0.05, 0.88);
  c.quadraticCurveTo(0.5, 0.4, 0.34, -0.2);
  c.closePath();
  fill(c, lin(c, 0, -0.2, 0, 0.9, [[0, "#4c1d95"], [1, "#0f0520"]]));
  // 다리 (판금)
  for (const s of [-1, 1]) {
    c.beginPath();
    c.roundRect(s > 0 ? 0.04 : -0.26, 0.42, 0.22, 0.42, 0.05);
    fill(c, steel(0.42, 0.84));
    ell(c, s * 0.15, 0.88, 0.15, 0.07);
    fill(c, steel(0.82, 0.94));
    poly(c, [s * 0.15 - 0.06, 0.56, s * 0.15 + 0.06, 0.56, s * 0.15, 0.66]);
    fill(c, metal(c, 0.56, 0.66, "#fde68a", "#a16207", "#422006"));
  }
  // 흉갑
  const chest = () => {
    c.beginPath();
    c.moveTo(-0.34, -0.22);
    c.lineTo(0.34, -0.22);
    c.lineTo(0.3, 0.3);
    c.quadraticCurveTo(0, 0.5, -0.3, 0.3);
    c.closePath();
  };
  c.save();
  c.translate(0, br);
  chest();
  fill(c, steel(-0.22, 0.46));
  c.save();
  chest();
  c.clip();
  c.strokeStyle = "rgba(255,255,255,0.35)";
  c.beginPath();
  c.moveTo(0, -0.2);
  c.lineTo(0, 0.44);
  c.stroke();
  c.fillStyle = "rgba(255,255,255,0.2)";
  c.fillRect(-0.34, -0.22, 0.68, 0.05);
  c.restore();
  // 흉갑 문장 (보랏빛 불꽃)
  halo(c, 0, 0.08, 0.16, "rgba(168,85,247,0.9)", 0.8);
  jewel(c, 0, 0.08, 0.06, "#f5d0fe", "#a855f7", "#3b0764");
  // 목 — 잘린 자리에서 피어오르는 보랏빛 불꽃
  for (let i = 0; i < 4; i++) {
    const k = (t * 1.4 + i * 0.25) % 1;
    const x = (i - 1.5) * 0.06 + Math.sin(t * 5 + i) * 0.02;
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha *= 1 - k;
    c.beginPath();
    c.moveTo(x - 0.05, -0.22);
    c.quadraticCurveTo(x - 0.04, -0.3 - k * 0.2, x, -0.34 - k * 0.3);
    c.quadraticCurveTo(x + 0.04, -0.3 - k * 0.2, x + 0.05, -0.22);
    c.fillStyle = i % 2 ? "#c084fc" : "#7c3aed";
    c.fill();
    c.restore();
  }
  halo(c, 0, -0.26, 0.24, "rgba(168,85,247,0.8)", 0.8);
  c.restore();
  // 견갑 (뾰족)
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.22, -0.24);
    c.quadraticCurveTo(s * 0.52, -0.3, s * 0.52, -0.06);
    c.lineTo(s * 0.3, 0.0);
    c.closePath();
    fill(c, steel(-0.3, 0.0));
    poly(c, [s * 0.4, -0.24, s * 0.48, -0.44, s * 0.52, -0.2]);
    fill(c, steel(-0.44, -0.2));
  }
  // 왼팔 + 옆구리에 낀 투구 머리
  limb(c, [-0.4, -0.06, -0.46, 0.22], 0.12, steel(-0.06, 0.22));
  c.save();
  c.translate(-0.42, 0.32);
  ell(c, 0, 0, 0.16, 0.15);
  fill(c, steel(-0.15, 0.15));
  c.beginPath();
  c.roundRect(-0.11, -0.03, 0.22, 0.05, 0.02);
  fill(c, "#05030a");
  glowEye(c, -0.05, -0.005, 0.02, "#e879f9", 0);
  glowEye(c, 0.05, -0.005, 0.02, "#e879f9", 0);
  // 투구 깃
  c.beginPath();
  c.moveTo(0, -0.14);
  c.quadraticCurveTo(0.16, -0.3, 0.3, -0.18 + Math.sin(t * 3) * 0.03);
  c.quadraticCurveTo(0.14, -0.2, 0.04, -0.1);
  fill(c, lin(c, 0, -0.3, 0.3, -0.1, [[0, "#c084fc"], [1, "#581c87"]]));
  c.restore();
  // 오른팔 + 대검
  c.save();
  c.translate(0.42, 0.18);
  c.rotate(-0.25 + Math.sin(t * 2) * 0.05);
  poly(c, [-0.045, 0, 0.045, 0, 0.035, -0.9, 0, -0.98, -0.035, -0.9]);
  fill(c, lin(c, -0.05, 0, 0.05, 0, [[0, "#f8fafc"], [0.5, "#94a3b8"], [1, "#334155"]]));
  c.save();
  c.globalCompositeOperation = "lighter";
  c.strokeStyle = "rgba(192,132,252,0.7)";
  c.beginPath();
  c.moveTo(0, -0.1);
  c.lineTo(0, -0.88);
  c.stroke();
  c.restore();
  poly(c, [-0.16, 0.0, 0.16, 0.0, 0.14, 0.05, -0.14, 0.05]);
  fill(c, metal(c, 0, 0.05, "#fde68a", "#a16207", "#422006"));
  limb(c, [0, 0.05, 0, 0.2], 0.05, "#2e1065");
  circ(c, 0, 0.23, 0.035);
  fill(c, "#a855f7");
  c.restore();
  limb(c, [0.36, -0.06, 0.42, 0.18], 0.12, steel(-0.06, 0.18));
}

/* ------------------------------------------------------------------ */
/* 뱀파이어 — 망토 펼친 귀족                                              */
/* ------------------------------------------------------------------ */

function vampire(c: C, t: number) {
  const br = Math.sin(t * 2) * 0.015;
  const sway = Math.sin(t * 2.2) * 0.05;
  // 망토 (박쥐 날개처럼 펼침, 안감 붉음)
  for (const s of [-1, 1]) {
    c.beginPath();
    c.moveTo(s * 0.12, -0.3);
    c.quadraticCurveTo(s * 0.7, -0.3, s * (0.84 + sway * s), -0.52);
    c.lineTo(s * (0.8 + sway * s), 0.1);
    c.quadraticCurveTo(s * 0.7, 0.1, s * 0.66, 0.4);
    c.quadraticCurveTo(s * 0.56, 0.3, s * 0.5, 0.66);
    c.quadraticCurveTo(s * 0.4, 0.56, s * 0.3, 0.88);
    c.lineTo(s * 0.1, 0.86);
    c.closePath();
    fill(c, lin(c, 0, -0.5, 0, 0.9, [[0, "#ef4444"], [0.5, "#991b1b"], [1, "#3f0606"]]));
    // 바깥면 (검정 테두리)
    c.save();
    c.strokeStyle = "#0b0508";
    c.lineWidth *= 4;
    c.beginPath();
    c.moveTo(s * (0.84 + sway * s), -0.52);
    c.lineTo(s * (0.8 + sway * s), 0.1);
    c.quadraticCurveTo(s * 0.7, 0.1, s * 0.66, 0.4);
    c.quadraticCurveTo(s * 0.56, 0.3, s * 0.5, 0.66);
    c.quadraticCurveTo(s * 0.4, 0.56, s * 0.3, 0.88);
    c.stroke();
    c.restore();
  }
  // 다리 + 구두
  for (const s of [-1, 1]) {
    limb(c, [s * 0.1, 0.5, s * 0.12, 0.84], 0.11, "#111827");
    ell(c, s * 0.15, 0.88, 0.1, 0.05);
    fill(c, lin(c, 0, 0.84, 0, 0.93, [[0, "#4b5563"], [1, "#030712"]]));
  }
  // 상의 (연미복 + 조끼)
  c.save();
  c.translate(0, br);
  c.beginPath();
  c.moveTo(-0.24, -0.22);
  c.lineTo(0.24, -0.22);
  c.lineTo(0.28, 0.52);
  c.lineTo(0.08, 0.44);
  c.lineTo(0, 0.56);
  c.lineTo(-0.08, 0.44);
  c.lineTo(-0.28, 0.52);
  c.closePath();
  fill(c, lin(c, -0.3, 0, 0.3, 0, [[0, "#1f2937"], [0.5, "#374151"], [1, "#030712"]]));
  // 조끼 (붉은 + 금단추)
  poly(c, [-0.1, -0.2, 0.1, -0.2, 0.08, 0.4, -0.08, 0.4]);
  fill(c, lin(c, 0, -0.2, 0, 0.4, [[0, "#b91c1c"], [1, "#450a0a"]]));
  for (let i = 0; i < 3; i++) {
    circ(c, 0, -0.06 + i * 0.13, 0.022);
    fill(c, metal(c, -0.08 + i * 0.13, -0.04 + i * 0.13, "#fff7d6", "#eab308", "#713f12"));
  }
  // 프릴 칼라 + 루비 브로치
  for (let i = 0; i < 3; i++) {
    ell(c, 0, -0.18 + i * 0.05, 0.08 - i * 0.015, 0.035);
    fill(c, "#f8fafc");
  }
  jewel(c, 0, -0.2, 0.04, "#ffe4e6", "#e11d48", "#4c0519", "rgba(225,29,72,0.8)");
  c.restore();
  // 높은 깃 (망토 칼라)
  for (const s of [-1, 1]) {
    poly(c, [s * 0.14, -0.26, s * 0.38, -0.62, s * 0.3, -0.24]);
    fill(c, lin(c, 0, -0.62, 0, -0.24, [[0, "#dc2626"], [1, "#450a0a"]]));
  }
  // 팔 (와인잔 대신 손짓)
  limb(c, [0.24, -0.14, 0.4, 0.1, 0.36, 0.26], 0.09, "#1f2937");
  circ(c, 0.36, 0.28, 0.05);
  fill(c, rad(c, 0.36, 0.28, 0.06, "#f8fafc", "#d4d4d8", "#71717a"));
  // 머리
  c.save();
  c.translate(0, -0.42 + br);
  // 얼굴 (창백)
  c.beginPath();
  c.moveTo(-0.2, -0.08);
  c.bezierCurveTo(-0.22, -0.3, 0.22, -0.3, 0.2, -0.08);
  c.quadraticCurveTo(0.18, 0.14, 0, 0.2);
  c.quadraticCurveTo(-0.18, 0.14, -0.2, -0.08);
  c.closePath();
  fill(c, rad(c, -0.03, -0.08, 0.26, "#ffffff", "#e5e7eb", "#9ca3af"));
  // 머리카락 (올백 + 뾰족한 이마선)
  c.beginPath();
  c.moveTo(-0.22, -0.06);
  c.bezierCurveTo(-0.26, -0.36, 0.26, -0.36, 0.22, -0.06);
  c.lineTo(0.16, -0.16);
  c.lineTo(0, -0.08);
  c.lineTo(-0.16, -0.16);
  c.closePath();
  fill(c, lin(c, 0, -0.34, 0, -0.06, [[0, "#4b5563"], [1, "#0b0f19"]]));
  spec(c, -0.08, -0.26, 0.08, 0.025, 0.5);
  // 뾰족 귀
  for (const s of [-1, 1]) {
    poly(c, [s * 0.18, -0.06, s * 0.3, -0.14, s * 0.2, 0.04]);
    fill(c, "#e5e7eb");
  }
  // 눈 (붉은 · 오만한 반감은 눈)
  eyeHQ(c, -0.08, -0.04, 0.05, "#f43f5e", "#7f1d1d", { look: 0.2, lid: 0.45, brow: 0.6, glowEye: true });
  eyeHQ(c, 0.09, -0.04, 0.05, "#f43f5e", "#7f1d1d", { look: 0.2, lid: 0.45, brow: -0.6, glowEye: true });
  // 미소 + 송곳니
  c.beginPath();
  c.moveTo(-0.07, 0.09);
  c.quadraticCurveTo(0.01, 0.13, 0.08, 0.08);
  c.stroke();
  for (const s of [-1, 1]) {
    poly(c, [s * 0.03, 0.1, s * 0.04, 0.16, s * 0.05, 0.1]);
    fill(c, "#fff", null);
  }
  c.restore();
  motes(c, t, 5, "#fb7185", 0.6, 1.4, 0.018, 9);
}

/* ------------------------------------------------------------------ */
/* 등록                                                                 */
/* ------------------------------------------------------------------ */

export function drawV7Monster(c: C, id: string, t: number): boolean {
  switch (id) {
    case "goblin":
      goblin(c, t, false);
      return true;
    case "hobgoblin":
      goblin(c, t, true);
      return true;
    case "troll":
      troll(c, t);
      return true;
    case "mud-golem":
      golem(c, t, "mud");
      return true;
    case "stone-golem":
      golem(c, t, "stone");
      return true;
    case "iron-golem":
      golem(c, t, "iron");
      return true;
    case "skeleton-mage":
      necro(c, t, false);
      return true;
    case "lich":
      necro(c, t, true);
      return true;
    case "bat":
      bat(c, t, false);
      return true;
    case "vampire-bat":
      bat(c, t, true);
      return true;
    case "gargoyle":
      gargoyle(c, t);
      return true;
    case "spider":
      spider(c, t, "base");
      return true;
    case "venom-spider":
      spider(c, t, "venom");
      return true;
    case "giant-spider":
      spider(c, t, "giant");
      return true;
    case "dullahan":
      dullahan(c, t);
      return true;
    case "vampire":
      vampire(c, t);
      return true;
  }
  void twinkle;
  return false;
}
