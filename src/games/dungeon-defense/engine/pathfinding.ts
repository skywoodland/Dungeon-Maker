import type { AreaShape, StageDef } from "../types/game";
import { findTile, getTile, isWalkable } from "../data/stages";

/**
 * 격자 기하 · A* 경로 탐색
 *
 * - 좌표는 타일 정수 좌표 (x: 열, y: 행)
 * - 이동은 4방향, 휴리스틱은 맨해튼 거리
 */

export interface Point {
  x: number;
  y: number;
}

export const DIRS: readonly Point[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

export const tileKey = (x: number, y: number): number => y * 1024 + x;
export const keyToPoint = (k: number): Point => ({ x: k % 1024, y: Math.floor(k / 1024) });

export function inBounds(stage: StageDef, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < stage.width && y < stage.height;
}

export function walkableAt(stage: StageDef, x: number, y: number): boolean {
  return inBounds(stage, x, y) && isWalkable(getTile(stage, x, y));
}

export function stageEntry(stage: StageDef): Point {
  return findTile(stage, "E") ?? { x: 0, y: 0 };
}

export function stageCore(stage: StageDef): Point | null {
  return findTile(stage, "T");
}

/* ------------------------------------------------------------------ */
/* A*                                                                  */
/* ------------------------------------------------------------------ */

/**
 * A* 최단 경로. 시작점을 포함한 타일 배열을 돌려준다. 경로가 없으면 null.
 * @param blocked 통행 불가 타일 key 집합 (목표 타일은 막혀 있어도 도착 가능)
 */
export function findPath(
  stage: StageDef,
  start: Point,
  goal: Point,
  blocked?: ReadonlySet<number>,
): Point[] | null {
  if (!walkableAt(stage, goal.x, goal.y) || !walkableAt(stage, start.x, start.y)) return null;
  const startKey = tileKey(start.x, start.y);
  const goalKey = tileKey(goal.x, goal.y);
  if (startKey === goalKey) return [{ ...start }];

  const h = (x: number, y: number) => Math.abs(x - goal.x) + Math.abs(y - goal.y);
  const g = new Map<number, number>([[startKey, 0]]);
  const came = new Map<number, number>();
  const closed = new Set<number>();
  // 맵이 작으므로(최대 13x9) 단순 배열 우선순위 큐로 충분하다
  const open: { k: number; f: number; h: number }[] = [{ k: startKey, f: h(start.x, start.y), h: h(start.x, start.y) }];

  while (open.length) {
    let best = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[best].f || (open[i].f === open[best].f && open[i].h < open[best].h)) best = i;
    }
    const cur = open.splice(best, 1)[0];
    if (closed.has(cur.k)) continue;
    if (cur.k === goalKey) {
      const path: Point[] = [];
      let k: number | undefined = goalKey;
      while (k !== undefined) {
        path.push(keyToPoint(k));
        k = came.get(k);
      }
      return path.reverse();
    }
    closed.add(cur.k);
    const { x, y } = keyToPoint(cur.k);
    const cg = g.get(cur.k) ?? 0;
    for (const d of DIRS) {
      const nx = x + d.x;
      const ny = y + d.y;
      if (!walkableAt(stage, nx, ny)) continue;
      const nk = tileKey(nx, ny);
      if (closed.has(nk)) continue;
      if (nk !== goalKey && blocked?.has(nk)) continue;
      const ng = cg + 1;
      if (ng < (g.get(nk) ?? Infinity)) {
        g.set(nk, ng);
        came.set(nk, cur.k);
        const nh = h(nx, ny);
        open.push({ k: nk, f: ng + nh, h: nh });
      }
    }
  }
  return null;
}

