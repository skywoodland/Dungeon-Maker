"use client";

import { memo, type CSSProperties, type ReactNode } from "react";
import type { StageDef, TileChar } from "../types/game";
import { getTile } from "../data/stages";
import type { UnitInstance } from "../engine/fusion";
import type { BattleAdventurer, BattleState, BattleUnit } from "../engine/battle";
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
          <span className={`rounded-md bg-black/50 px-0.5 ring-2 ${TIER_RING[String(u.tier)]} ${u.form === "ambush" ? "opacity-70" : ""}`}>
            {u.emoji}
          </span>
        </FlatIcon>,
      );
    } else {
      out.push(
        <Sprite key={uid} x={p.x} y={p.y} tile={tile} z={u.form === "air" ? tile * 0.45 : 0}>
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

function statusIcons(a: BattleAdventurer): string {
  const s = a.status;
  return [
    s.burn && "🔥",
    s.poison && "☠️",
    s.slow && "❄️",
    s.stun > 0 && "💫",
    s.root > 0 && "🕸️",
    s.vulnerable && "🌑",
    s.armorBreak && "🛡️‍💥",
    s.atkDown && "🐌",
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

function UnitSprite({ u, tile, wallH, now }: { u: BattleUnit; tile: number; wallH: number; now: number }) {
  const flashing = now - u.actAt < 0.25;
  const hurt = now - u.hitAt < 0.15;
  if (u.type === "trap") {
    const spent = u.disarmed || u.used;
    return (
      <FlatIcon x={u.home.x} y={u.home.y} tile={tile} z={u.form === "wall" ? wallH + 2 : 1} dim={spent}>
        <span
          className={`relative rounded-md px-0.5 ring-2 ${TIER_RING[String(u.tier)]} ${
            flashing ? "scale-125 bg-orange-500/70" : "bg-black/50"
          } ${u.hidden ? "opacity-50" : ""} transition-transform`}
        >
          {u.emoji}
          {u.disarmed && <span className="absolute -right-2 -top-2 text-[0.6em]">🔧</span>}
        </span>
      </FlatIcon>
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
      {!u.hidden && <HpBar ratio={u.hp / u.maxHp} tone="amber" width={tile * 0.7} />}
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
      <span className="text-[9px] leading-none">{statusIcons(a)}</span>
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
};

function BattleLayer({ battle, tile, wallH }: { battle: BattleState; tile: number; wallH: number; frame: number }) {
  const now = battle.time;
  return (
    <>
      {battle.units.map((u) => (
        <UnitSprite key={u.uid} u={u} tile={tile} wallH={wallH} now={now} />
      ))}
      {battle.advs.map((a, i) => (
        <AdvSprite key={a.id} a={a} tile={tile} now={now} index={i} />
      ))}
      {battle.fx.map((f) => {
        const age = now - f.born;
        return (
          <Sprite key={f.id} x={f.x} y={f.y} tile={tile} z={tile * (0.6 + age * 0.9)}>
            <span
              className={`whitespace-nowrap font-black drop-shadow-[0_1px_1px_#000] ${FX_COLOR[f.tone]}`}
              style={{ fontSize: f.tone === "boom" ? tile * 0.6 : Math.max(10, tile * 0.26), opacity: 1 - age / 0.9 }}
            >
              {f.text}
            </span>
          </Sprite>
        );
      })}
    </>
  );
}
