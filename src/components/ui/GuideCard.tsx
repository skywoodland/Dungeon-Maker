"use client";

/**
 * 가이드 카드 (SPEC_V4 §2.4) — 처음 마주치는 기능 · 상황을 한 장으로 설명한다.
 * 카드가 떠 있는 동안 전투는 멈춰 있고, [확인]을 눌러야 닫힌다 (바깥 탭으로 닫히지 않음).
 */
import { BookOpen } from "lucide-react";

import { ALL_GUIDE_IDS, guideById, type GuideDef } from "@/data/guides";
import { BUTLER } from "@/data/story";
import { useGameStore } from "@/store/useGameStore";

import { GameButton } from "./GameUI";
import { SpriteToken } from "./SpriteToken";

export function GuideCard({ guide, onClose, onSkipAll, battle = false }: { guide: GuideDef; onClose: () => void; onSkipAll?: () => void; battle?: boolean }) {
  return (
    <div className="absolute inset-0 z-[45] flex items-center justify-center bg-black/70 px-6">
      <div className="panel-stone w-full max-w-[400px] animate-pop-in rounded-xl border border-sky-400/60 p-3.5 shadow-[0_0_28px_rgb(56_189_248/0.3)]">
        <div className="flex items-center gap-1.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-emerald-700/70 bg-emerald-950/60">
            <SpriteToken id={BUTLER.sprite} size={32} animate={false} />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[11px] font-bold text-emerald-300/90">
              <BookOpen className="size-3" /> {BUTLER.name}의 안내
            </p>
            <p className="text-[15px] leading-tight font-extrabold text-bone">{guide.title}</p>
          </div>
          {battle ? <span className="ml-auto rounded border border-amber-400/60 bg-amber-950/70 px-1.5 py-px text-[11px] font-black text-amber-200">일시정지 중</span> : null}
        </div>
        <ul className="mt-2 space-y-1">
          {guide.lines.map((l, i) => (
            <li key={i} className="flex gap-1.5 text-[12.5px] leading-snug text-stone-200">
              <span className="mt-[5px] size-1.5 shrink-0 rounded-full bg-sky-400" />
              <span>{l}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center gap-2">
          {onSkipAll ? (
            <button type="button" onClick={onSkipAll} className="text-[11.5px] font-bold text-stone-500 underline underline-offset-2 active:text-stone-300">
              튜토리얼 모두 건너뛰기
            </button>
          ) : null}
          <GameButton variant="primary" className="ml-auto h-9 min-w-[96px] text-[12.5px]" onClick={onClose}>
            확인
          </GameButton>
        </div>
      </div>
    </div>
  );
}

/** 모든 가이드를 본 것으로 기록 (튜토리얼 모두 건너뛰기) */
export function skipAllGuides() {
  const st = useGameStore.getState();
  for (const id of ALL_GUIDE_IDS) st.markGuideSeen(id);
}

/** 씬 가이드 — 조건을 만족하고 아직 안 봤으면 한 번 띄운다 (오버레이 모달이 열려 있으면 기다린다) */
export function SceneGuide({ id, when = true }: { id: string; when?: boolean }) {
  const seen = useGameStore((s) => s.seenGuides.includes(id));
  const overlay = useGameStore((s) => s.overlay);
  const hydrated = useGameStore((s) => s.hydrated);
  const g = guideById(id);
  if (!when || seen || !g || overlay !== null || !hydrated) return null;
  return <GuideCard guide={g} onClose={() => useGameStore.getState().markGuideSeen(id)} onSkipAll={skipAllGuides} />;
}
