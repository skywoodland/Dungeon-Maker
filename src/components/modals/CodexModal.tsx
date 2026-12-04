"use client";

import { BookOpen } from "lucide-react";
import { useState, type ReactNode } from "react";

import {
  ADVENTURERS,
  ADVENTURER_IDS,
  ALLY_BOSSES,
  ALLY_BOSS_IDS,
  MONSTERS,
  MONSTER_IDS,
  TRAPS,
  TRAP_IDS,
  monsterStatsAt,
  shownSec,
  trapStatsAt,
} from "@/data/balance";
import { SKILLS } from "@/data/skills";
import { useGameStore } from "@/store/useGameStore";
import type { TrapCategory, UnitTier } from "@/types/game";

import { ADVENTURER_ICON, ALLY_BOSS_ICON, MONSTER_ICON, TRAP_ICON, Token } from "../ui/EntityIcon";
import { Segmented, TIER_LABEL, TIER_STYLE, cx } from "../ui/GameUI";
import { TRAP_CATEGORY_LABEL, ZONE_LABEL, radiiText, stageLabel, unlockText } from "../ui/labels";
import { ModalFrame } from "./ModalFrame";

type Tab = "UNIT" | "TRAP" | "ADVENTURER";

function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("rounded px-1.5 py-px text-[9.5px] font-bold", className ?? "bg-stone-800 text-ash")}>{children}</span>;
}

function Entry({
  token,
  name,
  chips,
  stats,
  radii,
  desc,
  extra,
  dim,
}: {
  token: ReactNode;
  name: string;
  chips: ReactNode;
  stats: string;
  radii: string;
  desc: string;
  extra?: ReactNode;
  dim?: boolean;
}) {
  return (
    <div className={cx("flex gap-2.5 rounded-lg border border-stone-800 bg-black/35 p-2", dim && "opacity-55")}>
      {token}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-0.5 text-[13px] font-extrabold text-bone">{name}</span>
          {chips}
        </div>
        <p className="mt-0.5 font-mono text-[10px] text-amber-100/80 tabular-nums">{stats}</p>
        <p className="font-mono text-[10px] text-ash">R {radii}</p>
        <p className="mt-0.5 text-[10.5px] leading-snug text-bone/70">{desc}</p>
        {extra}
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 pt-2 pb-1">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-amber-700/60" />
      <span className="text-[11px] font-extrabold tracking-widest text-amber-200/90">{children}</span>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-amber-700/60" />
    </div>
  );
}

const TIERS: UnitTier[] = ["COMMON", "ADVANCED", "RARE", "ELITE"];
const CATEGORIES: TrapCategory[] = ["TURRET", "AMBUSH", "INSTALL"];

