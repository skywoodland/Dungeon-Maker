"use client";

import { CalendarCheck, Flame, Gem, Hammer, Lock, Map as MapIcon, Moon, Mountain, Skull, Sparkles, Swords, Trophy } from "lucide-react";
import { useState, type ReactNode } from "react";

import {
  CHAPTER_COUNT,
  DUNGEON_CORE_HP,
  FLOORS_PER_CHAPTER,
  rewardMultiplier,
  shownPerSec,
  stageReward,
} from "@/data/balance";
import { CHAPTER_NAMES, MAPS } from "@/data/maps";
import { currentDaily, dailyMissionsFor, DAILY_MISSIONS, starCriteria } from "@/data/missions";
import { relicsEarned } from "@/data/relics";
import { hasTrait } from "@/data/waveTraits";
import { GIMMICK_INFO, getStage, isStageCleared, isStageUnlocked, stageKey } from "@/data/stages";
import { totalStars, useGameStore } from "@/store/useGameStore";
import type { ChapterId, Difficulty, GimmickId, StageDef } from "@/types/game";

import { StoryCardModal } from "../modals/StoryCardModal";
import { SceneGuide } from "../ui/GuideCard";
import { MapThumb } from "../ui/MapThumb";
import { WaveLineup } from "../ui/WaveLineup";
import {
  BottomSheet,
  CurrencyHud,
  CurrencyPill,
  GameButton,
  OverlayButtons,
  SceneTopBar,
  Segmented,
  Stars,
  cx,
  useToast,
} from "../ui/GameUI";

const CHAPTERS = Array.from({ length: CHAPTER_COUNT }, (_, i) => (i + 1) as ChapterId);
const FLOORS = Array.from({ length: FLOORS_PER_CHAPTER }, (_, i) => i + 1);

const indexOf = (chapter: number, floor: number) => (chapter - 1) * FLOORS_PER_CHAPTER + floor;

/** 층 구조 묶음: 1~3 / 4~5 / 6~7 / 8(보스) */
const FLOOR_GROUPS: number[][] = [[1, 2, 3], [4, 5], [6, 7], [8]];

const GIMMICK_ICON: Record<GimmickId, typeof Gem> = { MANA_WELL: Sparkles, LAVA: Flame, ROCKFALL: Mountain, DARK: Moon };
const GIMMICK_TONE: Record<GimmickId, string> = {
  MANA_WELL: "border-sky-400/70 bg-sky-950/80 text-sky-200",
  LAVA: "border-orange-400/70 bg-orange-950/80 text-orange-200",
  ROCKFALL: "border-stone-400/70 bg-stone-800/80 text-stone-200",
  DARK: "border-indigo-400/70 bg-indigo-950/80 text-indigo-200",
};

export function GimmickChip({ id, full = false }: { id: GimmickId; full?: boolean }) {
  const I = GIMMICK_ICON[id];
  return (
    <span title={GIMMICK_INFO[id].description} className={cx("flex shrink-0 items-center gap-0.5 rounded border px-0.5 text-[9px] font-black", GIMMICK_TONE[id])}>
      <I className="size-2.5" />
      {full ? GIMMICK_INFO[id].name : GIMMICK_INFO[id].short}
    </span>
  );
}

