/**
 * 5종 챕터 전용 맵 — 타일 없는 자유 배치용 연속 좌표 기하
 * 기준 문서: docs/SPEC_V2.md §3
 *
 * 좌표계: 가로형 월드 MAP_WIDTH x MAP_HEIGHT (1000 x 400, y 아래 방향)
 * - 입구(스폰)는 왼쪽 x=0 에서 열려 있고, 코어는 오른쪽 끝에 있다.
 * - 챕터마다 4가지 구조: 1~3층(A) / 4~6층(B) / 7~9층(C) / 10층 보스(BOSS).
 *
 * 맵은 "조각(piece)" 다각형의 합집합으로 정의한다.
 * - 통로 조각: 꺾인 중심선을 반경 r 로 둥글린 뒤 ±폭/2 오프셋 (곡률 반경 ≥ 폭/2 → 자기 교차 없음)
 * - 방 조각: 임의 다각형
 * 조각의 모든 변은 벽 후보이며(입구 변 제외), 다른 조각 내부에 들어간 부분은 잘려 나가
 * 최종 wallSegments 는 바닥 합집합의 경계가 된다.
 *
 * 모든 맵은 validateMap() 으로 최소 통로 폭 90px 를 수학적으로 검증한다.
 */

import type { ChapterId, MapDef, MapId, MapVariant, Polygon, SpawnPoint, Vec2, WallSegment } from "../types/game";
import { MIN_CORRIDOR_WIDTH } from "./balance";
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

/** 가로형 월드 크기 — 모든 맵 기하는 이 안에만 존재한다 */
export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 400;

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
  variant: MapVariant;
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
    variant: spec.variant,
    width: MAP_WIDTH,
    height: MAP_HEIGHT,
    name: spec.name,
    description: spec.description,
    floorPolygons: spec.pieces.map((p) => p.polygon.map(round1)),
    wallSegments: extractWalls(spec.pieces),
    spawnPoints,
    corePoint: round1(last[last.length - 1]),
    waypoints,
  };
}

/* ------------------------------------------------------------------ */
/* 맵 정의 — 챕터마다 4가지 구조 (1~3층 / 4~6층 / 7~9층 / 10층 보스)          */
/* ------------------------------------------------------------------ */

/** 층 → 맵 구조 */
export function variantOfFloor(floor: number): MapVariant {
  if (floor >= 10) return "BOSS";
  if (floor >= 7) return "C";
  if (floor >= 4) return "B";
  return "A";
}

/** 팔각형 방 (모서리를 깎은 직사각형) */
function octagon(x0: number, y0: number, x1: number, y1: number, c: number): Polygon {
  return [vec(x0 + c, y0), vec(x1 - c, y0), vec(x1, y0 + c), vec(x1, y1 - c), vec(x1 - c, y1), vec(x0 + c, y1), vec(x0, y1 - c), vec(x0, y0 + c)];
}

/** 챕터 테마 이름 (챕터 탭 · 연출 카드) */
export const CHAPTER_NAMES: Record<ChapterId, string> = {
  1: "S자 동굴",
  2: "좁은 협곡",
  3: "Y자 갈림길",
  4: "넓은 대전당",
  5: "쌍둥이 통로",
};

const MAP_SPECS: MapSpec[] = [];
const add_ = (spec: MapSpec) => MAP_SPECS.push(spec);

