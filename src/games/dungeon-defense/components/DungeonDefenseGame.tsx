"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Castle, FlaskConical, Lock } from "lucide-react";
import { STAGES, STAGE_COUNT } from "../data/stages";
import type { MaterialItem, UnitInstance } from "../engine/fusion";
import { TREASURE_UID, type PlacementMap } from "../engine/placement";
import { CraftingScreen, initialMaterials } from "./CraftingScreen";
import { DungeonScreen } from "./DungeonScreen";
import { ScoutBanner } from "./ScoutBanner";
import { EMPTY_SAVE, loadDungeonSave, maxUnlockedStage, withStageCleared, writeDungeonSave, type DungeonDefenseSave } from "../save";

type Tab = "craft" | "dungeon";

/**
 * 던전 제작자 디펜스 — 게임 셸
 * 조합 작업장(2단계)과 던전 배치·전투(3단계)가 스테이지 / 재료 / 유닛 상태를 공유한다.
 */
export function DungeonDefenseGame() {
  const [stageNo, setStageNo] = useState(1);
  const [rollSeq, setRollSeq] = useState(0);
  const [materials, setMaterials] = useState<MaterialItem[]>(() => initialMaterials(1, 0));
  const [units, setUnits] = useState<UnitInstance[]>([]);
  const [rawPlacements, setPlacements] = useState<PlacementMap>({});
  const [tab, setTab] = useState<Tab>("craft");
  const [inBattle, setInBattle] = useState(false);
  const [save, setSave] = useState<DungeonDefenseSave>(EMPTY_SAVE);
  const [saveLoaded, setSaveLoaded] = useState(false);
  const saveRef = useRef(save);

  const commitSave = useCallback((next: DungeonDefenseSave) => {
    saveRef.current = next;
    setSave(next);
    void writeDungeonSave(next);
  }, []);

  // 세이브 어댑터에서 진행 상황 불러오기
  useEffect(() => {
    let cancelled = false;
    loadDungeonSave().then((loaded) => {
      if (cancelled) return;
      saveRef.current = loaded;
      setSave(loaded);
      setSaveLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const maxUnlocked = maxUnlockedStage(save);

  const stage = STAGES.find((s) => s.stage === stageNo) ?? STAGES[0];

  // 융합으로 사라진 유닛의 배치는 자동으로 무효화
  const placements = useMemo(() => {
    const alive = new Set(units.map((u) => u.uid));
    const out: PlacementMap = {};
    for (const [uid, p] of Object.entries(rawPlacements)) if (uid === TREASURE_UID || alive.has(uid)) out[uid] = p;
    return out;
  }, [rawPlacements, units]);
  const placedUids = useMemo(() => new Set(Object.keys(placements)), [placements]);

  const loadStage = (no: number) => {
    const seq = rollSeq + 1;
    setStageNo(no);
    setRollSeq(seq);
    setMaterials(initialMaterials(no, seq, Math.random));
    setUnits([]);
    setPlacements({});
  };

  // 첫 로드 시 이어서 도전할 스테이지로 이동 (아직 아무것도 만들지 않았을 때만)
  const resumedRef = useRef(false);
  useEffect(() => {
    if (!saveLoaded || resumedRef.current) return;
    resumedRef.current = true;
    const resume = Math.min(STAGE_COUNT, saveRef.current.bestStage + 1);
    if (resume !== 1 && stageNo === 1 && units.length === 0) loadStage(resume);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveLoaded]);

  const onBattleEnd = useCallback(
    (result: "victory" | "defeat") => {
      if (result !== "victory") return;
      commitSave(withStageCleared(saveRef.current, stageNo));
    },
    [commitSave, stageNo],
  );

  const toggleTestMode = () => {
    const next = { ...saveRef.current, testMode: !saveRef.current.testMode };
    commitSave(next);
    // 테스트 모드 해제 시 잠긴 스테이지에 있으면 해금된 최고 단계로 이동
    if (!next.testMode && !inBattle && stageNo > maxUnlockedStage(next)) loadStage(maxUnlockedStage(next));
  };

  const restartStage = () => {
    loadStage(stageNo);
    setInBattle(false);
    setTab("craft");
  };

  const nextStage =
    stageNo < STAGE_COUNT
      ? () => {
          loadStage(stageNo + 1);
          setInBattle(false);
          setTab("craft");
        }
      : null;

  const tabBtn = (id: Tab, label: string, icon: React.ReactNode, disabled = false) => (
    <button
      type="button"
      onClick={() => !disabled && setTab(id)}
      disabled={disabled}
      className={`flex items-center gap-1.5 rounded-t-xl px-4 py-2 text-sm font-semibold transition ${
        tab === id ? "bg-zinc-900 text-zinc-100" : "text-zinc-400 hover:text-zinc-200"
      } disabled:cursor-not-allowed disabled:opacity-40`}
    >
      {icon}
      {label}
      {disabled && <Lock size={12} />}
    </button>
  );

  return (
    <>
      <header className="border-b border-zinc-800">
        <div className="mx-auto flex min-h-14 w-full max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2">
          <Link
            href="/"
            className="flex items-center gap-1 rounded-lg border border-zinc-700 px-2.5 py-1.5 text-sm text-zinc-300 hover:border-zinc-500 hover:text-zinc-100"
          >
            🏠 아케이드 로비
          </Link>
          <span className="font-bold">🏰 던전 제작자 디펜스</span>
          <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-300">
            {save.bestStage > 0 ? `Stage ${save.bestStage}/${STAGE_COUNT} 클리어` : `0/${STAGE_COUNT} 클리어`}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={save.testMode}
            onClick={toggleTestMode}
            className={`ml-auto flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 transition ${
              save.testMode ? "bg-fuchsia-900/60 text-fuchsia-100 ring-fuchsia-500" : "bg-zinc-900 text-zinc-400 ring-zinc-700 hover:text-zinc-200"
            }`}
          >
            🧪 테스트 모드: 전 스테이지 해금
            <span className={`relative h-4 w-7 rounded-full transition ${save.testMode ? "bg-fuchsia-500" : "bg-zinc-700"}`}>
              <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${save.testMode ? "left-3.5" : "left-0.5"}`} />
            </span>
          </button>
        </div>
      </header>
      <ScoutBanner stage={stage} />
      <div className="mx-auto w-full max-w-6xl px-4 pt-4">
        <div className="flex items-end gap-1 border-b border-zinc-800">
          {tabBtn("craft", "조합 작업장", <FlaskConical size={15} />, inBattle)}
          {tabBtn("dungeon", "던전 배치 · 전투", <Castle size={15} />)}
          <span className="ml-auto pb-2 text-xs text-zinc-500">
            {inBattle ? "🔒 전투 중: 배치·조합·회수 잠금" : `보유 유닛 ${units.length} · 배치 ${placedUids.size}`}
          </span>
        </div>
      </div>
      {tab === "craft" ? (
        <CraftingScreen
          stageNo={stageNo}
          materials={materials}
          setMaterials={setMaterials}
          units={units}
          setUnits={setUnits}
          onLoadStage={loadStage}
          placedUids={placedUids}
          maxUnlocked={maxUnlocked}
        />
      ) : (
        <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-4">
          <DungeonScreen
            key={`${stageNo}-${rollSeq}`}
            stage={stage}
            units={units}
            setUnits={setUnits}
            placements={placements}
            setPlacements={setPlacements}
            onBattleChange={setInBattle}
            onNextStage={nextStage}
            onRestartStage={restartStage}
            onBattleEnd={onBattleEnd}
          />
        </div>
      )}
    </>
  );
}
