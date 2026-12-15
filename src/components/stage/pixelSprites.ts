/**
 * 도트 스프라이트 (12-15 PIXEL-10 작업자2) — AI 그림(public/sprites)·벡터 그림을 모두 대신한다.
 * 코드로 한 칸씩 찍은 작은 판(Grid)을 캐시해 두고, 그릴 때 imageSmoothing 을 끈다.
 * 단위 공간: 반지름 ≈ 1, 아래가 +y, 오른쪽을 바라봄. 사람형 발 = +0.95 (옛 그림과 같은 자리).
 * 팔레트: 어두운 던전 + 금빛 마력 (SPEC_V4 §0.4). 외곽선 = 닿은 색 × .4 (selout).
 */
import { Grid, shade, mix, silhouette } from "@/lib/pxcore";
import { MAP72, TILE, atlasImage, atlasReady, frameName } from "./px72";

type C = CanvasRenderingContext2D;

/* ------------------------------------------------------------------ */
/* 팔레트                                                               */
/* ------------------------------------------------------------------ */
export const PAL = {
  ink: "#120c10",
  skin: "#f0c49a",
  skinD: "#c98f6a",
  pale: "#e8dccd",
  bone: "#ece4cf",
  boneD: "#b9ab8c",
  gold: "#f2c14e",
  goldD: "#b9822a",
  steel: "#c9d2dc",
  steelD: "#7f8b99",
  iron: "#5b6472",
  wood: "#8a5a34",
  woodD: "#5c3a22",
  leather: "#7a4a2a",
  cloth: "#6b4f3a",
  white: "#f4f1ea",
  red: "#d6453a",
  redD: "#8e2430",
  green: "#5fae46",
  greenD: "#2f6b2c",
  blue: "#3f6fc4",
  blueD: "#26407e",
  purple: "#7a4bc4",
  purpleD: "#45297a",
  black: "#2a2230",
  fire: "#ff9a3c",
  fireH: "#ffe08a",
  magic: "#b78cff",
  cyan: "#5fe0f0",
  poison: "#9be04a",
};
const P = PAL;

/** 판 만들기 + 공통 마감(명암 → 바깥 외곽선) */
function finish(g: Grid, f = 0.8) {
  g.shadeEdge(f);
  g.outline();
  return g;
}

/* ------------------------------------------------------------------ */
/* 사람형 (32x32, 발 = 29행, 몸 가운데 x=16, 오른쪽을 봄)                  */
/* ------------------------------------------------------------------ */
type Hair = "short" | "long" | "spiky" | "bald" | "pony" | "slick" | "none";
type Head = "none" | "helmet" | "hood" | "wizard" | "crown" | "horned" | "bandana" | "halo" | "mitre" | "skull" | "goggles" | "cap" | "circlet";
type Weapon = "none" | "sword" | "greatsword" | "axe" | "spear" | "bow" | "staff" | "dagger" | "hammer" | "bomb" | "club" | "flamesword" | "book";
interface Hum {
  skin?: string;
  hair?: Hair;
  hairCol?: string;
  head?: Head;
  headCol?: string;
  body: string;
  trim?: string;
  robe?: boolean;
  armor?: boolean;
  legs?: string;
  boots?: string;
  cape?: string;
  weapon?: Weapon;
  wCol?: string;
  orb?: string;
  shield?: string;
  emblem?: string;
  beard?: string;
  ears?: "elf" | "goblin" | "big";
  eye?: string;
  tusks?: boolean;
  headless?: string; // 목에서 나오는 불꽃 색 (듀라한)
  ribs?: boolean; // 해골 몸
  belt?: string;
  big?: boolean; // 덩치 (트롤 · 버서커)
}