export function CodexModal() {
  const closeOverlay = useGameStore((s) => s.closeOverlay);
  const unitLevels = useGameStore((s) => s.unitLevels);
  const trapLevels = useGameStore((s) => s.trapLevels);
  const [tab, setTab] = useState<Tab>("UNIT");

  return (
    <ModalFrame title="도감" icon={<BookOpen className="size-4" />} onClose={closeOverlay} className="h-full">
      <div className="shrink-0 px-3 pt-2.5">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "UNIT", label: "유닛" },
            { value: "TRAP", label: "함정" },
            { value: "ADVENTURER", label: "모험가" },
          ]}
        />
        <p className="mt-1.5 text-center text-[10px] text-ash">수치는 Lv.1 기준 · R = 점유-감지-사거리-광역 (px)</p>
      </div>

      <div className="game-scroll flex-1 px-3 pb-3">
        {tab === "UNIT" ? (
          <>
            {TIERS.map((tier) => (
              <div key={tier} className="grid grid-cols-2 gap-1.5 [&>:first-child]:col-span-2">
                <SectionTitle>
                  <span className={TIER_STYLE[tier].text}>{TIER_LABEL[tier]}</span>{" "}
                  <span className="font-mono text-ash">
                    {MONSTER_IDS.filter((id) => MONSTERS[id].tier === tier && unitLevels[id] !== undefined).length}/
                    {MONSTER_IDS.filter((id) => MONSTERS[id].tier === tier).length}
                  </span>
                </SectionTitle>
                {MONSTER_IDS.filter((id) => MONSTERS[id].tier === tier).map((id) => {
                  const m = MONSTERS[id];
                  const st = monsterStatsAt(id, 1);
                  const owned = unitLevels[id] !== undefined;
                  return (
                    <Entry
                      key={id}
                      dim={!owned}
                      token={<Token icon={MONSTER_ICON[id]} tier={tier} locked={!owned} />}
                      name={m.name}
                      chips={
                        <>
                          <Chip>{ZONE_LABEL[m.zone]}</Chip>
                          <Chip>{m.role}</Chip>
                          {owned ? (
                            <Chip className="bg-emerald-950 text-emerald-200">보유 Lv.{unitLevels[id]}</Chip>
                          ) : (
                            <Chip className="bg-red-950 text-red-300">🔒 {unlockText(m.unlock)}</Chip>
                          )}
                        </>
                      }
                      stats={`HP ${st.hp} · ATK ${st.atk} · ASPD ${m.base.aspd} · 이동 ${m.base.moveSpeed}`}
                      radii={radiiText(m.radii)}
                      desc={m.description}
                      extra={
                        m.awakening ? (
                          <p className="mt-1 rounded bg-amber-950/60 px-1.5 py-0.5 text-[10px] text-amber-200">
                            ✦ Lv.{m.awakening.level} 각성: {m.awakening.description}
                          </p>
                        ) : null
                      }
                    />
                  );
                })}
              </div>
            ))}
            <div className="grid grid-cols-2 gap-1.5 [&>:first-child]:col-span-2">
              <SectionTitle>
                <span className="text-fuchsia-300">던전 군주 · 탭으로 이동 지휘 · 스킬 2개</span>
              </SectionTitle>
              {ALLY_BOSS_IDS.map((id) => {
                const b = ALLY_BOSSES[id];
                return (
                  <Entry
                    key={id}
                    token={<Token icon={ALLY_BOSS_ICON[id]} tone="boss" />}
                    name={b.name}
                    chips={
                      <>
                        <Chip className="bg-fuchsia-950 text-fuchsia-200">군주</Chip>
                        <Chip>{b.flying ? "공중" : "지상"}</Chip>
                        <Chip>{b.skills.map((k) => SKILLS[k.id].name).join(" · ")}</Chip>
                      </>
                    }
                    stats={`HP ${b.base.hp} · ATK ${b.base.atk} · ASPD ${b.base.aspd} · 이동 ${b.base.moveSpeed}`}
                    radii={radiiText(b.radii)}
                    desc={`${b.description} · 스킬: ${b.skills.map((k) => `${SKILLS[k.id].name}(${Math.round(shownSec(k.cooldownSec))}초)`).join(", ")}`}
                  />
                );
              })}
            </div>
          </>
        ) : null}

        {tab === "TRAP"
          ? CATEGORIES.map((cat) => (
              <div key={cat} className="grid grid-cols-2 gap-1.5 [&>:first-child]:col-span-2">
                <SectionTitle>
                  {TRAP_CATEGORY_LABEL[cat]}{" "}
                  <span className="font-mono text-ash">
                    {TRAP_IDS.filter((id) => TRAPS[id].category === cat && trapLevels[id] !== undefined).length}/
                    {TRAP_IDS.filter((id) => TRAPS[id].category === cat).length}
                  </span>
                </SectionTitle>
                {TRAP_IDS.filter((id) => TRAPS[id].category === cat).map((id) => {
                  const t = TRAPS[id];
                  const st = trapStatsAt(id, 1);
                  const owned = trapLevels[id] !== undefined;
                  const r = t.radii;
                  const parts = [`fp${r.footprint}`];
                  if (r.attack) parts.push(`atk${r.attack}`);
                  if (r.trigger) parts.push(`trig${r.trigger}`);
                  if (r.aoe) parts.push(`aoe${r.aoe}`);
                  const statParts = [];
                  if (st.hp) statParts.push(`HP ${st.hp}`);
                  statParts.push(id === "poison-gas" ? `ATK ${st.atk}/s x 5초` : `ATK ${st.atk}`);
                  if (st.aspd) statParts.push(`AS ${st.aspd}`);
                  return (
                    <Entry
                      key={id}
                      dim={!owned}
                      token={<Token icon={TRAP_ICON[id]} tone="trap" locked={!owned} />}
                      name={t.name}
                      chips={
                        <>
                          <Chip>{ZONE_LABEL[t.zone]}</Chip>
                          {t.canHitAir ? <Chip>대공</Chip> : null}
                          {owned ? (
                            <Chip className="bg-emerald-950 text-emerald-200">보유 Lv.{trapLevels[id]}</Chip>
                          ) : (
                            <Chip className="bg-red-950 text-red-300">🔒 {unlockText(t.unlock)}</Chip>
                          )}
                        </>
                      }
                      stats={statParts.join(" · ")}
                      radii={parts.join(" · ")}
                      desc={t.description}
                    />
                  );
                })}
              </div>
            ))
          : null}

        {tab === "ADVENTURER" ? (
          <>
            {(["BASIC", "HERO"] as const).map((cls) => (
              <div key={cls} className="grid grid-cols-2 gap-1.5 [&>:first-child]:col-span-2">
                <SectionTitle>{cls === "BASIC" ? "기본 직업" : "영웅 · X-10 보스 데뷔"}</SectionTitle>
                {ADVENTURER_IDS.filter((id) => ADVENTURERS[id].class === cls).map((id) => {
                  const a = ADVENTURERS[id];
                  return (
                    <Entry
                      key={id}
                      token={<Token icon={ADVENTURER_ICON[id]} tone={cls === "HERO" ? "hero" : "enemy"} />}
                      name={a.name}
                      chips={
                        <>
                          <Chip className="bg-red-950/80 text-red-200">
                            {a.debutStage ? `데뷔 ${stageLabel("NORMAL", a.debutStage)}` : `${a.firstStage}층부터`}
                          </Chip>
                          {a.canHitAir ? <Chip>대공</Chip> : null}
                          {a.isHealer ? <Chip>힐러</Chip> : null}
                        </>
                      }
                      stats={`HP ${a.base.hp} · ATK ${a.base.atk} · ASPD ${a.base.aspd} · 이동 ${a.base.moveSpeed}`}
                      radii={radiiText(a.radii)}
                      desc={a.description}
                    />
                  );
                })}
              </div>
            ))}
            <p className="pt-2 text-center text-[10px] text-ash">일반 S층 적 배율 1.09^(S-1) (5장 완만) · 8층 보스 HP x1.6 · 영웅 난이도 x2.1</p>
          </>
        ) : null}
      </div>
    </ModalFrame>
  );
}
