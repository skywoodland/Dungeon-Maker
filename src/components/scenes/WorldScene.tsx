"use client";

/**
 * WORLD — 월드맵 (SPEC_V4 §1.2, §2.2, §8.1)
 * 챕터 5개 x 스테이지 4개. 일반/영웅 난이도. 오른쪽 패널에서 맵 미리보기 · 보상 · 출격.
 * 군단 · 특성 트리로 가는 큰 버튼은 하단에 둔다 (상단 웹앱 탭 금지).
 */

import { Flame, Infinity as InfinityIcon, Shuffle, Swords } from "lucide-react";
import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

import { canFullscreen, isStandalone, toggleFullscreen } from "@/engine/pwa";

import { CHAPTER_NAMES, ENEMIES, FIRST_CLEAR_MUL, HEROIC_MUL, REPLAY_MUL, STAR_LIVES, baseGold } from "@/data/balance";
import { CHALLENGES, challengeGold } from "@/data/challenges";
import { ENDLESS_UNLOCK_S, MUTATORS, endlessBase, weekKey, weeklyFor, weeklyGold } from "@/data/modes";
import { GIMMICK_TEXT } from "@/engine/battle";
import type { EnemyId, MapTheme } from "@/types/game";
import { getStage, stageHeadcount, stageKey } from "@/data/stages";
import { dailyMissionsFor, currentDaily, DAILY_MISSIONS } from "@/data/missions";
import { highestClearedNormal } from "@/data/guides";
import { highestClearedHeroic, isStageUnlocked, useGameStore } from "@/store/useGameStore";
import type { Difficulty } from "@/types/game";

import { CloseButton, CurrencyHud, Dialog, GameButton, RingButton, Ribbon, SideIcon, Stars, cx, fmt, tapFeedback } from "../ui/GameUI";
import { GameIcon, type IconName } from "../ui/GameIcons";
import { SceneGuide } from "../ui/GuideCard";
import { WorldMapArt } from "../ui/WorldMapArt";
import { MapThumb } from "../ui/MapThumb";
import { SpriteToken } from "../ui/SpriteToken";
import { RecommendPanel, ThreatPanel } from "../ui/ThreatInfo";


/** 전체 화면 지도 위 스테이지 깃발 위치 (720x405) — 챕터마다 다른 굽은 길 */
const NODE_FULL = [
  [{ x: 150, y: 300 }, { x: 270, y: 175 }, { x: 420, y: 265 }, { x: 560, y: 160 }],
  [{ x: 140, y: 190 }, { x: 280, y: 290 }, { x: 430, y: 170 }, { x: 575, y: 260 }],
  [{ x: 150, y: 270 }, { x: 260, y: 150 }, { x: 410, y: 245 }, { x: 565, y: 150 }],
  [{ x: 145, y: 160 }, { x: 290, y: 270 }, { x: 440, y: 160 }, { x: 570, y: 280 }],
  [{ x: 150, y: 290 }, { x: 280, y: 190 }, { x: 420, y: 290 }, { x: 565, y: 175 }],
];
const CHAPTER_ICON: IconName[] = ["tree", "swords", "crystal", "castle", "flame"];
/** 챕터 색보정 — 위는 맑게, 아래는 깊게 (그림 같은 공기감) */
const CHAPTER_GRADE = [
  "linear-gradient(180deg, rgb(255 255 220 / 0.12), transparent 30%, transparent 70%, rgb(10 20 5 / 0.3))",
  "linear-gradient(180deg, rgb(255 230 180 / 0.12), transparent 30%, transparent 70%, rgb(40 10 0 / 0.3))",
  "linear-gradient(180deg, rgb(200 200 255 / 0.12), transparent 30%, transparent 70%, rgb(10 5 40 / 0.35))",
  "linear-gradient(180deg, rgb(255 245 220 / 0.12), transparent 30%, transparent 70%, rgb(20 10 20 / 0.3))",
  "linear-gradient(180deg, rgb(255 160 80 / 0.15), transparent 30%, transparent 70%, rgb(40 5 0 / 0.4))",
];

function trailPath(pts: { x: number; y: number }[]): string {
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const mx = (a.x + b.x) / 2;
    d += ` C${mx} ${a.y} ${mx} ${b.y} ${b.x} ${b.y}`;
  }
  return d;
}

