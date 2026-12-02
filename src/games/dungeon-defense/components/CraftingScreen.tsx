"use client";

import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { BookOpen, Dices } from "lucide-react";
import type { MaterialId } from "../types/game";
import { STAGES } from "../data/stages";
import {
  countFusablePairs,
  exchangeMaterials,
  fuseBasicMaterials,
  fuseUnits,
  generateStageMaterials,
  toMaterialItems,
  type MaterialItem,
  type UnitInstance,
} from "../engine/fusion";
import { MATERIAL_BY_ID } from "../data/materials";
import { MaterialBag } from "./MaterialBag";
import { ExchangeModal } from "./ExchangeModal";
import { FusionBench } from "./FusionBench";
import { CodexModal } from "./CodexModal";
import { UnitCard } from "./UnitCard";

/** 시드 고정 난수 — 첫 렌더(서버/클라이언트)가 항상 같은 재료를 갖도록 한다 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function initialMaterials(stageNo: number, seed: number, random?: () => number): MaterialItem[] {
  const stage = STAGES.find((s) => s.stage === stageNo) ?? STAGES[0];
  const ids = generateStageMaterials(stage.materialCount, random ?? mulberry32(stageNo * 7919 + seed));
  return toMaterialItems(ids, (i) => `m${stageNo}-${seed}-${i}`);
}

interface Toast {
  id: number;
  text: string;
  tone: "info" | "good" | "legend";
}

interface CraftingProps {
  stageNo: number;
  materials: MaterialItem[];
  setMaterials: Dispatch<SetStateAction<MaterialItem[]>>;
  units: UnitInstance[];
  setUnits: Dispatch<SetStateAction<UnitInstance[]>>;
  /** 스테이지 재료 재지급 (유닛·배치 초기화) */
  onLoadStage: (no: number) => void;
  /** 던전에 배치된 유닛 — 융합 재료로 쓰려면 먼저 회수해야 한다 */
  placedUids: ReadonlySet<string>;
  /** 선택 가능한 최고 스테이지 (클리어 기록 + 1, 테스트 모드면 전체) */
  maxUnlocked: number;
}