/* ---------------------------- Ch.1 S자 동굴 ---------------------------- */
{
  // A: 세 번 꺾이는 S자 굴길
  const P = [vec(0, 90), vec(300, 90), vec(300, 310), vec(640, 310), vec(640, 90), vec(970, 90)];
  add_({
    id: "s-cave-a",
    chapter: 1,
    variant: "A",
    name: "외곽 굴길",
    description: "좌측 입구에서 세 번 꺾여 코어로 이어지는 S자 굴길.",
    pieces: [corridorPiece(P, { width: 100, radius: 60, openStart: true })],
    routes: [{ spawnId: "west", control: [vec(12, 90), ...P.slice(1, -1), vec(920, 90)], radius: 60 }],
  });
}
{
  // B: 위아래로 다섯 번 굽이치는 긴 굴길
  const P = [vec(0, 70), vec(200, 70), vec(200, 330), vec(420, 330), vec(420, 70), vec(640, 70), vec(640, 330), vec(970, 330)];
  add_({
    id: "s-cave-b",
    chapter: 1,
    variant: "B",
    name: "굽이 굴길",
    description: "위아래로 다섯 번 굽이치는 긴 굴길. 굽이마다 매복할 자리가 있다.",
    pieces: [corridorPiece(P, { width: 100, radius: 60, openStart: true })],
    routes: [{ spawnId: "west", control: [vec(12, 70), ...P.slice(1, -1), vec(920, 330)], radius: 60 }],
  });
}
{
  // C: 굴길 한가운데 넓은 지하 광장
  const P = [vec(0, 80), vec(250, 80), vec(250, 300), vec(730, 300), vec(730, 90), vec(970, 90)];
  add_({
    id: "s-cave-c",
    chapter: 1,
    variant: "C",
    name: "지하 광장",
    description: "S자 굴길 한가운데 넓은 지하 광장이 열려 있다. 광장에 진을 쳐라.",
    pieces: [corridorPiece(P, { width: 100, radius: 60, openStart: true }), roomPiece(octagon(350, 150, 630, 385, 50))],
    routes: [{ spawnId: "west", control: [vec(12, 80), ...P.slice(1, -1), vec(920, 90)], radius: 60 }],
  });
}
{
  // BOSS: 긴 S자 진입로 끝의 펜리르 소굴
  const P = [vec(0, 80), vec(360, 80), vec(360, 320), vec(720, 320)];
  add_({
    id: "s-cave-boss",
    chapter: 1,
    variant: "BOSS",
    name: "펜리르의 소굴",
    description: "꺾인 진입로 끝, 펜리르가 잠든 둥근 소굴에 코어가 있다.",
    pieces: [corridorPiece(P, { width: 100, radius: 60, openStart: true }), roomPiece(octagon(600, 30, 975, 385, 70))],
    routes: [{ spawnId: "west", control: [vec(12, 80), vec(360, 80), vec(360, 320), vec(720, 320), vec(900, 200)], radius: 60 }],
  });
}