function humanoid(h: Hum, f: number): Grid {
  const g = new Grid(32, 32);
  const up = new Grid(32, 32); // 위몸 (숨쉬기 프레임에 1px 내려감)
  const skin = h.skin ?? P.skin;
  const legs = h.legs ?? shade(h.body, 0.7);
  const boots = h.boots ?? P.leather;
  const bw = h.big ? 1 : 0;
  // 망토 (몸 뒤)
  if (h.cape) {
    up.rect(10 - bw, 17, 4, 11, h.cape);
    up.rect(9 - bw, 22, 3, 6, h.cape);
    up.set(9 - bw, 27, shade(h.cape, 0.75));
  }
  // 다리 · 신발 (고정)
  if (!h.robe) {
    g.rect(13 - bw, 24, 2, 4, legs);
    g.rect(17 + bw, 24, 2, 4, legs);
    g.rect(12 - bw, 28, 3, 2, boots);
    g.rect(17 + bw, 28, 3, 2, boots);
    g.set(20 + bw, 29, boots);
  } else {
    g.rect(12, 28, 3, 2, boots);
    g.rect(17, 28, 3, 2, boots);
  }
  // 몸통
  if (h.robe) {
    up.rect(12, 17, 8, 4, h.body);
    up.tri([[11, 20], [21, 20], [9, 29]], h.body);
    up.tri([[21, 20], [23, 29], [9, 29]], h.body);
    up.rect(10, 20, 12, 8, h.body);
    if (h.trim) {
      up.rect(15, 18, 2, 10, h.trim);
      up.rect(10, 27, 12, 1, h.trim);
    }
  } else {
    up.rect(12 - bw, 17, 8 + bw * 2, 8, h.body);
    if (h.ribs) {
      up.clearRect(12, 17, 8, 7);
      for (let y = 17; y < 24; y++) up.set(15, y, P.bone);
      for (const y of [18, 20, 22]) up.rect(13, y, 6, 1, P.bone);
      up.rect(13, 23, 6, 1, P.boneD);
    }
    if (h.armor) {
      up.rect(12 - bw, 17, 8 + bw * 2, 2, shade(h.body, 1.25));
      up.set(16, 20, shade(h.body, 0.7));
      up.set(16, 22, shade(h.body, 0.7));
    }
    if (h.trim) up.rect(15, 17, 2, 8, h.trim);
  }
  if (h.belt) up.rect(12 - bw, 23, 8 + bw * 2, 1, h.belt);
  // 뒷팔
  const armC = h.armor ? shade(h.body, 0.85) : h.ribs ? P.bone : shade(h.body, 0.8);
  up.rect(10 - bw, 18, 2, 4, armC);
  up.set(10 - bw, 22, h.ribs ? P.bone : skin);
  up.set(11 - bw, 22, h.ribs ? P.bone : skin);
  // 머리
  const head = !h.headless;
  if (head) {
    const face = h.head === "skull" ? P.bone : skin;
    // 귀 (머리 뒤쪽에 먼저)
    if (h.ears === "elf") {
      up.tri([[11, 10], [11, 13], [6, 7]], face);
    } else if (h.ears === "goblin") {
      up.tri([[11, 9], [11, 14], [3, 6]], face);
      up.tri([[21, 9], [21, 13], [28, 6]], face);
      up.set(5, 7, shade(face, 0.8));
    } else if (h.ears === "big") {
      up.ell(10, 11, 2, 2.5, face);
    }
    up.ell(16, 11, 6.5, 6, face);
    // 머리카락
    const hc = h.hairCol ?? P.cloth;
    switch (h.hair ?? "short") {
      case "short":
        up.ell(15, 8, 6.5, 4, hc);
        up.rect(10, 8, 4, 6, hc);
        break;
      case "long":
        up.ell(15, 8, 6.5, 4, hc);
        up.rect(9, 8, 5, 12, hc);
        up.rect(9, 19, 3, 2, shade(hc, 0.85));
        break;
      case "spiky":
        up.ell(15, 8, 6.5, 4, hc);
        up.rect(10, 8, 4, 5, hc);
        up.tri([[10, 6], [13, 4], [8, 2]], hc);
        up.tri([[14, 5], [18, 4], [16, 1]], hc);
        up.tri([[18, 5], [22, 7], [23, 2]], hc);
        break;
      case "pony":
        up.ell(15, 8, 6.5, 4, hc);
        up.rect(10, 8, 4, 5, hc);
        up.rect(7, 8, 3, 7, hc);
        up.set(8, 15, hc);
        break;
      case "slick":
        up.ell(15, 7.5, 6.5, 3.5, hc);
        up.rect(10, 8, 3, 6, hc);
        up.tri([[17, 6], [20, 6], [18, 10]], hc);
        break;
      case "bald":
        up.set(13, 7, shade(face, 1.15));
        up.set(14, 7, shade(face, 1.15));
        break;
      default:
        break;
    }
    // 얼굴
    if (h.head === "skull") {
      up.rect(17, 10, 2, 3, P.ink);
      up.rect(20, 10, 2, 3, P.ink);
      if (h.eye) {
        up.set(17, 11, h.eye);
        up.set(20, 11, h.eye);
      }
      up.set(19, 14, P.ink);
      up.rect(16, 16, 6, 1, P.boneD);
      for (const x of [17, 19, 21]) up.set(x, 16, P.ink);
    } else {
      const ec = h.eye ?? P.ink;
      up.rect(17, 11, 1, 2, ec);
      up.rect(20, 11, 1, 2, ec);
      up.set(21, 14, shade(skin, 0.75));
      if (!h.beard) up.set(16, 14, "#e8907a");
    }
    if (h.beard) {
      up.rect(15, 13, 8, 4, h.beard);
      up.rect(16, 17, 6, 2, h.beard);
      up.set(18, 19, h.beard);
      up.rect(18, 14, 3, 1, shade(h.beard, 0.7));
    }
    if (h.tusks) {
      up.set(18, 15, P.white);
      up.set(21, 15, P.white);
      up.set(18, 14, P.white);
    }
    // 머리 장식
    const hc2 = h.headCol ?? P.steel;
    const snap = up.clone();
    switch (h.head) {
      case "helmet":
        up.ell(16, 9, 7, 5.5, hc2);
        up.rect(9, 9, 5, 7, hc2);
        up.rect(15, 11, 8, 1, P.ink);
        up.rect(15, 9, 1, 6, shade(hc2, 0.8));
        break;
      case "horned":
        up.ell(16, 8.5, 7, 4.5, hc2);
        up.rect(9, 8, 15, 2, shade(hc2, 0.85));
        up.tri([[10, 7], [12, 6], [7, 1]], P.bone);
        up.tri([[20, 6], [22, 7], [25, 1]], P.bone);
        break;
      case "hood":
        up.ell(15, 9.5, 8, 7.5, hc2);
        up.rect(8, 10, 6, 9, hc2);
        // 얼굴 구멍: 두건 쓰기 전 모습(얼굴·눈·앞머리)으로 되돌림
        for (let y = 8; y <= 17; y++)
          for (let x = 15; x <= 23; x++) {
            const dx = (x + 0.5 - 18.8) / 4.2;
            const dy = (y + 0.5 - 12.5) / 4.4;
            if (dx * dx + dy * dy <= 1) up.set(x, y, snap.get(x, y) ?? skin);
          }
        break;
      case "wizard":
        up.rect(7, 7, 18, 2, hc2);
        up.tri([[10, 7], [21, 7], [10, -2]], hc2);
        up.rect(10, 6, 11, 1, h.trim ?? P.gold);
        break;
      case "crown":
        up.rect(11, 4, 10, 2, P.gold);
        for (const x of [11, 14, 17, 20]) up.set(x, 3, P.gold);
        up.set(15, 4, P.red);
        break;
      case "circlet":
        up.rect(10, 7, 12, 1, P.gold);
        up.set(16, 7, hc2);
        break;
      case "bandana":
        up.rect(10, 6, 12, 2, hc2);
        up.rect(7, 7, 3, 2, hc2);
        up.set(6, 9, hc2);
        break;
      case "halo":
        up.ell(15, 1.5, 5, 1.5, P.gold);
        for (let x = 12; x <= 18; x++) up.clear(x, 1);
        break;
      case "mitre":
        up.tri([[10, 7], [21, 7], [15.5, -1]], P.white);
        up.rect(10, 6, 12, 2, P.white);
        up.rect(15, 0, 1, 7, P.gold);
        up.rect(12, 3, 7, 1, P.gold);
        break;
      case "goggles":
        up.rect(10, 7, 12, 2, P.leather);
        up.ell(18, 7, 2, 1.6, "#8fd3e8");
        up.ell(21.5, 7, 1.6, 1.6, "#8fd3e8");
        break;
      case "cap":
        up.ell(15, 7, 6.5, 3, hc2);
        up.rect(16, 7, 8, 1, shade(hc2, 0.8));
        break;
      default:
        break;
    }
  } else {
    // 듀라한: 목에서 피어오르는 불꽃
    const fc = h.headless ?? P.magic;
    up.rect(13, 15, 6, 2, P.iron);
    up.tri([[12, 16], [20, 16], [16, 6]], fc);
    up.tri([[13, 16], [19, 16], [18, 9]], shade(fc, 1.4));
    up.set(16, 12, P.white);
  }
  // 앞팔
  up.rect(19 + bw, 18, 2, 3, armC);
  // 무기 (손 = 21,21)
  const hx = 21 + bw;
  const hy = 21;
  const wc = h.wCol ?? P.steel;
  switch (h.weapon ?? "none") {
    case "sword":
      up.line(hx + 1, hy - 1, hx + 6, hy - 9, wc);
      up.line(hx + 2, hy - 1, hx + 7, hy - 9, shade(wc, 0.8));
      up.rect(hx - 1, hy - 1, 4, 1, P.gold);
      break;
    case "greatsword":
      up.thick(hx + 1, hy - 2, hx + 6, hy - 14, 0.9, wc);
      up.rect(hx - 1, hy - 1, 5, 1, P.gold);
      break;
    case "flamesword":
      up.thick(hx + 1, hy - 2, hx + 6, hy - 13, 0.9, wc);
      up.line(hx + 2, hy - 4, hx + 6, hy - 12, shade(wc, 1.5));
      up.rect(hx - 1, hy - 1, 4, 1, P.iron);
      break;
    case "axe":
      up.line(hx, hy + 2, hx + 4, hy - 10, P.wood);
      up.ell(hx + 5, hy - 8, 2.5, 3, wc);
      up.rect(hx + 3, hy - 10, 1, 5, shade(wc, 0.7));
      break;
    case "club":
      up.thick(hx, hy + 1, hx + 4, hy - 8, 0.8, P.wood);
      up.ell(hx + 4.5, hy - 9, 2.5, 3, P.woodD);
      break;
    case "hammer":
      up.line(hx, hy + 2, hx + 3, hy - 8, P.wood);
      up.rect(hx, hy - 12, 7, 4, wc);
      up.rect(hx, hy - 12, 7, 1, shade(wc, 1.25));
      break;
    case "spear":
      up.line(hx - 2, hy + 7, hx + 5, hy - 17, P.wood);
      up.tri([[hx + 3, hy - 15], [hx + 7, hy - 16], [hx + 6, hy - 21]], wc);
      break;
    case "dagger":
      up.line(hx + 1, hy - 1, hx + 4, hy - 4, wc);
      up.set(hx, hy, P.leather);
      break;
    case "bow": {
      const bx = hx + 2;
      for (let y = 10; y <= 29; y++) {
        const k = (y - 19.5) / 9.5;
        up.set(bx + Math.round(2.5 * (1 - k * k)), y, wc === P.steel ? P.wood : wc);
      }
      up.line(bx, 10, bx, 29, "#e8e0d0");
      up.line(hx - 3, hy, bx + 4, hy, P.wood);
      up.set(bx + 5, hy, P.steel);
      break;
    }
    case "staff":
      up.line(hx + 1, 5, hx + 1, 29, P.wood);
      up.ell(hx + 1, 4, 2.2, 2.2, h.orb ?? P.magic);
      up.set(hx, 3, P.white);
      break;
    case "bomb":
      up.ell(hx + 2, hy + 1, 2.6, 2.6, P.black);
      up.set(hx + 1, hy, "#6a6278");
      up.line(hx + 3, hy - 2, hx + 4, hy - 4, P.wood);
      up.set(hx + 5, hy - 5, P.fireH);
      break;
    case "book":
      up.rect(hx - 1, hy - 3, 5, 5, wc);
      up.rect(hx, hy - 2, 3, 3, P.white);
      break;
    default:
      break;
  }
  up.set(hx, hy, h.ribs || h.head === "skull" ? P.bone : skin);
  up.set(hx - 1, hy, h.ribs || h.head === "skull" ? P.bone : skin);
  // 방패 (맨 앞)
  if (h.shield) {
    up.rect(18 + bw, 16, 7, 9, h.shield);
    up.rect(19 + bw, 25, 5, 1, h.shield);
    up.set(21 + bw, 26, h.shield);
    up.rect(18 + bw, 16, 7, 1, shade(h.shield, 1.3));
    const em = h.emblem ?? P.gold;
    up.rect(21 + bw, 17, 1, 7, em);
    up.rect(19 + bw, 19, 5, 1, em);
  }
  g.blit(up, 0, f);
  return finish(g, 0.8);
}

