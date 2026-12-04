/**
 * 타일 없는 자유 배치 엔진 (Canvas 2D 연속 좌표)
 * 기준 문서: docs/SPEC_V2.md §3.1(제약), §3.3(배치 구역), §3.4(레이어), §3.5(터치 보정), §5(쿼터)
 *
 * 순수 함수만 포함한다 — DEPLOY 씬 UI 와 이후 BATTLE 엔진이 같은 판정을 공유한다.
 *
 * 구역 판정
 * - FLOOR         : 통로 폴리곤 내부로 클램핑 (몸통 반경만큼 벽에서 띄움)
 * - WALL          : 최근접 wallSegment 지점으로 스냅 + 통로 쪽 법선 각도로 회전
 * - WALL_OR_FLOOR : 드롭 위치가 벽에 붙어 있거나 바닥 밖이면 WALL, 아니면 FLOOR
 * - WALL_SPAN     : 벽 스냅 지점에서 법선 방향으로 레이캐스팅 → 반대편 벽까지 직선 연결
 * - AIR           : 맵 전체 자유 배치 (position = 바닥 그림자 지점, 스프라이트는 AIR_ELEVATION 만큼 떠서 그림)
 *
 * 충돌
 * - GROUND_TRAP / GROUND_UNIT / AIR_UNIT 레이어별로만 검사 (바닥 함정 위 공중 유닛 허용)
 * - 원-원: 거리 < r1 + r2 → 불가. 인계철선은 벽-벽 선분을 반경 fp 의 캡슐로 취급
 */

import {
  ALLY_BOSSES,
  MONSTERS,
  TRAPS,
  layerForUnitZone,
} from "../data/balance";
import { MAP_HEIGHT, MAP_WIDTH, clearance, isOnFloor, nearestWall, raycastWalls } from "../data/maps";
import { add, distance, distanceToSegment, normalize, scale, sub } from "../lib/geometry";
import type {
  AllyBossId,
  DeployQuota,
  MapDef,
  MonsterId,
  PlacedEntity,
  PlacementZone,
  RenderLayer,
  TrapId,
  TrapShape,
  UnitTier,
  Vec2,
  WallSegment,
} from "../types/game";

/* ------------------------------------------------------------------ */
/* 상수                                                                 */
/* ------------------------------------------------------------------ */

/** 공중 유닛 스프라이트가 그림자(실제 위치)보다 떠 있는 높이 */
export const AIR_ELEVATION = 16;
/** 벽 부착 개체 중심이 벽선에서 통로 쪽으로 들어오는 비율 (x footprint) */
export const WALL_INSET_RATIO = 0.6;
/** WALL_OR_FLOOR: 벽에서 (footprint + 이 값) 이내에 놓으면 벽 모드 */
export const WALL_PREFER_BAND = 10;
/** 지상 개체가 코어와 겹칠 수 없는 반경 */
export const CORE_RADIUS = 18;
/** 압착 벽면 직사각 타격 박스 깊이 = min(trigger x 2, 반대편 벽까지) */
export const CRUSHER_DEPTH_RATIO = 2;

/* ------------------------------------------------------------------ */
/* 배치 대상 사양                                                        */
/* ------------------------------------------------------------------ */

export type PlaceableRef =
  | { kind: "MONSTER"; id: MonsterId }
  | { kind: "TRAP"; id: TrapId }
  | { kind: "BOSS"; id: AllyBossId };

/** 쿼터 그룹 — 함정 / 등급 4종 / 무료 보스 슬롯 */
export type QuotaGroup = "trap" | UnitTier | "boss";

export const QUOTA_GROUPS: QuotaGroup[] = ["boss", "trap", "COMMON", "ADVANCED", "RARE", "ELITE"];

export type RangeShape = TrapShape | "UNIT";

