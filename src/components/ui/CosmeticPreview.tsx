"use client";

/**
 * 외형 · 전리품 미리보기 캔버스 — 몬스터/함정 색조, 코어 보석, 처치 연출, 전리품(적 스프라이트 + 받침대)
 */
import { useEffect, useRef } from "react";

import { DEFAULT_CORE, type CosmeticDef } from "@/data/cosmetics";

import { dais, deathStyle, gem } from "../battle/render";
import { drawSpriteLit, type SpriteId } from "../stage/sprites";
import { cx } from "./GameUI";

type Props =
  | { kind: "cosmetic"; def: CosmeticDef; size?: number; className?: string }
  | { kind: "trophy"; sprite: string; owned: boolean; boss?: boolean; size?: number; className?: string }
  | { kind: "default"; slot: string; size?: number; className?: string };

export function CosmeticPreview(props: Props) {
  const size = props.size ?? 64;
  const ref = useRef<HTMLCanvasElement>(null);
  const key = props.kind === "cosmetic" ? props.def.id : props.kind === "trophy" ? `${props.sprite}:${props.owned}` : props.slot;

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const vp = cv.getBoundingClientRect().width / size || 1;
    const k = Math.min(3, (window.devicePixelRatio || 1) * vp);
    cv.width = Math.round(size * k);
    cv.height = Math.round(size * k);
    const c = cv.getContext("2d");
    if (!c) return;
    let raf = 0;
    let last = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < 40) return;
      last = now;
      const t = (now - t0) / 1000;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, cv.width, cv.height);
      c.setTransform(k, 0, 0, k, 0, 0);
      const m = size / 2;
      if (props.kind === "trophy") {
        dais(c, m, size * 0.8, size * 0.32, size * 0.1, props.owned ? (props.boss ? "rgba(251,191,36,0.9)" : "rgba(214,176,92,0.7)") : "rgba(80,80,90,0.5)", t);
        c.save();
        c.translate(m, size * 0.5 + Math.sin(t * 1.5) * 1.5);
        drawSpriteLit(c, props.sprite as SpriteId, size * 0.27, { t }, 0, props.owned ? undefined : "rgba(8,6,10,0.88)");
        c.restore();
        return;
      }
      const slot = props.kind === "cosmetic" ? props.def.slot : props.slot;
      const def = props.kind === "cosmetic" ? props.def : undefined;
      if (slot === "core") {
        const col = def?.core ?? DEFAULT_CORE;
        c.save();
        c.globalCompositeOperation = "lighter";
        const g = c.createRadialGradient(m, m, 2, m, m, size * 0.5);
        g.addColorStop(0, `rgba(${col.glow},0.45)`);
        g.addColorStop(1, `rgba(${col.glow},0)`);
        c.fillStyle = g;
        c.fillRect(0, 0, size, size);
        c.restore();
        dais(c, m, size * 0.8, size * 0.3, size * 0.1, `rgba(${col.glow},0.8)`, t);
        gem(c, m, size * 0.45 + Math.sin(t * 2) * 1.5, size * 0.56, size * 0.2, col.hi, col.mid, col.lo, 0.5 + Math.sin(t * 2.4) * 0.5);
      } else if (slot === "death") {
        const k2 = (t % 1.2) / 1.2;
        if (def?.death) deathStyle(c, { x: size * 1.4, y: -size }, { pos: { x: m, y: size * 0.62 }, r: size * 0.25 }, k2, def.death);
        else {
          c.fillStyle = `rgba(254,243,199,${1 - k2})`;
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2;
            c.beginPath();
            c.arc(m + Math.cos(a) * size * 0.25 * k2, size * 0.6 + Math.sin(a) * size * 0.25 * k2 - k2 * 10, 2.5, 0, Math.PI * 2);
            c.fill();
          }
        }
      } else {
        const id = slot.slice(2) as SpriteId;
        c.save();
        c.translate(m, m + 2);
        drawSpriteLit(c, id, size * 0.3, { t }, 0, undefined, def?.recolor);
        c.restore();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, size]);

  return <canvas ref={ref} aria-hidden className={cx("block shrink-0", props.className)} style={{ width: size, height: size }} />;
}
