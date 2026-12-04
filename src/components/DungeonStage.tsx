"use client";

/**
 * DungeonStage — DEPLOY / BATTLE 이 공유하는 심리스 컨테이너 (SPEC_V3 §3·§5·§7)
 *
 * ┌ 상단 38px : [← 스테이지] [군단] [유물] 스테이지명 · 기믹 · 경제 요약 · [웨이브]   (전투 중엔 전투 HUD)
 * ├ 중앙      : Canvas 2D 가로형 맵
 * └ 하단 92px : [마력 · 지휘력] [덱 카드 6+2] [전투 시작 | 군주 스킬 2 + 다음 웨이브]
 *
 * 실시간 지휘
 * - DEPLOY: 시작 마력 안에서 사전 배치 (전투 시작 시 차감)
 * - BATTLE: 마력이 차는 대로 덱 카드를 끌어 언제든 소환 · 설치, 개체 탭 → 회수(마력 60% 환급)
 * - 카드를 들지 않은 채 빈 바닥을 탭하면 군주가 그곳으로 이동
 * - 군주 스킬 2개는 재사용 대기마다 반복 사용 (포효는 조준 없이 즉시)
 * - [다음 웨이브]: 현재 웨이브가 모두 나오면 일찍 불러 남은 시간만큼 보너스 마력
 *
 * 조작
 * - 도크 카드를 위로 끌어 올리면 드래그 시작 (가로로 밀면 도크 스크롤)
 * - 카드 탭 → 선택(무장) 후 맵을 터치한 채 끌어 놓기
 * - 드래그 고스트는 손가락보다 위, 실제 설치 지점은 십자 마커 + 감지/공격 범위 실시간 표시
 */