export interface PlaceableSpec {
  ref: PlaceableRef;
  key: string;
  name: string;
  zone: PlacementZone;
  layer: RenderLayer;
  group: QuotaGroup;
  footprint: number;
  detect?: number;
  attack?: number;
  trigger?: number;
  aoe: number;
  rangeShape: RangeShape;
  /** 스프라이트 렌더 배율 (판정 반경과 무관) */
  spriteScale: number;
}

export const refKey = (ref: PlaceableRef): string => `${ref.kind}:${ref.id}`;

export function specOf(ref: PlaceableRef): PlaceableSpec {
  const key = refKey(ref);
  switch (ref.kind) {
    case "MONSTER": {
      const d = MONSTERS[ref.id];
      return {
        ref,
        key,
        name: d.name,
        zone: d.zone,
        layer: layerForUnitZone(d.zone),
        group: d.tier,
        footprint: d.radii.footprint,
        detect: d.radii.detect,
        attack: d.radii.attack,
        aoe: d.radii.aoe,
        rangeShape: "UNIT",
        spriteScale: 1,
      };
    }
    case "BOSS": {
      const d = ALLY_BOSSES[ref.id];
      return {
        ref,
        key,
        name: d.name,
        zone: d.zone,
        layer: layerForUnitZone(d.zone),
        group: "boss",
        footprint: d.radii.footprint,
        detect: d.radii.detect,
        attack: d.radii.attack,
        aoe: d.radii.aoe,
        rangeShape: "UNIT",
        spriteScale: d.spriteScale,
      };
    }
    case "TRAP": {
      const d = TRAPS[ref.id];
      return {
        ref,
        key,
        name: d.name,
        zone: d.zone,
        layer: "GROUND_TRAP",
        group: "trap",
        footprint: d.radii.footprint,
        attack: d.radii.attack,
        trigger: d.radii.trigger,
        aoe: d.radii.aoe,
        rangeShape: d.shape,
        spriteScale: 1,
      };
    }
  }
}

/* ------------------------------------------------------------------ */
/* 배치 결과                                                            */
/* ------------------------------------------------------------------ */

/** 실제 적용된 구역 모드 (WALL_OR_FLOOR 는 WALL / FLOOR 중 하나로 결정) */
export type ResolvedMode = "FLOOR" | "WALL" | "AIR" | "WALL_SPAN";

export interface Placement {
  uid: string;
  ref: PlaceableRef;
  /** 실제 위치. AIR 는 바닥 그림자 지점, WALL_SPAN 은 시작 벽 지점 */
  position: Vec2;
  /** 라디안. 벽 부착 개체는 통로 쪽 법선 각도 */
  rotation: number;
  mode: ResolvedMode;
  /** WALL_SPAN 반대편 벽 지점 */
  spanEnd?: Vec2;
  /** 매복 함정 발동 지연 (초, SPEC §8.4) */
  delay?: number;
}

/* ------------------------------------------------------------------ */
/* 매복 함정 발동 지연 (SPEC §8.4)                                        */
/* ------------------------------------------------------------------ */

/** 함정별 선택 가능한 지연 (초). 목록에 없는 함정은 지연 불가 */
export const TRAP_DELAY_OPTIONS: Partial<Record<TrapId, number[]>> = {
  mine: [0, 1, 2, 3],
  "poison-gas": [0, 1, 2, 3],
  "spike-floor": [0, 1, 2],
  "lightning-trap": [0, 1],
};

export function delayOptions(ref: PlaceableRef): number[] | null {
  return ref.kind === "TRAP" ? (TRAP_DELAY_OPTIONS[ref.id] ?? null) : null;
}

/** 다음 지연 값 (순환) */
export function nextDelay(ref: PlaceableRef, cur: number | undefined): number {
  const opts = delayOptions(ref);
  if (!opts) return 0;
  const i = opts.indexOf(cur ?? 0);
  return opts[(i + 1) % opts.length];
}

export function delayLabel(d: number | undefined): string {
  return !d ? "즉시" : `${d}초 후`;
}

