/**
 * v4 거대 던전 맵 20종 — 경로 그래프 (타일 없음)
 * 기준 문서: docs/SPEC_V4.md §3
 *
 * - 노드(좌표)와 경로(입구 → … → 메인 코어 노드 목록)로 정의한다.
 * - 같은 두 노드를 잇는 구간은 모든 경로가 같은 곡선을 공유한다 (구간마다 시드로 정한 완만한 굽이).
 * - 보조 코어는 노드에 놓인다. 그 노드를 지나는 경로의 적은 코어 앞에서 멈춰 포위한다.
 */

import type { ChapterId, Decor, Edge, MapDef, MapTheme, ResolvedMap, ResolvedRoute, Vec2 } from "../types/game";
import { distance, distanceToSegment } from "../lib/geometry";

export const PATH_WIDTH = 110;
export const SIDE_MAX = 170;
export const SIDE_MIN = 12;
export const CORE_RADIUS = 70;
export const SUBCORE_RADIUS = 56;
export const SPAWN_RADIUS = 60;

type N = Record<string, [number, number]>;

function def(
  id: string,
  name: string,
  chapter: ChapterId,
  theme: MapTheme,
  size: [number, number],
  nodes: N,
  routes: string[],
  subCores: string[],
): MapDef {
  const nodeMap: Record<string, Vec2> = {};
  for (const [k, [x, y]] of Object.entries(nodes)) nodeMap[k] = { x, y };
  const parsed = routes.map((r, i) => ({ id: `r${i + 1}`, nodes: r.split(" ") }));
  const spawns = [...new Set(parsed.map((r) => r.nodes[0]))];
  return {
    id,
    name,
    chapter,
    theme,
    width: size[0],
    height: size[1],
    pathWidth: PATH_WIDTH,
    nodes: nodeMap,
    routes: parsed,
    spawns,
    core: "core",
    subCores,
  };
}

const BIG: [number, number] = [2880, 1620];

