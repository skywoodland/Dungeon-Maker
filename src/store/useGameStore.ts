/**
 * Dungeon Maker v2 — 전역 게임 스토어 (Zustand)
 * 기준 문서: docs/SPEC_V2.md §1.2(씬 머신), §2.2(개방), §4.4(보상), §4.5(강화), §6(해금 트리), §8(함정 해금)
 *
 * - 씬 머신: currentScene + 0.2초 페이드(transitioning). 상단 탭 / URL 라우팅 없음.
 * - 세이브: SaveData 필드만 localStorage `dungeon_maker_v2_save` 에 자동 저장 (persist 미들웨어).
 *   SSR 하이드레이션 불일치를 막기 위해 skipHydration — LOADING 씬에서 `hydrate()` 를 호출한다.
 * - 해금은 상위 개체를 '새로 여는 것'이며 하위 개체를 소모하는 조합이 아니다.
 */

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import {
  MONSTERS,
  MONSTER_IDS,
  SCENE_FADE_SEC,
  TRAPS,
  TRAP_IDS,
  UNLOCK_LEVEL,
  nextEvolution,
  rewardMultiplier,
  stageReward,
  trapUpgradeCost,
  unitUpgradeCost,
  type Reward,
  type UpgradeCost,
} from "../data/balance";
import type { ChallengeStats } from "../data/challenges";
import { starChecks, starCount, trapStartLevel, trapUpgradeBlock, unitUpgradeBlock, type StarCheck, type UpgradeBlock } from "../data/progression";
import { MAX_EQUIPPED_RELICS, RELICS, RELIC_FX, relicsEarned } from "../data/relics";
import { MAX_EQUIPPED_SKILLS, SKILLS, SKILL_IDS, unlockedSkills } from "../data/skills";
import {
  battleReportFor,
  isMonsterConditionMet,
  isStageCleared,
  isStageUnlocked,
  getStage,
  isTrapConditionMet,
  parseStageKey,
  stageKey,
  unlocksOnFirstClear,
} from "../data/stages";
import type {
  AllyBossId,
  Difficulty,
  GameSettings,
  MonsterId,
  OverlayModal,
  PlacedEntity,
  RelicId,
  SaveData,
  SkillId,
  Scene,
  StageKey,
  TrapId,
} from "../types/game";

/* ------------------------------------------------------------------ */
/* 상수                                                                 */
/* ------------------------------------------------------------------ */

export const SAVE_STORAGE_KEY = "dungeon_maker_v2_save";
/**
 * v2: 가로형 맵(1000x400) 리부트 — 이전 세로형 좌표로 저장된 배치는 폐기
 * v3: 별점 개편(클리어 별 삭제 → 도전 과제) — 기존 별을 새 기준으로 변환
 */
export const SAVE_VERSION = 3;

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

/** 페이드 없이 즉시 전환되는 경로 — DEPLOY → BATTLE 은 심리스 전환 (SPEC §1.2) */
/** BATTLE → RESULT 도 Canvas 를 유지한 채 결과 팝업만 띄운다 (전투 종료 화면을 어둡게 깔기 위해) */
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
  | { kind: "STAGE"; key: StageKey }
  | { kind: "AWAKENING"; id: MonsterId }
  | { kind: "SKILL"; id: SkillId }
  | { kind: "RELIC_READY"; id: RelicId };

export type ActionFailReason =
  | "LOCKED"
  | "MAX_LEVEL"
  | "TIER_BALANCE"
  | "TRAP_CAP"
  | "NOT_ENOUGH_GOLD"
  | "NOT_ENOUGH_MAGIC_STONE"
  | "NO_STAGE"
  | "STAGE_LOCKED"
  | "NOT_CLEARED";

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

export interface StageOutcome {
  stage: StageRef;
  victory: boolean;
  firstClear: boolean;
  multiplier: number;
  reward: Reward;
  /** 패배 시 진행률 (0~1) */
  progressRatio?: number;
  /** 1~9층 승리 시 RESULT 상단 1줄 전황 */
  battleReport?: string;
  /** 승리 시 이번 별점 / 조건 / 이전 최고 */
  stars?: number;
  starChecks?: StarCheck[];
  prevStars?: number;
  /** 착용 유물 보상 보너스 문구 */
  bonusNote?: string;
  unlocked: UnlockNotice[];
}

