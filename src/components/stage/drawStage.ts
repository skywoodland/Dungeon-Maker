/**
 * DungeonStage Canvas 2D 렌더러 — DEPLOY / BATTLE 공용
 *
 * - 월드 좌표 = 가상 좌표계 360 x 640 (맵 기하는 y ≤ 540)
 * - 카메라: 캔버스 CSS 영역에 WORLD_VIEW 를 contain 으로 맞추고, 백버퍼는 (뷰포트 scale x devicePixelRatio) 해상도
 * - 정적 지형(암반·통로·벽·경로 힌트)은 오프스크린 캔버스에 1회 렌더 후 매 프레임 drawImage
 */

import { MAP_BOTTOM_LIMIT } from "@/data/maps";
import { VIRTUAL_WIDTH } from "@/data/balance";
import {
  AIR_ELEVATION,
  CORE_RADIUS,
  crusherHitBox,
  specOf,
  type PlaceableSpec,
  type Placement,
  type PlacementPreview,
  type ResolvedMode,
} from "@/engine/placement";
import type { MapDef, MonsterId, TrapId, AllyBossId, UnitTier, Vec2 } from "@/types/game";

/* ------------------------------------------------------------------ */
/* 카메라                                                               */
/* ------------------------------------------------------------------ */

/** 화면에 보여 줄 월드 범위 (하단 UI 예약 영역 y 540~640 은 DOM 도크가 대신한다) */
export const WORLD_VIEW = { x0: 0, y0: 0, x1: VIRTUAL_WIDTH, y1: MAP_BOTTOM_LIMIT + 8 };

export interface Camera {
  /** CSS px / world px */
  scale: number;
  offX: number;
  offY: number;
  /** 백버퍼 px / CSS px (뷰포트 transform scale x devicePixelRatio) */
  pxRatio: number;
  cssW: number;
  cssH: number;
}

export function makeCamera(cssW: number, cssH: number, pxRatio: number): Camera {
  const vw = WORLD_VIEW.x1 - WORLD_VIEW.x0;
  const vh = WORLD_VIEW.y1 - WORLD_VIEW.y0;
  const scale = Math.min(cssW / vw, cssH / vh);
  return {
    scale,
    offX: (cssW - vw * scale) / 2 - WORLD_VIEW.x0 * scale,
    offY: (cssH - vh * scale) / 2 - WORLD_VIEW.y0 * scale,
    pxRatio,
    cssW,
    cssH,
  };
}

export const worldToCss = (cam: Camera, p: Vec2): Vec2 => ({ x: p.x * cam.scale + cam.offX, y: p.y * cam.scale + cam.offY });
export const cssToWorld = (cam: Camera, p: Vec2): Vec2 => ({ x: (p.x - cam.offX) / cam.scale, y: (p.y - cam.offY) / cam.scale });

/* ------------------------------------------------------------------ */
/* 팔레트                                                               */
/* ------------------------------------------------------------------ */

const TIER_COLOR: Record<UnitTier, string> = {
  COMMON: "#b8b0a6",
  ADVANCED: "#34d399",
  RARE: "#38bdf8",
  ELITE: "#fbbf24",
};
const TRAP_COLOR = "#f97316";
const BOSS_COLOR = "#facc15";
const OK = "94,234,212";
const BAD = "248,72,72";

/** 정식 스프라이트 전까지 쓰는 1글자 토큰 */
const GLYPH: Record<MonsterId | TrapId | AllyBossId, string> = {
  "mud-golem": "머",
  "stone-golem": "석",
  "iron-golem": "철",
  goblin: "고",
  hobgoblin: "홉",
  troll: "트",
  skeleton: "스",
  "skeleton-mage": "법",
  lich: "리",
  spider: "거",
  "venom-spider": "독",
  "giant-spider": "왕",
  bat: "박",
  "vampire-bat": "흡",
  gargoyle: "가",
  dullahan: "듀",
  vampire: "뱀",
  balrog: "발",
  "arrow-turret": "궁",
  "flame-turret": "염",
  mine: "뢰",
  "spike-floor": "침",
  "poison-gas": "가스",
  "lightning-trap": "벼",
  "fire-tripwire": "선",
  "crusher-wall": "압",
  fenrir: "펜",
  chimera: "키",
  "arcane-colossus": "병",
  "corrupted-worldtree": "수",
  dragon: "룡",
};