export const MAPS: Record<string, MapDef> = {
  /* ---------------------------- Ch.1 이끼 동굴 ---------------------------- */
  "1-1": def(
    "1-1",
    "첫 굴길",
    1,
    "moss",
    [1600, 900],
    { s1: [0, 450], n1: [320, 450], n2: [450, 230], n3: [820, 210], n4: [960, 650], n5: [1280, 690], core: [1480, 450] },
    ["s1 n1 n2 n3 n4 n5 core"],
    [],
  ),
  "1-2": def(
    "1-2",
    "갈래 굴",
    1,
    "moss",
    [2200, 1240],
    { s1: [0, 620], a: [380, 620], J: [680, 620], u1: [920, 300], u2: [1380, 270], d1: [920, 950], d2: [1380, 980], m: [1700, 620], core: [2040, 620] },
    ["s1 a J u1 u2 m core", "s1 a J d1 d2 m core"],
    ["J"],
  ),
  "1-3": def(
    "1-3",
    "지하 호수",
    1,
    "moss",
    [2600, 1460],
    {
      s1: [0, 330],
      a1: [430, 330],
      k1: [800, 420],
      b1: [1250, 290],
      s2: [0, 1130],
      a2: [430, 1130],
      k2: [800, 1040],
      b2: [1250, 1130],
      x: [1120, 810],
      M: [1700, 730],
      c: [2100, 730],
      core: [2420, 730],
    },
    ["s1 a1 k1 b1 M c core", "s2 a2 k2 b2 M c core", "s1 a1 k1 x M c core", "s2 a2 k2 x M c core"],
    ["k1", "k2"],
  ),
  "1-4": def(
    "1-4",
    "용병왕의 길",
    1,
    "moss",
    BIG,
    {
      s1: [0, 300],
      a: [500, 300],
      b: [820, 700],
      c: [1300, 800],
      J: [1800, 900],
      d: [2220, 1220],
      core: [2620, 1260],
      s2: [1100, 0],
      e: [1100, 330],
      f: [1480, 520],
      g: [900, 1220],
      h: [1600, 1380],
    },
    ["s1 a b c J d core", "s1 a b g h d core", "s2 e f c J d core", "s2 e f J d core"],
    ["b", "J"],
  ),

  /* ---------------------------- Ch.2 붉은 협곡 ---------------------------- */
  "2-1": def(
    "2-1",
    "잔도",
    2,
    "canyon",
    BIG,
    {
      s1: [0, 400],
      a: [600, 400],
      K1: [1000, 480],
      b: [1500, 330],
      c: [2000, 580],
      M: [2320, 810],
      core: [2700, 810],
      s2: [0, 1250],
      d: [600, 1250],
      K2: [1000, 1150],
      e: [1500, 1300],
      f: [2000, 1060],
      x: [1260, 820],
    },
    ["s1 a K1 b c M core", "s2 d K2 e f M core", "s1 a K1 x e f M core", "s2 d K2 x b c M core"],
    ["K1", "K2"],
  ),
  "2-2": def(
    "2-2",
    "세 갈래 협곡",
    2,
    "canyon",
    BIG,
    {
      s1: [0, 810],
      a: [480, 810],
      J1: [880, 810],
      u: [1250, 370],
      u2: [1850, 400],
      m: [1500, 810],
      w: [1250, 1250],
      w2: [1850, 1220],
      J2: [2100, 810],
      core: [2720, 810],
      s2: [1850, 0],
    },
    ["s1 a J1 u u2 J2 core", "s1 a J1 m J2 core", "s1 a J1 w w2 J2 core", "s2 u2 J2 core"],
    ["J1", "J2"],
  ),
  "2-3": def(
    "2-3",
    "무너진 다리",
    2,
    "canyon",
    BIG,
    {
      s1: [0, 300],
      a: [500, 300],
      K1: [900, 800],
      s2: [0, 1320],
      b: [500, 1320],
      c: [1400, 820],
      K2: [1900, 720],
      d: [2300, 500],
      core: [2700, 500],
      s3: [1400, 1620],
      e: [1400, 1320],
      f: [1900, 1160],
      g: [1300, 330],
      h: [2000, 230],
    },
    ["s1 a K1 c K2 d core", "s2 b K1 c K2 d core", "s3 e f K2 d core", "s1 a K1 g h d core", "s2 b K1 g h d core"],
    ["K1", "K2"],
  ),
  "2-4": def(
    "2-4",
    "사냥터",
    2,
    "canyon",
    BIG,
    {
      s1: [0, 500],
      a: [500, 500],
      b: [700, 1000],
      K1: [1150, 1060],
      core: [1700, 860],
      s2: [1300, 0],
      c: [1300, 300],
      d: [1900, 300],
      K2: [2120, 620],
      s3: [2880, 1350],
      e: [2350, 1400],
      K3: [1950, 1300],
    },
    ["s1 a b K1 core", "s2 c d K2 core", "s3 e K3 core"],
    ["K1", "K2", "K3"],
  ),

  /* ---------------------------- Ch.3 수정 광산 ---------------------------- */
  "3-1": def(
    "3-1",
    "광차 선로",
    3,
    "crystal",
    BIG,
    {
      s1: [0, 300],
      a: [700, 300],
      K1: [1200, 420],
      b: [1700, 300],
      c: [2300, 480],
      d: [2420, 980],
      core: [2740, 1300],
      s2: [0, 1300],
      e: [600, 1300],
      f: [1100, 1100],
      K2: [1600, 1260],
      g: [2120, 1320],
      x: [1380, 800],
    },
    ["s1 a K1 b c d core", "s2 e f K2 g core", "s1 a K1 x K2 g core"],
    ["K1", "K2"],
  ),
  "3-2": def(
    "3-2",
    "수정 미궁",
    3,
    "crystal",
    BIG,
    {
      s1: [0, 810],
      a: [450, 810],
      J1: [900, 810],
      s2: [900, 0],
      b: [900, 350],
      s3: [900, 1620],
      c: [900, 1270],
      u: [1450, 480],
      w: [1450, 1140],
      K2: [2050, 810],
      core: [2740, 810],
    },
    ["s1 a J1 u K2 core", "s1 a J1 w K2 core", "s2 b J1 u K2 core", "s2 b J1 w K2 core", "s3 c J1 w K2 core", "s3 c J1 u K2 core"],
    ["J1", "K2"],
  ),
  "3-3": def(
    "3-3",
    "메아리 동굴",
    3,
    "crystal",
    BIG,
    {
      s1: [0, 400],
      a: [500, 400],
      K1: [900, 600],
      b: [1400, 700],
      M: [1900, 920],
      core: [2600, 1220],
      s2: [0, 1220],
      c: [500, 1220],
      K2: [1000, 1160],
      d: [1500, 1260],
      s3: [2880, 250],
      e: [2400, 250],
      K3: [1900, 360],
      f: [1700, 620],
      x: [1100, 920],
    },
    ["s1 a K1 b M core", "s2 c K2 d M core", "s3 e K3 f M core", "s1 a K1 x K2 d M core"],
    ["K1", "K2", "K3"],
  ),
  "3-4": def(
    "3-4",
    "현자의 탑",
    3,
    "crystal",
    BIG,
    {
      s1: [0, 810],
      W: [760, 810],
      s2: [1440, 0],
      N: [1440, 280],
      s3: [2880, 810],
      E: [2120, 810],
      S: [1440, 1340],
      core: [1440, 820],
    },
    ["s1 W S core", "s1 W N E S core", "s2 N W S core", "s2 N E S core", "s3 E S core", "s3 E N W S core"],
    ["W", "N", "E"],
  ),

  /* ---------------------------- Ch.4 무너진 성당 ---------------------------- */
  "4-1": def(
    "4-1",
    "열주 회랑",
    4,
    "cathedral",
    BIG,
    {
      s1: [0, 450],
      a: [800, 450],
      K1: [1300, 450],
      b: [1900, 450],
      M: [2300, 810],
      core: [2740, 810],
      s2: [0, 1170],
      c: [800, 1170],
      K2: [1300, 1170],
      d: [1900, 1170],
      x: [1050, 810],
    },
    ["s1 a K1 b M core", "s2 c K2 d M core", "s1 a x K2 d M core", "s2 c x K1 b M core"],
    ["K1", "K2"],
  ),
  "4-2": def(
    "4-2",
    "납골당",
    4,
    "cathedral",
    BIG,
    {
      s1: [0, 300],
      a: [600, 300],
      K1: [1100, 500],
      b: [1700, 380],
      c: [2200, 300],
      core: [2720, 300],
      s2: [0, 1320],
      d: [600, 1320],
      e: [1100, 1120],
      K2: [1600, 1000],
      f: [2100, 820],
      K3: [2320, 560],
      s3: [1440, 1620],
      g: [1480, 1330],
    },
    ["s1 a K1 b c core", "s2 d e K2 f K3 core", "s3 g K2 f K3 core", "s1 a K1 K2 f K3 core"],
    ["K1", "K2", "K3"],
  ),
  "4-3": def(
    "4-3",
    "종탑",
    4,
    "cathedral",
    BIG,
    {
      s1: [0, 300],
      a: [400, 300],
      b: [500, 880],
      K1: [900, 1000],
      P: [1440, 720],
      core: [1440, 200],
      s2: [0, 1400],
      c: [500, 1400],
      g: [1200, 1420],
      s3: [2880, 900],
      dd: [2420, 900],
      e: [2300, 1340],
      K2: [1800, 1300],
      f: [2300, 460],
      K3: [1900, 380],
    },
    ["s1 a b K1 P core", "s2 c K1 P core", "s3 dd e K2 P core", "s3 dd f K3 core", "s2 c g K2 P core"],
    ["K1", "K2", "K3"],
  ),
  "4-4": def(
    "4-4",
    "빛의 제단",
    4,
    "cathedral",
    BIG,
    {
      s1: [0, 200],
      a: [450, 300],
      K1: [880, 810],
      core: [1440, 810],
      s2: [0, 1420],
      b: [450, 1320],
      s3: [2880, 200],
      c: [2420, 300],
      K2: [1960, 500],
      s4: [2880, 1420],
      d: [2420, 1320],
      K3: [1960, 1120],
      e: [2240, 810],
      f: [1440, 230],
      g: [1440, 1390],
    },
    ["s1 a K1 core", "s2 b K1 core", "s3 c K2 core", "s4 d K3 core", "s3 c K2 e K3 core", "s4 d K3 e K2 core", "s1 a f K2 core", "s2 b g K3 core"],
    ["K1", "K2", "K3"],
  ),

  /* ---------------------------- Ch.5 용암 심연 ---------------------------- */
  "5-1": def(
    "5-1",
    "용암 강",
    5,
    "lava",
    BIG,
    {
      s1: [0, 300],
      a: [500, 300],
      K1: [1000, 450],
      b: [1620, 500],
      K3: [2220, 810],
      core: [2740, 810],
      s2: [0, 1300],
      c: [500, 1300],
      K2: [1000, 1150],
      d: [1600, 1120],
      s3: [1500, 0],
      e: [1500, 260],
      x: [1130, 800],
    },
    ["s1 a K1 b K3 core", "s2 c K2 d K3 core", "s3 e b K3 core", "s1 a K1 x K2 d K3 core", "s2 c K2 x K1 b K3 core"],
    ["K1", "K2", "K3"],
  ),
  "5-2": def(
    "5-2",
    "쌍둥이 화구",
    5,
    "lava",
    BIG,
    {
      s1: [0, 810],
      a: [500, 810],
      K1: [900, 810],
      u: [1400, 440],
      K2: [2000, 480],
      w: [1400, 1180],
      K3: [2000, 1140],
      M: [2360, 810],
      core: [2740, 810],
      s2: [2060, 0],
      v: [2060, 220],
      s3: [1700, 1620],
      y: [1720, 1380],
    },
    ["s1 a K1 u K2 M core", "s1 a K1 w K3 M core", "s2 v K2 M core", "s3 y K3 M core"],
    ["K1", "K2", "K3"],
  ),
  "5-3": def(
    "5-3",
    "심연 교차로",
    5,
    "lava",
    BIG,
    {
      s1: [0, 250],
      a: [600, 300],
      K1: [1000, 520],
      X: [1440, 720],
      b: [1440, 1120],
      core: [1440, 1470],
      s3: [2880, 250],
      c: [2280, 300],
      K3: [1880, 520],
      s2: [0, 1300],
      d: [600, 1300],
      e: [1000, 1120],
      s4: [2880, 1300],
      f: [2280, 1300],
      g: [1880, 1120],
      h: [1440, 280],
    },
    ["s1 a K1 X b core", "s3 c K3 X b core", "s2 d e b core", "s4 f g b core", "s1 a K1 h K3 X b core", "s3 c K3 h K1 X b core"],
    ["K1", "X", "K3"],
  ),
  "5-4": def(
    "5-4",
    "용사의 최후",
    5,
    "lava",
    BIG,
    {
      s1: [0, 250],
      a: [500, 250],
      K1: [1000, 450],
      b: [1600, 340],
      c: [2200, 450],
      core: [2660, 820],
      s2: [0, 810],
      dd: [500, 810],
      K2: [1100, 1020],
      s3: [0, 1370],
      e: [500, 1370],
      f: [1640, 1160],
      K3: [2120, 1100],
      s4: [1440, 1620],
      g: [1400, 1370],
      x: [1560, 760],
    },
    [
      "s1 a K1 b c core",
      "s2 dd K1 b c core",
      "s2 dd K2 f K3 core",
      "s3 e K2 f K3 core",
      "s4 g f K3 core",
      "s1 a K1 x K3 core",
      "s3 e K2 x c core",
    ],
    ["K1", "K2", "K3"],
  ),
};

