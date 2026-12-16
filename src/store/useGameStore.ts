/**
 * 모험가 출입금지 (구 Dungeon Maker v4) — 전역 게임 스토어 (Zustand)
 * 기준 문서: docs/SPEC_V4.md §1.2(씬 머신), §2.2(개방), §7(군주), §8(메타 — 골드 하나), §13(저장)
 *
 * - 씬 머신: currentScene + 0.2초 페이드. 상단 탭 / URL 라우팅 없음.
 * - 세이브: SaveData 필드만 localStorage `dungeon_maker_v4_save` 에 자동 저장 (persist).
 *   v3 세이브는 건드리지 않는다 — v4 는 새 게임으로 시작한다.
 * - 영구 스탯 강화 없음: 골드는 해금 · Ⅳ 갈래 · 군주 · 외형 · 전리품에만 쓴다. 특성 트리는 별로 찍는다.
 */

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { DECK_MAX, LORDS, MONSTERS, SCENE_FADE_SEC, STAGE_COUNT, TRAPS } from "../data/balance";
import { highestClearedNormal } from "../data/guides";
import { DAILY_MISSIONS, applyBattleToDaily, currentDaily, dailyGoldReward, dailyMissionsFor } from "../data/missions";
import { computeReward, type RewardBreakdown } from "../data/rewards";
import { CHALLENGES, challengeGold, challengeMet } from "../data/challenges";
import { LORD_SKINS } from "../data/story";
import { COSMETIC_MAP, weeklyShelf } from "../data/cosmetics";
import { TROPHY_MAP, trophyOpen } from "../data/trophies";
import { ENDLESS_UNLOCK_S, endlessGold, endlessStage, weekKey, weeklyGold, weeklyStage, type MutatorId } from "../data/modes";
import { chapterOf, getStage, stageKey } from "../data/stages";
import { TALENT_MAP, legacyTalentGold, starsEarned, talentAvailable, talentCost, talentSpent } from "../data/talents";
import {
  BATTLE_SPEEDS,
  cardKey,
  type BattleMode,
  type Branch,
  type CardRef,
  type DailyMissionId,
  type Deck,
  type Difficulty,
  type GameSettings,
  type LordId,
  type MonsterId,
  type OverlayModal,
  type SaveData,
  type Scene,
  type StageDef,
  type StageKey,
  type TalentId,
  type TrapId,
} from "../types/game";

/* ------------------------------------------------------------------ */
/* 상수                                                                 */
/* ------------------------------------------------------------------ */

export const SAVE_STORAGE_KEY = "dungeon_maker_v4_save";
/** v2: 특성 트리가 골드 → 별로 바뀜 (v1 특성은 초기화하고 쓴 골드 환불) */
export const SAVE_VERSION = 3;

