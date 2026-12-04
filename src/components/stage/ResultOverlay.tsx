"use client";

/**
 * RESULT 씬 — 전투 종료 시점의 Canvas 위에 어두운 막을 깔고 중앙 팝업으로 정산한다. (SPEC §1.2, §2.3, §4.4)
 *
 * ┌ 상단: 승리/패배 배너 + 전황 보고
 * ├ 중단: 별점 · 처치 수 · 피해량 MVP · 경험치 · 획득 골드/마력석 + 배수 뱃지
 * ├ 해금: 새 함정 / 군주 / 영웅 난이도 / 진화 분기 → 황금 배너
 * └ 하단: [군단] [재도전(배치 유지)] [다음 스테이지](승리) [스테이지 선택]
 */

import { ChevronsRight, Clock, Crown, Users, Map as MapIcon, RotateCcw, ScrollText, Skull, Sparkles, Swords, Trophy, Unlock } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { ALLY_BOSSES, FLOORS_PER_CHAPTER, MONSTERS, STAGES_PER_DIFFICULTY, TRAPS, UNLOCK_LEVEL, monsterDisplayName } from "@/data/balance";
import { nextGrowthNudge } from "@/data/missions";
import { RELICS } from "@/data/relics";
import { chapterOf, floorOf, getStage, isStageUnlocked, parseStageKey } from "@/data/stages";
import { playSfx } from "@/engine/sound";
import { useGameStore, type BattleSummary, type StageOutcome, type UnlockNotice } from "@/store/useGameStore";
import type { BranchChoice, MonsterId } from "@/types/game";

import { StoryCardModal } from "../modals/StoryCardModal";
import { CurrencyPill, GameButton, Stars, cx, fmt } from "../ui/GameUI";
import { stageLabel } from "../ui/labels";
import { SpriteToken } from "../ui/SpriteToken";
import type { SpriteId } from "./sprites";

/* ------------------------------------------------------------------ */
/* 해금 알림 정리                                                        */
/* ------------------------------------------------------------------ */

interface UnlockBanner {
  key: string;
  tag: string;
  title: string;
  sub: string;
  sprite?: SpriteId;
}

function bannerOf(n: UnlockNotice): UnlockBanner | null {
  switch (n.kind) {
    case "TRAP":
      return { key: `T:${n.id}`, tag: "신규 함정", title: TRAPS[n.id].name, sub: "군단에서 덱에 넣으면 전투에서 설치할 수 있습니다", sprite: n.id };
    case "MONSTER": {
      const d = MONSTERS[n.id];
      return {
        key: `M:${n.id}`,
        tag: d.tier === "ELITE" ? "정예 유닛" : "상위 유닛",
        title: d.name,
        sub: d.tier === "ELITE" ? `Lv.${UNLOCK_LEVEL} 달성 시 고유 각성 패시브` : `${d.evolvesFrom ? MONSTERS[d.evolvesFrom].name : ""} Lv.${UNLOCK_LEVEL} 달성 해금 (하위 유닛 유지)`,
        sprite: n.id,
      };
    }
    case "AWAKENING":
      return { key: `A:${n.id}`, tag: "각성", title: `${MONSTERS[n.id].name} 각성`, sub: MONSTERS[n.id].awakening?.description ?? "", sprite: n.id };
    case "STAGE": {
      const { difficulty, index } = parseStageKey(n.key);
      // 다음 층 개방은 일상적이므로 생략 — 고급 난이도 / 다음 챕터만 알린다
      if (floorOf(index) !== 1) return null;
      const ch = chapterOf(index);
      if (difficulty === "ADVANCED") {
        return { key: `S:${n.key}`, tag: "영웅 난이도", title: `영웅 ${ch}-1 ~ ${ch}-${FLOORS_PER_CHAPTER} 개방`, sub: "더 강한 적 · 코어 3 · 보상 x1.5", sprite: ALLY_BOSSES_BY_CH[ch] };
      }
      return { key: `S:${n.key}`, tag: "다음 챕터", title: `Ch.${ch} 개방 — ${stageLabel("NORMAL", index)}`, sub: "새로운 맵과 모험가가 기다립니다" };
    }
    case "LORD":
      return { key: `L:${n.id}`, tag: "새 군주", title: ALLY_BOSSES[n.id].name, sub: "군단 › 군주에서 출전시킬 수 있습니다", sprite: n.id };
    case "BRANCH_READY":
      return { key: `B:${n.id}`, tag: "진화 분기", title: `${MONSTERS[n.id].name} Lv.${UNLOCK_LEVEL}`, sub: "군단에서 두 갈래 진화 중 하나를 고르세요", sprite: n.id };
    case "RELIC_READY":
      return { key: `R:${n.id}`, tag: "유물 획득 가능", title: RELICS[n.id].name, sub: `별 ${RELICS[n.id].stars}개 달성 — 스테이지 선택 › 유물에서 받기` };
  }
  return null;
}

