"use client";

/* eslint-disable react-hooks/refs -- 엔진 상태 · 카메라는 매 프레임 변하는 ref 이고, HUD 는 0.12초 tick 으로 다시 그린다 (게임 루프) */

/**
 * BATTLE — 킹덤 러쉬식 전투 화면 (SPEC_V4 §4)
 *
 * - 캔버스: 거대 던전 맵 + 카메라 (드래그 이동 · 핀치/휠 확대). 미니맵 · 카메라 버튼 없음 — 화면 밖 위협은 가장자리 표시
 * - 빈 바닥 탭 → 소환 원형 메뉴 (한 번 선택, 다시 눌러 소환). 개체 탭 → 강화 · Ⅳ 갈래 · 회수 · 집결 · 발동 시점
 * - 군주: 초상화(HP 고리 · 60초 부활) + 스킬 2개 (조준 중 시간 0.3배)
 * - 입구 해골: 다음 웨이브 미리보기 → 다시 누르면 조기 호출 (욕심의 대가)
 * - 준비 시간 40초로 시작 (DEPLOY 화면 없음). 결과는 전투 화면 위 오버레이.
 */

import { ChartNoAxesColumn, Gauge, Lock, Pause, Shield, Skull, Star, Target } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type WheelEvent as ReactWheelEvent } from "react";

import { ENEMIES, FEATURE_TEXT, LORDS, SKILLS, SKILL_AIM_SLOWMO, LORD_TIER_STAT, STAGE_COUNT, STAR_LIVES, TRAPS, PREP_FIRST_SEC } from "@/data/balance";
import { cardBrief, enemyTags, enemyWeakness, leakTip, topDamage } from "@/data/describe";
import { clearSnap, saveSnap, takeResume } from "@/lib/battleSnap";
import { BOSS_LINES, ENDINGS, HERO_LINES, LORD_BARKS, LORD_JOIN, guildReport, skinRecolor } from "@/data/story";
import { loadoutOf } from "@/data/cosmetics";
import { battleFeatures, guideById, introGuidesFor } from "@/data/guides";
import { stageHeadcount, stageKey, waveSummary } from "@/data/stages";
import type { BoonPick } from "@/data/boons";
import {
  FIXED_DT,
  battleCards,
  pickBoon,
  callNextWave,
  canCallWave,
  canRally,
  cardCost,
  cardDef,
  cardsForPoint,
  castBlock,
  castSkill,
  commandCap,
  commandLord,
  commandUsed,
  createBattle,
  restoreBattle,
  snapshotBattle,
  drainEvents,
  earlyCallBonus,
  enemiesRemaining,
  isPrep,
  lordUnit,
  lordUpgradeBlock,
  lordUpgradeCost,
  manaRegen,
  nextWaveIn,
  placeCard,
  rebuildBlock,
  rebuildCost,
  rebuildSubCore,
  recall,
  recallRefund,
  resetSoundThrottle,
  resolvePlacement,
  selectable,
  setRally,
  setTrapDelay,
  stepBattle,
  unitById,
  upgrade,
  upgradeBlock,
  upgradeCost,
  upgradeLord,
  wavesCleared,
  zoneOf,
  zonesAt,
  type BattleEvent,
  type BattleState,
  type SoundCue,
} from "@/engine/battle";
import { playSfx, type SfxName } from "@/engine/sound";
import { stageForRef, useGameStore, type StageRef, type StageResult } from "@/store/useGameStore";
import { BATTLE_SPEEDS, type Branch, type CardRef, type EnemyId, type StoryCard, type Tier, type Vec2 } from "@/types/game";

import { StoryCardModal } from "../modals/StoryCardModal";
import { GuideCard, skipAllGuides } from "../ui/GuideCard";
import { GameIcon } from "../ui/GameIcons";
import { Ribbon, cx, useToast } from "../ui/GameUI";
import { SpriteToken } from "../ui/SpriteToken";
import { VIEW_H, VIEW_W, clampCamera, clampZoom, fitZoom, screenToWorld, worldToScreen, zoomAt, type Camera } from "./camera";
import { BoonPicker, DamageMeter, InfoBar, LordPanel, PauseMenu, ResultPanel, RingButton, TIER_NAME, WavePreview, branchLabel, cardSprite, ringSlot } from "./parts";
import { drawBattle, skullMarkers, type RenderUi } from "./render";

/* ------------------------------------------------------------------ */
/* 상수                                                                 */
/* ------------------------------------------------------------------ */

// 탭으로 인정할 손가락 흔들림 (가상 px) — 9 는 폰에서 살짝만 떨려도 화면 끌기로 바뀌어 탭이 씹혔다
const DRAG_SLOP = 15;

const SFX: Record<SoundCue, SfxName | null> = {
  HIT: "HIT",
  CRIT: "SLASH",
  BOOM: "EXPLOSION",
  ZAP: "LIGHTNING",
  SUMMON: "PLACE",
  UPGRADE: "LEVEL_UP",
  DEATH: "KILL",
  LEAK: "CORE",
  WAVE: "BATTLE_START",
  SKILL: "MAGIC",
  BOSS: "ROAR",
  VICTORY: "VICTORY",
  DEFEAT: "DEFEAT",
  COIN: null,
};

type Ring =
  | { kind: "BUILD"; world: Vec2; cards: CardRef[]; selected: number | null }
  | { kind: "UNIT"; uid: number; confirm: "RECALL" | Branch | "UP" | null }
  | { kind: "SUBCORE"; id: string };

interface Banner {
  id: number;
  title: string;
  sub?: string;
  tone: "wave" | "hero" | "boss" | "danger" | "good";
}

/** 맵 중심 기준 방위 (보조 코어 경고 문구) */
function compass(s: BattleState, p: Vec2): string {
  const dx = p.x - s.map.def.width / 2;
  const dy = p.y - s.map.def.height / 2;
  if (Math.abs(dx) > Math.abs(dy) * 1.6) return dx > 0 ? "동쪽" : "서쪽";
  if (Math.abs(dy) > Math.abs(dx) * 1.6) return dy > 0 ? "남쪽" : "북쪽";
  return `${dy > 0 ? "남" : "북"}${dx > 0 ? "동" : "서"}쪽`;
}

/** 부드러운 카메라 이동 시간 (ms) */
const CAM_PAN_MS = 420;
/** 두 번 누르기 판정 간격 (ms) */
const DOUBLE_TAP_MS = 350;

/** 시작 배율 — 몬스터 · 모험가가 30px 남짓으로 보인다 */
const START_ZOOM = 1.15;
/** 손으로 화면을 움직인 뒤 이만큼(ms) 지나면 다시 싸움을 따라간다 */
const FOLLOW_IDLE_MS = 3500;

/**
 * 싸움 중심 — 코어에 가장 가까운 적을 앞장으로 보고, 그 둘레 160 안의 적 · 아군 평균.
 * 적이 없으면 null (카메라는 그대로 둔다).
 */
function fightFocus(s: BattleState): { x: number; y: number } | null {
  const core = s.map.core;
  let front: (typeof s.units)[number] | null = null;
  let best = Infinity;
  for (const u of s.units) {
    if (u.dead || u.side !== "ENEMY") continue;
    const d = Math.hypot(u.pos.x - core.x, u.pos.y - core.y);
    if (d < best) {
      best = d;
      front = u;
    }
  }
  if (!front) return null;
  let sx = 0, sy = 0, n = 0;
  for (const u of s.units) {
    if (u.dead) continue;
    if (Math.hypot(u.pos.x - front.pos.x, u.pos.y - front.pos.y) > 160) continue;
    sx += u.pos.x;
    sy += u.pos.y;
    n++;
  }
  return { x: sx / n, y: sy / n };
}

function initialCamera(s: BattleState): Camera {
  const { width: w, height: h } = s.map.def;
  const fit = fitZoom(w, h);
  // 12-17 ①: 큰 맵도 싸움이 크게 보이게 고정 배율로 시작 (예전 최대 0.58 → 1.15). 오므리면 맵 전체까지 줄어든다
  const zoom = Math.max(fit, START_ZOOM);
  // 코어 쪽 (입구들 평균으로 1/4만 당김) — 크게 당긴 배율에서도 코어 · 첫 교전이 화면 안에 든다
  const sp = s.map.spawns.map((x) => x.pos);
  const mx = sp.reduce((a, p) => a + p.x, 0) / Math.max(1, sp.length);
  const my = sp.reduce((a, p) => a + p.y, 0) / Math.max(1, sp.length);
  const cx = sp.length ? s.map.core.x + (mx - s.map.core.x) * 0.25 : s.map.core.x;
  const cy = sp.length ? s.map.core.y + (my - s.map.core.y) * 0.25 : s.map.core.y;
  return clampCamera({ x: cx, y: cy, zoom }, w, h);
}

/* ------------------------------------------------------------------ */
/* 컴포넌트                                                              */
/* ------------------------------------------------------------------ */

