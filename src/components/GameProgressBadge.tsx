"use client";

import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { STAGE_COUNT } from "@/games/dungeon-defense/data/stages";
import { GAME_ID as DUNGEON_ID, loadDungeonSave } from "@/games/dungeon-defense/save";

/** 로비 카드용 진행도 배지 — 세이브 어댑터(loadGameSave)를 통해 불러온다 */
export function GameProgressBadge({ gameId }: { gameId: string }) {
  const [text, setText] = useState<string | null>(null);

  useEffect(() => {
    if (gameId !== DUNGEON_ID) return;
    let cancelled = false;
    loadDungeonSave().then((save) => {
      if (cancelled) return;
      setText(save.bestStage > 0 ? `Stage ${save.bestStage}/${STAGE_COUNT} 클리어` : `Stage 0/${STAGE_COUNT} · 첫 도전!`);
    });
    return () => {
      cancelled = true;
    };
  }, [gameId]);

  if (!text) return null;
  return (
    <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/40">
      <Trophy size={12} />
      {text}
    </span>
  );
}