/** BFS 거리 맵 (통행 가능 타일만). 도달 불가 = Infinity */
export function distanceMap(stage: StageDef, from: Point): number[][] {
  const dist = Array.from({ length: stage.height }, () => Array<number>(stage.width).fill(Infinity));
  if (!walkableAt(stage, from.x, from.y)) return dist;
  dist[from.y][from.x] = 0;
  const queue: Point[] = [from];
  while (queue.length) {
    const p = queue.shift()!;
    for (const d of DIRS) {
      const nx = p.x + d.x;
      const ny = p.y + d.y;
      if (walkableAt(stage, nx, ny) && dist[ny][nx] === Infinity) {
        dist[ny][nx] = dist[p.y][p.x] + 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

/* ------------------------------------------------------------------ */
/* 방향 / 범위                                                          */
/* ------------------------------------------------------------------ */

/**
 * 유닛의 정면 방향
 * - 벽면 함정: 통로 쪽으로 열린 방향 (가장 길게 뚫린 쪽)
 * - 그 외: 침입구에 더 가까운 이웃 쪽 (들어오는 적을 바라본다)
 */
export function facingFor(stage: StageDef, x: number, y: number, isWall: boolean, entryDist: number[][]): Point {
  if (isWall) {
    let best: Point = DIRS[0];
    let bestLen = -1;
    for (const d of DIRS) {
      let len = 0;
      while (len < 6 && walkableAt(stage, x + d.x * (len + 1), y + d.y * (len + 1))) len++;
      if (len > bestLen) {
        bestLen = len;
        best = d;
      }
    }
    return best;
  }
  let best: Point = DIRS[1];
  let bestDist = Infinity;
  for (const d of DIRS) {
    const nx = x + d.x;
    const ny = y + d.y;
    if (!walkableAt(stage, nx, ny)) continue;
    const dd = entryDist[ny][nx];
    if (dd < bestDist) {
      bestDist = dd;
      best = d;
    }
  }
  return best;
}

/** 통로 축 방향 (가로 줄 함정용): 좌우가 더 뚫려 있으면 가로 */
function corridorAxis(stage: StageDef, x: number, y: number): Point {
  const horiz = Number(walkableAt(stage, x - 1, y)) + Number(walkableAt(stage, x + 1, y));
  const vert = Number(walkableAt(stage, x, y - 1)) + Number(walkableAt(stage, x, y + 1));
  return horiz >= vert ? { x: 1, y: 0 } : { x: 0, y: 1 };
}

/** 대상 탐지 사거리 — 단일 대상 벽면/매복 함정 */
export const SINGLE_TARGET_RANGE = { wall: 3, other: 1.5 } as const;

/**
 * 범위 모양 → 영향을 받는 통행 가능 타일 목록
 * @param isWall 벽 위에 설치된 유닛인지 (단일 대상 사거리 계산용)
 */
export function areaTiles(
  stage: StageDef,
  area: AreaShape,
  origin: Point,
  facing: Point,
  isWall: boolean,
): Point[] {
  const out: Point[] = [];
  const push = (x: number, y: number) => {
    if (walkableAt(stage, x, y) && !out.some((p) => p.x === x && p.y === y)) out.push({ x, y });
  };
  const disc = (r: number) => {
    const R = Math.ceil(r);
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) if (dx * dx + dy * dy <= r * r + 0.01) push(origin.x + dx, origin.y + dy);
  };

  switch (area.kind) {
    case "single":
      if (isWall) disc(SINGLE_TARGET_RANGE.wall);
      else push(origin.x, origin.y);
      break;
    case "square": {
      const lo = -Math.floor((area.size - 1) / 2);
      const hi = Math.ceil((area.size - 1) / 2);
      for (let dy = lo; dy <= hi; dy++) for (let dx = lo; dx <= hi; dx++) push(origin.x + dx, origin.y + dy);
      break;
    }
    case "radius":
      disc(area.radius);
      break;
    case "line": {
      // 벽이면 벽 앞 첫 칸부터, 바닥이면 자기 타일부터 정면으로
      const startStep = isWall ? 1 : 0;
      for (let i = startStep; i < startStep + area.length; i++) {
        const x = origin.x + facing.x * i;
        const y = origin.y + facing.y * i;
        if (!walkableAt(stage, x, y)) break;
        push(x, y);
      }
      break;
    }
    case "cone": {
      const perp = { x: facing.y, y: facing.x };
      for (let a = 1; a <= area.length; a++) {
        for (let p = -(a - 1); p <= a - 1; p++) {
          push(origin.x + facing.x * a + perp.x * p, origin.y + facing.y * a + perp.y * p);
        }
      }
      if (!isWall) push(origin.x, origin.y);
      break;
    }
    case "row": {
      const axis = corridorAxis(stage, origin.x, origin.y);
      const half = Math.floor(area.width / 2);
      for (let i = -half; i <= area.width - 1 - half; i++) push(origin.x + axis.x * i, origin.y + axis.y * i);
      break;
    }
  }
  return out;
}

/** 원형 반경 내 타일 (하이라이트용, 벽 포함 여부 선택) */
export function discTiles(stage: StageDef, origin: Point, r: number, includeWalls = false): Point[] {
  const out: Point[] = [];
  const R = Math.ceil(r);
  for (let dy = -R; dy <= R; dy++)
    for (let dx = -R; dx <= R; dx++) {
      const x = origin.x + dx;
      const y = origin.y + dy;
      if (!inBounds(stage, x, y)) continue;
      if (dx * dx + dy * dy > r * r + 0.01) continue;
      if (!includeWalls && !walkableAt(stage, x, y)) continue;
      out.push({ x, y });
    }
  return out;
}
