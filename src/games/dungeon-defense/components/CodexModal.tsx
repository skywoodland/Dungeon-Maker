"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import type { Element, LegendaryDef, RecipeDef, UnitForm, UnitRequirement } from "../types/game";
import { MATERIAL_BY_ID } from "../data/materials";
import { RECIPES, RECIPE_BY_ID } from "../data/recipes";
import { ELEMENT_MODULES, LEGENDARIES, MIMIC, MODULE_STACK_RULE } from "../data/legendaries";
import { ADVENTURER_LIST, ADVENTURER_STAGE_SCALING } from "../data/adventurers";
import { ELEMENT_LABEL, FORM_LABEL, describeArea, describeEffects } from "../engine/describe";
import {
  DISARM_TIME,
  EXCHANGE_RATE,
  EXPLOSIVE_CHEST_ATK,
  EXPLOSIVE_ELEMENTS,
  TIER_RULES,
  getModuleEffects,
} from "../engine/fusion";
import { ElementBadge, Modal } from "./ui";

type TabId = "recipes" | "special" | "rules" | "adventurers";

const TABS: { id: TabId; label: string }[] = [
  { id: "recipes", label: "기본 60종" },
  { id: "special", label: "미믹·전설 8종" },
  { id: "rules", label: "융합·속성 규칙" },
  { id: "adventurers", label: "모험가 도감" },
];

const ELEMENTS: Element[] = ["fire", "water", "lightning", "poison", "dark", "physical"];
const FORMS: UnitForm[] = ["floor", "wall", "ambush", "decoy", "ground", "air"];