/* ---------------------------- Ch.2 좁은 협곡 ---------------------------- */
{
  // A: 지그재그 협곡
  const P = [vec(0, 200), vec(140, 200), vec(300, 80), vec(480, 320), vec(660, 80), vec(820, 200), vec(970, 200)];
  add_({
    id: "narrow-canyon-a",
    chapter: 2,
    variant: "A",
    name: "지그재그 협곡",
    description: "폭 94px 의 지그재그 협곡. 좁은 길목이 길게 이어진다.",
    pieces: [corridorPiece(P, { width: 94, radius: 54, openStart: true })],
    routes: [{ spawnId: "west", control: [vec(12, 200), ...P.slice(1, -1), vec(920, 200)], radius: 54 }],
  });
}
{
  // B: 두 협곡이 합쳐진 뒤 지그재그
  const U = [vec(0, 62), vec(120, 62), vec(300, 200)];
  const L = [vec(0, 338), vec(120, 338), vec(300, 200)];
  const M = [vec(260, 200), vec(400, 200), vec(560, 80), vec(730, 320), vec(850, 200), vec(970, 200)];
  add_({
    id: "narrow-canyon-b",
    chapter: 2,
    variant: "B",
    name: "합류 협곡",
    description: "위아래 두 협곡이 한 줄기로 합쳐진 뒤 다시 지그재그로 꺾인다.",
    pieces: [
      corridorPiece(U, { width: 94, radius: 54, openStart: true }),
      corridorPiece(L, { width: 94, radius: 54, openStart: true }),
      corridorPiece(M, { width: 100, radius: 54 }),
    ],
    routes: [
      { spawnId: "north-west", control: [vec(12, 62), vec(120, 62), vec(300, 200), ...M.slice(1, -1), vec(920, 200)], radius: 54 },
      { spawnId: "south-west", control: [vec(12, 338), vec(120, 338), vec(300, 200), ...M.slice(1, -1), vec(920, 200)], radius: 54 },
    ],
  });
}
{
  // C: 세 단으로 되돌아 내려가는 절벽길
  const P = [vec(0, 62), vec(720, 62), vec(860, 200), vec(170, 200), vec(100, 338), vec(970, 338)];
  add_({
    id: "narrow-canyon-c",
    chapter: 2,
    variant: "C",
    name: "절벽 잔도",
    description: "절벽을 따라 세 단으로 되돌아 내려가는 아주 긴 잔도.",
    pieces: [corridorPiece(P, { width: 94, radius: 54, openStart: true })],
    routes: [{ spawnId: "west", control: [vec(12, 62), ...P.slice(1, -1), vec(920, 338)], radius: 54 }],
  });
}
{
  // BOSS: 두 협곡 → 넓은 키메라 둥지
  const U = [vec(0, 70), vec(260, 70), vec(400, 170), vec(620, 170)];
  const L = [vec(0, 330), vec(260, 330), vec(400, 230), vec(620, 230)];
  add_({
    id: "narrow-canyon-boss",
    chapter: 2,
    variant: "BOSS",
    name: "키메라 둥지",
    description: "두 협곡이 무너진 절벽 아래 넓은 둥지로 쏟아져 들어온다.",
    pieces: [
      corridorPiece(U, { width: 94, radius: 54, openStart: true }),
      corridorPiece(L, { width: 94, radius: 54, openStart: true }),
      roomPiece(octagon(580, 40, 975, 360, 80)),
    ],
    routes: [
      { spawnId: "north-west", control: [vec(12, 70), vec(260, 70), vec(400, 170), vec(700, 170), vec(900, 200)], radius: 54 },
      { spawnId: "south-west", control: [vec(12, 330), vec(260, 330), vec(400, 230), vec(700, 230), vec(900, 200)], radius: 54 },
    ],
  });
}

