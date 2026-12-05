"use client";

import { useState, type ReactNode } from "react";

import { ENEMIES, ENEMY_IDS, LORDS, LORD_IDS, LORD_TIER_STAT, MONSTERS, MONSTER_IDS, SKILLS, TRAPS, TRAP_IDS } from "@/data/balance";
import { GLOSSARY, cardBrief, enemyTags, enemyWeakness } from "@/data/describe";
import { LORE_ENEMY, LORE_LORD, LORE_MONSTER, LORE_TRAP } from "@/data/story";
import { useGameStore } from "@/store/useGameStore";

import { GameIcon, type IconName } from "../ui/GameIcons";
import { CloseButton, cx } from "../ui/GameUI";
import { ENEMY_CLASS_LABEL, ROLE_LABEL, TRAP_KIND_LABEL, ZONE_LABEL, stageLabelS } from "../ui/labels";
import { SpriteToken } from "../ui/SpriteToken";

type Tab = "MONSTER" | "TRAP" | "LORD" | "ENEMY" | "TERMS";

function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx("rounded px-1.5 py-px text-[10px] font-bold text-white shadow-[0_1px_0_rgb(0_0_0/0.3)]", className ?? "bg-[#6b4a2a]")}>{children}</span>;
}

type Item = { key: string; sprite: string; name: string; dim?: boolean; chips: ReactNode; stats: string; desc: string; extra?: ReactNode; lore?: string; ring?: "red" | "gold" };

function Branches({ a, b }: { a: { name: string; desc: string }; b: { name: string; desc: string } }) {
  return (
    <div className="mt-2 grid grid-cols-2 gap-1.5">
      {[a, b].map((x, i) => (
        <div key={i} className="rounded border border-[#8a6a3a] bg-[#fff6dc]/60 px-1.5 py-1">
          <p className="text-[10.5px] font-extrabold text-[#5a2a8a]">
            Ⅳ{i ? "B" : "A"} {x.name}
          </p>
          <p className="text-[10px] leading-snug text-[#4a3018]">{x.desc}</p>
        </div>
      ))}
    </div>
  );
}

const TABS: { value: Tab; label: string; icon: IconName }[] = [
  { value: "MONSTER", label: "몬스터", icon: "skull" },
  { value: "TRAP", label: "함정", icon: "rune" },
  { value: "LORD", label: "군주", icon: "crown" },
  { value: "ENEMY", label: "모험가", icon: "swords" },
  { value: "TERMS", label: "용어", icon: "book" },
];