/** 전투 종료 판정 재료 (별점 · 도전 과제) */
export interface BattleEndStats {
  leaks: number;
  leftover: number;
  challenge: ChallengeStats;
}

type SaveFields = Omit<SaveData, "version" | "createdAt" | "updatedAt"> & {
  createdAt: string;
  updatedAt: string;
};

export interface GameState extends SaveFields {
  /* 씬 머신 */
  currentScene: Scene;
  /** 페이드 아웃 중인 다음 씬 */
  pendingScene: Scene | null;
  transitioning: boolean;
  overlay: OverlayModal | null;

  /* 세이브 메타 */
  hydrated: boolean;
  /** 새 게임 시 기존 진행 덮어쓰기 확인 대기 */
  confirmingNewGame: boolean;

  /* 진행 컨텍스트 (비영속) */
  selectedStage: StageRef | null;
  lastResult: StageOutcome | null;
  lastBattle: BattleSummary | null;
  newlyUnlocked: UnlockNotice[];

  /* 씬 */
  /**
   * - stage: 전환이 실제로 일어나는 순간 출전 스테이지를 바꾼다 (RESULT → 다음 스테이지 DEPLOY 등, 페이드 중 화면 교체 방지)
   * - STAGE_SELECT 진입 / RESULT → BARRACKS 는 출전 스테이지를 비운다 (병영에서 나가면 다시 층을 고르도록)
   */
  changeScene: (scene: Scene, opts?: { instant?: boolean; stage?: StageRef }) => boolean;
  openOverlay: (modal: OverlayModal) => void;
  closeOverlay: () => void;

  /* 세이브 */
  hydrate: () => Promise<void>;
  hasProgress: () => boolean;
  /** 진행 데이터가 있으면 확인 대기 상태로 두고 false, 없으면 즉시 초기화 후 true */
  requestNewGame: () => boolean;
  confirmNewGame: () => void;
  cancelNewGame: () => void;
  /** 설정 모달의 세이브 초기화 — 진행을 지우고 어느 씬에서든 TITLE 로 페이드 */
  resetSave: () => void;
  updateSettings: (patch: Partial<GameSettings>) => void;
  saveDeployment: (key: StageKey, entities: PlacedEntity[]) => void;
  recordBattleSummary: (summary: BattleSummary) => void;
  markStoryCardSeen: (key: StageKey) => void;

  /* 강화 */
  upgradeUnit: (id: MonsterId) => ActionResult<UpgradeOutcome>;
  upgradeTrap: (id: TrapId) => ActionResult<UpgradeOutcome>;

  /* 스테이지 */
  selectStage: (stage: StageRef) => boolean;
  completeStage: (stage?: StageRef, stats?: BattleEndStats) => ActionResult<StageOutcome>;
  failStage: (progressRatio: number, stage?: StageRef) => ActionResult<StageOutcome>;

  /* 유물 · 스킬 (SPEC §10, §11) */
  /** 별 도전 과제 보상 받기 — 받은 뒤 심연 힌트를 보여 줘야 하면 showHint */
  claimRelic: (id: RelicId) => ActionResult<{ showHint: boolean }>;
  toggleRelic: (id: RelicId) => boolean;
  toggleSkill: (id: SkillId) => boolean;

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
  return {
    createdAt: now,
    updatedAt: now,
    // SPEC 에 시작 재화 규정 없음 — 1-1 최초 클리어 보상으로 첫 강화를 시작한다.
    gold: 0,
    magicStone: 0,
    unitLevels,
    trapLevels,
    awakenedUnits: [],
    stageRecords: {},
    lastDeployments: {},
    seenStoryCards: [],
    settings: { ...DEFAULT_SETTINGS },
    claimedRelics: [],
    equippedRelics: [],
    equippedSkills: [],
    relicHintSeen: false,
  };
}

