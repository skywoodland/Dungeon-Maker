import type { Metadata } from "next";
import { DungeonDefenseGame } from "@/games/dungeon-defense/components/DungeonDefenseGame";

export const metadata: Metadata = {
  title: "던전 제작자 디펜스 | 스낵 아케이드",
};

/** 조합 작업장 + 2.5D 던전 배치 · 실시간 전투 */
export default function DungeonDefensePage() {
  return (
    <div className="flex flex-1 flex-col bg-zinc-950 text-zinc-100">
      <DungeonDefenseGame />
    </div>
  );
}