export type InvalidReason = "OVERLAP" | "CORE" | "NO_OPPOSITE_WALL" | "OFF_FLOOR";

export const INVALID_TEXT: Record<InvalidReason, string> = {
  OVERLAP: "같은 레이어의 개체와 겹칩니다",
  CORE: "던전 코어 위에는 놓을 수 없습니다",
  NO_OPPOSITE_WALL: "반대편 벽을 찾을 수 없습니다",
  OFF_FLOOR: "통로 안에 놓을 수 없는 위치입니다",
};

export interface PlacementPreview {
  valid: boolean;
  reason?: InvalidReason;
  position: Vec2;
  rotation: number;
  mode: ResolvedMode;
  spanEnd?: Vec2;
  /** 스냅된 벽 (WALL / WALL_SPAN) */
  wall?: WallSegment;
  /** 겹친 개체 uid */
  conflicts: string[];
  /** 겹쳐서 가장 가까운 빈자리로 자동 보정됨 */
  adjusted?: boolean;
}

/* ------------------------------------------------------------------ */
/* 구역별 위치 해석                                                      */
/* ------------------------------------------------------------------ */

const clampN = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 맵이 존재하는 가상 좌표 범위 */
export function mapBounds(r = 0) {
  return { x0: r, y0: r, x1: MAP_WIDTH - r, y1: MAP_HEIGHT - r };
}

function clampToBounds(p: Vec2, r: number): Vec2 {
  const b = mapBounds(r);
  return { x: clampN(p.x, b.x0, b.x1), y: clampN(p.y, b.y0, b.y1) };
}

