"use client";

import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { FastForward, Lock, Pause, Play, Sparkles, Swords, Trash2 } from "lucide-react";
import type { StageDef } from "../types/game";
import { RECIPES } from "../data/recipes";
import { FORM_LABEL } from "../engine/describe";
import { createBasicUnit, tierShort, type UnitInstance } from "../engine/fusion";
import {
  BATTLE_TIME_LIMIT,
  TICK_MS,
  createBattle,
  stepBattle,
  unitReport,
  type BattleSpeed,
  type BattleState,
} from "../engine/battle";
import { tileKey, type Point } from "../engine/pathfinding";
import {
  TREASURE_UID,
  canPlaceAt,
  isImmobileUnit,
  occupiedKeys,
  placeableTiles,
  slotUsage,
  unitReach,
  validateDungeon,
  type PlaceKind,
  type PlacementMap,
} from "../engine/placement";
import { CodexModal } from "./CodexModal";
import { DungeonBoard } from "./DungeonBoard";
import { TierBadge } from "./ui";

interface Props {
  stage: StageDef;
  units: UnitInstance[];
  setUnits: Dispatch<SetStateAction<UnitInstance[]>>;
  placements: PlacementMap;
  setPlacements: Dispatch<SetStateAction<PlacementMap>>;
  /** 전투 진행 여부를 상위(탭 잠금)에 알린다 */
  onBattleChange: (active: boolean) => void;
  onNextStage: (() => void) | null;
  /** 스테이지 처음부터 (재료 재지급 · 유닛/배치 초기화) */
  onRestartStage: () => void;
  /** 전투 종료 시 1회 호출 — 클리어 기록 저장용 */
  onBattleEnd: (result: "victory" | "defeat") => void;
}

type Selection = { kind: "treasure" } | { kind: "unit"; uid: string } | null;

interface Notice {
  id: number;
  text: string;
  tone: "warn" | "info" | "good";
}

/** 보드 컨테이너 폭에 맞춘 타일 크기 */
function useTileSize(cols: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [tile, setTile] = useState(48);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setTile(Math.max(24, Math.min(58, Math.floor((el.clientWidth - 24) / cols))));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cols]);
  return { ref, tile };
}

