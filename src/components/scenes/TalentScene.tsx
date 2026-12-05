"use client";

/**
 * TALENT — 특성 트리 4갈래 (SPEC_V4 §8.3)
 * 군단 · 함정 · 군주(스킬 트리) · 던전. 위에서부터 차례로 연다. 클리어로 얻은 별로 찍는다. 초기화는 무료 · 별 전부 반환.
 * 노드를 한 번 누르면 설명, 다시 누르면 랭크 업.
 */

import { Lock, RotateCcw } from "lucide-react";
import { useState } from "react";

import { LORDS, SKILLS } from "@/data/balance";
import { TALENTS, TALENT_BRANCHES, TALENT_MAP, starsEarned, talentAvailable, talentCost, talentLockReason, talentSpent, talentTotalText, talentsOf } from "@/data/talents";
import { playSfx } from "@/engine/sound";
import { starsAvailable, useGameStore } from "@/store/useGameStore";
import type { TalentBranch, TalentId } from "@/types/game";

import { GameIcon, type IconName } from "../ui/GameIcons";
import { CurrencyHud, Dialog, GameButton, GoldBar, SceneTopBar, cx, useToast } from "../ui/GameUI";
import { SceneGuide } from "../ui/GuideCard";

const BRANCH_ICON: Record<TalentBranch, IconName> = { LEGION: "helmet", TRAP: "rune", LORD: "crown", DUNGEON: "castle" };
/** 노드별 아이콘 — 효과 종류로 대략 고른다 (없으면 갈래 아이콘) */
const NODE_ICON: Partial<Record<TalentId, IconName>> = Object.fromEntries(
  TALENTS.map((t) => {
    const d = t.desc;
    const ic: IconName | undefined = /HP|체력/.test(d) ? "heart" : /공격|피해/.test(d) ? "swords" : /마력/.test(d) ? "crystal" : /회복|부활/.test(d) ? "potion" : /비용/.test(d) ? "coin" : /코어/.test(d) ? "shield" : /스킬|대기/.test(d) ? "flame" : undefined;
    return [t.id, ic];
  }).filter(([, ic]) => ic),
);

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
    <div className="ec-rune-bg absolute inset-0 flex flex-col">
      <SceneTopBar
        title={
          <span className="flex items-center gap-2">
            특성 트리
            <span className="ec-pill flex items-center gap-1 px-2 py-0.5 text-[13px]">
              <GameIcon name="star" size={16} />
              <span className="ec-num text-amber-100">{avail}</span>
              <span className="text-[10px] font-bold text-stone-400">
                / 얻은 별 {earned} · 사용 {spent}
              </span>
            </span>
          </span>
        }
        onBack={() => changeScene("WORLD")}
        right={
          <div className="flex items-center gap-1.5">
            <GameButton className="h-9 px-2.5 text-[12px]" onClick={() => changeScene("LEGION")}>
              <GameIcon name="helmet" size={18} /> 군단
            </GameButton>
            <GameButton variant="danger" className="h-9 px-2.5 text-[12px]" disabled={spent === 0} onClick={() => setConfirmReset(true)}>
              <RotateCcw className="size-3.5" strokeWidth={3} /> 초기화
            </GameButton>
            <CurrencyHud />
          </div>
        }
      />

      <div className="relative flex min-h-0 flex-1 gap-2 px-2 pb-2">
        <div className="grid min-w-0 flex-1 grid-cols-4 gap-1.5">
          {TALENT_BRANCHES.map((b) => (
            <div key={b.id} className="panel-stone flex min-h-0 flex-col rounded-xl px-1 pt-1 pb-1.5">
              <div className="mb-0.5 flex items-center gap-1.5 rounded-md bg-black/30 px-1 py-0.5" style={{ boxShadow: `inset 0 -2px 0 ${b.color}` }}>
                <span className="ec-ring ec-ring-thin flex size-8 shrink-0 items-center justify-center">
                  <GameIcon name={BRANCH_ICON[b.id]} size={20} />
                </span>
                <div className="min-w-0">
                  <p className="font-[family-name:var(--font-display)] text-[14px] leading-none" style={{ color: b.color, textShadow: "0 1px 0 #000, 0 0 2px #000" }}>
                    {b.name}
                  </p>
                  <p className="truncate text-[8.5px] text-stone-400">{b.desc}</p>
                </div>
              </div>
              <div className="relative flex flex-1 flex-col justify-between">
                {/* 연결선 */}
                <span className="pointer-events-none absolute top-[19px] bottom-[19px] left-[17px] w-1 rounded-full bg-black/60" />
                <span
                  className="pointer-events-none absolute top-[19px] left-[17px] w-1 rounded-full"
                  style={{
                    height: `calc(${(Math.max(0, talentsOf(b.id).filter((t) => (talents[t.id] ?? 0) > 0).length - 1) / 5) * 100}% - ${(Math.max(0, talentsOf(b.id).filter((t) => (talents[t.id] ?? 0) > 0).length - 1) / 5) * 38}px)`,
                    background: b.color,
                    boxShadow: `0 0 6px ${b.color}`,
                  }}
                />
                {talentsOf(b.id).map((t) => {
                  const r = talents[t.id] ?? 0;
                  const open = talentAvailable(talents, t.id);
                  const max = r >= t.maxRank;
                  const on = focus === t.id;
                  return (
                    <button key={t.id} type="button" onClick={() => tap(t.id)} className={cx("relative flex items-center gap-1 rounded-md pr-0.5 text-left", on && "bg-amber-300/15 ring-1 ring-amber-300/70")}>
                      <span
                        className={cx("ec-ring ec-ring-thin relative flex size-[38px] shrink-0 items-center justify-center", !open && "grayscale brightness-50", on && "ring-2 ring-[#ffd34d]")}
                        style={r > 0 ? { boxShadow: `0 0 8px ${b.color}, inset 0 0 0 2px ${b.color}` } : undefined}
                      >
                        <GameIcon name={open ? NODE_ICON[t.id] ?? BRANCH_ICON[b.id] : "lock"} size={22} />
                        <span className="ec-text absolute -bottom-1 rounded-sm bg-black/85 px-0.5 font-mono text-[8.5px] leading-tight ring-1 ring-black">
                          {r}/{t.maxRank}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cx("block truncate text-[10.5px] font-extrabold", open ? "text-bone" : "text-stone-500")}>{t.name}</span>
                        <span className="mt-0.5 flex items-center gap-0.5">
                          {Array.from({ length: t.maxRank }, (_, k) => (
                            <span key={k} className="size-[7px] rotate-45 border border-black" style={{ background: k < r ? b.color : "#2a2a30" }} />
                          ))}
                          {max ? null : (
                            <span className="ml-auto flex items-center font-mono text-[9px] font-bold text-amber-300">
                              <GameIcon name="star" size={10} />
                              {talentCost(t)}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="panel-stone flex w-[196px] shrink-0 flex-col rounded-xl p-2">
          <div className="flex items-center gap-2">
            <span className="ec-ring flex size-12 shrink-0 items-center justify-center">
              <GameIcon name={NODE_ICON[focus] ?? BRANCH_ICON[f.branch]} size={30} />
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold" style={{ color: TALENT_BRANCHES.find((b) => b.id === f.branch)!.color }}>
                {TALENT_BRANCHES.find((b) => b.id === f.branch)!.name} 갈래
              </p>
              <p className="ec-gold text-[17px] leading-tight">{f.name}</p>
            </div>
          </div>
          <p className="mt-1.5 text-[11.5px] leading-snug text-bone/85">랭크당 {f.desc}</p>
          {focus === "lord-skill1" || focus === "lord-skill2" ? (
            <p className="mt-1 text-[10px] text-sky-200/80">현재 군주: {skillNames[focus === "lord-skill1" ? 0 : 1]}</p>
          ) : null}
          <GoldBar className="mt-2 h-3.5" value={fr / f.maxRank} label={`랭크 ${fr} / ${f.maxRank}`} />
          <div className="mt-1.5 rounded-md bg-black/35 px-1.5 py-1">
            <p className="text-[10.5px] text-emerald-200/90">현재 · {fr > 0 ? talentTotalText(f, fr) : "없음"}</p>
            {fr < f.maxRank ? <p className="text-[10.5px] text-sky-200/85">다음 · {talentTotalText(f, fr + 1)}</p> : null}
          </div>
          {talentLockReason(talents, focus) ? (
            <p className="mt-1 flex items-center gap-1 text-[10px] font-bold text-red-300">
              <Lock className="size-3" /> {talentLockReason(talents, focus)}
            </p>
          ) : null}
          <details className="mt-1.5 text-[9.5px] text-ash">
            <summary className="cursor-pointer font-bold text-amber-200/80">찍은 특성 전체 효과</summary>
            <div className="game-scroll mt-0.5 max-h-[70px] space-y-px">
              {TALENTS.filter((t) => (talents[t.id] ?? 0) > 0).map((t) => (
                <p key={t.id}>· {talentTotalText(t, talents[t.id] ?? 0)}</p>
              ))}
              {spent === 0 ? <p>아직 없어요</p> : null}
            </div>
          </details>
          <GameButton
            variant="primary"
            className="mt-auto h-11 w-full text-[14px]"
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
                <GameIcon name="star" size={18} /> 별 {talentCost(f, fr)}개로 랭크 업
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
