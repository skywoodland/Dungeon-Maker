"use client";

/**
 * TALENT — 특성 트리 4갈래 (SPEC_V4 §8.3)
 * 군단 · 함정 · 군주(스킬 트리) · 던전. 위에서부터 차례로 연다. 클리어로 얻은 별로 찍는다. 초기화는 무료 · 별 전부 반환.
 * 노드를 한 번 누르면 설명, 다시 누르면 랭크 업.
 */

import { ChevronLeft, Lock, RotateCcw, Star, Users } from "lucide-react";
import { useState } from "react";

import { LORDS, SKILLS } from "@/data/balance";
import { TALENTS, TALENT_BRANCHES, TALENT_MAP, starsEarned, talentAvailable, talentCost, talentLockReason, talentSpent, talentTotalText, talentsOf } from "@/data/talents";
import { playSfx } from "@/engine/sound";
import { starsAvailable, useGameStore } from "@/store/useGameStore";
import type { TalentId } from "@/types/game";

import { CurrencyHud, Dialog, GameButton, IconButton, OverlayButtons, cx, useToast } from "../ui/GameUI";
import { SceneGuide } from "../ui/GuideCard";
import { DungeonBackdrop } from "./DungeonBackdrop";

export function TalentScene() {
  const changeScene = useGameStore((s) => s.changeScene);
  const talents = useGameStore((s) => s.talents);
  const records = useGameStore((s) => s.stageRecords);
  const lord = useGameStore((s) => s.deck.lord);
  const upgradeTalent = useGameStore((s) => s.upgradeTalent);
  const resetTalents = useGameStore((s) => s.resetTalents);
  const [focus, setFocus] = useState<TalentId>("legion-hp");
  const [confirmReset, setConfirmReset] = useState(false);
  const toast = useToast();
  const spent = talentSpent(talents);
  const earned = starsEarned(records);
  const avail = starsAvailable({ stageRecords: records, talents });

  const tap = (id: TalentId) => {
    if (focus !== id) {
      setFocus(id);
      return;
    }
    const r = upgradeTalent(id);
    if (r.ok) {
      playSfx("LEVEL_UP");
      toast.show(`${TALENT_MAP[id].name} 랭크 ${(talents[id] ?? 0) + 1}`);
    } else if (r.reason === "STARS") toast.show("별이 부족해요 — 스테이지를 별 3개로 깨거나 영웅 난이도로 더 모아요");
    else if (r.reason === "LOCKED") toast.show("윗 노드에 1점 이상 찍어야 열려요");
    else if (r.reason === "MAX") toast.show("최대 랭크예요");
  };

  const f = TALENT_MAP[focus];
  const fr = talents[focus] ?? 0;
  const skillNames = LORDS[lord].skills.map((s) => SKILLS[s.id].name);

  return (
    <div className="absolute inset-0 flex flex-col">
      <DungeonBackdrop intensity={0.3} />
      <div className="relative z-10 flex h-11 shrink-0 items-center gap-2 border-b border-amber-900/30 bg-gradient-to-b from-black/85 to-black/30 px-2.5">
        <IconButton label="월드맵" className="touch-hit-down" onClick={() => changeScene("WORLD")}>
          <ChevronLeft className="size-5" />
        </IconButton>
        <p className="text-[15px] font-extrabold text-bone">특성 트리</p>
        <span className="flex items-center gap-1 rounded-full border border-amber-500/50 bg-black/50 px-2 py-0.5 text-[12px] font-extrabold text-amber-200">
          <Star className="size-3.5 fill-amber-300 text-amber-300" /> {avail}
          <span className="text-[10px] font-bold text-ash">
            / 얻은 별 {earned} · 사용 {spent}
          </span>
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <GameButton className="h-8 px-2.5 text-[11.5px]" onClick={() => changeScene("LEGION")}>
            <Users className="size-3.5" /> 군단
          </GameButton>
          <GameButton variant="ghost" className="h-8 px-2.5 text-[11.5px]" disabled={spent === 0} onClick={() => setConfirmReset(true)}>
            <RotateCcw className="size-3.5" /> 초기화
          </GameButton>
          <CurrencyHud />
          <OverlayButtons />
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 gap-2 p-2">
        <div className="grid min-w-0 flex-1 grid-cols-4 gap-1.5">
          {TALENT_BRANCHES.map((b) => (
            <div key={b.id} className="flex min-h-0 flex-col rounded-xl border border-stone-800 bg-black/45 p-1">
              <div className="mb-1 rounded-md px-1 py-0.5 text-center" style={{ background: `${b.color}22` }}>
                <p className="text-[12px] font-extrabold" style={{ color: b.color }}>
                  {b.name}
                </p>
                <p className="truncate text-[8.5px] text-ash">{b.desc}</p>
              </div>
              <div className="flex flex-1 flex-col justify-between">
                {talentsOf(b.id).map((t, i) => {
                  const r = talents[t.id] ?? 0;
                  const open = talentAvailable(talents, t.id);
                  const max = r >= t.maxRank;
                  return (
                    <div key={t.id} className="relative flex flex-col items-center">
                      {i > 0 ? <span className={cx("absolute -top-1.5 h-1.5 w-0.5", open ? "bg-amber-500/70" : "bg-stone-700")} /> : null}
                      <button
                        type="button"
                        onClick={() => tap(t.id)}
                        className={cx(
                          "flex h-[36px] w-full items-center gap-1 rounded-md border px-1 text-left",
                          focus === t.id ? "ring-2 ring-amber-300/70" : "",
                          !open ? "border-stone-800 bg-stone-950/80 opacity-50" : max ? "border-amber-300/80 bg-amber-900/50" : r > 0 ? "border-amber-600/70 bg-stone-900" : "border-stone-600 bg-stone-900/80",
                        )}
                      >
                        {open ? null : <Lock className="size-3 shrink-0 text-stone-500" />}
                        <span className="min-w-0 flex-1 truncate text-[10.5px] font-extrabold text-bone">{t.name}</span>
                        <span className="flex flex-col items-end gap-px">
                          <span className="font-mono text-[9px] leading-none text-amber-100/80">
                            {r}/{t.maxRank}
                          </span>
                          {max ? null : <span className="font-mono text-[8.5px] leading-none font-bold text-amber-300">★{talentCost(t)}</span>}
                          <span className={cx("flex gap-px", max ? "" : "hidden")}>
                            {Array.from({ length: t.maxRank }, (_, k) => (
                              <span key={k} className="size-1.5 rounded-full" style={{ background: k < r ? b.color : "#3f3f46" }} />
                            ))}
                          </span>
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="panel-stone flex w-[200px] shrink-0 flex-col rounded-xl p-2">
          <p className="text-[10px] font-bold" style={{ color: TALENT_BRANCHES.find((b) => b.id === f.branch)!.color }}>
            {TALENT_BRANCHES.find((b) => b.id === f.branch)!.name} 갈래
          </p>
          <p className="text-[15px] font-extrabold text-bone">{f.name}</p>
          <p className="mt-1 text-[11.5px] leading-snug text-bone/80">랭크당 {f.desc}</p>
          {focus === "lord-skill1" || focus === "lord-skill2" ? (
            <p className="mt-1 text-[10px] text-sky-200/80">현재 군주: {skillNames[focus === "lord-skill1" ? 0 : 1]}</p>
          ) : null}
          <p className="mt-2 font-mono text-[12px] text-amber-100">
            랭크 {fr} / {f.maxRank}
          </p>
          <p className="mt-0.5 text-[10.5px] text-emerald-200/90">현재 효과 · {fr > 0 ? talentTotalText(f, fr) : "없음"}</p>
          {fr < f.maxRank ? <p className="text-[10.5px] text-sky-200/80">다음 랭크 · {talentTotalText(f, fr + 1)}</p> : null}
          {talentLockReason(talents, focus) ? (
            <p className="mt-1 flex items-center gap-1 text-[10px] font-bold text-red-300">
              <Lock className="size-3" /> {talentLockReason(talents, focus)}
            </p>
          ) : null}
          <details className="mt-1.5 text-[9.5px] text-ash">
            <summary className="cursor-pointer font-bold text-amber-200/80">찍은 특성 전체 효과</summary>
            <div className="game-scroll mt-0.5 max-h-[90px] space-y-px">
              {TALENTS.filter((t) => (talents[t.id] ?? 0) > 0).map((t) => (
                <p key={t.id}>· {talentTotalText(t, talents[t.id] ?? 0)}</p>
              ))}
              {spent === 0 ? <p>아직 없어요</p> : null}
            </div>
          </details>
          <GameButton
            variant="primary"
            className="mt-auto h-10 w-full text-[13px]"
            disabled={fr >= f.maxRank || !talentAvailable(talents, focus) || avail < talentCost(f, fr)}
            onClick={() => {
              setFocus(focus);
              const r = upgradeTalent(focus);
              if (r.ok) playSfx("LEVEL_UP");
            }}
          >
            {fr >= f.maxRank ? (
              "최대 랭크"
            ) : (
              <>
                <Star className="size-4 fill-current" /> 별 {talentCost(f, fr)}개로 랭크 업
              </>
            )}
          </GameButton>
        </div>
      </div>

      {confirmReset ? (
        <Dialog onClose={() => setConfirmReset(false)}>
          <p className="text-center text-[15px] font-extrabold text-bone">특성을 초기화할까요?</p>
          <p className="mt-1 text-center text-[12px] text-ash">쓴 별 {spent}개를 모두 돌려받아요 (무료).</p>
          <div className="mt-4 flex gap-2">
            <GameButton className="h-10 flex-1 text-sm" onClick={() => setConfirmReset(false)}>
              취소
            </GameButton>
            <GameButton
              variant="danger"
              className="h-10 flex-1 text-sm"
              onClick={() => {
                const g = resetTalents();
                setConfirmReset(false);
                toast.show(`별 ${g}개 반환`);
              }}
            >
              초기화
            </GameButton>
          </div>
        </Dialog>
      ) : null}
      {toast.node}
      <SceneGuide id="w-talent" />
    </div>
  );
}
