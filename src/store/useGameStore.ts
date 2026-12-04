/**
 * Dungeon Maker v3 — 전역 게임 스토어 (Zustand)
 * 기준 문서: docs/SPEC_V3.md §1.2(씬 머신), §2.2(개방), §4.4(보상·경험치·별), §4.5(강화), §5.4(덱), §6(해금·진화 분기), §7(군주), §11(유물), §12(일일 임무)
 *
 * - 씬 머신: currentScene + 0.2초 페이드(transitioning). 상단 탭 / URL 라우팅 없음.
 * - 세이브: SaveData 필드만 localStorage `dungeon_maker_v3_save` 에 자동 저장 (persist 미들웨어).
 *   v2 세이브(`dungeon_maker_v2_save`)는 건드리지 않는다 — v3 는 새 게임으로 시작한다.
 *   SSR 하이드레이션 불일치를 막기 위해 skipHydration — LOADING 씬에서 `hydrate()` 를 호출한다.
 * - 해금은 상위 개체를 '새로 여는 것'이며 하위 개체를 소모하는 조합이 아니다. 진화 분기도 재료를 쓰지 않는다.
 */

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import {
  ALLY_BOSSES,
  ALLY_BOSS_IDS,
  BRANCHES,
  BRANCH_COST,
  BRANCH_RESET_COST,
  DECK_MONSTER_SLOTS,
  DECK_TRAP_SLOTS,
  LORD_MAX_LEVEL,
  MONSTERS,
  MONSTER_IDS,
  SCENE_FADE_SEC,
  TRAPS,
  TRAP_IDS,
  UNLOCK_LEVEL,
  UNSUMMONED_XP_RATIO,
  addXp,
  lordTrainCost,
  maxUnitLevel,
  nextEvolution,
  rewardMultiplier,
  stageReward,
  stageXp,
  trapUpgradeCost,
  unitTrainCost,
  xpToNext,
  type Reward,
  type UpgradeCost,
} from "../data/balance";
import {
  DAILY_MISSIONS,
  DAILY_STONE_REWARD,
  applyBattleToDaily,
  currentDaily,
  dailyGoldReward,
  dailyMissionsFor,
  freshDaily,
  starChecks,
  starCount,
  type BattleStats,
  type StarCheck,
} from "../data/missions";
import { MAX_EQUIPPED_RELICS, RELICS, RELIC_FX, relicsEarned } from "../data/relics";
import {
  battleReportFor,
  chapterOf,
  getStage,
  isLordConditionMet,
  isMonsterConditionMet,
  isStageCleared,
  isStageUnlocked,
  isTrapConditionMet,
  stageKey,
  unlocksOnFirstClear,
} from "../data/stages";
import type {
  AllyBossId,
  BranchChoice,
  DailyMissionId,
  Deck,
  Difficulty,
  GameSettings,
  MonsterId,
  OverlayModal,
  PlacedEntity,
  RelicId,
  SaveData,
  Scene,
  StageKey,
  TrapId,
} from "../types/game";

/* ------------------------------------------------------------------ */
/* 상수                                                                 */
/* ------------------------------------------------------------------ */

export const SAVE_STORAGE_KEY = "dungeon_maker_v3_save";
/** v3 1: 실시간 지휘 디펜스 개편 (새 키) */
export const SAVE_VERSION = 1;

/** 씬 페이드 전환 시간 (ms) — SPEC §1.2 0.2초 */
export const SCENE_FADE_MS = SCENE_FADE_SEC * 1000;

/**
 * 허용되는 씬 전환 (SPEC §1.2 흐름 + 뒤로가기)
 * LOADING -> TITLE -> STAGE_SELECT -> BARRACKS <-> DEPLOY -> BATTLE -> RESULT
 */
export const SCENE_TRANSITIONS: Record<Scene, readonly Scene[]> = {
  LOADING: ["TITLE"],
  TITLE: ["STAGE_SELECT"],
  STAGE_SELECT: ["TITLE", "BARRACKS", "DEPLOY"],
  BARRACKS: ["STAGE_SELECT", "DEPLOY"],
  DEPLOY: ["BARRACKS", "BATTLE", "STAGE_SELECT"],
  BATTLE: ["RESULT"],
  RESULT: ["STAGE_SELECT", "BARRACKS", "DEPLOY"],
};

/** DEPLOY → BATTLE 심리스, BATTLE → RESULT 도 Canvas 를 유지한 채 결과 팝업만 띄운다 */
const SEAMLESS_TRANSITIONS: ReadonlyArray<[Scene, Scene]> = [
  ["DEPLOY", "BATTLE"],
  ["BATTLE", "RESULT"],
];

const DEFAULT_SETTINGS: GameSettings = {
  battleSpeed: 1,
  muted: false,
  bgmVolume: 0.7,
  sfxVolume: 0.8,
  vibration: true,
  screenFx: true,
};

