/**
 * 5종 챕터 전용 맵 — 타일 없는 자유 배치용 연속 좌표 기하
 * 기준 문서: docs/SPEC_V2.md §3
 *
 * 좌표계: 가상 해상도 360 x 640 (y 아래 방향)
 * - 입구(스폰)는 화면 상단 y=0 에서 열려 있고, 코어는 하단(y ≤ 540)에 있다.
 * - y 540 ~ 640 은 하단 UI(배치 트레이/배속 버튼) 영역으로 비워 둔다.
 *
 * 맵은 "조각(piece)" 다각형의 합집합으로 정의한다.
 * - 통로 조각: 꺾인 중심선을 반경 r 로 둥글린 뒤 ±폭/2 오프셋 (곡률 반경 ≥ 폭/2 → 자기 교차 없음)
 * - 방 조각: 임의 다각형
 * 조각의 모든 변은 벽 후보이며(입구 변 제외), 다른 조각 내부에 들어간 부분은 잘려 나가
 * 최종 wallSegments 는 바닥 합집합의 경계가 된다.
 *
 * 모든 맵은 validateMap() 으로 최소 통로 폭 90px 를 수학적으로 검증한다.
 */

import type { ChapterId, MapDef, MapId, Polygon, SpawnPoint, Vec2, WallSegment } from "../types/game";
import { MIN_CORRIDOR_WIDTH, VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from "./balance";
import {
  add,
  closestPointOnSegment,
  corridorPolygon,
  distance,
  distanceToSegment,
  dot,
  filletPolyline,
  isSimplePolygon,
  leftNormal,
  lerp,
  normalize,
  pointInPolygon,
  raySegment,
  resamplePolyline,
  round1,
  scale,
  sub,
  vec,
} from "../lib/geometry";

/** 하단 UI 영역 시작 y — 맵 기하는 이 위에만 존재한다 */
export const MAP_BOTTOM_LIMIT = 540;

/* ------------------------------------------------------------------ */
/* 맵 빌더                                                              */
/* ------------------------------------------------------------------ */

interface FloorPiece {
  polygon: Polygon;
  /** 벽이 아닌(열린) 변 인덱스. 변 i = polygon[i] → polygon[i+1] */
  openEdges: Set<number>;
}

interface CorridorOptions {
  width: number;
  radius: number;
  /** 시작 변(첫 점 쪽 끝)을 입구로 열어 둔다 */
  openStart?: boolean;
  openEnd?: boolean;
}

function corridorPiece(control: Vec2[], opts: CorridorOptions): FloorPiece {
  const center = filletPolyline(control, opts.radius);
  const polygon = corridorPolygon(center, opts.width);
  const n = center.length;
  const openEdges = new Set<number>();
  // 끝 캡: left[n-1] → right[n-1] (= polygon[n-1] → polygon[n])
  if (opts.openEnd) openEdges.add(n - 1);
  // 시작 캡: right[0] → left[0] (= polygon[2n-1] → polygon[0])
  if (opts.openStart) openEdges.add(2 * n - 1);
  return { polygon, openEdges };
}

function roomPiece(polygon: Polygon): FloorPiece {
  return { polygon, openEdges: new Set() };
}

function insideAny(p: Vec2, polys: Polygon[]): boolean {
  return polys.some((poly) => pointInPolygon(p, poly));
}

/** 조각 다각형들의 합집합 경계를 벽 선분으로 추출 */
function extractWalls(pieces: FloorPiece[]): WallSegment[] {
  const walls: WallSegment[] = [];
  const SUB = 2; // 절단 해상도(px)
  pieces.forEach((piece, pi) => {
    const others = pieces.filter((_, j) => j !== pi).map((p) => p.polygon);
    const poly = piece.polygon;
    for (let i = 0; i < poly.length; i++) {
      if (piece.openEdges.has(i)) continue;
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const len = distance(a, b);
      if (len < 1e-6) continue;
      let normal = leftNormal(normalize(sub(b, a)));
      const mid = lerp(a, b, 0.5);
      if (!pointInPolygon(add(mid, scale(normal, 0.5)), poly)) normal = scale(normal, -1);

      const parts = Math.max(1, Math.ceil(len / SUB));
      let runStart: number | null = null;
      const flush = (endIdx: number) => {
        if (runStart === null) return;
        const pa = lerp(a, b, runStart / parts);
        const pb = lerp(a, b, endIdx / parts);
        if (distance(pa, pb) >= 0.5) {
          walls.push({
            id: "",
            a: round1(pa),
            b: round1(pb),
            normal: { x: Math.round(normal.x * 1e4) / 1e4, y: Math.round(normal.y * 1e4) / 1e4 },
            angle: Math.round(Math.atan2(normal.y, normal.x) * 1e4) / 1e4,
            length: Math.round(distance(pa, pb) * 10) / 10,
          });
        }
        runStart = null;
      };
      for (let k = 0; k < parts; k++) {
        const m = lerp(a, b, (k + 0.5) / parts);
        const covered = insideAny(m, others);
        if (!covered && runStart === null) runStart = k;
        if (covered) flush(k);
      }
      flush(parts);
    }
  });
  return walls.map((w, i) => ({ ...w, id: `w${i}` }));
}

interface MapSpec {
  id: MapId;
  chapter: ChapterId;
  name: string;
  description: string;
  pieces: FloorPiece[];
  /** 입구별 경로 제어점 (첫 점 = 스폰, 마지막 점 = 코어) */
  routes: { spawnId: string; control: Vec2[]; radius: number }[];
}

function buildMap(spec: MapSpec): MapDef {
  const spawnPoints: SpawnPoint[] = [];
  const waypoints: Record<string, Vec2[]> = {};
  for (const r of spec.routes) {
    const dense = filletPolyline(r.control, r.radius, 6);
    // 직선 구간은 24px 간격으로 재샘플, 원호는 6px 간격 유지
    waypoints[r.spawnId] = resamplePolyline(dense, 24).map(round1);
    spawnPoints.push({ id: r.spawnId, position: round1(r.control[0]) });
  }
  const last = spec.routes[0].control;
  return {
    id: spec.id,
    chapter: spec.chapter,
    name: spec.name,
    description: spec.description,
    floorPolygons: spec.pieces.map((p) => p.polygon.map(round1)),
    wallSegments: extractWalls(spec.pieces),
    spawnPoints,
    corePoint: round1(last[last.length - 1]),
    waypoints,
  };
}

const mirrorX = (p: Vec2): Vec2 => vec(VIRTUAL_WIDTH - p.x, p.y);

/* ------------------------------------------------------------------ */
/* Ch.1 S자 동굴                                                        */
/* ------------------------------------------------------------------ */

const S_CAVE_PATH = [vec(300, 0), vec(300, 108), vec(70, 108), vec(70, 258), vec(290, 258), vec(290, 400), vec(170, 400), vec(170, 535)];

const S_CAVE = buildMap({
  id: "s-cave",
  chapter: 1,
  name: "S자 동굴",
  description: "우상단 입구에서 세 번 꺾여 내려오는 구불구불한 외곽 동굴.",
  pieces: [corridorPiece(S_CAVE_PATH, { width: 100, radius: 60, openStart: true })],
  routes: [{ spawnId: "north", control: [vec(300, 12), ...S_CAVE_PATH.slice(1, -1), vec(170, 485)], radius: 60 }],
});

/* ------------------------------------------------------------------ */
/* Ch.2 좁은 협곡                                                        */
/* ------------------------------------------------------------------ */

const CANYON_PATH = [vec(180, 0), vec(180, 80), vec(110, 165), vec(250, 275), vec(110, 375), vec(180, 438), vec(180, 535)];

const NARROW_CANYON = buildMap({
  id: "narrow-canyon",
  chapter: 2,
  name: "좁은 협곡",
  description: "폭 94px 의 지그재그 협곡. 좁은 길목이 길게 이어진다.",
  pieces: [corridorPiece(CANYON_PATH, { width: 94, radius: 54, openStart: true })],
  routes: [{ spawnId: "north", control: [vec(180, 12), ...CANYON_PATH.slice(1, -1), vec(180, 485)], radius: 54 }],
});

/* ------------------------------------------------------------------ */
/* Ch.3 Y자 갈림길 — 상단 2입구, 중앙 합류                                 */
/* ------------------------------------------------------------------ */

const Y_BRANCH_LEFT = [vec(60, 0), vec(60, 140), vec(180, 320)];
const Y_BRANCH_RIGHT = Y_BRANCH_LEFT.map(mirrorX);

const Y_FORK = buildMap({
  id: "y-fork",
  chapter: 3,
  name: "Y자 갈림길",
  description: "좌우 상단 두 입구에서 내려온 통로가 중앙에서 하나로 합류한다.",
  pieces: [
    corridorPiece(Y_BRANCH_LEFT, { width: 100, radius: 60, openStart: true }),
    corridorPiece(Y_BRANCH_RIGHT, { width: 100, radius: 60, openStart: true }),
    corridorPiece([vec(180, 270), vec(180, 535)], { width: 120, radius: 60 }),
  ],
  routes: [
    { spawnId: "north-west", control: [vec(60, 12), vec(60, 140), vec(180, 320), vec(180, 485)], radius: 60 },
    { spawnId: "north-east", control: [vec(300, 12), vec(300, 140), vec(180, 320), vec(180, 485)], radius: 60 },
  ],
});

/* ------------------------------------------------------------------ */
/* Ch.4 넓은 대전당                                                      */
/* ------------------------------------------------------------------ */

const GRAND_HALL = buildMap({
  id: "grand-hall",
  chapter: 4,
  name: "넓은 대전당",
  description: "좁은 회랑을 지나면 폭 312px 의 팔각 대전당이 펼쳐진다.",
  pieces: [
    corridorPiece([vec(180, 0), vec(180, 150)], { width: 110, radius: 60, openStart: true }),
    roomPiece([
      vec(64, 130),
      vec(296, 130),
      vec(336, 170),
      vec(336, 410),
      vec(296, 450),
      vec(64, 450),
      vec(24, 410),
      vec(24, 170),
    ]),
    corridorPiece([vec(180, 440), vec(180, 535)], { width: 110, radius: 60 }),
  ],
  routes: [{ spawnId: "north", control: [vec(180, 12), vec(180, 485)], radius: 60 }],
});

/* ------------------------------------------------------------------ */
/* Ch.5 쌍둥이 통로 — 좌우 2통로, 코어 직전 합류                            */
/* ------------------------------------------------------------------ */

const TWIN_LEFT = [vec(75, 0), vec(75, 360), vec(180, 460)];
const TWIN_RIGHT = TWIN_LEFT.map(mirrorX);

const TWIN_PASSAGE = buildMap({
  id: "twin-passage",
  chapter: 5,
  name: "쌍둥이 통로",
  description: "두꺼운 암벽으로 갈라진 좌우 두 통로가 코어 바로 앞에서 합류한다.",
  pieces: [
    corridorPiece(TWIN_LEFT, { width: 100, radius: 60, openStart: true }),
    corridorPiece(TWIN_RIGHT, { width: 100, radius: 60, openStart: true }),
    corridorPiece([vec(180, 410), vec(180, 535)], { width: 120, radius: 60 }),
  ],
  routes: [
    { spawnId: "west", control: [vec(75, 12), vec(75, 360), vec(180, 460), vec(180, 485)], radius: 40 },
    { spawnId: "east", control: [vec(285, 12), vec(285, 360), vec(180, 460), vec(180, 485)], radius: 40 },
  ],
});

/* ------------------------------------------------------------------ */
/* 내보내기                                                             */
/* ------------------------------------------------------------------ */

export const MAPS: Record<MapId, MapDef> = {
  "s-cave": S_CAVE,
  "narrow-canyon": NARROW_CANYON,
  "y-fork": Y_FORK,
  "grand-hall": GRAND_HALL,
  "twin-passage": TWIN_PASSAGE,
};

export const MAP_IDS = Object.keys(MAPS) as MapId[];

export function mapForChapter(chapter: ChapterId): MapDef {
  const map = Object.values(MAPS).find((m) => m.chapter === chapter);
  if (!map) throw new Error(`No map for chapter ${chapter}`);
  return map;
}

/* ------------------------------------------------------------------ */
/* 공용 질의                                                            */
/* ------------------------------------------------------------------ */

export function isOnFloor(map: MapDef, p: Vec2): boolean {
  return insideAny(p, map.floorPolygons);
}

/** 가장 가까운 벽면 위의 점과 해당 벽 (WALL 스냅용) */
export function nearestWall(map: MapDef, p: Vec2): { wall: WallSegment; point: Vec2; distance: number } {
  let best: { wall: WallSegment; point: Vec2; distance: number } | null = null;
  for (const wall of map.wallSegments) {
    const point = closestPointOnSegment(p, wall.a, wall.b);
    const d = distance(p, point);
    if (!best || d < best.distance) best = { wall, point, distance: d };
  }
  return best!;
}

/** 광선이 처음 닿는 벽 (WALL_SPAN 반대편 연결용). 열린 입구로 빠지면 null */
export function raycastWalls(
  map: MapDef,
  origin: Vec2,
  dir: Vec2,
  ignoreWallId?: string,
  minT = 0.5,
): { wall: WallSegment; point: Vec2; distance: number } | null {
  const d = normalize(dir);
  let best: { wall: WallSegment; point: Vec2; distance: number } | null = null;
  for (const wall of map.wallSegments) {
    if (wall.id === ignoreWallId) continue;
    const t = raySegment(origin, d, wall.a, wall.b);
    if (t === null || t < minT) continue;
    if (!best || t < best.distance) best = { wall, point: add(origin, scale(d, t)), distance: t };
  }
  return best;
}

/** 점에서 가장 가까운 벽까지의 거리 */
export function clearance(map: MapDef, p: Vec2): number {
  let min = Infinity;
  for (const w of map.wallSegments) min = Math.min(min, distanceToSegment(p, w.a, w.b));
  return min;
}

/* ------------------------------------------------------------------ */
/* 수학적 검증                                                          */
/* ------------------------------------------------------------------ */

export interface MapValidation {
  mapId: MapId;
  /** 모든 벽 샘플점에서 안쪽 법선 방향으로 쏜 광선이 반대편 벽에 닿기까지의 최소 거리 */
  minNormalRayWidth: number;
  /** 서로 마주 보는 벽 쌍 사이 최소 거리 */
  minOpposingWallGap: number;
  /** 모든 경로 위 점에서 최근접 벽까지 최소 거리 x 2 */
  minRouteBandWidth: number;
  errors: string[];
}

const EPS = 1e-6;

export function validateMap(map: MapDef): MapValidation {
  const errors: string[] = [];
  const walls = map.wallSegments;

  // 1) 다각형 단순성 & 화면 경계
  map.floorPolygons.forEach((poly, i) => {
    if (!isSimplePolygon(poly)) errors.push(`floorPolygons[${i}] self-intersects`);
    for (const p of poly) {
      if (p.x < -EPS || p.x > VIRTUAL_WIDTH + EPS || p.y < -EPS || p.y > Math.min(VIRTUAL_HEIGHT, MAP_BOTTOM_LIMIT) + EPS) {
        errors.push(`floorPolygons[${i}] vertex (${p.x},${p.y}) out of bounds`);
        break;
      }
    }
  });

  // 2) 벽 법선이 바닥 쪽을 향하는지
  for (const w of walls) {
    const mid = lerp(w.a, w.b, 0.5);
    if (!isOnFloor(map, add(mid, scale(w.normal, 1.5)))) errors.push(`${w.id}: normal does not point into floor`);
    if (isOnFloor(map, add(mid, scale(w.normal, -1.5)))) errors.push(`${w.id}: back side is floor (interior wall)`);
  }

  // 3) 법선 광선 폭: 벽 위 4px 간격 샘플에서 반대편 벽까지
  let minNormalRayWidth = Infinity;
  for (const w of walls) {
    const samples = Math.max(1, Math.floor(w.length / 4));
    for (let s = 0; s < samples; s++) {
      const p = lerp(w.a, w.b, (s + 0.5) / samples);
      const hit = raycastWalls(map, p, w.normal, w.id);
      if (hit) minNormalRayWidth = Math.min(minNormalRayWidth, hit.distance);
    }
  }

  // 4) 마주 보는 벽 쌍 최소 간격 (서로의 안쪽에 있고 법선이 대향하는 쌍만)
  let minOpposingWallGap = Infinity;
  for (const w of walls) {
    const samples = Math.max(1, Math.floor(w.length / 4));
    for (let s = 0; s < samples; s++) {
      const p = lerp(w.a, w.b, (s + 0.5) / samples);
      for (const q of walls) {
        if (q === w || dot(w.normal, q.normal) > -0.3) continue;
        const c = closestPointOnSegment(p, q.a, q.b);
        if (dot(sub(p, c), q.normal) <= EPS) continue;
        if (dot(sub(c, p), w.normal) <= EPS) continue;
        if (!isOnFloor(map, lerp(p, c, 0.5))) continue;
        minOpposingWallGap = Math.min(minOpposingWallGap, distance(p, c));
      }
    }
  }

  // 5) 경로 띠 폭: 경로 위 2px 간격 샘플의 최근접 벽 거리 x 2
  let minRouteBandWidth = Infinity;
  for (const sp of map.spawnPoints) {
    const route = map.waypoints[sp.id];
    if (!route || route.length < 2) {
      errors.push(`route for ${sp.id} missing`);
      continue;
    }
    if (distance(route[0], sp.position) > 1) errors.push(`route ${sp.id} does not start at spawn`);
    if (distance(route[route.length - 1], map.corePoint) > 1) errors.push(`route ${sp.id} does not end at core`);
    for (const p of resamplePolyline(route, 2)) {
      if (!isOnFloor(map, p)) errors.push(`route ${sp.id} leaves floor at (${p.x.toFixed(1)},${p.y.toFixed(1)})`);
      minRouteBandWidth = Math.min(minRouteBandWidth, clearance(map, p) * 2);
    }
  }
  if (!isOnFloor(map, map.corePoint)) errors.push("corePoint not on floor");

  for (const [label, v] of [
    ["normal-ray width", minNormalRayWidth],
    ["opposing wall gap", minOpposingWallGap],
    ["route band width", minRouteBandWidth],
  ] as const) {
    if (!(v >= MIN_CORRIDOR_WIDTH - EPS)) errors.push(`${label} ${v.toFixed(2)} < ${MIN_CORRIDOR_WIDTH}`);
  }

  return { mapId: map.id, minNormalRayWidth, minOpposingWallGap, minRouteBandWidth, errors };
}

export function validateAllMaps(): MapValidation[] {
  return MAP_IDS.map((id) => validateMap(MAPS[id]));
}
