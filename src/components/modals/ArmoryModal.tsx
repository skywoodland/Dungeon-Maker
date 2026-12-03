"use client";

/**
 * 장비 — 유물 도감(별 도전 과제 15~300) · 유물 착용(최대 2) · 스킬 장착(최대 2) (SPEC §10, §11)
 */

import { Check, Gem, Lock, Sparkles, Star } from "lucide-react";
import { useState } from "react";

import { FINAL_RELIC, FINAL_RELIC_HINT, MAX_EQUIPPED_RELICS, RELICS, RELIC_IDS } from "@/data/relics";
import { MAX_EQUIPPED_SKILLS, SKILLS, SKILL_IDS } from "@/data/skills";
import { playSfx } from "@/engine/sound";
import { ownedSkills, totalStars, useGameStore } from "@/store/useGameStore";
import type { RelicId, SkillId } from "@/types/game";

import { GameButton, Segmented, cx } from "../ui/GameUI";
import { ModalFrame } from "./ModalFrame";

type Tab = "RELIC" | "SKILL";

export function ArmoryModal() {
  const closeOverlay = useGameStore((s) => s.closeOverlay);
  const stageRecords = useGameStore((s) => s.stageRecords);
  const claimed = useGameStore((s) => s.claimedRelics);
  const equippedRelics = useGameStore((s) => s.equippedRelics);
  const equippedSkills = useGameStore((s) => s.equippedSkills);
  const claimRelic = useGameStore((s) => s.claimRelic);
  const toggleRelic = useGameStore((s) => s.toggleRelic);
  const toggleSkill = useGameStore((s) => s.toggleSkill);
  const [tab, setTab] = useState<Tab>("RELIC");
  const [hint, setHint] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const stars = totalStars({ stageRecords });
  const owned = ownedSkills({ stageRecords });
  const claimable = RELIC_IDS.filter((id) => !claimed.includes(id) && stars >= RELICS[id].stars).length;

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg((cur) => (cur === m ? null : cur)), 1800);
  };

  const onClaim = (id: RelicId) => {
    const r = claimRelic(id);
    if (!r.ok) return;
    playSfx("UNLOCK");
    if (r.showHint) setHint(true);
  };

  const onToggleRelic = (id: RelicId) => {
    if (!toggleRelic(id)) return flash(`유물은 최대 ${MAX_EQUIPPED_RELICS}개까지 착용합니다`);
    playSfx("CLICK");
  };

  const onToggleSkill = (id: SkillId) => {
    if (!toggleSkill(id)) return flash(`스킬은 최대 ${MAX_EQUIPPED_SKILLS}개까지 장착합니다`);
    playSfx("CLICK");
  };

  return (
    <ModalFrame title="장비" icon={<Sparkles className="size-4" />} onClose={closeOverlay} className="h-full">
      <div className="flex shrink-0 items-center gap-2 px-3 pt-2.5">
        <Segmented<Tab>
          className="flex-1"
          value={tab}
          onChange={setTab}
          options={[
            { value: "RELIC", label: `유물 도감 ${claimed.length}/${RELIC_IDS.length}${claimable ? ` · 받기 ${claimable}` : ""}` },
            { value: "SKILL", label: `스킬 ${owned.length}/${SKILL_IDS.length}` },
          ]}
        />
        <span className="flex shrink-0 items-center gap-1 rounded-md border border-amber-500/50 bg-amber-950/50 px-2 py-1 text-[11px] font-black text-amber-200">
          <Star className="size-3.5 fill-amber-300 text-amber-300" /> {stars}/300
        </span>
      </div>
      <p className="shrink-0 px-3 pt-1.5 text-[10px] leading-snug text-ash">
        {tab === "RELIC"
          ? `일반 + 고급 별 합계 15개마다 유물 1개 (별은 소모되지 않음) · 착용 ${equippedRelics.length}/${MAX_EQUIPPED_RELICS} — 착용한 유물만 전투에 적용`
          : `일반 1-10 / 2-10 / 3-10 / 4-10 최초 클리어로 획득 · 장착 ${equippedSkills.length}/${MAX_EQUIPPED_SKILLS} — 전투당 스킬마다 1회, 웨이브 진행 시간으로 준비`}
      </p>
      {msg ? <p className="shrink-0 px-3 pt-1 text-[10.5px] font-bold text-red-300">{msg}</p> : null}

      <div className="game-scroll min-h-0 flex-1 px-3 pt-2 pb-3">
        {tab === "RELIC" ? (
          <ul className="grid grid-cols-2 gap-1.5">
            {RELIC_IDS.map((id) => {
              const r = RELICS[id];
              const got = claimed.includes(id);
              const ready = !got && stars >= r.stars;
              const on = equippedRelics.includes(id);
              const secret = id === FINAL_RELIC && !got && !ready;
              return (
                <li
                  key={id}
                  className={cx(
                    "flex items-center gap-2 rounded-lg border p-1.5",
                    on ? "border-violet-400/80 bg-violet-950/50" : got ? "border-stone-600 bg-black/40" : ready ? "border-amber-400/80 bg-amber-950/40" : "border-stone-800 bg-black/30 opacity-70",
                  )}
                >
                  <div
                    className={cx(
                      "flex size-9 shrink-0 items-center justify-center rounded-md border",
                      got ? "border-violet-300/60 bg-violet-900/50 text-violet-200" : "border-stone-700 bg-black/50 text-stone-500",
                    )}
                  >
                    {got || ready ? <Gem className="size-5" /> : <Lock className="size-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 text-[9px] font-black text-amber-300/90">
                      <Star className="size-2.5 fill-amber-300" /> 별 {r.stars}개 달성
                    </p>
                    <p className="truncate text-[12px] leading-tight font-extrabold text-bone">{secret ? "???" : r.name}</p>
                    <p className="line-clamp-2 text-[9.5px] leading-snug text-stone-300">{secret ? "별 300개의 끝에 잠든 유물" : r.description}</p>
                  </div>
                  {ready ? (
                    <GameButton variant="primary" className="h-8 shrink-0 px-2 text-[11px]" onClick={() => onClaim(id)}>
                      받기
                    </GameButton>
                  ) : got ? (
                    <GameButton variant={on ? "secondary" : "primary"} className="h-8 shrink-0 px-2 text-[11px]" onClick={() => onToggleRelic(id)}>
                      {on ? (
                        <>
                          <Check className="size-3.5" /> 착용 중
                        </>
                      ) : (
                        "착용"
                      )}
                    </GameButton>
                  ) : (
                    <span className="shrink-0 font-mono text-[10px] font-bold text-stone-500">
                      {stars}/{r.stars}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <ul className="grid grid-cols-2 gap-1.5">
            {SKILL_IDS.map((id) => {
              const k = SKILLS[id];
              const got = owned.includes(id);
              const on = equippedSkills.includes(id);
              return (
                <li
                  key={id}
                  className={cx(
                    "flex items-start gap-2 rounded-lg border p-2",
                    on ? "border-violet-400/80 bg-violet-950/50" : got ? "border-stone-600 bg-black/40" : "border-stone-800 bg-black/30 opacity-65",
                  )}
                >
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-md border border-violet-300/50 bg-violet-900/40 text-violet-200">
                    {got ? <Sparkles className="size-5" /> : <Lock className="size-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] leading-tight font-extrabold text-bone">{k.name}</p>
                    <p className="text-[9.5px] font-bold text-violet-300">{k.role}</p>
                    <p className="mt-0.5 text-[9.5px] leading-snug text-stone-300">{k.description}</p>
                    <p className="mt-0.5 font-mono text-[9px] text-amber-100/80">
                      준비 {k.readySec}초 · 범위 {k.radius} · 최대 HP {Math.round(k.basicRatio * 100)}% (영웅·보스 {Math.round(k.heroRatio * 100)}%)
                    </p>
                    {!got ? <p className="mt-0.5 text-[9.5px] font-bold text-stone-400">일반 {k.unlockStage / 10}-10 최초 클리어 시 획득</p> : null}
                  </div>
                  {got ? (
                    <GameButton variant={on ? "secondary" : "primary"} className="h-8 shrink-0 px-2 text-[11px]" onClick={() => onToggleSkill(id)}>
                      {on ? (
                        <>
                          <Check className="size-3.5" /> 장착 중
                        </>
                      ) : (
                        "장착"
                      )}
                    </GameButton>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {hint ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/80 p-6" onClick={() => setHint(false)}>
          <div className="panel-stone max-w-[380px] animate-pop-in rounded-xl border border-violet-500/50 p-4 text-center">
            <Gem className="mx-auto size-7 text-violet-300" />
            <p className="mt-2 text-[12.5px] leading-relaxed font-bold text-violet-100 italic">{FINAL_RELIC_HINT}</p>
            <GameButton className="mt-3 h-8 px-4 text-[11px]" onClick={() => setHint(false)}>
              확인
            </GameButton>
          </div>
        </div>
      ) : null}
    </ModalFrame>
  );
}