export const INITIAL_DECK: Deck = {
  monsters: ["goblin", "mud-golem", "skeleton", "spider", "bat"],
  traps: ["arrow-turret", "mine"],
  lord: "fenrir",
};

/* ------------------------------------------------------------------ */
/* 타입                                                                 */
/* ------------------------------------------------------------------ */

export interface StageRef {
  difficulty: Difficulty;
  index: number;
}

/** RESULT 씬 / 토스트용 해금 알림 */
export type UnlockNotice =
  | { kind: "MONSTER"; id: MonsterId }
  | { kind: "TRAP"; id: TrapId }
  | { kind: "LORD"; id: AllyBossId }
  | { kind: "STAGE"; key: StageKey }
  | { kind: "AWAKENING"; id: MonsterId }
  | { kind: "BRANCH_READY"; id: MonsterId }
  | { kind: "RELIC_READY"; id: RelicId };

export type ActionFailReason =
  | "LOCKED"
  | "MAX_LEVEL"
  | "NOT_ENOUGH_GOLD"
  | "NOT_ENOUGH_MAGIC_STONE"
  | "NO_STAGE"
  | "STAGE_LOCKED"
  | "NOT_CLEARED"
  | "NOT_READY"
  | "DECK_FULL"
  | "DECK_MIN";

export type ActionResult<T = object> = ({ ok: true } & T) | { ok: false; reason: ActionFailReason };

export interface UpgradeOutcome {
  newLevel: number;
  cost: UpgradeCost;
  unlocked: UnlockNotice[];
}

export type BattleRef = { kind: "MONSTER"; id: MonsterId } | { kind: "TRAP"; id: TrapId } | { kind: "BOSS"; id: AllyBossId };

/** RESULT 팝업용 전투 통계 (비영속) */
export interface BattleSummary {
  kills: number;
  totalEnemies: number;
  leaks: number;
  coreHp: number;
  coreMaxHp: number;
  durationSec: number;
  totalDamage: number;
  mvp: { ref: BattleRef; name: string; dealt: number; kills: number } | null;
}

/** 경험치 획득 결과 (RESULT 표시용) */
export interface XpGain {
  ref: { kind: "MONSTER"; id: MonsterId } | { kind: "BOSS"; id: AllyBossId };
  xp: number;
  fromLevel: number;
  toLevel: number;
}

export interface StageOutcome {
  stage: StageRef;
  victory: boolean;
  firstClear: boolean;
  multiplier: number;
  reward: Reward;
  /** 패배 시 진행률 (0~1) */
  progressRatio?: number;
  /** 1~7층 승리 시 RESULT 상단 1줄 전황 */
  battleReport?: string;
  stars: number;
  starChecks: StarCheck[];
  prevStars: number;
  /** 착용 유물 보상 보너스 문구 */
  bonusNote?: string;
  xp: XpGain[];
  unlocked: UnlockNotice[];
}

type SaveFields = Omit<SaveData, "version" | "createdAt" | "updatedAt"> & {
  createdAt: string;
  updatedAt: string;
};

export interface GameState extends SaveFields {
  /* 씬 머신 */
  currentScene: Scene;
  pendingScene: Scene | null;
  transitioning: boolean;
  overlay: OverlayModal | null;

  /* 세이브 메타 */
  hydrated: boolean;
  confirmingNewGame: boolean;

  /* 진행 컨텍스트 (비영속) */
  selectedStage: StageRef | null;
  lastResult: StageOutcome | null;
  lastBattle: BattleSummary | null;
  newlyUnlocked: UnlockNotice[];

  changeScene: (scene: Scene, opts?: { instant?: boolean; stage?: StageRef }) => boolean;
  openOverlay: (modal: OverlayModal) => void;
  closeOverlay: () => void;

  /* 세이브 */
  hydrate: () => Promise<void>;
  hasProgress: () => boolean;
  requestNewGame: () => boolean;
  confirmNewGame: () => void;
  cancelNewGame: () => void;
  resetSave: () => void;
  updateSettings: (patch: Partial<GameSettings>) => void;
  saveDeployment: (key: StageKey, entities: PlacedEntity[]) => void;
  recordBattleSummary: (summary: BattleSummary) => void;
  markStoryCardSeen: (key: StageKey) => void;
  /** 가이드 카드를 본 것으로 기록 */
  markGuideSeen: (id: string) => void;
  /** 설정 › 튜토리얼 다시 보기 */
  resetGuides: () => void;