function FloorButton({
  floor: f,
  chapter,
  diff,
  save,
  onOpen,
}: {
  floor: number;
  chapter: ChapterId;
  diff: Difficulty;
  save: { stageRecords: Parameters<typeof isStageUnlocked>[0]["stageRecords"] };
  onOpen: () => void;
}) {
  const idx = indexOf(chapter, f);
  const unlocked = isStageUnlocked(save, diff, idx);
  const cleared = isStageCleared(save, diff, idx);
  const boss = f === FLOORS_PER_CHAPTER;
  const current = unlocked && !cleared;
  const stage = getStage(diff, idx);
  const enemies = stage.waves.reduce((n, w) => n + w.groups.reduce((m, g) => m + g.count, 0), 0);
  return (
    <button
      type="button"
      data-floor={f}
      disabled={!unlocked}
      onClick={onOpen}
      className={cx(
        "relative flex min-h-0 flex-1 items-center gap-1.5 rounded-md border px-1.5 text-left transition-transform active:scale-[0.98]",
        boss
          ? "flex-col justify-center border-red-500/50 bg-gradient-to-b from-red-950/90 via-stone-900/90 to-stone-950/90 py-2"
          : "border-stone-700/60 bg-gradient-to-r from-stone-900/95 to-stone-950/90",
        current && "border-amber-400/80 shadow-[0_0_12px_rgb(240_162_58/0.35)]",
        !unlocked && "opacity-40",
      )}
    >
      <span
        className={cx(
          "relative z-10 flex shrink-0 items-center justify-center rounded-full border-2 font-mono font-black",
          boss ? "size-[42px] text-[15px]" : "size-[28px] text-[12px]",
          cleared
            ? "border-emerald-500/80 bg-emerald-950 text-emerald-200"
            : current
              ? "border-amber-400 bg-amber-900 text-amber-50"
              : boss
                ? "border-red-600/70 bg-red-950 text-red-200"
                : "border-stone-600 bg-stone-900 text-ash",
        )}
      >
        {unlocked ? (boss ? <Skull className="size-5" /> : f) : <Lock className="size-3.5" />}
      </span>
      <div className={cx("min-w-0 flex-1", boss && "flex flex-none flex-col items-center")}>
        <div className="flex items-center gap-1">
          <span className="text-[12px] font-extrabold text-bone">
            {diff === "ADVANCED" ? "영웅 " : ""}
            {chapter}-{f}
          </span>
          {boss ? <span className="rounded bg-red-700 px-1 py-px text-[9.5px] font-black text-red-50">BOSS</span> : null}
          {current && !cleared ? <span className="shrink-0 rounded-full bg-amber-500 px-1.5 py-px text-[10px] font-black text-amber-950">도전</span> : null}
          {unlocked && stage.gimmick ? <GimmickChip id={stage.gimmick} /> : null}
          {unlocked && hasTrait(idx) ? (
            <span title="웨이브 특성" className="flex items-center rounded border border-violet-400/70 bg-violet-950/80 px-0.5 text-violet-200">
              <Sparkles className="size-2.5" />
            </span>
          ) : null}
        </div>
        <p className="truncate font-mono text-[10px] whitespace-nowrap text-ash">
          W{stage.waves.length} · 적 {enemies}
        </p>
      </div>
      {cleared ? (
        <Stars count={save.stageRecords[stageKey(diff, idx)]?.stars ?? 0} size={boss ? 14 : 10} />
      ) : null}
    </button>
  );
}

type Departure = { stage: StageDef; target: "BARRACKS" | "DEPLOY" };

