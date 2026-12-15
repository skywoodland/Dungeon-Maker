import { BackBridge } from "@/components/BackBridge";
import { GameViewport } from "@/components/GameViewport";
import { SceneRouter } from "@/components/SceneRouter";

/**
 * v2 단일 뷰포트 — 고정 9:16 게임 클라이언트 (SPEC §1)
 * 상단 탭 / URL 라우팅 없음. 전역 씬 머신(currentScene)으로만 화면을 전환한다.
 */
export default function Home() {
  return (
    <GameViewport>
      <SceneRouter />
      <BackBridge />
    </GameViewport>
  );
}