/* ---------------------------- Ch.3 Y자 갈림길 ---------------------------- */
{
  // A: 두 입구 → 중앙 합류
  add_({
    id: "y-fork-a",
    chapter: 3,
    variant: "A",
    name: "두 갈래 길",
    description: "위아래 두 입구에서 들어온 통로가 중앙에서 하나로 합류한다.",
    pieces: [
      corridorPiece([vec(0, 80), vec(200, 80), vec(440, 200)], { width: 100, radius: 60, openStart: true }),
      corridorPiece([vec(0, 320), vec(200, 320), vec(440, 200)], { width: 100, radius: 60, openStart: true }),
      corridorPiece([vec(400, 200), vec(970, 200)], { width: 120, radius: 60 }),
    ],
    routes: [
      { spawnId: "north-west", control: [vec(12, 80), vec(200, 80), vec(440, 200), vec(920, 200)], radius: 60 },
      { spawnId: "south-west", control: [vec(12, 320), vec(200, 320), vec(440, 200), vec(920, 200)], radius: 60 },
    ],
  });
}
{
  // B: 세 입구 → 삼지창 합류
  add_({
    id: "y-fork-b",
    chapter: 3,
    variant: "B",
    name: "삼지창 갈림길",
    description: "세 입구가 삼지창처럼 한 점으로 모인다. 가운데 길이 가장 짧다.",
    pieces: [
      corridorPiece([vec(0, 62), vec(240, 62), vec(520, 200)], { width: 96, radius: 60, openStart: true }),
      corridorPiece([vec(0, 338), vec(240, 338), vec(520, 200)], { width: 96, radius: 60, openStart: true }),
      corridorPiece([vec(0, 200), vec(970, 200)], { width: 110, radius: 60, openStart: true }),
    ],
    routes: [
      { spawnId: "north-west", control: [vec(12, 62), vec(240, 62), vec(520, 200), vec(920, 200)], radius: 60 },
      { spawnId: "west", control: [vec(12, 200), vec(920, 200)], radius: 60 },
      { spawnId: "south-west", control: [vec(12, 338), vec(240, 338), vec(520, 200), vec(920, 200)], radius: 60 },
    ],
  });
}
{
  // C: 합류 → 바위섬을 끼고 다시 갈라짐 → 재합류
  const up = [vec(330, 200), vec(440, 200), vec(520, 85), vec(700, 85), vec(790, 200)];
  const dn = [vec(330, 200), vec(440, 200), vec(520, 315), vec(700, 315), vec(790, 200)];
  add_({
    id: "y-fork-c",
    chapter: 3,
    variant: "C",
    name: "이중 갈림길",
    description: "합류한 길이 바위섬을 끼고 다시 갈라졌다가 코어 앞에서 만난다.",
    pieces: [
      corridorPiece([vec(0, 75), vec(150, 75), vec(340, 200)], { width: 100, radius: 60, openStart: true }),
      corridorPiece([vec(0, 325), vec(150, 325), vec(340, 200)], { width: 100, radius: 60, openStart: true }),
      corridorPiece([vec(300, 200), vec(460, 200)], { width: 120, radius: 60 }),
      corridorPiece(up.slice(1), { width: 100, radius: 60 }),
      corridorPiece(dn.slice(1), { width: 100, radius: 60 }),
      corridorPiece([vec(760, 200), vec(970, 200)], { width: 120, radius: 60 }),
    ],
    routes: [
      { spawnId: "north-west", control: [vec(12, 75), vec(150, 75), vec(340, 200), ...up.slice(1), vec(920, 200)], radius: 60 },
      { spawnId: "south-west", control: [vec(12, 325), vec(150, 325), vec(340, 200), ...dn.slice(1), vec(920, 200)], radius: 60 },
    ],
  });
}
{
  // BOSS: 두 갈래 → 대마법사의 원형 제단
  add_({
    id: "y-fork-boss",
    chapter: 3,
    variant: "BOSS",
    name: "봉인의 제단",
    description: "두 갈래 길이 고대 마도 병기가 봉인된 원형 제단으로 모인다.",
    pieces: [
      corridorPiece([vec(0, 70), vec(280, 70), vec(560, 170)], { width: 100, radius: 60, openStart: true }),
      corridorPiece([vec(0, 330), vec(280, 330), vec(560, 230)], { width: 100, radius: 60, openStart: true }),
      roomPiece(octagon(520, 25, 975, 375, 110)),
    ],
    routes: [
      { spawnId: "north-west", control: [vec(12, 70), vec(280, 70), vec(560, 170), vec(900, 200)], radius: 60 },
      { spawnId: "south-west", control: [vec(12, 330), vec(280, 330), vec(560, 230), vec(900, 200)], radius: 60 },
    ],
  });
}

