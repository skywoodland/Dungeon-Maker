"use client";

/**
 * WORLD — 월드맵 (SPEC_V4 §1.2, §2.2, §8.1)
 * 챕터 5개 x 스테이지 4개. 일반/영웅 난이도. 오른쪽 패널에서 맵 미리보기 · 보상 · 출격.
 * 군단 · 특성 트리로 가는 큰 버튼은 하단에 둔다 (상단 웹앱 탭 금지).
 */

import { CalendarCheck, ChevronLeft, Crown, Flame, Heart, Infinity as InfinityIcon, Lock, Shuffle, Skull, Sparkles, Swords, Users } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { CHAPTER_NAMES, ENEMIES, FIRST_CLEAR_MUL, HEROIC_MUL, REPLAY_MUL, STAR_LIVES, baseGold } from "@/data/balance";
import { CHALLENGES, challengeGold } from "@/data/challenges";
import { ENDLESS_UNLOCK_S, MUTATORS, endlessBase, weekKey, weeklyFor, weeklyGold } from "@/data/modes";
import { GIMMICK_TEXT } from "@/engine/battle";
import type { EnemyId } from "@/types/game";
import { getStage, stageHeadcount, stageKey } from "@/data/stages";
import { dailyMissionsFor, currentDaily, DAILY_MISSIONS } from "@/data/missions";
import { highestClearedNormal } from "@/data/guides";
import { highestClearedHeroic, isStageUnlocked, useGameStore } from "@/store/useGameStore";
import type { Difficulty } from "@/types/game";

import { CurrencyHud, Dialog, GameButton, IconButton, OverlayButtons, Segmented, Stars, cx, fmt } from "../ui/GameUI";
import { SceneGuide } from "../ui/GuideCard";
import { MapThumb } from "../ui/MapThumb";
import { SpriteToken } from "../ui/SpriteToken";
import { DungeonBackdrop } from "./DungeonBackdrop";

/** 챕터 패널 안 스테이지 노드 위치 (패널 좌표) */
const NODE_POS = [
  { x: 50, y: 210 },
  { x: 140, y: 120 },
  { x: 240, y: 200 },
  { x: 330, y: 95 },
];

const CHAPTER_TINT = ["#4d5a2a", "#7a3a22", "#2c4a7a", "#5a4a5a", "#8a2a1a"];