export const MAP_IDS = Object.keys(MAPS);

/* ------------------------------------------------------------------ */
/* 해석: 굽은 구간 · 경로 · 장식                                          */
/* ------------------------------------------------------------------ */

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 두 노드 사이 완만한 곡선 (방향 a→b). 같은 구간은 어느 경로에서든 같은 곡선 */
function edgeCurve(map: MapDef, ka: string, kb: string): Vec2[] {
  const [k1, k2] = ka < kb ? [ka, kb] : [kb, ka];
  const p1 = map.nodes[k1];
  const p2 = map.nodes[k2];
  const len = distance(p1, p2);
  const rnd = mulberry32(hash(`${map.id}:${k1}-${k2}`));
  const bulge = (rnd() < 0.5 ? -1 : 1) * (0.05 + rnd() * 0.07) * len;
  const nx = -(p2.y - p1.y) / (len || 1);
  const ny = (p2.x - p1.x) / (len || 1);
  const steps = Math.max(2, Math.round(len / 70));
  const pts: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const s = Math.sin(Math.PI * t) * bulge;
    pts.push({ x: p1.x + (p2.x - p1.x) * t + nx * s, y: p1.y + (p2.y - p1.y) * t + ny * s });
  }
  // 맵 경계 안으로 (입구 끝점은 그대로)
  const m = 70;
  for (let i = 1; i < pts.length - 1; i++) {
    pts[i].x = Math.min(map.width - m, Math.max(m, pts[i].x));
    pts[i].y = Math.min(map.height - m, Math.max(m, pts[i].y));
  }
  return ka < kb ? pts : pts.slice().reverse();
}

