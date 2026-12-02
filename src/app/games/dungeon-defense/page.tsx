import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { DungeonDefenseGame } from "@/games/dungeon-defense/components/DungeonDefenseGame";

export const metadata: Metadata = {
  title: "던전 제작자 디펜스 | 스낵 아케이드",
};

/** 조합 작업장 + 2.5D 던전 배치 · 실시간 전투 */
export default function DungeonDefensePage() {
  return (
    <div className="flex flex-1 flex-col bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4">
          <Link href="/" className="flex items-center gap-1 text-sm text-zinc-400 hover:text-zinc-100">
            <ArrowLeft size={16} />
            로비
          </Link>
          <span className="font-bold">🏰 던전 제작자 디펜스</span>
        </div>
      </header>
      <DungeonDefenseGame />
    </div>
  );
}
