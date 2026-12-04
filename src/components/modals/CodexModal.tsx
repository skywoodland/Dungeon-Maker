"use client";

import { BookOpen } from "lucide-react";
import { useState, type ReactNode } from "react";

import { ENEMIES, ENEMY_IDS, LORDS, LORD_IDS, LORD_TIER_STAT, MONSTERS, MONSTER_IDS, SKILLS, TRAPS, TRAP_IDS } from "@/data/balance";
import { GLOSSARY, cardBrief, enemyTags, enemyWeakness } from "@/data/describe";
import { LORE_ENEMY, LORE_LORD, LORE_MONSTER, LORE_TRAP } from "@/data/story";
import { useGameStore } from "@/store/useGameStore";

import { Segmented, cx } from "../ui/GameUI";
import { ENEMY_CLASS_LABEL, ROLE_LABEL, TRAP_KIND_LABEL, ZONE_LABEL, stageLabelS } from "../ui/labels";
import { SpriteToken } from "../ui/SpriteToken";
import { ModalFrame } from "./ModalFrame";

type Tab = "MONSTER" | "TRAP" | "LORD" | "ENEMY" | "TERMS";

function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("rounded px-1.5 py-px text-[9.5px] font-bold", className ?? "bg-stone-800 text-ash")}>{children}</span>;
}

function Entry({ sprite, name, chips, stats, desc, extra, dim, lore }: { sprite: string; name: string; chips: ReactNode; stats: string; desc: string; extra?: ReactNode; dim?: boolean; lore?: string }) {
  return (
    <div className={cx("flex gap-2.5 rounded-lg border border-stone-800 bg-black/35 p-2", dim && "opacity-55")}>
      <div className="flex size-12 shrink-0 items-center justify-center rounded-lg border border-stone-700 bg-stone-950">
        <SpriteToken id={sprite} size={44} animate={false} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-0.5 text-[13px] font-extrabold text-bone">{name}</span>
          {chips}
        </div>
        <p className="mt-0.5 font-mono text-[10px] text-amber-100/80 tabular-nums">{stats}</p>
        <p className="mt-0.5 text-[10.5px] leading-snug text-bone/70">{desc}</p>
        {extra}
        {lore ? <p className="mt-1 border-l-2 border-amber-800/60 pl-1.5 text-[9.5px] leading-snug text-amber-100/55 italic">{lore}</p> : null}
      </div>
    </div>
  );
}

function Branches({ a, b }: { a: { name: string; desc: string }; b: { name: string; desc: string } }) {
  return (
    <div className="mt-1 grid grid-cols-2 gap-1">
      {[a, b].map((x, i) => (
        <div key={i} className="rounded border border-violet-800/50 bg-violet-950/30 px-1.5 py-1">
          <p className="text-[10px] font-extrabold text-violet-200">
            Ⅳ{i ? "B" : "A"} {x.name}
          </p>
          <p className="text-[9.5px] leading-snug text-violet-100/60">{x.desc}</p>
        </div>
      ))}
    </div>
  );
}