/** 통로 내부 + 벽에서 r 이상 떨어진 가장 가까운 점 */
export function clampToFloor(map: MapDef, desired: Vec2, r: number): Vec2 {
  let q = clampToBounds(desired, r);
  for (let i = 0; i < 10; i++) {
    const inside = isOnFloor(map, q);
    const nw = nearestWall(map, q);
    if (inside && nw.distance >= r - 0.01) return q;
    // 안쪽이면 벽에서 멀어지는 방향, 바깥이면 벽 법선(통로 쪽)으로 밀어낸다
    const n = inside && nw.distance > 1e-3 ? normalize(sub(q, nw.point)) : nw.wall.normal;
    q = clampToBounds(add(nw.point, scale(n, r + 0.3)), r);
  }
  if (isOnFloor(map, q)) return q;
  // 수렴 실패(극단적 모서리) — 가장 가까운 경로점으로 대체 (경로는 항상 통로 중앙)
  let best = q;
  let bestD = Infinity;
  for (const route of Object.values(map.waypoints)) {
    for (const p of route) {
      const d = distance(p, desired);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
  }
  return { ...best };
}

function snapToWall(map: MapDef, desired: Vec2, inset: number) {
  const nw = nearestWall(map, clampToBounds(desired, 0));
  const position = add(nw.point, scale(nw.wall.normal, inset));
  return { wall: nw.wall, wallPoint: nw.point, position, rotation: nw.wall.angle, distance: nw.distance };
}

/** 구역 규칙만 적용한 위치 (충돌 검사 전) */
export function resolveZone(
  map: MapDef,
  spec: PlaceableSpec,
  desired: Vec2,
): Omit<PlacementPreview, "valid" | "conflicts"> {
  const r = spec.footprint;
  let zone = spec.zone;

  if (zone === "WALL_OR_FLOOR") {
    const nw = nearestWall(map, clampToBounds(desired, 0));
    zone = !isOnFloor(map, desired) || nw.distance <= r + WALL_PREFER_BAND ? "WALL" : "FLOOR";
  }

  switch (zone) {
    case "AIR":
      return { position: clampToBounds(desired, r), rotation: 0, mode: "AIR" };

    case "FLOOR": {
      const position = clampToFloor(map, desired, r);
      return { position, rotation: 0, mode: "FLOOR" };
    }

    case "WALL": {
      const inset = r * WALL_INSET_RATIO;
      const s = snapToWall(map, desired, inset);
      // 볼록 모서리(통로 끝 캡 등)에서 이웃 벽 밖으로 삐져나가지 않도록 inset 반경으로 통로 안쪽 보정
      const position = isOnFloor(map, s.position) && clearance(map, s.position) >= inset - 0.01 ? s.position : clampToFloor(map, s.position, inset);
      return {
        position,
        rotation: s.rotation,
        mode: "WALL",
        wall: s.wall,
        reason: isOnFloor(map, position) ? undefined : "OFF_FLOOR",
      };
    }

    case "WALL_SPAN": {
      const s = snapToWall(map, desired, 0);
      const origin = add(s.wallPoint, scale(s.wall.normal, 0.5));
      const hit = raycastWalls(map, origin, s.wall.normal, s.wall.id, 1);
      const base = { position: s.wallPoint, rotation: s.rotation, mode: "WALL_SPAN" as const, wall: s.wall };
      if (!hit) return { ...base, reason: "NO_OPPOSITE_WALL" };
      const mid = scale(add(s.wallPoint, hit.point), 0.5);
      return { ...base, spanEnd: hit.point, reason: isOnFloor(map, mid) ? undefined : "NO_OPPOSITE_WALL" };
    }
  }
}

/* ------------------------------------------------------------------ */
/* 충돌                                                                 */
/* ------------------------------------------------------------------ */

export type CollisionShape = { kind: "CIRCLE"; c: Vec2; r: number } | { kind: "CAPSULE"; a: Vec2; b: Vec2; r: number };

export function collisionShape(spec: PlaceableSpec, p: { position: Vec2; spanEnd?: Vec2 }): CollisionShape {
  if (p.spanEnd) return { kind: "CAPSULE", a: p.position, b: p.spanEnd, r: spec.footprint };
  return { kind: "CIRCLE", c: p.position, r: spec.footprint };
}

/** 두 선분 사이 최단 거리 */
export function segmentDistance(a: Vec2, b: Vec2, c: Vec2, d: Vec2): number {
  // 교차하면 0
  const o = (p: Vec2, q: Vec2, r: Vec2) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = o(a, b, c);
  const d2 = o(a, b, d);
  const d3 = o(c, d, a);
  const d4 = o(c, d, b);
  if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
  return Math.min(
    distanceToSegment(a, c, d),
    distanceToSegment(b, c, d),
    distanceToSegment(c, a, b),
    distanceToSegment(d, a, b),
  );
}

/** 두 형상 중심선 간 거리 - (r1 + r2). 음수면 겹침 */
export function shapeGap(s1: CollisionShape, s2: CollisionShape): number {
  let d: number;
  if (s1.kind === "CIRCLE" && s2.kind === "CIRCLE") d = distance(s1.c, s2.c);
  else if (s1.kind === "CIRCLE" && s2.kind === "CAPSULE") d = distanceToSegment(s1.c, s2.a, s2.b);
  else if (s1.kind === "CAPSULE" && s2.kind === "CIRCLE") d = distanceToSegment(s2.c, s1.a, s1.b);
  else {
    const a = s1 as Extract<CollisionShape, { kind: "CAPSULE" }>;
    const b = s2 as Extract<CollisionShape, { kind: "CAPSULE" }>;
    d = segmentDistance(a.a, a.b, b.a, b.b);
  }
  return d - (s1.r + s2.r);
}

/* ------------------------------------------------------------------ */
/* 최종 판정                                                            */
/* ------------------------------------------------------------------ */

/**
 * 드롭 지점(desired, 고스트 위치) → 구역 해석 + 레이어 충돌 검사.
 * @param others 이미 배치된 개체 (이동 중인 개체는 호출부에서 제외)
 */
function evaluatePlacement(map: MapDef, spec: PlaceableSpec, desired: Vec2, others: readonly Placement[]): PlacementPreview {
  const z = resolveZone(map, spec, desired);
  const shape = collisionShape(spec, z);
  const conflicts: string[] = [];
  for (const o of others) {
    const os = specOf(o.ref);
    if (os.layer !== spec.layer) continue;
    if (shapeGap(shape, collisionShape(os, o)) < -0.01) conflicts.push(o.uid);
  }
  let reason = z.reason;
  if (!reason && conflicts.length) reason = "OVERLAP";
  if (!reason && spec.layer !== "AIR_UNIT") {
    const coreGap = shapeGap(shape, { kind: "CIRCLE", c: map.corePoint, r: CORE_RADIUS });
    if (coreGap < 0) reason = "CORE";
  }
  return { ...z, reason, conflicts, valid: !reason };
}

/** 겹침 자동 보정 탐색 — 원하는 지점 둘레를 STEP 간격 동심원으로 넓혀 가며 빈자리를 찾는다 */
const NUDGE_STEP = 6;
const NUDGE_MAX_RADIUS = 96;

/**
 * 드롭 지점(desired, 고스트 위치) → 구역 해석 + 레이어 충돌 검사.
 * 같은 레이어 개체와 겹치면(OVERLAP) 가장 가까운 빈자리로 자동 보정한다 (adjusted: true).
 * @param others 이미 배치된 개체 (이동 중인 개체는 호출부에서 제외)
 */
export function previewPlacement(
  map: MapDef,
  spec: PlaceableSpec,
  desired: Vec2,
  others: readonly Placement[],
): PlacementPreview {
  const base = evaluatePlacement(map, spec, desired, others);
  if (base.reason !== "OVERLAP") return base;
  // 다른 레이어는 충돌하지 않으므로 탐색 전에 걸러 둔다
  others = others.filter((o) => specOf(o.ref).layer === spec.layer);

  let best: PlacementPreview | null = null;
  let bestD = Infinity;
  let foundRing = -1;
  for (let ring = 1; ring * NUDGE_STEP <= NUDGE_MAX_RADIUS; ring++) {
    // 처음 찾은 고리 + 바로 바깥 고리까지 비교해 실제로 가장 가까운 자리를 고른다
    if (foundRing >= 0 && ring > foundRing + 1) break;
    const rad = ring * NUDGE_STEP;
    const n = Math.min(32, Math.max(8, Math.round((2 * Math.PI * rad) / NUDGE_STEP)));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const cand = evaluatePlacement(map, spec, { x: desired.x + Math.cos(a) * rad, y: desired.y + Math.sin(a) * rad }, others);
      if (!cand.valid) continue;
      const d = distance(cand.position, base.position);
      if (d < bestD) {
        bestD = d;
        best = cand;
      }
    }
    if (best && foundRing < 0) foundRing = ring;
  }
  if (!best) return base;
  return { ...best, adjusted: true, conflicts: [] };
}