const ALLY_BOSSES_BY_CH: Record<number, SpriteId> = Object.fromEntries(Object.values(ALLY_BOSSES).map((b) => [b.chapter, b.id]));

/* ------------------------------------------------------------------ */
/* 보상 배수 뱃지                                                        */
/* ------------------------------------------------------------------ */

function multiplierBadges(r: StageOutcome): { text: string; cls: string }[] {
  const gold = "border-amber-300/80 bg-amber-500/20 text-amber-200";
  const red = "border-red-400/70 bg-red-500/15 text-red-200";
  const plain = "border-stone-500/60 bg-stone-800/60 text-stone-300";
  if (!r.victory) {
    const pct = Math.round((r.progressRatio ?? 0) * 100);
    return [{ text: `진행 ${pct}% x 50%`, cls: red }];
  }
  const out = [r.firstClear ? { text: "최초 클리어 2.5배", cls: gold } : { text: "반복 클리어 x1", cls: plain }];
  if (r.stage.difficulty === "ADVANCED") out.push({ text: "영웅 x1.5", cls: red });
  return out;
}

/* ------------------------------------------------------------------ */
/* 카운트업                                                             */
/* ------------------------------------------------------------------ */

function useCountUp(target: number, delayMs: number, durMs = 750): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now() + delayMs;
    const tick = () => {
      const k = Math.min(1, Math.max(0, (performance.now() - start) / durMs));
      setV(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, delayMs, durMs]);
  return v;
}

/* ------------------------------------------------------------------ */
/* 컴포넌트                                                             */
/* ------------------------------------------------------------------ */

