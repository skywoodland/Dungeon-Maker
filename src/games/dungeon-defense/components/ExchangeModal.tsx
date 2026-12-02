"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import type { MaterialId } from "../types/game";
import { MATERIALS, MATERIAL_BY_ID, MATERIAL_CATEGORY_LABEL } from "../data/materials";
import { EXCHANGE_RATE, type MaterialItem } from "../engine/fusion";
import { Modal } from "./ui";

interface Props {
  materials: MaterialItem[];
  onClose: () => void;
  onExchange: (give: string[], want: MaterialId) => void;
}

/** 재료 2:1 교환 — 안 쓰는 기본 재료 2개 → 원하는 기본 재료 1개 */
export function ExchangeModal({ materials, onClose, onExchange }: Props) {
  const [give, setGive] = useState<string[]>([]);
  const [want, setWant] = useState<MaterialId | null>(null);

  const toggle = (uid: string) =>
    setGive((prev) =>
      prev.includes(uid) ? prev.filter((u) => u !== uid) : prev.length >= EXCHANGE_RATE ? [prev[1], uid] : [...prev, uid],
    );

  const ready = give.length === EXCHANGE_RATE && want !== null;

  return (
    <Modal title="🔄 재료 교환 (2 : 1)" onClose={onClose}>
      <h3 className="mb-2 text-sm font-semibold text-zinc-300">
        1. 내놓을 재료 {EXCHANGE_RATE}개 선택 <span className="text-zinc-500">({give.length}/{EXCHANGE_RATE})</span>
      </h3>
      <ul className="mb-5 grid grid-cols-5 gap-2 sm:grid-cols-7">
        {materials.map((m) => {
          const def = MATERIAL_BY_ID[m.id];
          const on = give.includes(m.uid);
          return (
            <li key={m.uid}>
              <button
                type="button"
                onClick={() => toggle(m.uid)}
                className={`flex w-full flex-col items-center rounded-lg border py-1.5 text-xs transition ${
                  on ? "border-rose-400 bg-rose-500/20 ring-2 ring-rose-400" : "border-zinc-700 bg-zinc-800 hover:border-zinc-500"
                }`}
              >
                <span className="text-xl">{def.emoji}</span>
                {def.name}
              </button>
            </li>
          );
        })}
      </ul>

      <h3 className="mb-2 text-sm font-semibold text-zinc-300">2. 받을 재료 1개 선택</h3>
      <div className="space-y-2">
        {(["element", "structure", "creature", "special"] as const).map((cat) => (
          <div key={cat} className="flex flex-wrap items-center gap-1.5">
            <span className="w-16 shrink-0 text-xs text-zinc-500">{MATERIAL_CATEGORY_LABEL[cat]}</span>
            {MATERIALS.filter((m) => m.category === cat).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setWant(m.id)}
                className={`rounded-lg border px-2 py-1 text-sm transition ${
                  want === m.id
                    ? "border-emerald-400 bg-emerald-500/20 ring-2 ring-emerald-400"
                    : "border-zinc-700 bg-zinc-800 hover:border-zinc-500"
                }`}
              >
                {m.emoji} {m.name}
              </button>
            ))}
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-zinc-800/70 p-3 text-sm">
        <span>
          {give.length
            ? give.map((uid) => {
                const m = materials.find((x) => x.uid === uid);
                return m ? `${MATERIAL_BY_ID[m.id].emoji}` : "";
              })
            : "—"}{" "}
          → {want ? `${MATERIAL_BY_ID[want].emoji} ${MATERIAL_BY_ID[want].name}` : "?"}
        </span>
        <button
          type="button"
          disabled={!ready}
          onClick={() => want && onExchange(give, want)}
          className="flex items-center gap-1 rounded-lg bg-emerald-600 px-4 py-2 font-semibold hover:bg-emerald-500 disabled:opacity-40"
        >
          <RefreshCw size={14} /> 재료 교환
        </button>
      </div>
    </Modal>
  );
}
