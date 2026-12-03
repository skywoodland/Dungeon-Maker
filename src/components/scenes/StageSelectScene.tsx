"use client";

import { Check, Hammer, Lock, Map as MapIcon, Skull, Swords, Trophy } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import {
  ALLY_BOSSES,
  CHAPTER_COUNT,
  DUNGEON_CORE_HP,
  FLOORS_PER_CHAPTER,
  rewardMultiplier,
  stageReward,
} from "@/data/balance";
import { MAPS } from "@/data/maps";
import { starCriteria } from "@/data/progression";
import { getStage, isStageCleared, isStageUnlocked, stageKey } from "@/data/stages";
import { useGameStore } from "@/store/useGameStore";
import type { ChapterId, Difficulty, StageDef } from "@/types/game";

import { StoryCardModal } from "../modals/StoryCardModal";
import { ALLY_BOSS_ICON } from "../ui/EntityIcon";
import { WaveLineup, bonusText } from "../ui/WaveLineup";
import {
  BottomSheet,
  CurrencyHud,
  CurrencyPill,
  GameButton,
  OverlayButtons,
  SceneTopBar,
  Segmented,
  Stars,
  TIER_STYLE,
  cx,
  useToast,
} from "../ui/GameUI";

const CHAPTERS = Array.from({ length: CHAPTER_COUNT }, (_, i) => (i + 1) as ChapterId);
const FLOORS = Array.from({ length: FLOORS_PER_CHAPTER }, (_, i) => i + 1);

const indexOf = (chapter: number, floor: number) => (chapter - 1) * FLOORS_PER_CHAPTER + floor;

type Departure = { stage: StageDef; target: "BARRACKS" | "DEPLOY" };