export function ResultOverlay({ onRetry }: { onRetry: () => void }) {
  const result = useGameStore((s) => s.lastResult);
  const battle = useGameStore((s) => s.lastBattle);
  const newlyUnlocked = useGameStore((s) => s.newlyUnlocked);
  const stageRecords = useGameStore((s) => s.stageRecords);
  const seenStoryCards = useGameStore((s) => s.seenStoryCards);
  const unitLevels = useGameStore((s) => s.unitLevels);
  const unitXp = useGameStore((s) => s.unitXp);
  const unitBranches = useGameStore((s) => s.unitBranches);
  const deck = useGameStore((s) => s.deck);
  const changeScene = useGameStore((s) => s.changeScene);
  const markStoryCardSeen = useGameStore((s) => s.markStoryCardSeen);
  const clearUnlockNotices = useGameStore((s) => s.clearUnlockNotices);

  const [story, setStory] = useState<ReturnType<typeof getStage> | null>(null);
  const leaving = useRef(false);

  // 이번 전투(최초 클리어) + 직전 강화에서 쌓인 해금 알림
  const banners = useMemo(() => {
    const out: UnlockBanner[] = [];
    const seen = new Set<string>();
    for (const n of [...(result?.unlocked ?? []), ...newlyUnlocked]) {
      const b = bannerOf(n);
      if (!b || seen.has(b.key)) continue;
      seen.add(b.key);
      out.push(b);
    }
    return out;
    // 첫 표시 시점의 알림만 고정 (화면을 떠날 때 비운다)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!banners.length) return;
    const t = setTimeout(() => playSfx("UNLOCK"), result?.victory ? 1000 : 500);
    return () => clearTimeout(t);
  }, [banners.length, result?.victory]);

  useEffect(() => () => clearUnlockNotices(), [clearUnlockNotices]);

  const gold = useCountUp(result?.reward.gold ?? 0, 350);
  const mana = useCountUp(result?.reward.magicStone ?? 0, 450);

  if (!result) return null;

  const stage = getStage(result.stage.difficulty, result.stage.index);
  const nextIndex = result.stage.index + 1;
  const nextStage = result.victory && nextIndex <= STAGES_PER_DIFFICULTY && isStageUnlocked({ stageRecords }, result.stage.difficulty, nextIndex) ? getStage(result.stage.difficulty, nextIndex) : null;

  const go = (fn: () => void) => {
    if (leaving.current) return;
    playSfx("CLICK");
    fn();
  };

  // 스테이지 선택은 출발 직전에 — selectedStage 가 바뀌면 DungeonStage 가 새 인스턴스로 교체된다
  const depart = (st: NonNullable<typeof nextStage>) => {
    // 출전 스테이지는 페이드가 끝나 화면이 바뀌는 순간에 교체 (현재 결과 화면이 먼저 바뀌지 않도록)
    if (!changeScene("DEPLOY", { stage: { difficulty: st.difficulty, index: st.index } })) return;
    leaving.current = true;
  };

  const goNext = () => {
    if (!nextStage) return;
    if (nextStage.storyCard && !seenStoryCards.includes(nextStage.key)) {
      setStory(nextStage);
      return;
    }
    depart(nextStage);
  };

  const finishStory = () => {
    if (!story) return;
    markStoryCardSeen(story.key);
    depart(story);
  };

  const victory = result.victory;
  // '아깝다' — 못 딴 별의 부족분 + 다음 상위 유닛 해금 안내
  const misses = victory ? (result.starChecks ?? []).filter((c) => !c.met && c.shortfall) : [];
  const nudge = nextGrowthNudge({ unitLevels, unitXp, unitBranches, deck });

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center overflow-hidden px-3 py-3">
      {/* 전투 종료 화면 어둡게 */}
      <div className="absolute inset-0 animate-pop-in bg-black/70 backdrop-blur-[1.5px]" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: victory
            ? "radial-gradient(ellipse at 50% 30%, rgb(250 204 21 / 0.18), transparent 60%)"
            : "radial-gradient(ellipse at 50% 30%, rgb(220 38 38 / 0.22), transparent 60%)",
        }}
      />

      <div
        className={cx(
          "panel-stone relative flex max-h-full w-[620px] animate-pop-in flex-col overflow-hidden rounded-2xl border-2",
          victory ? "border-amber-400/70 shadow-[0_0_40px_rgb(250_204_21/0.25)]" : "border-red-600/70 shadow-[0_0_40px_rgb(220_38_38/0.3)]",
        )}
      >
        {/* ── 상단 배너 ── */}
        <div className={cx("relative shrink-0 px-3 pt-2.5 pb-2 text-center", victory ? "bg-gradient-to-b from-amber-700/45 to-transparent" : "bg-gradient-to-b from-red-900/55 to-transparent")}>
          <div className="flex items-center justify-center gap-2">
            {victory ? <Trophy className="size-7 text-amber-300 drop-shadow-[0_0_8px_rgb(250_204_21/0.8)]" /> : <Skull className="size-7 text-red-400" />}
            <div className="text-left">
              <p className={cx("text-[22px] leading-none font-black tracking-tight", victory ? "text-amber-100" : "text-red-100")}>{victory ? "방어 성공" : "코어 함락"}</p>
              <p className={cx("mt-0.5 text-[10.5px] font-bold", stage.difficulty === "ADVANCED" ? "text-red-300" : "text-amber-300/90")}>
                {stage.label} · {stage.isBossStage ? "보스전" : `${stage.floor}층`}
                {result.firstClear ? <span className="ml-1 rounded bg-amber-400 px-1 text-[9.5px] font-black text-amber-950">최초 클리어</span> : null}
              </p>
            </div>
          </div>
          {victory && result.battleReport ? (
            <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-amber-500/30 bg-black/45 px-2 py-1.5 text-left">
              <ScrollText className="mt-px size-3.5 shrink-0 text-amber-400" />
              <p className="text-[10.5px] leading-snug font-bold text-amber-50/95">
                <span className="mr-1 text-amber-400">전황 보고</span>
                {result.battleReport}
              </p>
            </div>
          ) : null}
          {victory && stage.isBossStage ? (
            <p className="mt-1.5 flex items-center justify-center gap-1 text-[10.5px] font-bold text-yellow-200">
              <Crown className="size-3.5" /> 챕터 보스 격파 — 심층 방어선 사수
            </p>
          ) : null}
          {!victory ? <p className="mt-1.5 text-[10.5px] font-bold text-red-200/80">싸운 몬스터는 경험치를 얻었습니다. 덱을 바꾸거나 훈련한 뒤 다시 도전하세요.</p> : null}
        </div>

        <div className="game-scroll grid min-h-0 flex-1 grid-cols-2 content-start gap-x-2.5 px-3 pb-2">
          <div className="min-w-0">
          {/* ── 별점 ── */}
          {victory && result.starChecks ? (
            <div className="mt-1 rounded-xl border border-amber-500/40 bg-amber-950/25 px-2 py-1.5">
              <div className="flex items-center justify-between">
                <Stars count={result.stars ?? 1} size={22} className="animate-pop-in" />
                {(result.stars ?? 0) > (result.prevStars ?? 0) && (result.prevStars ?? 0) > 0 ? (
                  <span className="rounded bg-amber-400 px-1 text-[9.5px] font-black text-amber-950">최고 기록 갱신</span>
                ) : null}
              </div>
              <ul className="mt-1 flex flex-col gap-0.5">
                {result.starChecks.map((c) => (
                  <li key={c.label} className={cx("flex items-center gap-1 text-[10px] font-bold", c.met ? "text-amber-100" : "text-stone-500")}>
                    <span className={c.met ? "text-amber-300" : "text-stone-600"}>{c.met ? "★" : "☆"}</span>
                    <span className="min-w-0 flex-1 truncate">{c.label}</span>
                    {c.progress ? <span className="shrink-0 font-mono text-[9.5px] opacity-80">{c.progress}</span> : null}
                  </li>
                ))}
              </ul>
              {result.bonusNote ? <p className="mt-1 text-[9.5px] font-bold text-emerald-300/90">유물 보너스 · {result.bonusNote}</p> : null}
            </div>
          ) : null}

          {/* ── 아깝다 ── */}
          {misses.length || nudge ? (
            <div className="mt-1.5 rounded-xl border border-rose-500/40 bg-rose-950/25 px-2 py-1.5">
              <p className="text-[10px] font-black text-rose-300">아깝다!</p>
              <ul className="mt-0.5 flex flex-col gap-0.5">
                {misses.map((c) => (
                  <li key={c.label} className="text-[10px] leading-snug font-bold text-rose-100/90">
                    ☆ {c.label} — <span className="text-rose-300">{c.shortfall}</span>
                  </li>
                ))}
                {nudge ? (
                  <li className="text-[10px] leading-snug font-bold text-amber-100/90">
                    ▲ {nudge.text}
                    {nudge.hint ? <span className="text-amber-300"> · {nudge.hint}</span> : null}
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}

          {/* ── 전투 통계 ── */}
          <StatsBlock battle={battle} victory={victory} />
          </div>
          <div className="min-w-0">

          {/* ── 보상 ── */}
          <div className="mt-2 rounded-xl border border-stone-700/80 bg-black/40 p-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black text-ash">획득 보상</span>
              <div className="flex flex-wrap justify-end gap-1">
                {multiplierBadges(result).map((b) => (
                  <span key={b.text} className={cx("rounded border px-1.5 py-px text-[10px] font-black", b.cls)}>
                    {b.text}
                  </span>
                ))}
              </div>
            </div>
            <div className="mt-1.5 flex items-center justify-center gap-2">
              <CurrencyPill kind="gold" value={gold} />
              <CurrencyPill kind="mana" value={mana} />
            </div>
          </div>

          {/* ── 경험치 ── */}
          <XpBlock xp={result.xp} branches={unitBranches} />

          {/* ── 해금 알림 ── */}
          {banners.length ? (
            <div className="mt-2 flex flex-col gap-1.5">
              {banners.map((b, i) => (
                <div
                  key={b.key}
                  className="relative flex animate-pop-in items-center gap-2 overflow-hidden rounded-xl border-2 border-yellow-300/90 bg-gradient-to-r from-yellow-700/70 via-amber-800/60 to-yellow-900/70 p-1.5 pr-2 shadow-[0_0_18px_rgb(250_204_21/0.45)]"
                  style={{ animationDelay: `${0.9 + i * 0.15}s` }}
                >
                  <div className="pointer-events-none absolute inset-0 animate-shimmer bg-[linear-gradient(110deg,transparent_30%,rgb(255_255_255/0.22)_50%,transparent_70%)] bg-[length:200%_100%]" />
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-yellow-200/60 bg-black/40">
                    {b.sprite ? <SpriteToken id={b.sprite} size={36} /> : <Unlock className="size-5 text-yellow-200" />}
                  </div>
                  <div className="relative min-w-0 flex-1">
                    <p className="flex items-center gap-1 text-[9.5px] font-black text-yellow-200">
                      <Sparkles className="size-3" /> 해금 · {b.tag}
                    </p>
                    <p className="truncate text-[13px] leading-tight font-black text-yellow-50">{b.title}</p>
                    <p className="truncate text-[10px] font-bold text-yellow-100/75">{b.sub}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
          </div>
        </div>

        {/* ── 하단 분기 버튼 ── */}
        <div className="grid shrink-0 grid-cols-4 gap-1.5 border-t border-stone-700/70 bg-black/40 p-2">
          <GameButton className="h-11 flex-col gap-0 text-[12.5px] leading-tight" onClick={() => go(() => changeScene("BARRACKS"))}>
            <span className="flex items-center gap-1">
              <Users className="size-3.5" /> 군단 정비
            </span>
            <span className="text-[9.5px] font-bold opacity-70">덱 · 훈련 · 진화</span>
          </GameButton>
          <GameButton
            variant={victory ? "secondary" : "primary"}
            className="h-11 flex-col gap-0 text-[12.5px] leading-tight"
            onClick={() =>
              go(() => {
                leaving.current = true;
                onRetry();
              })
            }
          >
            <span className="flex items-center gap-1">
              <RotateCcw className="size-3.5" /> 재도전
            </span>
            <span className="text-[9.5px] font-bold opacity-70">배치 유지</span>
          </GameButton>
          {victory ? (
            <GameButton variant="primary" className="h-11 text-[12.5px]" disabled={!nextStage} onClick={() => go(goNext)}>
              <ChevronsRight className="size-4" />
              다음 스테이지
              {nextStage ? <span className="text-[10px] font-bold opacity-75">{nextStage.label}</span> : null}
            </GameButton>
          ) : null}
          <GameButton className={cx("h-11 text-[12.5px]", !victory && "col-span-2")} onClick={() => go(() => changeScene("STAGE_SELECT"))}>
            <MapIcon className="size-4" /> 스테이지 선택
          </GameButton>
        </div>
      </div>

      {story?.storyCard ? <StoryCardModal card={story.storyCard} isBoss={story.isBossStage} label={story.label} onDone={finishStory} /> : null}
    </div>
  );
}

function XpBlock({ xp, branches }: { xp: StageOutcome["xp"]; branches: Partial<Record<MonsterId, BranchChoice>> }) {
  if (!xp.length) return null;
  const list = [...xp].sort((a, b) => b.toLevel - b.fromLevel - (a.toLevel - a.fromLevel) || b.xp - a.xp).slice(0, 7);
  return (
    <div className="mt-2 rounded-xl border border-sky-700/50 bg-sky-950/20 p-2">
      <p className="text-[10px] font-black text-sky-300">경험치</p>
      <ul className="mt-1 flex flex-col gap-0.5">
        {list.map((g) => {
          const name = g.ref.kind === "MONSTER" ? monsterDisplayName(g.ref.id, branches[g.ref.id]) : `군주 ${ALLY_BOSSES[g.ref.id].name}`;
          const up = g.toLevel > g.fromLevel;
          return (
            <li key={`${g.ref.kind}:${g.ref.id}`} className="flex items-center gap-1 text-[10px] font-bold text-bone/90">
              <span className="min-w-0 flex-1 truncate">{name}</span>
              <span className="shrink-0 font-mono text-sky-200">+{g.xp}</span>
              {up ? (
                <span className="shrink-0 animate-pop-in rounded bg-emerald-500/25 px-1 font-mono text-[9.5px] font-black text-emerald-200">
                  Lv.{g.fromLevel}→{g.toLevel}
                </span>
              ) : (
                <span className="shrink-0 font-mono text-[9.5px] text-stone-400">Lv.{g.toLevel}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function StatsBlock({ battle, victory }: { battle: BattleSummary | null; victory: boolean }) {
  if (!battle) return null;
  const mvp = battle.mvp;
  const share = mvp && battle.totalDamage > 0 ? Math.round((mvp.dealt / battle.totalDamage) * 100) : 0;
  const mm = Math.floor(battle.durationSec / 60);
  const ss = Math.floor(battle.durationSec % 60);
  const cells: [ReactNode, string, string][] = [
    [<Swords key="k" className="size-3 text-red-300" />, "처치", `${battle.kills}/${battle.totalEnemies}`],
    [<Skull key="c" className="size-3 text-violet-300" />, "코어", `${battle.coreHp}/${battle.coreMaxHp}`],
    [<Clock key="t" className="size-3 text-sky-300" />, "전투 시간", `${mm}:${String(ss).padStart(2, "0")}`],
  ];
  return (
    <div className="mt-1">
      <div className="grid grid-cols-3 gap-1">
        {cells.map(([icon, k, v]) => (
          <div key={k} className="rounded-lg border border-stone-800 bg-black/45 px-1 py-1 text-center">
            <p className="flex items-center justify-center gap-0.5 text-[9.5px] font-bold text-ash">
              {icon}
              {k}
            </p>
            <p className="font-mono text-[14px] leading-tight font-black text-bone tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      {mvp ? (
        <div className={cx("mt-1.5 flex items-center gap-2 rounded-xl border p-1.5", victory ? "border-amber-500/50 bg-amber-950/40" : "border-stone-600/60 bg-stone-900/50")}>
          <div className="relative flex size-12 shrink-0 items-center justify-center rounded-lg border border-amber-300/50 bg-black/50">
            <SpriteToken id={mvp.ref.id} size={44} />
            <span className="absolute -top-1.5 -left-1.5 rounded bg-amber-400 px-1 text-[9px] font-black text-amber-950">MVP</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[9.5px] font-black text-amber-300">피해량 MVP</p>
            <p className="truncate text-[13.5px] leading-tight font-black text-bone">{mvp.name}</p>
            <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-black/60">
              <div className="h-full rounded-full bg-gradient-to-r from-amber-600 to-yellow-300" style={{ width: `${share}%` }} />
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="font-mono text-[14px] leading-tight font-black text-amber-100 tabular-nums">{fmt(Math.round(mvp.dealt))}</p>
            <p className="text-[9.5px] font-bold text-ash">
              {share}% · {mvp.kills}처치
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