const cache = new Map<string, ResolvedMap>();

export function resolveMap(id: string): ResolvedMap {
  const hit = cache.get(id);
  if (hit) return hit;
  const map = MAPS[id];
  if (!map) throw new Error(`unknown map ${id}`);

  const edgeKeys = new Set<string>();
  const edges: Edge[] = [];
  const routes: ResolvedRoute[] = map.routes.map((r) => {
    const points: Vec2[] = [];
    const nodeAt: Record<string, number> = {};
    for (let i = 0; i < r.nodes.length - 1; i++) {
      const ka = r.nodes[i];
      const kb = r.nodes[i + 1];
      const curve = edgeCurve(map, ka, kb);
      if (i === 0) {
        points.push(curve[0]);
        nodeAt[ka] = 0;
      }
      for (let j = 1; j < curve.length; j++) points.push(curve[j]);
      nodeAt[kb] = points.length - 1;
      const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      if (!edgeKeys.has(key)) {
        edgeKeys.add(key);
        for (let j = 0; j < curve.length - 1; j++) edges.push({ a: curve[j], b: curve[j + 1] });
      }
    }
    const cum = [0];
    for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + distance(points[i - 1], points[i]));
    const subCores = map.subCores.filter((k) => k in nodeAt).map((k) => ({ id: k, at: cum[nodeAt[k]] }));
    subCores.sort((x, y) => x.at - y.at);
    return { id: r.id, spawn: r.nodes[0], points, cum, length: cum[cum.length - 1], subCores };
  });

  const core = map.nodes[map.core];
  const subCores = map.subCores.map((k) => ({ id: k, pos: map.nodes[k] }));
  const spawns = map.spawns.map((k) => ({ id: k, pos: map.nodes[k] }));
  const decor = makeDecor(map, edges, core, subCores.map((s) => s.pos), spawns.map((s) => s.pos));
  const resolved: ResolvedMap = { def: map, routes, edges, core, subCores, spawns, decor };
  cache.set(id, resolved);
  return resolved;
}