export function BattleScene({ stage: ref }: { stage: StageRef }) {
  const stage = useMemo(() => stageForRef(ref), [ref]);
  const story0 = !ref.mode || ref.mode === "STORY";
  const key = stageKey(ref.difficulty, ref.index);

  const changeScene = useGameStore((st) => st.changeScene);
  const startStage = useGameStore((st) => st.startStage);
  const restartBattle = useGameStore((st) => st.restartBattle);
  const finishBattle = useGameStore((st) => st.finishBattle);
  const openOverlay = useGameStore((st) => st.openOverlay);
  const overlay = useGameStore((st) => st.overlay);
  const updateSettings = useGameStore((st) => st.updateSettings);
  const speed = useGameStore((st) => st.settings.battleSpeed);
  const screenFx = useGameStore((st) => st.settings.screenFx);
  const vibration = useGameStore((st) => st.settings.vibration);
  const vibRef = useRef(vibration);
  useEffect(() => {
    vibRef.current = vibration;
  }, [vibration]);
  /** 짧은 진동 (설정의 진동 끔 · 미지원 기기는 무시) */
  const buzz = useCallback((pattern: number | number[]) => {
    if (!vibRef.current || typeof navigator === "undefined" || !("vibrate" in navigator)) return;
    try {
      navigator.vibrate(pattern);
    } catch {}
  }, []);
  const markGuideSeen = useGameStore((st) => st.markGuideSeen);
  const markStoryCardSeen = useGameStore((st) => st.markStoryCardSeen);

  // 전투 상태 (렌더와 분리된 엔진 상태 — 매 프레임 변이)
  const [battle] = useState<BattleState>(() => {
    const save = useGameStore.getState();
    const b0 = createBattle({
      stage,
      deck: save.deck,
      talents: save.talents,
      branches: save.branches,
      features: battleFeatures(save),
      seed: (Date.now() & 0xffffff) ^ (ref.index * 7919),
    });
    const rs = takeResume(key);
    if (rs) restoreBattle(b0, rs);
    return b0;
  });
  const sRef = useRef(battle);
  const camRef = useRef<Camera>(initialCamera(battle));
  const camAnim = useRef<{ from: Camera; to: Camera; t0: number; dur: number } | null>(null);
  /** 마지막으로 손 · 버튼으로 카메라를 움직인 때 — FOLLOW_IDLE_MS 동안은 따라가기를 쉰다 */
  const camTouchAt = useRef(0);
  /** 군주(초상화 · 맵의 군주)를 마지막으로 누른 시각 — 두 번 누르기 판정 */
  const lordTapAt = useRef(0);
  const uiRef = useRef<RenderUi>({
    selectedUid: null,
    ringPos: null,
    preview: null,
    aim: null,
    rally: null,
    lordSelected: false,
    ghost: null,
    zoneHint: null,
    lordDrag: null,
    selectedSkull: null,
    flashSubCore: null,
    screenFx,
    lordRecolor: skinRecolor(useGameStore.getState().lordSkin[battle.lordId]),
    loadout: loadoutOf(useGameStore.getState().equipped),
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const pixelK = useRef(2);

  const [, setTick] = useState(0);
  const [ring, setRing] = useState<Ring | null>(null);
  const [paused, setPaused] = useState(false);
  const [aimSlot, setAimSlot] = useState<0 | 1 | null>(null);
  const [rallyUid, setRallyUid] = useState<number | null>(null);
  const [lordSelected, setLordSelected] = useState(false);
  const [skullSel, setSkullSel] = useState<string | null>(null);
  /** 아래 카드 줄에서 눌러 고른 카드 (덱 순번) — 맵을 누르면 그 자리에 소환 */
  const [armed, setArmed] = useState<number | null>(null);
  const armedRef = useRef<number | null>(null);
  /** 눌러 본 적 (정보 바) */
  const [enemyUid, setEnemyUid] = useState<number | null>(null);
  const meter = useGameStore((st) => st.settings.damageMeter);
  const toggleMeter = (v: boolean) => updateSettings({ damageMeter: v });
  /** 마지막 누수 시각 (전투 시간) — 생명 배지 깜빡임 */
  const leakT = useRef(-99);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [result, setResult] = useState<StageResult | null>(null);
  /** 웨이브 보상 카드 (12-17 ②) — 보이는 동안 전투가 멈춘다 */
  const [boon, setBoon] = useState<BoonPick[] | null>(null);
  /** 이번 판에 처음 본 속성 연쇄 이름 (처음 한 번만 알려 준다) */
  const chainSeen = useRef(new Set<string>());
  /** 승리 직후 연출 카드 (군주 합류 · 엔딩) */
  const [postStory, setPostStory] = useState<StoryCard[]>([]);
  const bossSeen = useRef(new Map<number, { name: string; id: EnemyId; half: boolean; down: boolean }>());
  const bossCheckRef = useRef<() => void>(() => undefined);
  const [story, setStory] = useState(() => !!stage.storyCard && !useGameStore.getState().seenStoryCards.includes(key));
  const [guides, setGuides] = useState<string[]>(() => {
    const seen = useGameStore.getState().seenGuides;
    return introGuidesFor(stage).filter((g) => !seen.includes(g));
  });
  const toast = useToast("bottom-[86px]");
  const showToast = toast.show;
  /** 군주 스킬 대사 — 25초에 한 번만 */
  const lastBark = useRef(-99);
  const bark = () => {
    const s = sRef.current;
    if (s.time - lastBark.current < 25) return;
    lastBark.current = s.time;
    const lines = LORD_BARKS[s.lordId].skill;
    showToast(
      <span className="text-amber-100">
        {LORDS[s.lordId].name} 「{lines[Math.floor(s.time) % lines.length]}」
      </span>,
    );
  };

  const halted = paused || story || guides.length > 0 || result !== null || overlay !== null || boon !== null;
  const haltedRef = useRef(halted);
  const speedRef = useRef(speed);
  /** 1-1 첫 클리어 전, 단계 안내 ①~③ 동안 준비 시간이 줄지 않게 */
  const tutHoldRef = useRef(false);
  const aimRef = useRef(aimSlot);
  const bannerQ = useRef<Banner[]>([]);
  const bannerId = useRef(0);
  const subHitAt = useRef<Record<string, number>>({});
  const ended = useRef(false);

  useEffect(() => {
    haltedRef.current = halted;
    speedRef.current = speed;
    aimRef.current = aimSlot;
    uiRef.current.screenFx = screenFx;
  }, [halted, speed, aimSlot, screenFx]);

  useEffect(() => {
    uiRef.current.lordSelected = lordSelected;
    uiRef.current.selectedSkull = skullSel;
  }, [lordSelected, skullSel]);


  /* ---------------- 배너 ---------------- */

  const pushBanner = useCallback((b: Omit<Banner, "id">) => {
    bannerQ.current.push({ ...b, id: ++bannerId.current });
    setBanner((cur) => cur ?? bannerQ.current.shift() ?? null);
  }, []);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(bannerQ.current.shift() ?? null), 2200);
    return () => clearTimeout(t);
  }, [banner]);

  const queueGuide = useCallback((id: string) => {
    if (ended.current || useGameStore.getState().seenGuides.includes(id)) return;
    setGuides((g) => (g.includes(id) ? g : [...g, id]));
  }, []);

  /* ---------------- 이벤트 ---------------- */

  const finish = useCallback(
    (victory: boolean) => {
      if (ended.current) return;
      ended.current = true;
      clearSnap();
      setGuides([]);
      const s = sRef.current;
      const st = useGameStore.getState();
      const wasCleared = !!st.stageRecords[stageKey(stage.difficulty, stage.index)]?.cleared;
      const cards: StoryCard[] = [];
      if (story0 && victory && stage.index === STAGE_COUNT && !wasCleared) cards.push(ENDINGS[stage.difficulty]);
      const join = LORD_JOIN[stage.index];
      if (story0 && victory && stage.difficulty === "NORMAL" && !wasCleared && join && !st.ownedLords.includes(join.lord)) cards.push(join.card);
      const r = finishBattle({
        victory,
        lives: s.lives,
        earlyCalls: s.stats.earlyCalls,
        wavesCleared: wavesCleared(s),
        kills: s.stats.kills,
        skills: s.stats.skills,
        upgrades: s.stats.upgrades,
        leaks: s.stats.leaks,
        lordDeaths: s.stats.lordDeaths,
        subcoresLost: s.stats.subcoresLost,
        timeSec: s.time,
        lordKills: s.stats.lordKills,
        carts: s.stats.carts,
        trapsPlaced: s.stats.trapsPlaced,
        monstersPlaced: s.stats.monstersPlaced,
      });
      setRing(null);
      setAimSlot(null);
      setTimeout(() => {
        setPostStory(cards);
        setResult(r);
      }, 900);
    },
    [finishBattle],
  );

  const handleEvents = useCallback(
    (events: BattleEvent[]) => {
      const s = sRef.current;
      for (const e of events) {
        switch (e.kind) {
          case "WAVE_START": {
            if (story0) saveSnap({ ref: { ...ref }, stageKey: key, snap: snapshotBattle(s) });
            const w = s.stage.waves[e.wave - 1];
            const sum = new Map(w ? waveSummary(w).map((x) => [x.enemy, x.count] as const) : []);
            const sub = [...sum.entries()]
              .slice(0, 4)
              .map(([id, n]) => `${ENEMIES[id as keyof typeof ENEMIES].name} ${n}`)
              .join(" · ");
            pushBanner({ title: `웨이브 ${e.wave} / ${s.stage.waves.length}${e.early ? " · 조기 호출" : ""}`, sub: e.bonus ? `${sub}  ◆+${e.bonus}` : sub, tone: w?.tag === "BOSS" ? "boss" : "wave" });
            setSkullSel(null);
            if (e.wave === 1 && s.cfg.features.lordMove) queueGuide("b-lord-move");
            if (e.wave === 2 && s.cfg.features.earlyCall) queueGuide("b-greed");
            break;
          }
          case "GIMMICK":
            showToast(<span className="text-sky-200">{e.text}</span>);
            break;
          case "BOON_OFFER":
            if (s.run.offer && !s.outcome) {
              setBoon(s.run.offer);
              setRing(null);
              setAimSlot(null);
              playSfx("COMBO", 6);
            }
            break;
          case "CHAIN": {
            if (!chainSeen.current.has(e.name)) {
              chainSeen.current.add(e.name);
              showToast(<span className="text-orange-200">속성 연쇄 {e.name} — 상태이상에 다른 속성을 맞히면 터져요</span>);
            }
            break;
          }
          case "CART":
            showToast(<span className="text-yellow-200">보물 수레 처치! 마력 +{e.mana}</span>);
            break;
          case "LEAK":
            if (e.cart) {
              showToast(<span className="text-ash">보물 수레가 달아났어요 (손해 없음)</span>);
              break;
            }
            leakT.current = s.time;
            buzz(e.boss ? [80, 40, 120] : 45);
            showToast(
              <span className="text-red-200">
                {e.boss ? `${e.name} 통과 — 즉시 패배` : `${e.name} 통과 — 생명 -${e.lives}`}
              </span>,
            );
            break;
          case "SUBCORE_HIT": {
            const last = subHitAt.current[e.id] ?? -99;
            if (s.time - last > 8) {
              subHitAt.current[e.id] = s.time;
              const sc = s.subCores.find((x) => x.id === e.id);
              if (sc) showToast(`${compass(s, sc.pos)} 보조 코어가 공격받고 있어요!`);
              uiRef.current.flashSubCore = e.id;
              setTimeout(() => {
                if (uiRef.current.flashSubCore === e.id) uiRef.current.flashSubCore = null;
              }, 3000);
            }
            break;
          }
          case "SUBCORE_LOST": {
            const sc = s.subCores.find((x) => x.id === e.id);
            pushBanner({ title: "보조 코어 함락", sub: `${sc ? compass(s, sc.pos) : ""} — 마력 재생 · 지휘 한도 감소`, tone: "danger" });
            break;
          }
          case "SUBCORE_REBUILT":
            showToast("보조 코어 재건 완료!");
            break;
          case "COMBO":
            playSfx("COMBO", Math.min(12, (e.n - 3) * 2));
            if (e.n >= 5) buzz(15);
            break;
          case "BOSS_DOWN":
            buzz(e.boss ? [30, 40, 90, 40, 160] : [25, 30, 60]);
            break;
          case "LORD_DOWN":
            buzz([60, 50, 60]);
            pushBanner({ title: `${LORDS[s.lordId].name} 쓰러짐`, sub: `「${LORD_BARKS[s.lordId].down}」 ${Math.ceil(s.lordRespawnAt - s.time)}초 뒤 메인 코어에서 부활`, tone: "danger" });
            setLordSelected(false);
            setAimSlot(null);
            break;
          case "LORD_BACK":
            showToast(`${LORDS[s.lordId].name} 부활! 「${LORD_BARKS[s.lordId].back}」`);
            break;
          case "HERO": {
            const hid = (Object.keys(ENEMIES) as EnemyId[]).find((k) => ENEMIES[k].name === e.name);
            pushBanner({ title: `영웅 등장 — ${e.name}`, sub: `${(hid && HERO_LINES[hid]) || ""}  통과하면 생명 -3`, tone: "hero" });
            queueGuide("b-hero");
            break;
          }
          case "BOSS": {
            const bid = (Object.keys(ENEMIES) as EnemyId[]).find((k) => ENEMIES[k].name === e.name);
            pushBanner({ title: `보스 등장 — ${e.name}`, sub: `${(bid && BOSS_LINES[bid]?.enter) || ""}  통과하면 즉시 패배!`, tone: "boss" });
            queueGuide("b-boss");
            break;
          }
          case "SOUND": {
            const n = SFX[e.sfx];
            if (n) playSfx(n);
            break;
          }
          case "END":
            finish(e.outcome === "VICTORY");
            break;
        }
      }
    },
    [buzz, finish, pushBanner, queueGuide, showToast],
  );

  const handleEventsRef = useRef(handleEvents);
  useEffect(() => {
    handleEventsRef.current = handleEvents;
  }, [handleEvents]);

  useEffect(() => {
    resetSoundThrottle();
    // 플레이테스트 · 디버그용 핸들 (자동 테스트가 월드 좌표를 화면 좌표로 바꿀 때 사용)
    Object.assign(window, {
      __dmBattle: {
        state: () => sRef.current,
        camera: () => camRef.current,
        fastForward: (sec: number) => {
          const st = sRef.current;
          for (let i = 0; i < sec / FIXED_DT && !st.outcome; i++) stepBattle(st, FIXED_DT);
          handleEventsRef.current(drainEvents(st));
        },
      },
    });
  }, []);

  /* ---------------- 루프 ---------------- */

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    const fit = () => {
      const rect = cv.getBoundingClientRect();
      // (성능) 고해상도 폰에서 3배까지 그리면 픽셀이 9배라 버벅인다 — 2배면 충분히 선명
      const k = Math.min(2, Math.max(1, (rect.width / VIEW_W) * (window.devicePixelRatio || 1)));
      pixelK.current = k;
      cv.width = Math.round(VIEW_W * k);
      cv.height = Math.round(VIEW_H * k);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);

    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let hud = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = sRef.current;
      if (!haltedRef.current) {
        // 히트스톱: 보스 · 영웅 처치 순간 잠깐 거의 멈춤 (화면 효과 끄면 생략)
        let stop = 1;
        if (s.hitStop > 0) {
          s.hitStop = Math.max(0, s.hitStop - dt);
          if (uiRef.current.screenFx) stop = 0.08;
        }
        acc += dt * speedRef.current * stop * (aimRef.current !== null ? SKILL_AIM_SLOWMO : 1);
        let n = 0;
        if (tutHoldRef.current && s.waveIdx === 0) s.nextWaveAt = Math.max(s.nextWaveAt, s.time + PREP_FIRST_SEC);
        while (acc >= FIXED_DT && n < 40) {
          stepBattle(s, FIXED_DT);
          acc -= FIXED_DT;
          n++;
        }
        if (n >= 40) acc = 0;
        const ev = drainEvents(s);
        if (ev.length) handleEventsRef.current(ev);
        bossCheckRef.current();
      } else acc = 0;
      const an = camAnim.current;
      if (an) {
        const k = Math.min(1, (now - an.t0) / an.dur);
        const e = 1 - (1 - k) ** 3; // ease-out
        camRef.current = clampCamera(
          { x: an.from.x + (an.to.x - an.from.x) * e, y: an.from.y + (an.to.y - an.from.y) * e, zoom: an.from.zoom + (an.to.zoom - an.from.zoom) * e },
          s.map.def.width,
          s.map.def.height,
        );
        if (k >= 1) camAnim.current = null;
      } else if (!haltedRef.current && now - camTouchAt.current > FOLLOW_IDLE_MS) {
        // 싸움 따라가기 — 손을 뗀 지 잠시 지나면 코어 쪽 교전으로 부드럽게 옮긴다 (배율은 그대로)
        const f = fightFocus(s);
        if (f) {
          const c = camRef.current;
          const k = 1 - Math.exp(-dt * 1.6);
          camRef.current = clampCamera({ zoom: c.zoom, x: c.x + (f.x - c.x) * k, y: c.y + (f.y - c.y) * k }, s.map.def.width, s.map.def.height);
        }
      }
      drawBattle(ctx, s, camRef.current, uiRef.current, pixelK.current);
      hud += dt;
      if (hud > 0.12) {
        hud = 0;
        setTick((x) => (x + 1) % 1e6);
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  // 탭 전환 · 화면 이탈 시 자동 일시정지
  useEffect(() => {
    const onVis = () => {
      if (document.hidden && !ended.current) setPaused(true);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  /* ---------------- 카메라 ---------------- */

  /** 즉시 이동 (손가락 · 휠 조작) — 진행 중인 부드러운 이동은 취소 */
  const setCam = useCallback((c: Camera) => {
    const s = sRef.current;
    camAnim.current = null;
    camTouchAt.current = performance.now();
    camRef.current = clampCamera(c, s.map.def.width, s.map.def.height);
  }, []);
  /** 부드러운 이동 (버튼 · 군주 찾기) — 렌더 루프에서 ease-out 으로 보간 */
  const panTo = useCallback((c: Camera, dur = CAM_PAN_MS) => {
    const s = sRef.current;
    camTouchAt.current = performance.now() + dur;
    camAnim.current = { from: { ...camRef.current }, to: clampCamera(c, s.map.def.width, s.map.def.height), t0: performance.now(), dur };
  }, []);
  /** 배율 한계 안으로 자른 값 — 한계에서 더 당겨도 화면이 미끄러지지 않게 zoomAt 전에 적용 */
  const limitZoom = (z: number) => clampZoom(z, sRef.current.map.def.width, sRef.current.map.def.height);

  const closeAll = useCallback(() => {
    setRing(null);
    setEnemyUid(null);
    setAimSlot(null);
    setRallyUid(null);
    setLordSelected(false);
    setSkullSel(null);
    setArmed(null);
    armedRef.current = null;
    uiRef.current.selectedUid = null;
    uiRef.current.ringPos = null;
    uiRef.current.preview = null;
    uiRef.current.aim = null;
    uiRef.current.rally = null;
    uiRef.current.ghost = null;
    uiRef.current.zoneHint = null;
    uiRef.current.lordDrag = null;
  }, []);

  // 키보드: Esc = 취소 / 일시정지
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (aimRef.current !== null || ring || rallyUid !== null || lordSelected || armedRef.current !== null) closeAll();
        else if (!ended.current) setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ring, rallyUid, lordSelected, closeAll]);

  const closeRing = useCallback(() => {
    setRing(null);
    setEnemyUid(null);
    uiRef.current.selectedUid = null;
    uiRef.current.ringPos = null;
    uiRef.current.preview = null;
  }, []);

  /* ---------------- 입력 ---------------- */

  const pointers = useRef(new Map<number, Vec2>());
  /** 문서 전체에서 지금 눌려 있는 포인터 — 버튼 · 메뉴 위에서 손을 떼도 놓치지 않게 */
  const livePointers = useRef(new Set<number>());
  useEffect(() => {
    const down = (e: PointerEvent) => livePointers.current.add(e.pointerId);
    const up = (e: PointerEvent) => {
      livePointers.current.delete(e.pointerId);
      // 캔버스 밖(버튼 · 메뉴 · 화면 밖)에서 떼어진 손가락도 제스처에서 뺀다
      if (pointers.current.has(e.pointerId) && e.target !== wrapRef.current && !wrapRef.current?.contains(e.target as Node)) {
        pointers.current.delete(e.pointerId);
        if (pointers.current.size === 0) gesture.current = null;
      }
    };
    const reset = () => {
      livePointers.current.clear();
      pointers.current.clear();
      gesture.current = null;
      uiRef.current.lordDrag = null;
    };
    const onVis = () => {
      if (document.hidden) reset();
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  const gesture = useRef<
    | { mode: "tap"; start: Vec2; cam0: Camera; moved: boolean; id: number }
    | { mode: "lord"; start: Vec2; moved: boolean; id: number }
    | { mode: "pinch"; d0: number; mid0: Vec2; cam0: Camera }
    | null
  >(null);

  const toVirtual = (e: { clientX: number; clientY: number }): Vec2 => {
    const rect = wrapRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - rect.left) * VIEW_W) / rect.width, y: ((e.clientY - rect.top) * VIEW_H) / rect.height };
  };

  const pinchInfo = () => {
    const [a, b] = [...pointers.current.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (result) return;
    // 첫 손가락(isPrimary)이면 화면에 다른 손가락이 없다는 뜻 — 떼는 신호를 놓쳐 남아 있던 '유령 손가락'을 비운다.
    // (유령이 남으면 한 손가락이 핀치로 처리돼 혼자 확대 · 축소되고 탭이 전혀 안 먹었다)
    if (e.isPrimary || e.pointerType === "mouse") {
      pointers.current.clear();
      gesture.current = null;
      uiRef.current.lordDrag = null;
    }
    // 실제로 닿아 있지 않은 포인터도 정리 (터치 수보다 많이 기억하고 있으면)
    for (const id of [...pointers.current.keys()]) {
      if (id !== e.pointerId && !livePointers.current.has(id)) pointers.current.delete(id);
    }
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const p = toVirtual(e);
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size === 1) {
      // 군주를 누르고 끌면 → 손가락을 뗀 곳으로 이동 (조준 · 깃발 · 카드 고르기 중에는 제외)
      const s = sRef.current;
      const lord = lordUnit(s);
      const w = screenToWorld(camRef.current, p);
      const onLord = !!lord && !lord.dead && s.cfg.features.lordMove && aimSlot === null && rallyUid === null && armedRef.current === null && Math.hypot(lord.pos.x - w.x, lord.pos.y - w.y) < lord.size + 22 / camRef.current.zoom;
      gesture.current = onLord ? { mode: "lord", start: p, moved: false, id: e.pointerId } : { mode: "tap", start: p, cam0: { ...camRef.current }, moved: false, id: e.pointerId };
    } else if (pointers.current.size === 2) {
      uiRef.current.lordDrag = null;
      const { d, mid } = pinchInfo();
      gesture.current = { mode: "pinch", d0: d, mid0: mid, cam0: { ...camRef.current } };
      if (ring) closeRing();
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = toVirtual(e);
    // 마우스 호버: 조준 · 집결 미리보기
    if (uiRef.current.aim) uiRef.current.aim.pos = screenToWorld(camRef.current, p);
    if (uiRef.current.rally) uiRef.current.rally.pos = screenToWorld(camRef.current, p);
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, p);
    const g = gesture.current;
    if (!g) return;
    if (g.mode === "pinch" && pointers.current.size >= 2) {
      const { d, mid } = pinchInfo();
      const z = limitZoom((g.cam0.zoom * d) / g.d0);
      const c = zoomAt(g.cam0, g.mid0, z);
      setCam({ zoom: c.zoom, x: c.x - (mid.x - g.mid0.x) / c.zoom, y: c.y - (mid.y - g.mid0.y) / c.zoom });
    } else if (g.mode === "lord" && g.id === e.pointerId) {
      if (!g.moved && Math.hypot(p.x - g.start.x, p.y - g.start.y) > DRAG_SLOP) {
        g.moved = true;
        if (ring) closeRing();
        setSkullSel(null);
        setLordSelected(true);
      }
      if (g.moved) uiRef.current.lordDrag = screenToWorld(camRef.current, p);
    } else if (g.mode === "tap" && g.id === e.pointerId) {
      const dx = p.x - g.start.x;
      const dy = p.y - g.start.y;
      if (!g.moved && Math.hypot(dx, dy) > DRAG_SLOP) {
        g.moved = true;
        if (ring) closeRing();
        setSkullSel(null);
      }
      if (g.moved) setCam({ zoom: g.cam0.zoom, x: g.cam0.x - dx / g.cam0.zoom, y: g.cam0.y - dy / g.cam0.zoom });
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = toVirtual(e);
    const g = gesture.current;
    pointers.current.delete(e.pointerId);
    if (g?.mode === "lord" && g.id === e.pointerId) {
      const dest = uiRef.current.lordDrag;
      uiRef.current.lordDrag = null;
      if (!g.moved) handleTap(p);
      else if (dest) {
        commandLord(sRef.current, dest);
        setLordSelected(false);
      }
    }
    if (g?.mode === "tap" && g.id === e.pointerId && !g.moved) handleTap(p);
    if (pointers.current.size === 0) gesture.current = null;
    else if (pointers.current.size === 1) {
      const [id, q] = [...pointers.current.entries()][0];
      gesture.current = { mode: "tap", start: q, cam0: { ...camRef.current }, moved: true, id };
    }
  };

  /** 브라우저가 터치를 가져가면(시스템 제스처 등) 아무 동작 없이 정리 — 유령 탭 방지 */
  const onPointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    uiRef.current.lordDrag = null;
    if (pointers.current.size === 0) gesture.current = null;
  };

  const onWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    const p = toVirtual(e);
    const c = camRef.current;
    setCam(zoomAt(c, p, limitZoom(c.zoom * Math.exp(-e.deltaY * 0.0015))));
    if (ring) closeRing();
  };

  /* ---------------- 탭 처리 ---------------- */

  const lockToast = (what: string, when: string) => toast.show(`${what}은(는) ${when}돼요`);

  const tryCallWave = () => {
    const s = sRef.current;
    if (!canCallWave(s)) {
      if (s.waveIdx > 0 && !s.cfg.features.earlyCall) lockToast("조기 호출", FEATURE_TEXT.EARLY_CALL);
      else toast.show("현재 웨이브가 모두 나온 뒤에 부를 수 있어요");
      return;
    }
    callNextWave(s);
    setSkullSel(null);
  };

  const openUnitRing = (uid: number) => {
    setRing({ kind: "UNIT", uid, confirm: null });
    uiRef.current.selectedUid = uid;
    uiRef.current.ringPos = null;
    uiRef.current.preview = null;
  };

  function handleTap(p: Vec2) {
    const s = sRef.current;
    if (s.outcome) return;
    const cam = camRef.current;

    // 1) 입구 해골
    const wTap = screenToWorld(cam, p);
    const skull = skullMarkers(s, cam).find((m) => {
      if (Math.hypot(m.x - p.x, m.y - p.y) < 24) return true;
      const sp = s.map.spawns.find((x) => x.id === m.spawn);
      return !!sp && Math.hypot(sp.pos.x - wTap.x, sp.pos.y - wTap.y) < 70;
    });
    if (skull) {
      closeRing();
      if (skullSel === skull.spawn) tryCallWave();
      else setSkullSel(skull.spawn);
      return;
    }
    if (skullSel) setSkullSel(null);

    const w = screenToWorld(cam, p);
    const tol = 14 / cam.zoom;

    // 2) 스킬 조준
    if (aimSlot !== null) {
      const fail = castSkill(s, aimSlot, w);
      if (fail === "NOT_READY") toast.show("아직 준비되지 않았어요");
      else if (!fail) bark();
      setAimSlot(null);
      uiRef.current.aim = null;
      return;
    }
    // 2-1) 아래 카드 줄에서 고른 카드 → 누른 곳에 소환
    if (armed !== null) {
      const card = battleCards(s)[armed];
      if (card && tryPlace(card, w)) arm(null);
      return;
    }
    // 3) 집결 깃발
    if (rallyUid !== null) {
      setRally(s, rallyUid, w);
      setRallyUid(null);
      uiRef.current.rally = null;
      closeRing();
      return;
    }
    // 4) 군주 이동 — 선택된 상태에서 맵을 누르면 그곳으로 걸어간다
    const lord = lordUnit(s);
    const onLordBody = !!lord && !lord.dead && Math.hypot(lord.pos.x - w.x, lord.pos.y - w.y) < lord.size + tol * 1.6;
    if (lordSelected) {
      if (onLordBody) {
        // 군주를 두 번 누르면 군주 중심으로 이동 (선택 유지), 천천히 다시 누르면 선택 해제
        if (lordTapTwice()) focusLord();
        else setLordSelected(false);
        return;
      }
      setLordSelected(false);
      commandLord(s, w);
      return;
    }
    // 5) 열린 메뉴 닫기
    if (ring) {
      closeRing();
      return;
    }
    // 6) 군주 선택 (두 번 누르면 군주 중심으로 이동)
    if (onLordBody) {
      const twice = lordTapTwice();
      if (twice) focusLord();
      if (!s.cfg.features.lordMove) {
        if (!twice) lockToast("군주 이동", FEATURE_TEXT.LORD_MOVE);
      } else setLordSelected(true);
      return;
    }
    // 7) 아군 개체
    let best: { uid: number; d: number } | null = null;
    for (const u of s.units) {
      if (u.side !== "ALLY" || !u.card) continue;
      const pos = u.dead ? u.home : u.pos;
      const d = Math.hypot(pos.x - w.x, pos.y - w.y);
      if (d < u.size + tol && (!best || d < best.d)) best = { uid: u.uid, d };
    }
    for (const t of s.traps) {
      if (t.bodyUid !== undefined) continue;
      const d = Math.hypot(t.pos.x - w.x, t.pos.y - w.y);
      if (d < t.size + tol && (!best || d < best.d)) best = { uid: t.uid, d };
    }
    if (best) {
      openUnitRing(best.uid);
      return;
    }
    // 8) 무너진 보조 코어
    const ruin = s.subCores.find((c) => c.state === "RUIN" && Math.hypot(c.pos.x - w.x, c.pos.y - w.y) < 50);
    if (ruin) {
      setRing({ kind: "SUBCORE", id: ruin.id });
      return;
    }
    // 9) 적 정보 (적을 누르면 특성 · 약점)
    let foe: { uid: number; d: number } | null = null;
    for (const u of s.units) {
      if (u.side !== "ENEMY" || u.dead) continue;
      const d = Math.hypot(u.pos.x - w.x, u.pos.y - w.y);
      if (d < u.size + tol && (!foe || d < foe.d)) foe = { uid: u.uid, d };
    }
    if (foe) {
      setRing(null);
      setEnemyUid(foe.uid);
      uiRef.current.selectedUid = foe.uid;
      uiRef.current.ringPos = null;
      uiRef.current.preview = null;
      return;
    }
    if (enemyUid !== null) {
      setEnemyUid(null);
      uiRef.current.selectedUid = null;
      return;
    }
    // 10) 소환 원형 메뉴
    const cards = cardsForPoint(s, w);
    if (!cards.length) {
      const z = zonesAt(s, w);
      toast.show(z.path || z.side ? "덱에 이 구역 카드가 없거나 자리가 없어요" : "여기에는 둘 수 없어요");
      return;
    }
    setRing({ kind: "BUILD", world: w, cards, selected: null });
    uiRef.current.ringPos = w;
    uiRef.current.preview = null;
    uiRef.current.selectedUid = null;
  }

  /* ---------------- 원형 메뉴 동작 ---------------- */

  const manaWait = (cost: number) => {
    const s = sRef.current;
    return Math.max(1, Math.ceil((cost - s.mana) / Math.max(0.1, manaRegen(s))));
  };

  const onBuildPick = (i: number) => {
    if (!ring || ring.kind !== "BUILD") return;
    const card = ring.cards[i];
    // 한 번 누르면 바로 소환 (예전: 한 번 = 미리보기, 두 번 = 소환 → 헷갈림)
    if (tryPlace(card, ring.world)) closeRing();
  };

  /** 카드 소환 시도 — 실패하면 이유를 알려 준다 */
  const tryPlace = (card: CardRef, w: Vec2): boolean => {
    const s = sRef.current;
    const r = placeCard(s, card, w);
    if (!("fail" in r)) return true;
    if (r.fail === "MANA") toast.show(`마력 부족 — ${manaWait(cardCost(s, card))}초 뒤`);
    else if (r.fail === "COMMAND") toast.show("지휘 가득 — 회수하거나 보조 코어를 지키세요");
    else if (r.fail === "ZONE") toast.show(zoneOf(card) === "PATH" ? "길 위에 놓아 주세요 (초록색 길)" : zoneOf(card) === "SIDE" ? "길 옆 땅에 놓아 주세요 (초록색 테두리)" : "여기에는 둘 수 없어요");
    else toast.show("자리가 없어요");
    return false;
  };

  /** 아래 카드 고르기 / 풀기 */
  const arm = (i: number | null) => {
    armedRef.current = i;
    setArmed(i);
    const card = i === null ? undefined : battleCards(sRef.current)[i];
    uiRef.current.zoneHint = card ? zoneOf(card) : null;
    if (card) {
      setRing(null);
      setEnemyUid(null);
      setLordSelected(false);
      setSkullSel(null);
      uiRef.current.selectedUid = null;
      uiRef.current.ringPos = null;
      uiRef.current.preview = null;
    }
  };

  /** 카드 끌어 놓기 — 손가락보다 조금 위에 놓일 자리를 보여 준다 (손가락에 가려지지 않게) */
  const DRAG_LIFT = 30;
  const onCardDown = (e: ReactPointerEvent<HTMLButtonElement>, i: number) => {
    if (result || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.stopPropagation();
    const card = battleCards(sRef.current)[i];
    if (!card) return;
    const st = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false };
    const lifted = (ev: PointerEvent) => {
      const p = toVirtual(ev);
      return screenToWorld(camRef.current, { x: p.x, y: p.y - DRAG_LIFT });
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== st.id) return;
      if (!st.moved && Math.hypot(ev.clientX - st.x0, ev.clientY - st.y0) > 10) {
        st.moved = true;
        arm(null);
        closeRing();
        setSkullSel(null);
        uiRef.current.zoneHint = zoneOf(card);
      }
      if (!st.moved) return;
      const w = lifted(ev);
      const pos = resolvePlacement(sRef.current, card, w);
      uiRef.current.ghost = { card, pos: pos ?? w, ok: !!pos };
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== st.id) return;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      uiRef.current.ghost = null;
      if (!st.moved) {
        arm(armedRef.current === i ? null : i);
        return;
      }
      uiRef.current.zoneHint = null;
      if (ev.type === "pointercancel") return;
      // 카드 줄 위로 도로 가져가 놓으면 취소
      const tray = trayRef.current?.getBoundingClientRect();
      if (tray && ev.clientX >= tray.left - 6 && ev.clientY >= tray.top - 6) return;
      tryPlace(card, lifted(ev));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };
  const trayRef = useRef<HTMLDivElement>(null);

  const onUpgrade = (uid: number, branch?: Branch) => {
    const s = sRef.current;
    const fail = upgradeBlock(s, uid, branch);
    if (fail === "BRANCH_LOCKED") {
      toast.show("이 갈래는 군단 화면에서 골드로 해금해요");
      return;
    }
    if (fail === "MANA") {
      const sel = selectable(s, uid);
      if (sel) toast.show(`마력 부족 — ${manaWait(upgradeCost(s, sel.card, (sel.tier + 1) as Tier))}초 뒤`);
      return;
    }
    if (fail) return;
    if (branch && (ring?.kind !== "UNIT" || ring.confirm !== branch)) {
      setRing({ kind: "UNIT", uid, confirm: branch });
      return;
    }
    upgrade(s, uid, branch);
    setRing({ kind: "UNIT", uid, confirm: null });
  };

  const onLordUpgrade = () => {
    const s = sRef.current;
    const fail = lordUpgradeBlock(s);
    if (fail === "LOCKED") {
      lockToast("군주 강화", FEATURE_TEXT.LORD_SKILL);
      return;
    }
    if (fail === "MANA") {
      toast.show(`마력 부족 — ${manaWait(lordUpgradeCost(s) ?? 0)}초 뒤`);
      return;
    }
    if (fail) return;
    upgradeLord(s);
    toast.show(`${LORDS[s.lordId].name} ${TIER_NAME[s.lordTier]} 강화!`);
  };

  const onRecall = (uid: number) => {
    if (ring?.kind !== "UNIT" || ring.confirm !== "RECALL") {
      setRing({ kind: "UNIT", uid, confirm: "RECALL" });
      return;
    }
    const got = recall(sRef.current, uid);
    if (got !== null) toast.show(`회수 — 마력 +${got}`);
    closeRing();
  };

  const onRally = (uid: number) => {
    const s = sRef.current;
    if (!s.cfg.features.rally) {
      lockToast("집결 깃발", FEATURE_TEXT.RALLY);
      return;
    }
    setRallyUid(uid);
    uiRef.current.rally = { uid, pos: null };
    setRing(null);
    uiRef.current.ringPos = null;
    toast.show("깃발을 꽂을 곳을 누르세요 (원 안의 길 위)");
  };

  const onDelay = (uid: number) => {
    const s = sRef.current;
    if (!s.cfg.features.trapDelay) {
      lockToast("발동 시점", FEATURE_TEXT.TRAP_DELAY);
      return;
    }
    const t = s.traps.find((x) => x.uid === uid);
    if (!t) return;
    const opts = TRAPS[t.defId as keyof typeof TRAPS].delays ?? [0];
    const i = opts.indexOf(t.delay);
    const next = opts[(i + 1) % opts.length];
    setTrapDelay(s, uid, next);
    toast.show(next === 0 ? "발동 시점: 즉시" : `발동 시점: 밟고 ${next}초 뒤`);
    setTick((x) => x + 1);
  };

  const onRebuild = (id: string) => {
    const s = sRef.current;
    const fail = rebuildBlock(s, id);
    if (fail === "LOCKED") lockToast("보조 코어 재건", FEATURE_TEXT.SUBCORE_REBUILD);
    else if (fail === "MANA") toast.show(`마력 부족 — ${manaWait(rebuildCost(s))}초 뒤`);
    else if (fail === "ENEMY") toast.show("주변에 적이 있어 재건할 수 없어요");
    else {
      rebuildSubCore(s, id);
      toast.show("재건 시작 (10초)");
    }
    closeRing();
  };

  /* ---------------- 군주 ---------------- */

  /** 이번 군주 탭이 두 번째 탭인가 (DOUBLE_TAP_MS 안) — 호출할 때마다 시각을 기록 */
  const lordTapTwice = () => {
    const now = performance.now();
    const twice = now - lordTapAt.current < DOUBLE_TAP_MS;
    lordTapAt.current = twice ? 0 : now;
    return twice;
  };
  /** 군주를 화면 가운데로 부드럽게 */
  const focusLord = () => {
    const lord = lordUnit(sRef.current);
    if (lord && !lord.dead) panTo({ ...camRef.current, x: lord.pos.x, y: lord.pos.y });
  };

  // 초상화: 한 번 = 선택/해제 (화면 밖이면 부드럽게 찾아감) · 두 번 = 군주 중심으로 이동 + 선택
  const onLord = () => {
    const s = sRef.current;
    const lord = lordUnit(s);
    const twice = lordTapTwice();
    if (!s.cfg.features.lordMove) {
      if (twice) return focusLord();
      lockToast("군주 이동", FEATURE_TEXT.LORD_MOVE);
      return;
    }
    if (!lord || lord.dead) {
      toast.show("군주가 부활을 기다리고 있어요");
      return;
    }
    closeRing();
    setAimSlot(null);
    uiRef.current.aim = null;
    if (twice) {
      setLordSelected(true);
      focusLord();
      return;
    }
    if (lordSelected) {
      setLordSelected(false);
      return;
    }
    setLordSelected(true);
    // 군주가 화면 밖이면 부드럽게 찾아간다
    const sp = worldToScreen(camRef.current, lord.pos);
    if (sp.x < 0 || sp.x > VIEW_W || sp.y < 0 || sp.y > VIEW_H) focusLord();
  };

  const onSkill = (slot: 0 | 1) => {
    const s = sRef.current;
    const fail = castBlock(s, slot);
    if (fail === "LOCKED") return lockToast("군주 스킬", FEATURE_TEXT.LORD_SKILL);
    if (fail === "LORD_DOWN") return toast.show("군주가 쓰러져 있어요");
    if (fail === "NOT_READY") return toast.show(`${Math.ceil(s.skillCds[slot])}초 뒤 사용 가능`);
    if (fail) return;
    const skill = SKILLS[LORDS[s.lordId].skills[slot].id];
    closeRing();
    setLordSelected(false);
    if (!skill.aimed) {
      if (!castSkill(s, slot, lordUnit(s)!.pos)) bark();
      return;
    }
    if (aimSlot === slot) {
      setAimSlot(null);
      uiRef.current.aim = null;
      return;
    }
    setAimSlot(slot);
    uiRef.current.aim = { radius: skill.radius, pos: null };
  };

  /* ---------------- 카메라 버튼 ---------------- */

  /* ---------------- 렌더 ---------------- */

  const s = sRef.current;
  const cam = camRef.current;
  const lord = lordUnit(s);
  const prep = isPrep(s);
  const next = nextWaveIn(s);
  const remaining = enemiesRemaining(s);
  const cmdUsed = commandUsed(s);
  const cmdCap = commandCap(s);
  // 판이 끝나면 남은 안내 카드는 띄우지 않는다 (결과 화면 위로 겹치지 않게)
  const guide = guides.length && !s.outcome ? guideById(guides[0]) : undefined;

  // 1-1 단계 배너 (SPEC §2.4)
  let tutorialStep: string | null = null;
  let tutorialSub = "";
  if (stage.index === 1 && stage.difficulty === "NORMAL" && !useGameStore.getState().stageRecords[key]?.cleared && s.waveIdx === 0) {
    const hasMonster = s.units.some((u) => u.side === "ALLY" && u.kind === "MONSTER");
    const hasTurret = s.units.some((u) => u.side === "ALLY" && u.kind === "TURRET");
    const upgraded = s.units.some((u) => u.side === "ALLY" && u.card && u.tier >= 2) || s.traps.some((t) => t.tier >= 2);
    tutorialStep = !hasMonster
      ? "① 아래 고블린 카드를 길 위로 끌어다 놓으세요"
      : !hasTurret
        ? "② 화살탑 카드를 길 옆 땅으로 끌어다 놓으세요"
        : !upgraded
          ? "③ 배치한 개체를 눌러 강화하세요"
          : "④ 준비되면 '바로 시작'을 누르세요";
    tutorialSub = !hasMonster
      ? "마력(◆)이 있으면 소환돼요 · 모험가는 해골에서 나와 코어로 걸어와요"
      : !hasTurret
        ? "길 위엔 몬스터·함정, 길 옆엔 포탑 · 빈 바닥을 눌러도 메뉴가 열려요"
        : !upgraded
          ? "마력으로 Ⅰ→Ⅲ까지 강해져요 · 회수하면 마력 일부를 돌려받아요"
          : "코어에 닿으면 생명이 줄어요 · 시간이 끝나면 저절로 시작해요";
  }
  tutHoldRef.current = tutorialStep !== null && !tutorialStep.startsWith("④");

  // 보스 대사: 체력 절반 · 쓰러짐 (매 프레임 확인)
  bossCheckRef.current = () => {
    const bs = sRef.current;
    for (const u of bs.units) {
      if (!u.isBoss || u.side !== "ENEMY") continue;
      let rec = bossSeen.current.get(u.uid);
      if (!rec) {
        rec = { name: u.name, id: u.defId as EnemyId, half: false, down: false };
        bossSeen.current.set(u.uid, rec);
      }
      const lines = BOSS_LINES[rec.id];
      if (!lines) continue;
      if (!u.dead && !rec.half && u.hp < u.maxHp * 0.5) {
        rec.half = true;
        pushBanner({ title: rec.name, sub: lines.half, tone: "boss" });
      }
    }
    for (const [uid, rec] of bossSeen.current) {
      if (rec.down) continue;
      const u = unitById(bs, uid);
      if ((!u || u.dead) && bs.outcome !== "DEFEAT" && bs.lives > 0) {
        rec.down = true;
        const lines = BOSS_LINES[rec.id];
        if (lines) pushBanner({ title: `${rec.name} 쓰러짐`, sub: lines.down, tone: "hero" });
      }
    }
  };

  // 원형 메뉴 화면 좌표
  let ringNode: ReactNode = null;
  let infoNode: ReactNode = null;
  if (ring && !s.outcome) {
    if (ring.kind === "BUILD") {
      const sp = worldToScreen(cam, ring.world);
      const c = { x: Math.max(70, Math.min(VIEW_W - 70, sp.x)), y: Math.max(110, Math.min(VIEW_H - 92, sp.y)) };
      ringNode = (
        <div className="pointer-events-none absolute inset-0 z-20">
          <div className="pointer-events-auto absolute" style={{ left: c.x, top: c.y }}>
            {ring.cards.map((card, i) => {
              const sl = ringSlot(i, ring.cards.length);
              const cost = cardCost(s, card);
              const def = cardDef(card);
              const ok = s.mana >= cost && cmdUsed + def.command <= cmdCap;
              const label = (
                <span className="flex flex-col items-center leading-[1.05]">
                  <span className="font-sans text-[10.5px] text-bone">{def.name}</span>
                  <span className={s.mana < cost ? "text-red-300" : undefined}>{s.mana < cost ? `◆${cost} · ${manaWait(cost)}초` : cmdUsed + def.command > cmdCap ? "지휘 가득" : `◆${cost}`}</span>
                </span>
              );
              return (
                <RingButton key={`${card.kind}${card.id}`} x={sl.x} y={sl.y} active={ring.selected === i} disabled={!ok} tone={card.kind === "MONSTER" ? "violet" : "orange"} onClick={() => onBuildPick(i)} label={label}>
                  <SpriteToken id={cardSprite(card)} size={36} animate={false} />
                  {ring.selected === i ? <span className="absolute -top-1 -right-1 rounded-full bg-emerald-500 px-1 text-[9.5px] font-black text-black">✓</span> : null}
                </RingButton>
              );
            })}
          </div>
        </div>
      );
      if (ring.selected !== null) {
        const card = ring.cards[ring.selected];
        const def = cardDef(card);
        const cost = cardCost(s, card);
        const b = cardBrief(card);
        infoNode = (
          <InfoBar
            title={`${def.name} — 다시 눌러 소환`}
            sub={`${b.role} · ${b.zone} · ${b.nature}${b.tags.length ? ` · ${b.tags.join(" · ")}` : ""} · ◆${cost} · 지휘 ${def.command}${s.mana < cost ? ` · ${manaWait(cost)}초 뒤` : ""}${cmdUsed + def.command > cmdCap ? " · 지휘 가득" : ""}`}
            desc={`${def.short} — ${b.strongVs}`}
          />
        );
      }
    } else if (ring.kind === "UNIT") {
      const sel = selectable(s, ring.uid);
      if (!sel) ringNode = null;
      else {
        const sp = worldToScreen(cam, sel.pos);
        const c = { x: Math.max(70, Math.min(VIEW_W - 70, sp.x)), y: Math.max(110, Math.min(VIEW_H - 92, sp.y)) };
        const def = cardDef(sel.card);
        const buttons: ReactNode[] = [];
        if (sel.tier < 3) {
          const cost = upgradeCost(s, sel.card, (sel.tier + 1) as Tier);
          buttons.push(
            <RingButton key="up" x={0} y={-58} tone="gold" disabled={s.mana < cost} onClick={() => onUpgrade(sel.uid)} label={`◆${cost}`}>
              <span className="text-[15px] font-black text-amber-50">{TIER_NAME[(sel.tier + 1) as Tier]}</span>
            </RingButton>,
          );
        } else if (sel.tier === 3) {
          const cost = upgradeCost(s, sel.card, 4);
          const owned = s.cfg.branches[`${sel.card.kind}:${sel.card.id}`] ?? [];
          (["A", "B"] as Branch[]).forEach((b, i) => {
            const has = owned.includes(b);
            buttons.push(
              <RingButton
                key={b}
                x={i ? 34 : -34}
                y={-52}
                tone={b === "A" ? "orange" : "teal"}
                active={ring.confirm === b}
                disabled={!has || s.mana < cost}
                onClick={() => onUpgrade(sel.uid, b)}
                label={has ? `◆${cost}` : "🔒 골드"}
              >
                {has ? <span className="text-[12px] font-black text-white">Ⅳ{b}</span> : <Lock className="size-4 text-stone-300" />}
              </RingButton>,
            );
          });
        } else {
          buttons.push(
            <RingButton key="max" x={0} y={-58} tone="stone" disabled onClick={() => undefined} label="최대">
              <span className="text-[12px] font-black text-white">Ⅳ{sel.branch}</span>
            </RingButton>,
          );
        }
        buttons.push(
          <RingButton key="recall" x={0} y={58} tone="red" active={ring.confirm === "RECALL"} onClick={() => onRecall(sel.uid)} label={`+${recallRefund(s, sel.uid)}`}>
            <Skull className="size-5 text-red-100" />
          </RingButton>,
        );
        if (sel.kind === "UNIT" && canRally(s, sel.uid)) {
          buttons.push(
            <RingButton key="rally" x={-58} y={0} tone="green" disabled={!s.cfg.features.rally} onClick={() => onRally(sel.uid)} label={s.cfg.features.rally ? "집결" : FEATURE_TEXT.RALLY}>
              {s.cfg.features.rally ? <Target className="size-5 text-emerald-100" /> : <Lock className="size-4" />}
            </RingButton>,
          );
        }
        const trap = sel.kind === "TRAP" ? s.traps.find((t) => t.uid === sel.uid) : undefined;
        if (trap && TRAPS[trap.defId as keyof typeof TRAPS].kind === "AMBUSH") {
          buttons.push(
            <RingButton key="delay" x={58} y={0} tone="stone" disabled={!s.cfg.features.trapDelay} onClick={() => onDelay(sel.uid)} label={s.cfg.features.trapDelay ? (trap.delay ? `${trap.delay}초` : "즉시") : FEATURE_TEXT.TRAP_DELAY}>
              {s.cfg.features.trapDelay ? <Gauge className="size-5 text-stone-100" /> : <Lock className="size-4" />}
            </RingButton>,
          );
        }
        ringNode = (
          <div className="pointer-events-none absolute inset-0 z-20">
            <div className="pointer-events-auto absolute" style={{ left: c.x, top: c.y }}>
              {buttons}
            </div>
          </div>
        );
        const u = sel.kind === "UNIT" ? unitById(s, sel.uid) : undefined;
        const branchName = sel.branch ? ` · ${branchLabel(sel.card, sel.branch)}` : "";
        const confirmText =
          ring.confirm === "RECALL"
            ? "한 번 더 누르면 회수"
            : ring.confirm === "A" || ring.confirm === "B"
              ? `${branchLabel(sel.card, ring.confirm)} — 한 번 더 누르면 진화`
              : sel.tier === 3
                ? "Ⅳ 두 갈래 중 하나로 진화"
                : def.short;
        infoNode = (
          <InfoBar
            title={`${def.name} ${TIER_NAME[sel.tier]}${branchName}`}
            sub={u ? (u.dead ? `부활까지 ${Math.ceil(u.respawnAt - s.time)}초` : `HP ${Math.ceil(u.hp)}/${Math.round(u.maxHp)} · ATK ${Math.round(u.atk)}${u.blockCap ? ` · 저지 ${u.blocking.length}/${u.blockCap}` : ""}`) : `투자 ◆${sel.invested}`}
            desc={confirmText}
          />
        );
      }
    } else if (ring.kind === "SUBCORE") {
      const sc = s.subCores.find((x) => x.id === ring.id);
      if (sc) {
        const sp = worldToScreen(cam, sc.pos);
        const cost = rebuildCost(s);
        ringNode = (
          <div className="pointer-events-none absolute inset-0 z-20">
            <div className="pointer-events-auto absolute" style={{ left: sp.x, top: sp.y }}>
              <RingButton x={0} y={-50} tone="teal" disabled={!s.cfg.features.rebuild || s.mana < cost} onClick={() => onRebuild(sc.id)} label={s.cfg.features.rebuild ? `재건 ◆${cost}` : FEATURE_TEXT.SUBCORE_REBUILD}>
                {s.cfg.features.rebuild ? <Shield className="size-5 text-teal-50" /> : <Lock className="size-4" />}
              </RingButton>
            </div>
          </div>
        );
        infoNode = <InfoBar title="무너진 보조 코어" sub={`재건 ◆${cost} · 10초`} desc="재건하면 마력 재생 +0.4/s · 지휘 +2 가 돌아와요 (주변에 적이 없어야 함)" />;
      }
    }
  }

  // 적 정보
  if (!infoNode && enemyUid !== null && !s.outcome) {
    const e = unitById(s, enemyUid);
    if (e && !e.dead && e.side === "ENEMY") {
      const def = ENEMIES[e.defId as keyof typeof ENEMIES];
      const tags = enemyTags(def.id);
      infoNode = (
        <InfoBar
          title={`${def.name}${def.cls === "HERO" ? " ★영웅" : def.cls === "BOSS" ? " ☠보스" : ""}`}
          sub={`HP ${Math.ceil(e.hp)}/${Math.round(e.maxHp)} · 물리 방어 ${Math.round(e.armor * 100)}% · 마법 방어 ${Math.round(e.mr * 100)}% · 통과 시 생명 -${def.cls === "BOSS" ? "전부" : e.lives}`}
          desc={`${tags.map((t) => `${t.icon} ${t.text}`).join(" · ")}${tags.length ? " — " : ""}약점: ${enemyWeakness(def.id)}`}
        />
      );
    }
  }

  // 해골 미리보기
  let preview: ReactNode = null;
  if (skullSel && !s.outcome) {
    const m = skullMarkers(s, cam).find((x) => x.spawn === skullSel);
    const w = s.stage.waves[s.waveIdx];
    if (m && w)
      preview = (
        <WavePreview
          wave={w}
          index={s.waveIdx}
          x={m.x}
          y={m.y}
          canCall={canCallWave(s)}
          locked={s.waveIdx > 0 && !s.cfg.features.earlyCall}
          bonus={s.waveIdx > 0 ? earlyCallBonus(s) : 0}
          onCall={tryCallWave}
          fresh={stage.newEnemies}
        />
      );
  }

  const lordDef = LORDS[s.lordId];
  const lordUpgradeInfo =
    s.lordTier >= 4
      ? `${lordDef.name} Ⅳ — 최대 단계 (저지 +1 · 스킬 위력 +20%)`
      : !s.cfg.features.lordSkill
        ? `군주 강화는 ${FEATURE_TEXT.LORD_SKILL}돼요`
        : `${lordDef.name} ${TIER_NAME[s.lordTier]}→${TIER_NAME[(s.lordTier + 1) as Tier]}: HP ${Math.round(lordDef.hp * LORD_TIER_STAT[s.lordTier] * s.fx.lordHp)}→${Math.round(lordDef.hp * LORD_TIER_STAT[(s.lordTier + 1) as Tier] * s.fx.lordHp)} · 공격 ${Math.round(lordDef.atk * LORD_TIER_STAT[s.lordTier])}→${Math.round(lordDef.atk * LORD_TIER_STAT[(s.lordTier + 1) as Tier])}${s.lordTier === 3 ? " · 저지 +1 · 스킬 위력 +20%" : ""} · 강화하면 체력 25% 회복`;
  const [starLo, starHi] = STAR_LIVES[stage.difficulty];
  const starsNow = s.lives >= starHi ? 3 : s.lives >= starLo ? 2 : s.lives > 0 ? 1 : 0;
  const starRule = `별: 생명 ${starHi} 이상 ★3 · ${starLo} 이상 ★2`;

  // 이긴 판의 다음 스테이지 — 일반 · 영웅 모두 같은 난이도 안에서 차례로 열린다
  const hasNext = story0 && ref.index < STAGE_COUNT;

  return (
    <div className="absolute inset-0 overflow-hidden bg-black">
      {/* 캔버스 + 입력 */}
      <div
        ref={wrapRef}
        data-raw-pointer
        className="absolute inset-0 touch-none"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onLostPointerCapture={onPointerCancel}
        onWheel={onWheel}
      >
        <canvas ref={canvasRef} className="absolute inset-0 block" style={{ width: VIEW_W, height: VIEW_H }} />
      </div>

      {/* 상단 HUD (v8) — 왼쪽 자원 · 가운데 생명/웨이브 판 · 오른쪽 금테 원 버튼 */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-[48px] items-start gap-1.5 bg-gradient-to-b from-black/70 to-transparent px-2 pt-1">
        <div className="flex flex-col gap-1">
          <button type="button" onClick={() => toast.show("마력: 소환 · 강화 · 군주 강화 · 재건에 써요. 초당 자동으로 차고, 적을 처치하면 더 얻어요")} className="ec-pill pointer-events-auto flex h-[20px] items-center gap-1 pr-2 pl-0.5">
            <GameIcon name="crystal" size={18} />
            <span className="ec-num text-[13px] text-violet-100">{Math.floor(s.mana)}</span>
            <span className="font-mono text-[10.5px] font-bold text-violet-300/80">+{manaRegen(s).toFixed(1)}/s</span>
          </button>
          <button
            type="button"
            onClick={() => toast.show("지휘: 동시에 둘 수 있는 개체 한도. 카드마다 칸을 차지하고, 보조 코어가 살아 있으면 늘어나요")}
            className={cx("ec-pill pointer-events-auto flex h-[20px] items-center gap-1 pr-2 pl-0.5", cmdUsed >= cmdCap && "ring-2 ring-amber-400")}
          >
            <GameIcon name="helmet" size={18} />
            <span className="text-[10.5px] font-bold text-amber-200/80">지휘</span>
            <span className="ec-num text-[12px] text-amber-100">
              {cmdUsed}/{cmdCap}
            </span>
          </button>
        </div>

        {/* 가운데 판 */}
        <div className="mx-auto flex flex-col items-center">
          <div className="flex items-center">
            {/* 생명 (초록) */}
            <button type="button" onClick={() => toast.show(`생명: 적이 코어에 닿으면 줄어요. ${starRule} · 보스가 닿으면 즉시 패배`)} className="pointer-events-auto relative flex items-center">
              <span className={cx("ec-ring ec-ring-thin relative z-10 flex size-[34px] items-center justify-center", s.time - leakT.current < 1.2 && "animate-pulse ring-2 ring-red-500")}>
                <GameIcon name="heart" size={20} />
              </span>
              <span className="relative -ml-2 h-[16px] w-[118px] overflow-hidden rounded-r-full border-2 border-black bg-[#1a0e08] shadow-[inset_0_2px_3px_rgb(0_0_0/0.8)]">
                <i className="absolute inset-y-0 left-0 rounded-r-full bg-gradient-to-b from-[#c8ff7a] via-[#4cc02a] to-[#1e7a10] transition-[width] duration-300" style={{ width: `${(s.lives / Math.max(1, s.maxLives)) * 100}%` }} />
                <span className="ec-text absolute inset-0 flex items-center justify-center gap-1 pl-2 text-[12px] leading-none">
                  {s.lives}
                  <span className="flex">
                    {[0, 1, 2].map((i) => (
                      <Star key={i} className={cx("size-2.5", i < starsNow ? "fill-amber-300 text-black" : "fill-stone-700 text-black")} strokeWidth={1.5} />
                    ))}
                  </span>
                </span>
              </span>
            </button>
            {/* 웨이브 메달 */}
            <div className="relative z-20 -mx-1.5 flex h-[40px] min-w-[66px] flex-col items-center justify-center rounded-[10px] border-2 border-black bg-[radial-gradient(circle_at_50%_30%,#fff3b0,#f2b230_55%,#9a5806)] px-1.5 shadow-[inset_0_-3px_0_rgb(0_0_0/0.25),0_2px_4px_rgb(0_0_0/0.6)]">
              <span className="font-[family-name:var(--font-display)] text-[15px] leading-none text-[#3a1a02]">{prep ? "준비" : `${s.waveIdx}/${s.stage.waves.length}`}</span>
              <span className="mt-0.5 font-mono text-[11px] leading-none font-black text-[#5a2a04]">{next !== null ? `다음 ${Math.ceil(next)}s` : "마지막"}</span>
            </div>
            {/* 웨이브 진행 (빨강) */}
            <div className="relative flex items-center">
              <span className="relative -mr-2 h-[16px] w-[118px] overflow-hidden rounded-l-full border-2 border-black bg-[#1a0e08] shadow-[inset_0_2px_3px_rgb(0_0_0/0.8)]">
                <i className="absolute inset-y-0 right-0 rounded-l-full bg-gradient-to-b from-[#ff9a7a] via-[#d42a1a] to-[#7a0a06] transition-[width] duration-300" style={{ width: `${(1 - s.waveIdx / Math.max(1, s.stage.waves.length)) * 100}%` }} />
                <span className="ec-text absolute inset-0 flex items-center justify-center pr-2 text-[12px] leading-none">{prep ? `모험가 ${stageHeadcount(stage)}` : `남은 적 ${remaining}`}</span>
              </span>
              <span className="ec-ring ec-ring-thin ec-ring-red relative z-10 flex size-[34px] items-center justify-center">
                <GameIcon name="skull" size={20} />
              </span>
            </div>
          </div>
          <span className="ec-text -mt-0.5 text-[11px]">
            {stage.difficulty === "HEROIC" ? "영웅 " : ""}
            {stage.label} {stage.name}
          </span>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 pt-0.5">
          <button type="button" aria-label="딜 미터" onClick={() => toggleMeter(!meter)} className={cx("ec-ring ec-ring-thin flex size-[36px] items-center justify-center text-amber-100", meter && "ring-2 ring-[#ffd34d]")}>
            <ChartNoAxesColumn className="size-[18px]" strokeWidth={3} />
          </button>
          <button
            type="button"
            aria-label={`속도 ${speed}x`}
            onClick={() => updateSettings({ battleSpeed: BATTLE_SPEEDS[(BATTLE_SPEEDS.indexOf(speed) + 1) % BATTLE_SPEEDS.length] })}
            className={cx("ec-ring ec-ring-thin flex size-[36px] items-center justify-center", speed > 1 && "ring-2 ring-[#ffd34d]")}
          >
            <span className="ec-gold text-[14px] leading-none">{speed}x</span>
          </button>
          <button type="button" aria-label="일시정지" onClick={() => setPaused(true)} className="ec-ring ec-ring-thin flex size-[36px] items-center justify-center text-amber-100">
            <Pause className="size-[18px] fill-current" strokeWidth={2.5} />
          </button>
        </div>
      </div>

      {meter && !result ? <DamageMeter damageBy={s.stats.damageBy} killsBy={s.stats.killsBy} takenBy={s.stats.takenBy} lordName={LORDS[s.lordId]?.name ?? ""} onClose={() => toggleMeter(false)} /> : null}

      {tutorialStep && !guide && !story && armed === null && !lordSelected && aimSlot === null ? (
        <div className="pointer-events-none absolute top-[52px] left-1/2 z-10 -translate-x-1/2 rounded-lg border border-amber-400/70 bg-black/85 px-3 py-1 text-center whitespace-nowrap">
          <div className="animate-pulse text-[12px] font-extrabold text-amber-100">{tutorialStep}</div>
          <div className="text-[10.5px] font-semibold text-amber-200/80">{tutorialSub}</div>
        </div>
      ) : null}

      {/* 준비 시간: 바로 시작 (해골을 두 번 눌러도 같음) */}
      {prep && !result && !story && !guide && armed === null && !lordSelected && aimSlot === null ? (
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={tryCallWave}
          className="touch-hit absolute left-1/2 z-10 -translate-x-1/2 rounded-full border-2 border-black bg-gradient-to-b from-[#ffe28a] to-[#e8a21e] px-4 py-1 text-[13px] font-black text-[#3a1a02] shadow-[0_3px_0_#7a4a06] active:translate-y-0.5 active:shadow-none"
          style={{ top: tutorialStep ? 102 : 56 }}
        >
          ▶ 바로 시작
        </button>
      ) : null}

      {/* 조준 · 집결 · 군주 이동 안내 */}
      {aimSlot !== null || rallyUid !== null || lordSelected || armed !== null ? (
        <div className="absolute top-[52px] left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-sky-400/70 bg-black/85 px-3 py-1" onPointerDown={(e) => e.stopPropagation()}>
          <span className="text-[12px] font-extrabold text-sky-100">
            {aimSlot !== null
              ? `${SKILLS[LORDS[s.lordId].skills[aimSlot].id].name} — 맵을 눌러 시전 (시간 느리게)`
              : rallyUid !== null
                ? "깃발을 꽂을 곳을 누르세요"
                : armed !== null && battleCards(s)[armed]
                  ? `${cardDef(battleCards(s)[armed]).name} — 초록색 자리를 누르면 소환`
                  : "군주가 갈 곳을 누르세요 (군주를 끌어도 돼요)"}
          </span>
          <button type="button" onClick={closeAll} className="rounded border border-stone-500 bg-stone-800 px-2 py-0.5 text-[12px] font-bold text-bone">
            취소
          </button>
        </div>
      ) : null}

      {/* 배너 */}
      {banner ? (
        <div key={banner.id} className="pointer-events-none absolute top-[78px] left-1/2 z-30 -translate-x-1/2 animate-warn-banner text-center">
          <Ribbon color={banner.tone === "boss" || banner.tone === "danger" ? "red" : banner.tone === "hero" ? "gold" : "violet"} className="h-[44px] min-w-[280px] px-12">
            <span className="text-[20px] whitespace-nowrap">{banner.title}</span>
          </Ribbon>
          {banner.sub ? <p className="ec-text mt-0.5 text-[12px] whitespace-nowrap">{banner.sub}</p> : null}
        </div>
      ) : null}

      {ringNode}
      {preview}

      {/* 군주 패널 */}
      {lord ? (
        <LordPanel
          lordId={s.lordId}
          hpFrac={lord.hp / lord.maxHp}
          deadFor={lord.dead ? Math.max(0, lord.respawnAt - s.time) : null}
          selected={lordSelected}
          moveLocked={!s.cfg.features.lordMove}
          skillLocked={!s.cfg.features.lordSkill}
          cds={s.skillCds}
          maxCds={s.skillMax}
          aimSlot={aimSlot}
          tier={s.lordTier}
          upgradeCost={lordUpgradeCost(s)}
          canUpgrade={lordUpgradeBlock(s) === null}
          onUpgrade={onLordUpgrade}
          onLord={onLord}
          onSkill={onSkill}
          onInfo={(t) => toast.show(t)}
          upgradeInfo={lordUpgradeInfo}
        />
      ) : null}

      {infoNode}

      {/* 카드 줄 — 끌어서 맵에 놓거나, 누른 뒤 맵을 누르면 소환 */}
      {!infoNode && !s.outcome ? (
        <div ref={trayRef} data-raw-pointer className="pointer-events-none absolute right-1.5 bottom-1 z-10 flex items-end gap-1 *:pointer-events-auto" onPointerDown={(e) => e.stopPropagation()}>
          {battleCards(s).map((card, i) => {
            const temp = i >= s.cfg.deck.cards.length;
            const cost = cardCost(s, card);
            const def = cardDef(card);
            const lack = s.mana < cost;
            const full = cmdUsed + def.command > cmdCap;
            return (
              <button
                key={`${card.kind}:${card.id}`}
                type="button"
                aria-label={`${def.name} 소환`}
                onPointerDown={(e) => onCardDown(e, i)}
                className={cx(
                  "relative flex h-[52px] w-[40px] touch-none flex-col items-center justify-start overflow-hidden rounded-[8px] border-2 shadow-[0_2px_4px_rgb(0_0_0/0.7)] transition-transform",
                  card.kind === "MONSTER" ? "border-[#2a1050] bg-gradient-to-b from-[#7c4ad8] to-[#2a1050]" : "border-[#4a1a04] bg-gradient-to-b from-[#d8822a] to-[#4a1a04]",
                  armed === i && "-translate-y-1.5 ring-[3px] ring-yellow-300",
                  temp && armed !== i && "ring-2 ring-cyan-300",
                )}
              >
                {temp ? <span className="absolute top-0 left-0 z-10 rounded-br-[5px] bg-cyan-300 px-0.5 text-[8px] leading-[10px] font-black text-black">임시</span> : null}
                <span className={cx("mt-0.5", (lack || full) && "brightness-50 grayscale")}>
                  <SpriteToken id={cardSprite(card)} size={34} animate={false} />
                </span>
                {lack ? <i className="absolute inset-x-0 top-0 bg-black/55" style={{ height: `${(1 - s.mana / cost) * 100}%` }} /> : null}
                <span className={cx("absolute inset-x-0 bottom-0 bg-black/70 text-center font-mono text-[10.5px] leading-[13px] font-black", lack ? "text-red-300" : full ? "text-amber-300" : "text-violet-100")}>
                  {full && !lack ? "지휘" : `◆${cost}`}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {result ? null : toast.node}

      {/* 연출 · 가이드 · 일시정지 · 결과 */}
      {story && stage.storyCard ? (
        <StoryCardModal
          card={stage.storyCard}
          isBoss={stage.isBoss}
          label={stage.label}
          onDone={() => {
            markStoryCardSeen(key);
            setStory(false);
          }}
        />
      ) : null}
      {!story && guide ? (
        <GuideCard
          guide={guide}
          battle
          onClose={() => {
            markGuideSeen(guide.id);
            setGuides((g) => g.slice(1));
          }}
          onSkipAll={() => {
            skipAllGuides();
            setGuides([]);
          }}
        />
      ) : null}
      {boon && !result && !s.outcome ? (
        <BoonPicker
          offer={boon}
          wave={Math.max(1, s.run.earned - s.run.pending)}
          more={s.run.pending}
          owned={s.run.picks.reduce<Record<string, number>>((a, p) => ((a[p.id] = (a[p.id] ?? 0) + 1), a), {})}
          onPick={(i) => {
            const st = sRef.current;
            const p = st.run.offer?.[i];
            if (!p || !pickBoon(st, i)) return;
            playSfx("LEVEL_UP");
            if (p.id === "merc" && p.card) showToast(<span className="text-cyan-200">{cardDef(p.card).name} 카드가 이번 판 카드 줄에 들어왔어요</span>);
            handleEventsRef.current(drainEvents(st));
            setBoon(st.run.offer);
          }}
        />
      ) : null}
      {paused && !result ? (
        <PauseMenu
          onResume={() => setPaused(false)}
          onRestart={() => {
            clearSnap();
            restartBattle();
          }}
          onSettings={() => openOverlay("SETTINGS")}
          onQuit={() => changeScene("WORLD")}
        />
      ) : null}
      {result ? (
        <ResultPanel
          result={result}
          stage={stage}
          report={guildReport({
            victory: result.outcome.victory,
            lives: result.outcome.lives,
            maxLives: s.maxLives,
            kills: result.outcome.kills,
            leaks: result.outcome.leaks,
            lordDeaths: result.outcome.lordDeaths,
            earlyCalls: result.outcome.earlyCalls,
            S: stage.index,
          })}
          damage={topDamage(s.stats.damageBy, LORDS[s.lordId]?.name ?? "", 5)}
          bestCombo={s.stats.bestCombo}
          tip={leakTip(s.stats.leaksBy)}
          starRule={story0 ? STAR_LIVES[stage.difficulty] : undefined}
          hasNext={hasNext}
          onNext={() => startStage({ difficulty: ref.difficulty, index: ref.index + 1 })}
          onRetry={() => restartBattle()}
          onWorld={() => changeScene("WORLD")}
          onLegion={() => changeScene("LEGION")}
        />
      ) : null}
      {result && postStory.length ? <StoryCardModal card={postStory[0]} isBoss={false} label={stage.label} onDone={() => setPostStory((q) => q.slice(1))} /> : null}
    </div>
  );
}