import { AlertTriangle, ChevronLeft, ChevronRight, Crosshair, Crown, FastForward, Flag, Gem, Hand, Lightbulb, ListOrdered, Lock, MapPin, Maximize, Move, Pause, Play, RotateCcw, Settings, Skull, Sparkles, Swords, Timer, Trophy, Undo2, Users, X, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";

import {
  ADVENTURERS,
  ALLY_BOSSES,
  DRAG_GHOST_OFFSET_Y,
  MAX_MANA,
  MONSTERS,
  RECALL_REFUND_RATIO,
  TRAPS,
  monsterDisplayName,
  monsterStatsAt,
  shownPerSec,
  shownSec,
  summonCost,
  trapStatsAt,
} from "@/data/balance";
import { FEATURE_NAME, deployGuides, featureFlags, featureLockLabel, guideById, type BattleFeature, type GuideDef, type GuideTarget } from "@/data/guides";
import { MAPS } from "@/data/maps";
import { RELIC_FX } from "@/data/relics";
import { SKILLS, SKILL_AIM_TIME_SCALE } from "@/data/skills";
import { getStage, isStageCleared } from "@/data/stages";
import { TUTORIAL_SPOTS, TUTORIAL_STAGE_KEY, TUTORIAL_STEPS } from "@/data/tutorial";
import { GuideCard, skipAllGuides } from "./ui/GuideCard";
import {
  INVALID_TEXT,
  delayLabel,
  delayOptions,
  hitTest,
  nextDelay,
  previewPlacement,
  refKey,
  restorePlacements,
  specOf,
  toPlacedEntity,
  visualCenter,
  type PlaceableRef,
  type PlaceableSpec,
  type Placement,
  type PlacementPreview,
  type QuotaGroup,
} from "@/engine/placement";
import {
  aliveDeployedUids,
  battleStats,
  callNextWave,
  canCallWave,
  castSkill,
  commandLord,
  commandUsed,
  createBattle,
  createBattleLoop,
  currentWave,
  damageMvp,
  earlyCallBonus,
  enemiesRemaining,
  lordInWell,
  lordSkill,
  lordUnit,
  nextWaveIn,
  recall as recallUnit,
  setTrapDelay,
  summon,
  summonBlock,
  waveClearRatio,
  type BattleOutcome,
  type BattleState,
  type CastFail,
  type SummonFail,
} from "@/engine/battleEngine";
import { playSfx } from "@/engine/sound";
import { useGameStore } from "@/store/useGameStore";
import type { AllyBossId, BattleSpeed, BranchChoice, SkillId, SpawnGroup, Vec2 } from "@/types/game";
import type { SummonCost } from "@/data/balance";
import { BOSS_TIPS, MONSTER_TIPS, TRAP_TIPS, isTipOff, turnTipOff, type PlacementTip } from "@/data/placementTips";

import { drawBattle } from "./stage/drawBattle";
import { ResultOverlay } from "./stage/ResultOverlay";
import { MAX_ZOOM, MIN_ZOOM, cssToWorld, drawEditOverlay, drawStage, makeCamera, pruneFx, worldToCss, zoomAround, type Camera, type CameraView, type DragView, type Fx, type StageView, type TerrainCache } from "./stage/drawStage";
import { GimmickChip } from "./scenes/StageSelectScene";
import { ALLY_BOSS_ICON, MONSTER_ICON, TRAP_ICON, Token } from "./ui/EntityIcon";
import { Dialog, GameButton, TIER_LABEL, TIER_STYLE, cx, fmt, tapFeedback, useToast } from "./ui/GameUI";
import { ZONE_LABEL, radiiText } from "./ui/labels";
import { WavePreviewSheet } from "./ui/WaveLineup";

/* ------------------------------------------------------------------ */
/* 상수 / 타입                                                          */
/* ------------------------------------------------------------------ */

const GROUP_LABEL: Record<QuotaGroup, string> = {
  boss: "군주",
  trap: "함정",
  COMMON: "일반",
  ADVANCED: "고급",
  RARE: "희귀",
  ELITE: "정예",
};

/** 드래그 시작 / 탭 판정 거리 (스테이지 CSS px) */
const DRAG_START_PX = 8;
/** 도크 카드 드래그 인정 각도 — 수직 기준 ±60° (tan 30°) */
const DOCK_DRAG_SLOPE = 0.577;
/** 도크 카드를 이만큼 누르고 있으면 움직이지 않아도 집어 든다 (ms) */
const DOCK_HOLD_MS = 200;

/** 이펙트 시계 (rAF 루프와 같은 기준) */
const nowSec = () => performance.now() / 1000;

/** 배속 1x · 1.5x · 2x (SPEC §4.1.3) */
const SPEEDS: BattleSpeed[] = [1, 1.5, 2];
/** 승패 배너 표시 후 RESULT 팝업으로 넘어가기까지 (ms) */
const END_BANNER_MS = 1300;

interface BattleHud {
  /** 마지막으로 시작한 웨이브 (0-base) */
  activeWave: number;
  wave: number;
  totalWaves: number;
  coreHp: number;
  coreMax: number;
  nextIn: number | null;
  remaining: number;
  kills: number;
}

function hudOf(b: BattleState): BattleHud {
  const n = nextWaveIn(b);
  return {
    activeWave: b.activeWave,
    wave: currentWave(b),
    totalWaves: b.totalWaves,
    coreHp: b.coreHp,
    coreMax: b.coreMaxHp,
    // 화면 표시 초 = 1x 실제 초 (전투 템포 반영)
    nextIn: n === null ? null : Math.ceil(shownSec(n)),
    remaining: enemiesRemaining(b),
    kills: b.kills,
  };
}

const sameHud = (a: BattleHud | null, b: BattleHud) => !!a && (Object.keys(b) as (keyof BattleHud)[]).every((k) => a[k] === b[k]);

/** 마력 · 지휘력 · 군주 상태 (10Hz 갱신) */
interface Eco {
  mana: number;
  /** 0.1 단위 마력 (소환까지 남은 초 계산용) */
  manaExact: number;
  /** 0~1 (막대 표시용, 1% 단위) */
  manaRatio: number;
  regen: number;
  cmd: number;
  cmdCap: number;
  canCall: boolean;
  bonus: number;
  lordDown: boolean;
  respawnIn: number | null;
  inWell: boolean;
  skills: { id: SkillId; remaining: number; cooldown: number }[];
}

function ecoOf(b: BattleState): Eco {
  const lu = lordUnit(b);
  return {
    mana: Math.floor(b.mana),
    manaExact: Math.round(b.mana * 10) / 10,
    manaRatio: Math.round((b.mana / MAX_MANA) * 100) / 100,
    // 화면 표시 초당 재생 (전투 템포 · 마력 샘 반영)
    regen: Math.round(shownPerSec(b.manaRegen) * (lordInWell(b) ? 2 : 1) * 10) / 10,
    cmd: commandUsed(b),
    cmdCap: b.commandCap,
    canCall: canCallWave(b),
    bonus: Math.floor(earlyCallBonus(b)),
    lordDown: !!b.lord && !lu,
    respawnIn: b.lord?.respawnAt != null ? Math.max(0, Math.ceil(shownSec(b.lord.respawnAt - b.time))) : null,
    inWell: lordInWell(b),
    skills: (b.lord?.skills ?? []).map((k) => ({ id: k.id, remaining: Math.ceil(shownSec(k.remaining)), cooldown: shownSec(k.cooldown) })),
  };
}

const sameEco = (a: Eco | null, b: Eco) => !!a && JSON.stringify(a) === JSON.stringify(b);

const CAST_FAIL_TEXT: Record<CastFail, string> = {
  NO_SKILL: "이 군주에게 없는 스킬입니다",
  NOT_READY: "아직 재사용 대기 중입니다",
  ENDED: "전투가 끝났습니다",
  LORD_DOWN: "군주가 쓰러져 있습니다 — 부활을 기다리세요",
  NO_TARGET: "범위 안에 모험가가 없습니다",
};

const SUMMON_FAIL_TEXT: Record<SummonFail, string> = {
  ENDED: "전투가 끝났습니다",
  MANA: "마력이 부족합니다 — 조금 기다리거나 처치로 마력을 모으세요",
  COMMAND: "지휘 한도를 넘습니다 — 회수하거나 빈자리가 나길 기다리세요",
};

/** 웨이브 구성 한 줄 (예: `기사 4 · 궁수 2`) */
function waveLineup(groups: readonly SpawnGroup[]): string {
  const m = new Map<string, number>();
  for (const g of groups) {
    const n = ADVENTURERS[g.adventurerId].name + (g.isBoss ? "(보스)" : "");
    m.set(n, (m.get(n) ?? 0) + g.count);
  }
  return [...m].map(([n, c]) => `${n} ${c}`).join(" · ");
}

let uidSeq = 0;
const newUid = () => `pl${++uidSeq}`;

interface DockItem {
  ref: PlaceableRef;
  spec: PlaceableSpec;
  name: string;
  level: number;
  cost: SummonCost;
}

type DragSource = { type: "DOCK" } | { type: "MOVE"; uid: string };

interface DragState {
  spec: PlaceableSpec;
  source: DragSource;
  overMap: boolean;
  ghost: Vec2;
  preview: PlacementPreview | null;
}

type Press =
  | {
      kind: "DOCK";
      pointerId: number;
      item: DockItem;
      start: Vec2;
      last: Vec2;
      lastX: number;
      dragging: boolean;
      moved: boolean;
      upward: boolean;
      held: boolean;
      reachedMap: boolean;
    }
  | { kind: "CANVAS"; pointerId: number; hitUid: string | null; start: Vec2; dragging: boolean; panning?: boolean; last?: Vec2 }
  | { kind: "CANVAS_ARMED"; pointerId: number };

interface Armed {
  spec: PlaceableSpec;
  source: DragSource;
}

/* ------------------------------------------------------------------ */
/* 컴포넌트                                                             */
/* ------------------------------------------------------------------ */

export function DungeonStage({ mode = "DEPLOY" }: { mode?: "DEPLOY" | "BATTLE" | "RESULT" }) {
  const deploying = mode === "DEPLOY";
  /** 전투 Canvas 를 보여 주는 모드 (BATTLE 진행 중 + RESULT 정지 화면) */
  const battleView = mode !== "DEPLOY";

  const selectedStage = useGameStore((s) => s.selectedStage);
  const unitLevels = useGameStore((s) => s.unitLevels);
  const unitBranches = useGameStore((s) => s.unitBranches);
  const trapLevels = useGameStore((s) => s.trapLevels);
  const lordLevels = useGameStore((s) => s.lordLevels);
  const deck = useGameStore((s) => s.deck);
  const vibration = useGameStore((s) => s.settings.vibration);
  const equippedRelics = useGameStore((s) => s.equippedRelics);
  const changeScene = useGameStore((s) => s.changeScene);
  const saveDeployment = useGameStore((s) => s.saveDeployment);
  const battleSpeed = useGameStore((s) => s.settings.battleSpeed);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const overlay = useGameStore((s) => s.overlay);
  const toast = useToast();
  const [showWaves, setShowWaves] = useState(false);

  const stage = useMemo(() => getStage(selectedStage?.difficulty ?? "NORMAL", selectedStage?.index ?? 1), [selectedStage]);
  const map = MAPS[stage.mapId];
  const economy = stage.economy;
  const deployCmdCap = economy.commandCap + (equippedRelics.includes("war-horn") ? RELIC_FX.warHornCommand : 0);
  const lordId: AllyBossId = deck.lord;

  /** 층별로 열리는 전투 기능 (SPEC §2.4.3) */
  const stageRecords = useGameStore((s) => s.stageRecords);
  const features = useMemo(() => featureFlags({ stageRecords }), [stageRecords]);
  const lockedToastAt = useRef(0);
  /** 잠긴 기능을 눌렀을 때 안내 (연타 시 1.5초에 한 번) */
  const lockedNotice = (f: BattleFeature) => {
    const now = nowSec() * 1000;
    if (now - lockedToastAt.current < 1500) return;
    lockedToastAt.current = now;
    toast.show(`${FEATURE_NAME[f]}은(는) ${featureLockLabel(f)} — 지금은 배치와 소환에 집중하세요`);
  };


  /* ---------------- 도크 항목 (덱) ---------------- */

  const items = useMemo<DockItem[]>(() => {
    const out: DockItem[] = [];
    for (const id of deck.monsters) {
      const lv = unitLevels[id];
      if (lv === undefined) continue;
      const ref: PlaceableRef = { kind: "MONSTER", id };
      out.push({ ref, spec: specOf(ref), name: monsterDisplayName(id, unitBranches[id]), level: lv, cost: summonCost("MONSTER", id) });
    }
    for (const id of deck.traps) {
      const lv = trapLevels[id];
      if (lv === undefined) continue;
      const ref: PlaceableRef = { kind: "TRAP", id };
      out.push({ ref, spec: specOf(ref), name: TRAPS[id].name, level: lv, cost: summonCost("TRAP", id) });
    }
    return out;
  }, [deck, unitLevels, unitBranches, trapLevels]);

  /* ---------------- 전투 상태 ---------------- */

  const battleRef = useRef<BattleState | null>(null);
  const [hud, setHud] = useState<BattleHud | null>(null);
  const [eco, setEco] = useState<Eco | null>(null);
  const [paused, setPaused] = useState(false);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [endBanner, setEndBanner] = useState<BattleOutcome | null>(null);
  const endedRef = useRef(false);
  const endTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loopCtl = useRef({ speed: battleSpeed as number, paused: false });
  const [aiming, setAiming] = useState<SkillId | null>(null);
  const aimPosRef = useRef<Vec2 | null>(null);
  const [warn, setWarn] = useState<{ key: number; title: string; sub: string; boss: boolean } | null>(null);
  const [coreFlash, setCoreFlash] = useState(0);
  const [traitBanner, setTraitBanner] = useState<{ key: number; text: string } | null>(null);
  /** 웨이브 시작 배너 — 몇 번째 웨이브에 누가 오는지 */
  const [waveBanner, setWaveBanner] = useState<{ key: number; wave: number; total: number; lineup: string; early: boolean; bonus: number } | null>(null);
  const battling = battleView;

  /** 실시간 지휘 중 (전투 진행 + 승패 전) */
  const live = mode === "BATTLE" && endBanner === null;
  /** 소환 · 배치 가능 */
  const editable = deploying || live;

  /* ---------------- 가이드 카드 (SPEC §2.4) ---------------- */

  /** 떠 있는 가이드 카드 — 떠 있는 동안 전투 시간 정지 */
  const [guide, setGuide] = useState<GuideDef | null>(null);
  /** 행동 가이드 — 안내한 행동을 할 때까지 시간 정지 */
  const [task, setTask] = useState<GuideDef | null>(null);
  const guideRef = useRef<{ guide: GuideDef | null; task: GuideDef | null; queue: string[] }>({ guide: null, task: null, queue: [] });
  const openNextGuide = () => {
    const g = guideRef.current;
    const seen = useGameStore.getState().seenGuides;
    while (g.queue.length) {
      const id = g.queue.shift()!;
      const def = guideById(id);
      if (!def || seen.includes(id)) continue;
      g.guide = def;
      setGuide(def);
      return;
    }
  };
  const pushGuide = (id: string) => {
    const g = guideRef.current;
    if (useGameStore.getState().seenGuides.includes(id) || g.queue.includes(id) || g.guide?.id === id || g.task?.id === id) return;
    g.queue.push(id);
    if (!g.guide && !g.task) openNextGuide();
  };
  const resetGuides = () => {
    guideRef.current = { guide: null, task: null, queue: [] };
    setGuide(null);
    setTask(null);
  };
  const closeGuide = () => {
    const g = guideRef.current;
    const def = g.guide;
    if (!def) return;
    useGameStore.getState().markGuideSeen(def.id);
    g.guide = null;
    setGuide(null);
    if (def.action && mode === "BATTLE" && !endedRef.current) {
      g.task = def;
      setTask(def);
    } else openNextGuide();
  };
  /** 행동 가이드 완료 → 시간 재개 */
  const completeTask = (target: GuideTarget) => {
    const g = guideRef.current;
    if (!g.task || g.task.action?.target !== target) return;
    g.task = null;
    setTask(null);
    toast.show("좋아요! 전투를 다시 진행합니다");
    openNextGuide();
  };
  const skipTask = () => {
    guideRef.current.task = null;
    setTask(null);
    openNextGuide();
  };
  const skipAll = () => {
    skipAllGuides();
    resetGuides();
    setTutorialHidden(true);
  };

  /** 전투 중 가이드 조건 검사 (10Hz) — 처음 마주치는 순간에 카드를 띄운다 */
  const minCost = useMemo(() => Math.min(99, ...items.map((i) => i.cost.mana)), [items]);
  const guideTick = (b: BattleState) => {
    if (endedRef.current || b.outcome) return;
    const seen = useGameStore.getState().seenGuides;
    const want = (id: string) => !seen.includes(id);
    if (want("battle-intro")) pushGuide("battle-intro");
    if (b.time > 1 && b.mana >= minCost && want("summon")) pushGuide("summon");
    const lord = lordUnit(b);
    if (features.LORD_MOVE && lord && b.time > 0.5 && want("lord-move")) pushGuide("lord-move");
    if (features.SKILLS && lord && b.lord?.skills.some((k) => k.remaining <= 0) && want("skill")) pushGuide("skill");
    if (features.EARLY_CALL && canCallWave(b) && want("early-call")) pushGuide("early-call");
    if (commandUsed(b) >= b.commandCap && want("command-full")) pushGuide("command-full");
  };

  const guideTickRef = useRef(guideTick);
  const pushGuideRef = useRef(pushGuide);
  useLayoutEffect(() => {
    guideTickRef.current = guideTick;
    pushGuideRef.current = pushGuide;
  });

  /** 배치 화면: 처음 보는 스테이지 흐름 · 기믹 안내 */
  useEffect(() => {
    if (mode !== "DEPLOY") return;
    for (const id of deployGuides(stage)) pushGuideRef.current(id);
  }, [mode, stage]);

  /* ---------------- 배치 상태 ---------------- */

  /** DEPLOY 사전 배치 (프리셋으로 저장) */
  const [placements, setPlacements] = useState<Placement[]>(() => {
    const saved = useGameStore.getState().lastDeployments[stage.key] ?? [];
    const keys = new Set(items.map((i) => i.spec.key));
    return restorePlacements(MAPS[stage.mapId], saved, { mana: economy.startMana, command: deployCmdCap }, (ref) => keys.has(refKey(ref)), newUid);
  });
  /** 전투 중 소환한 모든 배치 (사전 배치 포함) */
  const [battlePlacements, setBattlePlacements] = useState<Placement[]>([]);
  /** 전투에서 아직 살아 있는 배치 uid */
  const [aliveUids, setAliveUids] = useState<ReadonlySet<string>>(() => new Set());

  /** 겹침 판정 · 탭 대상: DEPLOY = 사전 배치, 전투 = 살아 있는 배치 */
  const occupied = useMemo(
    () => (deploying ? placements : battlePlacements.filter((p) => aliveUids.has(p.uid))),
    [deploying, placements, battlePlacements, aliveUids],
  );
  const editPlacements = occupied;

  /** DEPLOY 남은 시작 마력 / 지휘력 */
  const deployUse = useMemo(() => {
    let mana = 0;
    let command = 0;
    for (const p of placements) {
      if (p.ref.kind === "BOSS") continue;
      const c = summonCost(p.ref.kind, p.ref.id);
      mana += c.mana;
      command += c.command;
    }
    return { mana, command };
  }, [placements]);
  const deployManaLeft = economy.startMana - deployUse.mana;

  /** 지금 이 카드를 놓을 수 있는지 (사유 반환) */
  const placeBlock = (ref: PlaceableRef): string | null => {
    if (ref.kind === "BOSS") return "군주는 카드로 소환하지 않습니다";
    const c = summonCost(ref.kind, ref.id);
    if (deploying) {
      if (c.mana > deployManaLeft) return `시작 마력이 부족합니다 (${deployManaLeft}/${c.mana}) — 나머지는 전투 중에 소환하세요`;
      if (deployUse.command + c.command > deployCmdCap) return SUMMON_FAIL_TEXT.COMMAND;
      return null;
    }
    const b = battleRef.current;
    if (!b) return SUMMON_FAIL_TEXT.ENDED;
    const fail = summonBlock(b, ref);
    return fail ? SUMMON_FAIL_TEXT[fail] : null;
  };

  const affordable = (item: DockItem): boolean => {
    if (deploying) return item.cost.mana <= deployManaLeft && deployUse.command + item.cost.command <= deployCmdCap;
    if (!eco) return false;
    return item.cost.mana <= eco.mana && eco.cmd + item.cost.command <= eco.cmdCap;
  };

  /** 지금 못 쓰는 카드의 이유 (카드 위에 표시) */
  const blockLabel = (item: DockItem): string | null => {
    if (deploying) {
      if (item.cost.mana > deployManaLeft) return "마력 부족";
      if (deployUse.command + item.cost.command > deployCmdCap) return "지휘 가득";
      return null;
    }
    if (!eco) return null;
    if (eco.cmd + item.cost.command > eco.cmdCap) return "지휘 가득";
    if (item.cost.mana > eco.mana) {
      const sec = eco.regen > 0 ? Math.ceil((item.cost.mana - eco.manaExact) / eco.regen) : null;
      return sec !== null ? `${Math.max(1, sec)}초 뒤` : "마력 부족";
    }
    return null;
  };

  const commit = (next: Placement[]) => {
    setPlacements(next);
    saveDeployment(stage.key, next.map(toPlacedEntity).filter((e) => e !== null));
  };

  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [armed, setArmed] = useState<Armed | null>(null);
  const [dragUi, setDragUi] = useState<{ name: string; overMap: boolean; valid: boolean | null; adjusted: boolean } | null>(null);
  const [cam, setCam] = useState<Camera | null>(null);
  const viewRef = useRef<CameraView>({ zoom: 1 });
  const camRef = useRef<Camera | null>(null);
  const applyCam = useCallback((c: Camera) => {
    camRef.current = c;
    viewRef.current = { zoom: c.zoom, cx: c.cx, cy: c.cy };
    setCam(c);
  }, []);

  /* ---------------- 캔버스 루프 ---------------- */

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dockScrollRef = useRef<HTMLDivElement>(null);
  const terrainRef = useRef<{ terrain: TerrainCache | null }>({ terrain: null });
  const dragRef = useRef<DragState | null>(null);
  const pressRef = useRef<Press | null>(null);
  const fxRef = useRef<Fx[]>([]);
  const spawnTimesRef = useRef(new Map<string, number>());
  const frameRef = useRef<{
    battling: boolean;
    live: boolean;
    map: typeof map;
    placements: readonly Placement[];
    occupied: readonly Placement[];
    selectedUid: string | null;
    armedUid: string | null;
    cam: Camera | null;
    aimRadius: number | null;
  } | null>(null);

  useLayoutEffect(() => {
    frameRef.current = {
      battling: battleView,
      live,
      map,
      placements: editPlacements,
      occupied,
      selectedUid,
      armedUid: armed?.source.type === "MOVE" ? armed.source.uid : null,
      cam,
      aimRadius: aiming ? SKILLS[aiming].radius : null,
    };
  });

  useEffect(() => {
    let raf = 0;
    let lastSize = "";
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const canvas = canvasRef.current;
      const wrap = wrapRef.current;
      if (!canvas || !wrap) return;

      const cssW = wrap.clientWidth;
      const cssH = wrap.clientHeight;
      if (!cssW || !cssH) return;
      const vpScale = wrap.getBoundingClientRect().width / cssW || 1;
      const pxRatio = Math.min(4, vpScale * (window.devicePixelRatio || 1));
      const size = `${cssW}x${cssH}@${pxRatio.toFixed(3)}`;
      if (size !== lastSize) {
        lastSize = size;
        canvas.width = Math.round(cssW * pxRatio);
        canvas.height = Math.round(cssH * pxRatio);
        canvas.style.width = `${cssW}px`;
        canvas.style.height = `${cssH}px`;
        applyCam(makeCamera(cssW, cssH, canvas.width / cssW, viewRef.current));
        return;
      }

      const f = frameRef.current;
      const fcam = camRef.current ?? f?.cam;
      if (!f || !fcam) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const t = performance.now() / 1000;
      fxRef.current = pruneFx(fxRef.current, t);
      const d = dragRef.current;
      const drag: DragView | null = d
        ? { spec: d.spec, ghost: d.ghost, preview: d.overMap ? d.preview : null, movingUid: d.source.type === "MOVE" ? d.source.uid : undefined }
        : null;
      const battle = battleRef.current;
      if (f.battling && battle) {
        drawBattle(ctx, fcam, battle, terrainRef.current);
        const ap = aimPosRef.current;
        if (f.aimRadius && ap) {
          const c = worldToCss(fcam, ap);
          const px = fcam.pxRatio;
          ctx.save();
          ctx.setTransform(px, 0, 0, px, 0, 0);
          ctx.beginPath();
          ctx.arc(c.x, c.y, f.aimRadius * fcam.scale, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(167,139,250,0.16)";
          ctx.fill();
          ctx.setLineDash([6, 4]);
          ctx.lineWidth = 2;
          ctx.strokeStyle = "rgba(196,181,253,0.95)";
          ctx.stroke();
          ctx.restore();
        }
        // 실시간 소환: 전투 화면 위에 배치 미리보기 · 선택 표시
        if (f.live && (drag || f.selectedUid)) {
          const selected = f.placements.find((p) => p.uid === f.selectedUid) ?? null;
          drawEditOverlay(ctx, f.map, { occupied: f.occupied, selected, drag, fx: fxRef.current }, t);
        }
        return;
      }
      const view: StageView = {
        map: f.map,
        placements: f.placements,
        selectedUid: f.selectedUid,
        armedUid: f.armedUid,
        drag,
        fx: fxRef.current,
        spawnTimes: spawnTimesRef.current,
      };
      drawStage(ctx, fcam, view, t, terrainRef.current);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [applyCam]);

  /* ---------------- 공통 헬퍼 ---------------- */

  const buzz = (pattern: number | number[]) => {
    if (vibration && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(pattern);
  };

  const toCss = (clientX: number, clientY: number): Vec2 => {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    const s = r.width / (cam?.cssW || r.width) || 1;
    return { x: (clientX - r.left) / s, y: (clientY - r.top) / s };
  };

  const screenScale = () => {
    const c = canvasRef.current;
    if (!c || !cam) return 1;
    return c.getBoundingClientRect().width / cam.cssW || 1;
  };

  const refreshBattleUi = (b: BattleState) => {
    setAliveUids(aliveDeployedUids(b));
    setEco(ecoOf(b));
  };

  /* ---------------- 드래그 ---------------- */

  const beginDrag = (spec: PlaceableSpec, source: DragSource, clientX: number, clientY: number) => {
    dragRef.current = { spec, source, overMap: false, ghost: { x: 0, y: 0 }, preview: null };
    setSelectedUid(null);
    updateDrag(clientX, clientY);
    buzz(8);
  };

  const updateDrag = (clientX: number, clientY: number) => {
    const d = dragRef.current;
    if (!d || !cam) return;
    const f = toCss(clientX, clientY);
    const bottom = d.overMap ? cam.cssH + DRAG_GHOST_OFFSET_Y - 6 : cam.cssH;
    const overMap = f.y <= bottom && f.y >= -60 && f.x >= -24 && f.x <= cam.cssW + 24;
    const ghost = cssToWorld(cam, { x: f.x, y: f.y - DRAG_GHOST_OFFSET_Y });
    const others = d.source.type === "MOVE" ? occupied.filter((p) => p.uid !== (d.source as { uid: string }).uid) : occupied;
    const preview = overMap ? previewPlacement(map, d.spec, ghost, others) : null;
    if (preview && d.preview && d.preview.valid && !preview.valid) buzz(5);
    dragRef.current = { ...d, overMap, ghost, preview };
    const valid = preview ? preview.valid : null;
    const adjusted = !!preview?.adjusted;
    setDragUi((prev) => (prev && prev.overMap === overMap && prev.valid === valid && prev.adjusted === adjusted ? prev : { name: d.spec.name, overMap, valid, adjusted }));
  };

  const endDrag = (cancelled: boolean) => {
    const d = dragRef.current;
    dragRef.current = null;
    setDragUi(null);
    setArmed(null);
    if (!d || cancelled || !d.overMap || !d.preview) return;
    const pv = d.preview;
    const t = nowSec();
    if (!pv.valid) {
      fxRef.current.push({ kind: "INVALID", pos: pv.position, t0: t });
      toast.show(INVALID_TEXT[pv.reason ?? "OVERLAP"]);
      buzz([16, 40, 16]);
      return;
    }
    const patch = { position: pv.position, rotation: pv.rotation, mode: pv.mode, spanEnd: pv.spanEnd };
    let uid: string;
    if (d.source.type === "DOCK") {
      const block = placeBlock(d.spec.ref);
      if (block) {
        fxRef.current.push({ kind: "INVALID", pos: pv.position, t0: t });
        toast.show(block);
        buzz([16, 40, 16]);
        return;
      }
      uid = newUid();
      const next: Placement = { uid, ref: d.spec.ref, ...patch };
      if (live) {
        const b = battleRef.current;
        if (!b) return;
        const fail = summon(b, next);
        if (fail) {
          toast.show(SUMMON_FAIL_TEXT[fail]);
          return;
        }
        setBattlePlacements((x) => [...x, next]);
        refreshBattleUi(b);
        completeTask("DOCK");
      } else {
        commit([...placements, next]);
      }
    } else {
      if (!deploying) return;
      uid = d.source.uid;
      commit(placements.map((p) => (p.uid === uid ? { ...p, ...patch } : p)));
    }
    spawnTimesRef.current.set(uid, t);
    if (!live) fxRef.current.push({ kind: "PLACE", pos: visualCenter({ uid, ref: d.spec.ref, ...patch }), t0: t });
    playSfx("PLACE");
    buzz(14);
    if (pv.adjusted) toast.show("겹치지 않게 가장 가까운 빈자리에 배치했습니다");
  };

  /* ---------------- 도크 입력 ---------------- */

  const dockCanPlace = (item: DockItem, quiet = false) => {
    const block = placeBlock(item.ref);
    if (block) {
      if (!quiet) {
        toast.show(block);
        buzz([16, 40, 16]);
      }
      return false;
    }
    return true;
  };

  const tapDockItem = (item: DockItem) => {
    if (armed?.source.type === "DOCK" && armed.spec.key === item.spec.key) {
      setArmed(null);
      return;
    }
    if (!dockCanPlace(item)) return;
    setSelectedUid(null);
    setArmed({ spec: item.spec, source: { type: "DOCK" } });
    tapFeedback();
    buzz(6);
  };

  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearHold = () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = null;
  };
  const holdStartRef = useRef<() => void>(() => {});
  useEffect(() => {
    holdStartRef.current = () => {
      const pr = pressRef.current;
      if (!pr || pr.kind !== "DOCK" || pr.dragging || pr.moved) return;
      if (!dockCanPlace(pr.item, true)) return;
      pr.dragging = true;
      pr.held = true;
      setArmed(null);
      tapFeedback();
      beginDrag(pr.item.spec, { type: "DOCK" }, pr.last.x, pr.last.y);
    };
  });

  const dockPointerDown = (item: DockItem) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!editable || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (showWaves) setShowWaves(false);
    if (deploying && !isTipOff(item.spec.key)) {
      setTipItem(item);
      turnTipOff(item.spec.key);
    } else if (tipItem && tipItem.spec.key !== item.spec.key) {
      setTipItem(null);
    }
    pressRef.current = {
      kind: "DOCK",
      pointerId: e.pointerId,
      item,
      start: { x: e.clientX, y: e.clientY },
      last: { x: e.clientX, y: e.clientY },
      lastX: e.clientX,
      dragging: false,
      moved: false,
      upward: false,
      held: false,
      reachedMap: false,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    clearHold();
    holdTimerRef.current = setTimeout(() => holdStartRef.current(), DOCK_HOLD_MS);
  };

  const dockPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const pr = pressRef.current;
    if (!pr || pr.kind !== "DOCK" || pr.pointerId !== e.pointerId) return;
    pr.last = { x: e.clientX, y: e.clientY };
    if (!pr.dragging) {
      const k = screenScale();
      const dx = (e.clientX - pr.start.x) / k;
      const dy = (pr.start.y - e.clientY) / k;
      pr.upward = dy > 2 && dy > Math.abs(dx) * DOCK_DRAG_SLOPE;
      if (dy > DRAG_START_PX && dy > Math.abs(dx) * DOCK_DRAG_SLOPE) {
        clearHold();
        if (!dockCanPlace(pr.item)) {
          pressRef.current = null;
          return;
        }
        pr.dragging = true;
        setArmed(null);
        beginDrag(pr.item.spec, { type: "DOCK" }, e.clientX, e.clientY);
        return;
      }
      if (Math.abs(dx) > DRAG_START_PX || Math.abs(dy) > DRAG_START_PX) {
        pr.moved = true;
        clearHold();
      }
      if (e.pointerType === "mouse" && pr.moved && dockScrollRef.current) dockScrollRef.current.scrollLeft -= e.clientX - pr.lastX;
      pr.lastX = e.clientX;
      return;
    }
    updateDrag(e.clientX, e.clientY);
    if (dragRef.current?.overMap) pr.reachedMap = true;
  };

  const dockPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const pr = pressRef.current;
    if (!pr || pr.kind !== "DOCK" || pr.pointerId !== e.pointerId) return;
    pressRef.current = null;
    clearHold();
    if (pr.dragging) {
      const heldTap = pr.held && !pr.reachedMap;
      endDrag(!pr.reachedMap);
      if (heldTap) tapDockItem(pr.item);
      return;
    }
    if (pr.moved) return;
    tapDockItem(pr.item);
  };

  const dockPointerCancel = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const pr = pressRef.current;
    if (!pr || pr.pointerId !== e.pointerId) return;
    pressRef.current = null;
    clearHold();
    if (pr.kind === "DOCK" && pr.dragging) endDrag(true);
  };

  useEffect(() => {
    const onTouchMove = (e: TouchEvent) => {
      const pr = pressRef.current;
      const hold = dragRef.current !== null || (pr?.kind === "DOCK" && (pr.upward || pr.dragging));
      if (hold && e.cancelable) e.preventDefault();
    };
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      document.removeEventListener("touchmove", onTouchMove);
      clearHold();
    };
  }, []);

  /* ---------------- 캔버스 입력 ---------------- */

  const pointersRef = useRef(new Map<number, Vec2>());
  const pinchRef = useRef<{ dist: number; zoom: number; world: Vec2 } | null>(null);

  const pinchState = () => {
    const pts = [...pointersRef.current.values()];
    const a = toCss(pts[0].x, pts[0].y);
    const b = toCss(pts[1].x, pts[1].y);
    return { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };

  const zoomBy = (factor: number, anchorCss?: Vec2) => {
    const c = camRef.current;
    if (!c) return;
    applyCam(zoomAround(c, c.zoom * factor, anchorCss ?? { x: c.cssW / 2, y: c.cssH / 2 }));
  };

  const canvasWheel = (e: ReactWheelEvent<HTMLCanvasElement>) => {
    if (dragRef.current) return;
    zoomBy(Math.exp(-e.deltaY * 0.0015), toCss(e.clientX, e.clientY));
  };

  const canvasPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!cam || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      if (dragRef.current) endDrag(true);
      pressRef.current = null;
      const { dist, mid } = pinchState();
      const c = camRef.current ?? cam;
      pinchRef.current = { dist, zoom: c.zoom, world: cssToWorld(c, mid) };
      return;
    }
    if (pointersRef.current.size > 2) return;
    if (aiming && live) {
      const b = battleRef.current;
      const w = cssToWorld(cam, toCss(e.clientX, e.clientY));
      if (!b) return;
      const fail = castSkill(b, aiming, w);
      if (fail) {
        toast.show(CAST_FAIL_TEXT[fail]);
        if (fail !== "NO_TARGET") setAiming(null);
        return;
      }
      aimPosRef.current = null;
      setAiming(null);
      setEco(ecoOf(b));
      buzz(25);
      completeTask("SKILL");
      return;
    }
    if (!editable) {
      pressRef.current = { kind: "CANVAS", pointerId: e.pointerId, hitUid: null, start: { x: e.clientX, y: e.clientY }, dragging: false };
      return;
    }
    if (armed) {
      if (armed.source.type === "DOCK") {
        const block = placeBlock(armed.spec.ref);
        if (block) {
          toast.show(block);
          setArmed(null);
          return;
        }
      }
      pressRef.current = { kind: "CANVAS_ARMED", pointerId: e.pointerId };
      beginDrag(armed.spec, armed.source, e.clientX, e.clientY);
      return;
    }
    const w = cssToWorld(cam, toCss(e.clientX, e.clientY));
    const hit = hitTest(editPlacements, w, 24 / cam.scale, 10 / cam.scale);
    pressRef.current = { kind: "CANVAS", pointerId: e.pointerId, hitUid: hit?.uid ?? null, start: { x: e.clientX, y: e.clientY }, dragging: false };
  };

  const canvasPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (aiming && cam) aimPosRef.current = cssToWorld(cam, toCss(e.clientX, e.clientY));
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pinch = pinchRef.current;
    if (pinch && pointersRef.current.size >= 2) {
      const c = camRef.current;
      if (!c) return;
      const { dist, mid } = pinchState();
      applyCam(zoomAround(c, pinch.zoom * (dist / pinch.dist), mid, pinch.world));
      return;
    }
    const pr = pressRef.current;
    if (!pr || pr.pointerId !== e.pointerId) return;
    if (pr.kind === "CANVAS" && !pr.hitUid && !pr.dragging) {
      const k = screenScale();
      if (!pr.panning && Math.hypot(e.clientX - pr.start.x, e.clientY - pr.start.y) / k > DRAG_START_PX) {
        pr.panning = true;
        pr.last = { x: e.clientX, y: e.clientY };
      }
      if (pr.panning && pr.last) {
        const c = camRef.current;
        if (c && c.zoom > MIN_ZOOM + 1e-3) {
          applyCam(makeCamera(c.cssW, c.cssH, c.pxRatio, { zoom: c.zoom, cx: c.cx - (e.clientX - pr.last.x) / k / c.scale, cy: c.cy - (e.clientY - pr.last.y) / k / c.scale }));
        }
        pr.last = { x: e.clientX, y: e.clientY };
      }
      return;
    }
    if (pr.kind === "CANVAS" && !pr.dragging && pr.hitUid) {
      // 전투 중에는 이동 불가 (탭 → 회수만)
      if (!deploying) return;
      const k = screenScale();
      if (Math.hypot(e.clientX - pr.start.x, e.clientY - pr.start.y) / k > DRAG_START_PX) {
        const target = placements.find((p) => p.uid === pr.hitUid);
        if (target) {
          pr.dragging = true;
          beginDrag(specOf(target.ref), { type: "MOVE", uid: target.uid }, e.clientX, e.clientY);
        }
      }
      return;
    }
    if (pr.kind === "CANVAS_ARMED" || (pr.kind === "CANVAS" && pr.dragging)) updateDrag(e.clientX, e.clientY);
  };

  const releasePointer = (id: number) => {
    pointersRef.current.delete(id);
    if (pointersRef.current.size < 2) pinchRef.current = null;
  };

  /** 빈 바닥 탭 → 군주 이동 */
  const moveLord = (clientX: number, clientY: number) => {
    const b = battleRef.current;
    if (!b || !cam || !b.lord) return;
    if (!features.LORD_MOVE) return lockedNotice("LORD_MOVE");
    const w = cssToWorld(cam, toCss(clientX, clientY));
    if (!commandLord(b, w)) return;
    fxRef.current.push({ kind: "PLACE", pos: b.lord.rally, t0: nowSec() });
    playSfx("CLICK");
    buzz(8);
    completeTask("MAP");
  };

  const canvasPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    releasePointer(e.pointerId);
    const pr = pressRef.current;
    if (!pr || pr.pointerId !== e.pointerId) return;
    pressRef.current = null;
    if (pr.kind === "CANVAS_ARMED" || (pr.kind === "CANVAS" && pr.dragging)) {
      endDrag(false);
      return;
    }
    if (pr.kind !== "CANVAS" || pr.panning || !editable) return;
    if (pr.hitUid) {
      setSelectedUid(pr.hitUid !== selectedUid ? pr.hitUid : null);
      return;
    }
    if (selectedUid) {
      setSelectedUid(null);
      return;
    }
    if (live) moveLord(e.clientX, e.clientY);
  };

  const canvasPointerCancel = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    releasePointer(e.pointerId);
    const pr = pressRef.current;
    if (!pr || pr.pointerId !== e.pointerId) return;
    pressRef.current = null;
    if (dragRef.current) endDrag(true);
  };

  /* ---------------- 액션 ---------------- */

  const selected = editPlacements.find((p) => p.uid === selectedUid) ?? null;

  const recall = (uid: string) => {
    const p = editPlacements.find((x) => x.uid === uid);
    if (!p) return;
    fxRef.current.push({ kind: "RECALL", pos: visualCenter(p), t0: nowSec() });
    if (live) {
      const b = battleRef.current;
      if (!b) return;
      const refund = recallUnit(b, uid);
      if (refund === null) return;
      refreshBattleUi(b);
    } else {
      commit(placements.filter((x) => x.uid !== uid));
    }
    setSelectedUid(null);
    playSfx("RECALL");
    buzz(10);
  };

  /** 매복 함정 발동 지연 순환 (즉시 → 1초 → …) */
  const cycleDelay = (uid: string) => {
    const p = editPlacements.find((x) => x.uid === uid);
    if (!p || !delayOptions(p.ref)) return;
    const d = nextDelay(p.ref, p.delay);
    if (live) {
      const b = battleRef.current;
      if (!b || !setTrapDelay(b, uid, d)) return;
      setBattlePlacements((x) => x.map((e) => (e.uid === uid ? { ...e, delay: d } : e)));
    } else {
      commit(placements.map((x) => (x.uid === uid ? { ...x, delay: d } : x)));
    }
    playSfx("CLICK");
    buzz(6);
  };

  /** 군주 스킬 버튼 */
  const castFrom = (id: SkillId) => {
    const b = battleRef.current;
    if (!b || endedRef.current) return;
    if (!features.SKILLS) return lockedNotice("SKILLS");
    if (aiming === id) {
      setAiming(null);
      return;
    }
    const slot = lordSkill(b, id);
    if (!slot) return;
    if (slot.remaining > 0) return toast.show(`${SKILLS[id].name} 재사용까지 ${Math.ceil(shownSec(slot.remaining))}초`);
    const lu = lordUnit(b);
    if (!lu) return toast.show(CAST_FAIL_TEXT.LORD_DOWN);
    if (SKILLS[id].selfCast) {
      const fail = castSkill(b, id, lu.pos);
      if (fail) return toast.show(CAST_FAIL_TEXT[fail]);
      setEco(ecoOf(b));
      buzz(25);
      completeTask("SKILL");
      return;
    }
    aimPosRef.current = null;
    setSelectedUid(null);
    setArmed(null);
    setAiming(id);
    buzz(10);
  };

  /** [다음 웨이브] 조기 호출 */
  const callWave = () => {
    const b = battleRef.current;
    if (!b || endedRef.current) return;
    if (!features.EARLY_CALL) return lockedNotice("EARLY_CALL");
    const bonus = callNextWave(b);
    if (bonus === null) return toast.show("현재 웨이브가 모두 나온 뒤에 부를 수 있습니다");
    toast.show(bonus >= 1 ? `웨이브 조기 호출 — 보너스 마력 +${Math.floor(bonus)}` : "다음 웨이브 호출");
    setHud(hudOf(b));
    setEco(ecoOf(b));
    completeTask("CALL");
    playSfx("BATTLE_START");
    buzz(20);
  };

  /** 배치 초기화 */
  const [confirmRecallAll, setConfirmRecallAll] = useState(false);
  const recallAll = () => {
    if (!placements.length) return;
    const t = nowSec();
    for (const p of placements) fxRef.current.push({ kind: "RECALL", pos: visualCenter(p), t0: t });
    toast.show(`배치 초기화 — ${placements.length}기 회수`);
    commit([]);
    setSelectedUid(null);
    setArmed(null);
    setConfirmRecallAll(false);
    playSfx("RECALL");
    buzz([10, 30, 10]);
  };

  /** 배치 도움말 */
  const [tipItem, setTipItem] = useState<DockItem | null>(null);

  useEffect(() => {
    if (mode !== "DEPLOY" || placements.length === 0) return;
    toast.show(`직전 배치 ${placements.length}기 유지 · 왼쪽 위 [배치 초기화]로 비우기`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const armMove = (uid: string) => {
    const p = placements.find((x) => x.uid === uid);
    if (!p) return;
    setSelectedUid(null);
    setArmed({ spec: specOf(p.ref), source: { type: "MOVE", uid } });
  };

  const startBattle = () => {
    saveDeployment(stage.key, placements.map(toPlacedEntity).filter((e) => e !== null));
    const st = useGameStore.getState();
    dragRef.current = null;
    pressRef.current = null;
    setDragUi(null);
    setArmed(null);
    setSelectedUid(null);
    setTipItem(null);
    endedRef.current = false;
    const lordLv = st.lordLevels[st.deck.lord];
    const b = createBattle({
      map,
      stage,
      placements,
      unitLevels: st.unitLevels,
      unitBranches: st.unitBranches,
      trapLevels: st.trapLevels,
      lord: lordLv !== undefined ? { id: st.deck.lord, level: lordLv } : undefined,
      relics: st.equippedRelics,
      screenFx: st.settings.screenFx,
    });
    battleRef.current = b;
    setBattlePlacements(placements);
    refreshBattleUi(b);
    setAiming(null);
    setWarn(null);
    setTraitBanner(null);
    setShowWaves(false);
    setHud(hudOf(b));
    setPaused(false);
    setConfirmQuit(false);
    setEndBanner(null);
    resetGuides();
    setWaveBanner(null);
    if (!changeScene("BATTLE")) battleRef.current = null;
    else playSfx("BATTLE_START");
    buzz(20);
  };

  /* ---------------- 전투 루프 / 종료 ---------------- */

  useLayoutEffect(() => {
    loopCtl.current.speed = battleSpeed * (aiming ? SKILL_AIM_TIME_SCALE : 1);
    // 가이드 카드가 떠 있거나 행동 가이드를 기다리는 동안 시간 정지 (SPEC §2.4)
    loopCtl.current.paused = paused || confirmQuit || overlay !== null || guide !== null || task !== null;
  });

  const finishBattle = useCallback((outcome: BattleOutcome) => {
    const store = useGameStore.getState();
    const b = battleRef.current;
    if (b) {
      const mvp = damageMvp(b);
      const totalDamage = Object.values(b.records).reduce((sum, r) => sum + r.dealt, 0);
      store.recordBattleSummary({
        kills: b.kills,
        totalEnemies: b.waveTotals.reduce((x, y) => x + y, 0),
        leaks: b.leaks,
        coreHp: b.coreHp,
        coreMaxHp: b.coreMaxHp,
        durationSec: b.time,
        totalDamage,
        mvp: mvp ? { ref: mvp.ref, name: mvp.name, dealt: mvp.dealt, kills: mvp.kills } : null,
      });
      store.finishStage(outcome === "VICTORY", battleStats(b), waveClearRatio(b));
    }
    store.changeScene("RESULT");
  }, []);

  /** 재도전: 같은 인스턴스로 DEPLOY 복귀 → 직전 사전 배치 그대로 */
  const retry = () => {
    if (endTimerRef.current) clearTimeout(endTimerRef.current);
    battleRef.current = null;
    endedRef.current = false;
    setBattlePlacements([]);
    setAliveUids(new Set());
    setEco(null);
    setEndBanner(null);
    setHud(null);
    setPaused(false);
    setConfirmQuit(false);
    setAiming(null);
    resetGuides();
    useGameStore.getState().changeScene("DEPLOY", { instant: true });
  };

  useEffect(() => {
    const battle = battleRef.current;
    if (mode !== "BATTLE" || !battle) return;
    let lastHud: BattleHud | null = null;
    let lastEco: Eco | null = null;
    let lastSlowAt = 0;
    let lastAlive = "";
    const stop = createBattleLoop(battle, {
      getSpeed: () => loopCtl.current.speed,
      isPaused: () => loopCtl.current.paused,
      onFrame: (b) => {
        if (b.sounds.length) {
          for (const c of b.sounds) playSfx(c);
          b.sounds.length = 0;
        }
        if (b.events.length) {
          for (const ev of b.events) {
            if (ev.kind === "WARN") {
              setWarn({ key: performance.now(), title: ev.title, sub: ev.sub, boss: ev.boss });
              buzz(ev.boss ? [40, 60, 40] : 30);
              if (ev.boss || ev.title.startsWith("영웅")) pushGuideRef.current("hero");
            } else if (ev.kind === "CORE_HIT") {
              // 원인 표시: 누가 통과했고 코어가 얼마나 깎였는지
              if (ev.sealed) toast.show(`수호 봉인이 ${ev.name}의 코어 피해를 막았습니다`);
              else {
                toast.show(`${ev.name} 통과 — 코어 -${ev.damage}${ev.hero ? " (영웅)" : ""}`);
                if (useGameStore.getState().settings.screenFx) setCoreFlash((n) => n + 1);
                buzz(50);
                pushGuideRef.current("core-hit");
              }
            } else if (ev.kind === "TRAIT") {
              setTraitBanner({ key: performance.now(), text: ev.text });
              pushGuideRef.current("trait");
            } else if (ev.kind === "WAVE") {
              setWaveBanner({ key: performance.now(), wave: ev.wave, total: b.totalWaves, lineup: waveLineup(b.stage.waves[ev.wave - 1]?.groups ?? []), early: ev.early, bonus: Math.floor(ev.bonus) });
            } else if (ev.kind === "LORD_DOWN") {
              toast.show(`${ALLY_BOSSES[b.lord?.defId ?? "fenrir"].name}이(가) 쓰러졌습니다 — 잠시 뒤 코어 앞에서 부활`);
              buzz([30, 40, 30]);
              pushGuideRef.current("lord-down");
            } else if (ev.kind === "LORD_UP") {
              toast.show("군주 부활!");
            }
          }
          b.events.length = 0;
        }
        // 마력 · 지휘력 · 군주 — 10Hz
        const nowMs = performance.now();
        if (nowMs - lastSlowAt > 100) {
          lastSlowAt = nowMs;
          guideTickRef.current(b);
          const e = ecoOf(b);
          if (!sameEco(lastEco, e)) {
            lastEco = e;
            setEco(e);
          }
          const alive = aliveDeployedUids(b);
          const key = [...alive].sort().join(",");
          if (key !== lastAlive) {
            lastAlive = key;
            setAliveUids(alive);
          }
        }
        const next = hudOf(b);
        if (!sameHud(lastHud, next)) {
          lastHud = next;
          setHud(next);
        }
      },
      onEnd: (outcome) => {
        if (endedRef.current) return;
        endedRef.current = true;
        setEndBanner(outcome);
        setAiming(null);
        setArmed(null);
        setSelectedUid(null);
        if (dragRef.current) {
          dragRef.current = null;
          setDragUi(null);
        }
        playSfx(outcome === "VICTORY" ? "VICTORY" : "DEFEAT");
        endTimerRef.current = setTimeout(() => finishBattle(outcome), END_BANNER_MS);
      },
    });
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, finishBattle]);

  // 탭 전환 / 앱 백그라운드 → 자동 일시정지
  useEffect(() => {
    if (mode !== "BATTLE") return;
    const onVis = () => {
      if (document.hidden && !endedRef.current) setPaused(true);
    };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", onVis);
    };
  }, [mode]);

  // 데스크톱 단축키: Esc 닫기/일시정지 · 1~2 군주 스킬 · Space 다음 웨이브
  const castRef = useRef(castFrom);
  const callRef = useRef(callWave);
  useLayoutEffect(() => {
    castRef.current = castFrom;
    callRef.current = callWave;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (useGameStore.getState().overlay) return;
      if (e.key === "Escape") {
        if (aiming) setAiming(null);
        else if (showWaves) setShowWaves(false);
        else if (armed) setArmed(null);
        else if (selectedUid) setSelectedUid(null);
        else if (mode === "BATTLE" && !endedRef.current) {
          if (confirmQuit) setConfirmQuit(false);
          else setPaused((p) => !p);
        }
        return;
      }
      if (mode !== "BATTLE" || endedRef.current) return;
      const b = battleRef.current;
      if (!b?.lord) return;
      if (e.key === "1" || e.key === "2") castRef.current(b.lord.skills[Number(e.key) - 1]?.id ?? b.lord.skills[0].id);
      else if (e.key === " ") {
        e.preventDefault();
        callRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aiming, showWaves, armed, selectedUid, mode, confirmQuit]);

  useEffect(
    () => () => {
      if (endTimerRef.current) clearTimeout(endTimerRef.current);
    },
    [],
  );

  const quitBattle = () => {
    const battle = battleRef.current;
    if (!battle || endedRef.current) return;
    endedRef.current = true;
    battle.outcome = "DEFEAT";
    setConfirmQuit(false);
    playSfx("DEFEAT");
    finishBattle("DEFEAT");
  };

  const levelOf = (p: Placement): string => {
    if (p.ref.kind === "MONSTER") return `Lv.${unitLevels[p.ref.id] ?? 1}`;
    if (p.ref.kind === "TRAP") return `Lv.${trapLevels[p.ref.id] ?? 1}`;
    return "";
  };

  const dragging = dragUi !== null;

  /* ---------------- 1-1 튜토리얼 ---------------- */

  const [tutorialHidden, setTutorialHidden] = useState(false);
  const tutorialOn = stage.key === TUTORIAL_STAGE_KEY && !tutorialHidden && !isStageCleared({ stageRecords }, stage.difficulty, stage.index);
  const tutorial = useMemo(() => {
    if (!tutorialOn || !deploying) return null;
    const pool = [...placements];
    const spots = TUTORIAL_SPOTS.map((sp) => {
      const spec = specOf(sp.ref);
      const pos = previewPlacement(map, spec, sp.at, []).position;
      const hit = pool.findIndex((p) => refKey(p.ref) === spec.key && Math.hypot(p.position.x - pos.x, p.position.y - pos.y) <= 26);
      if (hit >= 0) pool.splice(hit, 1);
      return { ref: sp.ref, pos, done: hit >= 0 };
    });
    return { spots, total: spots.length, left: spots.filter((x) => !x.done).length };
  }, [tutorialOn, deploying, placements, map]);
  /** 튜토리얼 단계 문구 */
  const tutorialText = !tutorialOn
    ? null
    : deploying
      ? tutorial && tutorial.left > 0
        ? `${TUTORIAL_STEPS[0]} — 점선 위치 (${tutorial.total - tutorial.left}/${tutorial.total})`
        : TUTORIAL_STEPS[1]
      : null; // 전투 중 안내는 가이드 카드가 맡는다 (시간 정지 + 행동 대기)

  /* ---------------- 도크 스크롤 ---------------- */

  const [dockEdge, setDockEdge] = useState({ left: false, right: false });
  const syncDockEdge = useCallback(() => {
    const el = dockScrollRef.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setDockEdge((p) => (p.left === left && p.right === right ? p : { left, right }));
  }, []);
  useEffect(() => {
    syncDockEdge();
  }, [syncDockEdge, items, battling]);

  const lordLevel = lordLevels[lordId] ?? 1;

  /* ---------------- 렌더 ---------------- */

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-abyss">
      {/* ── 상단 38px ── */}
      <header className="relative z-20 h-[38px] shrink-0 border-b border-amber-900/40 bg-gradient-to-b from-black/90 to-black/50">
        <div
          className={cx(
            "absolute inset-0 flex items-center gap-1.5 px-2 transition-[transform,opacity] duration-300 ease-out",
            battling && "pointer-events-none -translate-y-full opacity-0",
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <GameButton className="touch-hit-down h-8 w-9 shrink-0 px-0" aria-label="스테이지 선택" onClick={() => changeScene("STAGE_SELECT")} disabled={!deploying}>
              <ChevronLeft className="size-4" />
            </GameButton>
            <GameButton className="touch-hit-down h-8 shrink-0 px-2 text-[11px]" onClick={() => changeScene("BARRACKS")} disabled={!deploying}>
              <Users className="size-3.5" /> 군단
            </GameButton>
            <GameButton className="touch-hit-down h-8 shrink-0 px-2 text-[11px]" onClick={() => useGameStore.getState().openOverlay("ARMORY")} disabled={!deploying}>
              <Sparkles className="size-3.5" /> 유물
              {equippedRelics.length > 0 ? <span className="font-mono text-[9.5px] text-violet-200">{equippedRelics.length}</span> : null}
            </GameButton>
            <div className="min-w-0 flex-1 truncate text-[14px] font-extrabold tracking-tight text-bone">
              <span className={stage.difficulty === "ADVANCED" ? "text-red-300" : "text-amber-200"}>{stage.label}</span>
              <span className="mx-1 text-ash">·</span>
              {map.name}
            </div>
            {stage.gimmick ? <GimmickChip id={stage.gimmick} full /> : null}
            {stage.isBossStage ? (
              <span className="flex shrink-0 items-center gap-0.5 rounded-md border border-yellow-400/70 bg-yellow-950/70 px-1.5 py-0.5 text-[10px] font-black text-yellow-200">
                <Crown className="size-3" /> 보스전
              </span>
            ) : null}
          </div>
          <span className="shrink-0 rounded border border-sky-500/50 bg-sky-950/60 px-1.5 py-1 font-mono text-[10px] font-bold text-sky-100">
            재생 {shownPerSec(economy.manaPerSec).toFixed(1)}/s · 지휘 {deployCmdCap}
          </span>
          <GameButton className="touch-hit-down h-8 shrink-0 px-2 text-[11px]" onClick={() => setShowWaves(true)} disabled={!deploying}>
            <ListOrdered className="size-3.5" /> 웨이브 {stage.waves.length}
          </GameButton>
        </div>

        <BattleHudBar
          visible={battling}
          hud={hud}
          stageLabel={stage.label}
          advanced={stage.difficulty === "ADVANCED"}
          speed={battleSpeed}
          paused={paused}
          onSpeed={(v) => updateSettings({ battleSpeed: v })}
          onPause={() => setPaused((p) => !p)}
          onQuit={() => setConfirmQuit(true)}
          disabled={endBanner !== null || mode === "RESULT"}
        />
      </header>

      {/* ── 중앙: Canvas ── */}
      <div ref={wrapRef} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          className="absolute top-0 left-0 block touch-none"
          onPointerDown={canvasPointerDown}
          onPointerMove={canvasPointerMove}
          onPointerUp={canvasPointerUp}
          onPointerCancel={canvasPointerCancel}
          onWheel={canvasWheel}
        />

        {cam ? (
          <div className="absolute right-1.5 bottom-1.5 z-10 flex flex-col overflow-hidden rounded-md border border-stone-600/70 bg-black/70 shadow-[0_2px_8px_rgb(0_0_0/0.6)]">
            <button type="button" aria-label="확대" disabled={cam.zoom >= MAX_ZOOM - 1e-3} onClick={() => zoomBy(1.35)} className="touch-hit flex size-9 items-center justify-center text-bone active:bg-stone-800 disabled:opacity-35">
              <ZoomIn className="size-4" />
            </button>
            <button type="button" aria-label="축소" disabled={cam.zoom <= MIN_ZOOM + 1e-3} onClick={() => zoomBy(1 / 1.35)} className="flex size-9 items-center justify-center border-t border-stone-700 text-bone active:bg-stone-800 disabled:opacity-35">
              <ZoomOut className="size-4" />
            </button>
            <button
              type="button"
              aria-label="맵 전체 보기"
              disabled={cam.zoom <= MIN_ZOOM + 1e-3}
              onClick={() => applyCam(makeCamera(cam.cssW, cam.cssH, cam.pxRatio, { zoom: 1 }))}
              className="flex size-9 items-center justify-center border-t border-stone-700 text-bone active:bg-stone-800 disabled:opacity-35"
            >
              <Maximize className="size-4" />
            </button>
            {cam.zoom > MIN_ZOOM + 1e-3 ? <span className="border-t border-stone-700 py-px text-center font-mono text-[9px] font-bold text-amber-200">x{cam.zoom.toFixed(1)}</span> : null}
          </div>
        ) : null}

        {/* 전투: 다음 웨이브 예고 */}
        {live && hud && hud.nextIn !== null && hud.nextIn <= 5 && !aiming ? (
          <div
            key={`wave-${hud.wave}`}
            className="pointer-events-none absolute top-2 left-1/2 z-10 -translate-x-1/2 animate-pop-in rounded-md border border-red-400/60 bg-black/80 px-2.5 py-1 text-[11px] font-black whitespace-nowrap text-red-100"
          >
            웨이브 {hud.wave + 1} 접근 — {hud.nextIn}초
          </div>
        ) : null}

        {/* 군주 마력 샘 */}
        {live && eco?.inWell ? (
          <div className="pointer-events-none absolute top-9 left-1/2 z-10 -translate-x-1/2 rounded-md border border-cyan-300/60 bg-cyan-950/80 px-2 py-0.5 text-[10px] font-black text-cyan-100">
            마력 샘 — 마력 재생 2배
          </div>
        ) : null}

        {coreFlash > 0 && mode === "BATTLE" ? (
          <div key={`core-${coreFlash}`} className="pointer-events-none absolute inset-0 z-[15] animate-core-flash" style={{ boxShadow: "inset 0 0 60px 18px rgb(220 38 38 / 0.75)" }} />
        ) : null}

        {warn && live ? (
          <div
            key={warn.key}
            onAnimationEnd={() => setWarn(null)}
            className={cx(
              "pointer-events-none absolute inset-x-0 top-[34%] z-[16] flex animate-warn-banner flex-col items-center border-y-2 py-1.5",
              warn.boss ? "border-red-500 bg-red-950/85" : "border-amber-400 bg-amber-950/80",
            )}
          >
            <p className={cx("flex items-center gap-1.5 text-[20px] font-black tracking-[0.2em]", warn.boss ? "text-red-100" : "text-amber-100")}>
              <AlertTriangle className="size-5" /> {warn.title} <AlertTriangle className="size-5" />
            </p>
            <p className="text-[10.5px] font-bold text-white/80">{warn.sub}</p>
          </div>
        ) : null}

        {waveBanner && live ? (
          <div
            key={waveBanner.key}
            onAnimationEnd={() => setWaveBanner(null)}
            className="pointer-events-none absolute top-[18%] left-1/2 z-[13] flex -translate-x-1/2 animate-toast flex-col items-center rounded-lg border border-red-400/60 bg-black/80 px-3 py-1 text-center whitespace-nowrap"
            style={{ animationDuration: "2.8s" }}
          >
            <p className="text-[14px] font-black text-red-100">
              웨이브 {waveBanner.wave} / {waveBanner.total} 시작{waveBanner.early ? " · 조기 호출" : ""}
              {waveBanner.bonus > 0 ? <span className="ml-1 text-sky-300">+{waveBanner.bonus} 마력</span> : null}
            </p>
            <p className="text-[10.5px] font-bold text-stone-300">{waveBanner.lineup}</p>
          </div>
        ) : null}

        {traitBanner && live ? (
          <div
            key={traitBanner.key}
            onAnimationEnd={() => setTraitBanner(null)}
            className="pointer-events-none absolute top-10 left-1/2 z-[14] flex animate-toast items-center gap-1 rounded-md border border-violet-400/70 bg-violet-950/90 px-2.5 py-1 text-[11px] font-black whitespace-nowrap text-violet-100"
            style={{ animationDuration: "3.2s" }}
          >
            <Sparkles className="size-3.5 text-violet-300" /> 웨이브 특성 · {traitBanner.text}
          </div>
        ) : null}

        {/* 스킬 조준 */}
        {aiming && live ? (
          <div className="absolute top-2 left-1/2 z-[17] flex -translate-x-1/2 animate-pop-in items-center gap-2 rounded-lg border border-violet-400/70 bg-black/85 py-1 pr-1 pl-2.5 shadow-[0_0_16px_rgb(167_139_250/0.35)]">
            <Crosshair className="size-4 text-violet-300" />
            <p className="text-[11px] font-bold whitespace-nowrap text-violet-100">
              <span className="text-violet-300">{SKILLS[aiming].name}</span> — 맵을 터치해 시전 (시간 느려짐)
            </p>
            <GameButton className="h-8 px-2.5 text-[11px]" onClick={() => setAiming(null)}>
              취소
            </GameButton>
          </div>
        ) : null}

        {showWaves && deploying ? <WavePreviewSheet stage={stage} onClose={() => setShowWaves(false)} /> : null}

        {/* 일시정지 / 포기 확인 */}
        {mode === "BATTLE" && (paused || confirmQuit) && !endBanner ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65">
            <div className="panel-stone w-[230px] animate-pop-in rounded-xl p-3 text-center">
              {confirmQuit ? (
                <>
                  <Flag className="mx-auto size-6 text-red-400" />
                  <p className="mt-1 text-[14px] font-extrabold text-bone">전투를 포기할까요?</p>
                  <p className="mt-1 text-[10.5px] leading-snug text-ash">패배로 처리되며 진행한 웨이브 비율만큼 보상의 절반을 받습니다.</p>
                  <div className="mt-3 flex gap-1.5">
                    <GameButton className="h-9 flex-1 text-[12px]" onClick={() => setConfirmQuit(false)}>
                      계속 싸우기
                    </GameButton>
                    <GameButton variant="danger" className="h-9 flex-1 text-[12px]" onClick={quitBattle}>
                      <Flag className="size-3.5" /> 포기
                    </GameButton>
                  </div>
                </>
              ) : (
                <>
                  <Pause className="mx-auto size-6 text-amber-300" />
                  <p className="mt-1 text-[14px] font-extrabold text-bone">일시정지</p>
                  <div className="mt-3 flex gap-1.5">
                    <GameButton className="h-9 flex-1 text-[12px]" onClick={() => useGameStore.getState().openOverlay("SETTINGS")}>
                      <Settings className="size-3.5" /> 설정
                    </GameButton>
                    <GameButton className="h-9 flex-1 text-[12px]" onClick={retry}>
                      <RotateCcw className="size-3.5" /> 재배치
                    </GameButton>
                  </div>
                  <p className="mt-1 text-[10px] leading-snug text-stone-500">재배치: 보상 없이 배치 화면으로 돌아갑니다</p>
                  <div className="mt-1.5 flex gap-1.5">
                    <GameButton variant="danger" className="h-9 flex-1 text-[12px]" onClick={() => setConfirmQuit(true)}>
                      <Flag className="size-3.5" /> 포기
                    </GameButton>
                    <GameButton variant="primary" className="h-9 flex-1 text-[12px]" onClick={() => setPaused(false)}>
                      <Play className="size-3.5" /> 계속
                    </GameButton>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : null}

        {/* 가이드 카드 (떠 있는 동안 시간 정지) */}
        {guide ? <GuideCard guide={guide} battle={mode === "BATTLE"} onClose={closeGuide} onSkipAll={skipAll} /> : null}

        {/* 행동 가이드: 안내한 행동을 할 때까지 시간 정지 */}
        {task?.action && live && !aiming ? (
          <div className="absolute top-2 left-1/2 z-[18] flex -translate-x-1/2 animate-pop-in items-center gap-2 rounded-lg border-2 border-amber-300/80 bg-black/90 py-1 pr-1 pl-2.5 shadow-[0_0_18px_rgb(251_191_36/0.45)]">
            <Hand className="size-4 shrink-0 animate-pulse text-amber-300" />
            <p className="text-[11.5px] font-black whitespace-nowrap text-amber-100">
              <span className="mr-1 rounded bg-amber-500/25 px-1 text-[9.5px] text-amber-300">시간 정지</span>
              {task.action.hint}
            </p>
            <GameButton className="h-7 shrink-0 px-2 text-[10.5px] whitespace-nowrap text-stone-300" onClick={skipTask}>
              건너뛰기
            </GameButton>
          </div>
        ) : null}
        {task?.action?.target === "MAP" && live ? <div className="pointer-events-none absolute inset-1 z-[4] animate-pulse rounded-lg border-2 border-dashed border-amber-300/70" /> : null}

        {/* 승패 배너 */}
        {endBanner && mode === "BATTLE" ? (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/45">
            <div
              className={cx(
                "flex animate-pop-in flex-col items-center gap-1 rounded-xl border-2 px-7 py-3 shadow-[0_0_40px_rgb(0_0_0/0.8)]",
                endBanner === "VICTORY" ? "border-amber-300 bg-amber-950/90 text-amber-100" : "border-red-500 bg-red-950/90 text-red-100",
              )}
            >
              {endBanner === "VICTORY" ? <Trophy className="size-8 text-amber-300" /> : <Skull className="size-8 text-red-400" />}
              <p className="text-[22px] font-black tracking-tight">{endBanner === "VICTORY" ? "방어 성공" : "코어 함락"}</p>
              <p className="text-[10.5px] font-bold opacity-80">{endBanner === "VICTORY" ? "모든 웨이브를 막아 냈습니다" : "던전 코어가 파괴되었습니다"}</p>
            </div>
          </div>
        ) : null}

        {/* 무장 안내 */}
        {armed && !dragging && !aiming ? (
          <div className="absolute top-2 left-1/2 z-10 flex w-[420px] -translate-x-1/2 animate-pop-in items-center gap-2 rounded-lg border border-amber-400/60 bg-black/85 py-1.5 pr-1.5 pl-2.5 shadow-[0_0_16px_rgb(240_162_58/0.3)]">
            <Move className="size-4 shrink-0 text-amber-300" />
            <p className="min-w-0 flex-1 text-[11px] leading-tight font-bold text-amber-100">
              <span className="text-amber-300">{armed.spec.name}</span> {armed.source.type === "MOVE" ? "— 새 위치를 터치한 채 끌어 놓으세요" : live ? "— 맵을 터치한 채 끌어 소환" : "— 맵을 터치한 채 끌어 배치"}
            </p>
            {armed.source.type === "DOCK" ? (
              <GameButton
                className="h-8 px-2 text-[11px] text-sky-200"
                onClick={() => {
                  const it = items.find((x) => x.spec.key === armed.spec.key);
                  if (it) setTipItem(tipItem?.spec.key === it.spec.key ? null : it);
                }}
              >
                <Lightbulb className="size-3.5" /> 도움말
              </GameButton>
            ) : null}
            <GameButton className="h-8 px-2.5 text-[11px]" onClick={() => setArmed(null)}>
              취소
            </GameButton>
          </div>
        ) : null}

        {dragUi?.overMap ? (
          <div
            className={cx(
              "pointer-events-none absolute top-1.5 right-1.5 z-10 rounded-md border px-1.5 py-0.5 text-[10px] font-black",
              dragUi.valid ? "border-teal-300/60 bg-teal-950/80 text-teal-100" : "border-red-400/70 bg-red-950/80 text-red-100",
            )}
          >
            {dragUi.valid ? (dragUi.adjusted ? "가까운 빈자리에 설치" : "설치 가능") : "설치 불가"}
          </div>
        ) : null}

        {/* 튜토리얼 */}
        {tutorial && cam && !showWaves
          ? tutorial.spots.map((sp, i) =>
              sp.done ? null : <TutorialMarker key={i} spot={sp} cam={cam} highlight={dragUi?.name === specOf(sp.ref).name || armed?.spec.key === specOf(sp.ref).key} />,
            )
          : null}
        {tutorialText && !armed && !dragging && !selected && !aiming && !showWaves && !(live && hud?.nextIn !== null && (hud?.nextIn ?? 99) <= 5) ? (
          <div className="absolute top-2 left-1/2 z-10 flex w-[460px] -translate-x-1/2 animate-pop-in items-center gap-2 rounded-lg border border-sky-400/60 bg-black/85 py-1.5 pr-1.5 pl-2.5 shadow-[0_0_16px_rgb(56_189_248/0.25)]">
            <Lightbulb className="size-4 shrink-0 text-sky-300" />
            <p className="min-w-0 flex-1 text-[10.5px] leading-tight font-bold text-sky-100">
              <span className="text-sky-300">튜토리얼</span> {tutorialText}
            </p>
            <GameButton className="h-8 px-2.5 text-[11px]" onClick={() => setTutorialHidden(true)}>
              숨기기
            </GameButton>
          </div>
        ) : null}

        {deploying && placements.length > 0 && !showWaves ? (
          <button
            type="button"
            onClick={() => {
              setConfirmRecallAll(true);
              buzz(6);
            }}
            style={{ animationIterationCount: 3 }}
            className={cx(
              "absolute top-3.5 left-2 z-10 flex h-8 animate-pulse-glow items-center gap-1 rounded-lg border border-red-400/70 bg-red-950/85 px-2.5 text-[11.5px] font-black text-red-100 shadow-[0_2px_10px_rgb(0_0_0/0.6)] transition-opacity active:scale-95",
              dragUi && "pointer-events-none opacity-0",
            )}
          >
            <RotateCcw className="size-3.5" /> 배치 초기화
          </button>
        ) : null}

        {tipItem && deploying && !showWaves && !selected ? <PlacementTipPanel item={tipItem} dragging={!!dragUi} onClose={() => setTipItem(null)} /> : null}

        {selected && cam && editable ? (
          <EntityPopup
            placement={selected}
            cam={cam}
            level={levelOf(selected)}
            name={selected.ref.kind === "MONSTER" ? monsterDisplayName(selected.ref.id, unitBranches[selected.ref.id]) : specOf(selected.ref).name}
            unitLevel={selected.ref.kind === "MONSTER" ? (unitLevels[selected.ref.id] ?? 1) : 1}
            branch={selected.ref.kind === "MONSTER" ? unitBranches[selected.ref.id] : undefined}
            trapLevel={selected.ref.kind === "TRAP" ? (trapLevels[selected.ref.id] ?? 1) : 1}
            refund={live && selected.ref.kind !== "BOSS" ? Math.floor(summonCost(selected.ref.kind, selected.ref.id).mana * RECALL_REFUND_RATIO) : null}
            onMove={deploying ? () => armMove(selected.uid) : undefined}
            onDelay={delayOptions(selected.ref) ? () => cycleDelay(selected.uid) : undefined}
            onRecall={() => recall(selected.uid)}
            onClose={() => setSelectedUid(null)}
          />
        ) : null}
      </div>

      {/* ── 하단 92px: 마력 · 덱 · 군주 ── */}
      <footer className="relative z-20 flex h-[92px] shrink-0 flex-col border-t border-amber-900/50 bg-gradient-to-t from-black to-[#0f0d12]">
        <div className="flex h-4 shrink-0 items-center justify-between gap-1.5 px-2.5 text-[10px] font-bold">
          <span className={cx("min-w-0 truncate", dragging ? "text-amber-300" : "text-ash")}>
            {dragging
              ? dragUi?.overMap
                ? `${dragUi.name} — 손을 떼면 ${live ? "소환" : "설치"}`
                : "도크로 내려 놓으면 취소"
              : live
                ? features.LORD_MOVE
                  ? "카드를 끌어 소환 · 빈 바닥 탭 → 군주 이동 · 개체 탭 → 회수 (마력 60% 환급)"
                  : "카드를 끌어 소환 · 개체 탭 → 회수 (마력 60% 환급) · 군주는 코어 앞을 지킵니다"
                : mode === "RESULT"
                  ? "전투 종료"
                  : "시작 마력으로 사전 배치 — 나머지는 전투 중 실시간 소환 · 개체 탭 → 이동/회수"}
          </span>
          <span className="shrink-0 font-mono whitespace-nowrap text-stone-500 tabular-nums">{deploying ? `${placements.length}기 배치` : `처치 ${hud?.kills ?? 0}`}</span>
        </div>

        <div className="flex min-h-0 flex-1 gap-1.5 px-1.5 pb-1.5">
          <ManaPanel
            mana={deploying ? deployManaLeft : (eco?.mana ?? 0)}
            ratio={deploying ? deployManaLeft / Math.max(1, economy.startMana) : (eco?.manaRatio ?? 0)}
            cmd={deploying ? deployUse.command : (eco?.cmd ?? 0)}
            cmdCap={deploying ? deployCmdCap : (eco?.cmdCap ?? deployCmdCap)}
            sub={deploying ? `시작 마력 ${economy.startMana}` : `+${(eco?.regen ?? shownPerSec(economy.manaPerSec)).toFixed(1)}/s${eco?.inWell ? " 샘x2" : ""}`}
          />

          <div className="relative flex min-w-0 flex-1">
            <div
              ref={dockScrollRef}
              onScroll={syncDockEdge}
              className={cx(
                "dock-scroll relative flex min-w-0 flex-1 items-stretch gap-1 overflow-x-auto overflow-y-hidden rounded-lg border bg-black/40 p-1 transition-colors",
                dragging && !dragUi?.overMap ? "border-red-500/70 bg-red-950/30" : task?.action?.target === "DOCK" ? "animate-pulse-glow border-amber-300" : "border-stone-800",
              )}
              style={{ touchAction: "pan-x" }}
            >
              {items.length === 0 ? <p className="self-center px-2 text-[10.5px] text-ash">덱이 비어 있습니다 — [군단]에서 편성하세요</p> : null}
              {items.map((item) => (
                <DockCard
                  key={item.spec.key}
                  item={item}
                  affordable={editable && affordable(item)}
                  blockLabel={editable ? blockLabel(item) : null}
                  armed={armed?.source.type === "DOCK" && armed.spec.key === item.spec.key}
                  onPointerDown={dockPointerDown(item)}
                  onPointerMove={dockPointerMove}
                  onPointerUp={dockPointerUp}
                  onPointerCancel={dockPointerCancel}
                />
              ))}
            </div>
            <div aria-hidden className={cx("pointer-events-none absolute inset-y-px left-px w-5 rounded-l-lg bg-gradient-to-r from-black/90 to-transparent transition-opacity", dockEdge.left ? "opacity-100" : "opacity-0")} />
            <div
              aria-hidden
              className={cx(
                "pointer-events-none absolute inset-y-px right-px flex w-7 items-center justify-end rounded-r-lg bg-gradient-to-l from-black/95 to-transparent pr-0.5 transition-opacity",
                dockEdge.right ? "opacity-100" : "opacity-0",
              )}
            >
              <ChevronRight className="size-4 animate-pulse text-amber-300" />
            </div>
          </div>

          {deploying ? (
            <>
              <LordPreview id={lordId} level={lordLevel} features={features} />
              <GameButton variant="primary" className="h-full w-[92px] shrink-0 flex-col gap-0.5 text-[13px] leading-tight" onClick={startBattle}>
                <Swords className="size-5" />
                전투
                <br />
                시작
              </GameButton>
            </>
          ) : (
            <LordPanel
              id={lordId}
              eco={eco}
              aiming={aiming}
              disabled={!live}
              onSkill={castFrom}
              onCall={callWave}
              lastWave={!!hud && hud.activeWave >= hud.totalWaves - 1}
              features={features}
              highlight={task?.action?.target ?? null}
            />
          )}
        </div>
      </footer>

      {mode === "RESULT" ? <ResultOverlay onRetry={retry} /> : null}

      {confirmRecallAll ? (
        <Dialog onClose={() => setConfirmRecallAll(false)}>
          <div className="flex flex-col items-center text-center">
            <RotateCcw className="size-7 text-red-400" />
            <p className="mt-2 text-[15px] font-extrabold text-bone">배치를 초기화할까요?</p>
            <p className="mt-1 text-[12px] leading-snug text-ash">
              배치한 {placements.length}기가 모두 도크로 돌아갑니다.
              <br />
              시작 마력이 전부 돌아옵니다.
            </p>
            <div className="mt-4 flex w-full gap-2">
              <GameButton className="h-10 flex-1 text-sm" onClick={() => setConfirmRecallAll(false)}>
                취소
              </GameButton>
              <GameButton
                variant="danger"
                className="h-10 flex-1 text-sm"
                onClick={() => {
                  setConfirmRecallAll(false);
                  recallAll();
                }}
              >
                <RotateCcw className="size-3.5" /> 초기화
              </GameButton>
            </div>
          </div>
        </Dialog>
      ) : null}

      {toast.node}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 마력 · 군주                                                          */
/* ------------------------------------------------------------------ */

function ManaPanel({ mana, ratio, cmd, cmdCap, sub }: { mana: number; ratio: number; cmd: number; cmdCap: number; sub: string }) {
  const full = cmd >= cmdCap;
  return (
    <div className="flex w-[84px] shrink-0 flex-col justify-center gap-1 rounded-lg border border-sky-700/60 bg-gradient-to-b from-sky-950/70 to-black/70 px-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-[9.5px] font-black text-sky-300">마력</span>
        <span className="font-mono text-[20px] leading-none font-black text-sky-50 tabular-nums [text-shadow:0_0_8px_rgb(56_189_248/0.7)]">{mana}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full border border-sky-800/70 bg-black/80">
        <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-[width] duration-100" style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%` }} />
      </div>
      <p className="truncate text-center font-mono text-[9px] font-bold text-sky-200/80">{sub}</p>
      <div className={cx("flex items-center justify-between rounded border px-1 text-[9.5px] font-black", full ? "border-red-500/70 bg-red-950/60 text-red-200" : "border-stone-700 bg-black/50 text-stone-200")}>
        <span>지휘</span>
        <span className="font-mono tabular-nums">
          {cmd}/{cmdCap}
        </span>
      </div>
    </div>
  );
}

function LordPreview({ id, level, features }: { id: AllyBossId; level: number; features: Record<BattleFeature, boolean> }) {
  const d = ALLY_BOSSES[id];
  return (
    <div className="flex w-[118px] shrink-0 flex-col justify-center gap-0.5 rounded-lg border border-yellow-600/60 bg-gradient-to-b from-yellow-950/60 to-black/70 px-1.5">
      <div className="flex items-center gap-1">
        <Token icon={ALLY_BOSS_ICON[id]} tone="boss" size="xs" />
        <span className="truncate text-[11px] font-black text-yellow-100">{d.name}</span>
        <span className="ml-auto font-mono text-[9.5px] text-yellow-300">Lv.{level}</span>
      </div>
      {features.SKILLS ? (
        d.skills.map((k) => (
          <p key={k.id} className="truncate text-[9.5px] font-bold text-violet-200">
            ✦ {SKILLS[k.id].name} <span className="font-mono text-violet-400">{Math.round(shownSec(k.cooldownSec))}s</span>
          </p>
        ))
      ) : (
        <p className="flex items-center gap-0.5 truncate text-[9.5px] font-bold text-stone-500">
          <Lock className="size-2.5" /> 스킬 {featureLockLabel("SKILLS")}
        </p>
      )}
      <p className="truncate text-[9px] leading-tight text-stone-400">{features.LORD_MOVE ? "전투 중 빈 바닥 탭 → 이동" : `코어 앞 자동 방어`}</p>
      {!features.LORD_MOVE ? (
        <p className="flex items-center gap-0.5 truncate text-[9px] leading-tight font-bold text-stone-500">
          <Lock className="size-2.5" /> 이동 지휘 {featureLockLabel("LORD_MOVE")}
        </p>
      ) : null}
    </div>
  );
}

function LordPanel({
  id,
  eco,
  aiming,
  disabled,
  onSkill,
  onCall,
  lastWave,
  features,
  highlight,
}: {
  id: AllyBossId;
  eco: Eco | null;
  aiming: SkillId | null;
  disabled: boolean;
  onSkill: (id: SkillId) => void;
  onCall: () => void;
  lastWave: boolean;
  features: Record<BattleFeature, boolean>;
  /** 행동 가이드가 강조하는 대상 */
  highlight: GuideTarget | null;
}) {
  const d = ALLY_BOSSES[id];
  const skills = eco?.skills.length ? eco.skills : d.skills.map((k) => ({ id: k.id, remaining: Math.round(shownSec(k.cooldownSec)), cooldown: shownSec(k.cooldownSec) }));
  const skillsLocked = !features.SKILLS;
  const callLocked = !features.EARLY_CALL;
  return (
    <div className="relative flex shrink-0 items-stretch gap-1 pr-10">
      {skills.map((k) => {
        const def = SKILLS[k.id];
        const ready = k.remaining <= 0 && !eco?.lordDown && !skillsLocked;
        const pct = k.cooldown > 0 ? Math.min(1, k.remaining / k.cooldown) : 0;
        if (skillsLocked)
          return (
            <button key={k.id} type="button" disabled={disabled} onClick={() => onSkill(k.id)} className="relative flex w-[62px] flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-dashed border-stone-700 bg-black/50 text-center text-stone-500">
              <Lock className="size-4" />
              <span className="text-[10px] leading-none font-black">{def.name}</span>
              <span className="font-mono text-[9px] leading-none font-bold">{featureLockLabel("SKILLS")}</span>
            </button>
          );
        return (
          <button
            key={k.id}
            type="button"
            disabled={disabled}
            onClick={() => onSkill(k.id)}
            className={cx(
              "relative flex w-[62px] flex-col items-center justify-center gap-0.5 overflow-hidden rounded-lg border-2 text-center transition-transform active:scale-95",
              highlight === "SKILL" && ready && "ring-2 ring-amber-300 ring-offset-1 ring-offset-black",
              aiming === k.id
                ? "border-violet-300 bg-violet-800/70 text-white shadow-[0_0_14px_rgb(167_139_250/0.7)]"
                : ready
                  ? "animate-pulse-glow border-violet-400 bg-violet-950/80 text-violet-50"
                  : "border-stone-700 bg-black/60 text-stone-300",
            )}
          >
            {!ready ? <span className="absolute inset-x-0 bottom-0 bg-black/55" style={{ height: `${pct * 100}%` }} /> : null}
            <Sparkles className={cx("relative size-5", ready ? "text-violet-300" : "text-stone-500")} />
            <span className="relative text-[10.5px] leading-none font-black">{def.name}</span>
            <span className="relative font-mono text-[9.5px] leading-none font-bold">
              {eco?.lordDown ? (
                "군주 부활 대기"
              ) : k.remaining > 0 ? (
                <span className="flex items-center gap-0.5">
                  <Timer className="size-2.5" />
                  {k.remaining}s
                </span>
              ) : def.selfCast ? (
                "즉시 발동"
              ) : (
                "준비 완료"
              )}
            </span>
          </button>
        );
      })}
      {callLocked ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onCall}
          className="flex w-[76px] flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-dashed border-stone-700 bg-black/50 text-center text-stone-500"
        >
          <Lock className="size-4" />
          <span className="text-[10px] leading-none font-black">다음 웨이브</span>
          <span className="font-mono text-[9px] leading-none font-bold">{featureLockLabel("EARLY_CALL")}</span>
        </button>
      ) : (
        <button
          type="button"
          disabled={disabled || !eco?.canCall}
          onClick={onCall}
          className={cx(
            "flex w-[76px] flex-col items-center justify-center gap-0.5 rounded-lg border-2 text-center transition-transform active:scale-95",
            eco?.canCall && !disabled ? "border-amber-400 bg-gradient-to-b from-amber-700/70 to-amber-950/80 text-amber-50" : "border-stone-800 bg-black/50 text-stone-500",
            highlight === "CALL" && eco?.canCall && "animate-pulse-glow ring-2 ring-amber-300 ring-offset-1 ring-offset-black",
          )}
        >
          <FastForward className="size-5" />
          <span className="text-[10.5px] leading-none font-black">{lastWave ? "마지막 웨이브" : "다음 웨이브"}</span>
          <span className="font-mono text-[9.5px] leading-none font-bold">
            {eco?.canCall ? (eco.bonus > 0 ? `+${eco.bonus} 마력` : "호출") : lastWave ? "—" : "출현 중"}
          </span>
        </button>
      )}
      {eco?.lordDown && eco.respawnIn !== null ? (
        <span className="absolute right-1 bottom-1 rounded bg-red-950/90 px-1 font-mono text-[9px] font-black text-red-200">부활 {eco.respawnIn}s</span>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 배치 도움말                                                          */
/* ------------------------------------------------------------------ */

function tipOf(ref: PlaceableRef): PlacementTip {
  if (ref.kind === "TRAP") return TRAP_TIPS[ref.id];
  if (ref.kind === "MONSTER") return MONSTER_TIPS[ref.id];
  return BOSS_TIPS[ref.id];
}

function PlacementTipPanel({ item, dragging, onClose }: { item: DockItem; dragging: boolean; onClose: () => void }) {
  const tip = tipOf(item.ref);
  const tone = item.ref.kind === "TRAP" ? "trap" : item.ref.kind === "BOSS" ? "boss" : undefined;
  return (
    <div
      className={cx(
        "absolute bottom-1.5 left-1.5 z-10 w-[372px] animate-pop-in rounded-lg border border-sky-400/60 bg-black/90 px-2 py-1.5 shadow-[0_0_16px_rgb(56_189_248/0.25)] transition-opacity",
        // 끌어 놓는 동안에는 맵을 가리지 않도록 흐리게 + 터치 통과
        // (pop-in 애니메이션의 fill 이 opacity 를 덮어쓰므로 끌어 놓는 동안엔 애니메이션 해제)
        dragging && "pointer-events-none animate-none opacity-25",
      )}
    >
      <div className="flex items-center gap-1.5">
        <Token icon={iconOf(item.ref)} tone={tone} size="xs" />
        <span className="text-[12.5px] font-black text-bone">{item.spec.name}</span>
        <span className="rounded border border-stone-600 bg-stone-900 px-1 text-[9.5px] font-bold text-stone-300">{GROUP_LABEL[item.spec.group]}</span>
        <span className="rounded border border-stone-600 bg-stone-900 px-1 text-[9.5px] font-bold text-stone-300">{ZONE_LABEL[item.spec.zone]} 배치</span>
        <Lightbulb className="size-3 shrink-0 text-sky-300" aria-label="배치 도움말" />
        <GameButton variant="primary" className="ml-auto h-6 w-14 shrink-0 text-[11px]" onClick={onClose}>
          확인
        </GameButton>
      </div>
      <p className="mt-0.5 text-[10.5px] leading-snug text-bone">{tip.role}</p>
      <p className="mt-0.5 flex gap-1 text-[10.5px] leading-snug text-amber-100">
        <MapPin className="mt-px size-3 shrink-0 text-amber-300" />
        <span>
          <b className="text-amber-300">추천 위치</b> {tip.where}
        </span>
      </p>
      {tip.note ? <p className="mt-0.5 text-[10px] leading-snug text-stone-400">※ {tip.note}</p> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 전투 HUD                                                             */
/* ------------------------------------------------------------------ */

function BattleHudBar({
  visible,
  hud,
  stageLabel,
  advanced,
  speed,
  paused,
  onSpeed,
  onPause,
  onQuit,
  disabled,
}: {
  visible: boolean;
  hud: BattleHud | null;
  stageLabel: string;
  advanced: boolean;
  speed: BattleSpeed;
  paused: boolean;
  onSpeed: (v: BattleSpeed) => void;
  onPause: () => void;
  onQuit: () => void;
  disabled: boolean;
}) {
  const ratio = hud ? hud.coreHp / hud.coreMax : 1;
  const wave = hud ? Math.max(1, hud.wave) : 1;
  return (
    <div
      className={cx(
        "absolute inset-0 flex items-center gap-2 px-2 transition-[transform,opacity] duration-300 ease-out",
        visible ? "translate-y-0 opacity-100 delay-150" : "pointer-events-none -translate-y-full opacity-0",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <div className="flex shrink-0 items-baseline gap-1 rounded-md border border-red-500/50 bg-red-950/70 px-1.5 py-0.5">
          <span className="text-[9.5px] font-black text-red-300">WAVE</span>
          <span className="font-mono text-[13px] leading-none font-black text-red-50 tabular-nums">
            {wave}
            <span className="text-[10px] text-red-300">/{hud?.totalWaves ?? "-"}</span>
          </span>
        </div>
        <span className={cx("min-w-0 shrink-0 truncate text-[11px] font-extrabold", advanced ? "text-red-300" : "text-amber-200")}>{stageLabel}</span>
        {/* 다음 웨이브까지 · 남은 적 — 지금 무슨 일이 일어나는지 항상 보이게 */}
        <span className="flex shrink-0 items-center gap-0.5 rounded-md border border-stone-600/70 bg-black/60 px-1.5 py-0.5 font-mono text-[10px] font-bold text-stone-200 tabular-nums">
          <Timer className="size-3 text-amber-300" />
          {hud?.nextIn != null ? `다음 ${hud.nextIn}s` : "마지막"}
          <span className="mx-0.5 text-stone-600">|</span>
          <Skull className="size-3 text-red-300" />
          {hud?.remaining ?? 0}
        </span>
        <CoreBar ratio={ratio} hud={hud} />
        <div className="flex shrink-0 rounded-md border border-stone-600/70">
          {SPEEDS.map((v) => (
            <button
              key={v}
              type="button"
              disabled={disabled}
              aria-label={`${v}배속`}
              aria-pressed={v === speed}
              // 터치 즉시 반영 (손가락이 살짝 움직여 click 이 취소돼도 동작)
              onPointerDown={() => onSpeed(v)}
              onClick={() => onSpeed(v)}
              className={cx(
                "touch-hit-y touch-hit-down h-8 w-11 font-mono first:rounded-l-[5px] last:rounded-r-[5px] text-[12px] font-black",
                v === speed ? "bg-amber-500 text-amber-950" : "bg-stone-900 text-stone-300 active:bg-stone-800",
              )}
            >
              {v}x
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-label={paused ? "계속" : "일시정지"}
          disabled={disabled}
          onClick={onPause}
          className={cx(
            "touch-hit-y touch-hit-down flex h-8 w-10 shrink-0 items-center justify-center rounded-md border",
            paused ? "border-amber-300 bg-amber-500 text-amber-950" : "border-stone-600/70 bg-stone-900 text-bone active:bg-stone-800",
          )}
        >
          {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
        </button>
        <button
          type="button"
          aria-label="포기"
          disabled={disabled}
          onClick={onQuit}
          // 일시정지와 떨어뜨려 잘못 누르지 않게 (구분선 + 간격)
          className="touch-hit-y touch-hit-down ml-2.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-red-500/60 bg-red-950/80 text-red-200 before:absolute before:top-1 before:bottom-1 before:-left-[7px] before:w-px before:bg-stone-600/70 active:bg-red-900"
        >
          <Flag className="size-3.5" />
        </button>
      </div>
    </div>
  );
}

function CoreBar({ ratio, hud }: { ratio: number; hud: BattleHud | null }) {
  return (
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <Gem className="size-3.5 shrink-0 text-violet-300" />
        <div className="relative h-3 min-w-0 flex-1 overflow-hidden rounded-full border border-violet-400/50 bg-black/70">
          <div
            className={cx(
              "absolute inset-y-0 left-0 transition-[width] duration-200",
              ratio > 0.5 ? "bg-gradient-to-r from-violet-600 to-fuchsia-400" : ratio > 0.25 ? "bg-gradient-to-r from-amber-600 to-orange-400" : "bg-gradient-to-r from-red-700 to-red-400",
            )}
            style={{ width: `${Math.max(0, ratio) * 100}%` }}
          />
          <span className="absolute inset-0 flex items-center justify-center text-[9px] font-black text-white [text-shadow:0_1px_2px_rgb(0_0_0)]">
            던전 코어 {hud?.coreHp ?? "-"} / {hud?.coreMax ?? "-"}
          </span>
        </div>
      </div>
  );
}

/* ------------------------------------------------------------------ */
/* 도크 카드                                                            */
/* ------------------------------------------------------------------ */

function iconOf(ref: PlaceableRef) {
  if (ref.kind === "MONSTER") return MONSTER_ICON[ref.id];
  if (ref.kind === "TRAP") return TRAP_ICON[ref.id];
  return ALLY_BOSS_ICON[ref.id];
}

function DockCard({
  item,
  affordable,
  blockLabel,
  armed,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: {
  item: DockItem;
  /** 지금 마력 · 지휘력으로 놓을 수 있음 */
  affordable: boolean;
  /** 못 놓는 이유 (`3초 뒤` · `지휘 가득` · `마력 부족`) */
  blockLabel: string | null;
  armed: boolean;
  onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: (e: ReactPointerEvent<HTMLButtonElement>) => void;
}) {
  const { spec, ref } = item;
  const Icon = iconOf(ref);
  const trap = spec.group === "trap";
  const tier = spec.group === "trap" || spec.group === "boss" ? undefined : spec.group;
  return (
    <button
      type="button"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onContextMenu={(e) => e.preventDefault()}
      data-raw-pointer
      style={{ touchAction: "pan-x" }}
      className={cx(
        "relative flex w-[62px] shrink-0 flex-col items-center justify-between rounded-lg border px-0.5 pt-1 pb-0.5 transition-[transform,translate,scale,opacity,filter] duration-100 active:scale-[0.92] active:border-amber-300/80 active:brightness-125",
        trap ? "border-orange-800/80 bg-gradient-to-b from-orange-950/70 to-stone-950" : "border-stone-700/80 bg-gradient-to-b from-stone-800/80 to-stone-950",
        armed && "-translate-y-1 border-amber-300 shadow-[0_0_14px_rgb(251_191_36/0.6)]",
        !affordable && "opacity-60 grayscale",
      )}
    >
      {!affordable && blockLabel ? (
        <span
          className={cx(
            "absolute inset-x-0.5 top-[26px] z-20 rounded px-0.5 py-px text-center text-[9px] leading-tight font-black whitespace-nowrap",
            blockLabel === "지휘 가득" ? "bg-red-950/95 text-red-200" : "bg-sky-950/95 text-sky-200",
          )}
        >
          {blockLabel}
        </span>
      ) : null}
      <span
        className={cx(
          "absolute -top-px -left-px z-10 flex h-[18px] min-w-[18px] items-center justify-center rounded-tl-lg rounded-br-lg border border-black px-1 font-mono text-[11px] leading-none font-black",
          affordable ? "bg-sky-500 text-white" : "bg-stone-700 text-stone-300",
        )}
      >
        {item.cost.mana}
      </span>
      <span className="absolute top-0.5 right-0.5 z-10 rounded bg-black/70 px-0.5 font-mono text-[8.5px] leading-tight font-bold text-stone-300">{item.cost.command}</span>
      <Token icon={Icon} tier={tier} tone={trap ? "trap" : undefined} size="sm" />
      <span className="w-full truncate text-center text-[10px] leading-tight font-bold text-bone">{item.name}</span>
      <span className="flex w-full items-center justify-between px-0.5 text-[9px] leading-none font-bold">
        <span className={tier ? TIER_STYLE[tier].text : "text-orange-300"}>Lv.{item.level}</span>
        <span className="text-stone-400">{ZONE_LABEL[spec.zone]}</span>
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* 스펙 미니 팝업                                                       */
/* ------------------------------------------------------------------ */

const POPUP_W = 184;

function EntityPopup({
  placement,
  cam,
  level,
  name,
  unitLevel,
  branch,
  trapLevel,
  refund,
  onMove,
  onDelay,
  onRecall,
  onClose,
}: {
  placement: Placement;
  cam: Camera;
  level: string;
  name: string;
  unitLevel: number;
  branch?: BranchChoice;
  trapLevel: number;
  /** 전투 중 회수 환급 마력 (DEPLOY 면 null) */
  refund: number | null;
  /** 없으면 [이동] 숨김 (정비 중) */
  onMove?: () => void;
  /** 매복 함정 발동 지연 순환 */
  onDelay?: () => void;
  onRecall: () => void;
  onClose: () => void;
}) {
  const spec = specOf(placement.ref);
  const ref = placement.ref;
  const c = worldToCss(cam, visualCenter(placement));
  const r = spec.footprint * spec.spriteScale * cam.scale;
  // 실제 높이를 재서 위(우선) → 아래 → 옆(가로형 화면은 세로 여유가 적다) 순으로 배치
  const boxRef = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(170);
  useLayoutEffect(() => {
    if (boxRef.current) setH(boxRef.current.offsetHeight);
  }, [placement.uid]);
  const gap = 10;
  const aboveTop = c.y - r - gap - h;
  const belowTop = c.y + r + gap;
  const vertical = aboveTop >= 4 ? aboveTop : belowTop + h <= cam.cssH - 4 ? belowTop : null;
  const clampTop = (v: number) => Math.max(4, Math.min(cam.cssH - h - 4, v));
  const clampLeft = (v: number) => Math.min(Math.max(4, v), cam.cssW - POPUP_W - 4);
  const rightLeft = c.x + r + gap;
  const left =
    vertical !== null
      ? clampLeft(c.x - POPUP_W / 2)
      : rightLeft + POPUP_W <= cam.cssW - 4
        ? rightLeft
        : clampLeft(c.x - r - gap - POPUP_W);
  const top = vertical ?? clampTop(c.y - h / 2);

  let stats: [string, string][] = [];
  let tag = "";
  let desc = "";
  if (ref.kind === "MONSTER") {
    const d = MONSTERS[ref.id];
    const s = monsterStatsAt(ref.id, unitLevel, branch);
    stats = [
      ["HP", fmt(s.hp)],
      ["ATK", fmt(s.atk)],
      ["ASPD", s.aspd.toFixed(2)],
    ];
    tag = `${TIER_LABEL[d.tier]} · ${d.role}`;
    desc = d.description;
  } else if (ref.kind === "TRAP") {
    const d = TRAPS[ref.id];
    const s = trapStatsAt(ref.id, trapLevel);
    stats = [
      ...(s.hp !== undefined ? ([["HP", fmt(s.hp)]] as [string, string][]) : []),
      [ref.id === "poison-gas" ? "ATK/s" : "ATK", fmt(s.atk)],
      ...(s.aspd !== undefined ? ([["AS", s.aspd.toFixed(1)]] as [string, string][]) : []),
    ];
    tag = d.category === "AMBUSH" ? "1회성 · 유물로만 복구" : d.singleUse ? "1회성 · 발동 후 소멸" : "터렛 · 파괴 가능";
    desc = d.description;
  } else {
    const d = ALLY_BOSSES[ref.id];
    tag = "군주";
    desc = d.description;
  }

  const modeLabel = placement.mode === "WALL_SPAN" ? "벽↔벽" : ZONE_LABEL[placement.mode];
  const tier = spec.group !== "trap" && spec.group !== "boss" ? spec.group : undefined;

  return (
    // 위치는 바깥 div, 등장 애니메이션(transform)은 안쪽 div — 애니메이션이 위치 transform 을 덮어쓰지 않도록 분리
    <div ref={boxRef} className="absolute z-20" style={{ width: POPUP_W, left, top }} onPointerDown={(e) => e.stopPropagation()}>
    <div className="panel-stone animate-pop-in rounded-lg p-2">
      <div className="flex items-start gap-1.5">
        <Token icon={iconOf(ref)} tier={tier} tone={spec.group === "boss" ? "boss" : spec.group === "trap" ? "trap" : undefined} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12px] leading-tight font-extrabold text-bone">
            {name} <span className="text-[10px] text-amber-300">{level}</span>
          </p>
          <p className="truncate text-[9.5px] leading-tight font-bold text-ash">
            {tag} · {modeLabel}
          </p>
        </div>
        <button type="button" aria-label="닫기" className="touch-hit -mt-1 -mr-1 flex size-7 shrink-0 items-center justify-center rounded-md text-stone-400 active:bg-stone-800 active:text-bone" onClick={onClose}>
          <X className="size-4" />
        </button>
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-0.5">
        {stats.map(([k, v]) => (
          <div key={k} className="rounded bg-black/40 px-1 py-0.5 text-center">
            <p className="text-[9px] leading-none font-bold text-ash">{k}</p>
            <p className="font-mono text-[10.5px] leading-tight font-bold text-bone tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <p className="mt-1 font-mono text-[9.5px] text-stone-400">
        R {radiiText(spec)} <span className="text-stone-600">(fp-감지-공격-광역)</span>
      </p>
      <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-stone-300">{desc}</p>
      {onDelay ? (
        <button
          type="button"
          onClick={onDelay}
          className="touch-hit-y mt-1.5 flex h-8 w-full items-center justify-between rounded-md border border-amber-500/60 bg-amber-950/50 px-2 text-[10.5px] font-black text-amber-100 active:scale-[0.98]"
        >
          <span className="flex items-center gap-1">
            <Timer className="size-3.5 text-amber-300" /> 발동 시점
          </span>
          <span className="rounded bg-amber-500/25 px-1.5 font-mono text-amber-200">{delayLabel(placement.delay)} ▸</span>
        </button>
      ) : null}
      <div className="mt-1.5 flex gap-1">
        {onMove ? (
          <GameButton className="h-8 flex-1 text-[11px]" onClick={onMove}>
            <Move className="size-3.5" /> 이동
          </GameButton>
        ) : null}
        <GameButton variant="danger" className="h-8 flex-1 text-[11px]" onClick={onRecall}>
          <Undo2 className="size-3.5" /> 회수{refund !== null ? ` +${refund}` : ""}
        </GameButton>
      </div>
    </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 튜토리얼 마커                                                         */
/* ------------------------------------------------------------------ */

function TutorialMarker({ spot, cam, highlight }: { spot: { ref: PlaceableRef; pos: Vec2 }; cam: Camera; highlight: boolean }) {
  const spec = specOf(spot.ref);
  const c = worldToCss(cam, spot.pos);
  const d = Math.max(30, spec.footprint * 2 * cam.scale + 8);
  return (
    <div className="pointer-events-none absolute z-[5]" style={{ left: c.x, top: c.y }}>
      <div
        className={cx(
          "absolute -translate-x-1/2 -translate-y-1/2 animate-pulse rounded-full border-2 border-dashed",
          highlight ? "border-amber-300 bg-amber-400/25" : "border-sky-300/90 bg-sky-400/15",
        )}
        style={{ width: d, height: d }}
      />
      {/* 아이콘은 원 중앙에, 이름은 같은 카드를 집었을 때만 (마커가 겹쳐도 읽히도록) */}
      <Token icon={iconOf(spot.ref)} tone={spot.ref.kind === "TRAP" ? "trap" : undefined} tier={spot.ref.kind === "MONSTER" ? MONSTERS[spot.ref.id].tier : undefined} size="xs" className="absolute size-[16px]! -translate-x-1/2 -translate-y-1/2 border opacity-90" />
      {highlight && (
        <div className="absolute -translate-x-1/2 rounded bg-black/85 px-1 py-px text-[9px] font-black whitespace-nowrap text-amber-200" style={{ top: d / 2 + 1 }}>
          {spec.name}
        </div>
      )}
    </div>
  );
}
