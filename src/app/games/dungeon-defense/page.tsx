import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CraftingScreen } from "@/games/dungeon-defense/components/CraftingScreen";

export const metadata: Metadata = {
  title: "던전 제작자 디펜스 | 스낵 아케이드",
};

/** 2단계: 조합 · 융합 작업장 (전투 화면은 이후 단계에서 추가) */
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
          <span className="text-xs text-zinc-500">조합 작업장</span>
        </div>
      </header>
      <CraftingScreen />
    </div>
  );
}