/** v2 → v3: Ⅳ 갈래 효과가 속성 상성으로 바뀌어, 산 갈래 골드를 돌려주고 초기화 */
export function legacyBranchGold(branches: unknown): number {
  if (!branches || typeof branches !== "object") return 0;
  let sum = 0;
  for (const [k, list] of Object.entries(branches as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const [kind, id] = k.split(":");
    const cost = kind === "MONSTER" ? MONSTERS[id as MonsterId]?.branchCost : kind === "TRAP" ? TRAPS[id as TrapId]?.branchCost : undefined;
    if (!cost) continue;
    sum += cost * new Set(list.filter((b) => b === "A" || b === "B")).size;
  }
  return sum;
}
export const SCENE_FADE_MS = SCENE_FADE_SEC * 1000;

export const SCENE_TRANSITIONS: Record<Scene, readonly Scene[]> = {
  LOADING: ["TITLE"],
  TITLE: ["WORLD", "BATTLE"],
  WORLD: ["TITLE", "LEGION", "TALENT", "BATTLE"],
  LEGION: ["WORLD", "TALENT", "BATTLE"],
  TALENT: ["WORLD", "LEGION"],
  BATTLE: ["WORLD", "LEGION", "TALENT"],
};

const DEFAULT_SETTINGS: GameSettings = {
  battleSpeed: 1,
  muted: false,
  bgmVolume: 0.7,
  sfxVolume: 0.8,
  vibration: true,
  screenFx: true,
  damageMeter: false,
};

export const INITIAL_DECK: Deck = {
  cards: [
    { kind: "MONSTER", id: "goblin" },
    { kind: "MONSTER", id: "mud-golem" },
    { kind: "MONSTER", id: "skeleton-mage" },
    { kind: "MONSTER", id: "bat" },
    { kind: "TRAP", id: "arrow-turret" },
    { kind: "TRAP", id: "mine" },
  ],
  lord: "fenrir",
};

const START_MONSTERS = (Object.keys(MONSTERS) as MonsterId[]).filter((id) => MONSTERS[id].unlock.gold === 0);
const START_TRAPS = (Object.keys(TRAPS) as TrapId[]).filter((id) => TRAPS[id].unlock.gold === 0);
const START_LORDS = (Object.keys(LORDS) as LordId[]).filter((id) => LORDS[id].price === 0);

/* ------------------------------------------------------------------ */
/* 타입                                                                 */
/* ------------------------------------------------------------------ */

export interface StageRef {
  difficulty: Difficulty;
  index: number;
  /** 스토리(기본) · 주간 변형 · 끝없는 심연 (v5) */
  mode?: BattleMode;
  mutator?: MutatorId;
}

/** 전투에 쓰는 StageDef — 모드별로 만든다 */
export function stageForRef(ref: StageRef): StageDef {
  if (ref.mode === "WEEKLY" && ref.mutator) return weeklyStage(ref.index, ref.mutator);
  if (ref.mode === "ENDLESS") return endlessStage(ref.index);
  return getStage(ref.difficulty, ref.index);
}

export interface BattleOutcome {
  victory: boolean;
  lives: number;
  earlyCalls: number;
  wavesCleared: number;
  kills: number;
  skills: number;
  upgrades: number;
  leaks: number;
  lordDeaths: number;
  subcoresLost: number;
  timeSec: number;
  lordKills?: number;
  carts?: number;
  trapsPlaced?: number;
  monstersPlaced?: number;
}

export interface StageResult {
  stage: StageRef;
  outcome: BattleOutcome;
  reward: RewardBreakdown;
  /** 이번 클리어로 새로 열린 것 (상점 · 군주 · 기능 · 영웅 난이도) */
  unlocks: string[];
  /** 보상 줄 이름 덮어쓰기 (주간 · 무한) */
  label?: string;
  /** 도전 과제 (스토리) */
  challenge?: { text: string; gold: number; met: boolean; already: boolean };
  /** 끝없는 심연 기록 */
  endless?: { waves: number; best: number; newBest: boolean };
}

type SaveFields = Omit<SaveData, never>;

export type BuyResult = { ok: true } | { ok: false; reason: "GOLD" | "STARS" | "LOCKED" | "OWNED" | "MAX" };

interface GameState extends SaveFields {
  currentScene: Scene;
  pendingScene: Scene | null;
  transitioning: boolean;
  overlay: OverlayModal | null;
  hydrated: boolean;

  selectedStage: StageRef | null;
  /** 다시 시작할 때마다 증가 — BattleScene key */
  battleNonce: number;
  lastResult: StageResult | null;

  changeScene: (scene: Scene, opts?: { instant?: boolean }) => boolean;
  openOverlay: (modal: OverlayModal) => void;
  closeOverlay: () => void;

  hydrate: () => Promise<void>;
  hasProgress: () => boolean;
  resetSave: () => void;
  updateSettings: (patch: Partial<GameSettings>) => void;
  markStoryCardSeen: (key: StageKey) => void;
  markGuideSeen: (id: string) => void;
  resetGuides: () => void;

  /* 전투 */
  startStage: (stage: StageRef) => boolean;
  restartBattle: () => void;
  finishBattle: (outcome: BattleOutcome) => StageResult | null;
  clearResult: () => void;

  /* 군단 */
  unlockMonster: (id: MonsterId) => BuyResult;
  unlockTrap: (id: TrapId) => BuyResult;
  buyBranch: (card: CardRef, branch: Branch) => BuyResult;
  buyLord: (id: LordId) => BuyResult;
  /** 군주 외형 (색만, 능력치 없음) — skin undefined = 기본 */
  buySkin: (id: LordId, skin: string) => BuyResult;
  setSkin: (id: LordId, skin: string | undefined) => void;
  /** 외형 상점 — 이번 주 진열품만 산다. 사면 바로 장착 */
  buyCosmetic: (id: string) => BuyResult;
  /** 외형 장착 / 해제 (id undefined = 기본) */
  equipCosmetic: (slot: string, id: string | undefined) => void;
  /** 전리품 전당 진열 */
  buyTrophy: (id: string) => BuyResult;
  toggleDeckCard: (card: CardRef) => "ADDED" | "REMOVED" | "FULL" | "LAST";
  /** 덱 카드 순서 바꾸기 — from 자리의 카드를 to 자리로 옮긴다 (사이 카드는 한 칸씩 밀림) */
  moveDeckCard: (from: number, to: number) => void;
  /** 덱 프리셋 고르기 (0 · 1 · 2) */
  selectDeckSlot: (slot: number) => void;
  setLord: (id: LordId) => boolean;

  /* 특성 */
  upgradeTalent: (id: TalentId) => BuyResult;
  resetTalents: () => number;

  /* 일일 임무 */
  claimDaily: (id: DailyMissionId) => { ok: boolean; gold?: number };
}

/* ------------------------------------------------------------------ */
/* 헬퍼                                                                 */
/* ------------------------------------------------------------------ */

/** 덱 프리셋 개수 */
export const DECK_SLOTS = 3;

function freshDeck(): Deck {
  return { cards: INITIAL_DECK.cards.map((c) => ({ ...c })), lord: INITIAL_DECK.lord };
}

function copyDeck(d: Deck): Deck {
  return { cards: d.cards.map((c) => ({ ...c })), lord: d.lord };
}

export function createInitialSave(): SaveFields {
  const now = new Date().toISOString();
  return {
    version: SAVE_VERSION,
    createdAt: now,
    updatedAt: now,
    gold: 0,
    unlockedMonsters: [...START_MONSTERS],
    unlockedTraps: [...START_TRAPS],
    ownedLords: [...START_LORDS],
    branches: {},
    talents: {},
    deck: freshDeck(),
    decks: Array.from({ length: DECK_SLOTS }, freshDeck),
    deckSlot: 0,
    stageRecords: {},
    seenStoryCards: [],
    seenGuides: [],
    settings: { ...DEFAULT_SETTINGS },
    daily: currentDaily(undefined),
    challengesDone: [],
    weeklyDone: "",
    endlessBest: 0,
    ownedSkins: [],
    lordSkin: {},
    cosmetics: [],
    equipped: {},
    trophies: [],
  };
}

const SAVE_KEYS = Object.keys(createInitialSave()) as (keyof SaveFields)[];

function pickSave(state: GameState): SaveFields {
  const out = {} as Record<string, unknown>;
  for (const k of SAVE_KEYS) out[k] = state[k];
  return out as SaveFields;
}

type ProgressView = Pick<SaveData, "stageRecords">;

/** 특성에 쓸 수 있는 남은 별 = 얻은 별 합계 − 특성에 쓴 별 */
export function starsAvailable(save: Pick<SaveData, "stageRecords" | "talents">): number {
  return Math.max(0, starsEarned(save.stageRecords) - talentSpent(save.talents));
}

/** 손상 · 조작된 특성: 랭크 범위를 맞추고, 쓴 별이 얻은 별보다 많으면 초기화 */
function sanitizeTalents(raw: Record<string, unknown>, records: SaveData["stageRecords"]): SaveData["talents"] {
  const out: SaveData["talents"] = {};
  for (const [id, r] of Object.entries(raw)) {
    const t = TALENT_MAP[id as TalentId];
    if (!t || typeof r !== "number" || !Number.isFinite(r)) continue;
    const rank = Math.max(0, Math.min(t.maxRank, Math.floor(r)));
    if (rank > 0) out[id as TalentId] = rank;
  }
  return talentSpent(out) > starsEarned(records) ? {} : out;
}

export function isStageUnlocked(save: ProgressView, difficulty: Difficulty, S: number): boolean {
  if (S < 1 || S > STAGE_COUNT) return false;
  // 영웅은 일반과 별개로 1-1부터 차례로 연다 (영웅 1-1은 일반 1-1 클리어 시 개방)
  // 이전 규칙으로 이미 깬 영웅 스테이지는 계속 열어 둔다
  if (difficulty === "HEROIC" && save.stageRecords[stageKey("HEROIC", S)]?.cleared) return true;
  if (difficulty === "HEROIC") return S === 1 ? !!save.stageRecords[stageKey("NORMAL", 1)]?.cleared : !!save.stageRecords[stageKey("HEROIC", S - 1)]?.cleared;
  return S === 1 || !!save.stageRecords[stageKey("NORMAL", S - 1)]?.cleared;
}

/** 그 난이도에서 아직 못 깬 첫 스테이지 (다 깼으면 마지막) — 군단의 출격 버튼용 */
export function frontierStage(save: ProgressView, difficulty: Difficulty): number {
  for (let S = 1; S <= STAGE_COUNT; S++) {
    if (!save.stageRecords[stageKey(difficulty, S)]?.cleared && isStageUnlocked(save, difficulty, S)) return S;
  }
  return STAGE_COUNT;
}

/** 골드 해금 상점에 열렸는가 (이미 산 것 포함) */
export function shopOpen(save: ProgressView, afterStage: number): boolean {
  return highestClearedNormal(save) >= afterStage;
}

export function lordShopOpen(save: ProgressView, id: LordId): boolean {
  const ch = LORDS[id].afterChapter;
  return ch === 0 || highestClearedNormal(save) >= ch * 4;
}

/** 영웅 난이도에서 1-1부터 연속으로 클리어한 마지막 스테이지 */
export function highestClearedHeroic(save: ProgressView): number {
  let best = 0;
  for (let S = 1; S <= STAGE_COUNT; S++) {
    if (save.stageRecords[stageKey("HEROIC", S)]?.cleared) best = S;
    else break;
  }
  return best;
}

export function highestChapter(save: ProgressView): number {
  return chapterOf(Math.min(STAGE_COUNT, highestClearedNormal(save) + 1));
}

export function isCardUnlocked(save: Pick<SaveData, "unlockedMonsters" | "unlockedTraps">, c: CardRef): boolean {
  return c.kind === "MONSTER" ? save.unlockedMonsters.includes(c.id) : save.unlockedTraps.includes(c.id);
}

/** 지금 덱을 바꾸면서 고른 프리셋에도 같이 저장 */
function withDeck(s: Pick<SaveData, "decks" | "deckSlot">, deck: Deck): Pick<SaveData, "deck" | "decks"> {
  const decks = s.decks.map((d, i) => (i === s.deckSlot ? copyDeck(deck) : d));
  return { deck, decks };
}

function sanitizeDeck(deck: Partial<Deck> | undefined, save: Pick<SaveData, "unlockedMonsters" | "unlockedTraps" | "ownedLords">): Deck {
  const seen = new Set<string>();
  const cards: CardRef[] = [];
  for (const c of Array.isArray(deck?.cards) ? deck!.cards : []) {
    if (!c || typeof c !== "object") continue;
    const ok = (c.kind === "MONSTER" && c.id in MONSTERS) || (c.kind === "TRAP" && c.id in TRAPS);
    if (!ok || !isCardUnlocked(save, c) || seen.has(cardKey(c))) continue;
    seen.add(cardKey(c));
    cards.push({ ...c } as CardRef);
  }
  const lord = deck?.lord && deck.lord in LORDS && save.ownedLords.includes(deck.lord) ? deck.lord : "fenrir";
  return { cards: cards.length ? cards.slice(0, DECK_MAX) : INITIAL_DECK.cards.map((c) => ({ ...c })), lord };
}

/** 프리셋 3개 정리 — 옛 세이브(프리셋 없음)는 지금 덱을 세 칸에 복사해 시작 */
function sanitizeDecks(
  p: { deck?: Partial<Deck>; decks?: unknown; deckSlot?: unknown },
  save: Pick<SaveData, "unlockedMonsters" | "unlockedTraps" | "ownedLords">,
): Pick<SaveData, "deck" | "decks" | "deckSlot"> {
  const legacy = sanitizeDeck(p.deck, save);
  const raw = Array.isArray(p.decks) ? (p.decks as Partial<Deck>[]) : [];
  const decks = Array.from({ length: DECK_SLOTS }, (_, i) => (raw[i] && typeof raw[i] === "object" ? sanitizeDeck(raw[i], save) : copyDeck(legacy)));
  const slot = typeof p.deckSlot === "number" && Number.isInteger(p.deckSlot) && p.deckSlot >= 0 && p.deckSlot < DECK_SLOTS ? p.deckSlot : 0;
  return { decks, deckSlot: slot, deck: copyDeck(decks[slot]) };
}

function sanitizeSettings(s: GameSettings): GameSettings {
  const clamp = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.7);
  return {
    battleSpeed: BATTLE_SPEEDS.includes(s.battleSpeed) ? s.battleSpeed : 1,
    muted: !!s.muted,
    bgmVolume: clamp(s.bgmVolume),
    sfxVolume: clamp(s.sfxVolume),
    vibration: s.vibration !== false,
    screenFx: s.screenFx !== false,
    damageMeter: s.damageMeter === true,
  };
}