  /* 육성 */
  /** 골드 훈련: 다음 레벨까지 남은 경험치를 골드로 채운다 */
  trainUnit: (id: MonsterId) => ActionResult<UpgradeOutcome>;
  trainLord: (id: AllyBossId) => ActionResult<UpgradeOutcome>;
  chooseBranch: (id: MonsterId, branch: BranchChoice) => ActionResult;
  resetBranch: (id: MonsterId) => ActionResult;
  upgradeTrap: (id: TrapId) => ActionResult<UpgradeOutcome>;

  /* 덱 */
  toggleDeckMonster: (id: MonsterId) => ActionResult;
  toggleDeckTrap: (id: TrapId) => ActionResult;
  setLord: (id: AllyBossId) => ActionResult;

  /* 스테이지 */
  selectStage: (stage: StageRef) => boolean;
  /** 전투 종료 — 승리/패배 공통 (보상 · 경험치 · 별 · 일일 임무) */
  finishStage: (victory: boolean, stats: BattleStats, progressRatio: number, stage?: StageRef) => ActionResult<StageOutcome>;

  /* 유물 · 일일 임무 */
  claimRelic: (id: RelicId) => ActionResult<{ showHint: boolean }>;
  toggleRelic: (id: RelicId) => boolean;
  claimDaily: (id: DailyMissionId) => ActionResult<{ gold: number; magicStone: number }>;

  /* 알림 큐 */
  shiftUnlockNotice: () => UnlockNotice | undefined;
  clearUnlockNotices: () => void;
}

/* ------------------------------------------------------------------ */
/* 초기 세이브                                                           */
/* ------------------------------------------------------------------ */

export function createInitialSave(now: string = new Date().toISOString()): SaveFields {
  const unitLevels: SaveData["unitLevels"] = {};
  for (const id of MONSTER_IDS) if (MONSTERS[id].unlock.kind === "INITIAL") unitLevels[id] = 1;
  const trapLevels: SaveData["trapLevels"] = {};
  for (const id of TRAP_IDS) if (TRAPS[id].unlock.kind === "INITIAL") trapLevels[id] = 1;
  const lordLevels: SaveData["lordLevels"] = {};
  for (const id of ALLY_BOSS_IDS) if (ALLY_BOSSES[id].unlock.kind === "INITIAL") lordLevels[id] = 1;
  return {
    createdAt: now,
    updatedAt: now,
    gold: 0,
    magicStone: 0,
    unitLevels,
    unitXp: {},
    unitBranches: {},
    trapLevels,
    lordLevels,
    lordXp: {},
    deck: { monsters: [...INITIAL_DECK.monsters], traps: [...INITIAL_DECK.traps], lord: INITIAL_DECK.lord },
    stageRecords: {},
    lastDeployments: {},
    seenStoryCards: [],
    settings: { ...DEFAULT_SETTINGS },
    claimedRelics: [],
    equippedRelics: [],
    relicHintSeen: false,
    seenGuides: [],
    daily: freshDaily(),
  };
}

/** 배속은 1x · 1.5x · 2x 만 (옛 세이브의 3x → 2x) */
function sanitizeSettings(st: GameSettings): GameSettings {
  const v = Number(st.battleSpeed);
  const battleSpeed: GameSettings["battleSpeed"] = v >= 2 ? 2 : v >= 1.5 ? 1.5 : 1;
  return { ...st, battleSpeed };
}

/** 일반 + 영웅 전체 별 합계 */
export function totalStars(save: Pick<SaveData, "stageRecords">): number {
  return Object.values(save.stageRecords).reduce((n, r) => n + (r?.stars ?? 0), 0);
}

/** 개방한 최고 챕터 (일일 임무 보상 기준) */
export function highestChapter(save: Pick<SaveData, "stageRecords">): number {
  let best = 1;
  for (let i = 1; i <= 40; i++) if (isStageUnlocked(save, "NORMAL", i)) best = chapterOf(i);
  return best;
}

/** 진화 분기를 고를 수 있는지 (Lv.10, 정예 제외, 아직 미선택) */
export function canChooseBranch(save: Pick<SaveData, "unitLevels" | "unitBranches">, id: MonsterId): boolean {
  return MONSTERS[id].tier !== "ELITE" && (save.unitLevels[id] ?? 0) >= UNLOCK_LEVEL && !save.unitBranches[id] && !!BRANCHES[id];
}

/** 착용 유물 보상 보너스 (고블린 금고 · 마석 저울) */
function relicReward(reward: Reward, relics: readonly RelicId[]): { reward: Reward; note?: string } {
  const g = relics.includes("goblin-vault");
  const m = relics.includes("mana-scale");
  if (!g && !m) return { reward };
  return {
    reward: {
      ...reward,
      gold: g ? Math.round(reward.gold * (1 + RELIC_FX.goldBonus)) : reward.gold,
      magicStone: m ? Math.round(reward.magicStone * (1 + RELIC_FX.manaBonus)) : reward.magicStone,
    },
    note: [g ? `${RELICS["goblin-vault"].name} 골드 +15%` : "", m ? `${RELICS["mana-scale"].name} 마력석 +15%` : ""].filter(Boolean).join(" · "),
  };
}

