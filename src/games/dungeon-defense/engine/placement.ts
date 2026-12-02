import type { StageDef, UnitForm } from "../types/game";
import { RECIPE_BY_ID } from "../data/recipes";
import { getTile } from "../data/stages";
import type { UnitInstance } from "./fusion";
import {
  DIRS,
  SINGLE_TARGET_RANGE,
  areaTiles,
  discTiles,
  distanceMap,
  facingFor,
  findPath,
  inBounds,
  stageEntry,
  tileKey,
  walkableAt,
  type Point,
} from "./pathfinding";

/**
 * 던전 배치 규칙
 * - [벽면] 함정 → 통로와 맞닿은 벽 타일에만
 * - [바닥/매복/미끼/지상/공중] → 비어 있는 통행 타일에만 (침입구 제외)
 * - 보물상자(필수 1개) → 비어 있는 통행 타일 (침입구 제외)
 * - 한 타일에 하나의 배치물
 */

/** 플레이어가 배치하는 진짜 보물상자의 가상 uid */
export const TREASURE_UID = "__treasure__";

/** 지상 몬스터 반응(어그로) 반경 / 공중 몬스터 반응 반경 */
export const GROUND_AGGRO_RANGE = 4;
export const AIR_AGGRO_RANGE = 5;
/** 미끼 기본 시야 */
export const DECOY_SIGHT = 4;

export type PlacementMap = Record<string, Point>;

export type PlaceKind = UnitForm | "treasure";

/** 이동하지 않는 포탑형 몬스터 (통로를 점유) */
export function isImmobileUnit(u: UnitInstance): boolean {
  const def = RECIPE_BY_ID[u.defId];
  return !!(def && def.type === "monster" && def.immobile);
}

export function isOneShotUnit(u: UnitInstance): boolean {
  const def = RECIPE_BY_ID[u.defId];
  return !!(def && def.type === "monster" && def.oneShot);
}

/** 벽면 함정을 걸 수 있는 벽: 4방향 중 하나 이상이 통로 */
export function isMountableWall(stage: StageDef, x: number, y: number): boolean {
  if (!inBounds(stage, x, y) || getTile(stage, x, y) !== "#") return false;
  return DIRS.some((d) => walkableAt(stage, x + d.x, y + d.y));
}

export function isFloorPlaceable(stage: StageDef, x: number, y: number): boolean {
  if (!walkableAt(stage, x, y)) return false;
  return getTile(stage, x, y) !== "E";
}

export function occupiedKeys(placements: PlacementMap, exceptUid?: string): Set<number> {
  const s = new Set<number>();
  for (const [uid, p] of Object.entries(placements)) if (uid !== exceptUid) s.add(tileKey(p.x, p.y));
  return s;
}

export function canPlaceAt(
  stage: StageDef,
  kind: PlaceKind,
  x: number,
  y: number,
  occupied: ReadonlySet<number>,
): boolean {
  if (occupied.has(tileKey(x, y))) return false;
  if (kind === "wall") return isMountableWall(stage, x, y);
  return isFloorPlaceable(stage, x, y);
}

export function placeableTiles(stage: StageDef, kind: PlaceKind, occupied: ReadonlySet<number>): Point[] {
  const out: Point[] = [];
  for (let y = 0; y < stage.height; y++)
    for (let x = 0; x < stage.width; x++) if (canPlaceAt(stage, kind, x, y, occupied)) out.push({ x, y });
  return out;
}

export interface SlotUsage {
  trap: number;
  monster: number;
  trapMax: number;
  monsterMax: number;
}

export function slotUsage(stage: StageDef, placements: PlacementMap, units: readonly UnitInstance[]): SlotUsage {
  let trap = 0;
  let monster = 0;
  for (const u of units) {
    if (!placements[u.uid]) continue;
    if (u.type === "trap") trap++;
    else monster++;
  }
  return { trap, monster, trapMax: stage.slots.trap, monsterMax: stage.slots.monster };
}

/* ------------------------------------------------------------------ */
/* 사거리 / 반응 범위 하이라이트                                         */
/* ------------------------------------------------------------------ */

export interface ReachPreview {
  /** 공격 / 발동 범위 */
  area: Point[];
  /** 반응(어그로·시야·보호막) 범위 */
  aggro: Point[];
}

export function unitReach(stage: StageDef, u: UnitInstance, pos: Point): ReachPreview {
  const entryDist = distanceMap(stage, stageEntry(stage));
  const isWall = u.form === "wall";
  const facing = facingFor(stage, pos.x, pos.y, isWall, entryDist);
  const effects = [...u.innateEffects, ...u.moduleEffects];
  let aggro: Point[] = [];

  if (u.type === "monster") {
    const range = u.range ?? 1;
    const area = discTiles(stage, pos, Math.max(1, range), u.form === "air");
    const isMimicLike = effects.some((e) => e.kind === "lure");
    if (isImmobileUnit(u)) aggro = [];
    else if (isMimicLike) aggro = discTiles(stage, pos, DECOY_SIGHT);
    else aggro = discTiles(stage, pos, u.form === "air" ? AIR_AGGRO_RANGE : GROUND_AGGRO_RANGE, u.form === "air");
    return { area, aggro };
  }

  let area = u.area ? areaTiles(stage, u.area, pos, facing, isWall) : [{ ...pos }];
  if (u.area?.kind === "single" && !isWall && u.form === "ambush") {
    area = discTiles(stage, pos, SINGLE_TARGET_RANGE.other);
  }
  for (const e of effects) {
    if (e.kind === "lure") aggro = discTiles(stage, pos, e.sightRange);
    if (e.kind === "disarmShield") aggro = areaTiles(stage, e.area, pos, facing, false).concat(
      // 보호막은 벽 타일도 감싼다
      discTiles(stage, pos, 1.5, true),
    );
    if (e.kind === "magicReflect") aggro = discTiles(stage, pos, e.radius);
  }
  return { area, aggro };
}

/* ------------------------------------------------------------------ */
/* 길막 방지 검증 (A*)                                                   */
/* ------------------------------------------------------------------ */

export type ValidationResult = { ok: true; path: Point[] } | { ok: false; reason: string; blockedBy?: string[] };

/**
 * 던전 오픈 검증
 * - 보물상자가 반드시 1개 배치되어 있어야 한다
 * - 침입구 → 보물상자까지 A* 경로가 최소 1개 존재해야 한다
 *   (포탑처럼 움직이지 않는 지상 몬스터는 통로를 점유하므로 장애물로 취급)
 */
export function validateDungeon(
  stage: StageDef,
  placements: PlacementMap,
  units: readonly UnitInstance[],
): ValidationResult {
  const chest = placements[TREASURE_UID];
  if (!chest) return { ok: false, reason: "보물상자가 배치되지 않았습니다. 보물상자(필수 1개)를 바닥 타일에 놓아 주세요." };

  const blocked = new Set<number>();
  const blockers: string[] = [];
  for (const u of units) {
    const p = placements[u.uid];
    if (!p || u.type !== "monster" || u.form !== "ground") continue;
    if (isImmobileUnit(u)) {
      blocked.add(tileKey(p.x, p.y));
      blockers.push(u.uid);
    }
  }

  const path = findPath(stage, stageEntry(stage), chest, blocked);
  if (!path) {
    return {
      ok: false,
      reason: "침입구에서 보물상자까지 가는 길이 막혀 있습니다! 고정형 몬스터가 통로를 완전히 막지 않도록 재배치하세요.",
      blockedBy: blockers,
    };
  }
  return { ok: true, path };
}