/* ------------------------------------------------------------------ */
/* 짐승 · 괴물 (32 또는 40 판)                                            */
/* ------------------------------------------------------------------ */
function golem(base: string, eye: string, kind: "mud" | "stone" | "iron" | "arcane", f: number): Grid {
  const g = new Grid(32, 32);
  const d = shade(base, 0.72);
  // 다리
  g.rect(10, 24, 5, 6, d);
  g.rect(18, 24, 5, 6, d);
  // 몸
  const b = f;
  g.ell(16, 17 + b, 9.5, 8, base);
  // 머리
  g.rect(12, 6 + b, 9, 7, base);
  g.rect(12, 6 + b, 9, 1, shade(base, 1.2));
  g.rect(17, 9 + b, 3, 2, eye);
  g.set(18, 9 + b, P.white);
  // 팔
  g.rect(4, 13 + b, 5, 12, base);
  g.rect(24, 13 + b, 5, 12, base);
  g.rect(4, 24 + b, 5, 3, d);
  g.rect(24, 24 + b, 5, 3, d);
  if (kind === "mud") {
    for (const [x, y] of [[13, 16], [18, 20], [21, 14], [11, 21], [6, 17], [26, 19]]) g.set(x, y + b, d);
    g.set(15, 5 + b, P.green);
    g.set(16, 4 + b, P.green);
  } else if (kind === "stone") {
    g.line(12, 13 + b, 15, 19 + b, d);
    g.line(19, 16 + b, 22, 21 + b, d);
    g.set(16, 18 + b, eye);
  } else if (kind === "iron") {
    g.rect(8, 15 + b, 17, 1, d);
    for (const x of [10, 14, 18, 22]) g.set(x, 13 + b, P.steel);
    g.rect(13, 18 + b, 7, 5, P.iron);
    g.rect(15, 19 + b, 3, 3, eye);
  } else {
    g.ell(16, 18 + b, 3.5, 3.5, eye);
    g.ell(16, 18 + b, 1.6, 1.6, P.white);
    g.line(9, 12 + b, 12, 22 + b, shade(base, 1.3));
  }
  return finish(g, 0.78);
}

function spider(body: string, mark: string, eye: string, f: number): Grid {
  const g = new Grid(32, 32);
  const lc = shade(body, 0.7);
  const lc2 = shade(body, 1.25);
  // 다리 8개: 몸 위로 무릎이 솟았다가 바닥으로 (프레임마다 엇갈림)
  for (let i = 0; i < 4; i++) {
    const s0 = (i + f) % 2;
    const bx = 15 + i * 2;
    g.line(bx, 19, 6 + i * 6, 9 + s0, lc);
    g.line(6 + i * 6, 9 + s0, 3 + i * 6, 29, lc);
    g.line(bx + 1, 20, 9 + i * 6, 11 + (1 - s0), lc2);
    g.line(9 + i * 6, 11 + (1 - s0), 7 + i * 6, 29, lc2);
  }
  g.ell(11, 18, 7.5, 6, body); // 배
  g.ell(22, 20, 4.5, 4, body); // 머리가슴
  g.ell(10, 16, 3.5, 2.5, mark);
  g.set(12, 21, mark);
  g.set(8, 20, mark);
  g.rect(23, 18, 2, 2, eye);
  g.rect(20, 18, 2, 2, eye);
  g.set(23, 18, P.white);
  g.rect(25, 22, 2, 2, shade(body, 0.55));
  return finish(g, 0.8);
}

function bat(wing: string, body: string, eye: string, f: number): Grid {
  const g = new Grid(32, 32);
  const up = f === 0;
  const wd = shade(wing, 0.7);
  if (up) {
    g.tri([[15, 15], [3, 5], [5, 18]], wing);
    g.tri([[17, 15], [29, 5], [27, 18]], wing);
    for (const x of [6, 9, 12]) g.line(15, 15, x, 8 + (x - 6) / 3, wd);
    for (const x of [20, 23, 26]) g.line(17, 15, x, 8 + (26 - x) / 3, wd);
  } else {
    g.tri([[15, 15], [3, 22], [8, 25]], wing);
    g.tri([[17, 15], [29, 22], [24, 25]], wing);
    g.line(15, 15, 5, 23, wd);
    g.line(17, 15, 27, 23, wd);
  }
  g.ell(16, 16, 4, 5, body);
  g.tri([[13, 12], [15, 12], [12, 7]], body);
  g.tri([[17, 12], [19, 12], [20, 7]], body);
  g.set(15, 15, eye);
  g.set(18, 15, eye);
  g.set(16, 18, P.white);
  g.set(17, 18, P.white);
  return finish(g, 0.8);
}