const SAVE_KEYS = Object.keys(createInitialSave()) as (keyof SaveFields)[];

function pickSave(state: GameState): SaveFields {
  const out = {} as Record<string, unknown>;
  for (const k of SAVE_KEYS) out[k] = state[k];
  return out as SaveFields;
}

/* ------------------------------------------------------------------ */
/* 해금 동기화                                                           */
/* ------------------------------------------------------------------ */

/** 조건을 충족했지만 아직 열리지 않은 몬스터/함정/군주를 Lv.1 로 해금한다 */
function syncUnlocks(save: SaveFields): {
  unitLevels: SaveData["unitLevels"];
  trapLevels: SaveData["trapLevels"];
  lordLevels: SaveData["lordLevels"];
  notices: UnlockNotice[];
} {
  const unitLevels = { ...save.unitLevels };
  const trapLevels = { ...save.trapLevels };
  const lordLevels = { ...save.lordLevels };
  const notices: UnlockNotice[] = [];
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of MONSTER_IDS) {
      if (unitLevels[id] !== undefined) continue;
      if (isMonsterConditionMet({ stageRecords: save.stageRecords, unitLevels }, id)) {
        unitLevels[id] = 1;
        notices.push({ kind: "MONSTER", id });
        changed = true;
      }
    }
  }
  for (const id of TRAP_IDS) {
    if (trapLevels[id] !== undefined) continue;
    if (isTrapConditionMet(save, id)) {
      trapLevels[id] = 1;
      notices.push({ kind: "TRAP", id });
    }
  }
  for (const id of ALLY_BOSS_IDS) {
    if (lordLevels[id] !== undefined) continue;
    if (isLordConditionMet(save, id)) {
      lordLevels[id] = 1;
      notices.push({ kind: "LORD", id });
    }
  }
  return { unitLevels, trapLevels, lordLevels, notices };
}

/** 레벨 상승에 따른 해금 (Lv.10 → 상위 몬스터 · 진화 분기 · 정예 각성) */
function levelUpNotices(id: MonsterId, from: number, to: number, unitLevels: SaveData["unitLevels"]): UnlockNotice[] {
  const out: UnlockNotice[] = [];
  if (from >= UNLOCK_LEVEL || to < UNLOCK_LEVEL) return out;
  const def = MONSTERS[id];
  if (def.tier === "ELITE") {
    if (def.awakening) out.push({ kind: "AWAKENING", id });
    return out;
  }
  out.push({ kind: "BRANCH_READY", id });
  const next = nextEvolution(id);
  if (next && unitLevels[next] === undefined) {
    unitLevels[next] = 1;
    out.push({ kind: "MONSTER", id: next });
  }
  return out;
}

function clampRatio(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(1, Math.max(0, v));
}

function isValidStage(s: StageRef | null | undefined): s is StageRef {
  return !!s && (s.difficulty === "NORMAL" || s.difficulty === "ADVANCED") && Number.isInteger(s.index);
}

/** 덱 정리: 해금되지 않은 카드 제거, 비면 초기 덱으로 */
function sanitizeDeck(deck: Partial<Deck> | undefined, save: Pick<SaveData, "unitLevels" | "trapLevels" | "lordLevels">): Deck {
  const monsters = (Array.isArray(deck?.monsters) ? deck!.monsters : []).filter((m) => m in MONSTERS && save.unitLevels[m] !== undefined);
  const traps = (Array.isArray(deck?.traps) ? deck!.traps : []).filter((t) => t in TRAPS && save.trapLevels[t] !== undefined);
  const lord = deck?.lord && deck.lord in ALLY_BOSSES && save.lordLevels[deck.lord] !== undefined ? deck.lord : "fenrir";
  return {
    monsters: [...new Set(monsters)].slice(0, DECK_MONSTER_SLOTS).length ? [...new Set(monsters)].slice(0, DECK_MONSTER_SLOTS) : [...INITIAL_DECK.monsters],
    traps: [...new Set(traps)].slice(0, DECK_TRAP_SLOTS),
    lord,
  };
}

/* ------------------------------------------------------------------ */
/* 스토어                                                               */
/* ------------------------------------------------------------------ */