/** STAGE_SELECT — 챕터 탭 + 일반/영웅 토글 + 1~8층 + 층 미리보기 시트 + [유물] · [일일 임무] */
export function StageSelectScene() {
  const stageRecords = useGameStore((s) => s.stageRecords);
  const seenStoryCards = useGameStore((s) => s.seenStoryCards);
  const changeScene = useGameStore((s) => s.changeScene);
  const selectStage = useGameStore((s) => s.selectStage);
  const markStoryCardSeen = useGameStore((s) => s.markStoryCardSeen);
  const lastSelected = useGameStore((s) => s.selectedStage);
  const save = { stageRecords };
  const claimedRelics = useGameStore((s) => s.claimedRelics);
  const allStars = totalStars(save);
  const relicReady = relicsEarned(allStars).filter((r) => !claimedRelics.includes(r)).length;
  const dailyRaw = useGameStore((s) => s.daily);
  const daily = currentDaily(dailyRaw);
  const dailyReady = dailyMissionsFor(daily.date).filter((id) => !daily.claimed.includes(id) && (daily.progress[id] ?? 0) >= DAILY_MISSIONS[id].target).length;

  // 진입 시 기본 위치: 마지막 선택 스테이지, 없으면 가장 깊이 개방된 일반 챕터
  const [initial] = useState(() => {
    if (lastSelected) {
      return { chapter: Math.ceil(lastSelected.index / FLOORS_PER_CHAPTER) as ChapterId, difficulty: lastSelected.difficulty };
    }
    let ch: ChapterId = 1;
    for (const c of CHAPTERS) if (isStageUnlocked({ stageRecords }, "NORMAL", indexOf(c, 1))) ch = c;
    return { chapter: ch, difficulty: "NORMAL" as Difficulty };
  });
  const [chapter, setChapter] = useState<ChapterId>(initial.chapter);
  const [difficulty, setDifficulty] = useState<Difficulty>(initial.difficulty);
  const [openFloor, setOpenFloor] = useState<number | null>(null);
  const [story, setStory] = useState<Departure | null>(null);
  const toast = useToast();

  const chapterOpen = (c: number) => isStageUnlocked(save, "NORMAL", indexOf(c, 1));
  const advancedOpen = isStageCleared(save, "NORMAL", indexOf(chapter, FLOORS_PER_CHAPTER));
  const diff: Difficulty = difficulty === "ADVANCED" && !advancedOpen ? "NORMAL" : difficulty;


  const clearedCount = FLOORS.filter((f) => isStageCleared(save, diff, indexOf(chapter, f))).length;
  const sheetStage = openFloor ? getStage(diff, indexOf(chapter, openFloor)) : null;

  const depart = (stage: StageDef, target: Departure["target"]) => {
    if (!selectStage({ difficulty: stage.difficulty, index: stage.index })) return;
    if (stage.storyCard && !seenStoryCards.includes(stage.key)) {
      setStory({ stage, target });
      return;
    }
    changeScene(target);
  };

  const finishStory = () => {
    if (!story) return;
    markStoryCardSeen(story.stage.key);
    changeScene(story.target);
  };

  return (
    <div className="absolute inset-0 flex flex-col bg-crypt">
      {/* 깊이감 배경 */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            diff === "ADVANCED"
              ? "radial-gradient(ellipse at 50% 100%, rgb(120 10 20 / 0.45), transparent 60%), linear-gradient(#0d0a0d, #140a0c)"
              : "radial-gradient(ellipse at 50% 100%, rgb(110 60 20 / 0.35), transparent 60%), linear-gradient(#0c0b0f, #121016)",
        }}
      />

      <SceneTopBar
        title="던전"
        onBack={() => changeScene("TITLE")}
        right={
          <>
            <CurrencyHud compact />
            <OverlayButtons />
          </>
        }
      />

      <div className="relative flex min-h-0 flex-1 gap-2 px-2.5 pt-2 pb-2">
        {/* 왼쪽: 챕터 목록 + 난이도 */}
        <div className="flex w-[168px] shrink-0 flex-col gap-1">
          {CHAPTERS.map((c) => {
            const open = chapterOpen(c);
            const active = c === chapter;
            return (
              <button
                key={c}
                type="button"
                disabled={!open}
                onClick={() => {
                  setChapter(c);
                  setOpenFloor(null);
                }}
                className={cx(
                  "relative flex h-[38px] items-center gap-2 rounded-lg border px-2 text-left transition-colors",
                  active
                    ? "border-amber-500/70 bg-gradient-to-r from-amber-800/80 to-stone-900 text-amber-50 shadow-[0_0_10px_rgb(240_162_58/0.25)]"
                    : "border-stone-700/70 bg-stone-900/80 text-ash",
                  !open && "opacity-45",
                )}
              >
                <span className="font-mono text-[12px] font-black">Ch.{c}</span>
                <span className={cx("min-w-0 flex-1 truncate text-[11px] font-bold", active ? "text-amber-100" : "text-ash")}>
                  {open ? CHAPTER_NAMES[c] : "잠김"}
                </span>
                {open ? null : <Lock className="size-3.5" />}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => useGameStore.getState().openOverlay("ARMORY")}
            className="relative mt-auto flex h-[34px] items-center gap-1.5 rounded-lg border border-violet-500/60 bg-gradient-to-r from-violet-900/70 to-stone-900 px-2 text-left active:scale-[0.98]"
          >
            <Gem className="size-4 text-violet-300" />
            <span className="flex-1 text-[11.5px] font-extrabold text-violet-100">유물</span>
            <span className="flex items-center gap-0.5 font-mono text-[10px] font-bold text-amber-300">
              <Stars count={1} max={1} size={10} />
              {allStars}
            </span>
            {relicReady > 0 ? (
              <span className="absolute -top-1.5 -right-1 rounded-full bg-amber-400 px-1.5 text-[9.5px] font-black text-amber-950">받기 {relicReady}</span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => useGameStore.getState().openOverlay("MISSIONS")}
            className="relative flex h-[34px] items-center gap-1.5 rounded-lg border border-emerald-500/60 bg-gradient-to-r from-emerald-900/70 to-stone-900 px-2 text-left active:scale-[0.98]"
          >
            <CalendarCheck className="size-4 text-emerald-300" />
            <span className="flex-1 text-[11.5px] font-extrabold text-emerald-100">일일 임무</span>
            <span className="font-mono text-[10px] font-bold text-emerald-200">{daily.claimed.length}/3</span>
            {dailyReady > 0 ? (
              <span className="absolute -top-1.5 -right-1 rounded-full bg-amber-400 px-1.5 text-[9.5px] font-black text-amber-950">받기 {dailyReady}</span>
            ) : null}
          </button>
          <div className="rounded-lg border border-amber-500/30 bg-black/50 px-2 py-1.5">
            <div className="flex items-center gap-1">
              <MapIcon className="size-3.5 text-amber-400" />
              <span className="truncate text-[12px] font-extrabold text-bone">
                {chapter}장 · {CHAPTER_NAMES[chapter]}
              </span>
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-ash">
              진행 {clearedCount}/{FLOORS_PER_CHAPTER}
              <span className="flex items-center gap-0.5 text-amber-300">
                <Stars count={1} max={1} size={10} />
                {FLOORS.reduce((n, f) => n + (save.stageRecords[stageKey(diff, indexOf(chapter, f))]?.stars ?? 0), 0)}/{FLOORS_PER_CHAPTER * 3}
              </span>
            </p>
            <Segmented<Difficulty>
              className="mt-1.5"
              value={diff}
              onChange={(d) => {
                if (d === "ADVANCED" && !advancedOpen) {
                  toast.show(`일반 ${chapter}-8 클리어 시 영웅 난이도 개방`);
                  return;
                }
                setDifficulty(d);
                setOpenFloor(null);
              }}
              options={[
                { value: "NORMAL", label: "일반" },
                {
                  value: "ADVANCED",
                  label: (
                    <>
                      {!advancedOpen ? <Lock className="size-3" /> : null}
                      영웅
                    </>
                  ),
                },
              ]}
            />
          </div>
        </div>

        {/* 오른쪽: 층 구조별 4열 (1~3 / 4~5 / 6~7 / 8 보스) */}
        <div className="grid min-w-0 flex-1 grid-cols-4 gap-1.5">
          {FLOOR_GROUPS.map((group) => {
            const boss = group[0] === FLOORS_PER_CHAPTER;
            const gMap = MAPS[getStage(diff, indexOf(chapter, group[0])).mapId];
            return (
              <div
                key={group[0]}
                className={cx(
                  "flex min-h-0 flex-col gap-1 rounded-lg border p-1",
                  boss ? "border-red-600/50 bg-red-950/25" : "border-stone-700/60 bg-black/30",
                )}
              >
                <div className="overflow-hidden rounded-md border border-stone-800">
                  <MapThumb mapId={gMap.id} boss={boss} className="h-[52px] w-full" />
                </div>
                <div className="flex items-center justify-between gap-1 px-0.5">
                  <span className={cx("truncate text-[10.5px] font-extrabold", boss ? "text-red-200" : "text-amber-100")}>{gMap.name}</span>
                  <span className="shrink-0 font-mono text-[9.5px] text-ash">{boss ? "BOSS" : `${group[0]}~${group[group.length - 1]}층`}</span>
                </div>
                {group.map((f) => (
                  <FloorButton key={f} floor={f} chapter={chapter} diff={diff} save={save} onOpen={() => setOpenFloor(f)} />
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* 층 미리보기 시트 */}
      {sheetStage ? (
        <StagePreviewSheet
          stage={sheetStage}
          cleared={isStageCleared(save, sheetStage.difficulty, sheetStage.index)}
          stars={save.stageRecords[stageKey(sheetStage.difficulty, sheetStage.index)]?.stars ?? 0}
          onClose={() => setOpenFloor(null)}
          onDepart={(t) => depart(sheetStage, t)}
        />
      ) : null}

      {story?.stage.storyCard ? (
        <StoryCardModal card={story.stage.storyCard} isBoss={story.stage.isBossStage} label={story.stage.label} onDone={finishStory} />
      ) : null}

      {/* 첫 클리어 후: 별 · 층별 기능 개방 · 군단/유물/임무 흐름 안내 (SPEC §2.4) */}
      <SceneGuide id="stage-flow" when={isStageCleared(save, "NORMAL", 1) && !story && !openFloor} />

      {toast.node}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 층 미리보기                                                           */
/* ------------------------------------------------------------------ */

function SheetLabel({ children }: { children: ReactNode }) {
  return <p className="mb-1 text-[10px] font-extrabold tracking-widest text-amber-300/80">{children}</p>;
}

function StagePreviewSheet({
  stage,
  cleared,
  stars,
  onClose,
  onDepart,
}: {
  stage: StageDef;
  cleared: boolean;
  stars: number;
  onClose: () => void;
  onDepart: (t: "BARRACKS" | "DEPLOY") => void;
}) {
  const firstMult = rewardMultiplier({ stage: stage.index, difficulty: stage.difficulty, victory: true, firstClear: true });
  const repeatMult = rewardMultiplier({ stage: stage.index, difficulty: stage.difficulty, victory: true, firstClear: false });
  const reward = stageReward({ stage: stage.index, difficulty: stage.difficulty, victory: true, firstClear: !cleared });

  return (
    <BottomSheet onClose={onClose}>
      <div className="grid grid-cols-[1fr_1fr] gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <div className="flex items-center gap-1.5">
                <h3 className="text-lg font-black text-bone">{stage.label}</h3>
                {stage.isBossStage ? (
                  <span className="flex items-center gap-0.5 rounded bg-red-700 px-1.5 py-px text-[9.5px] font-black text-red-50">
                    <Skull className="size-2.5" /> BOSS
                  </span>
                ) : null}
                {cleared ? <Trophy className="size-4 text-emerald-400" /> : null}
              </div>
              <p className="font-mono text-[10px] text-ash">
                {MAPS[stage.mapId].name} · 웨이브 {stage.waves.length} · 적 배율 x{stage.enemyMultiplier.toFixed(2)}
                {stage.isBossStage ? " · 보스 HP x1.6" : ""}
              </p>
            </div>
          </div>

          <div className="mt-2 overflow-hidden rounded-md border border-stone-800">
            <MapThumb mapId={stage.mapId} boss={stage.isBossStage} className="h-[70px] w-full" />
          </div>
          <p className="mt-1 text-[10px] leading-snug text-ash">{MAPS[stage.mapId].description}</p>
          {/* 코어 & 별점 */}
          <div className="mt-2.5 rounded-lg border border-stone-800 bg-black/35 px-2 py-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold tracking-widest text-amber-300/80">별점 · 최고 기록</span>
              <Stars count={stars} size={13} />
            </div>
            <ul className="mt-1 grid grid-cols-3 gap-1">
              {starCriteria(stage).map((c, i) => (
                <li
                  key={c}
                  className={cx(
                    "rounded border px-1 py-0.5 text-center text-[9.5px] leading-tight font-bold",
                    i === 2 ? "border-violet-500/50 text-violet-200" : "border-stone-700 text-stone-300",
                  )}
                >
                  {i === 2 ? "임무 · " : "★ "}
                  {c}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[10px] leading-snug text-ash">
              던전 코어 <span className="font-black text-red-300">{DUNGEON_CORE_HP[stage.difficulty]}</span> — 통과 피해 기본 1 · 영웅 2
              {stage.isBossStage ? " · 층 보스는 통과 즉시 함락" : ""}
            </p>
          </div>

          {/* 드랍 보상 */}
          <div className="mt-2.5">
            <SheetLabel>
              드랍 보상 · {cleared ? `반복 x${repeatMult}` : `최초 클리어 x${firstMult}`}
            </SheetLabel>
            <div className="flex items-center gap-1.5">
              <CurrencyPill kind="gold" value={reward.gold} />
              <CurrencyPill kind="mana" value={reward.magicStone} />
              {!cleared ? <span className="ml-1 text-[10px] text-ash">이후 반복 x{repeatMult}</span> : null}
            </div>
          </div>

          {/* 전투 경제 · 기믹 */}
          <div className="mt-2.5">
            <SheetLabel>전투 경제 · 기믹</SheetLabel>
            <div className="flex flex-wrap items-center gap-1 text-[10.5px] font-bold">
              <span className="rounded-md border border-violet-500/50 bg-black/40 px-1.5 py-0.5 text-violet-200">시작 마력 {stage.economy.startMana}</span>
              <span className="rounded-md border border-violet-500/50 bg-black/40 px-1.5 py-0.5 text-violet-200">초당 +{shownPerSec(stage.economy.manaPerSec).toFixed(1)}</span>
              <span className="rounded-md border border-sky-500/50 bg-black/40 px-1.5 py-0.5 text-sky-200">지휘 {stage.economy.commandCap}</span>
              {stage.gimmick ? <GimmickChip id={stage.gimmick} full /> : null}
            </div>
            {stage.gimmick ? <p className="mt-1 text-[10px] leading-snug text-ash">{GIMMICK_INFO[stage.gimmick].description}</p> : null}
          </div>

    </div>
        <div className="flex min-w-0 flex-col">
          {/* 웨이브 구성 */}
          <div className="mt-0">
            <SheetLabel>웨이브 구성 · 자동 진행 · 조기 호출 시 보너스 마력</SheetLabel>
            <div className="flex flex-col gap-1">
              {stage.waves.map((w, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <span className={cx("mt-0.5 w-6 shrink-0 font-mono text-[10px] font-black", w.groups.some((g) => g.isBoss) ? "text-fuchsia-300" : "text-red-300")}>
                    W{i + 1}
                  </span>
                  <WaveLineup wave={w} size="sm" className="min-w-0" />
                </div>
              ))}
            </div>
          </div>

      <div className="mt-auto pt-2">
              {/* 버튼 */}
              <div className="flex gap-2">
                <GameButton className="h-12 flex-1 text-[13px]" onClick={() => onDepart("BARRACKS")}>
                  <Hammer className="size-4" /> 군단 편성
                </GameButton>
                <GameButton variant="primary" className="h-12 flex-1 text-[13px]" onClick={() => onDepart("DEPLOY")}>
                  <Swords className="size-4" /> 출전 · 배치
                </GameButton>
              </div>
          </div>
        </div>
      </div>
    </BottomSheet>
  );
}