function gargoyle(f: number): Grid {
  const g = new Grid(32, 32);
  const st = "#9a96a6";
  const wing = "#6d5f86";
  const w = f ? 1 : 0;
  g.tri([[12, 14], [1, 4 + w * 3], [6, 21]], wing);
  g.tri([[20, 14], [31, 4 + w * 3], [26, 21]], wing);
  g.ell(16, 20, 6, 6, st);
  g.rect(11, 25, 4, 4, shade(st, 0.8));
  g.rect(18, 25, 4, 4, shade(st, 0.8));
  g.ell(17, 11, 5, 4.5, st);
  g.tri([[13, 8], [15, 7], [12, 2]], P.bone);
  g.tri([[19, 7], [21, 8], [22, 2]], P.bone);
  g.rect(17, 10, 2, 1, "#ff7a4a");
  g.rect(20, 10, 2, 1, "#ff7a4a");
  g.line(10, 25, 5, 28, st);
  g.tri([[4, 27], [6, 29], [3, 30]], st);
  return finish(g, 0.8);
}

function quadruped(body: string, f: number, kind: "wolf" | "lion" | "griffin"): Grid {
  const g = new Grid(40, 40);
  const d = shade(body, 0.78);
  const s = f ? 1 : 0;
  // 다리
  g.rect(10, 27, 3, 10 - s, d);
  g.rect(15, 28, 3, 9 + s, body);
  g.rect(25, 27, 3, 10 + s - 1, d);
  g.rect(29, 28, 3, 9 - s, body);
  // 몸
  g.ell(20, 24, 12, 6.5, body);
  // 꼬리
  if (kind === "wolf") g.tri([[8, 21], [1, 14], [4, 26]], body);
  else if (kind === "lion") {
    g.line(8, 22, 3, 14, body);
    g.ell(3, 13, 2, 2, d);
  } else g.tri([[8, 22], [2, 20], [3, 28]], d);
  // 머리
  if (kind === "wolf") {
    g.ell(31, 16, 6, 5.5, body);
    g.rect(33, 17, 6, 4, body);
    g.tri([[27, 12], [30, 11], [27, 5]], body);
    g.tri([[31, 11], [34, 12], [33, 5]], body);
    g.set(38, 17, P.ink);
    g.rect(33, 15, 2, 1, "#6ec8ff");
    g.rect(34, 21, 4, 1, d);
    // 털 결
    for (const x of [15, 19, 23]) g.set(x, 20, shade(body, 0.9));
  } else if (kind === "lion") {
    g.ell(31, 17, 7, 7, P.goldD);
    g.ell(32, 17, 4.5, 4.5, body);
    g.rect(34, 18, 4, 3, body);
    g.set(33, 16, P.ink);
    g.tri([[27, 10], [29, 10], [25, 3]], P.bone);
    g.tri([[33, 9], [35, 10], [37, 3]], P.bone);
  } else {
    // 독수리 머리 + 날개
    g.tri([[14, 22], [24, 20], [6, 4 + s * 3]], P.white);
    g.tri([[18, 21], [26, 21], [14, 6 + s * 3]], shade(P.white, 0.9));
    g.ell(31, 15, 5, 5, P.white);
    g.tri([[35, 14], [39, 17], [35, 18]], P.gold);
    g.set(33, 14, P.ink);
  }
  return finish(g, 0.8);
}

function dragon(body: string, belly: string, f: number, fire = false): Grid {
  const g = new Grid(40, 40);
  const d = shade(body, 0.72);
  const s = f ? 2 : 0;
  // 날개 (뒤)
  g.tri([[17, 18], [3, 2 + s], [8, 24]], d);
  g.tri([[19, 18], [11, 1 + s], [15, 22]], body);
  for (const x of [6, 9, 12]) g.line(17, 18, x, 4 + s, shade(body, 0.6));
  // 꼬리
  g.thick(12, 30, 4, 34, 1.2, body);
  g.tri([[3, 32], [1, 37], [6, 35]], fire ? P.fire : d);
  // 다리
  g.rect(14, 31, 4, 6, d);
  g.rect(23, 31, 4, 6, body);
  // 몸
  g.ell(20, 27, 8, 7, body);
  g.ell(22, 29, 4, 4.5, belly);
  // 목 · 머리
  g.thick(24, 22, 28, 14, 2.4, body);
  g.ell(30, 12, 5, 4, body);
  g.rect(31, 13, 7, 3, body);
  g.tri([[27, 9], [29, 9], [25, 3]], P.bone);
  g.tri([[30, 9], [32, 9], [32, 3]], P.bone);
  g.rect(31, 10, 2, 1, fire ? P.fireH : P.gold);
  g.set(37, 13, P.ink);
  if (fire) {
    g.tri([[13, 22], [9, 10 + s], [17, 18]], P.fire);
    g.set(12, 15, P.fireH);
  }
  return finish(g, 0.78);
}

function worldtree(f: number): Grid {
  const g = new Grid(40, 40);
  const bark = "#3e3a3e";
  const leaf = "#2f4a3a";
  const s = f;
  g.ell(20, 12 + s, 15, 10, leaf);
  g.ell(10, 15 + s, 7, 6, shade(leaf, 0.85));
  g.ell(30, 15 + s, 7, 6, shade(leaf, 0.85));
  for (const [x, y] of [[8, 10], [15, 6], [24, 8], [31, 11], [19, 15], [12, 18], [28, 18]]) {
    g.ell(x, y + s, 1.6, 1.6, "#9a52d6");
    g.set(x - 1, y - 1 + s, "#d6a6ff");
  }
  g.rect(15, 18, 10, 18, bark);
  g.tri([[15, 34], [8, 38], [15, 30]], bark);
  g.tri([[25, 34], [32, 38], [25, 30]], bark);
  g.rect(17, 23, 2, 2, "#c86bff");
  g.rect(22, 23, 2, 2, "#c86bff");
  g.rect(18, 29, 5, 1, P.ink);
  g.line(16, 26, 14, 20, shade(bark, 1.3));
  return finish(g, 0.8);
}

function colossus(f: number): Grid {
  const g = new Grid(40, 40);
  const c = "#8ad8f0";
  const d = "#4a7fa8";
  const s = f;
  g.rect(12, 30, 6, 8, d);
  g.rect(23, 30, 6, 8, d);
  g.ell(20, 22 + s, 11, 9, c);
  g.rect(15, 6 + s, 11, 9, c);
  g.rect(18, 9 + s, 6, 3, "#1a2a44");
  g.rect(19, 10 + s, 2, 1, P.cyan);
  g.rect(22, 10 + s, 2, 1, P.cyan);
  g.rect(4, 16 + s, 6, 14, d);
  g.rect(31, 16 + s, 6, 14, d);
  g.ell(7, 31 + s, 3.5, 3, c);
  g.ell(34, 31 + s, 3.5, 3, c);
  g.ell(20, 23 + s, 4, 4, "#ffffff");
  g.ell(20, 23 + s, 2.5, 2.5, P.cyan);
  g.line(12, 16 + s, 16, 28 + s, "#c8f4ff");
  return finish(g, 0.78);
}