export function CraftingScreen({
  stageNo,
  materials,
  setMaterials,
  units,
  setUnits,
  onLoadStage,
  placedUids,
  maxUnlocked,
}: CraftingProps) {
  const [first, setFirst] = useState<string | null>(null);
  const [second, setSecond] = useState<string | null>(null);
  const [baseUid, setBaseUid] = useState<string | null>(null);
  const [subUid, setSubUid] = useState<string | null>(null);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  const stage = STAGES.find((s) => s.stage === stageNo) ?? STAGES[0];
  const base = units.find((u) => u.uid === baseUid) ?? null;
  const sub = units.find((u) => u.uid === subUid) ?? null;
  const pairCount = useMemo(() => countFusablePairs(materials.map((m) => m.id)), [materials]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = (text: string, tone: Toast["tone"] = "info") => 
    setToast((prev) => ({ id: (prev?.id ?? 0) + 1, text, tone }));

  const resetSelection = () => {
    setFirst(null);
    setSecond(null);
  };

  const loadStage = (no: number) => {
    onLoadStage(no);
    setBaseUid(null);
    setSubUid(null);
    resetSelection();
    notify(`${no}단계 재료가 지급되었습니다.`);
  };

  /* ---------------- 재료 가방 ---------------- */

  const pickMaterial = (uid: string) => {
    const item = materials.find((m) => m.uid === uid);
    if (!item) return;
    if (uid === first) return resetSelection();
    if (uid === second) return setSecond(null);
    const firstItem = materials.find((m) => m.uid === first);
    if (firstItem && fuseBasicMaterials(firstItem.id, item.id, () => "probe")) {
      setSecond(uid);
    } else {
      setFirst(uid);
      setSecond(null);
    }
  };

  const craftBasic = () => {
    const a = materials.find((m) => m.uid === first);
    const b = materials.find((m) => m.uid === second);
    if (!a || !b) return;
    const unit = fuseBasicMaterials(a.id, b.id);
    if (!unit) return;
    setMaterials((prev) => prev.filter((m) => m.uid !== a.uid && m.uid !== b.uid));
    setUnits((prev) => [unit, ...prev]);
    resetSelection();
    notify(`${unit.emoji} ${unit.name} (★1) 을(를) 만들었습니다!`, "good");
  };

  const doExchange = (give: string[], want: MaterialId) => {
    const next = exchangeMaterials(materials, give, want);
    if (!next) return;
    setMaterials(next);
    resetSelection();
    setExchangeOpen(false);
    notify(`🔄 재료 2개를 ${MATERIAL_BY_ID[want].emoji} ${MATERIAL_BY_ID[want].name}(으)로 교환했습니다.`);
  };

  /* ---------------- 융합 작업대 ---------------- */

  const pickUnit = (uid: string) => {
    if (placedUids.has(uid)) return notify("📍 던전에 배치된 유닛입니다. 배치 화면에서 먼저 회수하세요.");
    if (uid === baseUid) return setBaseUid(null);
    if (uid === subUid) return setSubUid(null);
    if (!baseUid) setBaseUid(uid);
    else setSubUid(uid);
  };

  const fuse = () => {
    if (!base || !sub) return;
    const result = fuseUnits(base, sub);
    if (!result.ok) return notify(result.reason);
    setUnits((prev) => [result.unit, ...prev.filter((u) => u.uid !== base.uid && u.uid !== sub.uid)]);
    setBaseUid(null);
    setSubUid(null);
    notify(
      result.kind === "legendary"
        ? `👑 전설 탄생! ${result.unit.emoji} ${result.unit.name}`
        : `${result.unit.emoji} ${result.unit.name} 완성!`,
      result.kind === "legendary" ? "legend" : "good",
    );
  };

  const closeExchange = useCallback(() => setExchangeOpen(false), []);
  const closeCodex = useCallback(() => setCodexOpen(false), []);

  /** 본체가 올라가 있으면 재료로 쓸 수 있는 유닛을 하이라이트 */
  const subCompatibility = (u: UnitInstance): boolean | undefined => {
    if (!base || u.uid === base.uid || sub) return undefined;
    return fuseUnits(base, u, () => "probe").ok;
  };

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
      {/* 상단 바 */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-zinc-400">스테이지</span>
          <select
            value={stageNo}
            onChange={(e) => loadStage(Number(e.target.value))}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5"
          >
            {STAGES.map((s) => (
              <option key={s.stage} value={s.stage} disabled={s.stage > maxUnlocked}>
                {s.stage > maxUnlocked ? "🔒 " : ""}
                {s.stage}. {s.name} (재료 {s.materialCount})
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => loadStage(stageNo)}
          className="flex items-center gap-1 rounded-lg bg-zinc-800 px-3 py-1.5 text-sm hover:bg-zinc-700"
        >
          <Dices size={14} /> 재료 다시 받기
        </button>
        <span className="text-xs text-zinc-500">현재 가방의 유효 1차 조합 쌍: {pairCount}</span>
        <button
          type="button"
          onClick={() => setCodexOpen(true)}
          className="ml-auto flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-semibold hover:bg-violet-500"
        >
          <BookOpen size={14} /> 전체 도감
        </button>
      </div>

      <p className="mb-4 text-sm text-zinc-400">
        <b className="text-zinc-200">{stage.name}</b> — {stage.description}
      </p>

      <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-4">
          <MaterialBag
            materials={materials}
            first={first}
            second={second}
            onPick={pickMaterial}
            onCraft={craftBasic}
            onCancel={resetSelection}
            onOpenExchange={() => setExchangeOpen(true)}
          />

          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
            <h2 className="mb-3 font-semibold">
              🧩 보유 유닛 <span className="text-sm text-zinc-400">({units.length})</span>
            </h2>
            {units.length === 0 ? (
              <p className="py-6 text-center text-sm text-zinc-500">재료 2개를 조합해 첫 ★1 유닛을 만들어 보세요.</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {units.map((u) => (
                  <li key={u.uid} className={placedUids.has(u.uid) ? "relative opacity-50" : undefined}>
                    {placedUids.has(u.uid) && (
                      <span className="absolute right-2 top-2 z-10 rounded bg-emerald-700 px-1.5 py-0.5 text-[10px] font-bold">
                        📍 배치됨
                      </span>
                    )}
                    <UnitCard
                      unit={u}
                      selected={u.uid === baseUid || u.uid === subUid}
                      compatible={subCompatibility(u)}
                      onClick={() => pickUnit(u.uid)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="lg:sticky lg:top-4 lg:self-start">
          <FusionBench
            base={base}
            sub={sub}
            onClear={(slot) => (slot === "base" ? setBaseUid(null) : setSubUid(null))}
            onSwap={() => {
              setBaseUid(subUid);
              setSubUid(baseUid);
            }}
            onFuse={fuse}
          />
        </div>
      </div>

      {toast && (
        <div
          key={toast.id}
          role="status"
          onClick={() => setToast(null)}
          className={`fixed bottom-4 left-1/2 z-40 -translate-x-1/2 cursor-pointer rounded-xl px-4 py-2.5 text-sm font-medium shadow-xl ${
            toast.tone === "legend"
              ? "bg-gradient-to-r from-amber-400 to-orange-500 text-zinc-950"
              : toast.tone === "good"
                ? "bg-emerald-600 text-white"
                : "bg-zinc-700 text-zinc-100"
          }`}
        >
          {toast.text}
        </div>
      )}

      {exchangeOpen && <ExchangeModal materials={materials} onClose={closeExchange} onExchange={doExchange} />}
      {codexOpen && <CodexModal onClose={closeCodex} />}
    </div>
  );
}