/** 클리어 직후 새로 열리는 것 안내 */
function unlockNotes(before: number, after: number): string[] {
  const out: string[] = [];
  if (after <= before) return out;
  for (const id of Object.keys(MONSTERS) as MonsterId[]) {
    const u = MONSTERS[id].unlock;
    if (u.gold > 0 && u.afterStage > before && u.afterStage <= after) out.push(`몬스터 「${MONSTERS[id].name}」 해금 가능`);
  }
  for (const id of Object.keys(TRAPS) as TrapId[]) {
    const u = TRAPS[id].unlock;
    if (u.gold > 0 && u.afterStage > before && u.afterStage <= after) out.push(`함정 「${TRAPS[id].name}」 해금 가능`);
  }
  for (const id of Object.keys(LORDS) as LordId[]) {
    const ch = LORDS[id].afterChapter;
    if (ch > 0 && ch * 4 > before && ch * 4 <= after) out.push(`군주 「${LORDS[id].name}」 구매 가능`);
  }
  if (before < 1 && after >= 1) out.push("1-2: 군주 강화 · 스킬 · 보조 코어 재건 · 집결 깃발 · 발동 시점 개방");
  return out;
}

/* ------------------------------------------------------------------ */
/* 스토어                                                               */
/* ------------------------------------------------------------------ */