function cart(f: number): Grid {
  const g = new Grid(36, 32);
  // 끄는 사람(뒤)
  g.blit(humanoid({ body: "#7a5a3a", hair: "short", hairCol: "#5a3a22", head: "cap", headCol: P.redD }, f), -10, 0);
  g.rect(11, 15, 20, 8, P.wood);
  g.rect(11, 15, 20, 1, shade(P.wood, 1.3));
  g.rect(11, 19, 20, 1, P.woodD);
  g.ell(21, 13, 9, 4, P.gold);
  for (const [x, y] of [[15, 11], [20, 10], [25, 12], [18, 13]]) g.set(x, y, P.fireH);
  g.ell(15, 25, 4, 4, P.woodD);
  g.ell(27, 25, 4, 4, P.woodD);
  g.ell(15, 25, 1.5, 1.5, P.iron);
  g.ell(27, 25, 1.5, 1.5, P.iron);
  return finish(g, 0.8);
}

/* ------------------------------------------------------------------ */
/* 함정 (위에서 본 모양, 24 판, 가운데 = 0,0)                              */
/* ------------------------------------------------------------------ */
function turretBase(col: string): Grid {
  const g = new Grid(24, 24);
  for (let y = 0; y < 24; y++)
    for (let x = 0; x < 24; x++) {
      const dx = Math.abs(x + 0.5 - 12);
      const dy = Math.abs(y + 0.5 - 12);
      if (dx <= 10 && dy <= 10 && dx + dy <= 14) g.set(x, y, "#6b6560");
    }
  g.ell(12, 12, 6.5, 6.5, "#2c2724");
  g.ell(12, 12, 5, 5, col);
  g.ell(12, 12, 3.5, 3.5, "#2c2724");
  for (const [x, y] of [[4, 11], [19, 11], [11, 4], [11, 19]]) g.set(x, y, "#9a948c");
  return finish(g, 0.8);
}
function turretHead(kind: "arrow" | "flame"): Grid {
  const g = new Grid(24, 24);
  if (kind === "arrow") {
    for (let y = 4; y <= 19; y++) {
      const k = (y - 11.5) / 7.5;
      g.set(13 + Math.round(3 * (1 - k * k)), y, "#a0602a");
      g.set(14 + Math.round(3 * (1 - k * k)), y, "#7a4a22");
    }
    g.line(13, 4, 13, 19, "#e8e0d0");
    g.rect(8, 11, 12, 2, "#b07a2a");
    g.tri([[19, 10], [23, 12], [19, 13]], P.steel);
  } else {
    g.rect(9, 9, 11, 6, "#8a8480");
    g.rect(9, 9, 11, 1, "#bcb6b0");
    g.rect(19, 8, 3, 8, "#2c2724");
    g.ell(9, 12, 3, 3, P.red);
    g.set(22, 11, P.fire);
    g.set(22, 12, P.fireH);
  }
  return finish(g, 0.8);
}
function trapG(id: string, f: number): Grid {
  const g = new Grid(24, 24);
  switch (id) {
    case "mine":
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.line(12 + Math.cos(a) * 6, 12 + Math.sin(a) * 6, 12 + Math.cos(a) * 10, 12 + Math.sin(a) * 10, "#6a645e");
      }
      g.ell(12, 12, 7, 7, "#3a3532");
      g.ell(11, 11, 4, 4, "#55504a");
      g.ell(12, 12, 2, 2, f ? P.red : "#7a1d1d");
      if (f) g.set(11, 11, "#ffb0a0");
      break;
    case "spike-floor":
      g.rect(2, 2, 20, 20, "#4a4440");
      g.rect(2, 2, 20, 1, "#6a645e");
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
          const x = 6 + i * 6;
          const y = 6 + j * 6;
          g.tri([[x - 2, y + 2], [x + 2, y + 2], [x, y - 3]], "#d8d4cc");
          g.set(x + 1, y + 1, "#8a8480");
        }
      break;
    case "poison-gas":
      g.rect(6, 5, 12, 16, P.green);
      g.rect(6, 5, 12, 1, shade(P.green, 1.3));
      g.rect(6, 10, 12, 1, P.greenD);
      g.rect(6, 16, 12, 1, P.greenD);
      g.ell(12, 13, 2.5, 2, "#e8f8c8");
      g.set(11, 13, P.greenD);
      g.set(13, 13, P.greenD);
      g.rect(10, 2, 4, 3, "#a8a29e");
      if (f) {
        g.set(15, 1, P.poison);
        g.set(16, 0, P.poison);
      } else g.set(14, 1, P.poison);
      break;
    case "lightning-trap":
      g.ell(12, 12, 9.5, 9.5, "#3a3a42");
      for (const r of [4, 6, 8]) {
        g.ell(12, 12, r, r, "#c9962a");
        g.ell(12, 12, r - 0.9, r - 0.9, "#3a3a42");
      }
      g.tri([[13, 5], [8, 13], [12, 13]], f ? P.fireH : P.gold);
      g.tri([[12, 11], [16, 11], [11, 19]], f ? P.fireH : P.gold);
      break;
    case "crusher-wall":
      g.rect(3, 2, 14, 20, "#8a8480");
      g.rect(3, 2, 14, 1, "#b8b2ac");
      g.rect(3, 8, 14, 1, "#4a4440");
      g.rect(3, 15, 14, 1, "#4a4440");
      for (let i = 0; i < 4; i++) g.tri([[17, 3 + i * 5], [21, 5 + i * 5], [17, 7 + i * 5]], "#e8e4dc");
      g.rect(6, 11, 6, 2, P.fire);
      g.tri([[12, 9], [15, 12], [12, 14]], P.fire);
      break;
    case "fire-tripwire":
      g.ell(12, 12, 4, 4, "#3a2418");
      g.ell(12, 12, 2, 2, f ? P.fireH : P.fire);
      break;
    default:
      g.ell(12, 12, 6, 6, "#6b6560");
  }
  return finish(g, 0.8);
}

/* ------------------------------------------------------------------ */
/* 정의표                                                               */
/* ------------------------------------------------------------------ */
interface Def {
  build: (f: number) => Grid;
  frames?: number;
  kind?: "char" | "trap";
  fly?: boolean;
  aura?: string;
}