let fadeTimer: ReturnType<typeof setTimeout> | null = null;

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => {
      const touch = () => ({ updatedAt: new Date().toISOString() });

      const resolveStage = (stage?: StageRef): StageRef | null => {
        const s = stage ?? get().selectedStage;
        return isValidStage(s) ? s : null;
      };

      const fadeTo = (scene: Scene, extra: Partial<GameState> = {}) => {
        set({ pendingScene: scene, transitioning: true });
        if (fadeTimer) clearTimeout(fadeTimer);
        fadeTimer = setTimeout(() => {
          fadeTimer = null;
          set({ currentScene: scene, pendingScene: null, transitioning: false, overlay: null, ...extra });
        }, SCENE_FADE_MS);
      };

      return {
        ...createInitialSave(),

        currentScene: "LOADING",
        pendingScene: null,
        transitioning: false,
        overlay: null,

        hydrated: false,
        confirmingNewGame: false,

        selectedStage: null,
        lastResult: null,
        lastBattle: null,
        newlyUnlocked: [],

        /* ---------------- 씬 ---------------- */

        changeScene: (scene, opts) => {
          const { currentScene, transitioning } = get();
          if (transitioning || scene === currentScene) return false;
          if (!SCENE_TRANSITIONS[currentScene].includes(scene)) return false;

          let extra: Partial<GameState> = {};
          if (opts?.stage) {
            if (!isValidStage(opts.stage) || !isStageUnlocked(get(), opts.stage.difficulty, opts.stage.index)) return false;
            extra = { selectedStage: { ...opts.stage } };
          } else if (scene === "STAGE_SELECT" || (currentScene === "RESULT" && scene === "BARRACKS")) {
            extra = { selectedStage: null };
          }

          const seamless = SEAMLESS_TRANSITIONS.some(([a, b]) => a === currentScene && b === scene);
          if (opts?.instant || seamless) {
            set({ currentScene: scene, pendingScene: null, transitioning: false, overlay: null, ...extra });
            return true;
          }
          fadeTo(scene, extra);
          return true;
        },

        openOverlay: (modal) => {
          // 일일 임무를 열 때 날짜가 바뀌었으면 새 임무로
          if (modal === "MISSIONS") set((s) => ({ daily: currentDaily(s.daily) }));
          set({ overlay: modal });
        },
        closeOverlay: () => set({ overlay: null }),

        /* ---------------- 세이브 ---------------- */

        hydrate: async () => {
          if (get().hydrated) return;
          await useGameStore.persist.rehydrate();
          const synced = syncUnlocks(pickSave(get()));
          const st = get();
          set({
            unitLevels: synced.unitLevels,
            trapLevels: synced.trapLevels,
            lordLevels: synced.lordLevels,
            deck: sanitizeDeck(st.deck, { ...synced }),
            equippedRelics: st.equippedRelics.filter((r) => st.claimedRelics.includes(r)).slice(0, MAX_EQUIPPED_RELICS),
            daily: currentDaily(st.daily),
            hydrated: true,
          });
        },

        hasProgress: () => {
          const s = get();
          return (
            Object.keys(s.stageRecords).length > 0 ||
            s.gold > 0 ||
            s.magicStone > 0 ||
            Object.values(s.unitLevels).some((lv) => (lv ?? 0) > 1) ||
            Object.values(s.unitXp).some((xp) => (xp ?? 0) > 0) ||
            Object.values(s.trapLevels).some((lv) => (lv ?? 0) > 1)
          );
        },

        requestNewGame: () => {
          if (get().hasProgress()) {
            set({ confirmingNewGame: true });
            return false;
          }
          get().confirmNewGame();
          return true;
        },

        confirmNewGame: () =>
          set({
            ...createInitialSave(),
            confirmingNewGame: false,
            selectedStage: null,
            lastResult: null,
            lastBattle: null,
            newlyUnlocked: [],
          }),

        cancelNewGame: () => set({ confirmingNewGame: false }),
        resetSave: () => {
          get().confirmNewGame();
          if (get().currentScene === "TITLE") set({ overlay: null });
          else fadeTo("TITLE");
        },

        updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch }, ...touch() })),

        recordBattleSummary: (summary) => set({ lastBattle: summary }),

        markGuideSeen: (id) => set((s) => (s.seenGuides.includes(id) ? {} : { seenGuides: [...s.seenGuides, id], ...touch() })),
        resetGuides: () => set({ seenGuides: [], ...touch() }),

        saveDeployment: (key, entities) =>
          set((s) => ({ lastDeployments: { ...s.lastDeployments, [key]: entities }, ...touch() })),

        markStoryCardSeen: (key) =>
          set((s) => (s.seenStoryCards.includes(key) ? s : { seenStoryCards: [...s.seenStoryCards, key], ...touch() })),

        /* ---------------- 육성 ---------------- */

        trainUnit: (id) => {
          const s = get();
          const lv = s.unitLevels[id];
          if (lv === undefined) return { ok: false, reason: "LOCKED" };
          const cost = unitTrainCost(MONSTERS[id].tier, lv, s.unitXp[id] ?? 0);
          if (cost === null) return { ok: false, reason: "MAX_LEVEL" };
          if (s.gold < cost) return { ok: false, reason: "NOT_ENOUGH_GOLD" };
          const newLevel = lv + 1;
          const unitLevels = { ...s.unitLevels, [id]: newLevel };
          const unlocked = levelUpNotices(id, lv, newLevel, unitLevels);
          set({
            gold: s.gold - cost,
            unitLevels,
            unitXp: { ...s.unitXp, [id]: 0 },
            newlyUnlocked: [...s.newlyUnlocked, ...unlocked],
            ...touch(),
          });
          return { ok: true, newLevel, cost: { gold: cost, magicStone: 0 }, unlocked };
        },

        trainLord: (id) => {
          const s = get();
          const lv = s.lordLevels[id];
          if (lv === undefined) return { ok: false, reason: "LOCKED" };
          const cost = lordTrainCost(lv, s.lordXp[id] ?? 0);
          if (cost === null) return { ok: false, reason: "MAX_LEVEL" };
          if (s.gold < cost) return { ok: false, reason: "NOT_ENOUGH_GOLD" };
          set({ gold: s.gold - cost, lordLevels: { ...s.lordLevels, [id]: lv + 1 }, lordXp: { ...s.lordXp, [id]: 0 }, ...touch() });
          return { ok: true, newLevel: lv + 1, cost: { gold: cost, magicStone: 0 }, unlocked: [] };
        },

        chooseBranch: (id, branch) => {
          const s = get();
          if (!canChooseBranch(s, id)) return { ok: false, reason: s.unitBranches[id] ? "MAX_LEVEL" : "NOT_READY" };
          const cost = BRANCH_COST[MONSTERS[id].tier];
          if (s.magicStone < cost) return { ok: false, reason: "NOT_ENOUGH_MAGIC_STONE" };
          set({ magicStone: s.magicStone - cost, unitBranches: { ...s.unitBranches, [id]: branch }, ...touch() });
          return { ok: true };
        },

        resetBranch: (id) => {
          const s = get();
          if (!s.unitBranches[id]) return { ok: false, reason: "NOT_READY" };
          if (s.magicStone < BRANCH_RESET_COST) return { ok: false, reason: "NOT_ENOUGH_MAGIC_STONE" };
          const unitBranches = { ...s.unitBranches };
          delete unitBranches[id];
          set({ magicStone: s.magicStone - BRANCH_RESET_COST, unitBranches, ...touch() });
          return { ok: true };
        },

        upgradeTrap: (id) => {
          const s = get();
          const lv = s.trapLevels[id];
          if (lv === undefined) return { ok: false, reason: "LOCKED" };
          const cost = trapUpgradeCost(lv);
          if (!cost) return { ok: false, reason: "MAX_LEVEL" };
          if (s.gold < cost.gold) return { ok: false, reason: "NOT_ENOUGH_GOLD" };
          if (s.magicStone < cost.magicStone) return { ok: false, reason: "NOT_ENOUGH_MAGIC_STONE" };
          const newLevel = lv + 1;
          set({
            gold: s.gold - cost.gold,
            magicStone: s.magicStone - cost.magicStone,
            trapLevels: { ...s.trapLevels, [id]: newLevel },
            ...touch(),
          });
          return { ok: true, newLevel, cost, unlocked: [] };
        },

        /* ---------------- 덱 ---------------- */

        toggleDeckMonster: (id) => {
          const s = get();
          if (s.unitLevels[id] === undefined) return { ok: false, reason: "LOCKED" };
          const has = s.deck.monsters.includes(id);
          if (has && s.deck.monsters.length <= 1) return { ok: false, reason: "DECK_MIN" };
          if (!has && s.deck.monsters.length >= DECK_MONSTER_SLOTS) return { ok: false, reason: "DECK_FULL" };
          const monsters = has ? s.deck.monsters.filter((m) => m !== id) : [...s.deck.monsters, id];
          set({ deck: { ...s.deck, monsters }, ...touch() });
          return { ok: true };
        },

        toggleDeckTrap: (id) => {
          const s = get();
          if (s.trapLevels[id] === undefined) return { ok: false, reason: "LOCKED" };
          const has = s.deck.traps.includes(id);
          if (!has && s.deck.traps.length >= DECK_TRAP_SLOTS) return { ok: false, reason: "DECK_FULL" };
          const traps = has ? s.deck.traps.filter((t) => t !== id) : [...s.deck.traps, id];
          set({ deck: { ...s.deck, traps }, ...touch() });
          return { ok: true };
        },

        setLord: (id) => {
          const s = get();
          if (s.lordLevels[id] === undefined) return { ok: false, reason: "LOCKED" };
          set({ deck: { ...s.deck, lord: id }, ...touch() });
          return { ok: true };
        },

        /* ---------------- 스테이지 ---------------- */

        selectStage: (stage) => {
          if (!isValidStage(stage) || !isStageUnlocked(get(), stage.difficulty, stage.index)) return false;
          set({ selectedStage: { ...stage } });
          return true;
        },

        finishStage: (victory, stats, progressRatio, stageArg) => {
          const stage = resolveStage(stageArg);
          if (!stage) return { ok: false, reason: "NO_STAGE" };
          const s = get();
          const { difficulty, index } = stage;
          if (!isStageUnlocked(s, difficulty, index)) return { ok: false, reason: "STAGE_LOCKED" };
          const def = getStage(difficulty, index);
          const key = stageKey(difficulty, index);
          const firstClear = victory && !isStageCleared(s, difficulty, index);
          const ratio = clampRatio(progressRatio);
          const rewardInput = { stage: index, difficulty, victory, firstClear, waveClearRatio: ratio };
          const { reward, note: bonusNote } = relicReward(stageReward(rewardInput), s.equippedRelics);
          const multiplier = rewardMultiplier(rewardInput);
          const now = new Date().toISOString();
          const prev = s.stageRecords[key];
          const checks = starChecks(def, victory, stats);
          const stars = starCount(def, victory, stats);

          const stageRecords = victory
            ? {
                ...s.stageRecords,
                [key]: {
                  cleared: true,
                  clearCount: (prev?.clearCount ?? 0) + 1,
                  firstClearedAt: prev?.firstClearedAt ?? now,
                  stars: Math.max(prev?.stars ?? 0, stars),
                },
              }
            : s.stageRecords;

          /* 경험치: 소환한 덱 몬스터 100% · 소환하지 않은 덱 몬스터 25% · 군주 100% */
          const baseXp = stageXp(rewardInput);
          const unitLevels = { ...s.unitLevels };
          const unitXp = { ...s.unitXp };
          const lordLevels = { ...s.lordLevels };
          const lordXp = { ...s.lordXp };
          const xp: XpGain[] = [];
          const unlocked: UnlockNotice[] = [];
          for (const id of s.deck.monsters) {
            const lv = unitLevels[id];
            if (lv === undefined) continue;
            const gain = Math.round(baseXp * ((stats.summoned[id] ?? 0) > 0 ? 1 : UNSUMMONED_XP_RATIO));
            const r = addXp(lv, unitXp[id] ?? 0, gain, maxUnitLevel(MONSTERS[id].tier));
            unitLevels[id] = r.lv;
            unitXp[id] = r.xp;
            xp.push({ ref: { kind: "MONSTER", id }, xp: gain, fromLevel: lv, toLevel: r.lv });
            unlocked.push(...levelUpNotices(id, lv, r.lv, unitLevels));
          }
          const lordId = s.deck.lord;
          const llv = lordLevels[lordId];
          if (llv !== undefined) {
            const r = addXp(llv, lordXp[lordId] ?? 0, baseXp, LORD_MAX_LEVEL);
            lordLevels[lordId] = r.lv;
            lordXp[lordId] = r.xp;
            xp.push({ ref: { kind: "BOSS", id: lordId }, xp: baseXp, fromLevel: llv, toLevel: r.lv });
          }

          // 별 합계가 유물 기준을 새로 넘었으면 알림 (받기는 유물 모달에서)
          if (victory) {
            const beforeEarned = relicsEarned(totalStars(s));
            for (const r of relicsEarned(totalStars({ stageRecords }))) {
              if (!beforeEarned.includes(r) && !s.claimedRelics.includes(r)) unlocked.push({ kind: "RELIC_READY", id: r });
            }
          }
          let trapLevels = s.trapLevels;
          let unitLv = unitLevels;
          let lordLv = lordLevels;
          if (firstClear) {
            for (const k of unlocksOnFirstClear(difficulty, index).stages) unlocked.push({ kind: "STAGE", key: k });
            const synced = syncUnlocks({ ...pickSave(s), stageRecords, unitLevels, lordLevels });
            unitLv = synced.unitLevels;
            trapLevels = synced.trapLevels;
            lordLv = synced.lordLevels;
            unlocked.push(...synced.notices);
          }

          const daily = applyBattleToDaily(currentDaily(s.daily), stats, victory, stars);

          const outcome: StageOutcome = {
            stage: { ...stage },
            victory,
            firstClear,
            multiplier,
            reward,
            progressRatio: victory ? undefined : ratio,
            battleReport: victory ? battleReportFor(index) : undefined,
            stars,
            starChecks: checks,
            prevStars: prev?.stars ?? 0,
            bonusNote,
            xp,
            unlocked,
          };

          set({
            gold: s.gold + reward.gold,
            magicStone: s.magicStone + reward.magicStone,
            stageRecords,
            unitLevels: unitLv,
            unitXp,
            lordLevels: lordLv,
            lordXp,
            trapLevels,
            daily,
            lastResult: outcome,
            newlyUnlocked: [...s.newlyUnlocked, ...unlocked],
            updatedAt: now,
          });
          return { ok: true, ...outcome };
        },

        /* ---------------- 유물 · 일일 임무 ---------------- */

        claimRelic: (id) => {
          const s = get();
          if (s.claimedRelics.includes(id)) return { ok: false, reason: "MAX_LEVEL" };
          if (totalStars(s) < RELICS[id].stars) return { ok: false, reason: "LOCKED" };
          const claimedRelics = [...s.claimedRelics, id];
          const showHint = !s.relicHintSeen && id !== "abyss-eye";
          const equippedRelics = s.equippedRelics.length < MAX_EQUIPPED_RELICS ? [...s.equippedRelics, id] : s.equippedRelics;
          set({ claimedRelics, equippedRelics, relicHintSeen: s.relicHintSeen || showHint, ...touch() });
          return { ok: true, showHint };
        },

        toggleRelic: (id) => {
          const s = get();
          if (!s.claimedRelics.includes(id)) return false;
          if (s.equippedRelics.includes(id)) {
            set({ equippedRelics: s.equippedRelics.filter((r) => r !== id), ...touch() });
            return true;
          }
          if (s.equippedRelics.length >= MAX_EQUIPPED_RELICS) return false;
          set({ equippedRelics: [...s.equippedRelics, id], ...touch() });
          return true;
        },

        claimDaily: (id) => {
          const s = get();
          const daily = currentDaily(s.daily);
          if (!dailyMissionsFor(daily.date).includes(id) || daily.claimed.includes(id)) return { ok: false, reason: "NOT_READY" };
          if ((daily.progress[id] ?? 0) < DAILY_MISSIONS[id].target) return { ok: false, reason: "NOT_READY" };
          const gold = dailyGoldReward(highestChapter(s));
          set({
            gold: s.gold + gold,
            magicStone: s.magicStone + DAILY_STONE_REWARD,
            daily: { ...daily, claimed: [...daily.claimed, id] },
            ...touch(),
          });
          return { ok: true, gold, magicStone: DAILY_STONE_REWARD };
        },

        /* ---------------- 알림 큐 ---------------- */

        shiftUnlockNotice: () => {
          const [head, ...rest] = get().newlyUnlocked;
          if (head) set({ newlyUnlocked: rest });
          return head;
        },
        clearUnlockNotices: () => set({ newlyUnlocked: [] }),
      };
    },
    {
      name: SAVE_STORAGE_KEY,
      version: SAVE_VERSION,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state) => pickSave(state),
      migrate: (persisted) => (persisted && typeof persisted === "object" ? persisted : {}) as GameState,
      // 손상된 세이브: 누락 필드는 초기값으로 보충
      merge: (persisted, current) => {
        const base = createInitialSave();
        const p = (persisted && typeof persisted === "object" ? persisted : {}) as Partial<SaveFields>;
        const obj = <T extends object>(v: unknown, d: T): T => (v && typeof v === "object" && !Array.isArray(v) ? (v as T) : d);
        const unitLevels = { ...base.unitLevels, ...obj(p.unitLevels, {}) };
        const trapLevels = { ...base.trapLevels, ...obj(p.trapLevels, {}) };
        const lordLevels = { ...base.lordLevels, ...obj(p.lordLevels, {}) };
        return {
          ...current,
          ...base,
          ...p,
          unitLevels,
          unitXp: obj(p.unitXp, {}),
          unitBranches: obj(p.unitBranches, {}),
          trapLevels,
          lordLevels,
          lordXp: obj(p.lordXp, {}),
          deck: sanitizeDeck(p.deck, { unitLevels, trapLevels, lordLevels }),
          stageRecords: obj(p.stageRecords, {}),
          lastDeployments: obj(p.lastDeployments, {}),
          settings: sanitizeSettings({ ...base.settings, ...obj(p.settings, {}) }),
          seenStoryCards: Array.isArray(p.seenStoryCards) ? p.seenStoryCards : [],
          claimedRelics: Array.isArray(p.claimedRelics) ? p.claimedRelics.filter((r) => r in RELICS) : [],
          equippedRelics: Array.isArray(p.equippedRelics) ? p.equippedRelics.filter((r) => r in RELICS) : [],
          relicHintSeen: p.relicHintSeen === true,
          seenGuides: Array.isArray(p.seenGuides) ? p.seenGuides.filter((g) => typeof g === "string") : [],
          daily: currentDaily(p.daily && typeof p.daily === "object" ? p.daily : undefined),
        };
      },
    },
  ),
);

/** 다음 레벨까지 남은 경험치 (표시용) */
export function xpProgress(lv: number, xp: number): { cur: number; need: number } {
  return { cur: xp, need: xpToNext(lv) };
}