export function WorldScene() {
  const changeScene = useGameStore((s) => s.changeScene);
  const startStage = useGameStore((s) => s.startStage);
  const openOverlay = useGameStore((s) => s.openOverlay);
  const stageRecords = useGameStore((s) => s.stageRecords);
  const daily = useGameStore((s) => s.daily);
  const challengesDone = useGameStore((s) => s.challengesDone);
  const weeklyDone = useGameStore((s) => s.weeklyDone);
  const endlessBest = useGameStore((s) => s.endlessBest);
  const [modeDlg, setModeDlg] = useState<"WEEKLY" | "ENDLESS" | null>(null);

  const progress = highestClearedNormal({ stageRecords });
  const heroicProgress = highestClearedHeroic({ stageRecords });
  const frontierOf = (d: Difficulty) => Math.min(20, (d === "HEROIC" ? heroicProgress : progress) + 1);
  const [chapter, setChapter] = useState(Math.ceil(frontierOf("NORMAL") / 4));
  const [difficulty, setDifficultyRaw] = useState<Difficulty>("NORMAL");
  const [selected, setSelected] = useState(frontierOf("NORMAL"));
  // 난이도마다 진행이 따로라, 바꾸면 그 난이도의 최전선으로 옮긴다
  const frontier = frontierOf(difficulty);
  const setDifficulty = (d: Difficulty) => {
    if (d === difficulty) return;
    setDifficultyRaw(d);
    const f = frontierOf(d);
    setChapter(Math.ceil(f / 4));
    setSelected(f);
  };

  const S = Math.min(Math.max(selected, (chapter - 1) * 4 + 1), chapter * 4);
  const stage = useMemo(() => getStage(difficulty, S), [difficulty, S]);
  const record = stageRecords[stageKey(difficulty, S)];
  const unlocked = isStageUnlocked({ stageRecords }, difficulty, S);
  const firstClear = !record?.cleared;
  const reward = Math.round(baseGold(S) * (firstClear ? FIRST_CLEAR_MUL : REPLAY_MUL) * (difficulty === "HEROIC" ? HEROIC_MUL : 1));

  const dailyNow = currentDaily(daily);
  const dailyReady = dailyMissionsFor(dailyNow.date).some((id) => !dailyNow.claimed.includes(id) && (dailyNow.progress[id] ?? 0) >= DAILY_MISSIONS[id].goal);

  const heroicOpen = (s: number) => isStageUnlocked({ stageRecords }, "HEROIC", s);
  const challenge = CHALLENGES[S];
  const challengeDone = challengesDone.includes(stageKey(difficulty, S));
  const gimmick = GIMMICK_TEXT[stage.chapter];
  const advice = useMemo(() => stageAdvice(stage.waves.flatMap((w) => w.groups.flatMap((g) => [g.enemy, ...(g.party ?? [])]))), [stage]);
  const wk = weekKey();
  const weekly = weeklyFor(wk, progress);
  const endlessOpen = progress >= ENDLESS_UNLOCK_S;

  return (
    <div className="absolute inset-0 flex flex-col">
      <DungeonBackdrop intensity={0.35} />

      {/* 상단 바 */}
      <div className="relative z-10 flex h-11 shrink-0 items-center gap-2 border-b border-amber-900/30 bg-gradient-to-b from-black/85 to-black/30 px-2.5">
        <IconButton label="타이틀" className="touch-hit-down" onClick={() => changeScene("TITLE")}>
          <ChevronLeft className="size-5" />
        </IconButton>
        <p className="text-[15px] font-extrabold text-bone">월드맵</p>
        <span className="text-[11px] text-ash">{difficulty === "HEROIC" ? "영웅 " : ""}진행 {difficulty === "HEROIC" ? heroicProgress : progress}/20</span>
        <div className="ml-auto flex items-center gap-1.5">
          <CurrencyHud />
          <IconButton label="일일 임무" className="touch-hit-down relative" onClick={() => openOverlay("MISSIONS")}>
            <CalendarCheck className="size-4" />
            {dailyReady ? <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-red-500 ring-2 ring-black" /> : null}
          </IconButton>
          <OverlayButtons />
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 gap-2 p-2">
        {/* 챕터 목록 */}
        <div className="flex w-[118px] shrink-0 flex-col gap-1.5">
          {([1, 2, 3, 4, 5] as const).map((ch) => CHAPTER_NAMES[ch]).map((name, i) => {
            const ch = i + 1;
            const open = (ch - 1) * 4 + 1 <= frontier;
            const stars = [1, 2, 3, 4].reduce((a, f) => a + (stageRecords[stageKey(difficulty, (ch - 1) * 4 + f)]?.stars ?? 0), 0);
            return (
              <button
                key={ch}
                type="button"
                disabled={!open}
                onClick={() => {
                  setChapter(ch);
                  setSelected(Math.min(frontier, ch * 4) >= (ch - 1) * 4 + 1 ? Math.min(frontier, ch * 4) : (ch - 1) * 4 + 1);
                }}
                className={cx(
                  "flex flex-1 flex-col justify-center rounded-lg border px-2 text-left transition-colors",
                  chapter === ch ? "border-amber-400/80 bg-gradient-to-r from-amber-900/70 to-black/60" : "border-stone-700/70 bg-black/50",
                  !open && "opacity-40",
                )}
              >
                <span className="flex items-center gap-1 text-[10px] font-bold text-amber-300/80">
                  {open ? null : <Lock className="size-2.5" />} 챕터 {ch}
                </span>
                <span className="truncate text-[12px] font-extrabold text-bone">{name}</span>
                <span className="font-mono text-[9.5px] text-ash">★ {stars}/12</span>
              </button>
            );
          })}
        </div>

        {/* 챕터 지도 */}
        <div
          className="relative min-w-0 flex-1 overflow-hidden rounded-xl border border-amber-900/50"
          style={{ background: `radial-gradient(ellipse at 40% 40%, ${CHAPTER_TINT[chapter - 1]}cc, #0d0b0e 75%)` }}
        >
          <div className="absolute top-2 left-2 z-10 w-[150px]">
            <Segmented<Difficulty>
              value={difficulty}
              onChange={setDifficulty}
              options={[
                { value: "NORMAL", label: "일반" },
                { value: "HEROIC", label: "영웅", disabled: !heroicOpen(1) },
              ]}
            />
          </div>
          <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 380 300" preserveAspectRatio="none">
            <polyline
              points={NODE_POS.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="none"
              stroke="rgba(240,162,58,0.45)"
              strokeWidth="4"
              strokeDasharray="8 8"
            />
          </svg>
          {NODE_POS.map((p, f) => {
            const s = (chapter - 1) * 4 + f + 1;
            const st = getStage(difficulty, s);
            const rec = stageRecords[stageKey(difficulty, s)];
            const open = isStageUnlocked({ stageRecords }, difficulty, s);
            const active = s === S;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setSelected(s)}
                className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
                style={{ left: `${(p.x / 380) * 100}%`, top: `${(p.y / 300) * 100}%` }}
              >
                <span
                  className={cx(
                    "flex items-center justify-center rounded-full border-[3px] font-black shadow-[0_4px_10px_rgb(0_0_0/0.7)]",
                    st.isBoss ? "size-14 text-[15px]" : "size-11 text-[13px]",
                    !open
                      ? "border-stone-700 bg-stone-900 text-stone-500"
                      : rec?.cleared
                        ? "border-amber-300 bg-gradient-to-b from-amber-600 to-amber-900 text-amber-50"
                        : st.isBoss
                          ? "animate-pulse-glow border-red-400 bg-gradient-to-b from-red-700 to-red-950 text-red-50"
                          : "animate-pulse-glow border-amber-200 bg-gradient-to-b from-stone-600 to-stone-900 text-bone",
                    active && "ring-4 ring-amber-300/70",
                  )}
                >
                  {!open ? <Lock className="size-4" /> : st.isBoss ? <Skull className="size-6" /> : st.label}
                </span>
                <span className="mt-0.5 rounded bg-black/70 px-1.5 text-[10px] font-bold whitespace-nowrap text-bone">{st.isBoss ? `${st.label} 보스` : st.name}</span>
                {rec?.cleared ? <Stars count={rec.stars} size={11} /> : null}
              </button>
            );
          })}
        </div>

        {/* 스테이지 정보 */}
        <div className="panel-stone flex w-[226px] shrink-0 flex-col rounded-xl p-2">
          <div className="flex items-center gap-1.5">
            <span className={cx("rounded px-1.5 text-[10px] font-black", difficulty === "HEROIC" ? "bg-red-900 text-red-100" : "bg-amber-900 text-amber-100")}>
              {difficulty === "HEROIC" ? "영웅" : "일반"} {stage.label}
            </span>
            <p className="truncate text-[13.5px] font-extrabold text-bone">{stage.name}</p>
          </div>
          <div className="mt-1.5 overflow-hidden rounded-lg border border-stone-700 bg-black">
            <MapThumb mapId={stage.mapId} boss={stage.isBoss} className="h-[64px] w-full" />
          </div>
          <div className="mt-1.5 grid grid-cols-3 gap-1 text-center">
            <Info label="웨이브" value={`${stage.waves.length}`} />
            <Info label="모험가" value={`${stageHeadcount(stage)}`} />
            <Info label="생명" value={<span className="inline-flex items-center gap-0.5"><Heart className="size-3 fill-red-500 text-red-500" />{stage.lives}</span>} />
          </div>
          {stage.newEnemies.length ? (
            <div className="mt-1.5 flex items-center gap-1 rounded-md bg-black/40 px-1.5 py-1">
              <Sparkles className="size-3 shrink-0 text-amber-300" />
              <span className="shrink-0 text-[9.5px] font-bold whitespace-nowrap text-amber-200">새 적</span>
              <div className="flex gap-0.5">
                {stage.newEnemies.slice(0, 4).map((e) => (
                  <SpriteToken key={e} id={ENEMIES[e].sprite} size={22} animate={false} />
                ))}
              </div>
              <span className="truncate text-[9.5px] text-ash">{stage.newEnemies.map((e) => ENEMIES[e].name).join(" · ")}</span>
            </div>
          ) : null}
          <div className="game-scroll mt-1 min-h-0 flex-1 space-y-0.5 text-[9.5px] leading-snug">
            <p className="text-ash">
              ★ 조건 · 클리어 ★1 · 생명 {STAR_LIVES[difficulty][0]}↑ ★2 · {STAR_LIVES[difficulty][1]}↑ ★3
            </p>
            {challenge ? (
              <p className={challengeDone ? "text-emerald-300" : "text-amber-100/90"}>
                {challengeDone ? "✔" : "◎"} 도전 · {challenge.text} {challengeDone ? "" : `(+${fmt(challengeGold(S, difficulty))} G)`}
              </p>
            ) : null}
            {gimmick ? (
              <p className="text-sky-200/90">
                ⚑ {gimmick.name} · {gimmick.desc}
              </p>
            ) : null}
            {advice.length ? <p className="text-emerald-200/80">추천 · {advice.join(" · ")}</p> : null}
          </div>
          <div className="mt-1 flex items-center justify-between rounded-md bg-black/40 px-2 py-1">
            <span className="text-[10.5px] text-ash">{firstClear ? "최초 클리어" : "반복 클리어"}</span>
            <span className="font-mono text-[12px] font-bold text-amber-200">+{fmt(reward)} G~</span>
          </div>
          <div className="mt-1 flex items-center justify-between px-1">
            <span className="text-[10px] text-ash">최고 기록</span>
            {record?.cleared ? <Stars count={record.stars} size={12} /> : <span className="text-[10px] text-stone-500">—</span>}
          </div>
          <GameButton
            variant={stage.isBoss ? "danger" : "primary"}
            className="mt-1 h-10 w-full shrink-0 text-[15px]"
            disabled={!unlocked}
            onClick={() => startStage({ difficulty, index: S })}
          >
            {unlocked ? (
              <>
                <Swords className="size-4" /> 출격
              </>
            ) : (
              <>
                <Lock className="size-4" /> {difficulty === "HEROIC" && S === 1 ? "일반 1-1 클리어 필요" : difficulty === "HEROIC" ? "이전 영웅 스테이지 클리어" : "이전 스테이지 클리어"}
              </>
            )}
          </GameButton>
        </div>
      </div>

      {/* 하단: 군단 · 특성 */}
      <div className="relative flex h-[52px] shrink-0 items-center gap-2 border-t border-amber-900/30 bg-black/60 px-2">
        <GameButton className="h-10 flex-1 text-[13px]" onClick={() => changeScene("LEGION")}>
          <Users className="size-4" /> 군단 · 해금 · 군주
        </GameButton>
        <GameButton className="h-10 flex-1 text-[13px]" onClick={() => changeScene("TALENT")}>
          <Crown className="size-4" /> 특성 트리
        </GameButton>
        <GameButton className="relative h-10 flex-1 text-[12.5px]" onClick={() => setModeDlg("WEEKLY")}>
          <Shuffle className="size-4" /> 주간 변형
          {weeklyDone !== wk ? <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-red-500 ring-2 ring-black" /> : null}
        </GameButton>
        <GameButton className="h-10 flex-1 text-[12.5px]" disabled={!endlessOpen} onClick={() => setModeDlg("ENDLESS")}>
          {endlessOpen ? <InfinityIcon className="size-4" /> : <Lock className="size-3.5" />} 끝없는 심연
        </GameButton>
      </div>

      {modeDlg === "WEEKLY" ? (
        <Dialog onClose={() => setModeDlg(null)} className="max-w-[380px]">
          <p className="flex items-center gap-1.5 text-[15px] font-extrabold text-bone">
            <Shuffle className="size-4 text-amber-300" /> 이번 주 변형 규칙
          </p>
          <p className="mt-1 text-[12px] text-ash">일반 {getStage("NORMAL", weekly.S).label} {getStage("NORMAL", weekly.S).name} — 매주 월요일에 바뀌어요</p>
          <div className="mt-2 rounded-lg border border-amber-700/60 bg-amber-950/30 p-2">
            <p className="text-[14px] font-extrabold text-amber-200">{MUTATORS[weekly.mutator].name}</p>
            <p className="text-[12px] text-bone/85">{MUTATORS[weekly.mutator].desc}</p>
          </div>
          <p className="mt-2 text-[11.5px] text-ash">
            이번 주 첫 승리 보상 <span className="font-bold text-amber-200">{fmt(weeklyGold(weekly.S))} G</span>
            {weeklyDone === wk ? " · 이미 받았어요 (연습은 계속 가능)" : ""}. 별 · 클리어 기록에는 영향 없어요.
          </p>
          <div className="mt-3 flex gap-2">
            <GameButton className="h-10 flex-1 text-sm" onClick={() => setModeDlg(null)}>
              닫기
            </GameButton>
            <GameButton variant="primary" className="h-10 flex-[1.4] text-sm" onClick={() => startStage({ difficulty: "NORMAL", index: weekly.S, mode: "WEEKLY", mutator: weekly.mutator })}>
              <Swords className="size-4" /> 도전
            </GameButton>
          </div>
        </Dialog>
      ) : null}
      {modeDlg === "ENDLESS" ? (
        <Dialog onClose={() => setModeDlg(null)} className="max-w-[380px]">
          <p className="flex items-center gap-1.5 text-[15px] font-extrabold text-bone">
            <Flame className="size-4 text-red-400" /> 끝없는 심연
          </p>
          <p className="mt-1 text-[12px] leading-snug text-bone/85">
            웨이브가 끝없이 이어지고 매 웨이브 적 HP가 9%씩 늘어나요. 얼마나 버티는지가 기록이 돼요.
          </p>
          <p className="mt-1.5 text-[11.5px] text-ash">
            무대 · 일반 {getStage("NORMAL", endlessBase(progress)).label} {getStage("NORMAL", endlessBase(progress)).name} (깬 곳 중 가장 깊은 판) · 생명 10
          </p>
          <p className="mt-1 text-[11.5px] text-ash">
            보상 · 버틴 웨이브 × 20 G, 최고 기록을 넘긴 웨이브마다 +60 G
          </p>
          <p className="mt-1.5 text-[13px] font-extrabold text-violet-200">최고 기록 {endlessBest}웨이브</p>
          <div className="mt-3 flex gap-2">
            <GameButton className="h-10 flex-1 text-sm" onClick={() => setModeDlg(null)}>
              닫기
            </GameButton>
            <GameButton variant="danger" className="h-10 flex-[1.4] text-sm" onClick={() => startStage({ difficulty: "NORMAL", index: endlessBase(progress), mode: "ENDLESS" })}>
              <InfinityIcon className="size-4" /> 입장
            </GameButton>
          </div>
        </Dialog>
      ) : null}

      <SceneGuide id="w-world" />
    </div>
  );
}

/** 스테이지에 나오는 적을 보고 덱 추천 한 줄 */
function stageAdvice(ids: EnemyId[]): string[] {
  const set = new Set(ids);
  const out: string[] = [];
  const has = (f: (e: (typeof ENEMIES)[EnemyId]) => boolean) => [...set].some((id) => f(ENEMIES[id]));
  if (has((e) => e.flying)) out.push("대공 카드");
  if (has((e) => e.armor >= 0.3)) out.push("마법 피해 (갑옷 적)");
  if (has((e) => e.magicResist >= 0.3)) out.push("물리 피해 (마법사)");
  if (has((e) => !!e.heal)) out.push("사제 먼저");
  if (has((e) => !!e.thief)) out.push("보조 코어 앞 저지형");
  if (has((e) => !!e.sapper)) out.push("포탑 앞 저지형");
  return out.slice(0, 4);
}

function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-md bg-black/40 py-0.5">
      <p className="text-[9px] text-ash">{label}</p>
      <p className="font-mono text-[12px] font-bold text-bone">{value}</p>
    </div>
  );
}
