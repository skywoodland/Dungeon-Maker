"use client";

import { memo, type CSSProperties, type ReactNode } from "react";
import type { StageDef, TileChar } from "../types/game";
import { getTile } from "../data/stages";
import { tierShort, type UnitInstance, type UnitTier } from "../engine/fusion";
import { FX_LIFE, VFX_LIFE, type BattleAdventurer, type BattleState, type BattleUnit, type BattleVfx } from "../engine/battle";
import { tileKey, type Point } from "../engine/pathfinding";
import { TREASURE_UID, type PlacementMap, type ReachPreview } from "../engine/placement";

/**
 * 2.5D 던전 보드
 * - perspective + rotateX 로 기울인 바닥 위에 벽을 입체 블록(윗면 + 옆면)으로 세운다.
 * - 유닛 / 모험가 스프라이트는 반대로 rotateX 해 화면을 향해 서 있게 한다.
 */

export const TILT = 46;
const SPRITE_STAND: CSSProperties = { transform: `rotateX(-${TILT}deg)`, transformOrigin: "50% 100%" };

interface Highlights {
  placeable: ReadonlySet<number> | null;
  reach: ReachPreview | null;
  path: readonly Point[] | null;
  hover: Point | null;
  hoverInvalid: boolean;
  blocked: ReadonlySet<number> | null;
  zones: ReadonlySet<number> | null;
}

interface BoardProps {
  stage: StageDef;
  tile: number;
  placements: PlacementMap;
  unitById: ReadonlyMap<string, UnitInstance>;
  battle: BattleState | null;
  /** 전투 프레임 카운터 (리렌더 트리거) */
  frame: number;
  highlights: Highlights;
  onTileClick: (p: Point) => void;
  onTileContext: (p: Point) => void;
  onHover: (p: Point | null) => void;
}