export function distToPath(edges: Edge[], p: Vec2): number {
  let best = Infinity;
  for (const e of edges) {
    const d = distanceToSegment(p, e.a, e.b);
    if (d < best) best = d;
  }
  return best;
}

/** 길 위에서 가장 가까운 점 */
export function nearestPathPoint(edges: Edge[], p: Vec2): { point: Vec2; dist: number } {
  let best = Infinity;
  let point = p;
  for (const e of edges) {
    const abx = e.b.x - e.a.x;
    const aby = e.b.y - e.a.y;
    const l2 = abx * abx + aby * aby || 1;
    let t = ((p.x - e.a.x) * abx + (p.y - e.a.y) * aby) / l2;
    t = Math.max(0, Math.min(1, t));
    const q = { x: e.a.x + abx * t, y: e.a.y + aby * t };
    const d = distance(p, q);
    if (d < best) {
      best = d;
      point = q;
    }
  }
  return { point, dist: best };
}

const THEME_DECOR: Record<MapTheme, Decor["kind"][]> = {
  moss: ["rock", "rock", "mushroom", "mushroom", "bones", "pool", "torch"],
  canyon: ["rock", "rock", "rock", "bones", "torch", "pillar"],
  crystal: ["crystal", "crystal", "rock", "rock", "torch", "pool"],
  cathedral: ["pillar", "pillar", "rock", "bones", "torch"],
  lava: ["rock", "rock", "pool", "crystal", "bones", "torch"],
};

