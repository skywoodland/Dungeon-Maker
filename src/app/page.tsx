import { LETTERBOX_COLOR, VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from "@/data/balance";

/**
 * v2 단일 뷰포트 — 고정 9:16 게임 클라이언트 셸 (SPEC §1)
 * 상단 탭 / URL 라우팅 없음. 씬 머신(currentScene)은 다음 단계에서 이 프레임 안에 마운트된다.
 */
export default function Home() {
  return (
    <main
      className="flex h-dvh w-screen select-none items-center justify-center overflow-hidden"
      style={{ backgroundColor: LETTERBOX_COLOR }}
    >
      <div
        className="relative overflow-hidden bg-zinc-950 text-zinc-100"
        style={{
          aspectRatio: `${VIRTUAL_WIDTH} / ${VIRTUAL_HEIGHT}`,
          width: `min(100vw, calc(100dvh * ${VIRTUAL_WIDTH} / ${VIRTUAL_HEIGHT}))`,
        }}
      >
        <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
          <p className="text-2xl font-extrabold tracking-tight">Dungeon Maker</p>
          <p className="text-sm text-zinc-500">v2 리부트 준비 중</p>
        </div>
      </div>
    </main>
  );
}
