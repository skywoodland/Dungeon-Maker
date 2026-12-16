import type { BattleSnapshot } from "@/engine/battle";
import type { StageRef } from "@/store/useGameStore";

const KEY = "dungeon_maker_v4_wavesnap";

export interface SavedSnap {
  ref: StageRef;
  stageKey: string;
  snap: BattleSnapshot;
}

/** 이번에 '이어서 하기'로 들어왔는지 (한 번 쓰면 꺼짐) */
let resumeKey: string | null = null;

export function saveSnap(v: SavedSnap) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {}
}

export function loadSnap(): SavedSnap | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as SavedSnap;
    return v && v.snap && v.snap.v === 1 && v.ref ? v : null;
  } catch {
    return null;
  }
}

export function clearSnap() {
  resumeKey = null;
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

export function armResume(stageKey: string) {
  resumeKey = stageKey;
}

export function takeResume(stageKey: string): BattleSnapshot | null {
  if (resumeKey !== stageKey) return null;
  resumeKey = null;
  const v = loadSnap();
  return v && v.stageKey === stageKey ? v.snap : null;
}
