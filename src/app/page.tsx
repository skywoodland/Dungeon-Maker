import Link from "next/link";
import { Gamepad2, Lock, LogIn, Play } from "lucide-react";
import { GAME_REGISTRY, type GameMeta } from "@/lib/gameRegistry";
import { GameProgressBadge } from "@/components/GameProgressBadge";

function GameCard({ game }: { game: GameMeta }) {
  const playable = game.status === "playable";

  const body = (
    <>
      <div
        className={`flex h-36 items-center justify-center rounded-xl text-6xl ${
          playable
            ? "bg-gradient-to-br from-violet-600/40 via-fuchsia-600/30 to-amber-500/30"
            : "bg-zinc-800/60 grayscale"
        }`}
      >
        <span aria-hidden>{game.emoji}</span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-300">{game.genre}</span>
        {!playable && (
          <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-500">준비 중</span>
        )}
        {playable && <GameProgressBadge gameId={game.id} />}
      </div>
      <h2 className={`mt-2 text-lg font-bold ${playable ? "text-zinc-50" : "text-zinc-500"}`}>{game.title}</h2>
      <p className="mt-1 flex-1 text-sm leading-6 text-zinc-400">{game.subtitle}</p>
      <div
        className={`mt-4 flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold ${
          playable
            ? "bg-violet-500 text-white transition-colors group-hover:bg-violet-400"
            : "bg-zinc-800 text-zinc-500"
        }`}
      >
        {playable ? <Play size={16} /> : <Lock size={16} />}
        {playable ? "플레이" : "Coming Soon"}
      </div>
    </>
  );

  const className =
    "group flex flex-col rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 transition-colors";

  if (!playable) {
    return (
      <div className={`${className} cursor-not-allowed opacity-80`} aria-disabled>
        {body}
      </div>
    );
  }

  return (
    <Link href={game.href} className={`${className} hover:border-violet-500/60`}>
      {body}
    </Link>
  );
}

export default function Home() {
  return (
    <div className="flex flex-1 flex-col bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-10 border-b border-zinc-800 bg-zinc-950/80 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-4">
          <div className="flex items-center gap-2 font-bold">
            <Gamepad2 className="text-violet-400" size={22} />
            <span>스낵 아케이드</span>
          </div>
          {/* 5단계: 소셜 로그인 버튼 자리 */}
          <div id="auth-slot">
            <button
              type="button"
              disabled
              title="소셜 로그인은 곧 지원됩니다"
              className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-700 px-3 text-sm text-zinc-400 disabled:cursor-not-allowed"
            >
              <LogIn size={15} />
              로그인
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10">
        <section className="mb-8">
          <h1 className="text-3xl font-extrabold tracking-tight">오늘은 뭐 하고 놀까?</h1>
          <p className="mt-2 text-zinc-400">짧게 즐기는 스낵형 웹 게임 모음. 진행 상황은 자동으로 저장됩니다.</p>
        </section>

        <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {GAME_REGISTRY.map((game) => (
            <GameCard key={game.id} game={game} />
          ))}
        </section>
      </main>
    </div>
  );
}