export function DungeonScreen({
  stage,
  units,
  setUnits,
  placements,
  setPlacements,
  onBattleChange,
  onNextStage,
  onRestartStage,
  onBattleEnd,
}: Props) {
  const [selection, setSelection] = useState<Selection>(null);
  const [hover, setHover] = useState<Point | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [blocked, setBlocked] = useState<Set<number> | null>(null);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [frame, setFrame] = useState(0);
  const [speed, setSpeed] = useState<BattleSpeed>(1);
  const [paused, setPaused] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);
  const reportedRef = useRef<BattleState | null>(null);
  const { ref: boardRef, tile } = useTileSize(stage.width);

  const locked = battle !== null;
  const unitById = useMemo(() => new Map(units.map((u) => [u.uid, u])), [units]);
  const usage = slotUsage(stage, placements, units);
  const inventory = units.filter((u) => !placements[u.uid]);
  const placed = units.filter((u) => placements[u.uid]);
  const occupied = useMemo(() => occupiedKeys(placements), [placements]);
  const selectedUnit = selection?.kind === "unit" ? (unitById.get(selection.uid) ?? null) : null;
  const selectedKind: PlaceKind | null =
    selection?.kind === "treasure" ? "treasure" : selectedUnit ? (selectedUnit.form as PlaceKind) : null;

  const notify = (text: string, tone: Notice["tone"] = "info") => setNotice((p) => ({ id: (p?.id ?? 0) + 1, text, tone }));
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 3200);
    return () => clearTimeout(t);
  }, [notice]);

  /* ---------------- 전투 루프 (50ms 틱, 2배속은 틱 2회) ---------------- */
  useEffect(() => {
    if (!battle || battle.result || paused) return;
    const id = setInterval(() => {
      for (let i = 0; i < speed && !battle.result; i++) stepBattle(battle);
      setFrame((f) => f + 1);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [battle, speed, paused]);

  // 전투 종료 → 상위에 결과 1회 통지 (세이브 연동)
  const result = battle?.result ?? null;
  useEffect(() => {
    if (!battle || !result || reportedRef.current === battle) return;
    reportedRef.current = battle;
    onBattleEnd(result);
  }, [battle, result, onBattleEnd]);

  /* ---------------- 하이라이트 ---------------- */
  const placeable = useMemo(() => {
    if (locked || !selectedKind) return null;
    return new Set(placeableTiles(stage, selectedKind, occupied).map((p) => tileKey(p.x, p.y)));
  }, [locked, selectedKind, stage, occupied]);

  const hoverUnit = useMemo(() => {
    if (!hover) return null;
    for (const [uid, p] of Object.entries(placements)) if (p.x === hover.x && p.y === hover.y) return unitById.get(uid) ?? null;
    return null;
  }, [hover, placements, unitById]);

  const reach = useMemo(() => {
    if (!hover) return null;
    if (selectedUnit && !locked && placeable?.has(tileKey(hover.x, hover.y))) return unitReach(stage, selectedUnit, hover);
    if (hoverUnit) return unitReach(stage, hoverUnit, placements[hoverUnit.uid]);
    return null;
  }, [hover, selectedUnit, locked, placeable, hoverUnit, stage, placements]);

  const preview = useMemo(() => (locked ? null : validateDungeon(stage, placements, units)), [locked, stage, placements, units]);
  const zones = battle ? new Set(battle.zones.flatMap((z) => z.list.map((p) => tileKey(p.x, p.y)))) : null;

  const highlights = {
    placeable,
    reach,
    path: preview && preview.ok ? preview.path : null,
    hover,
    hoverInvalid: !!(hover && placeable && !placeable.has(tileKey(hover.x, hover.y)) && !hoverUnit),
    blocked,
    zones,
  };

  /* ---------------- 배치 / 회수 ---------------- */
  const retrieveAt = (p: Point): boolean => {
    const entry = Object.entries(placements).find(([, q]) => q.x === p.x && q.y === p.y);
    if (!entry) return false;
    const [uid] = entry;
    setPlacements((prev) => {
      const next = { ...prev };
      delete next[uid];
      return next;
    });
    setBlocked(null);
    const u = unitById.get(uid);
    notify(uid === TREASURE_UID ? "💰 보물상자를 회수했습니다." : `↩️ ${u?.emoji} ${u?.name} 회수`);
    return true;
  };

  const canSelectUnit = (u: UnitInstance) =>
    u.type === "trap" ? usage.trap < usage.trapMax : usage.monster < usage.monsterMax;

  const onTileClick = (p: Point) => {
    if (locked) return;
    if (occupied.has(tileKey(p.x, p.y))) {
      retrieveAt(p);
      return;
    }
    if (!selection || !selectedKind) return;
    if (!canPlaceAt(stage, selectedKind, p.x, p.y, occupied)) {
      notify(
        selectedKind === "wall" ? "[벽면] 함정은 통로와 맞닿은 벽 타일에만 설치할 수 있습니다." : "빈 바닥 타일에만 배치할 수 있습니다. (침입구 제외)",
        "warn",
      );
      return;
    }
    if (selectedUnit && !canSelectUnit(selectedUnit)) {
      notify(`${selectedUnit.type === "trap" ? "함정" : "몬스터"} 슬롯이 가득 찼습니다.`, "warn");
      return;
    }
    const uid = selection.kind === "treasure" ? TREASURE_UID : selection.uid;
    setPlacements((prev) => ({ ...prev, [uid]: p }));
    setBlocked(null);
    setSelection(null);
  };

  const onTileContext = (p: Point) => {
    if (!locked) retrieveAt(p);
  };

  const clearAll = () => {
    setPlacements({});
    setSelection(null);
    setBlocked(null);
  };

  /** 조합을 건너뛰고 체험할 수 있는 ★1 샘플 세트 */
  const giveSamples = () => {
    const pick = (ids: string[]) => ids.map((id) => RECIPES.find((r) => r.id === id)).filter((r) => !!r);
    const traps = RECIPES.filter((r) => r.type === "trap");
    const mons = RECIPES.filter((r) => r.type === "monster");
    const set = [
      ...pick(["fake_chest"]),
      ...traps.filter((r) => r.form === "floor").slice(0, 1),
      ...traps.filter((r) => r.form === "wall").slice(0, 1),
      ...traps.filter((r) => r.form === "ambush").slice(0, 1),
      ...mons.filter((r) => r.form === "ground").slice(0, 2),
      ...mons.filter((r) => r.form === "air").slice(0, 1),
    ];
    setUnits((prev) => [...set.map((r) => createBasicUnit(r)), ...prev]);
    notify("🧪 체험용 ★1 유닛 세트를 받았습니다.", "good");
  };

  /* ---------------- 던전 오픈 ---------------- */
  const openDungeon = () => {
    const v = validateDungeon(stage, placements, units);
    if (!v.ok) {
      notify(`⛔ ${v.reason}`, "warn");
      if (v.blockedBy?.length) setBlocked(new Set(v.blockedBy.map((uid) => tileKey(placements[uid].x, placements[uid].y))));
      return;
    }
    setSelection(null);
    setBlocked(null);
    setPaused(false);
    setBattle(createBattle(stage, units, placements));
    setFrame(0);
    onBattleChange(true);
  };

  const exitBattle = () => {
    setBattle(null);
    onBattleChange(false);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <b>
            {stage.stage}. {stage.name}
          </b>
          <span className="text-zinc-400">{stage.description}</span>
        </div>

        <div ref={boardRef} className="relative">
          <DungeonBoard
            stage={stage}
            tile={tile}
            placements={placements}
            unitById={unitById}
            battle={battle}
            frame={frame}
            highlights={highlights}
            onTileClick={onTileClick}
            onTileContext={onTileContext}
            onHover={setHover}
          />
          {battle && <BattleTopBar battle={battle} speed={speed} setSpeed={setSpeed} paused={paused} setPaused={setPaused} />}
          {battle && <LiveLog battle={battle} />}
        </div>

        <Legend />
        {hoverUnit && <HoverInfo unit={hoverUnit} />}
        {!hoverUnit && selectedUnit && <HoverInfo unit={selectedUnit} />}
      </div>

      <aside className="space-y-3 lg:sticky lg:top-28 lg:self-start">
        {battle ? (
          <BattlePanel battle={battle} />
        ) : (
          <>
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3">
              <div className="mb-2 grid grid-cols-3 gap-2 text-center text-xs">
                <SlotCounter label="보물상자" value={placements[TREASURE_UID] ? 1 : 0} max={1} required />
                <SlotCounter label="함정" value={usage.trap} max={usage.trapMax} />
                <SlotCounter label="몬스터" value={usage.monster} max={usage.monsterMax} />
              </div>
              <button
                type="button"
                onClick={openDungeon}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-700 to-orange-600 py-2.5 font-bold shadow-lg shadow-red-950 hover:from-red-600 hover:to-orange-500"
              >
                <Swords size={18} /> 던전 오픈
              </button>
              <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
                오픈 시 A* 로 침입구 → 보물상자 경로를 검증합니다. 움직이지 않는 포탑형 몬스터는 통로를 점유하니 길을 완전히 막지 마세요.
                {preview && !preview.ok && placements[TREASURE_UID] && <b className="block text-red-400">현재 경로가 막혀 있습니다!</b>}
              </p>
            </section>

            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3">
              <h3 className="mb-2 flex items-center justify-between text-sm font-semibold">
                <span>🎒 인벤토리</span>
                <span className="text-[11px] font-normal text-zinc-500">클릭 → 타일 배치 · 우클릭/재클릭 회수</span>
              </h3>
              <ul className="max-h-[42vh] space-y-1.5 overflow-y-auto pr-1">
                {!placements[TREASURE_UID] && (
                  <InventoryItem
                    emoji="💰"
                    name="보물상자 (필수)"
                    sub="빈 바닥 타일 · 모험가의 목표"
                    active={selection?.kind === "treasure"}
                    onClick={() => setSelection(selection?.kind === "treasure" ? null : { kind: "treasure" })}
                    highlight
                  />
                )}
                {inventory.map((u) => {
                  const ok = canSelectUnit(u);
                  return (
                    <InventoryItem
                      key={u.uid}
                      emoji={u.emoji}
                      name={u.name}
                      tier={u}
                      sub={`${FORM_LABEL[u.form]}${isImmobileUnit(u) ? " · 고정형(통로 점유)" : ""}`}
                      disabled={!ok}
                      active={selection?.kind === "unit" && selection.uid === u.uid}
                      onClick={() => {
                        if (!ok) return notify(`${u.type === "trap" ? "함정" : "몬스터"} 슬롯이 가득 찼습니다.`, "warn");
                        setSelection(selection?.kind === "unit" && selection.uid === u.uid ? null : { kind: "unit", uid: u.uid });
                      }}
                    />
                  );
                })}
                {inventory.length === 0 && (
                  <li className="rounded-lg border border-dashed border-zinc-700 p-3 text-center text-xs text-zinc-500">
                    배치할 유닛이 없습니다. 조합 작업장에서 유닛을 만들어 오세요.
                    {units.length === 0 && (
                      <button
                        type="button"
                        onClick={giveSamples}
                        className="mt-2 flex w-full items-center justify-center gap-1 rounded-md bg-zinc-800 py-1.5 text-zinc-300 hover:bg-zinc-700"
                      >
                        <Sparkles size={12} /> 체험용 ★1 유닛 받기
                      </button>
                    )}
                  </li>
                )}
              </ul>
            </section>

            {placed.length > 0 && (
              <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3">
                <h3 className="mb-2 flex items-center justify-between text-sm font-semibold">
                  <span>📍 배치됨 ({placed.length})</span>
                  <button type="button" onClick={clearAll} className="flex items-center gap-1 text-xs text-zinc-400 hover:text-red-300">
                    <Trash2 size={12} /> 전체 회수
                  </button>
                </h3>
                <ul className="flex flex-wrap gap-1.5">
                  {placed.map((u) => (
                    <li key={u.uid}>
                      <button
                        type="button"
                        onClick={() => retrieveAt(placements[u.uid])}
                        className="rounded-md bg-zinc-800 px-2 py-1 text-xs hover:bg-red-900/60"
                        title="클릭해서 회수"
                      >
                        {u.emoji} {u.name} ✕
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </aside>

      {battle?.result && !codexOpen && (
        <ResultModal
          battle={battle}
          onRetry={exitBattle}
          onRestart={() => {
            exitBattle();
            onRestartStage();
          }}
          onNext={onNextStage}
          onCodex={() => setCodexOpen(true)}
        />
      )}
      {codexOpen && <CodexModal onClose={() => setCodexOpen(false)} />}

      {notice && (
        <div
          key={notice.id}
          role="status"
          onClick={() => setNotice(null)}
          className={`fixed bottom-4 left-1/2 z-50 max-w-[92vw] -translate-x-1/2 cursor-pointer rounded-xl px-4 py-2.5 text-sm font-medium shadow-xl ${
            notice.tone === "warn" ? "bg-red-700 text-white" : notice.tone === "good" ? "bg-emerald-600 text-white" : "bg-zinc-700"
          }`}
        >
          {notice.text}
        </div>
      )}
    </div>
  );
}

/* ================================================================== */
/* 하위 컴포넌트                                                        */
/* ================================================================== */

function SlotCounter({ label, value, max, required }: { label: string; value: number; max: number; required?: boolean }) {
  const full = value >= max;
  return (
    <div
      className={`rounded-lg px-2 py-1.5 ring-1 ${
        required ? (full ? "bg-emerald-900/40 ring-emerald-600" : "bg-red-950/50 ring-red-700") : full ? "bg-amber-900/30 ring-amber-700" : "bg-zinc-800 ring-zinc-700"
      }`}
    >
      <div className="text-zinc-400">{label}</div>
      <div className="text-base font-bold">
        {value}
        <span className="text-zinc-500">/{max}</span>
      </div>
    </div>
  );
}

function InventoryItem({
  emoji,
  name,
  sub,
  tier,
  active,
  disabled,
  highlight,
  onClick,
}: {
  emoji: string;
  name: string;
  sub: string;
  tier?: UnitInstance;
  active?: boolean;
  disabled?: boolean;
  highlight?: boolean;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left ring-1 transition ${
          active
            ? "bg-emerald-900/50 ring-emerald-400"
            : disabled
              ? "cursor-not-allowed bg-zinc-900 opacity-40 ring-zinc-800"
              : highlight
                ? "bg-amber-950/50 ring-amber-600 hover:bg-amber-900/50"
                : "bg-zinc-800/70 ring-zinc-700 hover:bg-zinc-800"
        }`}
      >
        <span className="text-xl">{emoji}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 truncate text-sm font-medium">
            {tier && <TierBadge tier={tier.tier} />}
            <span className="truncate">{name}</span>
          </span>
          <span className="block truncate text-[11px] text-zinc-400">{sub}</span>
        </span>
      </button>
    </li>
  );
}

function Legend() {
  const items: [string, string][] = [
    ["bg-emerald-400/30 ring-1 ring-emerald-400", "배치 가능"],
    ["bg-red-500/50", "공격·발동 범위"],
    ["bg-amber-400/40", "반응·시야 범위"],
    ["bg-sky-300", "예상 침입 경로"],
    ["bg-violet-800", "페이크 룸"],
  ];
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-zinc-400">
      {items.map(([c, l]) => (
        <li key={l} className="flex items-center gap-1">
          <span className={`inline-block h-2.5 w-2.5 rounded-sm ${c}`} />
          {l}
        </li>
      ))}
      <li>🚪 침입구 · 금빛 원 = 코어(보물상자 추천 위치)</li>
    </ul>
  );
}

function HoverInfo({ unit }: { unit: UnitInstance }) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 text-xs text-zinc-300">
      <div className="mb-1 flex items-center gap-2 text-sm font-semibold">
        <TierBadge tier={unit.tier} /> {unit.emoji} {unit.name}
        <span className="text-[11px] font-normal text-zinc-500">{FORM_LABEL[unit.form]}</span>
      </div>
      <p className="leading-relaxed text-zinc-400">{unit.description}</p>
    </div>
  );
}

function BattleTopBar({
  battle,
  speed,
  setSpeed,
  paused,
  setPaused,
}: {
  battle: BattleState;
  speed: BattleSpeed;
  setSpeed: (s: BattleSpeed) => void;
  paused: boolean;
  setPaused: (p: boolean) => void;
}) {
  const left = Math.max(0, BATTLE_TIME_LIMIT - battle.time);
  const ratio = left / BATTLE_TIME_LIMIT;
  return (
    <div className="absolute inset-x-2 top-2 z-20 flex items-center gap-2 rounded-xl bg-black/70 px-3 py-1.5 text-xs backdrop-blur">
      <Lock size={12} className="text-zinc-400" />
      <span className="font-semibold text-zinc-300">관전 모드</span>
      <div className="mx-1 h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
        <div
          className={`h-full ${ratio > 0.33 ? "bg-sky-500" : "bg-red-500"}`}
          style={{ width: `${ratio * 100}%`, transition: "width 100ms linear" }}
        />
      </div>
      <span className={`w-12 text-right font-mono font-bold ${left < 15 ? "text-red-400" : ""}`}>{left.toFixed(1)}s</span>
      <button
        type="button"
        onClick={() => setPaused(!paused)}
        disabled={!!battle.result}
        className="rounded-md bg-zinc-800 p-1 hover:bg-zinc-700 disabled:opacity-40"
        aria-label={paused ? "재개" : "일시정지"}
      >
        {paused ? <Play size={14} /> : <Pause size={14} />}
      </button>
      <button
        type="button"
        onClick={() => setSpeed(speed === 1 ? 2 : 1)}
        className={`flex items-center gap-0.5 rounded-md px-2 py-1 font-bold ${speed === 2 ? "bg-orange-600" : "bg-zinc-800 hover:bg-zinc-700"}`}
      >
        <FastForward size={12} /> {speed}x
      </button>
    </div>
  );
}

function BattlePanel({ battle }: { battle: BattleState }) {
  const rows = unitReport(battle);
  const logRef = useRef<HTMLUListElement>(null);
  const lastLog = battle.log[battle.log.length - 1]?.id;
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastLog]);

  return (
    <>
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3">
        <h3 className="mb-2 text-sm font-semibold">🧑‍🤝‍🧑 침입 파티</h3>
        <ul className="space-y-1">
          {battle.advs.map((a) => (
            <li key={a.id} className={`flex items-center gap-2 text-xs ${a.alive ? "" : "opacity-40"}`}>
              <span className="w-5 text-base">{a.alive ? a.emoji : "💀"}</span>
              <span className="w-16 truncate">{a.name}</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full ${a.hp / a.maxHp > 0.35 ? "bg-emerald-500" : "bg-red-500"}`}
                  style={{ width: `${(a.hp / a.maxHp) * 100}%` }}
                />
              </div>
              <span className="w-14 text-right font-mono text-[10px] text-zinc-400">
                {!a.spawned ? "대기" : `${Math.ceil(a.hp)}/${a.maxHp}`}
              </span>
              {a.def.heal && <span className="text-[10px] text-sky-300">🔮{a.healsLeft}</span>}
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3">
        <h3 className="mb-2 text-sm font-semibold">📊 배치 유닛 실시간 기록</h3>
        <StatsTable rows={rows} />
      </section>

      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3">
        <h3 className="mb-2 text-sm font-semibold">📜 전투 로그</h3>
        <ul ref={logRef} className="max-h-56 space-y-0.5 overflow-y-auto pr-1 text-[11px]">
          {battle.log.map((l) => (
            <li
              key={l.id}
              className={
                l.tone === "good" ? "text-emerald-300" : l.tone === "bad" ? "text-red-300" : l.tone === "legend" ? "text-amber-300" : "text-zinc-400"
              }
            >
              <span className="mr-1 font-mono text-zinc-600">{l.t.toFixed(1)}</span>
              {l.text}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function StatsTable({ rows }: { rows: ReturnType<typeof unitReport> }) {
  if (!rows.length) return <p className="text-xs text-zinc-500">배치된 함정·몬스터가 없습니다.</p>;
  return (
    <table className="w-full text-[11px]">
      <thead className="text-zinc-500">
        <tr>
          <th className="text-left font-normal">유닛</th>
          <th className="text-right font-normal">피해</th>
          <th className="text-right font-normal">발동</th>
          <th className="text-right font-normal">처치</th>
          <th className="text-right font-normal">상태</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.uid} className="border-t border-zinc-800">
            <td className="max-w-[120px] truncate py-0.5">
              <span className="mr-0.5 text-zinc-500">{tierShort(r.tier)}</span>
              {r.emoji} {r.name}
            </td>
            <td className="text-right font-mono">{Math.round(r.stats.damage)}</td>
            <td className="text-right font-mono">{r.stats.triggers}</td>
            <td className="text-right font-mono">{r.stats.kills}</td>
            <td className="text-right">
              {r.stats.disarmed ? (
                <span className="text-red-400" title={`${r.stats.disarmedBy}이(가) 해제`}>
                  🔧해제됨
                </span>
              ) : r.type === "monster" && !r.alive ? (
                <span className="text-zinc-500">처치됨</span>
              ) : (
                <span className="text-emerald-400">가동</span>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 보드 하단 — 최신 5줄 전투 로그 */
function LiveLog({ battle }: { battle: BattleState }) {
  const lines = battle.log.slice(-5);
  return (
    <ul className="pointer-events-none absolute inset-x-2 bottom-2 z-20 space-y-0.5 rounded-xl bg-black/65 px-3 py-1.5 text-[11px] backdrop-blur-sm sm:right-auto sm:max-w-[75%]">
      {lines.map((l, i) => (
        <li
          key={l.id}
          className={`truncate ${
            l.tone === "good" ? "text-emerald-300" : l.tone === "bad" ? "text-red-300" : l.tone === "legend" ? "text-amber-300" : "text-zinc-300"
          }`}
          style={{ opacity: 0.45 + (i + 1) / (lines.length * 1.8) }}
        >
          <span className="mr-1 font-mono text-zinc-500">{l.t.toFixed(1)}</span>
          {l.text}
        </li>
      ))}
    </ul>
  );
}

type ReportRow = ReturnType<typeof unitReport>[number];

function rowBadges(r: ReportRow, mvpUid: string | null) {
  const out: { label: string; cls: string; title: string }[] = [];
  if (r.uid === mvpUid) out.push({ label: "🏆 MVP", cls: "bg-amber-400 text-zinc-950", title: "이번 전투 최다 피해" });
  if (r.stats.disarmed)
    out.push({ label: "🔓 도적 해제됨", cls: "bg-red-900 text-red-100", title: `${r.stats.disarmedBy ?? "도적"}이(가) 해제` });
  if (r.stats.triggers === 0 && r.stats.damage <= 0 && r.stats.special === 0)
    out.push({ label: "⚠️ 미발동", cls: "bg-zinc-700 text-zinc-200", title: "전투 중 한 번도 발동·공격하지 못함" });
  return out;
}

/** 총 피해량 순위 가로 막대그래프 (단일 계열 → 단색 막대 + 직접 값 라벨) */
function DamageChart({ rows }: { rows: ReportRow[] }) {
  if (!rows.length) return <p className="py-4 text-center text-xs text-zinc-500">배치된 함정·몬스터가 없습니다.</p>;
  const max = Math.max(1, ...rows.map((r) => r.stats.damage));
  const total = rows.reduce((n, r) => n + r.stats.damage, 0);
  const mvpUid = rows[0].stats.damage > 0 ? rows[0].uid : null;
  return (
    <figure>
      <figcaption className="mb-2 flex items-baseline justify-between text-sm font-semibold text-zinc-200">
        <span>📊 배치 유닛 총 피해량 순위</span>
        <span className="text-[11px] font-normal text-zinc-400">합계 {Math.round(total).toLocaleString()}</span>
      </figcaption>
      <ol className="space-y-[2px]">
        {rows.map((r, i) => {
          const ratio = r.stats.damage / max;
          const badges = rowBadges(r, mvpUid);
          return (
            <li
              key={r.uid}
              className="group rounded-md px-1 py-1 hover:bg-zinc-800/60"
              title={`${tierShort(r.tier)} ${r.name} · 피해 ${Math.round(r.stats.damage)} · 발동 ${r.stats.triggers} · 처치 ${r.stats.kills}${
                total > 0 ? ` · 점유율 ${Math.round((r.stats.damage / total) * 100)}%` : ""
              }`}
            >
              <div className="mb-0.5 flex flex-wrap items-center gap-1 text-xs text-zinc-200">
                <span className="w-4 text-right font-mono text-zinc-500">{i + 1}</span>
                <span className="text-zinc-400">{tierShort(r.tier)}</span>
                <span className="truncate">
                  {r.emoji} {r.name}
                </span>
                {badges.map((b) => (
                  <span key={b.label} title={b.title} className={`rounded px-1 py-px text-[10px] font-bold ${b.cls}`}>
                    {b.label}
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2 pl-5">
                <div className="h-3 flex-1">
                  <div
                    className="h-full rounded-r bg-amber-400 transition-[width] duration-700 group-hover:bg-amber-300"
                    style={{ width: `${Math.max(ratio > 0 ? 1.5 : 0, ratio * 100)}%` }}
                  />
                </div>
                <span className="w-14 text-right font-mono text-[11px] tabular-nums text-zinc-300">{Math.round(r.stats.damage).toLocaleString()}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

function ResultModal({
  battle,
  onRetry,
  onRestart,
  onNext,
  onCodex,
}: {
  battle: BattleState;
  onRetry: () => void;
  onRestart: () => void;
  onNext: (() => void) | null;
  onCodex: () => void;
}) {
  const win = battle.result === "victory";
  const rows = unitReport(battle);
  const disarmed = rows.filter((r) => r.stats.disarmed).length;
  const btn = "flex flex-1 items-center justify-center gap-1 rounded-xl py-2.5 text-sm font-bold";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div
        className={`flex max-h-[92vh] w-full max-w-lg flex-col rounded-2xl border p-4 shadow-2xl ${
          win ? "border-amber-500 bg-zinc-900" : "border-red-800 bg-zinc-950"
        }`}
      >
        <h2 className={`text-center text-2xl font-black ${win ? "text-amber-300" : "text-red-400"}`}>
          {win ? "🏆 방어 성공!" : "💀 방어 실패"}
        </h2>
        <p className="mt-1 text-center text-sm text-zinc-300">
          Stage {battle.stage.stage}. {battle.stage.name} — {battle.resultReason}
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-lg bg-zinc-800 p-2">
            <div className="text-zinc-400">경과 시간</div>
            <b>{battle.time.toFixed(1)}s</b>
          </div>
          <div className="rounded-lg bg-zinc-800 p-2">
            <div className="text-zinc-400">처치</div>
            <b>
              {battle.advs.filter((a) => !a.alive).length}/{battle.advs.length}
            </b>
          </div>
          <div className="rounded-lg bg-zinc-800 p-2">
            <div className="text-zinc-400">도적 해제</div>
            <b className={disarmed ? "text-red-400" : ""}>{disarmed}개</b>
          </div>
        </div>
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto rounded-xl bg-black/30 p-2">
          <DamageChart rows={rows} />
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {win ? (
            <>
              {onNext ? (
                <button type="button" onClick={onNext} className={`${btn} bg-gradient-to-r from-amber-500 to-orange-600 text-zinc-950 hover:from-amber-400`}>
                  ➡️ 다음 난이도
                </button>
              ) : (
                <span className={`${btn} bg-emerald-800 text-emerald-100`}>🎉 전 스테이지 클리어!</span>
              )}
              <button type="button" onClick={onCodex} className={`${btn} bg-zinc-800 hover:bg-zinc-700`}>
                📖 조합표 보기
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={onRetry} className={`${btn} bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500`}>
                🔁 같은 배치로 수정 후 재도전
              </button>
              <button type="button" onClick={onRestart} className={`${btn} bg-zinc-800 hover:bg-zinc-700`}>
                🔄 스테이지 처음부터
              </button>
            </>
          )}
        </div>
        {win && (
          <button type="button" onClick={onRetry} className="mt-2 text-xs text-zinc-400 underline-offset-2 hover:text-zinc-200 hover:underline">
            배치 화면으로 돌아가기
          </button>
        )}
      </div>
    </div>
  );
}