/** STAGE_SELECT — 챕터 탭 + 일반/고급 토글 + 1~10층 + 층 미리보기 시트 */
export function StageSelectScene() {
  const stageRecords = useGameStore((s) => s.stageRecords);
  const seenStoryCards = useGameStore((s) => s.seenStoryCards);
  const changeScene = useGameStore((s) => s.changeScene);
  const selectStage = useGameStore((s) => s.selectStage);
  const markStoryCardSeen = useGameStore((s) => s.markStoryCardSeen);
  const lastSelected = useGameStore((s) => s.selectedStage);
  const save = { stageRecords };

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
  const map = MAPS[getStage("NORMAL", indexOf(chapter, 1)).mapId];

  // 현재 도전 층으로 자동 스크롤
  const listRef = useRef<HTMLDivElement>(null);
  const frontier = FLOORS.find((f) => isStageUnlocked(save, diff, indexOf(chapter, f)) && !isStageCleared(save, diff, indexOf(chapter, f)));
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-floor="${frontier ?? 1}"]`);
    el?.scrollIntoView({ block: "center" });
  }, [chapter, diff, frontier]);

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

      {/* 챕터 탭 */}
      <div className="relative flex shrink-0 gap-1 px-2.5 pt-2">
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
                "relative flex h-11 flex-1 flex-col items-center justify-center rounded-t-lg border border-b-0 text-[11px] font-extrabold transition-colors",
                active
                  ? "border-amber-500/70 bg-gradient-to-b from-amber-800/80 to-stone-900 text-amber-50"
                  : "border-stone-700/70 bg-stone-900/80 text-ash",
                !open && "opacity-45",
              )}
            >
              {open ? <span>Ch.{c}</span> : <Lock className="size-3.5" />}
              <span className={cx("text-[8.5px] font-bold", active ? "text-amber-200/80" : "text-ash/60")}>
                {open ? MAPS[getStage("NORMAL", indexOf(c, 1)).mapId].name : `Ch.${c}`}
              </span>
            </button>
          );
        })}
      </div>

      {/* 챕터 배너 + 난이도 토글 */}
      <div className="relative mx-2.5 flex shrink-0 items-center gap-2 rounded-b-lg border border-t-0 border-amber-500/40 bg-gradient-to-b from-stone-900 to-black/70 px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <MapIcon className="size-3.5 text-amber-400" />
            <span className="truncate text-[13px] font-extrabold text-bone">
              {chapter}장 · {map.name}
            </span>
          </div>
          <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-ash">
            진행 {clearedCount}/{FLOORS_PER_CHAPTER}
            <span className="flex items-center gap-0.5 text-amber-300">
              <Stars count={1} max={1} size={10} />
              {FLOORS.reduce((n, f) => n + (save.stageRecords[stageKey(diff, indexOf(chapter, f))]?.stars ?? 0), 0)}/{FLOORS_PER_CHAPTER * 3}
            </span>
          </p>
        </div>
        <Segmented<Difficulty>
          className="w-[132px]"
          value={diff}
          onChange={(d) => {
            if (d === "ADVANCED" && !advancedOpen) {
              toast.show(`일반 ${chapter}-10 클리어 시 고급 개방`);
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
                  고급
                </>
              ),
            },
          ]}
        />
      </div>

      {/* 1~10층 리스트 — 아래로 내려갈수록 심층 */}
      <div ref={listRef} className="game-scroll relative flex-1 px-3 pt-2.5 pb-3">
        <div className="relative flex flex-col gap-1.5">
          {/* 심층 하강 레일 */}
          <div className="absolute top-4 bottom-4 left-[22px] w-0.5 bg-gradient-to-b from-amber-700/50 via-stone-700/40 to-red-800/60" />
          {FLOORS.map((f) => {
            const idx = indexOf(chapter, f);
            const unlocked = isStageUnlocked(save, diff, idx);
            const cleared = isStageCleared(save, diff, idx);
            const boss = f === FLOORS_PER_CHAPTER;
            const current = unlocked && !cleared;
            return (
              <button
                key={f}
                type="button"
                data-floor={f}
                disabled={!unlocked}
                onClick={() => setOpenFloor(f)}
                className={cx(
                  "relative flex h-[50px] shrink-0 items-center gap-2.5 rounded-lg border pr-3 pl-1.5 text-left transition-transform active:scale-[0.98]",
                  boss
                    ? "border-red-500/50 bg-gradient-to-r from-red-950/90 via-stone-900/90 to-stone-950/90"
                    : "border-stone-700/60 bg-gradient-to-r from-stone-900/95 to-stone-950/90",
                  current && "border-amber-400/80 shadow-[0_0_12px_rgb(240_162_58/0.35)]",
                  !unlocked && "opacity-40",
                )}
              >
                <span
                  className={cx(
                    "relative z-10 flex size-[34px] shrink-0 items-center justify-center rounded-full border-2 font-mono text-[13px] font-black",
                    cleared
                      ? "border-emerald-500/80 bg-emerald-950 text-emerald-200"
                      : current
                        ? "border-amber-400 bg-amber-900 text-amber-50"
                        : boss
                          ? "border-red-600/70 bg-red-950 text-red-200"
                          : "border-stone-600 bg-stone-900 text-ash",
                  )}
                >
                  {unlocked ? f : <Lock className="size-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13px] font-extrabold text-bone">
                      {diff === "ADVANCED" ? "고급 " : ""}
                      {chapter}-{f}
                    </span>
                    {boss ? (
                      <span className="flex items-center gap-0.5 rounded bg-red-700 px-1.5 py-px text-[9px] font-black text-red-50 shadow-[0_0_8px_rgb(220_38_38/0.6)]">
                        <Skull className="size-2.5" /> BOSS
                      </span>
                    ) : null}
                    {f === 1 ? <span className="rounded bg-amber-900/70 px-1.5 py-px text-[9px] font-bold text-amber-200">챕터 시작</span> : null}
                  </div>
                  <p className="font-mono text-[10px] text-ash">
                    {f}층 · 웨이브 {getStage(diff, idx).waves.length} · 코어 {DUNGEON_CORE_HP[diff]}
                  </p>
                </div>
                {cleared ? (
                  <span className="flex flex-col items-end gap-0.5">
                    <Stars count={save.stageRecords[stageKey(diff, idx)]?.stars ?? 1} size={13} />
                    <span className="flex items-center gap-0.5 text-[9px] font-bold text-emerald-300">
                      <Check className="size-3" /> 클리어
                    </span>
                  </span>
                ) : current ? (
                  <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-black text-amber-950">도전</span>
                ) : null}
              </button>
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

      {toast.node}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 층 미리보기                                                           */
/* ------------------------------------------------------------------ */

const QUOTA_CHIPS = [
  { key: "trap", label: "함정", cls: "border-orange-500/50 text-orange-200" },
  { key: "COMMON", label: "일반", cls: cx(TIER_STYLE.COMMON.ring, TIER_STYLE.COMMON.text) },
  { key: "ADVANCED", label: "고급", cls: cx(TIER_STYLE.ADVANCED.ring, TIER_STYLE.ADVANCED.text) },
  { key: "RARE", label: "희귀", cls: cx(TIER_STYLE.RARE.ring, TIER_STYLE.RARE.text) },
  { key: "ELITE", label: "정예", cls: cx(TIER_STYLE.ELITE.ring, TIER_STYLE.ELITE.text) },
] as const;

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
  const ally = stage.allyBossId ? ALLY_BOSSES[stage.allyBossId] : null;

  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="text-lg font-black text-bone">{stage.label}</h3>
            {stage.isBossStage ? (
              <span className="flex items-center gap-0.5 rounded bg-red-700 px-1.5 py-px text-[9px] font-black text-red-50">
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

      {/* 코어 & 별점 */}
      <div className="mt-2.5 rounded-lg border border-stone-800 bg-black/35 px-2 py-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-extrabold tracking-widest text-amber-300/80">별점 · 최고 기록</span>
          <Stars count={stars} size={13} />
        </div>
        <ul className="mt-1 grid grid-cols-3 gap-1">
          {starCriteria(stage.difficulty).map((c, i) => (
            <li key={c} className={cx("rounded border px-1 py-0.5 text-center text-[9px] leading-tight font-bold", i < stars ? "border-amber-500/60 text-amber-200" : "border-stone-700 text-stone-400")}>
              ★ {c}
            </li>
          ))}
        </ul>
        <p className="mt-1 text-[9.5px] leading-snug text-ash">
          던전 코어 <span className="font-black text-red-300">{DUNGEON_CORE_HP[stage.difficulty]}</span>
          {stage.difficulty === "ADVANCED" ? " — 모험가 1명이라도 통과하면 함락" : " — 모험가 3명 통과 시 함락"}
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
          {!cleared ? <span className="ml-1 text-[9.5px] text-ash">이후 반복 x{repeatMult}</span> : null}
        </div>
      </div>

      {/* 웨이브 구성 */}
      <div className="mt-2.5">
        <SheetLabel>웨이브 구성 · 웨이브마다 정비 + 추가 배치 ({bonusText(stage)})</SheetLabel>
        <div className="flex flex-col gap-1">
          {stage.waves.map((w, i) => (
            <div key={i} className="flex items-start gap-1.5">
              <span className={cx("mt-0.5 w-6 shrink-0 font-mono text-[9.5px] font-black", w.groups.some((g) => g.isBoss) ? "text-fuchsia-300" : "text-red-300")}>
                W{i + 1}
              </span>
              <WaveLineup wave={w} size="sm" className="min-w-0" />
            </div>
          ))}
        </div>
      </div>

      {/* 배치 쿼터 */}
      <div className="mt-2.5">
        <SheetLabel>배치 쿼터</SheetLabel>
        <div className="flex flex-wrap gap-1">
          {QUOTA_CHIPS.filter((c) => stage.quota[c.key] > 0).map((c) => (
            <span key={c.key} className={cx("rounded-md border bg-black/40 px-2 py-0.5 text-[11px] font-bold", c.cls)}>
              {c.label} <span className="font-mono">{stage.quota[c.key]}</span>
            </span>
          ))}
          {ally ? (
            <span className="flex items-center gap-1 rounded-md border border-fuchsia-500/60 bg-fuchsia-950/50 px-2 py-0.5 text-[11px] font-bold text-fuchsia-200">
              {(() => {
                const I = ALLY_BOSS_ICON[ally.id];
                return <I className="size-3" />;
              })()}
              + 보스 1 · {ally.name}
              {stage.difficulty === "ADVANCED" ? <span className="font-mono text-[9px]">x1.8</span> : null}
            </span>
          ) : null}
        </div>
      </div>

      {/* 버튼 */}
      <div className="mt-3.5 flex gap-2">
        <GameButton className="h-12 flex-1 text-[13px]" onClick={() => onDepart("BARRACKS")}>
          <Hammer className="size-4" /> 출전 · 병영
        </GameButton>
        <GameButton variant="primary" className="h-12 flex-1 text-[13px]" onClick={() => onDepart("DEPLOY")}>
          <Swords className="size-4" /> 출전 · 배치
        </GameButton>
      </div>
    </BottomSheet>
  );
}