/* ---------------------------- Ch.4 넓은 대전당 ---------------------------- */
{
  // A: 회랑 → 대전당 → 회랑
  add_({
    id: "grand-hall-a",
    chapter: 4,
    variant: "A",
    name: "대전당",
    description: "좁은 회랑을 지나면 폭 540px 의 팔각 대전당이 펼쳐진다.",
    pieces: [
      corridorPiece([vec(0, 200), vec(230, 200)], { width: 110, radius: 60, openStart: true }),
      roomPiece(octagon(200, 30, 720, 370, 60)),
      corridorPiece([vec(690, 200), vec(970, 200)], { width: 110, radius: 60 }),
    ],
    routes: [{ spawnId: "west", control: [vec(12, 200), vec(920, 200)], radius: 60 }],
  });
}
{
  // B: 두 전당을 잇는 회랑
  add_({
    id: "grand-hall-b",
    chapter: 4,
    variant: "B",
    name: "쌍둥이 전당",
    description: "위쪽 입구로 들어와 두 개의 전당을 차례로 지난다.",
    pieces: [
      corridorPiece([vec(0, 120), vec(220, 120)], { width: 110, radius: 60, openStart: true }),
      roomPiece(octagon(140, 30, 450, 370, 40)),
      corridorPiece([vec(400, 270), vec(600, 270)], { width: 110, radius: 60 }),
      roomPiece(octagon(550, 30, 860, 370, 40)),
      corridorPiece([vec(800, 150), vec(970, 150)], { width: 110, radius: 60 }),
    ],
    routes: [{ spawnId: "west", control: [vec(12, 120), vec(220, 120), vec(380, 270), vec(620, 270), vec(780, 150), vec(920, 150)], radius: 60 }],
  });
}
{
  // C: 전실 → 기둥을 사이에 둔 두 회랑 → 후실
  add_({
    id: "grand-hall-c",
    chapter: 4,
    variant: "C",
    name: "열주 회랑",
    description: "전실에서 거대한 기둥 벽을 사이에 두고 두 회랑으로 갈라진다.",
    pieces: [
      corridorPiece([vec(0, 200), vec(180, 200)], { width: 110, radius: 60, openStart: true }),
      roomPiece(octagon(150, 30, 400, 370, 50)),
      corridorPiece([vec(310, 100), vec(830, 100)], { width: 130, radius: 60 }),
      corridorPiece([vec(310, 300), vec(830, 300)], { width: 130, radius: 60 }),
      roomPiece(octagon(740, 30, 975, 370, 50)),
    ],
    routes: [
      { spawnId: "gate-north", control: [vec(12, 200), vec(230, 200), vec(380, 100), vec(800, 100), vec(910, 200)], radius: 60 },
      { spawnId: "gate-south", control: [vec(12, 200), vec(230, 200), vec(380, 300), vec(800, 300), vec(910, 200)], radius: 60 },
    ],
  });
}
{
  // BOSS: 두 회랑 → 초대형 성당
  add_({
    id: "grand-hall-boss",
    chapter: 4,
    variant: "BOSS",
    name: "빛의 대성당",
    description: "두 회랑이 끝없이 넓은 대성당으로 이어진다. 홀 전체가 전장이다.",
    pieces: [
      corridorPiece([vec(0, 80), vec(300, 80)], { width: 110, radius: 60, openStart: true }),
      corridorPiece([vec(0, 320), vec(300, 320)], { width: 110, radius: 60, openStart: true }),
      roomPiece(octagon(200, 20, 975, 380, 70)),
    ],
    routes: [
      { spawnId: "north-west", control: [vec(12, 80), vec(300, 80), vec(910, 200)], radius: 60 },
      { spawnId: "south-west", control: [vec(12, 320), vec(300, 320), vec(910, 200)], radius: 60 },
    ],
  });
}