/** 일반 + 고급 전체 별 합계 */
export function totalStars(save: Pick<SaveData, "stageRecords">): number {
  return Object.values(save.stageRecords).reduce((n, r) => n + (r?.stars ?? 0), 0);
}

/** 획득한 스킬 (일반 1-10/2-10/3-10/4-10 클리어) */
export function ownedSkills(save: Pick<SaveData, "stageRecords">): SkillId[] {
  return unlockedSkills((i) => isStageCleared(save, "NORMAL", i));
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

/** v3 별 변환: 클리어 별 삭제 — 일반 ★n → n-1, 고급 ★2·★3 → 1 (남은 칸 2개 조건만 확실) */
function convertStarsV3(records: SaveData["stageRecords"]): SaveData["stageRecords"] {
  const out: SaveData["stageRecords"] = {};
  for (const [k, r] of Object.entries(records ?? {})) {
    if (!r) continue;
    const { difficulty } = parseStageKey(k as StageKey);
    const old = r.stars ?? (r.cleared ? 1 : 0);
    const stars = difficulty === "ADVANCED" ? (old >= 2 ? 1 : 0) : Math.max(0, old - 1);
    out[k as StageKey] = { ...r, stars };
  }
  return out;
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

/**
 * 조건을 충족했지만 아직 열리지 않은 유닛/함정을 Lv.1 로 해금한다.
 * (UNIT_LEVEL 은 강화 액션에서 즉시 처리하지만, 세이브 마이그레이션 보정을 위해 여기서도 검사)
 */
function syncUnlocks(save: SaveFields): { unitLevels: SaveData["unitLevels"]; trapLevels: SaveData["trapLevels"]; notices: UnlockNotice[] } {
  const unitLevels = { ...save.unitLevels };
  const trapLevels = { ...save.trapLevels };
  const notices: UnlockNotice[] = [];
  // 상위 해금이 연쇄될 수 있으므로 변화가 없을 때까지 반복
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
      // 해금될 때마다 강화 한도 +1 — 새 함정은 해금 직전 한도 레벨로 지급 (SPEC §4.5.2)
      trapLevels[id] = trapStartLevel(trapLevels);
      notices.push({ kind: "TRAP", id });
    }
  }
  return { unitLevels, trapLevels, notices };
}

function blockReason(b: UpgradeBlock): ActionFailReason {
  return b.reason;
}

function clampRatio(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.min(1, Math.max(0, v));
}

function isValidStage(s: StageRef | null | undefined): s is StageRef {
  return !!s && (s.difficulty === "NORMAL" || s.difficulty === "ADVANCED") && Number.isInteger(s.index);
}

/* ------------------------------------------------------------------ */
/* 스토어                                                               */
/* ------------------------------------------------------------------ */

