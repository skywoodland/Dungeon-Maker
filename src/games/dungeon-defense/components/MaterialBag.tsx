"use client";

import { Hammer, RefreshCw } from "lucide-react";
import { MATERIAL_BY_ID } from "../data/materials";
import { findRecipe } from "../data/recipes";
import { canFuseMaterials, type MaterialItem } from "../engine/fusion";
import { FORM_LABEL } from "../engine/describe";
import { ElementBadge } from "./ui";

interface Props {
  materials: MaterialItem[];
  first: string | null;
  second: string | null;
  onPick: (uid: string) => void;
  onCraft: () => void;
  onCancel: () => void;
  onOpenExchange: () => void;
}

/**
 * 기본 재료 가방
 * - 첫 재료를 고르면 60개 레시피상 조합 가능한 짝 재료만 밝게, 나머지는 흐리게 표시한다.
 */
export function MaterialBag({ materials, first, second, onPick, onCraft, onCancel, onOpenExchange }: Props) {
  const firstItem = materials.find((m) => m.uid === first) ?? null;
  const secondItem = materials.find((m) => m.uid === second) ?? null;
  const recipe = firstItem && secondItem ? findRecipe(firstItem.id, secondItem.id) : null;
  const partnerCount = firstItem
    ? materials.filter((m) => m.uid !== firstItem.uid && canFuseMaterials(firstItem.id, m.id)).length
    : 0;

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-semibold">
          🎒 기본 재료 가방 <span className="text-sm text-zinc-400">({materials.length})</span>
        </h2>
        <button
          type="button"
          onClick={onOpenExchange}
          disabled={materials.length < 2}
          className="flex items-center gap-1 rounded-lg bg-zinc-800 px-3 py-1.5 text-sm hover:bg-zinc-700 disabled:opacity-40"
        >
          <RefreshCw size={14} /> 재료 교환
        </button>
      </div>

      <p className="mb-3 min-h-5 text-xs text-zinc-400">
        {firstItem
          ? partnerCount > 0
            ? `${MATERIAL_BY_ID[firstItem.id].name}와(과) 조합 가능한 재료 ${partnerCount}개가 밝게 표시됩니다.`
            : `가방 안에 ${MATERIAL_BY_ID[firstItem.id].name}와(과) 조합 가능한 재료가 없습니다. 교환을 이용해 보세요.`
          : "재료를 하나 고르면 조합 가능한 짝이 하이라이트됩니다."}
      </p>

      {materials.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-500">재료를 모두 사용했습니다.</p>
      ) : (
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-5 xl:grid-cols-6">
          {materials.map((m) => {
            const def = MATERIAL_BY_ID[m.id];
            const isSelected = m.uid === first || m.uid === second;
            const compatible = firstItem && m.uid !== firstItem.uid && canFuseMaterials(firstItem.id, m.id);
            const dimmed = firstItem && !isSelected && !compatible;
            return (
              <li key={m.uid}>
                <button
                  type="button"
                  onClick={() => onPick(m.uid)}
                  title={def.description}
                  className={`flex w-full flex-col items-center rounded-xl border px-1 py-2 transition ${
                    isSelected
                      ? "border-violet-400 bg-violet-500/25 ring-2 ring-violet-400"
                      : compatible
                        ? "border-emerald-400/70 bg-emerald-500/15 shadow-[0_0_12px_rgba(52,211,153,0.35)]"
                        : "border-zinc-700 bg-zinc-800/60 hover:border-zinc-500"
                  } ${dimmed ? "opacity-25 grayscale" : ""}`}
                >
                  <span className="text-2xl leading-none">{def.emoji}</span>
                  <span className="mt-1 text-xs">{def.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {firstItem && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-zinc-800/70 p-3 text-sm">
          <span>
            {MATERIAL_BY_ID[firstItem.id].emoji} {MATERIAL_BY_ID[firstItem.id].name} +{" "}
            {secondItem ? `${MATERIAL_BY_ID[secondItem.id].emoji} ${MATERIAL_BY_ID[secondItem.id].name}` : "?"}
          </span>
          {recipe && (
            <span className="flex items-center gap-1.5">
              → <b>{recipe.emoji} {recipe.name}</b>
              <span className="text-xs text-zinc-400">★1 {FORM_LABEL[recipe.form]}</span>
              <ElementBadge element={recipe.element} />
            </span>
          )}
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1.5 text-zinc-400 hover:bg-zinc-700">
              취소
            </button>
            <button
              type="button"
              onClick={onCraft}
              disabled={!recipe}
              className="flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold hover:bg-emerald-500 disabled:opacity-40"
            >
              <Hammer size={14} /> 1차 조합
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