/* ---------------------------- Ch.5 쌍둥이 통로 ---------------------------- */
{
  // A: 좌우 → 위아래 두 통로, 코어 직전 합류
  const T = [vec(0, 85), vec(680, 85), vec(820, 200)];
  const B = [vec(0, 315), vec(680, 315), vec(820, 200)];
  add_({
    id: "twin-passage-a",
    chapter: 5,
    variant: "A",
    name: "쌍둥이 통로",
    description: "두꺼운 암벽으로 갈라진 위아래 두 통로가 코어 바로 앞에서 합류한다.",
    pieces: [
      corridorPiece(T, { width: 100, radius: 60, openStart: true }),
      corridorPiece(B, { width: 100, radius: 60, openStart: true }),
      corridorPiece([vec(780, 200), vec(970, 200)], { width: 120, radius: 60 }),
    ],
    routes: [
      { spawnId: "north-west", control: [vec(12, 85), vec(680, 85), vec(820, 200), vec(920, 200)], radius: 50 },
      { spawnId: "south-west", control: [vec(12, 315), vec(680, 315), vec(820, 200), vec(920, 200)], radius: 50 },
    ],
  });
}
{
  // B: 세 통로
  add_({
    id: "twin-passage-b",
    chapter: 5,
    variant: "B",
    name: "세 갈래 통로",
    description: "나란한 세 통로가 코어 앞에서 한꺼번에 합쳐진다.",
    pieces: [
      corridorPiece([vec(0, 60), vec(600, 60), vec(790, 200)], { width: 96, radius: 60, openStart: true }),
      corridorPiece([vec(0, 340), vec(600, 340), vec(790, 200)], { width: 96, radius: 60, openStart: true }),
      corridorPiece([vec(0, 200), vec(970, 200)], { width: 100, radius: 60, openStart: true }),
    ],
    routes: [
      { spawnId: "north-west", control: [vec(12, 60), vec(600, 60), vec(790, 200), vec(920, 200)], radius: 50 },
      { spawnId: "west", control: [vec(12, 200), vec(920, 200)], radius: 50 },
      { spawnId: "south-west", control: [vec(12, 340), vec(600, 340), vec(790, 200), vec(920, 200)], radius: 50 },
    ],
  });
}
{
  // C: 두 통로가 중앙에서 X자로 교차
  const R1 = [vec(0, 75), vec(250, 75), vec(550, 325), vec(720, 325), vec(830, 200)];
  const R2 = [vec(0, 325), vec(250, 325), vec(550, 75), vec(720, 75), vec(830, 200)];
  add_({
    id: "twin-passage-c",
    chapter: 5,
    variant: "C",
    name: "교차 통로",
    description: "두 통로가 한가운데서 X자로 엇갈린 뒤 코어 앞에서 다시 만난다.",
    pieces: [
      corridorPiece(R1, { width: 100, radius: 60, openStart: true }),
      corridorPiece(R2, { width: 100, radius: 60, openStart: true }),
      corridorPiece([vec(790, 200), vec(970, 200)], { width: 120, radius: 60 }),
    ],
    routes: [
      { spawnId: "north-west", control: [vec(12, 75), ...R1.slice(1), vec(920, 200)], radius: 50 },
      { spawnId: "south-west", control: [vec(12, 325), ...R2.slice(1), vec(920, 200)], radius: 50 },
    ],
  });
}
{
  // BOSS: 긴 쌍둥이 통로 → 드래곤 둥지
  add_({
    id: "twin-passage-boss",
    chapter: 5,
    variant: "BOSS",
    name: "용의 심장부",
    description: "긴 쌍둥이 통로 끝, 드래곤이 똬리를 튼 심장부에 코어가 있다.",
    pieces: [
      corridorPiece([vec(0, 76), vec(680, 76)], { width: 100, radius: 60, openStart: true }),
      corridorPiece([vec(0, 324), vec(680, 324)], { width: 100, radius: 60, openStart: true }),
      roomPiece(octagon(560, 20, 975, 380, 80)),
    ],
    routes: [
      { spawnId: "north-west", control: [vec(12, 76), vec(680, 76), vec(900, 200)], radius: 60 },
      { spawnId: "south-west", control: [vec(12, 324), vec(680, 324), vec(900, 200)], radius: 60 },
    ],
  });
}

/* ------------------------------------------------------------------ */
/* 내보내기                                                             */
/* ------------------------------------------------------------------ */

export const MAPS: Record<MapId, MapDef> = Object.fromEntries(MAP_SPECS.map((spec) => [spec.id, buildMap(spec)]));

export const MAP_IDS = Object.keys(MAPS) as MapId[];

/** 챕터 · 층에 해당하는 맵 (1~3 / 4~6 / 7~9 / 10층 보스) */
export function mapForStage(chapter: ChapterId, floor: number): MapDef {
  const variant = variantOfFloor(floor);
  const map = Object.values(MAPS).find((m) => m.chapter === chapter && m.variant === variant);
  if (!map) throw new Error(`No map for chapter ${chapter} variant ${variant}`);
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
      if (p.x < -EPS || p.x > map.width + EPS || p.y < -EPS || p.y > map.height + EPS) {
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