export function CodexModal() {
  const closeOverlay = useGameStore((s) => s.closeOverlay);
  const unlockedMonsters = useGameStore((s) => s.unlockedMonsters);
  const unlockedTraps = useGameStore((s) => s.unlockedTraps);
  const ownedLords = useGameStore((s) => s.ownedLords);
  const [tab, setTab] = useState<Tab>("MONSTER");

  return (
    <ModalFrame title="도감" icon={<BookOpen className="size-4" />} onClose={closeOverlay} className="h-full">
      <div className="shrink-0 px-3 pt-2.5">
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: "MONSTER", label: "몬스터" },
            { value: "TRAP", label: "함정" },
            { value: "LORD", label: "군주" },
            { value: "ENEMY", label: "모험가" },
            { value: "TERMS", label: "용어" },
          ]}
        />
        <p className="mt-1.5 text-center text-[10px] text-ash">수치는 Ⅰ단계 · 1챕터 기준 — 강화는 전투 중 마력으로만</p>
      </div>

      <div className="game-scroll grid flex-1 grid-cols-2 content-start gap-1.5 px-3 pt-2 pb-3">
        {tab === "MONSTER"
          ? MONSTER_IDS.map((id) => {
              const m = MONSTERS[id];
              return (
                <Entry
                  key={id}
                  sprite={m.sprites[0]}
                  name={m.name}
                  dim={!unlockedMonsters.includes(id)}
                  chips={
                    <>
                      <Chip className="bg-emerald-950 text-emerald-200">{ROLE_LABEL[m.role]}</Chip>
                      <Chip>{ZONE_LABEL[m.zone]}</Chip>
                      <Chip className="bg-violet-950 text-violet-200">◆{m.cost}</Chip>
                    </>
                  }
                  stats={`HP ${m.hp} · ATK ${m.atk} · 공속 ${m.aspd}${m.block ? ` · 저지 ${m.block}` : ""}${m.range ? ` · 사거리 ${m.range}` : ""} · 지휘 ${m.command}`}
                  desc={`${m.description} · ${cardBrief({ kind: "MONSTER", id }).strongVs}`}
                  lore={LORE_MONSTER[id]}
                  extra={<Branches a={m.branches.A} b={m.branches.B} />}
                />
              );
            })
          : null}
        {tab === "TRAP"
          ? TRAP_IDS.map((id) => {
              const t = TRAPS[id];
              return (
                <Entry
                  key={id}
                  sprite={id}
                  name={t.name}
                  dim={!unlockedTraps.includes(id)}
                  chips={
                    <>
                      <Chip className="bg-amber-950 text-amber-200">{TRAP_KIND_LABEL[t.kind]}</Chip>
                      <Chip>{ZONE_LABEL[t.zone]}</Chip>
                      <Chip className="bg-violet-950 text-violet-200">◆{t.cost}</Chip>
                    </>
                  }
                  stats={`${t.hp ? `HP ${t.hp} · ` : ""}ATK ${t.atk}${t.range ? ` · 사거리 ${t.range}` : ""}${t.aoe ? ` · 광역 ${t.aoe}` : ""}${t.period ? ` · 주기 ${t.period}s` : ""}`}
                  desc={`${t.description} · ${cardBrief({ kind: "TRAP", id }).strongVs}`}
                  lore={LORE_TRAP[id]}
                  extra={<Branches a={t.branches.A} b={t.branches.B} />}
                />
              );
            })
          : null}
        {tab === "LORD"
          ? LORD_IDS.map((id) => {
              const l = LORDS[id];
              return (
                <Entry
                  key={id}
                  sprite={id}
                  name={l.name}
                  dim={!ownedLords.includes(id)}
                  chips={
                    <>
                      {l.flying ? <Chip className="bg-sky-950 text-sky-200">비행</Chip> : null}
                      <Chip className="bg-amber-950 text-amber-200">{l.price ? `${l.price.toLocaleString()} G` : "기본"}</Chip>
                    </>
                  }
                  stats={`HP ${l.hp}→${Math.round(l.hp * LORD_TIER_STAT[4])} · ATK ${l.atk}→${Math.round(l.atk * LORD_TIER_STAT[4])} (Ⅰ→Ⅳ) · 이동 ${l.move}${l.block ? ` · 저지 ${l.block}` : ""}`}
                  desc={l.description}
                  lore={LORE_LORD[id]}
                  extra={
                    <div className="mt-1 space-y-0.5">
                      {l.skills.map((s) => (
                        <p key={s.id} className="text-[9.5px] leading-snug text-sky-100/70">
                          <span className="font-extrabold text-sky-200">{SKILLS[s.id].name}</span> ({s.cd}초) — {SKILLS[s.id].desc}
                        </p>
                      ))}
                    </div>
                  }
                />
              );
            })
          : null}
        {tab === "ENEMY"
          ? ENEMY_IDS.map((id) => {
              const e = ENEMIES[id];
              return (
                <Entry
                  key={id}
                  sprite={e.sprite}
                  name={e.name}
                  chips={
                    <>
                      <Chip className={e.cls === "BOSS" ? "bg-red-950 text-red-200" : e.cls === "HERO" ? "bg-amber-950 text-amber-200" : undefined}>{ENEMY_CLASS_LABEL[e.cls]}</Chip>
                      {e.flying ? <Chip className="bg-sky-950 text-sky-200">비행</Chip> : null}
                      <Chip>{stageLabelS(e.firstStage)}~</Chip>
                    </>
                  }
                  stats={`HP ${e.hp} · ATK ${e.atk} · 이동 ${e.move}${e.armor ? ` · 방어 ${Math.round(e.armor * 100)}%` : ""}${e.magicResist ? ` · 마저 ${Math.round(e.magicResist * 100)}%` : ""} · ${e.cls === "BOSS" ? "통과 시 즉시 패배" : `생명 ${e.lives}`}`}
                  desc={e.description}
                  lore={LORE_ENEMY[id]}
                  extra={
                    <div className="mt-1">
                      <p className="text-[9.5px] leading-snug text-sky-100/70">{enemyTags(id).map((t) => `${t.icon} ${t.text}`).join("  ")}</p>
                      <p className="text-[9.5px] font-bold text-emerald-200/80">약점 · {enemyWeakness(id)}</p>
                    </div>
                  }
                />
              );
            })
          : null}
        {tab === "TERMS"
          ? GLOSSARY.map((g) => (
              <div key={g.term} className="rounded-lg border border-stone-800 bg-black/35 p-2">
                <p className="text-[12px] font-extrabold text-amber-200">{g.term}</p>
                <p className="mt-0.5 text-[10.5px] leading-snug text-bone/75">{g.text}</p>
              </div>
            ))
          : null}
      </div>
    </ModalFrame>
  );
}