const H = (h: Hum) => (f: number) => humanoid(h, f);
const DEFS: Record<string, Def> = {
  /* 몬스터 (우리 편) */
  "mud-golem": { build: (f) => golem("#9a6a3a", P.gold, "mud", f) },
  "stone-golem": { build: (f) => golem("#8e8a90", P.cyan, "stone", f) },
  "iron-golem": { build: (f) => golem("#4a505c", P.fire, "iron", f) },
  "arcane-colossus": { build: colossus },
  goblin: { build: H({ skin: "#86c24a", ears: "goblin", hair: "none", body: P.leather, legs: "#4a3424", weapon: "sword", belt: P.woodD }) },
  hobgoblin: { build: H({ skin: "#e0843a", ears: "goblin", hair: "none", head: "helmet", headCol: "#6a5a4a", body: "#5a4a3a", armor: true, weapon: "club", big: true }) },
  troll: { build: H({ skin: "#6aa040", ears: "big", hair: "none", body: "#6a4a2a", legs: "#4a3420", tusks: true, weapon: "club", big: true }) },
  skeleton: { build: H({ head: "skull", hair: "none", body: P.boneD, ribs: true, legs: P.bone, boots: P.boneD, weapon: "sword", shield: P.wood, emblem: P.woodD }) },
  "skeleton-mage": { build: H({ head: "skull", hair: "none", body: P.blue, robe: true, trim: P.gold, weapon: "staff", orb: P.cyan, eye: P.cyan }) },
  lich: { build: H({ head: "skull", hair: "none", body: P.purple, robe: true, trim: P.gold, cape: P.purpleD, weapon: "staff", orb: P.poison, eye: P.poison }), aura: "#9be04a" },
  spider: { build: (f) => spider("#2a2228", "#e8762a", P.red, f) },
  "venom-spider": { build: (f) => spider("#2e6a2a", P.poison, "#f0ff80", f) },
  "giant-spider": { build: (f) => spider("#1a161c", P.red, P.red, f) },
  bat: { build: (f) => bat("#8a5a3a", "#6a4228", P.ink, f), fly: true },
  "vampire-bat": { build: (f) => bat("#b8323a", "#8a1a28", P.fireH, f), fly: true },
  gargoyle: { build: gargoyle, fly: true },
  dullahan: { build: H({ headless: P.magic, body: "#5a5470", trim: P.purple, armor: true, cape: P.purpleD, legs: "#3e3a50", boots: "#2e2a3a", weapon: "flamesword", wCol: P.magic, shield: "#3a3046", emblem: P.fire }) },
  vampire: { build: H({ skin: P.pale, hair: "slick", hairCol: P.black, body: P.black, trim: P.red, cape: P.redD, eye: P.red, weapon: "none" }) },
  balrog: { build: (f) => dragon("#c8442a", P.fire, f, true), fly: true },
  fenrir: { build: (f) => quadruped("#eef0f4", f, "wolf") },
  chimera: { build: (f) => quadruped("#d8b06a", f, "lion") },
  "corrupted-worldtree": { build: worldtree },
  dragon: { build: (f) => dragon("#c83030", P.fireH, f), fly: true },
  /* 모험가 (적) */
  recruit: { build: H({ hair: "short", hairCol: "#7a4a2a", body: "#a08060", legs: "#6a5440", weapon: "spear", belt: P.leather }) },
  thief: { build: H({ hair: "none", head: "hood", headCol: P.black, body: P.black, legs: "#3a3040", weapon: "dagger", cape: "#3a3040", belt: P.redD }) },
  hunter: { build: H({ hair: "spiky", hairCol: "#5a3a22", head: "bandana", headCol: P.red, body: "#7a6a4a", legs: "#5a4a34", weapon: "bow", belt: P.leather }) },
  "treasure-cart": { build: cart },
  shieldbearer: { build: H({ hair: "none", head: "helmet", body: P.steelD, armor: true, weapon: "sword", shield: "#b8602a", emblem: P.gold }) },
  griffin: { build: (f) => quadruped("#e8d8b0", f, "griffin"), fly: true },
  sapper: { build: H({ hair: "short", hairCol: "#6a4a2a", head: "goggles", beard: "#c8822a", body: "#8a5a3a", legs: "#5a4030", weapon: "bomb", belt: P.leather }) },
  berserker: { build: H({ hair: "short", hairCol: "#c84a2a", head: "horned", headCol: P.steelD, beard: "#c84a2a", body: "#7a4a2a", legs: "#4a3424", weapon: "axe", big: true, belt: P.woodD }) },
  priest: { build: H({ hair: "short", hairCol: "#e8d8a0", body: P.white, robe: true, trim: P.gold, weapon: "staff", orb: P.gold }) },
  knight: { build: H({ hair: "none", head: "helmet", body: P.steel, armor: true, weapon: "sword", shield: P.white, emblem: P.red, legs: P.steelD, boots: P.iron }) },
  archer: { build: H({ hair: "long", hairCol: "#e8c060", ears: "elf", head: "hood", headCol: P.green, body: P.green, legs: "#5a4a30", weapon: "bow", belt: P.leather }) },
  ranger: { build: H({ hair: "short", hairCol: "#c87a3a", head: "hood", headCol: P.greenD, body: P.greenD, cape: "#3a5a2a", weapon: "bow", wCol: "#7a2a2a", belt: P.leather }) },
  mage: { build: H({ hair: "short", hairCol: "#7a5030", head: "wizard", headCol: P.blue, body: P.blue, robe: true, trim: P.gold, weapon: "staff", orb: P.cyan }) },
  archmage: { build: H({ hair: "long", hairCol: P.white, head: "wizard", headCol: P.purple, beard: P.white, body: P.purple, robe: true, trim: P.gold, weapon: "staff", orb: P.magic }) },
  healer: { build: H({ hair: "long", hairCol: "#f0e0b0", head: "hood", headCol: P.white, body: P.white, robe: true, trim: P.green, weapon: "staff", orb: P.poison }) },
  saint: { build: H({ hair: "short", hairCol: "#f0d890", head: "halo", body: P.white, robe: true, trim: P.gold, weapon: "book", wCol: P.gold }) },
  paladin: { build: H({ hair: "none", head: "horned", headCol: P.gold, body: P.gold, armor: true, cape: P.redD, weapon: "hammer", wCol: P.steel, shield: P.red, emblem: P.gold, legs: P.goldD, boots: P.goldD }) },
  /* 챕터 보스 */
  "boss-grom": { build: H({ hair: "short", hairCol: "#d84a2a", head: "horned", headCol: P.steel, beard: "#d84a2a", body: "#6a3a2a", armor: true, cape: P.redD, legs: "#3a2a22", weapon: "axe", big: true, belt: P.gold }), aura: "#ef4444" },
  "boss-sylva": { build: H({ hair: "long", hairCol: "#f0d060", ears: "elf", head: "circlet", headCol: P.green, body: P.green, cape: P.greenD, legs: "#3a5a2a", weapon: "bow", wCol: P.gold, belt: P.gold }), aura: "#4ade80" },
  "boss-orvin": { build: H({ hair: "long", hairCol: P.white, head: "wizard", headCol: P.purpleD, trim: P.gold, beard: P.white, body: P.purple, robe: true, weapon: "staff", orb: P.magic }), aura: "#a855f7" },
  "boss-elia": { build: H({ hair: "long", hairCol: "#f8e8b0", head: "mitre", body: P.white, robe: true, trim: P.gold, weapon: "staff", orb: P.gold }), aura: "#facc15" },
  "boss-leon": { build: H({ hair: "short", hairCol: "#f0c040", head: "crown", body: P.gold, armor: true, cape: P.red, legs: P.goldD, boots: P.goldD, weapon: "greatsword", shield: P.steel, emblem: P.red }), aura: "#e2e8f0" },
  /* 함정 */
  mine: { build: (f) => trapG("mine", f), kind: "trap" },
  "spike-floor": { build: (f) => trapG("spike-floor", f), kind: "trap", frames: 1 },
  "poison-gas": { build: (f) => trapG("poison-gas", f), kind: "trap" },
  "lightning-trap": { build: (f) => trapG("lightning-trap", f), kind: "trap" },
  "crusher-wall": { build: (f) => trapG("crusher-wall", f), kind: "trap", frames: 1 },
  "fire-tripwire": { build: (f) => trapG("fire-tripwire", f), kind: "trap" },
  "arrow-turret": { build: () => turretBase(P.gold), kind: "trap", frames: 1 },
  "flame-turret": { build: () => turretBase(P.fire), kind: "trap", frames: 1 },
};

