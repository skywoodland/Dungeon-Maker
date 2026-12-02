import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { MATERIALS } from "@/games/dungeon-defense/data/materials";
import { MONSTER_RECIPES, TRAP_RECIPES } from "@/games/dungeon-defense/data/recipes";
import { LEGENDARIES, MUTANTS } from "@/games/dungeon-defense/data/legendaries";
import { ADVENTURER_LIST } from "@/games/dungeon-defense/data/adventurers";
import { STAGES } from "@/games/dungeon-defense/data/stages";

export const metadata: Metadata = {
  title: "던전 제작자 디펜스 | 스낵 아케이드",
};

/** 임시 래퍼 — 2단계 이후 실제 게임 화면으로 교체된다 */
export default function DungeonDefensePage() {
  const stats = [
    { label: "기본 재료", value: MATERIALS.length },
    { label: "함정 레시피", value: TRAP_RECIPES.length },
    { label: "몬스터 레시피", value: MONSTER_RECIPES.length },
    { label: "특수 변이체", value: MUTANTS.length },
    { label: "전설", value: LEGENDARIES.length },
    { label: "모험가", value: ADVENTURER_LIST.length },
    { label: "스테이지", value: STAGES.length },
  ];

  return (
    <div className="flex flex-1 flex-col bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-3 px-4">
          <Link href="/" className="flex items-center gap-1 text-sm text-zinc-400 hover:text-zinc-100">
            <ArrowLeft size={16} />
            로비
          </Link>
          <span className="font-bold">🏰 던전 제작자 디펜스</span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
        <p className="text-zinc-400">게임 화면은 준비 중입니다. 현재 구축된 게임 데이터:</p>

        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s) => (
            <li key={s.label} className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
              <div className="text-2xl font-bold text-violet-300">{s.value}</div>
              <div className="text-sm text-zinc-400">{s.label}</div>
            </li>
          ))}
        </ul>

        <h2 className="mt-10 mb-3 font-semibold">기본 재료</h2>
        <ul className="flex flex-wrap gap-2">
          {MATERIALS.map((m) => (
            <li key={m.id} className="rounded-lg bg-zinc-900 px-3 py-1.5 text-sm">
              {m.emoji} {m.name}
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