/* ------------------------------------------------------------------ */
/* 타격 범위 기하 (미리보기 · 전투 공용)                                   */
/* ------------------------------------------------------------------ */

/** 압착 벽면 직사각 타격 박스 — 벽 기준 통로 방향 */
export function crusherHitBox(map: MapDef, spec: PlaceableSpec, p: { position: Vec2; rotation: number }) {
  const normal = { x: Math.cos(p.rotation), y: Math.sin(p.rotation) };
  const tangent = { x: -normal.y, y: normal.x };
  const inset = spec.footprint * WALL_INSET_RATIO;
  const wallPoint = sub(p.position, scale(normal, inset));
  const hit = raycastWalls(map, add(wallPoint, scale(normal, 0.5)), normal, undefined, 1);
  const want = (spec.trigger ?? spec.aoe) * CRUSHER_DEPTH_RATIO;
  const depth = Math.min(want, hit ? hit.distance : want);
  const halfWidth = spec.aoe / 2;
  const corners = [
    add(wallPoint, scale(tangent, halfWidth)),
    add(add(wallPoint, scale(tangent, halfWidth)), scale(normal, depth)),
    add(add(wallPoint, scale(tangent, -halfWidth)), scale(normal, depth)),
    add(wallPoint, scale(tangent, -halfWidth)),
  ];
  return { wallPoint, normal, tangent, depth, halfWidth, corners };
}