export const PIXEL_IDS = Object.keys(DEFS);

/* ------------------------------------------------------------------ */
/* 캐시 · 그리기                                                          */
/* ------------------------------------------------------------------ */
const cache = new Map<string, HTMLCanvasElement>();
function frameCanvas(id: string, f: number): HTMLCanvasElement | null {
  const def = DEFS[id];
  if (!def) return null;
  const key = id + "#" + f;
  let c = cache.get(key);
  if (!c) {
    c = def.build(f).canvas();
    cache.set(key, c);
  }
  return c;
}
const headCache = new Map<string, HTMLCanvasElement>();
function turretHeadCanvas(kind: "arrow" | "flame", dir: number): HTMLCanvasElement {
  const key = kind + dir;
  let c = headCache.get(key);
  if (!c) {
    const base = turretHead(kind);
    c = (dir === 0 ? base : base.rotated((dir / 16) * Math.PI * 2, 12, 12)).canvas();
    headCache.set(key, c);
  }
  return c;
}
const recolorCache = new Map<string, HTMLCanvasElement>();
function recolored(src: HTMLCanvasElement, key: string, col: string): HTMLCanvasElement {
  const k = key + "@" + col;
  let c = recolorCache.get(k);
  if (!c) {
    c = document.createElement("canvas");
    c.width = src.width;
    c.height = src.height;
    const x = c.getContext("2d")!;
    x.drawImage(src, 0, 0);
    x.globalCompositeOperation = "color";
    x.globalAlpha = 0.9;
    x.fillStyle = col;
    x.fillRect(0, 0, c.width, c.height);
    x.globalAlpha = 1;
    x.globalCompositeOperation = "destination-in";
    x.drawImage(src, 0, 0);
    recolorCache.set(k, c);
  }
  return c;
}
const auraCache = new Map<string, HTMLCanvasElement>();
function auraCanvas(col: string): HTMLCanvasElement {
  let c = auraCache.get(col);
  if (!c) {
    const g = new Grid(40, 14);
    for (let y = 0; y < 14; y++)
      for (let x = 0; x < 40; x++) {
        const dx = (x + 0.5 - 20) / 19;
        const dy = (y + 0.5 - 7) / 6.5;
        const d = dx * dx + dy * dy;
        if (d <= 1 && d >= 0.55) g.set(x, y, (x + y) % 2 ? col : mix(col, "#ffffff", 0.35));
        else if (d < 0.55 && (x + y * 2) % 4 === 0) g.set(x, y, col + "88");
      }
    c = g.canvas();
    auraCache.set(col, c);
  }
  return c;
}