function bodyColor(spec: PlaceableSpec): string {
  if (spec.group === "boss") return BOSS_COLOR;
  if (spec.group === "trap") return TRAP_COLOR;
  return TIER_COLOR[spec.group];
}

/* ------------------------------------------------------------------ */
/* 정적 지형 캐시                                                        */
/* ------------------------------------------------------------------ */

export interface TerrainCache {
  key: string;
  canvas: HTMLCanvasElement;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function floorPath(map: MapDef): Path2D {
  const path = new Path2D();
  for (const poly of map.floorPolygons) {
    poly.forEach((p, i) => (i === 0 ? path.moveTo(p.x, p.y) : path.lineTo(p.x, p.y)));
    path.closePath();
  }
  return path;
}

function wallPath(map: MapDef): Path2D {
  const path = new Path2D();
  for (const w of map.wallSegments) {
    path.moveTo(w.a.x, w.a.y);
    path.lineTo(w.b.x, w.b.y);
  }
  return path;
}

function renderTerrain(map: MapDef, cam: Camera, bw: number, bh: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = bw;
  c.height = bh;
  const ctx = c.getContext("2d")!;
  const k = cam.pxRatio;

  // 암반 배경 (캔버스 전체)
  ctx.fillStyle = "#121016";
  ctx.fillRect(0, 0, bw, bh);
  ctx.setTransform(k * cam.scale, 0, 0, k * cam.scale, k * cam.offX, k * cam.offY);
  const ext = { x0: -cam.offX / cam.scale, y0: -cam.offY / cam.scale, x1: (cam.cssW - cam.offX) / cam.scale, y1: (cam.cssH - cam.offY) / cam.scale };

  const rand = rng(map.chapter * 7919);
  // 암반 결 — 어두운 바위 덩어리
  for (let i = 0; i < 110; i++) {
    const x = ext.x0 + rand() * (ext.x1 - ext.x0);
    const y = ext.y0 + rand() * (ext.y1 - ext.y0);
    const r = 6 + rand() * 26;
    ctx.fillStyle = `rgba(${40 + rand() * 20}, ${34 + rand() * 16}, ${46 + rand() * 18}, ${0.25 + rand() * 0.35})`;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.5 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = rand() < 0.5 ? "rgba(0,0,0,0.35)" : "rgba(120,110,130,0.10)";
    ctx.fillRect(ext.x0 + rand() * (ext.x1 - ext.x0), ext.y0 + rand() * (ext.y1 - ext.y0), 1.2, 1.2);
  }

  const floor = floorPath(map);
  const walls = wallPath(map);

  // 통로 바닥
  const g = ctx.createLinearGradient(0, 0, 0, MAP_BOTTOM_LIMIT);
  g.addColorStop(0, "#3b2f27");
  g.addColorStop(0.6, "#352c25");
  g.addColorStop(1, "#2d2431");
  ctx.fillStyle = g;
  ctx.fill(floor, "nonzero");

  ctx.save();
  ctx.clip(floor, "nonzero");
  // 자갈 / 균열
  for (let i = 0; i < 900; i++) {
    const x = rand() * VIRTUAL_WIDTH;
    const y = rand() * MAP_BOTTOM_LIMIT;
    const r = 0.6 + rand() * 1.8;
    ctx.fillStyle = rand() < 0.6 ? "rgba(0,0,0,0.22)" : "rgba(230,200,160,0.07)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 26; i++) {
    let x = rand() * VIRTUAL_WIDTH;
    let y = rand() * MAP_BOTTOM_LIMIT;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      x += (rand() - 0.5) * 22;
      y += (rand() - 0.5) * 22;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // 벽 안쪽 앰비언트 오클루전
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.lineWidth = 22;
  ctx.stroke(walls);
  ctx.strokeStyle = "rgba(0,0,0,0.3)";
  ctx.lineWidth = 9;
  ctx.stroke(walls);
  // 입구 쪽 붉은 기운
  for (const sp of map.spawnPoints) {
    const rg = ctx.createRadialGradient(sp.position.x, 0, 4, sp.position.x, 0, 90);
    rg.addColorStop(0, "rgba(220,60,40,0.35)");
    rg.addColorStop(1, "rgba(220,60,40,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(sp.position.x - 90, 0, 180, 90);
  }
  // 코어 쪽 보랏빛
  const cg = ctx.createRadialGradient(map.corePoint.x, map.corePoint.y, 4, map.corePoint.x, map.corePoint.y, 80);
  cg.addColorStop(0, "rgba(140,110,255,0.28)");
  cg.addColorStop(1, "rgba(140,110,255,0)");
  ctx.fillStyle = cg;
  ctx.fillRect(map.corePoint.x - 80, map.corePoint.y - 80, 160, 160);
  ctx.restore();

  // 경로 힌트 (적 진행 방향)
  ctx.save();
  ctx.setLineDash([3, 7]);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = "rgba(240,162,58,0.16)";
  for (const route of Object.values(map.waypoints)) {
    ctx.beginPath();
    route.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
  }
  ctx.restore();

  // 벽면 테두리 (암벽 → 밝은 모서리)
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#0b090d";
  ctx.lineWidth = 7;
  ctx.stroke(walls);
  ctx.strokeStyle = "#5a4936";
  ctx.lineWidth = 4;
  ctx.stroke(walls);
  ctx.strokeStyle = "#b39368";
  ctx.lineWidth = 1.4;
  ctx.stroke(walls);
  return c;
}

/* ------------------------------------------------------------------ */
/* 동적 상태                                                            */
/* ------------------------------------------------------------------ */

export interface DragView {
  spec: PlaceableSpec;
  /** 손가락보다 45px 위 고스트 (월드) */
  ghost: Vec2;
  preview: PlacementPreview | null;
  movingUid?: string;
}

export type Fx = { kind: "PLACE" | "INVALID" | "RECALL"; pos: Vec2; t0: number; color?: string };

export interface StageView {
  map: MapDef;
  placements: readonly Placement[];
  selectedUid: string | null;
  /** 이동 대기(탭 → [이동]) 중인 개체 */
  armedUid: string | null;
  drag: DragView | null;
  fx: Fx[];
  /** uid → 설치 시각(초) — 팝 인 애니메이션 */
  spawnTimes: Map<string, number>;
}

/* ------------------------------------------------------------------ */
/* 메인 그리기                                                          */
/* ------------------------------------------------------------------ */

/** 정적 지형 + 입구 + 코어를 그리고 월드 변환을 설정한다 (DEPLOY / BATTLE 공용) */
export function drawBackdrop(ctx: CanvasRenderingContext2D, cam: Camera, map: MapDef, t: number, cache: { terrain: TerrainCache | null }) {
  const bw = ctx.canvas.width;
  const bh = ctx.canvas.height;
  const key = `${map.id}:${bw}x${bh}:${cam.scale.toFixed(4)}`;
  if (!cache.terrain || cache.terrain.key !== key) cache.terrain = { key, canvas: renderTerrain(map, cam, bw, bh) };

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(cache.terrain.canvas, 0, 0);
  const k = cam.pxRatio;
  ctx.setTransform(k * cam.scale, 0, 0, k * cam.scale, k * cam.offX, k * cam.offY);

  drawEntrances(ctx, map, t);
  drawCore(ctx, map, t);
}

export function drawStage(ctx: CanvasRenderingContext2D, cam: Camera, view: StageView, t: number, cache: { terrain: TerrainCache | null }) {
  drawBackdrop(ctx, cam, view.map, t, cache);

  const drag = view.drag;
  const conflictSet = new Set(drag?.preview?.conflicts ?? []);
  const sel = view.placements.find((p) => p.uid === view.selectedUid);

  // 선택 개체 범위는 개체 아래에
  if (sel && !drag) drawRanges(ctx, view.map, specOf(sel.ref), sel, true, t);

  // 드래그 중: 같은 레이어 개체의 점유 반경 표시
  if (drag) {
    for (const p of view.placements) {
      if (p.uid === drag.movingUid) continue;
      const s = specOf(p.ref);
      if (s.layer !== drag.spec.layer) continue;
      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = conflictSet.has(p.uid) ? `rgba(${BAD},0.95)` : "rgba(255,255,255,0.28)";
      strokeShape(ctx, s, p);
      ctx.restore();
    }
  }

  // 레이어 순서: 바닥 함정 → 지상 유닛 → 공중 그림자 → 공중 유닛
  const layers = { GROUND_TRAP: [] as Placement[], GROUND_UNIT: [] as Placement[], AIR_UNIT: [] as Placement[] };
  for (const p of view.placements) layers[specOf(p.ref).layer].push(p);
  const entityOpts = (p: Placement) => ({
    alpha: p.uid === drag?.movingUid || p.uid === view.armedUid ? 0.3 : 1,
    selected: p.uid === view.selectedUid,
    conflict: conflictSet.has(p.uid),
    pop: popScale(t - (view.spawnTimes.get(p.uid) ?? -10)),
    t,
  });
  for (const p of layers.GROUND_TRAP) drawEntity(ctx, specOf(p.ref), p, entityOpts(p));
  for (const p of layers.GROUND_UNIT) drawEntity(ctx, specOf(p.ref), p, entityOpts(p));
  for (const p of layers.AIR_UNIT) drawShadow(ctx, specOf(p.ref), p.position, entityOpts(p).alpha);
  for (const p of layers.AIR_UNIT) drawEntity(ctx, specOf(p.ref), p, { ...entityOpts(p), noShadow: true });

  if (drag) drawDrag(ctx, view.map, drag, t);

  drawFx(ctx, view.fx, t);
}

function popScale(dt: number): number {
  if (dt < 0 || dt > 0.28) return 1;
  const x = dt / 0.28;
  // easeOutBack
  const c1 = 1.9;
  const c3 = c1 + 1;
  return 0.4 + 0.6 * (1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2));
}

/* ------------------------------------------------------------------ */
/* 입구 / 코어                                                          */
/* ------------------------------------------------------------------ */

function drawEntrances(ctx: CanvasRenderingContext2D, map: MapDef, t: number) {
  for (const sp of map.spawnPoints) {
    const route = map.waypoints[sp.id];
    const a = route[0];
    const b = route[Math.min(3, route.length - 1)];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.save();
    ctx.translate(sp.position.x, 6);
    ctx.rotate(ang - Math.PI / 2);
    for (let i = 0; i < 3; i++) {
      const phase = (t * 1.6 + i / 3) % 1;
      const y = phase * 34;
      const alpha = Math.sin(phase * Math.PI) * 0.9;
      ctx.strokeStyle = `rgba(255,96,70,${alpha})`;
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(-11, y);
      ctx.lineTo(0, y + 9);
      ctx.lineTo(11, y);
      ctx.stroke();
    }
    ctx.restore();
    // 라벨
    ctx.save();
    ctx.font = "800 8px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    roundRect(ctx, sp.position.x - 15, 44, 30, 12, 4);
    ctx.fill();
    ctx.fillStyle = "#ffb4a3";
    ctx.fillText("입구", sp.position.x, 53);
    ctx.restore();
  }
}

function drawCore(ctx: CanvasRenderingContext2D, map: MapDef, t: number) {
  const { x, y } = map.corePoint;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3);
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 2, x, y, 34 + pulse * 6);
  g.addColorStop(0, "rgba(180,160,255,0.65)");
  g.addColorStop(1, "rgba(120,90,255,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, 40, 0, Math.PI * 2);
  ctx.fill();
  // 금지 반경
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = "rgba(170,150,255,0.45)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, CORE_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // 회전 룬 링
  ctx.translate(x, y);
  ctx.rotate(t * 0.6);
  ctx.strokeStyle = "rgba(200,185,255,0.7)";
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, 0.6);
    ctx.stroke();
  }
  ctx.rotate(-t * 0.6);
  // 크리스탈
  const h = 11 + pulse * 1.5;
  const cg = ctx.createLinearGradient(0, -h, 0, h);
  cg.addColorStop(0, "#e9e2ff");
  cg.addColorStop(0.5, "#8b74ff");
  cg.addColorStop(1, "#3b2a9a");
  ctx.fillStyle = cg;
  ctx.strokeStyle = "#f2edff";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -h);
  ctx.lineTo(7, 0);
  ctx.lineTo(0, h * 0.8);
  ctx.lineTo(-7, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.font = "800 8px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  roundRect(ctx, x - 20, y + 20, 40, 12, 4);
  ctx.fill();
  ctx.fillStyle = "#d9d0ff";
  ctx.fillText("던전 코어", x, y + 29);
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 개체                                                                 */
/* ------------------------------------------------------------------ */

export interface EntityOpts {
  alpha?: number;
  selected?: boolean;
  conflict?: boolean;
  /** 고스트/미리보기 틴트 */
  tint?: "ok" | "bad";
  pop?: number;
  noShadow?: boolean;
  t: number;
}

export type PlacementLike = { position: Vec2; rotation: number; mode: ResolvedMode; spanEnd?: Vec2 };

export function drawShadow(ctx: CanvasRenderingContext2D, spec: PlaceableSpec, ground: Vec2, alpha = 1) {
  const r = spec.footprint * spec.spriteScale;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.ellipse(ground.x, ground.y, r * 0.9, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawEntity(ctx: CanvasRenderingContext2D, spec: PlaceableSpec, p: PlacementLike, o: EntityOpts) {
  const color = bodyColor(spec);
  const glyph = GLYPH[spec.ref.id];
  ctx.save();
  ctx.globalAlpha = o.alpha ?? 1;

  // 인계철선: 벽 ↔ 벽 선분
  if (p.mode === "WALL_SPAN" && p.spanEnd) {
    const a = p.position;
    const b = p.spanEnd;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.lineWidth = 4;
    line(ctx, a, b);
    const flick = 0.6 + 0.4 * Math.sin(o.t * 9);
    ctx.strokeStyle = o.tint === "bad" ? `rgba(${BAD},0.9)` : `rgba(255,${120 + flick * 60},40,0.95)`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 3]);
    ctx.lineDashOffset = -o.t * 18;
    line(ctx, a, b);
    ctx.setLineDash([]);
    for (const q of [a, b]) {
      ctx.fillStyle = "#2a1a10";
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (o.selected || o.conflict) {
      ctx.strokeStyle = o.conflict ? `rgba(${BAD},1)` : "rgba(255,255,255,0.9)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const air = p.mode === "AIR";
  if (air && !o.noShadow) drawShadow(ctx, spec, p.position, 1);
  const cx = p.position.x;
  const cy = p.position.y - (air ? AIR_ELEVATION : 0);
  const r = spec.footprint * spec.spriteScale * (o.pop ?? 1);
  const wall = p.mode === "WALL";

  ctx.translate(cx, cy);

  // 벽 부착: 벽 쪽 고정판 + 법선 방향 표시
  if (wall) {
    ctx.save();
    ctx.rotate(p.rotation);
    ctx.fillStyle = "#1b1612";
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    const inset = spec.footprint * 0.6;
    roundRect(ctx, -inset - 3, -r * 0.9, 5, r * 1.8, 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (spec.group === "trap") {
    // 함정: 회전된 판
    ctx.save();
    ctx.rotate(wall ? p.rotation : Math.PI / 4);
    ctx.fillStyle = "#2a1a10";
    ctx.strokeStyle = o.tint === "bad" ? `rgb(${BAD})` : color;
    ctx.lineWidth = 1.8;
    const s = r * 1.55;
    roundRect(ctx, -s / 2, -s / 2, s, s, 3);
    ctx.fill();
    ctx.stroke();
    if (wall) {
      // 통로 방향 화살촉
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(s / 2 + 4, 0);
      ctx.lineTo(s / 2, -3);
      ctx.lineTo(s / 2, 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  } else {
    // 유닛 몸통
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    g.addColorStop(0, lighten(color));
    g.addColorStop(1, darken(color));
    ctx.fillStyle = g;
    ctx.strokeStyle = o.tint === "bad" ? `rgb(${BAD})` : "#0b0a0d";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (spec.group === "boss") {
      // 보스: 금관 테두리 (스프라이트 1.4배)
      ctx.strokeStyle = "#fff3b0";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, r + 2.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#fde047";
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 6 - 3, -r - 1);
        ctx.lineTo(i * 6, -r - 7 - (i === 0 ? 2 : 0));
        ctx.lineTo(i * 6 + 3, -r - 1);
        ctx.fill();
      }
    }
    if (air) {
      // 날개
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 1.2;
      const flap = Math.sin(o.t * 10) * 0.25;
      for (const sgn of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sgn * r * 0.7, -r * 0.1);
        ctx.quadraticCurveTo(sgn * (r + 6), -r * (0.9 + flap), sgn * (r + 9), r * 0.1);
        ctx.stroke();
      }
    }
  }

  // 글자 토큰
  ctx.fillStyle = spec.group === "trap" ? color : "#120f0c";
  ctx.font = `900 ${Math.max(7, Math.min(13, r * (glyph.length > 1 ? 0.62 : 0.95)))}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(glyph, 0, 0.5);

  if (o.selected) {
    const pulse = 0.5 + 0.5 * Math.sin(o.t * 6);
    ctx.strokeStyle = `rgba(255,255,255,${0.6 + pulse * 0.4})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r + 4 + pulse * 1.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (o.conflict) {
    ctx.strokeStyle = `rgb(${BAD})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 범위 시각화                                                          */
/* ------------------------------------------------------------------ */

function strokeShape(ctx: CanvasRenderingContext2D, spec: PlaceableSpec, p: { position: Vec2; spanEnd?: Vec2 }) {
  if (p.spanEnd) {
    capsulePath(ctx, p.position, p.spanEnd, spec.footprint);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(p.position.x, p.position.y, spec.footprint, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawRanges(ctx: CanvasRenderingContext2D, map: MapDef, spec: PlaceableSpec, p: PlacementLike, ok: boolean, t: number) {
  const rgb = ok ? OK : BAD;
  const c = p.position;
  ctx.save();
  ctx.lineWidth = 1.1;
  const circle = (r: number, fillA: number, strokeA: number, dash?: number[]) => {
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    if (fillA) {
      ctx.fillStyle = `rgba(${rgb},${fillA})`;
      ctx.fill();
    }
    ctx.setLineDash(dash ?? []);
    ctx.strokeStyle = `rgba(${rgb},${strokeA})`;
    ctx.stroke();
    ctx.setLineDash([]);
  };

  switch (spec.rangeShape) {
    case "UNIT": {
      if (spec.detect) circle(spec.detect, 0.04, 0.4, [4, 4]);
      if (spec.attack) circle(spec.attack, 0.12, 0.85);
      if (spec.aoe && spec.attack && spec.attack > spec.aoe * 1.5) {
        // 원거리 광역: 사거리 끝에 착탄 범위 예시
        const ang = t * 0.8;
        ctx.beginPath();
        ctx.arc(c.x + Math.cos(ang) * spec.attack, c.y + Math.sin(ang) * spec.attack, spec.aoe, 0, Math.PI * 2);
        ctx.setLineDash([2, 3]);
        ctx.strokeStyle = `rgba(${rgb},0.55)`;
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (spec.aoe) circle(spec.aoe, 0, 0.55, [2, 3]);
      break;
    }
    case "SINGLE":
      if (spec.attack) circle(spec.attack, 0.1, 0.85);
      break;
    case "CONE": {
      if (!spec.attack) break;
      if (p.mode === "WALL") {
        // 벽 부착 화염 포탑: 통로 방향 120° 부채꼴
        const half = Math.PI / 3;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.arc(c.x, c.y, spec.attack, p.rotation - half, p.rotation + half);
        ctx.closePath();
        ctx.fillStyle = `rgba(${rgb},0.13)`;
        ctx.fill();
        ctx.strokeStyle = `rgba(${rgb},0.85)`;
        ctx.stroke();
      } else circle(spec.attack, 0.1, 0.85);
      break;
    }
    case "CIRCLE":
      if (spec.aoe) circle(spec.aoe, 0.06, 0.55, [3, 3]);
      if (spec.trigger) circle(spec.trigger, 0.16, 0.95);
      break;
    case "SPAN_LINE": {
      if (!p.spanEnd) break;
      capsulePath(ctx, p.position, p.spanEnd, spec.aoe);
      ctx.fillStyle = `rgba(${rgb},0.08)`;
      ctx.fill();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = `rgba(${rgb},0.5)`;
      ctx.stroke();
      ctx.setLineDash([]);
      capsulePath(ctx, p.position, p.spanEnd, spec.trigger ?? spec.footprint);
      ctx.fillStyle = `rgba(${rgb},0.16)`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${rgb},0.9)`;
      ctx.stroke();
      break;
    }
    case "RECT_ALONG_NORMAL": {
      const box = crusherHitBox(map, spec, p);
      ctx.beginPath();
      box.corners.forEach((q, i) => (i === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
      ctx.closePath();
      ctx.fillStyle = `rgba(${rgb},0.16)`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${rgb},0.9)`;
      ctx.stroke();
      // 돌출 방향 화살표
      const tip = { x: box.wallPoint.x + box.normal.x * box.depth * 0.8, y: box.wallPoint.y + box.normal.y * box.depth * 0.8 };
      ctx.strokeStyle = `rgba(${rgb},0.7)`;
      ctx.lineWidth = 1.6;
      line(ctx, box.wallPoint, tip);
      break;
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 드래그 고스트 + 설치 마커                                              */
/* ------------------------------------------------------------------ */

function drawDrag(ctx: CanvasRenderingContext2D, map: MapDef, drag: DragView, t: number) {
  const pv = drag.preview;
  if (!pv) return;
  const ok = pv.valid;
  const rgb = ok ? OK : BAD;
  const placed: PlacementLike = { position: pv.position, rotation: pv.rotation, mode: pv.mode, spanEnd: pv.spanEnd };

  drawRanges(ctx, map, drag.spec, placed, ok, t);

  // 스냅 연결선: 고스트(손가락 45px 위) → 실제 설치 지점
  const ghostGround = drag.ghost;
  const offset = Math.hypot(ghostGround.x - pv.position.x, ghostGround.y - pv.position.y);
  if (offset > 3 && pv.mode !== "AIR") {
    ctx.save();
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = `rgba(${rgb},0.7)`;
    ctx.lineWidth = 1;
    line(ctx, ghostGround, pv.position);
    ctx.restore();
  }

  // 미리보기 개체 (실제 위치)
  if (pv.mode === "AIR") drawShadow(ctx, drag.spec, pv.position, 0.9);
  drawEntity(ctx, drag.spec, placed, { alpha: 0.88, tint: ok ? "ok" : "bad", t, noShadow: true });

  // 바닥 설치 마커 (십자 + 점유 원)
  const m = pv.position;
  ctx.save();
  ctx.strokeStyle = `rgba(${rgb},1)`;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([3, 2]);
  ctx.beginPath();
  ctx.arc(m.x, m.y, drag.spec.footprint, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  const s = 6;
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "rgba(0,0,0,0.8)";
  line(ctx, { x: m.x - s, y: m.y }, { x: m.x + s, y: m.y });
  line(ctx, { x: m.x, y: m.y - s }, { x: m.x, y: m.y + s });
  ctx.lineWidth = 1;
  ctx.strokeStyle = `rgb(${rgb})`;
  line(ctx, { x: m.x - s, y: m.y }, { x: m.x + s, y: m.y });
  line(ctx, { x: m.x, y: m.y - s }, { x: m.x, y: m.y + s });
  if (!ok) {
    // 불가 X
    ctx.strokeStyle = `rgb(${BAD})`;
    ctx.lineWidth = 2;
    const q = 4;
    line(ctx, { x: m.x - q, y: m.y - q - 14 }, { x: m.x + q, y: m.y + q - 14 });
    line(ctx, { x: m.x + q, y: m.y - q - 14 }, { x: m.x - q, y: m.y + q - 14 });
  }
  ctx.restore();

  // 손가락 위 고스트 (반투명) — 스냅되어 실제 지점과 떨어져 있을 때만 따로 보인다
  if (offset > 3 && pv.mode !== "AIR") {
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = bodyColor(drag.spec);
    ctx.beginPath();
    ctx.arc(ghostGround.x, ghostGround.y, Math.max(5, drag.spec.footprint * 0.55), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ */
/* 이펙트                                                               */
/* ------------------------------------------------------------------ */

const FX_LIFE = { PLACE: 0.4, INVALID: 0.45, RECALL: 0.4 };

function drawFx(ctx: CanvasRenderingContext2D, fx: Fx[], t: number) {
  for (const f of fx) {
    const k = (t - f.t0) / FX_LIFE[f.kind];
    if (k < 0 || k > 1) continue;
    ctx.save();
    if (f.kind === "PLACE") {
      ctx.strokeStyle = `rgba(255,220,140,${1 - k})`;
      ctx.lineWidth = 2 * (1 - k) + 0.5;
      ctx.beginPath();
      ctx.arc(f.pos.x, f.pos.y, 8 + k * 26, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fillStyle = `rgba(255,200,120,${1 - k})`;
        ctx.fillRect(f.pos.x + Math.cos(a) * (10 + k * 22) - 1, f.pos.y + Math.sin(a) * (10 + k * 22) - 1, 2, 2);
      }
    } else if (f.kind === "INVALID") {
      const shake = Math.sin(k * 40) * 3 * (1 - k);
      ctx.strokeStyle = `rgba(${BAD},${1 - k})`;
      ctx.lineWidth = 2.5;
      const q = 7;
      line(ctx, { x: f.pos.x - q + shake, y: f.pos.y - q }, { x: f.pos.x + q + shake, y: f.pos.y + q });
      line(ctx, { x: f.pos.x + q + shake, y: f.pos.y - q }, { x: f.pos.x - q + shake, y: f.pos.y + q });
    } else {
      ctx.fillStyle = `rgba(200,190,255,${0.5 * (1 - k)})`;
      ctx.beginPath();
      ctx.arc(f.pos.x, f.pos.y - k * 14, 6 + k * 16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function pruneFx(fx: Fx[], t: number): Fx[] {
  return fx.filter((f) => t - f.t0 <= FX_LIFE[f.kind]);
}

/* ------------------------------------------------------------------ */
/* 헬퍼                                                                 */
/* ------------------------------------------------------------------ */

export function line(ctx: CanvasRenderingContext2D, a: Vec2, b: Vec2) {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

export function capsulePath(ctx: CanvasRenderingContext2D, a: Vec2, b: Vec2, r: number) {
  const ang = Math.atan2(b.y - a.y, b.x - a.x);
  ctx.beginPath();
  ctx.arc(b.x, b.y, r, ang - Math.PI / 2, ang + Math.PI / 2);
  ctx.arc(a.x, a.y, r, ang + Math.PI / 2, ang + (Math.PI * 3) / 2);
  ctx.closePath();
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}
const lighten = (hex: string) => shade(hex, 0.45);
const darken = (hex: string) => shade(hex, -0.45);