/* ------------------------------------------------------------------ */
/* 히트 테스트                                                          */
/* ------------------------------------------------------------------ */

/** 화면에 그려지는 개체 중심 (공중 유닛은 떠 있는 스프라이트 위치) */
export function visualCenter(p: Placement): Vec2 {
  if (p.mode === "AIR") return { x: p.position.x, y: p.position.y - AIR_ELEVATION };
  return p.position;
}

/**
 * 탭 지점의 개체.
 * 1) 실제 스프라이트(footprint) 안을 눌렀으면 위에 그려진 레이어(공중 → 지상 유닛 → 함정) 우선
 * 2) 아니면 넓힌 터치 반경(slop) 안에서 가장 가까운 개체 — 작은 맵에서도 손가락으로 집기 쉽게
 */
export function hitTest(placements: readonly Placement[], p: Vec2, minRadius = 14, slop = 0): Placement | null {
  const order: RenderLayer[] = ["AIR_UNIT", "GROUND_UNIT", "GROUND_TRAP"];
  const scored = placements.map((pl) => {
    const spec = specOf(pl.ref);
    const body = spec.footprint * spec.spriteScale;
    let d = distance(visualCenter(pl), p);
    if (pl.spanEnd) d = Math.min(d, distanceToSegment(p, pl.position, pl.spanEnd) + 4);
    return { pl, layer: spec.layer, d, body, reach: Math.max(minRadius, body + slop) };
  });
  for (const layer of order) {
    let best: (typeof scored)[number] | null = null;
    for (const s of scored) if (s.layer === layer && s.d <= s.body && (!best || s.d < best.d)) best = s;
    if (best) return best.pl;
  }
  let near: (typeof scored)[number] | null = null;
  for (const s of scored) if (s.d <= s.reach && (!near || s.d < near.d)) near = s;
  return near?.pl ?? null;
}

/* ------------------------------------------------------------------ */
/* 쿼터                                                                 */
/* ------------------------------------------------------------------ */

export function quotaLimit(quota: DeployQuota, group: QuotaGroup): number {
  return quota[group];
}

export function quotaUsage(placements: readonly Placement[]): Record<QuotaGroup, number> {
  const used: Record<QuotaGroup, number> = { trap: 0, COMMON: 0, ADVANCED: 0, RARE: 0, ELITE: 0, boss: 0 };
  for (const p of placements) used[specOf(p.ref).group]++;
  return used;
}

/* ------------------------------------------------------------------ */
/* 골고루 배치 규칙 (SPEC §5.1)                                          */
/* ------------------------------------------------------------------ */

/** 같은 그룹(함정 / 등급) 안에서 한 종류는 '가장 적게 놓인 종류 수 + 2' 까지만 */
export const DIVERSITY_MARGIN = 2;