function makeDecor(map: MapDef, edges: Edge[], core: Vec2, subs: Vec2[], spawns: Vec2[]): Decor[] {
  const rnd = mulberry32(hash(`decor:${map.id}`));
  const kinds = THEME_DECOR[map.theme];
  const target = Math.round((map.width * map.height) / 26000);
  const out: Decor[] = [];
  const half = map.pathWidth / 2;
  for (let tries = 0; tries < target * 8 && out.length < target; tries++) {
    const kind = kinds[Math.floor(rnd() * kinds.length)];
    const r = kind === "pool" ? 30 + rnd() * 30 : kind === "pillar" ? 16 + rnd() * 6 : kind === "torch" ? 10 : 12 + rnd() * 22;
    const pos = { x: 20 + rnd() * (map.width - 40), y: 20 + rnd() * (map.height - 40) };
    const d = distToPath(edges, pos);
    // 길과 길옆 배치 띠(가까운 쪽)는 비워 둔다 — 장식은 배치를 막으므로 드문드문
    if (d < half + r + 14) continue;
    if (d < half + 110 && rnd() < 0.75) continue;
    if (distance(pos, core) < 160 || subs.some((s) => distance(pos, s) < 140) || spawns.some((s) => distance(pos, s) < 120)) continue;
    if (out.some((o) => distance(o.pos, pos) < o.r + r + 8)) continue;
    out.push({ kind, pos, r, seed: rnd() });
  }
  return out;
}

/** 맵 검증 — 서로 다른 구간이 노드가 아닌 곳에서 겹치거나 너무 가까우면 문제 목록 반환 */
export function validateMap(id: string): string[] {
  const map = MAPS[id];
  const problems: string[] = [];
  for (const r of map.routes) {
    for (const k of r.nodes) if (!map.nodes[k]) problems.push(`${r.id}: 없는 노드 ${k}`);
    if (r.nodes[r.nodes.length - 1] !== map.core) problems.push(`${r.id}: 코어로 끝나지 않음`);
  }
  if (problems.length) return problems;
  // 구간 목록 (노드 쌍)
  const pairs = new Map<string, [string, string]>();
  for (const r of map.routes)
    for (let i = 0; i < r.nodes.length - 1; i++) {
      const a = r.nodes[i];
      const b = r.nodes[i + 1];
      pairs.set(a < b ? `${a}|${b}` : `${b}|${a}`, a < b ? [a, b] : [b, a]);
    }
  const list = [...pairs.values()];
  const curves = list.map(([a, b]) => edgeCurve(map, a, b));
  const minGap = map.pathWidth + 20;
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const shared = list[i].filter((k) => list[j].includes(k));
      for (const p of curves[i]) {
        // 공유 노드 근처는 합류점이므로 제외
        if (shared.some((k) => distance(p, map.nodes[k]) < map.pathWidth * 2.2)) continue;
        let d = Infinity;
        for (let q = 0; q < curves[j].length - 1; q++) d = Math.min(d, distanceToSegment(p, curves[j][q], curves[j][q + 1]));
        if (d < minGap) {
          problems.push(`${list[i].join("-")} ↔ ${list[j].join("-")} 간격 ${Math.round(d)}`);
          break;
        }
      }
    }
  return problems;
}
