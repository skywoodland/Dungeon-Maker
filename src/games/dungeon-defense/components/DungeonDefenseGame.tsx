"use client";

import { useMemo, useState } from "react";
import { Castle, FlaskConical, Lock } from "lucide-react";
import { STAGES, STAGE_COUNT } from "../data/stages";
import type { MaterialItem, UnitInstance } from "../engine/fusion";
import { TREASURE_UID, type PlacementMap } from "../engine/placement";
import { CraftingScreen, initialMaterials } from "./CraftingScreen";
import { DungeonScreen } from "./DungeonScreen";
import { ScoutBanner } from "./ScoutBanner";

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
          />
        </div>
      )}
    </>
  );
}