/** 종류별 개수 (살아 있는 배치만 넘긴다 — 죽은 개체는 세지 않는다) */
export function countByKey(placements: readonly Placement[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of placements) {
    const k = refKey(p.ref);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

/**
 * key 를 하나 더 놓았을 때 규칙을 지키는지.
 * groupKeys: 같은 그룹에서 배치 가능한(해금된) 종류 전체. 보스 그룹은 규칙 없음.
 */
export function diversityAllows(key: string, groupKeys: readonly string[], counts: ReadonlyMap<string, number>): boolean {
  if (groupKeys.length <= 1 || !groupKeys.includes(key)) return true;
  const after = (counts.get(key) ?? 0) + 1;
  let min = Infinity;
  for (const k of groupKeys) min = Math.min(min, k === key ? after : (counts.get(k) ?? 0));
  return after <= min + DIVERSITY_MARGIN;
}

/** 지금 그룹 상태에서 key 를 최대 몇 기까지 둘 수 있는지 (안내용) */
export function diversityCap(key: string, groupKeys: readonly string[], counts: ReadonlyMap<string, number>): number {
  let min = Infinity;
  for (const k of groupKeys) if (k !== key) min = Math.min(min, counts.get(k) ?? 0);
  return min === Infinity ? Infinity : min + DIVERSITY_MARGIN;
}

/* ------------------------------------------------------------------ */
/* 세이브 변환                                                          */
/* ------------------------------------------------------------------ */

export function toPlacedEntity(p: Placement): PlacedEntity {
  const position = { x: Math.round(p.position.x * 10) / 10, y: Math.round(p.position.y * 10) / 10 };
  const rotation = Math.round(p.rotation * 1e4) / 1e4;
  switch (p.ref.kind) {
    case "MONSTER":
      return { kind: "MONSTER", defId: p.ref.id, position, rotation };
    case "BOSS":
      return { kind: "BOSS", defId: p.ref.id, position, rotation };
    case "TRAP":
      return {
        kind: "TRAP",
        defId: p.ref.id,
        position,
        rotation,
        spanEnd: p.spanEnd ? { x: Math.round(p.spanEnd.x * 10) / 10, y: Math.round(p.spanEnd.y * 10) / 10 } : undefined,
        ...(p.delay ? { delay: p.delay } : {}),
      };
  }
}

export function refOfEntity(e: PlacedEntity): PlaceableRef {
  return { kind: e.kind, id: e.defId } as PlaceableRef;
}

/**
 * 저장된 배치를 현재 맵/쿼터/해금 상태로 다시 판정해 복원한다.
 * 위치는 저장 좌표를 드롭 지점으로 다시 해석하므로(벽 스냅 등) 맵 데이터가 바뀌어도 유효하게 유지된다.
 */
export function restorePlacements(
  map: MapDef,
  entities: readonly PlacedEntity[],
  quota: DeployQuota,
  isAvailable: (ref: PlaceableRef) => boolean,
  makeUid: () => string,
  groupKeys?: (group: QuotaGroup) => readonly string[],
): Placement[] {
  const out: Placement[] = [];
  const used = quotaUsage(out);
  // 골고루 배치 규칙에 막힌 개체는 뒤로 미뤄 다른 종류가 들어온 뒤 다시 시도한다
  let pending = [...entities];
  for (let pass = 0; pass < 4 && pending.length; pass++) {
    const deferred: PlacedEntity[] = [];
    for (const e of pending) {
      const ref = refOfEntity(e);
      if (!isAvailable(ref)) continue;
      const spec = specOf(ref);
      if (used[spec.group] >= quotaLimit(quota, spec.group)) continue;
      if (groupKeys && spec.group !== "boss" && !diversityAllows(spec.key, groupKeys(spec.group), countByKey(out))) {
        deferred.push(e);
        continue;
      }
      // 벽 부착 개체는 저장된 중심이 벽에서 inset 만큼 들어와 있으므로 그대로 넣으면 같은 벽에 다시 스냅된다
      const pv = previewPlacement(map, spec, e.position, out);
      if (!pv.valid) continue;
      used[spec.group]++;
      const opts = delayOptions(ref);
      const delay = e.kind === "TRAP" && opts && e.delay && opts.includes(e.delay) ? e.delay : undefined;
      out.push({ uid: makeUid(), ref, position: pv.position, rotation: pv.rotation, mode: pv.mode, spanEnd: pv.spanEnd, ...(delay ? { delay } : {}) });
    }
    if (deferred.length === pending.length) break;
    pending = deferred;
  }
  return out;
}
