"use client";

/**
 * DungeonStage — DEPLOY / BATTLE 이 공유하는 심리스 컨테이너 (SPEC §1.2, §3, §5)
 *
 * ┌ 상단 38px : [← 스테이지 선택] [강화] 스테이지명 · 남은 배치 쿼터 요약 · [웨이브]  (가로형 한 줄)
 * ├ 중앙      : Canvas 2D 가로형 맵 (1000x400 월드, 백버퍼 = 뷰포트 배율 x devicePixelRatio)
 * └ 하단 92px : 보유·해금 유닛/함정 가로 스크롤 도크 (등급별 남은 쿼터) + [전투 시작]
 *
 * BATTLE 심리스 전환: Canvas 는 그대로 두고 하단 도크만 아래로 슬라이드 아웃,
 * 상단은 전투 HUD(웨이브 · 던전 코어 HP · 1x/2x/3x · 일시정지/포기)로 교체되며 즉시 웨이브 1이 시작된다.
 *
 * 웨이브 정비: 웨이브를 막아 내면 정비 단계(INTERMISSION) — 도크가 다시 올라오고
 * 늘어난 쿼터(stage.waveBonus)만큼 추가 배치한 뒤 [웨이브 N 시작]으로 다음 웨이브를 부른다.
 * 정비 중 추가한 개체는 그 정비 안에서만 회수(되돌리기) 가능, 기존 생존 개체는 이동/회수 불가.
 * 웨이브 구성은 DEPLOY [웨이브] 시트 · 정비 중 상단 예고 · 전투 중 하단 요약으로 확인한다.
 *
 * 조작
 * - 도크 카드를 위로 끌어 올리면 드래그 시작 (가로로 밀면 도크 스크롤)
 * - 카드 탭 → 선택(무장) 후 맵을 터치한 채 끌어 놓기
 * - 드래그 고스트는 손가락보다 45px 위, 실제 설치 지점은 십자 마커 + 감지/공격 범위 실시간 표시
 * - 도크 위로 다시 끌어 내리면 취소
 * - 배치된 개체 탭 → 스펙 미니 팝업 [이동 / 회수], 탭한 채 끌면 바로 이동
 */

import { AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Crosshair, Crown, Flag, Gem, Hammer, Lightbulb, ListOrdered, MapPin, Maximize, Move, Pause, Play, RotateCcw, Settings, Skull, Sparkles, Swords, Timer, Trophy, Undo2, X, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";

import {
  ALLY_BOSSES,
  DRAG_GHOST_OFFSET_Y,
  MONSTERS,
  MONSTER_IDS,
  TRAPS,
  TRAP_IDS,
  allyBossStatsAt,
  monsterStatsAt,
  trapStatsAt,
} from "@/data/balance";
import { MAPS } from "@/data/maps";
import { SKILLS, SKILL_AIM_TIME_SCALE } from "@/data/skills";
import { getStage, isStageCleared, quotaAfterWaves } from "@/data/stages";
import { TUTORIAL_SPOTS, TUTORIAL_STAGE_KEY, TUTORIAL_WAVE_SPOTS, type TutorialSpot } from "@/data/tutorial";
import {
  INVALID_TEXT,
  QUOTA_GROUPS,
  countByKey,
  delayLabel,
  delayOptions,
  diversityAllows,
  diversityCap,
  hitTest,
  nextDelay,
  previewPlacement,
  quotaLimit,
  quotaUsage,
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
  addPlacements,
  aliveDeployedUids,
  castSkill,
  createBattle,
  createBattleLoop,
  currentWave,
  damageMvp,
  enemiesRemaining,
  nextWaveIn,
  removePlacement,
  setTrapDelay,
  skillReadyIn,
  startNextWave,
  waveClearRatio,
  wavesCleared,
  type BattleOutcome,
  type BattlePhase,
  type BattleState,
  type CastFail,
} from "@/engine/battleEngine";
import { playSfx } from "@/engine/sound";
import { useGameStore, type BattleEndStats } from "@/store/useGameStore";
import type { BattleSpeed, SkillId, UnitTier, Vec2 } from "@/types/game";
import { BOSS_TIPS, MONSTER_TIPS, TRAP_TIPS, isTipOff, turnTipOff, type PlacementTip } from "@/data/placementTips";

import { drawBattle } from "./stage/drawBattle";
import { ResultOverlay } from "./stage/ResultOverlay";
import { MAX_ZOOM, MIN_ZOOM, cssToWorld, drawEditOverlay, drawStage, makeCamera, pruneFx, worldToCss, zoomAround, type Camera, type CameraView, type DragView, type Fx, type StageView, type TerrainCache } from "./stage/drawStage";
import { ALLY_BOSS_ICON, MONSTER_ICON, TRAP_ICON, Token } from "./ui/EntityIcon";
import { Dialog, GameButton, TIER_LABEL, TIER_STYLE, cx, fmt, tapFeedback, useToast } from "./ui/GameUI";
import { ZONE_LABEL, radiiText } from "./ui/labels";
import { WaveLineup, WavePreviewSheet, bonusText } from "./ui/WaveLineup";

/* ------------------------------------------------------------------ */
/* 상수 / 타입                                                          */
/* ------------------------------------------------------------------ */

const GROUP_LABEL: Record<QuotaGroup, string> = {
  boss: "보스",
  trap: "함정",
  COMMON: "일반",
  ADVANCED: "고급",
  RARE: "희귀",
  ELITE: "정예",
};

const GROUP_CHIP: Record<QuotaGroup, string> = {
  boss: "border-yellow-300/80 bg-yellow-900/60 text-yellow-100",
  trap: "border-orange-400/60 bg-orange-950/60 text-orange-200",
  COMMON: "border-stone-400/50 bg-stone-900/70 text-stone-200",
  ADVANCED: "border-emerald-400/60 bg-emerald-950/60 text-emerald-200",
  RARE: "border-sky-400/60 bg-sky-950/60 text-sky-200",
  ELITE: "border-amber-400/70 bg-amber-950/60 text-amber-200",
};

const TIER_ORDER: UnitTier[] = ["COMMON", "ADVANCED", "RARE", "ELITE"];

/** 드래그 시작 / 탭 판정 거리 (스테이지 CSS px) */
const DRAG_START_PX = 8;
/** 도크 카드 드래그 인정 각도 — 수직 기준 ±60°(위쪽 120° 부채꼴) 안이면 배치 드래그 (tan 30°) */
const DOCK_DRAG_SLOPE = 0.577;
/** 도크 카드를 이만큼 누르고 있으면 움직이지 않아도 집어 든다 (ms) */
const DOCK_HOLD_MS = 200;

/** 이펙트 시계 (rAF 루프와 같은 기준) */
const nowSec = () => performance.now() / 1000;

const SPEEDS: BattleSpeed[] = [1, 2, 3];
/** 승패 배너 표시 후 RESULT 팝업으로 넘어가기까지 (ms) */
const END_BANNER_MS = 1300;

interface BattleHud {
  phase: BattlePhase;
  /** 마지막으로 시작한 웨이브 (0-base) */
  activeWave: number;
  /** 막아 낸 웨이브 수 */
  cleared: number;
  wave: number;
  totalWaves: number;
  coreHp: number;
  coreMax: number;
  nextIn: number | null;
  remaining: number;
  kills: number;
  allies: number;
}

function hudOf(b: BattleState): BattleHud {
  const n = nextWaveIn(b);
  return {
    phase: b.phase,
    activeWave: b.activeWave,
    cleared: wavesCleared(b),
    wave: currentWave(b),
    totalWaves: b.totalWaves,
    coreHp: b.coreHp,
    coreMax: b.coreMaxHp,
    nextIn: n === null ? null : Math.ceil(n),
    remaining: enemiesRemaining(b),
    kills: b.kills,
    allies: b.units.filter((u) => u.side === "ALLY" && u.kind !== "TURRET").length,
  };
}

/** 전투 스킬 버튼 상태 */
interface SkillSlot {
  id: SkillId;
  used: boolean;
  /** 준비까지 남은 초 (0 = 사용 가능) */
  readyIn: number;
}

function skillSlotsOf(b: BattleState): SkillSlot[] {
  return b.skills.map((k) => ({ id: k.id, used: k.used, readyIn: Math.ceil(skillReadyIn(b, k.id)) }));
}

const sameSlots = (a: SkillSlot[], b: SkillSlot[]) =>
  a.length === b.length && a.every((x, i) => x.id === b[i].id && x.used === b[i].used && x.readyIn === b[i].readyIn);

const CAST_FAIL_TEXT: Record<CastFail, string> = {
  USED: "이번 전투에서 이미 사용했습니다",
  NOT_READY: "아직 준비 중입니다",
  NOT_WAVE: "웨이브 진행 중에만 사용할 수 있습니다",
  NO_TARGET: "범위 안에 모험가가 없습니다",
};

/** 전투 하단 아군 현황 (소환수 제외) */
interface AllyBar {
  id: number;
  ref: PlaceableRef;
  name: string;
  ratio: number;
}

function allyBarsOf(b: BattleState): AllyBar[] {
  const out: AllyBar[] = [];
  for (const u of b.units) {
    if (u.side !== "ALLY" || !u.alive || !u.ref || u.ownerId !== null) continue;
    out.push({ id: u.id, ref: u.ref, name: u.name, ratio: u.maxHp > 0 ? Math.max(0, u.hp / u.maxHp) : 0 });
  }
  return out;
}

const sameHud = (a: BattleHud | null, b: BattleHud) =>
  !!a && (Object.keys(b) as (keyof BattleHud)[]).every((k) => a[k] === b[k]);

let uidSeq = 0;
const newUid = () => `pl${++uidSeq}`;

interface DockItem {
  ref: PlaceableRef;
  spec: PlaceableSpec;
  /** 유닛/함정 레벨. 보스는 null */
  level: number | null;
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
      /** 위쪽으로 끌기 시작한 것 같음 — 도크 가로 스크롤이 손가락을 가로채지 않게 막는다 */
      upward: boolean;
      /** 길게 눌러 집어 든 드래그 */
      held: boolean;
      /** 드래그 중 한 번이라도 맵 위에 올라갔는지 (길게 누른 뒤 그대로 떼면 탭으로 처리) */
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
  const trapLevels = useGameStore((s) => s.trapLevels);
  const vibration = useGameStore((s) => s.settings.vibration);
  const equippedRelics = useGameStore((s) => s.equippedRelics);
  const equippedSkills = useGameStore((s) => s.equippedSkills);
  const warHorn = equippedRelics.includes("war-horn");
  const changeScene = useGameStore((s) => s.changeScene);
  const saveDeployment = useGameStore((s) => s.saveDeployment);
  const battleSpeed = useGameStore((s) => s.settings.battleSpeed);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const overlay = useGameStore((s) => s.overlay);
  const toast = useToast();
  const [showWaves, setShowWaves] = useState(false);

  const stage = useMemo(
    () => getStage(selectedStage?.difficulty ?? "NORMAL", selectedStage?.index ?? 1),
    [selectedStage],
  );

  const map = MAPS[stage.mapId];

  /* ---------------- 도크 항목 ---------------- */

  const items = useMemo<DockItem[]>(() => {
    const out: DockItem[] = [];
    const push = (ref: PlaceableRef, level: number | null) => out.push({ ref, spec: specOf(ref), level });
    if (stage.quota.boss > 0 && stage.allyBossId) push({ kind: "BOSS", id: stage.allyBossId }, null);
    for (const id of TRAP_IDS) {
      const lv = trapLevels[id];
      if (lv !== undefined) push({ kind: "TRAP", id }, lv);
    }
    for (const tier of TIER_ORDER) {
      for (const id of MONSTER_IDS) {
        const lv = unitLevels[id];
        if (MONSTERS[id].tier === tier && lv !== undefined) push({ kind: "MONSTER", id }, lv);
      }
    }
    return out;
  }, [stage, unitLevels, trapLevels]);

  const sections = useMemo(
    () => QUOTA_GROUPS.map((g) => ({ group: g, items: items.filter((i) => i.spec.group === g) })).filter((s) => s.items.length > 0),
    [items],
  );

  /* ---------------- 전투 상태 ---------------- */

  const battleRef = useRef<BattleState | null>(null);
  const [hud, setHud] = useState<BattleHud | null>(null);
  const [paused, setPaused] = useState(false);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [endBanner, setEndBanner] = useState<BattleOutcome | null>(null);
  const [allyBars, setAllyBars] = useState<AllyBar[]>([]);
  /** 정비 배너 접기 (통로를 가리지 않도록) */
  const [bannerCollapsed, setBannerCollapsed] = useState(false);
  const endedRef = useRef(false);
  const endTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loopCtl = useRef({ speed: battleSpeed as number, paused: false });
  /* 스킬 · 연출 */
  const [skillSlots, setSkillSlots] = useState<SkillSlot[]>([]);
  const [aiming, setAiming] = useState<SkillId | null>(null);
  const aimPosRef = useRef<Vec2 | null>(null);
  const [warn, setWarn] = useState<{ key: number; title: string; sub: string; boss: boolean } | null>(null);
  const [coreFlash, setCoreFlash] = useState(0);
  const [traitBanner, setTraitBanner] = useState<{ key: number; text: string } | null>(null);
  const battling = battleView;

  /** 웨이브 정비 단계 — 추가 배치 가능 */
  const intermission = mode === "BATTLE" && hud?.phase === "INTERMISSION" && endBanner === null;
  /** 배치 편집 가능 (DEPLOY 또는 정비 단계) */
  const editable = deploying || intermission;

  /* ---------------- 배치 상태 ---------------- */

  const [placements, setPlacements] = useState<Placement[]>(() => {
    const saved = useGameStore.getState().lastDeployments[stage.key] ?? [];
    const keys = new Set(items.map((i) => i.spec.key));
    const byGroup = (g: QuotaGroup) => items.filter((i) => i.spec.group === g).map((i) => i.spec.key);
    return restorePlacements(MAPS[stage.mapId], saved, stage.quota, (ref) => keys.has(refKey(ref)), newUid, byGroup);
  });
  /** 정비 단계에서 추가한 배치 (전투 내내 누적, 프리셋에는 저장하지 않음) */
  const [extraPlacements, setExtraPlacements] = useState<Placement[]>([]);
  /** 이번 정비 단계에서 추가해 아직 되돌릴 수 있는 uid */
  const [freshUids, setFreshUids] = useState<ReadonlySet<string>>(() => new Set());
  /** 전투에서 아직 살아 있는 배치 uid (정비 중 겹침 판정 · 골고루 배치 규칙) */
  const [aliveUids, setAliveUids] = useState<ReadonlySet<string>>(() => new Set());

  const deployedAll = useMemo(() => (deploying ? placements : [...placements, ...extraPlacements]), [deploying, placements, extraPlacements]);
  /** 겹침 판정 대상: DEPLOY = 전체 배치, 정비 = 살아 있는 배치 */
  const occupied = useMemo(
    () => (intermission ? deployedAll.filter((p) => aliveUids.has(p.uid)) : placements),
    [intermission, deployedAll, aliveUids, placements],
  );
  /** 탭 선택 / 이동 / 회수 대상: DEPLOY = 전체, 정비 = 이번 정비 추가분 */
  const editPlacements = useMemo(
    () => (intermission ? extraPlacements.filter((p) => freshUids.has(p.uid)) : placements),
    [intermission, extraPlacements, freshUids, placements],
  );

  /** DEPLOY = §5 쿼터, 전투 중 = 막아 낸 웨이브 수만큼 정비 보너스 누적 */
  const quota = deploying ? stage.quota : quotaAfterWaves(stage, hud?.cleared ?? 0, warHorn);
  const used = useMemo(() => quotaUsage(deployedAll), [deployedAll]);
  const limit = (g: QuotaGroup) => quotaLimit(quota, g);
  const remaining = (g: QuotaGroup) => limit(g) - used[g];

  /* ---------------- 골고루 배치 규칙 (SPEC §5.1) ---------------- */

  /** 같은 그룹(함정 / 등급)에서 배치 가능한 종류 key 목록 */
  const groupKeysMap = useMemo(() => {
    const m = new Map<QuotaGroup, string[]>();
    for (const i of items) {
      if (i.spec.group === "boss") continue;
      m.set(i.spec.group, [...(m.get(i.spec.group) ?? []), i.spec.key]);
    }
    return m;
  }, [items]);
  /** 규칙 판정용 개수: DEPLOY = 전체 배치, 정비 = 살아 있는 배치만 (죽은 개체는 빈자리로 채울 수 있다) */
  const typeCounts = useMemo(() => countByKey(occupied), [occupied]);
  const diversityBlocked = (spec: PlaceableSpec) =>
    spec.group !== "boss" && !diversityAllows(spec.key, groupKeysMap.get(spec.group) ?? [], typeCounts);
  const diversityText = (spec: PlaceableSpec) => {
    const cap = diversityCap(spec.key, groupKeysMap.get(spec.group) ?? [], typeCounts);
    return `${spec.name}은(는) 지금 최대 ${cap}기 — 같은 ${GROUP_LABEL[spec.group]} 중 가장 적은 종류 +2까지`;
  };

  const commit = (next: Placement[]) => {
    setPlacements(next);
    saveDeployment(stage.key, next.map(toPlacedEntity));
  };

  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [armed, setArmed] = useState<Armed | null>(null);
  const [dragUi, setDragUi] = useState<{ name: string; overMap: boolean; valid: boolean | null; adjusted: boolean } | null>(null);
  const [cam, setCam] = useState<Camera | null>(null);
  /** 확대/이동 상태 (리사이즈 시에도 유지) */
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
    intermission: boolean;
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
      intermission,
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

      // 크기 / 뷰포트 배율 / DPR 변화 감지 → 백버퍼 재설정 (부모 transform: scale 변화는 ResizeObserver 로 잡히지 않음)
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
        ? {
            spec: d.spec,
            ghost: d.ghost,
            preview: d.overMap ? d.preview : null,
            movingUid: d.source.type === "MOVE" ? d.source.uid : undefined,
          }
        : null;
      const battle = battleRef.current;
      if (f.battling && battle) {
        drawBattle(ctx, fcam, battle, terrainRef.current);
        // 스킬 조준 원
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
        // 정비 단계: 전투 화면 위에 추가 배치 미리보기
        if (f.intermission) {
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

  /** 클라이언트 좌표 → 캔버스 CSS 좌표 (뷰포트 transform: scale 보정) */
  const toCss = (clientX: number, clientY: number): Vec2 => {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    const s = r.width / (cam?.cssW || r.width) || 1;
    return { x: (clientX - r.left) / s, y: (clientY - r.top) / s };
  };

  /** 화면 px → 스테이지 CSS px 배율 */
  const screenScale = () => {
    const c = canvasRef.current;
    if (!c || !cam) return 1;
    return c.getBoundingClientRect().width / cam.cssW || 1;
  };

  const shortageText = (g: QuotaGroup) =>
    limit(g) === 0
      ? intermission
        ? `정비 보너스에 ${GROUP_LABEL[g]} 슬롯이 없습니다`
        : `이 스테이지는 ${GROUP_LABEL[g]} 배치 쿼터가 없습니다`
      : intermission
        ? `${GROUP_LABEL[g]} 슬롯을 모두 사용 — 다음 웨이브를 막으면 늘어납니다`
        : `${GROUP_LABEL[g]} 쿼터 ${limit(g)}/${limit(g)} 사용 중 — 회수 후 다시 배치하세요`;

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
    // 손가락이 맵 위에 있을 때만 설치 미리보기 (도크로 내리면 취소)
    // 고스트가 손가락보다 위에 뜨므로, 한 번 맵에 올라온 뒤에는 손가락이 도크 윗부분까지 내려가도
    // 맵 아래쪽 끝에 놓을 수 있게 허용 (히스테리시스 — 도크에서 막 집어 든 순간에는 적용하지 않음)
    const bottom = d.overMap ? cam.cssH + DRAG_GHOST_OFFSET_Y - 6 : cam.cssH;
    const overMap = f.y <= bottom && f.y >= -60 && f.x >= -24 && f.x <= cam.cssW + 24;
    const ghost = cssToWorld(cam, { x: f.x, y: f.y - DRAG_GHOST_OFFSET_Y });
    const others = d.source.type === "MOVE" ? occupied.filter((p) => p.uid !== (d.source as { uid: string }).uid) : occupied;
    const preview = overMap ? previewPlacement(map, d.spec, ghost, others) : null;
    if (preview && d.preview && d.preview.valid && !preview.valid) buzz(5);
    dragRef.current = { ...d, overMap, ghost, preview };
    const valid = preview ? preview.valid : null;
    const adjusted = !!preview?.adjusted;
    setDragUi((prev) =>
      prev && prev.overMap === overMap && prev.valid === valid && prev.adjusted === adjusted ? prev : { name: d.spec.name, overMap, valid, adjusted },
    );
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
      if (remaining(d.spec.group) <= 0) {
        toast.show(shortageText(d.spec.group));
        return;
      }
      if (diversityBlocked(d.spec)) {
        fxRef.current.push({ kind: "INVALID", pos: pv.position, t0: t });
        toast.show(diversityText(d.spec));
        buzz([16, 40, 16]);
        return;
      }
      uid = newUid();
      const next: Placement = { uid, ref: d.spec.ref, ...patch };
      if (intermission) {
        // 정비 중: 전투에 즉시 투입 (프리셋 저장 없음)
        const b = battleRef.current;
        if (!b || !addPlacements(b, [next])) return;
        setExtraPlacements((x) => [...x, next]);
        setFreshUids((x) => new Set(x).add(uid));
        setAliveUids(aliveDeployedUids(b));
      } else {
        commit([...placements, next]);
      }
    } else {
      uid = d.source.uid;
      commit(placements.map((p) => (p.uid === uid ? { ...p, ...patch } : p)));
    }
    spawnTimesRef.current.set(uid, t);
    fxRef.current.push({ kind: "PLACE", pos: visualCenter({ uid, ref: d.spec.ref, ...patch }), t0: t });
    playSfx("PLACE");
    buzz(14);
    if (pv.adjusted) toast.show("겹치지 않게 가장 가까운 빈자리에 배치했습니다");
  };

  /* ---------------- 도크 입력 ---------------- */

  /** 도크 카드 배치 가능 여부 — quiet 이면 안내 없이 판정만 */
  const dockCanPlace = (spec: PlaceableSpec, quiet = false) => {
    if (remaining(spec.group) <= 0) {
      if (!quiet) toast.show(shortageText(spec.group));
      return false;
    }
    if (diversityBlocked(spec)) {
      if (!quiet) {
        toast.show(diversityText(spec));
        buzz([16, 40, 16]);
      }
      return false;
    }
    return true;
  };

  /** 탭: 무장 토글 → 맵을 터치한 채 끌어 배치 */
  const tapDockItem = (spec: PlaceableSpec) => {
    if (armed?.source.type === "DOCK" && armed.spec.key === spec.key) {
      setArmed(null);
      return;
    }
    if (!dockCanPlace(spec)) return;
    setSelectedUid(null);
    setArmed({ spec, source: { type: "DOCK" } });
    tapFeedback();
    buzz(6);
  };

  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearHold = () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = null;
  };
  /** 길게 누르기 → 집어 들기 (타이머가 최신 상태를 쓰도록 매 렌더 갱신) */
  const holdStartRef = useRef<() => void>(() => {});
  useEffect(() => {
    holdStartRef.current = () => {
      const pr = pressRef.current;
      if (!pr || pr.kind !== "DOCK" || pr.dragging || pr.moved) return;
      if (!dockCanPlace(pr.item.spec, true)) return;
      pr.dragging = true;
      pr.held = true;
      setArmed(null);
      tapFeedback();
      beginDrag(pr.item.spec, { type: "DOCK" }, pr.last.x, pr.last.y);
    };
  });

  const dockPointerDown = (item: DockItem) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!editable || (e.pointerType === "mouse" && e.button !== 0)) return;
    // 웨이브 정보 시트가 맵을 가린 채 배치되지 않도록 카드를 잡는 순간 닫는다
    if (showWaves) setShowWaves(false);
    // 배치 도움말: 카드마다 처음 잡을 때 한 번만 자동 표시 (이후엔 무장 안내의 [도움말] 버튼)
    if (!isTipOff(item.spec.key)) {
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
        if (!dockCanPlace(pr.item.spec)) {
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
      // 마우스는 네이티브 터치 팬이 없으므로 가로 드래그로 직접 스크롤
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
      // 길게 눌렀다가 맵으로 끌지 않고 그대로 떼면 일반 탭(무장)으로 처리
      const heldTap = pr.held && !pr.reachedMap;
      endDrag(!pr.reachedMap);
      if (heldTap) tapDockItem(pr.item.spec);
      return;
    }
    if (pr.moved) return;
    tapDockItem(pr.item.spec);
  };

  const dockPointerCancel = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const pr = pressRef.current;
    if (!pr || pr.pointerId !== e.pointerId) return;
    pressRef.current = null;
    clearHold();
    if (pr.kind === "DOCK" && pr.dragging) endDrag(true);
  };

  // 카드를 집어 든 동안(또는 위로 끌기 시작한 동안) 브라우저가 도크 가로 스크롤로 손가락을 가로채
  // pointercancel 로 드래그가 끊기지 않게 touchmove 기본 동작을 막는다.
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

  /* 확대/이동: 두 손가락 핀치 · 빈 곳 드래그 · 마우스 휠 · [+ − 맞춤] 버튼 */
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
      // 두 번째 손가락 → 진행 중이던 탭/드래그를 취소하고 핀치 시작
      if (dragRef.current) endDrag(true);
      pressRef.current = null;
      const { dist, mid } = pinchState();
      const c = camRef.current ?? cam;
      pinchRef.current = { dist, zoom: c.zoom, world: cssToWorld(c, mid) };
      return;
    }
    if (pointersRef.current.size > 2) return;
    if (aiming && mode === "BATTLE") {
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
      setSkillSlots(skillSlotsOf(b));
      buzz(25);
      return;
    }
    if (!editable) {
      // 전투 중: 빈 곳 드래그로 이동만
      pressRef.current = { kind: "CANVAS", pointerId: e.pointerId, hitUid: null, start: { x: e.clientX, y: e.clientY }, dragging: false };
      return;
    }
    if (armed) {
      if (armed.source.type === "DOCK" && remaining(armed.spec.group) <= 0) {
        toast.show(shortageText(armed.spec.group));
        setArmed(null);
        return;
      }
      if (armed.source.type === "DOCK" && diversityBlocked(armed.spec)) {
        toast.show(diversityText(armed.spec));
        setArmed(null);
        return;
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
      // 빈 곳 드래그 → 화면 이동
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
      // 정비 중에는 이동 불가 (탭 → 회수만)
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

  const canvasPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    releasePointer(e.pointerId);
    const pr = pressRef.current;
    if (!pr || pr.pointerId !== e.pointerId) return;
    pressRef.current = null;
    if (pr.kind === "CANVAS_ARMED" || (pr.kind === "CANVAS" && pr.dragging)) {
      endDrag(false);
      return;
    }
    if (pr.kind === "CANVAS" && !pr.panning && editable) setSelectedUid(pr.hitUid && pr.hitUid !== selectedUid ? pr.hitUid : null);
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
    if (intermission) {
      const b = battleRef.current;
      if (!b || !removePlacement(b, uid)) return;
      setExtraPlacements((x) => x.filter((e) => e.uid !== uid));
      setFreshUids((x) => {
        const n = new Set(x);
        n.delete(uid);
        return n;
      });
      setAliveUids(aliveDeployedUids(b));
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
    if (intermission) {
      const b = battleRef.current;
      if (!b || !setTrapDelay(b, uid, d)) return;
      setExtraPlacements((x) => x.map((e) => (e.uid === uid ? { ...e, delay: d } : e)));
    } else {
      commit(placements.map((x) => (x.uid === uid ? { ...x, delay: d } : x)));
    }
    playSfx("CLICK");
    buzz(6);
  };

  const castFrom = (id: SkillId) => {
    const b = battleRef.current;
    if (!b || endedRef.current) return;
    if (aiming === id) {
      setAiming(null);
      return;
    }
    const slot = b.skills.find((k) => k.id === id);
    if (!slot) return;
    if (slot.used) return toast.show(CAST_FAIL_TEXT.USED);
    if (b.phase !== "WAVE") return toast.show(CAST_FAIL_TEXT.NOT_WAVE);
    if (skillReadyIn(b, id) > 0) return toast.show(`${SKILLS[id].name} 준비까지 ${Math.ceil(skillReadyIn(b, id))}초`);
    aimPosRef.current = null;
    setAiming(id);
    buzz(10);
  };

  /** 배치 초기화 — 확인 창에서 한 번 더 확정 (실수로 눌러도 취소 가능) */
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

  /** 배치 도움말 — 카드를 잡을 때마다 역할·추천 위치 표시 (카드별 다시 보지 않기 전까지) */
  const [tipItem, setTipItem] = useState<DockItem | null>(null);

  // 직전 배치(프리셋) 복원 안내 — 진입 / 재도전 시
  useEffect(() => {
    if (mode !== "DEPLOY" || placements.length === 0) return;
    toast.show(`직전 배치 ${placements.length}기 유지 · 왼쪽 위 [배치 초기화]로 비우기`);
    // 모드 전환 시점에만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const armMove = (uid: string) => {
    const p = placements.find((x) => x.uid === uid);
    if (!p) return;
    setSelectedUid(null);
    setArmed({ spec: specOf(p.ref), source: { type: "MOVE", uid } });
  };

  const startBattle = () => {
    if (placements.length === 0) {
      toast.show("최소 1기 이상 배치하세요");
      return;
    }
    saveDeployment(stage.key, placements.map(toPlacedEntity));
    const st = useGameStore.getState();
    dragRef.current = null;
    pressRef.current = null;
    setDragUi(null);
    setArmed(null);
    setSelectedUid(null);
    endedRef.current = false;
    battleRef.current = createBattle({
      map,
      stage,
      placements,
      unitLevels: st.unitLevels,
      trapLevels: st.trapLevels,
      awakenedUnits: st.awakenedUnits,
      relics: st.equippedRelics,
      skills: st.equippedSkills,
      screenFx: st.settings.screenFx,
    });
    setSkillSlots(skillSlotsOf(battleRef.current));
    setAiming(null);
    setWarn(null);
    setTraitBanner(null);
    setExtraPlacements([]);
    setFreshUids(new Set());
    setAliveUids(aliveDeployedUids(battleRef.current));
    setShowWaves(false);
    setHud(hudOf(battleRef.current));
    setPaused(false);
    setConfirmQuit(false);
    setEndBanner(null);
    // DEPLOY → BATTLE 은 페이드 없는 심리스 전환 (같은 DungeonStage 인스턴스 유지)
    if (!changeScene("BATTLE")) battleRef.current = null;
    else playSfx("BATTLE_START");
    buzz(20);
  };

  /** 정비 종료 → 다음 웨이브 시작 */
  const beginNextWave = () => {
    const b = battleRef.current;
    if (!b || !intermission) return;
    dragRef.current = null;
    pressRef.current = null;
    setDragUi(null);
    setArmed(null);
    setSelectedUid(null);
    if (!startNextWave(b)) return;
    setFreshUids(new Set());
    setHud(hudOf(b));
    playSfx("BATTLE_START");
    buzz(20);
  };

  /* ---------------- 전투 루프 / 종료 ---------------- */

  useLayoutEffect(() => {
    loopCtl.current.speed = battleSpeed * (aiming ? SKILL_AIM_TIME_SCALE : 1);
    loopCtl.current.paused = paused || confirmQuit || overlay !== null;
  });

  /** 전투 종료 시점의 배치 (별점: 남긴 배치 칸 계산용) */
  const deployedRef = useRef<Placement[]>([]);
  useLayoutEffect(() => {
    deployedRef.current = deployedAll;
  });

  /** 남긴 배치 칸 = 마지막 정비까지 열린 함정+몬스터 칸 − 사용한 칸 (보스 칸 제외) */
  const leftoverSlots = useCallback(
    (b: BattleState) => {
      const q = quotaAfterWaves(stage, Math.min(wavesCleared(b), b.totalWaves - 1), b.relics.has("war-horn"));
      const total = q.trap + q.COMMON + q.ADVANCED + q.RARE + q.ELITE;
      const usedSlots = deployedRef.current.filter((p) => specOf(p.ref).group !== "boss").length;
      return Math.max(0, total - usedSlots);
    },
    [stage],
  );

  const finishBattle = useCallback((outcome: BattleOutcome, ratio: number, stats?: BattleEndStats) => {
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
    }
    if (outcome === "VICTORY") store.completeStage(undefined, stats);
    else store.failStage(ratio);
    // BATTLE → RESULT 는 Canvas 를 유지하는 심리스 전환 (정지된 전투 화면 위에 결과 팝업)
    store.changeScene("RESULT");
  }, []);

  /** 재도전: 같은 인스턴스로 DEPLOY 복귀 → 직전 배치(프리셋) 그대로 */
  const retry = () => {
    if (endTimerRef.current) clearTimeout(endTimerRef.current);
    // 전투 상태만 정리하고 배치(placements)는 그대로 둔다
    battleRef.current = null;
    endedRef.current = false;
    setExtraPlacements([]);
    setFreshUids(new Set());
    setEndBanner(null);
    setHud(null);
    setPaused(false);
    setConfirmQuit(false);
    useGameStore.getState().changeScene("DEPLOY", { instant: true });
  };

  useEffect(() => {
    const battle = battleRef.current;
    if (mode !== "BATTLE" || !battle) return;
    let lastHud: BattleHud | null = null;
    let lastAllyAt = 0;
    setAllyBars(allyBarsOf(battle));
    const stop = createBattleLoop(battle, {
      getSpeed: () => loopCtl.current.speed,
      isPaused: () => loopCtl.current.paused,
      onFrame: (b) => {
        // 엔진 사운드 큐 소비
        if (b.sounds.length) {
          for (const c of b.sounds) playSfx(c);
          b.sounds.length = 0;
        }
        // 엔진 이벤트 (등장 경고 · 코어 피격 · 웨이브 특성)
        if (b.events.length) {
          for (const ev of b.events) {
            if (ev.kind === "WARN") {
              setWarn({ key: performance.now(), title: ev.title, sub: ev.sub, boss: ev.boss });
              buzz(ev.boss ? [40, 60, 40] : 30);
            } else if (ev.kind === "CORE_HIT") {
              if (ev.sealed) toast.show("수호 봉인이 코어 피해를 막았습니다");
              else if (useGameStore.getState().settings.screenFx) setCoreFlash((n) => n + 1);
              if (!ev.sealed) buzz(50);
            } else {
              setTraitBanner({ key: performance.now(), text: ev.text });
            }
          }
          b.events.length = 0;
        }
        // 아군 체력 현황 — 4Hz 로만 갱신
        const nowMs = performance.now();
        if (nowMs - lastAllyAt > 250) {
          lastAllyAt = nowMs;
          setAllyBars(allyBarsOf(b));
          const slots = skillSlotsOf(b);
          setSkillSlots((prev) => (sameSlots(prev, slots) ? prev : slots));
        }
        const next = hudOf(b);
        if (!sameHud(lastHud, next)) {
          // 웨이브 클리어 → 정비 단계 진입 알림
          // (클리어 알림은 정비 배너가 표시 — 토스트와 겹치지 않도록 토스트는 띄우지 않는다)
          if (next.phase === "INTERMISSION" && lastHud?.phase !== "INTERMISSION" && !b.outcome) {
            setAliveUids(aliveDeployedUids(b));
            setFreshUids(new Set());
            setBannerCollapsed(false);
            playSfx("UNLOCK");
          }
          lastHud = next;
          setHud(next);
        }
      },
      onEnd: (outcome, b) => {
        if (endedRef.current) return;
        endedRef.current = true;
        setEndBanner(outcome);
        playSfx(outcome === "VICTORY" ? "VICTORY" : "DEFEAT");
        const ratio = waveClearRatio(b);
        setAiming(null);
        const placed: Record<string, number> = {};
        for (const p of deployedRef.current) placed[refKey(p.ref)] = (placed[refKey(p.ref)] ?? 0) + 1;
        const trapKills = Object.values(b.records).reduce((n, r) => n + (r.ref.kind === "TRAP" ? r.kills : 0), 0);
        const bossAlive = b.units.some((u) => u.side === "ALLY" && u.kind === "BOSS" && u.alive);
        const stats: BattleEndStats = {
          leaks: b.leaks,
          leftover: leftoverSlots(b),
          challenge: { placed, trapKills, bossAlive, skillsUsed: b.skillsUsed },
        };
        endTimerRef.current = setTimeout(() => finishBattle(outcome, ratio, stats), END_BANNER_MS);
      },
    });
    return () => stop();
    // toast / buzz 는 매 렌더 새로 만들어지지만 동작은 같다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, finishBattle, leftoverSlots]);

  // 탭 전환 / 앱 백그라운드 → 자동 일시정지 (돌아오면 일시정지 메뉴가 떠 있다)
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

  // 데스크톱 Esc: 시트/선택 닫기, 전투 중엔 일시정지 토글
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || useGameStore.getState().overlay) return;
      if (aiming) setAiming(null);
      else if (showWaves) setShowWaves(false);
      else if (armed) setArmed(null);
      else if (selectedUid) setSelectedUid(null);
      else if (mode === "BATTLE" && !endedRef.current) {
        if (confirmQuit) setConfirmQuit(false);
        else setPaused((p) => !p);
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
    finishBattle("DEFEAT", waveClearRatio(battle));
  };

  const levelOf = (p: Placement): string => {
    if (p.ref.kind === "MONSTER") return `Lv.${unitLevels[p.ref.id] ?? 1}`;
    if (p.ref.kind === "TRAP") return `Lv.${trapLevels[p.ref.id] ?? 1}`;
    return stage.difficulty === "ADVANCED" ? "고급 x1.8" : "챕터 보스";
  };

  const quotaGroups = QUOTA_GROUPS.filter((g) => limit(g) > 0);
  const dragging = dragUi !== null;

  /* ---------------- 1-1 튜토리얼 ---------------- */

  const stageRecords = useGameStore((s) => s.stageRecords);
  const [tutorialHidden, setTutorialHidden] = useState(false);
  const tutorialOn = stage.key === TUTORIAL_STAGE_KEY && !tutorialHidden && !isStageCleared({ stageRecords }, stage.difficulty, stage.index);
  const tutorialSet: TutorialSpot[] | null = !tutorialOn
    ? null
    : deploying
      ? TUTORIAL_SPOTS
      : intermission && hud
        ? (TUTORIAL_WAVE_SPOTS[hud.cleared - 1] ?? null)
        : null;
  const tutorial = useMemo(() => {
    if (!tutorialSet) return null;
    const pool = [...editPlacements];
    const spots = tutorialSet.map((sp) => {
      const spec = specOf(sp.ref);
      const pos = previewPlacement(map, spec, sp.at, []).position;
      // 같은 종류를 추천 위치 근처(26px)에 놓으면 완료 — 배치 1기는 마커 1개만 채운다
      const hit = pool.findIndex((p) => refKey(p.ref) === spec.key && Math.hypot(p.position.x - pos.x, p.position.y - pos.y) <= 26);
      if (hit >= 0) pool.splice(hit, 1);
      return { ref: sp.ref, pos, done: hit >= 0 };
    });
    return { spots, total: spots.length, left: spots.filter((x) => !x.done).length };
  }, [tutorialSet, editPlacements, map]);

  /* ---------------- 도크 스크롤 ---------------- */

  const sectionRefs = useRef(new Map<QuotaGroup, HTMLDivElement>());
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
  }, [syncDockEdge, items, battling, intermission]);
  const scrollDockTo = (g: QuotaGroup) => {
    const el = dockScrollRef.current;
    const sec = sectionRefs.current.get(g);
    if (!el || !sec) return;
    el.scrollTo({ left: sec.offsetLeft - 4, behavior: "smooth" });
  };

  /* ---------------- 렌더 ---------------- */

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-abyss">
      {/* ── 상단 38px (한 줄) ── */}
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
            <Hammer className="size-3.5" /> 강화
          </GameButton>
          <GameButton className="touch-hit-down h-8 shrink-0 px-2 text-[11px]" onClick={() => useGameStore.getState().openOverlay("ARMORY")} disabled={!deploying}>
            <Sparkles className="size-3.5" /> 장비
            {equippedRelics.length + equippedSkills.length > 0 ? (
              <span className="font-mono text-[9.5px] text-violet-200">{equippedRelics.length + equippedSkills.length}</span>
            ) : null}
          </GameButton>
          <div className="min-w-0 flex-1 truncate text-[14px] font-extrabold tracking-tight text-bone">
            <span className={stage.difficulty === "ADVANCED" ? "text-red-300" : "text-amber-200"}>{stage.label}</span>
            <span className="mx-1 text-ash">·</span>
            {map.name}
          </div>
          {stage.isBossStage ? (
            <span className="flex shrink-0 items-center gap-0.5 rounded-md border border-yellow-400/70 bg-yellow-950/70 px-1.5 py-0.5 text-[10px] font-black text-yellow-200">
              <Crown className="size-3" /> 보스전
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="shrink-0 text-[9.5px] font-bold text-ash">남은 쿼터</span>
          {quotaGroups.map((g) => (
            <button
              type="button"
              key={g}
              onClick={() => scrollDockTo(g)}
              className={cx(
                "touch-hit-y touch-hit-down shrink-0 rounded border px-1.5 py-1 font-mono text-[10px] font-bold tabular-nums active:scale-95",
                GROUP_CHIP[g],
                remaining(g) === 0 && "opacity-45",
              )}
            >
              {GROUP_LABEL[g]} {remaining(g)}/{limit(g)}
            </button>
          ))}
        </div>
        <GameButton className="touch-hit-down h-8 shrink-0 px-2 text-[11px]" onClick={() => setShowWaves(true)} disabled={!deploying}>
          <ListOrdered className="size-3.5" /> 웨이브 {stage.waves.length}
        </GameButton>
        </div>

        {/* 전투 HUD — 전투 시작 시 위에서 내려온다 */}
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

      {/* ── 중앙: Canvas (남은 높이 전부) ── */}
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

        {/* 확대/이동 컨트롤 — 핀치 · 휠 · 빈 곳 드래그로도 조작 */}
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
            {cam.zoom > MIN_ZOOM + 1e-3 ? (
              <span className="border-t border-stone-700 py-px text-center font-mono text-[9px] font-bold text-amber-200">x{cam.zoom.toFixed(1)}</span>
            ) : null}
          </div>
        ) : null}

        {/* 전투: 웨이브 예고 */}
        {mode === "BATTLE" && hud && hud.nextIn !== null && hud.nextIn <= 5 && !endBanner ? (
          <div
            key={`wave-${hud.wave}`}
            className="pointer-events-none absolute top-2 left-1/2 z-10 -translate-x-1/2 animate-pop-in rounded-md border border-red-400/60 bg-black/80 px-2.5 py-1 text-[11px] font-black whitespace-nowrap text-red-100"
          >
            웨이브 {hud.wave + 1} 접근 — {hud.nextIn}초
          </div>
        ) : null}

        {/* 코어 피격: 화면 가장자리 붉은 점멸 */}
        {coreFlash > 0 && mode === "BATTLE" ? (
          <div
            key={`core-${coreFlash}`}
            className="pointer-events-none absolute inset-0 z-[15] animate-core-flash"
            style={{ boxShadow: "inset 0 0 60px 18px rgb(220 38 38 / 0.75)" }}
          />
        ) : null}

        {/* 영웅 · 층 보스 등장 경고 */}
        {warn && mode === "BATTLE" && !endBanner ? (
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

        {/* 웨이브 특성 알림 */}
        {traitBanner && mode === "BATTLE" && !endBanner ? (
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
        {aiming && mode === "BATTLE" ? (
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

        {/* DEPLOY: 웨이브 정보 시트 */}
        {showWaves && deploying ? <WavePreviewSheet stage={stage} onClose={() => setShowWaves(false)} /> : null}

        {/* 정비 단계: 다음 웨이브 예고 */}
        {intermission && hud && stage.waves[hud.activeWave + 1] && !dragging ? (
          bannerCollapsed ? (
            <button
              type="button"
              onClick={() => setBannerCollapsed(false)}
              className="absolute top-1.5 left-1.5 z-10 flex animate-pop-in items-center gap-1 rounded-md border border-amber-400/60 bg-black/85 px-1.5 py-1 text-[10px] font-black text-amber-200"
            >
              <Hammer className="size-3" /> 정비 · 다음 W{hud.activeWave + 2}
              <ChevronDown className="size-3" />
            </button>
          ) : (
            <div className="absolute top-1.5 left-1.5 z-10 w-[340px] animate-pop-in rounded-lg border border-amber-400/60 bg-black/85 px-2 py-1.5 shadow-[0_0_16px_rgb(240_162_58/0.25)]">
              <p className="flex items-center justify-between gap-1 text-[10px] font-black">
                <span className="flex min-w-0 items-center gap-1 text-amber-200">
                  <Trophy className="size-3 shrink-0 text-amber-300" /> 웨이브 {hud.cleared} 클리어! · 정비 시간
                </span>
                <button
                  type="button"
                  aria-label="정비 안내 접기"
                  onClick={() => setBannerCollapsed(true)}
                  className="-my-0.5 flex shrink-0 items-center gap-0.5 rounded border border-stone-600 bg-stone-900 px-1 py-0.5 text-[9.5px] text-stone-300 active:bg-stone-800"
                >
                  접기 <ChevronUp className="size-3" />
                </button>
              </p>
              <p className="mt-0.5 mb-1 flex items-center justify-between text-[9.5px] font-bold">
                <span className="text-ash">
                  다음 웨이브 {hud.activeWave + 2}/{hud.totalWaves}
                </span>
                <span className="text-emerald-300">추가 배치 {bonusText(stage)}</span>
              </p>
              <WaveLineup wave={stage.waves[hud.activeWave + 1]} size="sm" />
            </div>
          )
        ) : null}

        {/* 전투: 일시정지 / 포기 확인 */}
        {mode === "BATTLE" && (paused || confirmQuit) && !endBanner ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65">
            <div className="panel-stone w-[230px] animate-pop-in rounded-xl p-3 text-center">
              {confirmQuit ? (
                <>
                  <Flag className="mx-auto size-6 text-red-400" />
                  <p className="mt-1 text-[14px] font-extrabold text-bone">전투를 포기할까요?</p>
                  <p className="mt-1 text-[10.5px] leading-snug text-ash">
                    패배로 처리되며 쌓인 보상(전원 처치한 웨이브 몫)의 70%만 받습니다.
                  </p>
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

        {/* 전투: 승패 배너 */}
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
              <p className="text-[10.5px] font-bold opacity-80">
                {endBanner === "VICTORY" ? "모든 웨이브를 막아 냈습니다" : "던전 코어가 파괴되었습니다"}
              </p>
            </div>
          </div>
        ) : null}

        {/* 무장 안내 */}
        {armed && !dragging ? (
          <div className="absolute top-2 left-1/2 z-10 flex w-[420px] -translate-x-1/2 animate-pop-in items-center gap-2 rounded-lg border border-amber-400/60 bg-black/85 py-1.5 pr-1.5 pl-2.5 shadow-[0_0_16px_rgb(240_162_58/0.3)]">
            <Move className="size-4 shrink-0 text-amber-300" />
            <p className="min-w-0 flex-1 text-[11px] leading-tight font-bold text-amber-100">
              <span className="text-amber-300">{armed.spec.name}</span>{" "}
              {armed.source.type === "MOVE" ? "— 새 위치를 터치한 채 끌어 놓으세요" : "— 맵을 터치한 채 끌어 배치"}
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

        {/* 드래그 상태 배지 */}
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

        {/* 1-1 튜토리얼: 추천 위치 마커 + 안내 */}
        {tutorial && cam && editable && !showWaves ? (
          <>
            {tutorial.spots.map((sp, i) =>
              sp.done ? null : (
                <TutorialMarker key={i} spot={sp} cam={cam} highlight={dragUi?.name === specOf(sp.ref).name || armed?.spec.key === specOf(sp.ref).key} />
              ),
            )}
            {!armed && !dragging && !selected ? (
              <div className="absolute top-2 left-1/2 z-10 flex w-[460px] -translate-x-1/2 animate-pop-in items-center gap-2 rounded-lg border border-sky-400/60 bg-black/85 py-1.5 pr-1.5 pl-2.5 shadow-[0_0_16px_rgb(56_189_248/0.25)]">
                <Lightbulb className="size-4 shrink-0 text-sky-300" />
                <p className="min-w-0 flex-1 text-[10.5px] leading-tight font-bold text-sky-100">
                  {tutorial.left > 0 ? (
                    <>
                      <span className="text-sky-300">튜토리얼</span> 점선 위치에 같은 카드를 끌어 놓아 보세요 ({tutorial.total - tutorial.left}/{tutorial.total})
                    </>
                  ) : intermission ? (
                    "좋아요! [웨이브 시작]으로 다음 웨이브를 부르세요"
                  ) : (
                    "준비 완료! [전투 시작]을 누르세요 — 웨이브 사이에 추가 배치 안내가 나옵니다"
                  )}
                </p>
                <GameButton className="h-8 px-2.5 text-[11px]" onClick={() => setTutorialHidden(true)}>
                  숨기기
                </GameButton>
              </div>
            ) : null}
          </>
        ) : null}

        {/* 배치 초기화 — 맵 왼쪽 위에 크게 (재도전 시 직전 배치를 비우는 용도) */}
        {deploying && placements.length > 0 && !showWaves ? (
          <button
            type="button"
            onClick={() => {
              setConfirmRecallAll(true);
              buzz(6);
            }}
            // 배치 화면에 들어올 때마다(재도전 포함) 3번 깜빡여 눈에 띄게
            style={{ animationIterationCount: 3 }}
            className={cx(
              "absolute top-3.5 left-2 z-10 flex h-8 animate-pulse-glow items-center gap-1 rounded-lg border border-red-400/70 bg-red-950/85 px-2.5 text-[11.5px] font-black text-red-100 shadow-[0_2px_10px_rgb(0_0_0/0.6)] transition-opacity active:scale-95",
              dragUi && "pointer-events-none opacity-0",
            )}
          >
            <RotateCcw className="size-3.5" /> 배치 초기화
          </button>
        ) : null}

        {/* 배치 도움말 — 잡은 카드의 역할 / 추천 위치 */}
        {tipItem && editable && !showWaves && !selected ? (
          <PlacementTipPanel
            item={tipItem}
            dragging={!!dragUi}
            onClose={() => setTipItem(null)}
          />
        ) : null}

        {/* 배치 개체 미니 팝업 */}
        {selected && cam && editable ? (
          <EntityPopup
            placement={selected}
            cam={cam}
            level={levelOf(selected)}
            difficulty={stage.difficulty}
            unitLevel={selected.ref.kind === "MONSTER" ? (unitLevels[selected.ref.id] ?? 1) : 1}
            trapLevel={selected.ref.kind === "TRAP" ? (trapLevels[selected.ref.id] ?? 1) : 1}
            onMove={deploying ? () => armMove(selected.uid) : undefined}
            onDelay={delayOptions(selected.ref) ? () => cycleDelay(selected.uid) : undefined}
            onRecall={() => recall(selected.uid)}
            onClose={() => setSelectedUid(null)}
          />
        ) : null}
      </div>

      {/* ── 전투 중 하단: 전황 요약 (도크가 슬라이드 아웃된 자리) ── */}
      <BattleSummary
        visible={battling && !intermission}
        hud={hud}
        stage={stage}
        allies={allyBars}
        skills={skillSlots}
        aiming={aiming}
        onSkill={castFrom}
        disabled={endBanner !== null || mode !== "BATTLE"}
      />

      {/* ── 하단 92px: 도크 (전투 시작 시 아래로 슬라이드 아웃) ── */}
      <footer
        className={cx(
          "relative z-20 flex h-[92px] shrink-0 flex-col border-t border-amber-900/50 bg-gradient-to-t from-black to-[#0f0d12] transition-transform duration-300 ease-in",
          battling && !intermission && "pointer-events-none translate-y-full",
        )}
      >
        <div className="flex h-4 shrink-0 items-center justify-between gap-1.5 px-2.5 text-[10px] font-bold">
          <span className={cx("min-w-0 truncate", dragging ? "text-amber-300" : "text-ash")}>
            {dragging
              ? dragUi?.overMap
                ? `${dragUi.name} — 손을 떼면 설치`
                : "도크로 내려 놓으면 취소"
              : intermission
                ? "정비 시간 — 추가 배치 후 [웨이브 시작] · 방금 놓은 개체 탭 → 회수"
                : "카드를 위로 끌어 배치 · 탭 선택 · 개체 탭 → 이동/회수"}
          </span>
          <span className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
            <span className="font-mono text-stone-500 tabular-nums">{deployedAll.length}기 배치</span>

          </span>
        </div>

        <div className="flex min-h-0 flex-1 gap-1.5 px-1.5 pb-1.5">
          <div className="relative flex min-w-0 flex-1">
          <div
            ref={dockScrollRef}
            onScroll={syncDockEdge}
            className={cx(
              "dock-scroll relative flex min-w-0 flex-1 items-stretch gap-1 overflow-x-auto overflow-y-hidden rounded-lg border bg-black/40 p-1 transition-colors",
              dragging && !dragUi?.overMap ? "border-red-500/70 bg-red-950/30" : "border-stone-800",
            )}
            style={{ touchAction: "pan-x" }}
          >
            {sections.map(({ group, items: groupItems }) => (
              <div
                key={group}
                ref={(el) => {
                  if (el) sectionRefs.current.set(group, el);
                  else sectionRefs.current.delete(group);
                }}
                className="flex shrink-0 items-stretch gap-1"
              >
                <QuotaPill group={group} remaining={remaining(group)} limit={limit(group)} />
                {groupItems.map((item) => (
                  <DockCard
                    key={item.spec.key}
                    item={item}
                    disabled={remaining(group) <= 0}
                    limited={remaining(group) > 0 && editable && diversityBlocked(item.spec)}
                    remaining={remaining(group)}
                    total={limit(group)}
                    armed={armed?.source.type === "DOCK" && armed.spec.key === item.spec.key}
                    onPointerDown={dockPointerDown(item)}
                    onPointerMove={dockPointerMove}
                    onPointerUp={dockPointerUp}
                    onPointerCancel={dockPointerCancel}
                  />
                ))}
              </div>
            ))}
          </div>
          {/* 가로 스크롤 힌트: 양 끝 페이드 + 화살표 */}
          <div
            aria-hidden
            className={cx(
              "pointer-events-none absolute inset-y-px left-px w-5 rounded-l-lg bg-gradient-to-r from-black/90 to-transparent transition-opacity",
              dockEdge.left ? "opacity-100" : "opacity-0",
            )}
          />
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

          {intermission && hud ? (
            <GameButton
              variant="primary"
              className="h-full w-[92px] shrink-0 flex-col gap-0.5 text-[12px] leading-tight"
              onClick={beginNextWave}
            >
              <Swords className="size-5" />
              웨이브 {hud.activeWave + 2}
              <br />
              시작
            </GameButton>
          ) : (
            <GameButton
              variant="primary"
              className="h-full w-[92px] shrink-0 flex-col gap-0.5 text-[13px] leading-tight"
              onClick={startBattle}
              disabled={!deploying}
            >
              <Swords className="size-5" />
              전투
              <br />
              시작
            </GameButton>
          )}
        </div>
      </footer>

      {/* ── RESULT: 정지된 전투 Canvas 위 결과 팝업 ── */}
      {mode === "RESULT" ? <ResultOverlay onRetry={retry} /> : null}

      {confirmRecallAll ? (
        <Dialog onClose={() => setConfirmRecallAll(false)}>
          <div className="flex flex-col items-center text-center">
            <RotateCcw className="size-7 text-red-400" />
            <p className="mt-2 text-[15px] font-extrabold text-bone">배치를 초기화할까요?</p>
            <p className="mt-1 text-[12px] leading-snug text-ash">
              배치한 {placements.length}기가 모두 도크로 돌아갑니다.
              <br />
              강화·레벨은 그대로 유지됩니다.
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
        "absolute bottom-1.5 left-1.5 z-10 w-[372px] animate-pop-in rounded-lg border border-sky-400/60 bg-black/90 p-2 shadow-[0_0_16px_rgb(56_189_248/0.25)] transition-opacity",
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
        <span className="ml-auto flex items-center gap-0.5 text-[9.5px] font-bold text-sky-300">
          <Lightbulb className="size-3" /> 배치 도움말
        </span>
      </div>
      <p className="mt-1 text-[10.5px] leading-snug text-bone">{tip.role}</p>
      <p className="mt-0.5 flex gap-1 text-[10.5px] leading-snug text-amber-100">
        <MapPin className="mt-px size-3 shrink-0 text-amber-300" />
        <span>
          <b className="text-amber-300">추천 위치</b> {tip.where}
        </span>
      </p>
      {tip.note ? <p className="mt-0.5 text-[10px] leading-snug text-stone-400">※ {tip.note}</p> : null}
      <div className="mt-1.5 flex items-center gap-1.5">
        <span className="min-w-0 flex-1 text-[10px] leading-tight text-stone-400">카드를 탭한 뒤 위쪽 [도움말]로 다시 볼 수 있어요</span>
        <GameButton variant="primary" className="h-8 w-24 text-[11px]" onClick={onClose}>
          확인
        </GameButton>
      </div>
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
                "touch-hit-y touch-hit-down h-8 w-10 font-mono first:rounded-l-[5px] last:rounded-r-[5px] text-[12.5px] font-black",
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

function BattleSummary({
  visible,
  hud,
  stage,
  allies,
  skills,
  aiming,
  onSkill,
  disabled,
}: {
  visible: boolean;
  hud: BattleHud | null;
  stage: ReturnType<typeof getStage>;
  allies: AllyBar[];
  skills: SkillSlot[];
  aiming: SkillId | null;
  onSkill: (id: SkillId) => void;
  disabled: boolean;
}) {
  const cells: [string, string][] = hud
    ? [
        ["처치", `${hud.kills}`],
        ["남은 적", `${hud.remaining}`],
        ["아군", `${hud.allies}`],
        ["웨이브", `${Math.max(1, hud.activeWave + 1)}/${hud.totalWaves}`],
      ]
    : [];
  return (
    <div
      className={cx(
        "absolute inset-x-0 bottom-0 z-10 flex h-[92px] items-stretch gap-2 border-t border-red-900/40 bg-gradient-to-t from-black to-[#120c0e] px-2.5 py-1.5 transition-opacity duration-300",
        visible ? "opacity-100 delay-200" : "pointer-events-none opacity-0",
      )}
    >
      <div className="grid w-[200px] shrink-0 grid-cols-2 gap-1">
        {cells.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between rounded-md border border-stone-800 bg-black/50 px-1.5">
            <p className="text-[9.5px] font-bold text-ash">{k}</p>
            <p className="font-mono text-[13px] leading-tight font-black text-bone tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1">
        <div className="flex min-w-0 items-center gap-1">
          <span className="shrink-0 text-[9.5px] font-black text-emerald-300">아군 {allies.length}</span>
          <div className="flex min-w-0 flex-1 gap-0.5 overflow-hidden">
            {allies.length === 0 ? <span className="text-[9.5px] text-stone-500">생존한 아군이 없습니다</span> : null}
            {allies.slice(0, 18).map((a) => (
              <div key={a.id} className="w-[22px] shrink-0" title={a.name}>
                <Token icon={iconOf(a.ref)} tone={a.ref.kind === "TRAP" ? "trap" : a.ref.kind === "BOSS" ? "boss" : undefined} size="xs" />
                <div className="mt-px h-[3px] overflow-hidden rounded-full bg-black/80">
                  <div
                    className={cx("h-full", a.ratio > 0.5 ? "bg-emerald-400" : a.ratio > 0.25 ? "bg-amber-400" : "bg-red-500")}
                    style={{ width: `${a.ratio * 100}%` }}
                  />
                </div>
              </div>
            ))}
            {allies.length > 18 ? <span className="self-center text-[9.5px] font-bold text-stone-400">+{allies.length - 18}</span> : null}
          </div>
        </div>
        {hud && stage.waves[hud.activeWave] ? (
          <div className="flex min-w-0 items-start gap-1">
            <span className="mt-px shrink-0 text-[9.5px] font-black text-red-300">이번 웨이브</span>
            <WaveLineup wave={stage.waves[hud.activeWave]} size="sm" className="min-w-0" />
          </div>
        ) : null}
        <p className="text-[9.5px] font-bold text-stone-500">
          {hud && hud.activeWave < hud.totalWaves - 1 ? "웨이브를 막으면 정비 시간 + 추가 배치 슬롯" : "마지막 웨이브 — 코어를 지켜라"}
        </p>
      </div>
      {skills.length ? (
        <div className="flex shrink-0 items-center gap-1.5 pr-9">
          {skills.map((k) => {
            const def = SKILLS[k.id];
            const ready = !k.used && k.readyIn <= 0 && hud?.phase === "WAVE";
            return (
              <button
                key={k.id}
                type="button"
                disabled={disabled || k.used}
                onClick={() => onSkill(k.id)}
                className={cx(
                  "relative flex h-[76px] w-[64px] flex-col items-center justify-center gap-0.5 overflow-hidden rounded-lg border-2 text-center transition-transform active:scale-95",
                  k.used
                    ? "border-stone-800 bg-stone-950 text-stone-600"
                    : aiming === k.id
                      ? "border-violet-300 bg-violet-800/70 text-white shadow-[0_0_14px_rgb(167_139_250/0.7)]"
                      : ready
                        ? "animate-pulse-glow border-violet-400 bg-violet-950/80 text-violet-50"
                        : "border-stone-700 bg-black/60 text-stone-300",
                )}
              >
                <Sparkles className={cx("size-5", ready ? "text-violet-300" : "text-stone-500")} />
                <span className="text-[10.5px] leading-none font-black">{def.name}</span>
                <span className="font-mono text-[9.5px] leading-none font-bold">
                  {k.used ? "사용함" : k.readyIn > 0 ? (
                    <span className="flex items-center gap-0.5">
                      <Timer className="size-2.5" />
                      {k.readyIn}s
                    </span>
                  ) : hud?.phase === "WAVE" ? "준비 완료" : "웨이브 중"}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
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

function QuotaPill({ group, remaining, limit }: { group: QuotaGroup; remaining: number; limit: number }) {
  return (
    <div
      className={cx(
        "flex w-[30px] shrink-0 flex-col items-center justify-center gap-1 rounded-md border text-center",
        GROUP_CHIP[group],
        limit === 0 && "opacity-40",
      )}
    >
      <span className="text-[9.5px] leading-none font-black">{GROUP_LABEL[group]}</span>
      <span className="font-mono text-[10px] leading-none font-black tabular-nums">
        {remaining}/{limit}
      </span>
    </div>
  );
}

function DockCard({
  item,
  disabled,
  limited,
  remaining,
  total,
  armed,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: {
  item: DockItem;
  disabled: boolean;
  /** 골고루 배치 규칙으로 지금은 더 놓을 수 없음 */
  limited: boolean;
  remaining: number;
  total: number;
  armed: boolean;
  onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: (e: ReactPointerEvent<HTMLButtonElement>) => void;
}) {
  const { spec, ref } = item;
  const Icon = iconOf(ref);
  const boss = spec.group === "boss";
  const tier = spec.group !== "trap" && spec.group !== "boss" ? spec.group : undefined;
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
        // 누르는 즉시 눌림 반응 (축소 + 밝게) — 드래그·탭 판정 전에도 손끝 반응
        "relative flex w-[60px] shrink-0 flex-col items-center justify-between rounded-lg border px-0.5 pt-1 pb-0.5 transition-[transform,translate,scale,opacity,filter] duration-100 active:scale-[0.92] active:border-amber-300/80 active:brightness-125",
        boss
          ? "border-yellow-300/90 bg-gradient-to-b from-yellow-700/60 via-amber-900/60 to-stone-950 shadow-[0_0_12px_rgb(250_204_21/0.4)]"
          : "border-stone-700/80 bg-gradient-to-b from-stone-800/80 to-stone-950",
        armed && "-translate-y-1 border-amber-300 shadow-[0_0_14px_rgb(251_191_36/0.6)]",
        disabled && "opacity-40 grayscale",
        limited && "opacity-55",
      )}
    >
      {limited ? (
        <span className="absolute top-0.5 right-0.5 z-10 rounded bg-red-600/90 px-0.5 text-[9px] leading-tight font-black text-white">
          제한
        </span>
      ) : null}
      {boss ? (
        <span className="absolute -top-px left-1/2 -translate-x-1/2 rounded-b bg-yellow-400 px-1 text-[9px] leading-tight font-black whitespace-nowrap text-yellow-950">
          보스 {remaining}/{total}
        </span>
      ) : null}
      <Token
        icon={Icon}
        tier={tier}
        tone={boss ? "boss" : spec.group === "trap" ? "trap" : undefined}
        size="sm"
        className={cx(boss && "mt-1.5 border-yellow-300 from-yellow-700/80")}
      />
      <span className="w-full truncate text-center text-[10px] leading-tight font-bold text-bone">{spec.name}</span>
      <span className="flex w-full items-center justify-between px-0.5 text-[9px] leading-none font-bold">
        <span className={tier ? TIER_STYLE[tier].text : boss ? "text-yellow-200" : "text-orange-300"}>
          {item.level !== null ? `Lv.${item.level}` : "무료"}
        </span>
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
  difficulty,
  unitLevel,
  trapLevel,
  onMove,
  onDelay,
  onRecall,
  onClose,
}: {
  placement: Placement;
  cam: Camera;
  level: string;
  difficulty: "NORMAL" | "ADVANCED";
  unitLevel: number;
  trapLevel: number;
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
    const s = monsterStatsAt(ref.id, unitLevel);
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
    tag = d.singleUse ? "1회성 · 자동 복구" : "터렛 · 파괴 가능";
    desc = d.description;
  } else {
    const d = ALLY_BOSSES[ref.id];
    const s = allyBossStatsAt(ref.id, difficulty);
    stats = [
      ["HP", fmt(s.hp)],
      ["ATK", fmt(s.atk)],
      ["ASPD", s.aspd.toFixed(2)],
    ];
    tag = d.isImmobile ? "아군 보스 · 고정" : "아군 보스 · 무료 슬롯";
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
            {spec.name} <span className="text-[10px] text-amber-300">{level}</span>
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
          <Undo2 className="size-3.5" /> 회수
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