/* ---------- 0x72 DungeonTileset II 그림(있으면 우선) ---------- */
const c72 = new Map<string, HTMLCanvasElement>();
const PAD = 10;
function canvas72(id: string, f: number): HTMLCanvasElement | null {
  const m = MAP72[id];
  const im = atlasImage();
  if (!m || !im) return null;
  const key = id + "#" + f;
  let c = c72.get(key);
  if (c) return c;
  const n = frameName(m, f);
  if (!n) return null;
  const [x, y, w, h] = TILE[n];
  const trap = DEFS[id]?.kind === "trap";
  c = document.createElement("canvas");
  c.width = trap ? w : w + PAD * 2;
  c.height = trap ? h : h + PAD;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  const ox = trap ? 0 : PAD, oy = trap ? 0 : PAD;
  g.drawImage(im, x, y, w, h, ox, oy, w, h);
  if (m.hue) {
    // 몸 색 바꾸기: 밝기는 두고 색만(color 합성) → 원래 그림 모양으로 잘라 냄
    const b = document.createElement("canvas");
    b.width = c.width; b.height = c.height;
    const bg = b.getContext("2d")!;
    bg.drawImage(c, 0, 0);
    bg.globalCompositeOperation = "color";
    bg.globalAlpha = 0.8;
    bg.fillStyle = m.hue;
    bg.fillRect(0, 0, b.width, b.height);
    bg.globalAlpha = 1;
    bg.globalCompositeOperation = "destination-in";
    bg.drawImage(c, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(b, 0, 0);
  }
  if (m.w && TILE[m.w]) {
    // 손에 든 무기: 손 = 몸 오른쪽 아래, 손잡이(아래 1/4)를 손에 맞춤. 활·폭탄은 세운 채로
    const [wx, wy, ww, wh] = TILE[m.w];
    const upright = /bow|bomb/.test(m.w);
    const hx = ox + w * 0.9, hy = oy + h - (h > 20 ? 7 : 4);
    g.save();
    g.translate(Math.round(hx), Math.round(hy));
    if (!upright) g.rotate(0.38);
    g.drawImage(im, wx, wy, ww, wh, -Math.round(ww / 2), upright ? -Math.round(wh / 2) : -Math.round(wh * 0.78), ww, wh);
    g.restore();
  }
  c72.set(key, c);
  return c;
}

/** 이 id 의 도트 그림이 있는가 */
export function hasPixel(id: string): boolean {
  return id in DEFS;
}

export interface PixelOpts {
  t: number;
  flip?: boolean;
  aim?: number;
  baseRotation?: number;
  hidden?: boolean;
  still?: boolean;
}

/**
 * 단위 공간(반지름 r 배 확대 전)이 아니라 호출한 쪽 변환 그대로 그린다: 원점 = 개체 중심, 크기 r.
 * flash = 흰 번쩍임(0..1), tint = 위에 덮는 색(rgba), recolor = 외형 색.
 */
export function drawPixelSprite(ctx: C, id: string, r: number, o: PixelOpts, flash = 0, tint?: string, recolor?: string): boolean {
  const def = DEFS[id];
  if (!def) return false;
  if (MAP72[id] && atlasReady()) {
    const m = MAP72[id];
    const f72 = o.still ? 0 : Math.floor(o.t * (m.run ? 8 : 6)) % 4;
    let cv72 = canvas72(id, f72);
    if (cv72) {
      if (recolor) cv72 = recolored(cv72, "72" + id + "#" + f72, recolor);
      const m2 = ctx.getTransform();
      const scr2 = Math.hypot(m2.a, m2.b);
      ctx.save();
      if (def.kind === "trap") {
        ctx.imageSmoothingEnabled = (2.1 * r) / 16 * scr2 < 1;
        ctx.drawImage(cv72, -1.05 * r, -1.05 * r, 2.1 * r, 2.1 * r);
        if (flash > 0 || tint) overlay(ctx, cv72, -1.05 * r, -1.05 * r, 2.1 * r, 2.1 * r, flash, tint);
        ctx.restore();
        return true;
      }
      const ps = r * (m.s ?? 1) * (cv72.height - PAD >= 30 ? 0.075 : 0.09);   // 큰 판(32px 괴물)은 작게
      const w = cv72.width * ps, h = cv72.height * ps, foot = 0.95 * r + ps;
      const bob = def.fly && !o.still ? Math.round(Math.sin(o.t * 5) * 1.5) * ps : 0;
      ctx.imageSmoothingEnabled = ps * scr2 < 1;
      if (def.aura && !o.still) {
        const ac = auraCanvas(def.aura);
        const k = 0.08 * r;
        ctx.globalAlpha *= 0.55 + Math.sin(o.t * 3) * 0.15;
        ctx.drawImage(ac, -20 * k * 1.1, foot - 9 * k, 40 * k * 1.1, 14 * k);
        ctx.globalAlpha /= 0.55 + Math.sin(o.t * 3) * 0.15;
      }
      if (o.flip) ctx.scale(-1, 1);
      ctx.drawImage(cv72, -w / 2, foot - h + bob, w, h);
      if (flash > 0 || tint) overlay(ctx, cv72, -w / 2, foot - h + bob, w, h, flash, tint);
      ctx.restore();
      return true;
    }
  }
  const nf = def.frames ?? 2;
  const f = o.still || nf < 2 ? 0 : Math.floor(o.t * (def.fly ? 7 : 3.2)) % nf;
  let cv = frameCanvas(id, f)!;
  if (recolor) cv = recolored(cv, id + "#" + f, recolor);
  const m = ctx.getTransform();
  const scr = Math.hypot(m.a, m.b);
  ctx.save();
  if (def.kind === "trap") {
    // 위에서 본 판: 24칸이 지름 ≈ 2.1r
    const ps = (2.1 * r) / 24;
    ctx.imageSmoothingEnabled = ps * scr < 1;
    ctx.drawImage(cv, -12 * ps, -12 * ps, 24 * ps, 24 * ps);
    if ((id === "arrow-turret" || id === "flame-turret") && !o.still) {
      const a = (o.aim ?? -Math.PI / 2) - (o.baseRotation ?? 0);
      const dir = ((Math.round((a / (Math.PI * 2)) * 16) % 16) + 16) % 16;
      ctx.drawImage(turretHeadCanvas(id === "arrow-turret" ? "arrow" : "flame", dir), -12 * ps, -12 * ps, 24 * ps, 24 * ps);
    } else if (id === "arrow-turret" || id === "flame-turret") {
      ctx.drawImage(turretHeadCanvas(id === "arrow-turret" ? "arrow" : "flame", 0), -12 * ps, -12 * ps, 24 * ps, 24 * ps);
    }
    if (flash > 0 || tint) overlay(ctx, cv, -12 * ps, -12 * ps, 24 * ps, 24 * ps, flash, tint);
    ctx.restore();
    return true;
  }
  // 사람형 · 괴물: 판의 바닥 행(그림 발)이 y = +0.95r, 판 높이 2.15r 기준 픽셀 크기
  const ps = (0.08 * r * 32) / cv.height;
  const w = cv.width * ps;
  const h = cv.height * ps;
  const foot = 0.95 * r + 1.5 * ps;
  const bob = def.fly && !o.still ? Math.round(Math.sin(o.t * 5) * 1.5) * ps : 0;
  ctx.imageSmoothingEnabled = ps * scr < 1;
  if (def.aura && !o.still) {
    const ac = auraCanvas(def.aura);
    ctx.globalAlpha *= 0.55 + Math.sin(o.t * 3) * 0.15;
    ctx.drawImage(ac, -20 * ps * 1.1, foot - 9 * ps, 40 * ps * 1.1, 14 * ps);
    ctx.globalAlpha /= 0.55 + Math.sin(o.t * 3) * 0.15;
  }
  if (o.flip) ctx.scale(-1, 1);
  ctx.drawImage(cv, -w / 2, foot - h + bob, w, h);
  if (flash > 0 || tint) overlay(ctx, cv, -w / 2, foot - h + bob, w, h, flash, tint);
  ctx.restore();
  return true;
}

function overlay(ctx: C, cv: HTMLCanvasElement, x: number, y: number, w: number, h: number, flash: number, tint?: string) {
  if (flash > 0) {
    ctx.save();
    ctx.globalAlpha *= Math.min(1, flash);
    ctx.drawImage(silhouette(cv, "#fff4ec"), x, y, w, h);
    ctx.restore();
  }
  if (tint) {
    // tint = "rgba(r,g,b,a)" → 실루엣 색 + 알파
    const m = /rgba?\(([^)]+)\)/.exec(tint);
    let col = tint;
    let a = 1;
    if (m) {
      const p = m[1].split(",").map((s) => parseFloat(s));
      col = "#" + p.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
      a = p[3] ?? 1;
    }
    ctx.save();
    ctx.globalAlpha *= a;
    ctx.drawImage(silhouette(cv, col), x, y, w, h);
    ctx.restore();
  }
}

/** 시트 확인용: 모든 도트 그림을 한 장에 (개발 · 캡처) */
export function pixelSheet(scale = 3): HTMLCanvasElement {
  const ids = PIXEL_IDS;
  const cell = 44 * scale;
  const cols = 9;
  const c = document.createElement("canvas");
  c.width = cols * cell;
  c.height = Math.ceil(ids.length / cols) * cell;
  const x = c.getContext("2d")!;
  x.fillStyle = "#2b2a33";
  x.fillRect(0, 0, c.width, c.height);
  x.imageSmoothingEnabled = false;
  ids.forEach((id, i) => {
    const cv = canvas72(id, 0) ?? frameCanvas(id, 0)!;
    const cx = (i % cols) * cell;
    const cy = Math.floor(i / cols) * cell;
    x.drawImage(cv, cx + (cell - cv.width * scale) / 2, cy + 2 * scale, cv.width * scale, cv.height * scale);
    if (id.endsWith("turret")) x.drawImage(turretHeadCanvas(id === "arrow-turret" ? "arrow" : "flame", 0), cx + (cell - 24 * scale) / 2, cy + 2 * scale, 24 * scale, 24 * scale);
    x.fillStyle = "#fff";
    x.font = 9 * scale * 0.4 + 6 + "px sans-serif";
    x.fillText(id, cx + 4, cy + cell - 4);
  });
  return c;
}

// 캡처 도구용(tools/px/test): 그림 시트 함수를 창에 걸어 둠
if (typeof window !== "undefined") (window as unknown as { __pxSheet?: typeof pixelSheet }).__pxSheet = pixelSheet;