export function CodexModal() {
  const closeOverlay = useGameStore((s) => s.closeOverlay);
  const unlockedMonsters = useGameStore((s) => s.unlockedMonsters);
  const unlockedTraps = useGameStore((s) => s.unlockedTraps);
  const ownedLords = useGameStore((s) => s.ownedLords);
  const [tab, setTab] = useState<Tab>("MONSTER");
  const [pick, setPick] = useState<Record<Tab, number>>({ MONSTER: 0, TRAP: 0, LORD: 0, ENEMY: 0, TERMS: 0 });

  const items: Item[] =
    tab === "MONSTER"
      ? MONSTER_IDS.map((id) => {
          const m = MONSTERS[id];
          return {
            key: id,
            sprite: m.sprites[0],
            name: m.name,
            dim: !unlockedMonsters.includes(id),
            chips: (
              <>
                <Chip className="bg-emerald-700">{ROLE_LABEL[m.role]}</Chip>
                <Chip>{ZONE_LABEL[m.zone]}</Chip>
                <Chip className="bg-violet-700">◆{m.cost}</Chip>
              </>
            ),
            stats: `HP ${m.hp} · ATK ${m.atk} · 공속 ${m.aspd}${m.block ? ` · 저지 ${m.block}` : ""}${m.range ? ` · 사거리 ${m.range}` : ""} · 지휘 ${m.command}`,
            desc: `${m.description} · ${cardBrief({ kind: "MONSTER", id }).strongVs}`,
            lore: LORE_MONSTER[id],
            extra: <Branches a={m.branches.A} b={m.branches.B} />,
          };
        })
      : tab === "TRAP"
        ? TRAP_IDS.map((id) => {
            const t = TRAPS[id];
            return {
              key: id,
              sprite: id,
              name: t.name,
              dim: !unlockedTraps.includes(id),
              chips: (
                <>
                  <Chip className="bg-amber-700">{TRAP_KIND_LABEL[t.kind]}</Chip>
                  <Chip>{ZONE_LABEL[t.zone]}</Chip>
                  <Chip className="bg-violet-700">◆{t.cost}</Chip>
                </>
              ),
              stats: `${t.hp ? `HP ${t.hp} · ` : ""}ATK ${t.atk}${t.range ? ` · 사거리 ${t.range}` : ""}${t.aoe ? ` · 광역 ${t.aoe}` : ""}${t.period ? ` · 주기 ${t.period}s` : ""}`,
              desc: `${t.description} · ${cardBrief({ kind: "TRAP", id }).strongVs}`,
              lore: LORE_TRAP[id],
              extra: <Branches a={t.branches.A} b={t.branches.B} />,
            };
          })
        : tab === "LORD"
          ? LORD_IDS.map((id) => {
              const l = LORDS[id];
              return {
                key: id,
                sprite: id,
                name: l.name,
                ring: "gold" as const,
                dim: !ownedLords.includes(id),
                chips: (
                  <>
                    {l.flying ? <Chip className="bg-sky-700">비행</Chip> : null}
                    <Chip className="bg-amber-700">{l.price ? `${l.price.toLocaleString()} G` : "기본"}</Chip>
                  </>
                ),
                stats: `HP ${l.hp}→${Math.round(l.hp * LORD_TIER_STAT[4])} · ATK ${l.atk}→${Math.round(l.atk * LORD_TIER_STAT[4])} (Ⅰ→Ⅳ) · 이동 ${l.move}${l.block ? ` · 저지 ${l.block}` : ""}`,
                desc: l.description,
                lore: LORE_LORD[id],
                extra: (
                  <div className="mt-2 space-y-1">
                    {l.skills.map((sk) => (
                      <p key={sk.id} className="text-[10.5px] leading-snug text-[#3a2410]">
                        <span className="font-extrabold text-[#1f4a8a]">{SKILLS[sk.id].name}</span> ({sk.cd}초) — {SKILLS[sk.id].desc}
                      </p>
                    ))}
                  </div>
                ),
              };
            })
          : tab === "ENEMY"
            ? ENEMY_IDS.map((id) => {
                const e = ENEMIES[id];
                return {
                  key: id,
                  sprite: e.sprite,
                  name: e.name,
                  ring: e.cls === "BOSS" ? ("red" as const) : undefined,
                  chips: (
                    <>
                      <Chip className={e.cls === "BOSS" ? "bg-red-700" : e.cls === "HERO" ? "bg-amber-700" : undefined}>{ENEMY_CLASS_LABEL[e.cls]}</Chip>
                      {e.flying ? <Chip className="bg-sky-700">비행</Chip> : null}
                      <Chip>{stageLabelS(e.firstStage)}~</Chip>
                    </>
                  ),
                  stats: `HP ${e.hp} · ATK ${e.atk} · 이동 ${e.move}${e.armor ? ` · 방어 ${Math.round(e.armor * 100)}%` : ""}${e.magicResist ? ` · 마저 ${Math.round(e.magicResist * 100)}%` : ""} · ${e.cls === "BOSS" ? "통과 시 즉시 패배" : `생명 ${e.lives}`}`,
                  desc: e.description,
                  lore: LORE_ENEMY[id],
                  extra: (
                    <div className="mt-2 space-y-0.5">
                      <p className="text-[10.5px] leading-snug text-[#3a2410]">{enemyTags(id).map((t) => `${t.icon} ${t.text}`).join("  ")}</p>
                      <p className="text-[10.5px] font-bold text-emerald-800">약점 · {enemyWeakness(id)}</p>
                    </div>
                  ),
                };
              })
            : [];
  const sel = items[Math.min(pick[tab], items.length - 1)];

  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center p-2">
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/75" onClick={closeOverlay} />
      {/* 가죽 표지 */}
      <div className="relative flex h-full max-h-[390px] w-full max-w-[700px] animate-pop-in rounded-[14px] border-[3px] border-[#1a0e05] bg-gradient-to-b from-[#6a3a1c] to-[#3a1e0c] p-2 pl-[62px] shadow-[inset_0_0_0_2px_#c9a046,0_10px_24px_rgb(0_0_0/0.6)]">
        {/* 책갈피 탭 */}
        <div className="absolute top-6 left-1 flex flex-col gap-1.5">
          {TABS.map((t) => {
            const on = t.value === tab;
            return (
              <button
                key={t.value}
                type="button"
                onClick={() => setTab(t.value)}
                className={cx(
                  "touch-hit flex h-[54px] w-[58px] flex-col items-center justify-center rounded-l-lg border-2 border-r-0 border-[#1a0e05] transition-transform",
                  on ? "translate-x-1 bg-gradient-to-b from-[#ffe08a] to-[#d08a1c]" : "bg-gradient-to-b from-[#7a5230] to-[#4a2c14]",
                )}
              >
                <GameIcon name={t.icon} size={24} />
                <span className={cx("mt-0.5 text-[10.5px] font-extrabold", on ? "text-[#3a1e04]" : "ec-text")}>{t.label}</span>
              </button>
            );
          })}
        </div>
        <CloseButton onClick={closeOverlay} className="absolute -top-2.5 -right-2.5 z-10" />
        {/* 펼친 책 */}
        <div className="ec-parch relative flex min-w-0 flex-1 overflow-hidden">
          <div className="pointer-events-none absolute inset-y-0 left-1/2 w-6 -translate-x-1/2 bg-gradient-to-r from-transparent via-[#8a5a24]/45 to-transparent" />
          {tab === "TERMS" ? (
            <div className="game-scroll grid flex-1 grid-cols-2 content-start gap-x-8 gap-y-2 px-4 py-3">
              {GLOSSARY.map((g) => (
                <div key={g.term} className="border-b border-dashed border-[#a07a44] pb-1.5">
                  <p className="text-[13px] font-extrabold text-[#7a2a0a]">{g.term}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#3a2410]">{g.text}</p>
                </div>
              ))}
            </div>
          ) : (
            <>
              {/* 왼쪽 페이지 — 초상화 목록 */}
              <div className="flex w-1/2 flex-col py-2 pr-4 pl-3">
                <p className="text-center font-[family-name:var(--font-display)] text-[17px] text-[#5a2e0a]">{TABS.find((t) => t.value === tab)?.label} 도감</p>
                <p className="text-center text-[9.5px] text-[#7a5a34]">수치는 Ⅰ단계 · 1챕터 기준</p>
                <div className="game-scroll mt-1.5 grid flex-1 grid-cols-4 content-start gap-x-1 gap-y-1.5">
                  {items.map((it, i) => {
                    const on = sel?.key === it.key;
                    return (
                      <button key={it.key} type="button" onClick={() => setPick((p) => ({ ...p, [tab]: i }))} className="flex flex-col items-center">
                        <span className={cx("ec-ring ec-ring-thin relative flex size-[50px] items-center justify-center overflow-hidden", it.ring === "red" && "ec-ring-red", on && "ring-[3px] ring-[#ffd34d] ring-offset-1 ring-offset-[#e8d2a4]", it.dim && "grayscale brightness-50")}>
                          <SpriteToken id={it.sprite} size={46} animate={false} />
                        </span>
                        <span className={cx("mt-0.5 w-full truncate text-center text-[10px] font-bold", on ? "text-[#7a2a0a]" : "text-[#4a3018]")}>{it.dim ? "???" : it.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              {/* 오른쪽 페이지 — 상세 */}
              {sel ? (
                <div className="game-scroll flex w-1/2 flex-col py-2.5 pr-3 pl-4">
                  <div className="flex items-center gap-2.5">
                    <span className={cx("ec-ring flex size-[68px] shrink-0 items-center justify-center overflow-hidden", sel.ring === "red" && "ec-ring-red")}>
                      <SpriteToken id={sel.sprite} size={64} />
                    </span>
                    <div className="min-w-0">
                      <p className="font-[family-name:var(--font-display)] text-[20px] leading-tight text-[#3a1e04]">{sel.name}</p>
                      <div className="mt-1 flex flex-wrap gap-1">{sel.chips}</div>
                    </div>
                  </div>
                  <p className="mt-2 rounded bg-[#5a3a1c]/10 px-1.5 py-1 font-mono text-[10.5px] text-[#5a2e0a] tabular-nums">{sel.stats}</p>
                  <p className="mt-1.5 text-[11.5px] leading-snug text-[#3a2410]">{sel.desc}</p>
                  {sel.extra}
                  {sel.lore ? <p className="mt-2 border-l-2 border-[#a07a44] pl-2 text-[10.5px] leading-snug text-[#6a4a2a] italic">{sel.lore}</p> : null}
                  {sel.dim ? <p className="mt-2 text-center text-[10.5px] font-bold text-[#8a2a1a]">아직 해금되지 않았습니다</p> : null}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