export function DungeonBoard(props: BoardProps) {
  const { stage, tile } = props;
  const wallH = Math.round(tile * 0.38);
  const W = stage.width * tile;
  const H = stage.height * tile;
  const viewH = Math.round(H * Math.cos((TILT * Math.PI) / 180) + wallH + tile * 1.4);

  return (
    <div
      className="relative mx-auto w-full select-none overflow-hidden rounded-2xl border border-zinc-800 bg-[radial-gradient(ellipse_at_center,#1c1626_0%,#09080c_70%)]"
      style={{ height: viewH, perspective: `${Math.max(900, W * 1.6)}px`, perspectiveOrigin: "50% 30%" }}
      onMouseLeave={() => props.onHover(null)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 횃불 조명 */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(251,146,60,0.12),transparent_40%),radial-gradient(circle_at_85%_90%,rgba(139,92,246,0.12),transparent_45%)]" />
      <div
        className="absolute left-1/2 top-1/2"
        style={{
          width: W,
          height: H,
          transformStyle: "preserve-3d",
          transform: `translate(-50%, -46%) rotateX(${TILT}deg)`,
        }}
      >
        <TileLayer {...props} wallH={wallH} />
        <PlacedLayer {...props} wallH={wallH} />
        {props.battle && <BattleLayer battle={props.battle} tile={tile} wallH={wallH} frame={props.frame} />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 타일                                                                */
/* ------------------------------------------------------------------ */

const FLOOR_BG: Record<Exclude<TileChar, "#">, string> = {
  ".": "linear-gradient(135deg,#2b2733 0%,#211e28 55%,#1b1921 100%)",
  E: "radial-gradient(circle,#14532d 0%,#1a2e22 70%)",
  T: "radial-gradient(circle,#713f12 0%,#2a2118 75%)",
  f: "linear-gradient(135deg,#2e1f3d 0%,#22182e 100%)",
};

type TileLayerProps = BoardProps & { wallH: number };

const TileLayer = memo(function TileLayer({
  stage,
  tile,
  wallH,
  highlights,
  onTileClick,
  onTileContext,
  onHover,
}: TileLayerProps) {
  const { placeable, reach, path, hover, hoverInvalid, blocked, zones } = highlights;
  const areaKeys = new Set(reach?.area.map((p) => tileKey(p.x, p.y)));
  const aggroKeys = new Set(reach?.aggro.map((p) => tileKey(p.x, p.y)));
  const pathKeys = new Set(path?.map((p) => tileKey(p.x, p.y)));
  const cells: ReactNode[] = [];

  for (let y = 0; y < stage.height; y++) {
    for (let x = 0; x < stage.width; x++) {
      const t = getTile(stage, x, y);
      const k = tileKey(x, y);
      const isWall = t === "#";
      const isHover = hover?.x === x && hover?.y === y;
      const overlay: string[] = [];
      if (placeable?.has(k)) overlay.push("ring-2 ring-inset ring-emerald-400/70 bg-emerald-400/10");
      if (aggroKeys.has(k)) overlay.push("bg-amber-400/20");
      if (areaKeys.has(k)) overlay.push("bg-red-500/35");
      if (zones?.has(k)) overlay.push("bg-lime-500/30");
      if (blocked?.has(k)) overlay.push("bg-red-600/50");
      if (isHover) overlay.push(hoverInvalid ? "ring-2 ring-inset ring-red-500 bg-red-500/30" : "ring-2 ring-inset ring-white/80");

      const handlers = {
        onClick: () => onTileClick({ x, y }),
        onContextMenu: (e: React.MouseEvent) => {
          e.preventDefault();
          onTileContext({ x, y });
        },
        onMouseEnter: () => onHover({ x, y }),
      };

      if (isWall) {
        const open = (dx: number, dy: number) => getTile(stage, x + dx, y + dy) !== "#";
        cells.push(
          <div
            key={k}
            data-tile={`${x},${y}`}
            {...handlers}
            className="absolute cursor-pointer"
            style={{ left: x * tile, top: y * tile, width: tile, height: tile, transformStyle: "preserve-3d" }}
          >
            {/* 바닥 그림자 */}
            <div className="absolute inset-0 bg-black/60" />
            {/* 남쪽 면 */}
            {open(0, 1) && (
              <div
                className="absolute left-0 w-full"
                style={{
                  top: "100%",
                  height: wallH,
                  transformOrigin: "top",
                  transform: "rotateX(90deg)",
                  background: "linear-gradient(0deg,#3f3a4a 0%,#2a2632 60%,#16141b 100%)",
                  boxShadow: "inset 0 -2px 0 rgba(0,0,0,.4)",
                }}
              />
            )}
            {/* 서쪽 / 동쪽 면 */}
            {open(-1, 0) && (
              <div
                className="absolute top-0 h-full"
                style={{
                  left: 0,
                  width: wallH,
                  transformOrigin: "left",
                  transform: "rotateY(-90deg)",
                  background: "linear-gradient(90deg,#16141b,#2a2632)",
                }}
              />
            )}
            {open(1, 0) && (
              <div
                className="absolute top-0 h-full"
                style={{
                  left: "100%",
                  width: wallH,
                  transformOrigin: "left",
                  transform: "rotateY(-90deg)",
                  background: "linear-gradient(90deg,#16141b,#2a2632)",
                }}
              />
            )}
            {/* 윗면 */}
            <div
              className="absolute inset-0 border border-black/40"
              style={{
                transform: `translateZ(${wallH}px)`,
                background:
                  "linear-gradient(135deg,#4b4557 0%,#383342 50%,#2c2834 100%), repeating-linear-gradient(0deg,transparent 0 45%,rgba(0,0,0,.25) 45% 50%)",
                boxShadow: "inset 0 0 0 1px rgba(255,255,255,.04)",
              }}
            />
            {overlay.length > 0 && (
              <div className={`absolute inset-0 ${overlay.join(" ")}`} style={{ transform: `translateZ(${wallH + 1}px)` }} />
            )}
          </div>,
        );
        continue;
      }

      cells.push(
        <div
          key={k}
          data-tile={`${x},${y}`}
          {...handlers}
          className="absolute cursor-pointer border border-black/50"
          style={{
            left: x * tile,
            top: y * tile,
            width: tile,
            height: tile,
            background: FLOOR_BG[t],
            boxShadow: "inset 0 0 8px rgba(0,0,0,.6)",
          }}
        >
          {t === "f" && <div className="absolute inset-0 bg-[repeating-linear-gradient(45deg,transparent_0_6px,rgba(167,139,250,.08)_6px_8px)]" />}
          {t === "T" && <div className="absolute inset-[18%] rounded-full border border-amber-400/40 shadow-[0_0_12px_rgba(251,191,36,.5)]" />}
          {t === "E" && <div className="absolute inset-[12%] rounded-full bg-emerald-400/20 shadow-[0_0_14px_rgba(52,211,153,.6)]" />}
          {pathKeys.has(k) && (
            <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-300/80 shadow-[0_0_6px_#7dd3fc]" />
          )}
          {overlay.length > 0 && <div className={`absolute inset-0 ${overlay.join(" ")}`} />}
        </div>,
      );
    }
  }

  return <>{cells}</>;
});

/* ------------------------------------------------------------------ */
/* 배치물 (배치 모드)                                                   */
/* ------------------------------------------------------------------ */

function Sprite({
  x,
  y,
  tile,
  z = 0,
  children,
  className = "",
}: {
  x: number;
  y: number;
  tile: number;
  z?: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className="pointer-events-none absolute"
      style={{
        left: x * tile,
        top: y * tile,
        width: tile,
        height: tile,
        transformStyle: "preserve-3d",
        transform: z ? `translateZ(${z}px)` : undefined,
        transition: "left 70ms linear, top 70ms linear",
      }}
    >
      <div
        className={`absolute bottom-1/2 left-0 flex w-full flex-col items-center justify-end ${className}`}
        style={SPRITE_STAND}
      >
        {children}
      </div>
    </div>
  );
}

function FlatIcon({ x, y, tile, z, children, dim }: { x: number; y: number; tile: number; z: number; children: ReactNode; dim?: boolean }) {
  return (
    <div
      className={`pointer-events-none absolute flex items-center justify-center ${dim ? "opacity-40 grayscale" : ""}`}
      style={{ left: x * tile, top: y * tile, width: tile, height: tile, transform: `translateZ(${z}px)`, fontSize: tile * 0.5 }}
    >
      {children}
    </div>
  );
}

const TIER_RING: Record<string, string> = {
  "1": "ring-zinc-400",
  "2": "ring-sky-400",
  "3": "ring-violet-400",
  awakened: "ring-fuchsia-400",
  legendary: "ring-amber-300 shadow-[0_0_10px_rgba(251,191,36,.7)]",
};

const STAR_STYLE: Record<string, string> = {
  "1": "bg-zinc-700 text-zinc-100",
  "2": "bg-sky-700 text-sky-50",
  "3": "bg-violet-700 text-violet-50",
  awakened: "bg-fuchsia-700 text-fuchsia-50",
  legendary: "bg-gradient-to-r from-amber-400 to-orange-500 text-zinc-950",
};

/** 유닛 위 별 등급 배지 (★1 ~ ★전설) */
function StarTag({ tier, tile }: { tier: UnitTier; tile: number }) {
  return (
    <span
      className={`pointer-events-none whitespace-nowrap rounded px-0.5 font-black leading-none shadow ${STAR_STYLE[String(tier)]}`}
      style={{ fontSize: Math.max(7, tile * 0.17) }}
    >
      {tierShort(tier)}
    </span>
  );
}

const PlacedLayer = memo(function PlacedLayer({
  placements,
  unitById,
  tile,
  wallH,
  battle,
}: TileLayerProps) {
  const out: ReactNode[] = [];
  const chest = placements[TREASURE_UID];
  if (chest) {
    out.push(
      <Sprite key="chest" x={chest.x} y={chest.y} tile={tile}>
        <span style={{ fontSize: tile * 0.62, filter: "drop-shadow(0 0 8px rgba(251,191,36,.9))" }}>💰</span>
      </Sprite>,
    );
  }
  // 전투 중에는 BattleLayer 가 유닛을 그린다
  if (battle) return <>{out}</>;

  for (const [uid, p] of Object.entries(placements)) {
    if (uid === TREASURE_UID) continue;
    const u = unitById.get(uid);
    if (!u) continue;
    if (u.type === "trap") {
      out.push(
        <FlatIcon key={uid} x={p.x} y={p.y} tile={tile} z={u.form === "wall" ? wallH + 2 : 1}>
          <span className={`relative rounded-md bg-black/50 px-0.5 ring-2 ${TIER_RING[String(u.tier)]} ${u.form === "ambush" ? "opacity-70" : ""}`}>
            {u.emoji}
            <span className="absolute -bottom-2 left-1/2 flex -translate-x-1/2">
              <StarTag tier={u.tier} tile={tile} />
            </span>
          </span>
        </FlatIcon>,
      );
    } else {
      out.push(
        <Sprite key={uid} x={p.x} y={p.y} tile={tile} z={u.form === "air" ? tile * 0.45 : 0}>
          <StarTag tier={u.tier} tile={tile} />
          <span
            className={`rounded-full bg-black/40 px-1 ring-2 ${TIER_RING[String(u.tier)]}`}
            style={{ fontSize: tile * 0.5 }}
          >
            {u.emoji}
          </span>
        </Sprite>,
      );
    }
  }
  return <>{out}</>;
});

/* ------------------------------------------------------------------ */
/* 전투 레이어                                                          */
/* ------------------------------------------------------------------ */

function HpBar({ ratio, tone, width }: { ratio: number; tone: "red" | "green" | "amber"; width: number }) {
  const color = tone === "red" ? "bg-red-500" : tone === "green" ? "bg-emerald-400" : "bg-amber-400";
  return (
    <div className="mb-0.5 h-1 overflow-hidden rounded-full bg-black/70 ring-1 ring-black" style={{ width }}>
      <div className={`h-full ${color}`} style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%` }} />
    </div>
  );
}

/** 상태이상 아이콘: 🔥화상 💧둔화(물) ☠️중독 ⚡기절 🌑취약/방깎 (+🕸️속박) */
function statusIcons(a: BattleAdventurer): string {
  const s = a.status;
  return [
    s.burn && "🔥",
    s.slow && "💧",
    s.poison && "☠️",
    s.stun > 0 && "⚡",
    (s.vulnerable || s.armorBreak) && "🌑",
    s.root > 0 && "🕸️",
  ]
    .filter(Boolean)
    .join("");
}

function ProgressRing({ ratio, label }: { ratio: number; label: string }) {
  return (
    <div className="mb-0.5 flex items-center gap-0.5 rounded bg-black/70 px-1 text-[9px] font-bold text-white">
      {label}
      <div className="h-1 w-6 overflow-hidden rounded bg-zinc-700">
        <div className="h-full bg-sky-400" style={{ width: `${ratio * 100}%` }} />
      </div>
    </div>
  );
}

function UnitSprite({
  u,
  tile,
  wallH,
  now,
  disarm,
}: {
  u: BattleUnit;
  tile: number;
  wallH: number;
  now: number;
  /** 도적이 해제 중이면 진행률 0~1 */
  disarm: number | null;
}) {
  const flashing = now - u.actAt < 0.25;
  const hurt = now - u.hitAt < 0.15;
  if (u.type === "trap") {
    const spent = u.disarmed || u.used;
    const z = u.form === "wall" ? wallH + 2 : 1;
    return (
      <>
        <FlatIcon x={u.home.x} y={u.home.y} tile={tile} z={z} dim={spent}>
          <span
            className={`relative rounded-md px-0.5 ring-2 ${TIER_RING[String(u.tier)]} ${
              flashing ? "scale-125 bg-orange-500/70" : "bg-black/50"
            } ${u.hidden ? "opacity-50" : ""} transition-transform`}
          >
            {u.emoji}
            {u.disarmed && <span className="absolute -right-2 -top-2 text-[0.6em]">🔧</span>}
            <span className="absolute -bottom-2 left-1/2 flex -translate-x-1/2">
              <StarTag tier={u.tier} tile={tile} />
            </span>
          </span>
        </FlatIcon>
        {disarm !== null && (
          <Sprite x={u.home.x} y={u.home.y} tile={tile} z={z + 4}>
            <div className="mb-1 flex items-center gap-0.5 rounded bg-red-950/90 px-1 py-0.5 text-white ring-1 ring-red-500" style={{ fontSize: Math.max(8, tile * 0.18) }}>
              🔓
              <div className="h-1.5 overflow-hidden rounded bg-zinc-700" style={{ width: tile * 0.6 }}>
                <div className="h-full bg-gradient-to-r from-red-500 to-amber-400" style={{ width: `${disarm * 100}%` }} />
              </div>
            </div>
          </Sprite>
        )}
      </>
    );
  }
  if (!u.alive) {
    return (
      <FlatIcon x={u.x} y={u.y} tile={tile} z={1} dim>
        <span style={{ fontSize: tile * 0.35 }}>🪦</span>
      </FlatIcon>
    );
  }
  return (
    <Sprite x={u.x} y={u.y} tile={tile} z={u.form === "air" ? tile * 0.45 : 0}>
      {!u.hidden && (
        <>
          <StarTag tier={u.tier} tile={tile} />
          <HpBar ratio={u.hp / u.maxHp} tone="amber" width={tile * 0.7} />
        </>
      )}
      <span
        className={`rounded-full px-1 ring-2 ${TIER_RING[String(u.tier)]} ${hurt ? "bg-red-600/70" : "bg-black/40"} ${
          flashing ? "scale-125" : ""
        } transition-transform`}
        style={{ fontSize: tile * 0.5 }}
      >
        {u.hidden ? "🎁" : u.emoji}
      </span>
    </Sprite>
  );
}

function AdvSprite({ a, tile, now, index }: { a: BattleAdventurer; tile: number; now: number; index: number }) {
  if (!a.spawned) return null;
  if (!a.alive) {
    return (
      <FlatIcon x={a.x} y={a.y} tile={tile} z={1} dim>
        <span style={{ fontSize: tile * 0.35 }}>💀</span>
      </FlatIcon>
    );
  }
  const hurt = now - a.hitAt < 0.15;
  const offset = ((index % 3) - 1) * tile * 0.12;
  return (
    <Sprite x={a.x + offset / tile} y={a.y} tile={tile}>
      {a.disarm && <ProgressRing ratio={1 - a.disarm.left / a.disarm.total} label="🔧" />}
      {a.investigate && <ProgressRing ratio={1 - a.investigate.left / Math.max(0.01, a.investigate.total)} label="🔍" />}
      <span className="whitespace-nowrap leading-none drop-shadow-[0_1px_1px_#000]" style={{ fontSize: Math.max(9, tile * 0.2) }}>
        {statusIcons(a)}
      </span>
      <HpBar ratio={a.hp / a.maxHp} tone={a.hp / a.maxHp > 0.35 ? "green" : "red"} width={tile * 0.7} />
      <span
        className={`rounded-full px-0.5 ${hurt ? "bg-red-600/80" : "bg-sky-900/60"} ring-1 ring-sky-300/70`}
        style={{ fontSize: tile * 0.48 }}
      >
        {a.emoji}
      </span>
    </Sprite>
  );
}

const FX_COLOR: Record<string, string> = {
  dmg: "text-red-400",
  dot: "text-lime-300",
  heal: "text-emerald-300",
  info: "text-amber-200",
  boom: "text-white",
  weak: "text-red-500",
};

function BattleLayer({ battle, tile, wallH }: { battle: BattleState; tile: number; wallH: number; frame: number }) {
  const now = battle.time;
  const disarming = new Map<string, number>();
  for (const a of battle.advs) if (a.alive && a.disarm) disarming.set(a.disarm.uid, 1 - a.disarm.left / Math.max(0.01, a.disarm.total));
  return (
    <>
      <VfxLayer vfx={battle.vfx} tile={tile} now={now} W={battle.stage.width * tile} H={battle.stage.height * tile} />
      {battle.units.map((u) => (
        <UnitSprite key={u.uid} u={u} tile={tile} wallH={wallH} now={now} disarm={disarming.get(u.uid) ?? null} />
      ))}
      {battle.advs.map((a, i) => (
        <AdvSprite key={a.id} a={a} tile={tile} now={now} index={i} />
      ))}
      {battle.fx.map((f) => {
        const age = now - f.born;
        const weak = f.tone === "weak";
        const pop = weak ? 1 + Math.max(0, 0.35 - age) * 1.6 : 1;
        return (
          <Sprite key={f.id} x={f.x} y={f.y} tile={tile} z={tile * (0.6 + age * 0.9)}>
            <span
              className={`whitespace-nowrap font-black drop-shadow-[0_1px_1px_#000] ${FX_COLOR[f.tone]} ${weak ? "[text-shadow:0_0_6px_#ef4444]" : ""}`}
              style={{
                fontSize: f.tone === "boom" ? tile * 0.6 : Math.max(10, tile * (weak ? 0.36 : 0.26)) * pop,
                opacity: 1 - age / FX_LIFE,
              }}
            >
              {f.text}
            </span>
          </Sprite>
        );
      })}
      {battle.vfx.map((v) => (v.kind === "banner" ? <Banner key={v.id} v={v} tile={tile} now={now} /> : null))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 시각 연출 (투사체 · 폭발 · 연쇄 번개 · 배너)                           */
/* ------------------------------------------------------------------ */

function VfxLayer({ vfx, tile, now, W, H }: { vfx: readonly BattleVfx[]; tile: number; now: number; W: number; H: number }) {
  const c = (p: Point) => ({ cx: (p.x + 0.5) * tile, cy: (p.y + 0.5) * tile });
  return (
    <svg
      className="pointer-events-none absolute left-0 top-0 overflow-visible"
      width={W}
      height={H}
      style={{ transform: `translateZ(${Math.round(tile * 0.25)}px)` }}
    >
      {vfx.map((v) => {
        const t = Math.min(1, (now - v.born) / VFX_LIFE[v.kind]);
        if (v.kind === "projectile") {
          const a = c(v.from);
          const b = c(v.to);
          const x = a.cx + (b.cx - a.cx) * t;
          const y = a.cy + (b.cy - a.cy) * t;
          const tx = a.cx + (b.cx - a.cx) * Math.max(0, t - 0.35);
          const ty = a.cy + (b.cy - a.cy) * Math.max(0, t - 0.35);
          return (
            <g key={v.id} opacity={1 - t * 0.3}>
              <line x1={tx} y1={ty} x2={x} y2={y} stroke={v.color} strokeWidth={tile * 0.08} strokeLinecap="round" opacity={0.55} />
              <circle cx={x} cy={y} r={tile * 0.11} fill={v.color} style={{ filter: `drop-shadow(0 0 4px ${v.color})` }} />
            </g>
          );
        }
        if (v.kind === "explosion") {
          const { cx, cy } = c(v.at);
          const r = tile * v.radius * (0.35 + 0.65 * t);
          return (
            <g key={v.id} opacity={1 - t}>
              <circle cx={cx} cy={cy} r={r} fill={v.color} fillOpacity={0.28} />
              <circle cx={cx} cy={cy} r={r} fill="none" stroke={v.color} strokeWidth={tile * 0.07} />
              <circle cx={cx} cy={cy} r={r * 0.4} fill="#fff" fillOpacity={0.5 * (1 - t)} />
            </g>
          );
        }
        if (v.kind === "chain") {
          // 지그재그 번개 선
          const pts: string[] = [];
          for (let i = 0; i < v.points.length - 1; i++) {
            const a = c(v.points[i]);
            const b = c(v.points[i + 1]);
            const segs = 5;
            for (let k = 0; k <= segs; k++) {
              const f = k / segs;
              const jitter = k === 0 || k === segs ? 0 : Math.sin((v.id + i * 7 + k * 13) * 12.9898 + now * 40) * tile * 0.16;
              const dx = b.cx - a.cx;
              const dy = b.cy - a.cy;
              const len = Math.hypot(dx, dy) || 1;
              pts.push(`${a.cx + dx * f + (-dy / len) * jitter},${a.cy + dy * f + (dx / len) * jitter}`);
            }
          }
          return (
            <g key={v.id} opacity={1 - t * 0.8}>
              <polyline points={pts.join(" ")} fill="none" stroke="#fde047" strokeWidth={tile * 0.1} strokeLinejoin="round" opacity={0.45} />
              <polyline points={pts.join(" ")} fill="none" stroke="#fffbeb" strokeWidth={tile * 0.035} strokeLinejoin="round" />
            </g>
          );
        }
        return null;
      })}
    </svg>
  );
}

function Banner({ v, tile, now }: { v: Extract<BattleVfx, { kind: "banner" }>; tile: number; now: number }) {
  const age = now - v.born;
  const life = VFX_LIFE.banner;
  const scale = age < 0.18 ? 0.6 + (age / 0.18) * 0.6 : 1.2 - Math.min(0.2, (age - 0.18) * 0.5);
  const opacity = age > life - 0.4 ? Math.max(0, (life - age) / 0.4) : 1;
  const tone =
    v.tone === "mimic"
      ? "bg-red-600 text-white ring-red-300"
      : v.tone === "warp"
        ? "bg-violet-600 text-white ring-violet-300"
        : "bg-amber-400 text-zinc-950 ring-amber-200";
  return (
    <Sprite x={v.at.x} y={v.at.y} tile={tile} z={tile * 1.3}>
      <span
        className={`whitespace-nowrap rounded-lg px-2 py-0.5 font-black shadow-xl ring-2 ${tone}`}
        style={{ fontSize: Math.max(12, tile * 0.34), transform: `scale(${scale})`, opacity }}
      >
        {v.text}
      </span>
    </Sprite>
  );
}
