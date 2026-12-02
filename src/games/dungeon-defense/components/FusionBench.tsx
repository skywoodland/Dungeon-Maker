"use client";

import { ArrowLeftRight, Crown, Sparkles, X } from "lucide-react";
import { ADVENTURERS } from "../data/adventurers";
import { FORM_LABEL, describeEffects } from "../engine/describe";
import { fuseUnits, moduleTag, tierLabel, type FusionResult, type UnitInstance } from "../engine/fusion";
import { DisarmBadge, UnitCard } from "./UnitCard";
import { ElementBadge, TierBadge } from "./ui";

interface Props {
  base: UnitInstance | null;
  sub: UnitInstance | null;
  onClear: (slot: "base" | "sub") => void;
  onSwap: () => void;
  onFuse: () => void;
}

const KIND_LABEL = {
  fusion: "★2 융합",
  superFusion: "★3 초융합",
  awakening: "★3+ 각성",
  legendary: "★전설 탄생",
  mimic: "특수 변이",
} as const;

/** 미리보기 전용 — 실제 uid 는 [조합하기] 시점에 발급된다 */
export function previewFusion(base: UnitInstance | null, sub: UnitInstance | null): FusionResult | null {
  return base && sub ? fuseUnits(base, sub, () => "preview") : null;
}

function Slot({
  label,
  hint,
  unit,
  onClear,
}: {
  label: string;
  hint: string;
  unit: UnitInstance | null;
  onClear: () => void;
}) {
  return (
    <div className="flex-1">
      <div className="mb-1 text-xs font-semibold text-zinc-400">{label}</div>
      {unit ? (
        <div className="relative">
          <UnitCard unit={unit} selected />
          <button
            type="button"
            onClick={onClear}
            aria-label={`${label} 비우기`}
            className="absolute -top-2 -right-2 rounded-full bg-zinc-700 p-0.5 text-zinc-200 hover:bg-rose-600"
          >
            <X size={14} />
          </button>
        </div>
      ) : (
        <div className="flex h-[74px] items-center justify-center rounded-xl border border-dashed border-zinc-700 px-2 text-center text-xs text-zinc-500">
          {hint}
        </div>
      )}
    </div>
  );
}

function StatDelta({ label, before, after }: { label: string; before: number | null; after: number | null }) {
  if (after === null) return null;
  const up = before !== null && after > before;
  return (
    <div className="rounded-lg bg-zinc-800 px-3 py-2">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="font-mono text-lg font-bold">
        {before !== null && before !== after && <span className="text-sm text-zinc-500">{before} → </span>}
        <span className={up ? "text-emerald-300" : ""}>{after}</span>
      </div>
    </div>
  );
}

/** 융합 작업대: [본체 슬롯] + [재료 슬롯] → 미리보기 → [조합하기] */
export function FusionBench({ base, sub, onClear, onSwap, onFuse }: Props) {
  const result = previewFusion(base, sub);

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
      <h2 className="mb-1 font-semibold">⚗️ 융합 작업대</h2>
      <p className="mb-3 text-xs text-zinc-400">
        본체의 형태·배치 규칙은 유지되고, 재료의 속성 모듈이 이식됩니다. 보유 유닛을 클릭해 슬롯에 올리세요.
      </p>

      <div className="flex items-stretch gap-2">
        <Slot label="본체 슬롯" hint="형태를 유지할 유닛" unit={base} onClear={() => onClear("base")} />
        <button
          type="button"
          onClick={onSwap}
          disabled={!base && !sub}
          className="mt-5 self-center rounded-full bg-zinc-800 p-2 text-zinc-300 hover:bg-zinc-700 disabled:opacity-30"
          aria-label="슬롯 바꾸기"
          title="슬롯 바꾸기"
        >
          <ArrowLeftRight size={16} />
        </button>
        <Slot label="재료 슬롯" hint="속성을 이식할 유닛" unit={sub} onClear={() => onClear("sub")} />
      </div>

      <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
        {!result ? (
          <p className="py-4 text-center text-sm text-zinc-500">두 슬롯을 모두 채우면 조합 결과를 미리 볼 수 있습니다.</p>
        ) : !result.ok ? (
          <p className="py-4 text-center text-sm text-rose-300">⚠️ {result.reason}</p>
        ) : (
          <Preview result={result} base={base!} />
        )}
      </div>

      <button
        type="button"
        onClick={onFuse}
        disabled={!result?.ok}
        className={`mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-3 font-bold transition disabled:opacity-30 ${
          result?.ok && result.kind === "legendary"
            ? "bg-gradient-to-r from-amber-400 to-orange-500 text-zinc-950 hover:brightness-110"
            : "bg-violet-600 hover:bg-violet-500"
        }`}
      >
        <Sparkles size={16} /> 조합하기
      </button>
    </section>
  );
}

function Preview({ result, base }: { result: Extract<FusionResult, { ok: true }>; base: UnitInstance }) {
  const u = result.unit;
  const isLegend = result.kind === "legendary";
  const effects = [...u.innateEffects, ...u.moduleEffects];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">{KIND_LABEL[result.kind]}</span>
        {isLegend && (
          <span className="flex items-center gap-1 rounded-md bg-amber-400/20 px-2 py-0.5 text-xs font-bold text-amber-300">
            <Crown size={12} /> 전설!
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        <span className="text-4xl">{u.emoji}</span>
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            <TierBadge tier={u.tier} />
            <span className="text-lg font-bold">{u.name}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
            {tierLabel(u.tier)} · {FORM_LABEL[u.form]}
            <ElementBadge element={u.element} />
            {u.modules.map((m) => (
              <ElementBadge key={m.element} element={m.element} label={moduleTag(m)} />
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatDelta label="HP" before={base.hp} after={u.hp} />
        <StatDelta label="ATK" before={base.atk} after={u.atk} />
        <div className="rounded-lg bg-zinc-800 px-3 py-2">
          <div className="text-xs text-zinc-500">전설 여부</div>
          <div className={`font-bold ${isLegend ? "text-amber-300" : "text-zinc-400"}`}>{isLegend ? "예" : "아니오"}</div>
        </div>
        <div className="rounded-lg bg-zinc-800 px-3 py-2">
          <div className="text-xs text-zinc-500">도적 해제</div>
          <div className="text-sm font-bold">
            {u.disarmable === null ? <span className="text-zinc-400">해당 없음</span> : <DisarmBadge unit={u} />}
          </div>
        </div>
      </div>

      <div className="text-sm">
        <div className="text-xs font-semibold text-zinc-400">속성 효과</div>
        <p className="text-zinc-200">{describeEffects(effects)}</p>
      </div>
      {u.counters && (
        <p className="text-sm text-amber-200">
          🎯 카운터: {ADVENTURERS[u.counters].emoji} {ADVENTURERS[u.counters].name}
        </p>
      )}
      <p className="text-xs leading-relaxed text-zinc-400">{u.description}</p>
      {result.notes.length > 0 && (
        <ul className="space-y-0.5 text-xs text-violet-300">
          {result.notes.map((n) => (
            <li key={n}>• {n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