let fadeTimer: ReturnType<typeof setTimeout> | null = null;

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => {
      const touch = () => ({ updatedAt: new Date().toISOString() });

      /** 업그레이드 공통 처리 */
      const payCost = (cost: UpgradeCost): ActionFailReason | null => {
        const { gold, magicStone } = get();
        if (gold < cost.gold) return "NOT_ENOUGH_GOLD";
        if (magicStone < cost.magicStone) return "NOT_ENOUGH_MAGIC_STONE";
        return null;
      };

      const resolveStage = (stage?: StageRef): StageRef | null => {
        const s = stage ?? get().selectedStage;
        return isValidStage(s) ? s : null;
      };

      /** 페이드 아웃(0.2초) → 씬 교체 → transitioning 해제 시 뷰가 페이드 인 */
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

        openOverlay: (modal) => set({ overlay: modal }),
        closeOverlay: () => set({ overlay: null }),

        /* ---------------- 세이브 ---------------- */

        hydrate: async () => {
          if (get().hydrated) return;
          await useGameStore.persist.rehydrate();
          // 데이터 테이블 변경으로 새로 충족된 해금 보정 (알림 없이)
          const synced = syncUnlocks(pickSave(get()));
          // 장착 정리: 받지 않은 유물 / 획득하지 않은 스킬은 해제
          const st = get();
          const owned = ownedSkills(st);
          set({
            unitLevels: synced.unitLevels,
            trapLevels: synced.trapLevels,
            equippedRelics: st.equippedRelics.filter((r) => st.claimedRelics.includes(r)).slice(0, MAX_EQUIPPED_RELICS),
            equippedSkills: st.equippedSkills.filter((k) => owned.includes(k)).slice(0, MAX_EQUIPPED_SKILLS),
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
            Object.values(s.trapLevels).some((lv) => (lv ?? 0) > 1) ||
            Object.values(s.lastDeployments).some((d) => (d?.length ?? 0) > 0)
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

        saveDeployment: (key, entities) =>
          set((s) => ({ lastDeployments: { ...s.lastDeployments, [key]: entities }, ...touch() })),

        markStoryCardSeen: (key) =>
          set((s) => (s.seenStoryCards.includes(key) ? s : { seenStoryCards: [...s.seenStoryCards, key], ...touch() })),

        /* ---------------- 강화 ---------------- */

        upgradeUnit: (id) => {
          const s = get();
          const lv = s.unitLevels[id];
          if (lv === undefined) return { ok: false, reason: "LOCKED" };
          const def = MONSTERS[id];
          const block = unitUpgradeBlock(s.unitLevels, id);
          if (block) return { ok: false, reason: blockReason(block) };
          const cost = unitUpgradeCost(def.tier, lv);
          if (!cost) return { ok: false, reason: "MAX_LEVEL" };
          const fail = payCost(cost);
          if (fail) return { ok: false, reason: fail };

          const newLevel = lv + 1;
          const unitLevels = { ...s.unitLevels, [id]: newLevel };
          const unlocked: UnlockNotice[] = [];
          let awakenedUnits = s.awakenedUnits;

          // 일반/고급 Lv.10 → 대응 상위 등급 즉시 해금 (하위 유닛은 소모되지 않음)
          if ((def.tier === "COMMON" || def.tier === "ADVANCED") && newLevel >= UNLOCK_LEVEL) {
            const next = nextEvolution(id);
            if (next && unitLevels[next] === undefined) {
              unitLevels[next] = 1;
              unlocked.push({ kind: "MONSTER", id: next });
            }
          }
          // 정예 Lv.10 → 고유 각성 패시브 활성화
          if (def.tier === "ELITE" && def.awakening && newLevel >= def.awakening.level && !awakenedUnits.includes(id)) {
            awakenedUnits = [...awakenedUnits, id];
            unlocked.push({ kind: "AWAKENING", id });
          }

          set({
            gold: s.gold - cost.gold,
            magicStone: s.magicStone - cost.magicStone,
            unitLevels,
            awakenedUnits,
            newlyUnlocked: [...s.newlyUnlocked, ...unlocked],
            ...touch(),
          });
          return { ok: true, newLevel, cost, unlocked };
        },

        upgradeTrap: (id) => {
          const s = get();
          const lv = s.trapLevels[id];
          if (lv === undefined) return { ok: false, reason: "LOCKED" };
          const block = trapUpgradeBlock(s.trapLevels, id);
          if (block) return { ok: false, reason: blockReason(block) };
          const cost = trapUpgradeCost(lv);
          if (!cost) return { ok: false, reason: "MAX_LEVEL" };
          const fail = payCost(cost);
          if (fail) return { ok: false, reason: fail };
          const newLevel = lv + 1;
          set({
            gold: s.gold - cost.gold,
            magicStone: s.magicStone - cost.magicStone,
            trapLevels: { ...s.trapLevels, [id]: newLevel },
            ...touch(),
          });
          return { ok: true, newLevel, cost, unlocked: [] };
        },

        /* ---------------- 스테이지 ---------------- */

        selectStage: (stage) => {
          if (!isValidStage(stage) || !isStageUnlocked(get(), stage.difficulty, stage.index)) return false;
          set({ selectedStage: { ...stage } });
          return true;
        },

        completeStage: (stageArg, stats) => {
          const stage = resolveStage(stageArg);
          if (!stage) return { ok: false, reason: "NO_STAGE" };
          const s = get();
          const { difficulty, index } = stage;
          if (!isStageUnlocked(s, difficulty, index)) return { ok: false, reason: "STAGE_LOCKED" };

          const key = stageKey(difficulty, index);
          const firstClear = !isStageCleared(s, difficulty, index);
          const rewardInput = { stage: index, difficulty, victory: true, firstClear };
          const { reward, note: bonusNote } = relicReward(stageReward(rewardInput), s.equippedRelics);
          const multiplier = rewardMultiplier(rewardInput);

          const now = new Date().toISOString();
          const prev = s.stageRecords[key];
          const starInput = {
            stage: getStage(difficulty, index),
            leaks: stats?.leaks ?? 0,
            leftover: stats?.leftover ?? 0,
            stats: stats?.challenge ?? { placed: {}, trapKills: 0, bossAlive: false, skillsUsed: 0 },
          };
          const checks = starChecks(starInput);
          const stars = stats ? starCount(starInput) : 0;
          const stageRecords = {
            ...s.stageRecords,
            [key]: {
              cleared: true,
              clearCount: (prev?.clearCount ?? 0) + 1,
              firstClearedAt: prev?.firstClearedAt ?? now,
              stars: Math.max(prev?.stars ?? 0, stars),
            },
          };

          const unlocked: UnlockNotice[] = [];
          let { unitLevels, trapLevels, equippedSkills } = s;
          // 별 합계가 유물 기준을 새로 넘었으면 알림 (받기는 유물 도감에서)
          const beforeEarned = relicsEarned(totalStars(s));
          for (const r of relicsEarned(totalStars({ stageRecords }))) {
            if (!beforeEarned.includes(r) && !s.claimedRelics.includes(r)) unlocked.push({ kind: "RELIC_READY", id: r });
          }
          if (firstClear && difficulty === "NORMAL") {
            // 스킬 획득 (일반 1-10/2-10/3-10/4-10) — 빈 칸이 있으면 자동 장착
            for (const id of SKILL_IDS) {
              if (SKILLS[id].unlockStage !== index) continue;
              unlocked.push({ kind: "SKILL", id });
              if (equippedSkills.length < MAX_EQUIPPED_SKILLS && !equippedSkills.includes(id)) equippedSkills = [...equippedSkills, id];
            }
          }
          if (firstClear) {
            // 개방 스테이지: 다음 층 / X-10 → 해당 챕터 고급 X-1 + 다음 챕터
            for (const k of unlocksOnFirstClear(difficulty, index).stages) unlocked.push({ kind: "STAGE", key: k });
            // 함정 층수 해금(3/7/12/18/25/32층) · 고급 1-10/2-10/3-10 → 듀라한/뱀파이어/발록
            const synced = syncUnlocks({ ...pickSave(s), stageRecords });
            unitLevels = synced.unitLevels;
            trapLevels = synced.trapLevels;
            unlocked.push(...synced.notices);
          }

          const outcome: StageOutcome = {
            stage: { ...stage },
            victory: true,
            firstClear,
            multiplier,
            reward,
            battleReport: battleReportFor(index),
            stars,
            starChecks: checks,
            prevStars: prev?.stars ?? 0,
            bonusNote,
            unlocked,
          };

          set({
            gold: s.gold + reward.gold,
            magicStone: s.magicStone + reward.magicStone,
            stageRecords,
            unitLevels,
            trapLevels,
            equippedSkills,
            lastResult: outcome,
            newlyUnlocked: [...s.newlyUnlocked, ...unlocked],
            updatedAt: now,
          });
          return { ok: true, ...outcome };
        },

        failStage: (progressRatio, stageArg) => {
          const stage = resolveStage(stageArg);
          if (!stage) return { ok: false, reason: "NO_STAGE" };
          const s = get();
          if (!isStageUnlocked(s, stage.difficulty, stage.index)) return { ok: false, reason: "STAGE_LOCKED" };

          const ratio = clampRatio(progressRatio);
          const rewardInput = {
            stage: stage.index,
            difficulty: stage.difficulty,
            victory: false,
            firstClear: false,
            waveClearRatio: ratio,
          };
          // 쌓인 보상(전원 처치한 웨이브 몫) x 70% — 난이도 무관
          const { reward, note: bonusNote } = relicReward(stageReward(rewardInput), s.equippedRelics);
          const outcome: StageOutcome = {
            stage: { ...stage },
            victory: false,
            firstClear: false,
            multiplier: rewardMultiplier(rewardInput),
            reward,
            progressRatio: ratio,
            bonusNote,
            unlocked: [],
          };
          set({
            gold: s.gold + reward.gold,
            magicStone: s.magicStone + reward.magicStone,
            lastResult: outcome,
            ...touch(),
          });
          return { ok: true, ...outcome };
        },

        /* ---------------- 유물 · 스킬 ---------------- */

        claimRelic: (id) => {
          const s = get();
          if (s.claimedRelics.includes(id)) return { ok: false, reason: "MAX_LEVEL" };
          if (totalStars(s) < RELICS[id].stars) return { ok: false, reason: "LOCKED" };
          const claimedRelics = [...s.claimedRelics, id];
          // 마지막 유물 힌트는 첫 유물을 받을 때 1회만 (마지막 유물을 받는 순간에는 보여 주지 않음)
          const showHint = !s.relicHintSeen && id !== "abyss-eye";
          // 빈 착용 칸이 있으면 바로 착용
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

        toggleSkill: (id) => {
          const s = get();
          if (!ownedSkills(s).includes(id)) return false;
          if (s.equippedSkills.includes(id)) {
            set({ equippedSkills: s.equippedSkills.filter((k) => k !== id), ...touch() });
            return true;
          }
          if (s.equippedSkills.length >= MAX_EQUIPPED_SKILLS) return false;
          set({ equippedSkills: [...s.equippedSkills, id], ...touch() });
          return true;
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
      // v1(세로형 맵) 배치 좌표는 새 가로형 맵과 맞지 않으므로 비운다 — 진행·재화·레벨은 유지
      migrate: (persisted, version) => {
        let p = (persisted && typeof persisted === "object" ? persisted : {}) as Partial<SaveFields>;
        if (version < 2) p = { ...p, lastDeployments: {} };
        if (version < 3) {
          // 이미 얻은 스킬(일반 X-10 클리어)은 바로 쓸 수 있게 장착해 둔다
          const recs = convertStarsV3(p.stageRecords ?? {});
          p = { ...p, stageRecords: recs, equippedSkills: ownedSkills({ stageRecords: recs }).slice(0, MAX_EQUIPPED_SKILLS) };
        }
        return p as GameState;
      },
      // 손상/구버전 세이브: 누락 필드는 초기값으로 보충
      merge: (persisted, current) => {
        const base = createInitialSave();
        const p = (persisted && typeof persisted === "object" ? persisted : {}) as Partial<SaveFields>;
        return {
          ...current,
          ...base,
          ...p,
          unitLevels: { ...base.unitLevels, ...p.unitLevels },
          trapLevels: { ...base.trapLevels, ...p.trapLevels },
          settings: { ...base.settings, ...p.settings },
          awakenedUnits: Array.isArray(p.awakenedUnits) ? p.awakenedUnits : [],
          seenStoryCards: Array.isArray(p.seenStoryCards) ? p.seenStoryCards : [],
          claimedRelics: Array.isArray(p.claimedRelics) ? p.claimedRelics.filter((r) => r in RELICS) : [],
          equippedRelics: Array.isArray(p.equippedRelics) ? p.equippedRelics.filter((r) => r in RELICS) : [],
          equippedSkills: Array.isArray(p.equippedSkills) ? p.equippedSkills.filter((k) => k in SKILLS) : [],
          relicHintSeen: p.relicHintSeen === true,
        };
      },
    },
  ),
);