function matches(query: string, ...fields: (string | undefined)[]): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => f?.toLowerCase().includes(q));
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-2.5 py-1 text-xs transition ${
        active ? "bg-violet-600 text-white" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
      }`}
    >
      {children}
    </button>
  );
}

function Empty() {
  return <p className="py-10 text-center text-sm text-zinc-500">검색 결과가 없습니다.</p>;
}

export function CodexModal({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<TabId>("recipes");
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"all" | "trap" | "monster">("all");
  const [form, setForm] = useState<UnitForm | "all">("all");
  const [element, setElement] = useState<Element | "all">("all");

  return (
    <Modal title="📖 전체 조합 도감" onClose={onClose} wide>
      <div className="sticky -top-4 z-10 -mx-4 -mt-4 mb-4 space-y-3 border-b border-zinc-800 bg-zinc-900 px-4 pt-4 pb-3">
        <div className="flex gap-1 overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium ${
                tab === t.id ? "bg-zinc-100 text-zinc-900" : "text-zinc-400 hover:bg-zinc-800"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2">
          <Search size={14} className="text-zinc-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="이름 · 재료 · 효과로 검색"
            className="w-full bg-transparent text-sm outline-none placeholder:text-zinc-600"
          />
        </label>
        {(tab === "recipes" || tab === "special") && (
          <div className="space-y-1.5">
            {tab === "recipes" && (
              <div className="flex flex-wrap gap-1">
                <Chip active={type === "all"} onClick={() => setType("all")}>전체</Chip>
                <Chip active={type === "trap"} onClick={() => setType("trap")}>함정</Chip>
                <Chip active={type === "monster"} onClick={() => setType("monster")}>몬스터</Chip>
                <span className="mx-1 border-l border-zinc-700" />
                <Chip active={form === "all"} onClick={() => setForm("all")}>모든 형태</Chip>
                {FORMS.map((f) => (
                  <Chip key={f} active={form === f} onClick={() => setForm(f)}>
                    {FORM_LABEL[f]}
                  </Chip>
                ))}
              </div>
            )}
            <div className="flex flex-wrap gap-1">
              <Chip active={element === "all"} onClick={() => setElement("all")}>모든 속성</Chip>
              {ELEMENTS.map((el) => (
                <Chip key={el} active={element === el} onClick={() => setElement(el)}>
                  {ELEMENT_LABEL[el]}
                </Chip>
              ))}
            </div>
          </div>
        )}
      </div>

      {tab === "recipes" && <RecipeTab query={query} type={type} form={form} element={element} />}
      {tab === "special" && <SpecialTab query={query} element={element} />}
      {tab === "rules" && <RulesTab query={query} />}
      {tab === "adventurers" && <AdventurerTab query={query} />}
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* 탭 1: 기본 60종                                                     */
/* ------------------------------------------------------------------ */

function recipeStats(r: RecipeDef): string {
  if (r.type === "monster") {
    return `❤️ ${r.hp} · ⚔️ ${r.atk} · ${r.attackInterval === null ? "1회용" : `${r.attackInterval}s`} · 사거리 ${r.range}`;
  }
  const cd = r.triggerMode === "once" ? "1회용" : r.triggerMode === "continuous" ? "상시" : `CD ${r.cooldown}s`;
  return `⚔️ ${r.atk} · ${cd} · ${describeArea(r.area)}`;
}

function RecipeTab({
  query,
  type,
  form,
  element,
}: {
  query: string;
  type: "all" | "trap" | "monster";
  form: UnitForm | "all";
  element: Element | "all";
}) {
  const list = useMemo(
    () =>
      RECIPES.filter(
        (r) =>
          (type === "all" || r.type === type) &&
          (form === "all" || r.form === form) &&
          (element === "all" || r.element === element) &&
          matches(
            query,
            r.name,
            r.description,
            String(r.no),
            ...r.ingredients.map((i) => MATERIAL_BY_ID[i].name),
            ELEMENT_LABEL[r.element],
            FORM_LABEL[r.form],
          ),
      ),
    [query, type, form, element],
  );

  if (!list.length) return <Empty />;
  return (
    <>
      <p className="mb-2 text-xs text-zinc-500">{list.length} / {RECIPES.length}종</p>
      <ul className="grid gap-2 md:grid-cols-2">
        {list.map((r) => (
          <li key={r.id} className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-3">
            <div className="flex items-start gap-2">
              <span className="w-7 shrink-0 pt-0.5 font-mono text-xs text-zinc-600">#{r.no}</span>
              <span className="text-2xl leading-none">{r.emoji}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <b className="text-sm">{r.name}</b>
                  <span className="text-xs text-zinc-500">{FORM_LABEL[r.form]}</span>
                  <ElementBadge element={r.element} />
                  {r.type === "monster" && r.undead && <span className="text-xs text-violet-300">💀 언데드</span>}
                </div>
                <div className="mt-1 text-xs text-zinc-300">
                  {r.ingredients.map((i) => `${MATERIAL_BY_ID[i].emoji} ${MATERIAL_BY_ID[i].name}`).join(" + ")}
                </div>
                <div className="mt-1 text-xs text-zinc-400">{recipeStats(r)}</div>
                <div className="mt-1 text-xs text-zinc-400">{r.description}</div>
                {r.effects.length > 0 && <div className="mt-1 text-xs text-violet-300">{describeEffects(r.effects)}</div>}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 탭 2: 미믹 · 전설                                                   */
/* ------------------------------------------------------------------ */

function requirementText(req: UnitRequirement): string {
  const mod = req.element === "any" ? "아무 속성" : `[${ELEMENT_MODULES[req.element].tag}]`;
  return `★2 ${FORM_LABEL[req.form]} ${mod}`;
}

function legendStats(l: LegendaryDef): string {
  if (l.type === "monster") return `❤️ ${l.hp} · ⚔️ ${l.atk} · ${l.attackInterval}s · 사거리 ${l.range}`;
  const cd = l.triggerMode === "once" ? "1회용" : l.triggerMode === "continuous" ? "상시" : `CD ${l.cooldown}s`;
  return `⚔️ ${l.atk} · ${cd} · ${describeArea(l.area)}`;
}

function SpecialTab({ query, element }: { query: string; element: Element | "all" }) {
  const chest = RECIPE_BY_ID["fake_chest"];
  const showMimic =
    (element === "all" || element === MIMIC.element) && matches(query, MIMIC.name, MIMIC.description, "미믹", "변이");
  const legends = LEGENDARIES.filter(
    (l) =>
      (element === "all" || l.element === element) &&
      matches(
        query,
        l.name,
        l.description,
        ADVENTURER_LIST.find((a) => a.id === l.counters)?.name,
        ...l.requires.map(requirementText),
      ),
  );

  if (!showMimic && !legends.length) return <Empty />;
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {showMimic && (
        <li className="rounded-xl border border-sky-700/60 bg-sky-950/30 p-3">
          <div className="flex items-center gap-2">
            <span className="text-3xl">{MIMIC.emoji}</span>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-md bg-sky-600 px-1.5 py-0.5 text-xs font-bold">★2 특수 변이체</span>
                <b>{MIMIC.name}</b>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-400">
                {FORM_LABEL[MIMIC.form]} <ElementBadge element={MIMIC.element} />
              </div>
            </div>
          </div>
          <div className="mt-2 rounded-lg bg-zinc-900 px-2 py-1.5 text-xs text-sky-200">
            🧪 {chest.emoji} {chest.name} (★1) + 어둠 속성 ★1 (순서 무관)
          </div>
          <div className="mt-2 text-xs text-zinc-400">
            ❤️ {MIMIC.hp} · ⚔️ {MIMIC.atk} · {MIMIC.attackInterval}s · 사거리 {MIMIC.range}
          </div>
          <p className="mt-1 text-xs text-zinc-400">{MIMIC.description}</p>
          <p className="mt-1 text-xs text-violet-300">{describeEffects(MIMIC.effects)}</p>
        </li>
      )}
      {legends.map((l) => {
        const counter = ADVENTURER_LIST.find((a) => a.id === l.counters);
        return (
          <li key={l.id} className="rounded-xl border border-amber-600/50 bg-amber-950/20 p-3">
            <div className="flex items-center gap-2">
              <span className="text-3xl">{l.emoji}</span>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-md bg-gradient-to-r from-amber-400 to-orange-500 px-1.5 py-0.5 text-xs font-bold text-zinc-950">
                    ★전설
                  </span>
                  <b>{l.name}</b>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
                  {FORM_LABEL[l.form]} <ElementBadge element={l.element} />
                  {counter && (
                    <span className="text-amber-200">
                      🎯 {counter.emoji} {counter.name} 카운터
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="mt-2 rounded-lg bg-zinc-900 px-2 py-1.5 text-xs text-amber-100">
              🧪 {requirementText(l.requires[0])} + {requirementText(l.requires[1])} (순서 무관)
            </div>
            <div className="mt-2 text-xs text-zinc-400">{legendStats(l)} · 🛡️ 도적 해제 불가</div>
            <p className="mt-1 text-xs text-zinc-400">{l.description}</p>
            {l.effects.length > 0 && <p className="mt-1 text-xs text-violet-300">{describeEffects(l.effects)}</p>}
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* 탭 3: 융합 · 속성 규칙                                               */
/* ------------------------------------------------------------------ */

function RulesTab({ query }: { query: string }) {
  const tiers = ([1, 2, 3, "awakened"] as const).map((t) => TIER_RULES[t]);
  const disarm = (t: keyof typeof TIER_RULES) =>
    DISARM_TIME[t] !== undefined ? `${DISARM_TIME[t]!.toFixed(1)}초` : "해제 불가";

  const rules: { title: string; body: string[] }[] = [
    {
      title: "🧪 1차 조합",
      body: [
        "서로 다른 기본 재료 2개를 조합하면 60개 레시피 중 하나의 ★1 유닛이 만들어집니다. (순서 무관)",
        "가방에서 재료를 하나 고르면 조합 가능한 짝만 밝게 표시됩니다.",
      ],
    },
    {
      title: "🔄 재료 2:1 교환",
      body: [`안 쓰는 기본 재료 ${EXCHANGE_RATE}개를 원하는 기본 재료 1개로 즉시 교환할 수 있습니다.`],
    },
    {
      title: "⚗️ 방식 B 자동 조립",
      body: [
        "본체 슬롯 유닛의 형태(바닥·벽면·매복·미끼·지상·공중)와 배치 규칙은 그대로 유지됩니다.",
        "재료 슬롯 유닛의 대표 속성(★1: 고유 속성, ★2: 이식된 모듈 속성)이 본체에 속성 모듈로 이식됩니다.",
        "접두사([작열], [서리] …)와 설명은 이식된 모듈에 따라 자동 생성됩니다.",
        "★2 + ★1 초융합은 기존 모듈을 재료의 속성 모듈로 교체합니다. 같은 속성이면 [극]으로 강화됩니다.",
        "★2 + ★2 는 먼저 전설 7종의 시그니처를 확인하고, 불일치하면 두 속성 모듈을 동시에 가진 ★3+ 각성체가 됩니다.",
      ],
    },
    {
      title: `✴️ 같은 속성 중첩 [${MODULE_STACK_RULE.prefix}·OO]`,
      body: [
        `본체의 고유 속성 또는 기존 모듈과 같은 속성을 이식하면 [${MODULE_STACK_RULE.prefix}·OO] 표기가 붙고 속성 효과가 ${MODULE_STACK_RULE.effectMultiplier}배가 됩니다.`,
      ],
    },
    {
      title: "👅 특수 규칙 1 — 미믹",
      body: ["가짜 보물상자(★1) + 어둠 속성 ★1 → ★2 특수 변이체 '미믹' (순서 무관)."],
    },
    {
      title: "💥 특수 규칙 2 — 폭발 보물상자",
      body: [
        `가짜 보물상자(ATK 0)에 ${EXPLOSIVE_ELEMENTS.map((e) => ELEMENT_LABEL[e]).join("/")} 속성 ★1을 융합하면 폭발 기본 공격력 ${EXPLOSIVE_CHEST_ATK}이 자동 부여됩니다.`,
      ],
    },
    {
      title: "🗡️ 도적 해제",
      body: [
        `함정만 해제 대상입니다. ★1 ${disarm(1)} · ★2 ${disarm(2)} · ★3 / ★3+ / ★전설은 해제 불가.`,
      ],
    },
  ];

  const modules = ELEMENTS.map((el) => ELEMENT_MODULES[el]).filter((m) =>
    matches(query, m.tag, m.description, ELEMENT_LABEL[m.element], "모듈", "속성"),
  );
  const visibleRules = rules.filter((r) => matches(query, r.title, ...r.body));
  const showTiers = matches(query, "등급", "배율", "융합", ...tiers.map((t) => t.label));

  if (!modules.length && !visibleRules.length && !showTiers) return <Empty />;

  return (
    <div className="space-y-5">
      {showTiers && (
        <section>
          <h3 className="mb-2 text-sm font-semibold">등급별 배율 (원형 ★1 스탯 기준)</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead className="text-xs text-zinc-500">
                <tr>
                  <th className="py-1.5">등급</th>
                  <th>조합</th>
                  <th>HP</th>
                  <th>ATK</th>
                  <th>도적 해제</th>
                  <th>속성 모듈</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800">
                {tiers.map((t) => (
                  <tr key={String(t.tier)}>
                    <td className="py-1.5 font-semibold">{t.label}</td>
                    <td className="text-zinc-400">
                      {t.tier === 1 ? "재료 + 재료" : t.tier === 2 ? "★1 + ★1" : t.tier === 3 ? "★2 + ★1" : "★2 + ★2"}
                    </td>
                    <td>×{t.hpMultiplier}</td>
                    <td>×{t.atkMultiplier}</td>
                    <td>{disarm(t.tier)}</td>
                    <td className="text-zinc-400">{t.tier === 1 ? "없음" : t.tier === "awakened" ? "2개 동시" : "1개"}</td>
                  </tr>
                ))}
                <tr>
                  <td className="py-1.5 font-semibold text-amber-300">★전설</td>
                  <td className="text-zinc-400">★2 + ★2 (시그니처)</td>
                  <td colSpan={2} className="text-zinc-400">고유 스탯</td>
                  <td>해제 불가</td>
                  <td className="text-zinc-400">고유 효과</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {modules.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold">속성 모듈 6종</h3>
          <ul className="grid gap-2 sm:grid-cols-2">
            {modules.map((m) => (
              <li key={m.element} className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-3 text-xs">
                <div className="mb-1 flex items-center gap-1.5">
                  <ElementBadge element={m.element} label={`[${m.tag}]`} />
                  <span className="text-zinc-500">{ELEMENT_LABEL[m.element]} 속성</span>
                </div>
                <p className="text-zinc-300">{m.description}</p>
                <p className="mt-1 text-violet-300">
                  [{MODULE_STACK_RULE.prefix}·{m.tag}]: {describeEffects(getModuleEffects({ element: m.element, stacked: true }))}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {visibleRules.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">규칙</h3>
          {visibleRules.map((r) => (
            <div key={r.title} className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-3">
              <div className="mb-1 text-sm font-semibold">{r.title}</div>
              <ul className="list-disc space-y-0.5 pl-4 text-xs text-zinc-400">
                {r.body.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 탭 4: 모험가 도감                                                   */
/* ------------------------------------------------------------------ */

function AdventurerTab({ query }: { query: string }) {
  const list = ADVENTURER_LIST.filter((a) => {
    const legend = LEGENDARIES.find((l) => l.counters === a.id);
    return matches(query, a.name, a.description, legend?.name, a.row === "front" ? "전열" : "후열");
  });
  if (!list.length) return <Empty />;

  return (
    <>
      <p className="mb-2 text-xs text-zinc-500">
        1단계 기준 스펙 · 스테이지마다 HP/ATK +{Math.round(ADVENTURER_STAGE_SCALING * 100)}%
      </p>
      <ul className="grid gap-3 md:grid-cols-2">
        {list.map((a) => {
          const legend = LEGENDARIES.find((l) => l.counters === a.id);
          return (
            <li key={a.id} className="rounded-xl border border-zinc-800 bg-zinc-950/50 p-3">
              <div className="flex items-center gap-2">
                <span className="text-3xl">{a.emoji}</span>
                <div>
                  <div className="flex items-center gap-1.5">
                    <b>{a.name}</b>
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-400">
                      {a.row === "front" ? "전열" : "후열"}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-400">
                    ❤️ {a.hp} · ⚔️ {a.atk}
                    {a.attackInterval !== null && ` · ${a.attackInterval}s`} · 사거리 {a.range}
                  </div>
                </div>
              </div>
              <div className="mt-2 text-xs text-zinc-400">
                받는 피해: 근접 ×{a.damageTaken.melee} · 원거리 ×{a.damageTaken.ranged}
              </div>
              <p className="mt-1 text-xs text-zinc-300">{a.description}</p>
              {legend && (
                <p className="mt-2 rounded-lg bg-amber-950/40 px-2 py-1 text-xs text-amber-200">
                  🎯 천적: {legend.emoji} {legend.name}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