/** 보스 스테이지 대표 적 (마지막 웨이브의 보스) */
function bossOf(st: ReturnType<typeof getStage>): EnemyId {
  const all = st.waves.flatMap((w) => w.groups.map((g) => g.enemy));
  return all.find((e) => ENEMIES[e].cls === "BOSS") ?? all[all.length - 1];
}

function FullscreenSide() {
  const supported = useSyncExternalStore(noSub, () => canFullscreen() && !isStandalone(), () => false);
  if (!supported) return null;
  return <SideIcon icon="expand" label="전체 화면" onClick={() => void toggleFullscreen()} />;
}
const noSub = () => () => {};

const CHAPTER_TINT = ["#1c2214", "#28170f", "#111624", "#1c181d", "#1b0e0a"];
const CHAPTER_THEME: MapTheme[] = ["moss", "canyon", "crystal", "cathedral", "lava"];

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
  const [infoOpen, setInfoOpen] = useState(false);
  // v3 대규모 패치: Ⅳ 갈래 환불 안내 (한 번만 — 메모리에만 있고 저장되지 않는다)
  const branchRefund = useGameStore((s) => (s as { branchRefund?: number }).branchRefund ?? 0);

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
  const wk = weekKey();
  const weekly = weeklyFor(wk, progress);
  const endlessOpen = progress >= ENDLESS_UNLOCK_S;

  const chapterStars = (ch: number) => [1, 2, 3, 4].reduce((a, f) => a + (stageRecords[stageKey(difficulty, (ch - 1) * 4 + f)]?.stars ?? 0), 0);
  const pickChapter = (ch: number) => {
    if (ch < 1 || ch > 5 || (ch - 1) * 4 + 1 > frontier) return;
    setChapter(ch);
    setSelected(Math.min(frontier, ch * 4) >= (ch - 1) * 4 + 1 ? Math.min(frontier, ch * 4) : (ch - 1) * 4 + 1);
  };
  const nodes = NODE_FULL[chapter - 1];

  return (
    <div className="absolute inset-0 overflow-hidden" style={{ background: CHAPTER_TINT[chapter - 1] }}>
      {/* 챕터 지도 (화면 가득) */}
      <WorldMapArt theme={CHAPTER_THEME[chapter - 1]} nodes={nodes} seed={chapter * 131 + 7} className="pointer-events-none absolute inset-0 size-full" />
      <div className="pointer-events-none absolute inset-0" style={{ background: CHAPTER_GRADE[chapter - 1] }} />
      {/* 빛나는 길 */}
      <svg viewBox="0 0 720 405" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full" aria-hidden>
        <path d={trailPath(nodes)} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="8" strokeLinecap="round" />
        <path d={trailPath(nodes)} fill="none" stroke="rgba(255,252,235,0.95)" strokeWidth="2.6" strokeLinecap="round" />
      </svg>

      {/* 스테이지 깃발 */}
      {nodes.map((p, f) => {
        const s = (chapter - 1) * 4 + f + 1;
        const st = getStage(difficulty, s);
        const rec = stageRecords[stageKey(difficulty, s)];
        const open = isStageUnlocked({ stageRecords }, difficulty, s);
        const active = s === S;
        const boss = st.isBoss;
        return (
          <button
            key={s}
            type="button"
            onPointerDown={() => tapFeedback()}
            onClick={() => {
              setSelected(s);
              setInfoOpen(true);
            }}
            className="touch-hit absolute flex -translate-x-1/2 -translate-y-[78%] flex-col items-center"
            style={{ left: p.x, top: p.y }}
          >
            {active && open ? <span className="absolute bottom-[14px] left-1/2 h-4 w-14 -translate-x-1/2 animate-pulse-glow rounded-[50%] bg-amber-300/40" /> : null}
            {boss ? (
              <span className={cx("relative flex items-center justify-center", open && "animate-ec-bob")}>
                <span className={cx("ec-ring ec-ring-red flex size-[50px] items-center justify-center", !open && "grayscale")}>
                  {open ? <SpriteToken id={ENEMIES[bossOf(st)].sprite} size={42} animate={false} /> : <GameIcon name="lock" size={26} />}
                </span>
              </span>
            ) : (
              <span className={cx("relative", active && open && "animate-ec-bob", !open && "grayscale brightness-75")}>
                <GameIcon name={open ? "flag" : "lock"} size={open ? 36 : 28} />
              </span>
            )}
            <span className={cx("ec-text mt-0.5 text-[13px] leading-none", !open && "text-stone-300")}>{st.label}</span>
            <span className="mt-0.5 flex gap-px">
              {[0, 1, 2].map((i) => (
                <span key={i} className={cx("size-[9px] rounded-full border border-black/80", i < (rec?.stars ?? 0) ? "bg-gradient-to-b from-[#fff3b0] to-[#d08a10]" : "bg-black/60")} />
              ))}
            </span>
          </button>
        );
      })}

      {/* 상단: 타이틀 · 명성 / 챕터 / 재화 */}
      <div className="absolute top-1.5 left-2 flex items-start gap-1.5">
        <SideIcon icon="castle" label="타이틀" onClick={() => changeScene("TITLE")} />
        <div className="relative mt-0.5 flex h-[46px] w-[40px] flex-col items-center justify-center rounded-b-[14px] border-2 border-[#2a0a04] bg-gradient-to-b from-[#e0452e] to-[#7a1208] shadow-[inset_0_1px_0_rgb(255_200_170/0.6),0_3px_6px_rgb(0_0_0/0.6)]">
          <span className="ec-text text-[8.5px] leading-none text-amber-100">진행</span>
          <span className="ec-text text-[17px] leading-none">{difficulty === "HEROIC" ? heroicProgress : progress}</span>
          <span className="ec-text text-[8.5px] leading-none text-amber-100/90">/ 20</span>
        </div>
      </div>

      <div className="absolute top-1 left-1/2 flex -translate-x-1/2 flex-col items-center">
        <div className="flex items-center gap-1">
          <button type="button" aria-label="이전 챕터" className={cx("touch-hit ec-gold px-1 text-[22px] leading-none", chapter === 1 && "opacity-30")} onClick={() => pickChapter(chapter - 1)}>
            ‹
          </button>
          {([1, 2, 3, 4, 5] as const).map((ch) => {
            const open = (ch - 1) * 4 + 1 <= frontier;
            return (
              <button
                key={ch}
                type="button"
                aria-label={`챕터 ${ch}`}
                disabled={!open}
                onPointerDown={() => open && tapFeedback()}
                onClick={() => pickChapter(ch)}
                className={cx("touch-hit flex items-center justify-center rounded-full transition-transform", chapter === ch ? "ec-ring size-9 scale-110 shadow-[0_0_14px_rgb(255_200_80/0.7)]" : "ec-ring ec-ring-thin size-7", !open && "opacity-45 grayscale")}
              >
                <GameIcon name={open ? CHAPTER_ICON[ch - 1] : "lock"} size={chapter === ch ? 22 : 17} />
              </button>
            );
          })}
          <button type="button" aria-label="다음 챕터" className={cx("touch-hit ec-gold px-1 text-[22px] leading-none", (chapter === 5 || chapter * 4 + 1 > frontier) && "opacity-30")} onClick={() => pickChapter(chapter + 1)}>
            ›
          </button>
        </div>
        <p className="ec-text mt-1 text-[14px] leading-none whitespace-nowrap">
          챕터{chapter}. {CHAPTER_NAMES[chapter as 1 | 2 | 3 | 4 | 5]}
          <span className="ml-1.5 text-[12px] text-amber-200">★ {chapterStars(chapter)}/12</span>
        </p>
      </div>

      <div className="absolute top-2 right-2 flex items-center gap-1.5">
        <div className="flex overflow-hidden rounded-lg border-2 border-[#120b06]">
          {(["NORMAL", "HEROIC"] as const).map((d) => (
            <button
              key={d}
              type="button"
              disabled={d === "HEROIC" && !heroicOpen(1)}
              onPointerDown={() => tapFeedback()}
              onClick={() => setDifficulty(d)}
              className={cx("ec-text h-[22px] px-2 text-[12px] leading-none", difficulty === d ? (d === "HEROIC" ? "bg-gradient-to-b from-[#ff6b4f] to-[#8e0f08]" : "bg-gradient-to-b from-[#ffd34d] to-[#b8650a]") : "bg-gradient-to-b from-[#4a3a2a] to-[#2c2219] text-stone-300", d === "HEROIC" && !heroicOpen(1) && "opacity-40")}
            >
              {d === "HEROIC" ? "영웅" : "일반"}
            </button>
          ))}
        </div>
        <CurrencyHud />
      </div>

      {/* 왼쪽 · 오른쪽 아이콘 줄 */}
      <div className="absolute top-[64px] left-1 flex flex-col gap-2.5">
        <SideIcon icon="scroll" label="일일 임무" badge={dailyReady} onClick={() => openOverlay("MISSIONS")} />
        <SideIcon icon="book" label="도감" onClick={() => openOverlay("CODEX")} />
        <FullscreenSide />
      </div>
      <div className="absolute top-[64px] right-1 flex flex-col gap-2.5">
        <SideIcon icon="chest" label="보물고" onClick={() => openOverlay("TREASURY")} />
        <SideIcon icon="gear" label="환경설정" onClick={() => openOverlay("SETTINGS")} />
      </div>

      {/* 하단 메뉴 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[92px] bg-gradient-to-t from-black/75 via-black/35 to-transparent" />
      <div className="absolute bottom-1.5 left-2 flex items-end gap-0.5">
        <RingButton icon="helmet" label="군단" onClick={() => changeScene("LEGION")} />
        <RingButton icon="tree" label="특성 트리" onClick={() => changeScene("TALENT")} />
        <RingButton icon="rune" label="주간 변형" badge={weeklyDone !== wk} onClick={() => setModeDlg("WEEKLY")} red />
        <RingButton icon="portal" label="끝없는 심연" disabled={!endlessOpen} onClick={() => setModeDlg("ENDLESS")} red />
      </div>
      <button
        type="button"
        onPointerDown={() => tapFeedback()}
        onClick={() => setInfoOpen(true)}
        className={cx("ec-btn absolute right-3 bottom-3 h-[50px] w-[176px] text-[19px]", stage.isBoss ? "ec-btn-red" : "ec-btn-red")}
      >
        <GameIcon name="swords" size={26} />
        <span className="flex flex-col items-start leading-none">
          <span className="text-[11.5px] text-amber-100/90">{difficulty === "HEROIC" ? "영웅 " : ""}{stage.label}</span>
          출격
        </span>
      </button>

      {/* 스테이지 정보 팝업 */}
      {infoOpen ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center">
          <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/65" onClick={() => setInfoOpen(false)} />
          <div className="panel-stone relative flex w-[440px] animate-pop-in flex-col p-3 pt-6">
            <Ribbon color={stage.isBoss ? "red" : difficulty === "HEROIC" ? "red" : "teal"} className="absolute -top-5 left-1/2 w-[300px] -translate-x-1/2">
              {stage.label} {stage.name}
            </Ribbon>
            <CloseButton onClick={() => setInfoOpen(false)} className="absolute -top-3 -right-3" />
            <div className="flex gap-2.5">
              <div className="flex w-[170px] shrink-0 flex-col gap-1.5">
                <div className="ec-slot overflow-hidden">
                  <MapThumb mapId={stage.mapId} boss={stage.isBoss} className="h-[84px] w-full" />
                </div>
                <div className="grid grid-cols-3 gap-1 text-center">
                  <Info label="웨이브" value={`${stage.waves.length}`} />
                  <Info label="모험가" value={`${stageHeadcount(stage)}`} />
                  <Info label="생명" value={<span className="inline-flex items-center gap-0.5"><GameIcon name="heart" size={12} />{stage.lives}</span>} />
                </div>
                <div className="flex items-center justify-between rounded-md bg-black/45 px-2 py-1">
                  <span className="text-[11.5px] font-bold text-stone-300">최고 기록</span>
                  {record?.cleared ? <Stars count={record.stars} size={13} /> : <span className="text-[12px] text-stone-500">—</span>}
                </div>
                <RecommendPanel stage={stage} />
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                {stage.newEnemies.length ? (
                  <div className="ec-plank mb-1.5 flex items-center gap-1 px-1.5 py-1">
                    <span className="ec-text shrink-0 text-[12px] text-amber-200">새 적</span>
                    <div className="flex gap-0.5">
                      {stage.newEnemies.slice(0, 4).map((e) => (
                        <SpriteToken key={e} id={ENEMIES[e].sprite} size={24} animate={false} />
                      ))}
                    </div>
                    <span className="truncate text-[11.5px] font-bold text-amber-50/90">{stage.newEnemies.map((e) => ENEMIES[e].name).join(" · ")}</span>
                  </div>
                ) : null}
                <ThreatPanel stage={stage} />
                <div className="game-scroll scroll-fade max-h-[64px] min-h-0 flex-1 space-y-1 pb-1 text-[12px] leading-snug font-semibold">
                  <p className="text-stone-300">
                    ★ 클리어 · ★★ 생명 {STAR_LIVES[difficulty][0]}+ · ★★★ {STAR_LIVES[difficulty][1]}+
                  </p>
                  {challenge ? (
                    <p className={challengeDone ? "text-emerald-300" : "text-amber-100"}>
                      {challengeDone ? "✔" : "◎"} 도전 · {challenge.text} {challengeDone ? "" : `(+${fmt(challengeGold(S, difficulty))} G)`}
                    </p>
                  ) : null}
                  {gimmick ? (
                    <p className="text-sky-200">
                      ⚑ {gimmick.name} · {gimmick.desc}
                    </p>
                  ) : null}
                </div>
                <div className="mt-1 flex items-center gap-1.5 rounded-md bg-black/45 px-2 py-1">
                  <GameIcon name="coin" size={18} />
                  <span className="text-[11.5px] font-bold text-stone-300">{firstClear ? "최초 클리어" : "반복 클리어"}</span>
                  <span className="ec-num ml-auto text-[14px] text-amber-200">+{fmt(reward)} G</span>
                </div>
                <GameButton
                  variant={stage.isBoss ? "danger" : "primary"}
                  className="mt-1.5 h-11 w-full shrink-0 text-[17px]"
                  disabled={!unlocked}
                  onClick={() => startStage({ difficulty, index: S })}
                >
                  {unlocked ? (
                    <>
                      <GameIcon name="swords" size={22} /> 출격
                    </>
                  ) : (
                    <span className="text-[13px]">{difficulty === "HEROIC" && S === 1 ? "일반 1-1 클리어 필요" : difficulty === "HEROIC" ? "이전 영웅 스테이지 클리어" : "이전 스테이지 클리어"}</span>
                  )}
                </GameButton>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {branchRefund > 0 ? (
        <Dialog onClose={() => useGameStore.setState({ branchRefund: 0 } as never)} className="max-w-[380px]">
          <p className="text-[15px] font-extrabold text-bone">속성 상성 업데이트</p>
          <p className="mt-1 text-[12.5px] leading-snug text-ash">
            카드마다 속성이 생기고, 스테이지마다 주력 적이 달라졌어요. Ⅳ 갈래가 속성을 바꾸게 되어 산 갈래를 초기화하고 골드를 돌려드렸어요.
          </p>
          <p className="ec-num mt-2 flex items-center gap-1 text-[16px] text-amber-200">
            <GameIcon name="coin" size={20} /> +{fmt(branchRefund)} G
          </p>
          <p className="mt-1 text-[12px] text-emerald-200">출격 카드에서 위협 · 추천 카드를 보고 덱을 바꿔 보세요.</p>
          <GameButton className="mt-2 h-10 w-full" onClick={() => useGameStore.setState({ branchRefund: 0 } as never)}>
            확인
          </GameButton>
        </Dialog>
      ) : null}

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
          <p className="mt-2 text-[12.5px] text-ash">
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
          <p className="mt-1.5 text-[12.5px] text-ash">
            무대 · 일반 {getStage("NORMAL", endlessBase(progress)).label} {getStage("NORMAL", endlessBase(progress)).name} (깬 곳 중 가장 깊은 판) · 생명 10
          </p>
          <p className="mt-1 text-[12.5px] text-ash">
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
function Info({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-md bg-black/45 py-0.5">
      <p className="text-[10.5px] font-bold text-stone-400">{label}</p>
      <p className="ec-num text-[13px] text-amber-50">{value}</p>
    </div>
  );
}
