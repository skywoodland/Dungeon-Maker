"use client";

import { ShieldCheck, ShieldOff } from "lucide-react";
import { FORM_LABEL } from "../engine/describe";
import { moduleTag, type UnitInstance } from "../engine/fusion";
import { ElementBadge, TierBadge } from "./ui";

/** 유닛 스탯 한 줄 요약 */
export function UnitStats({ unit }: { unit: UnitInstance }) {
  return (
    <span className="text-xs text-zinc-400">
      {unit.hp !== null && <>❤️ {unit.hp} · </>}⚔️ {unit.atk}
      {unit.attackInterval !== null && <> · {unit.attackInterval}s</>}
      {unit.cooldown !== null && unit.cooldown > 0 && <> · CD {unit.cooldown}s</>}
    </span>
  );
}

export function DisarmBadge({ unit }: { unit: UnitInstance }) {
  if (unit.disarmable === null) return null;
  return unit.disarmable ? (
    <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
      <ShieldOff size={12} /> 해제 {unit.disarmTime?.toFixed(1)}초
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
      <ShieldCheck size={12} /> 해제 불가
    </span>
  );
}

interface Props {
  unit: UnitInstance;
  selected?: boolean;
  /** undefined = 판정 없음, true = 재료로 쓸 수 있음, false = 불가 */
  compatible?: boolean;
  onClick?: () => void;
}

export function UnitCard({ unit, selected, compatible, onClick }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={unit.description}
      className={`flex w-full items-start gap-2 rounded-xl border p-2 text-left transition ${
        selected
          ? "border-violet-400 bg-violet-500/20 ring-2 ring-violet-400"
          : compatible
            ? "border-emerald-400/70 bg-emerald-500/10"
            : "border-zinc-700 bg-zinc-800/60 hover:border-zinc-500"
      } ${compatible === false && !selected ? "opacity-40" : ""}`}
    >
      <span className="text-2xl leading-none">{unit.emoji}</span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1">
          <TierBadge tier={unit.tier} />
          <span className="truncate text-sm font-semibold">{unit.name}</span>
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-zinc-500">{FORM_LABEL[unit.form]}</span>
          <ElementBadge element={unit.element} />
          {unit.modules.map((m) => (
            <ElementBadge key={m.element} element={m.element} label={moduleTag(m)} />
          ))}
        </span>
        <span className="mt-0.5 flex flex-wrap items-center gap-2">
          <UnitStats unit={unit} />
          <DisarmBadge unit={unit} />
        </span>
      </span>
    </button>
  );
}