let fadeTimer: ReturnType<typeof setTimeout> | null = null;

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => {
      const touch = () => ({ updatedAt: new Date().toISOString() });

      const fadeTo = (scene: Scene, extra: Partial<GameState> = {}) => {
        set({ pendingScene: scene, transitioning: true });
        if (fadeTimer) clearTimeout(fadeTimer);
        fadeTimer = setTimeout(() => {
          fadeTimer = null;
          set({ currentScene: scene, pendingScene: null, transitioning: false, overlay: null, ...extra });
        }, SCENE_FADE_MS);
      };

      const spend = (cost: number): boolean => {
        const s = get();
        if (s.gold < cost) return false;
        set({ gold: s.gold - cost, ...touch() });
        return true;
      };

      return {
        ...createInitialSave(),

        currentScene: "LOADING",
        pendingScene: null,
        transitioning: false,
        overlay: null,
        hydrated: false,

        selectedStage: null,
        battleNonce: 0,
        lastResult: null,

        /* ---------------- 씬 ---------------- */

        changeScene: (scene, opts) => {
          const { currentScene, transitioning } = get();
          if (transitioning || scene === currentScene) return false;
          if (!SCENE_TRANSITIONS[currentScene].includes(scene)) return false;
          if (scene === "BATTLE" && !get().selectedStage) return false;
          const extra: Partial<GameState> = currentScene === "BATTLE" ? { lastResult: null } : {};
          if (opts?.instant) {
            set({ currentScene: scene, pendingScene: null, transitioning: false, overlay: null, ...extra });
            return true;
          }
          fadeTo(scene, extra);
          return true;
        },

        openOverlay: (modal) => {
          if (modal === "MISSIONS") set((s) => ({ daily: currentDaily(s.daily) }));
          set({ overlay: modal });
        },
        closeOverlay: () => set({ overlay: null }),

        /* ---------------- 세이브 ---------------- */

        hydrate: async () => {
          if (get().hydrated) return;
          await useGameStore.persist.rehydrate();
          const st = get();
          set({ ...sanitizeDecks(st, st), daily: currentDaily(st.daily), hydrated: true });
        },

        hasProgress: () => {
          const s = get();
          return Object.keys(s.stageRecords).length > 0 || s.gold > 0;
        },

        resetSave: () => {
          set({ ...createInitialSave(), selectedStage: null, lastResult: null, overlay: null, currentScene: "TITLE", hydrated: true });
        },

        updateSettings: (patch) => set((s) => ({ settings: sanitizeSettings({ ...s.settings, ...patch }), ...touch() })),

        markStoryCardSeen: (key) => {
          if (get().seenStoryCards.includes(key)) return;
          set((s) => ({ seenStoryCards: [...s.seenStoryCards, key], ...touch() }));
        },
        markGuideSeen: (id) => {
          if (get().seenGuides.includes(id)) return;
          set((s) => ({ seenGuides: [...s.seenGuides, id], ...touch() }));
        },
        resetGuides: () => set({ seenGuides: [], ...touch() }),

        /* ---------------- 전투 ---------------- */

        startStage: (stage) => {
          const s = get();
          if (stage.mode === "ENDLESS" ? highestClearedNormal(s) < ENDLESS_UNLOCK_S : stage.mode === "WEEKLY" ? !stage.mutator : !isStageUnlocked(s, stage.difficulty, stage.index)) return false;
          if (s.currentScene === "BATTLE") {
            // 결과 화면에서 다음 스테이지 — 같은 씬, 새 인스턴스
            set({ selectedStage: { ...stage }, lastResult: null, battleNonce: s.battleNonce + 1 });
            return true;
          }
          set({ selectedStage: { ...stage }, lastResult: null });
          return get().changeScene("BATTLE");
        },

        restartBattle: () => set((s) => ({ battleNonce: s.battleNonce + 1, lastResult: null })),

        finishBattle: (outcome) => {
          const s = get();
          const ref = s.selectedStage;
          if (!ref) return null;
          if (ref.mode === "WEEKLY" || ref.mode === "ENDLESS") {
            const daily = applyBattleToDaily(s.daily, { victory: outcome.victory, kills: outcome.kills, skills: outcome.skills, earlyCalls: outcome.earlyCalls, upgrades: outcome.upgrades, stars: 0 });
            let gold = 0;
            let label = "";
            let endless: StageResult["endless"];
            let weeklyDone = s.weeklyDone;
            let endlessBest = s.endlessBest;
            if (ref.mode === "WEEKLY") {
              const wk = weekKey();
              if (outcome.victory && s.weeklyDone !== wk) {
                gold = weeklyGold(ref.index);
                weeklyDone = wk;
                label = "주간 변형 첫 승리";
              } else label = outcome.victory ? "주간 변형 (이번 주 보상 받음)" : "주간 변형 패배";
            } else {
              const waves = outcome.wavesCleared;
              gold = endlessGold(waves, s.endlessBest);
              endless = { waves, best: Math.max(s.endlessBest, waves), newBest: waves > s.endlessBest };
              endlessBest = Math.max(s.endlessBest, waves);
              label = `끝없는 심연 ${waves}웨이브`;
            }
            const reward: RewardBreakdown = { stars: 0, base: gold, starBonus: 0, greedBonus: 0, total: gold, firstClear: false, newStars: 0 };
            const result: StageResult = { stage: { ...ref }, outcome, reward, unlocks: [], label, endless };
            set({ gold: s.gold + gold, daily, weeklyDone, endlessBest, lastResult: result, ...touch() });
            return result;
          }
          const key = stageKey(ref.difficulty, ref.index);
          const record = s.stageRecords[key];
          const reward = computeReward({
            S: ref.index,
            difficulty: ref.difficulty,
            victory: outcome.victory,
            lives: outcome.lives,
            earlyCalls: outcome.earlyCalls,
            wavesCleared: outcome.wavesCleared,
            record,
          });
          const before = highestClearedNormal(s);
          const stageRecords = { ...s.stageRecords };
          if (outcome.victory) {
            stageRecords[key] = {
              cleared: true,
              clearCount: (record?.clearCount ?? 0) + 1,
              stars: Math.max(record?.stars ?? 0, reward.stars),
              bestLives: Math.max(record?.bestLives ?? 0, outcome.lives),
            };
          }
          const after = highestClearedNormal({ stageRecords });
          const unlocks = unlockNotes(before, after);
          if (outcome.victory && !record?.cleared) {
            if (ref.difficulty === "NORMAL" && ref.index === 1) unlocks.push("영웅 난이도 개방 — 영웅 1-1부터 차례로 도전");
            if (ref.difficulty === "HEROIC" && ref.index < STAGE_COUNT) unlocks.push(`영웅 ${getStage("HEROIC", ref.index + 1).label} 개방`);
          }
          const daily = applyBattleToDaily(s.daily, {
            victory: outcome.victory,
            kills: outcome.kills,
            skills: outcome.skills,
            earlyCalls: outcome.earlyCalls,
            upgrades: outcome.upgrades,
            stars: reward.stars,
          });
          // 도전 과제 (v5): 처음 달성하면 골드 1회
          const cdef = CHALLENGES[ref.index];
          let challenge: StageResult["challenge"];
          let challengesDone = s.challengesDone;
          let cGold = 0;
          if (cdef) {
            const already = s.challengesDone.includes(key);
            const met = challengeMet(ref.index, {
              victory: outcome.victory,
              leaks: outcome.leaks,
              earlyCalls: outcome.earlyCalls,
              skills: outcome.skills,
              upgrades: outcome.upgrades,
              subcoresLost: outcome.subcoresLost,
              lordDeaths: outcome.lordDeaths,
              lordKills: outcome.lordKills ?? 0,
              carts: outcome.carts ?? 0,
              trapsPlaced: outcome.trapsPlaced ?? 0,
              monstersPlaced: outcome.monstersPlaced ?? 0,
            });
            const gold = challengeGold(ref.index, ref.difficulty);
            challenge = { text: cdef.text, gold, met, already };
            if (met && !already) {
              cGold = gold;
              challengesDone = [...s.challengesDone, key];
            }
          }
          const result: StageResult = { stage: { ...ref }, outcome, reward, unlocks, challenge };
          set({ gold: s.gold + reward.total + cGold, stageRecords, daily, challengesDone, lastResult: result, ...touch() });
          return result;
        },

        clearResult: () => set({ lastResult: null }),

        /* ---------------- 군단 ---------------- */

        unlockMonster: (id) => {
          const s = get();
          if (s.unlockedMonsters.includes(id)) return { ok: false, reason: "OWNED" };
          const u = MONSTERS[id].unlock;
          if (!shopOpen(s, u.afterStage)) return { ok: false, reason: "LOCKED" };
          if (!spend(u.gold)) return { ok: false, reason: "GOLD" };
          set((st) => ({ unlockedMonsters: [...st.unlockedMonsters, id] }));
          return { ok: true };
        },

        unlockTrap: (id) => {
          const s = get();
          if (s.unlockedTraps.includes(id)) return { ok: false, reason: "OWNED" };
          const u = TRAPS[id].unlock;
          if (!shopOpen(s, u.afterStage)) return { ok: false, reason: "LOCKED" };
          if (!spend(u.gold)) return { ok: false, reason: "GOLD" };
          set((st) => ({ unlockedTraps: [...st.unlockedTraps, id] }));
          return { ok: true };
        },

        buyBranch: (card, branch) => {
          const s = get();
          if (!isCardUnlocked(s, card)) return { ok: false, reason: "LOCKED" };
          const k = cardKey(card);
          const have = s.branches[k] ?? [];
          if (have.includes(branch)) return { ok: false, reason: "OWNED" };
          const cost = card.kind === "MONSTER" ? MONSTERS[card.id].branchCost : TRAPS[card.id].branchCost;
          if (!spend(cost)) return { ok: false, reason: "GOLD" };
          set((st) => ({ branches: { ...st.branches, [k]: [...have, branch] } }));
          return { ok: true };
        },

        buyLord: (id) => {
          const s = get();
          if (s.ownedLords.includes(id)) return { ok: false, reason: "OWNED" };
          if (!lordShopOpen(s, id)) return { ok: false, reason: "LOCKED" };
          if (!spend(LORDS[id].price)) return { ok: false, reason: "GOLD" };
          set((st) => ({ ownedLords: [...st.ownedLords, id] }));
          return { ok: true };
        },

        buySkin: (id, skin) => {
          const s = get();
          const key = `${id}:${skin}`;
          const def = LORD_SKINS.find((k) => k.id === skin);
          if (!def) return { ok: false, reason: "LOCKED" };
          if (s.ownedSkins.includes(key)) return { ok: false, reason: "OWNED" };
          if (!s.ownedLords.includes(id)) return { ok: false, reason: "LOCKED" };
          if (!spend(def.price)) return { ok: false, reason: "GOLD" };
          set((st) => ({ ownedSkins: [...st.ownedSkins, key], lordSkin: { ...st.lordSkin, [id]: skin }, ...touch() }));
          return { ok: true };
        },

        setSkin: (id, skin) => {
          const s = get();
          if (skin && !s.ownedSkins.includes(`${id}:${skin}`)) return;
          set({ lordSkin: { ...s.lordSkin, [id]: skin }, ...touch() });
        },

        buyCosmetic: (id) => {
          const s = get();
          const def = COSMETIC_MAP[id];
          if (!def || !weeklyShelf().some((c) => c.id === id)) return { ok: false, reason: "LOCKED" };
          if (s.cosmetics.includes(id)) return { ok: false, reason: "OWNED" };
          if (!spend(def.price)) return { ok: false, reason: "GOLD" };
          set((st) => ({ cosmetics: [...st.cosmetics, id], equipped: { ...st.equipped, [def.slot]: id }, ...touch() }));
          return { ok: true };
        },

        equipCosmetic: (slot, id) => {
          const s = get();
          if (id && (!s.cosmetics.includes(id) || COSMETIC_MAP[id]?.slot !== slot)) return;
          const equipped = { ...s.equipped };
          if (id) equipped[slot] = id;
          else delete equipped[slot];
          set({ equipped, ...touch() });
        },

        buyTrophy: (id) => {
          const s = get();
          const def = TROPHY_MAP[id];
          if (!def || !trophyOpen(s, def.id)) return { ok: false, reason: "LOCKED" };
          if (s.trophies.includes(id)) return { ok: false, reason: "OWNED" };
          if (!spend(def.price)) return { ok: false, reason: "GOLD" };
          set((st) => ({ trophies: [...st.trophies, id], ...touch() }));
          return { ok: true };
        },

        toggleDeckCard: (card) => {
          const s = get();
          const setDeck = (deck: Deck) => set({ ...withDeck(s, deck), ...touch() });
          if (!isCardUnlocked(s, card)) return "FULL";
          const k = cardKey(card);
          const inDeck = s.deck.cards.some((c) => cardKey(c) === k);
          if (inDeck) {
            if (s.deck.cards.length <= 1) return "LAST";
            setDeck({ ...s.deck, cards: s.deck.cards.filter((c) => cardKey(c) !== k) });
            return "REMOVED";
          }
          if (s.deck.cards.length >= DECK_MAX) return "FULL";
          setDeck({ ...s.deck, cards: [...s.deck.cards, { ...card }] });
          return "ADDED";
        },

        setLord: (id) => {
          const s = get();
          if (!s.ownedLords.includes(id)) return false;
          set({ ...withDeck(s, { ...s.deck, lord: id }), ...touch() });
          return true;
        },

        moveDeckCard: (from, to) => {
          const s = get();
          const n = s.deck.cards.length;
          if (from === to || from < 0 || from >= n || to < 0) return;
          const cards = [...s.deck.cards];
          const [c] = cards.splice(from, 1);
          cards.splice(Math.min(to, cards.length), 0, c);
          set({ ...withDeck(s, { ...s.deck, cards }), ...touch() });
        },

        selectDeckSlot: (slot) => {
          const s = get();
          if (slot === s.deckSlot || slot < 0 || slot >= DECK_SLOTS) return;
          set({ deckSlot: slot, deck: copyDeck(s.decks[slot]), ...touch() });
        },

        /* ---------------- 특성 ---------------- */

        upgradeTalent: (id) => {
          const s = get();
          const t = TALENT_MAP[id];
          const r = s.talents[id] ?? 0;
          if (r >= t.maxRank) return { ok: false, reason: "MAX" };
          if (!talentAvailable(s.talents, id)) return { ok: false, reason: "LOCKED" };
          if (starsAvailable(s) < talentCost(t, r)) return { ok: false, reason: "STARS" };
          set((st) => ({ talents: { ...st.talents, [id]: r + 1 }, ...touch() }));
          return { ok: true };
        },

        resetTalents: () => {
          const s = get();
          const refund = talentSpent(s.talents);
          set({ talents: {}, ...touch() });
          return refund;
        },

        /* ---------------- 일일 임무 ---------------- */

        claimDaily: (id) => {
          const s = get();
          const daily = currentDaily(s.daily);
          if (!dailyMissionsFor(daily.date).includes(id) || daily.claimed.includes(id)) return { ok: false };
          if ((daily.progress[id] ?? 0) < DAILY_MISSIONS[id].goal) return { ok: false };
          const gold = dailyGoldReward(highestChapter(s));
          set({ gold: s.gold + gold, daily: { ...daily, claimed: [...daily.claimed, id] }, ...touch() });
          return { ok: true, gold };
        },
      };
    },
    {
      name: SAVE_STORAGE_KEY,
      version: SAVE_VERSION,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state) => pickSave(state),
      migrate: (persisted, version) => {
        const p = (persisted && typeof persisted === "object" ? persisted : {}) as Partial<SaveFields>;
        // v1 → v2: 골드로 찍은 특성을 돌려주고 초기화 (이제 특성은 별로 찍는다)
        if (version < 2 && p.talents && typeof p.talents === "object") {
          const refund = legacyTalentGold(p.talents);
          p.gold = (typeof p.gold === "number" && Number.isFinite(p.gold) ? p.gold : 0) + refund;
          p.talents = {};
        }
        // v2 → v3: Ⅳ 갈래 골드 환불 후 초기화 (갈래가 속성을 바꾸게 됨)
        if (version < 3 && p.branches && typeof p.branches === "object") {
          const refund = legacyBranchGold(p.branches);
          p.gold = (typeof p.gold === "number" && Number.isFinite(p.gold) ? p.gold : 0) + refund;
          p.branches = {};
          if (refund > 0) (p as { branchRefund?: number }).branchRefund = refund;
        }
        return p as GameState;
      },
      // 손상된 세이브: 누락 · 잘못된 필드는 초기값으로 보충
      merge: (persisted, current) => {
        const base = createInitialSave();
        const p = (persisted && typeof persisted === "object" ? persisted : {}) as Partial<SaveFields>;
        const obj = <T extends object>(v: unknown, d: T): T => (v && typeof v === "object" && !Array.isArray(v) ? (v as T) : d);
        const arr = <T>(v: unknown, ok: (x: unknown) => boolean): T[] => (Array.isArray(v) ? (v.filter(ok) as T[]) : []);
        const unlockedMonsters = [...new Set([...base.unlockedMonsters, ...arr<MonsterId>(p.unlockedMonsters, (x) => typeof x === "string" && x in MONSTERS)])];
        const unlockedTraps = [...new Set([...base.unlockedTraps, ...arr<TrapId>(p.unlockedTraps, (x) => typeof x === "string" && x in TRAPS)])];
        const ownedLords = [...new Set([...base.ownedLords, ...arr<LordId>(p.ownedLords, (x) => typeof x === "string" && x in LORDS)])];
        const save = { unlockedMonsters, unlockedTraps, ownedLords };
        return {
          ...current,
          ...base,
          ...p,
          version: SAVE_VERSION,
          gold: typeof p.gold === "number" && Number.isFinite(p.gold) ? Math.max(0, Math.floor(p.gold)) : 0,
          ...save,
          branches: obj(p.branches, {}),
          talents: sanitizeTalents(obj(p.talents, {}), obj(p.stageRecords, {})),
          ...sanitizeDecks(p, save),
          stageRecords: obj(p.stageRecords, {}),
          settings: sanitizeSettings({ ...base.settings, ...obj(p.settings, {}) }),
          seenStoryCards: arr<StageKey>(p.seenStoryCards, (x) => typeof x === "string"),
          seenGuides: arr<string>(p.seenGuides, (x) => typeof x === "string"),
          daily: currentDaily(p.daily && typeof p.daily === "object" ? p.daily : undefined),
          challengesDone: arr<StageKey>(p.challengesDone, (x) => typeof x === "string"),
          weeklyDone: typeof p.weeklyDone === "string" ? p.weeklyDone : "",
          endlessBest: typeof p.endlessBest === "number" && Number.isFinite(p.endlessBest) ? Math.max(0, Math.floor(p.endlessBest)) : 0,
          ownedSkins: arr<string>(p.ownedSkins, (x) => typeof x === "string"),
          lordSkin: obj(p.lordSkin, {}),
          cosmetics: arr<string>(p.cosmetics, (x) => typeof x === "string" && x in COSMETIC_MAP),
          equipped: obj(p.equipped, {}),
          trophies: arr<string>(p.trophies, (x) => typeof x === "string" && x in TROPHY_MAP),
        };
      },
    },
  ),
);
