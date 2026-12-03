"use client";

/**
 * 유닛 / 함정 / 모험가 / 아군 보스 아이콘 토큰
 * (정식 스프라이트 전까지 사용하는 아이콘 + 등급 테두리 토큰)
 */

import {
  Axe,
  Biohazard,
  Bomb,
  Bone,
  BrickWall,
  Bug,
  Cable,
  Crosshair,
  Crown,
  Droplets,
  Eye,
  Feather,
  Flame,
  Ghost,
  Heart,
  HeartPulse,
  Moon,
  Mountain,
  Shield,
  Skull,
  Sparkles,
  Sword,
  Swords,
  Target,
  TreeDeciduous,
  WandSparkles,
  Zap,
  type LucideIcon,
} from "lucide-react";

import type { AdventurerId, AllyBossId, MonsterId, TrapId, UnitTier } from "@/types/game";

import { TIER_STYLE, cx } from "./GameUI";

export const MONSTER_ICON: Record<MonsterId, LucideIcon> = {
  "mud-golem": Mountain,
  "stone-golem": Mountain,
  "iron-golem": Mountain,
  goblin: Sword,
  hobgoblin: Swords,
  troll: Axe,
  skeleton: Bone,
  "skeleton-mage": WandSparkles,
  lich: Skull,
  spider: Bug,
  "venom-spider": Bug,
  "giant-spider": Bug,
  bat: Moon,
  "vampire-bat": Droplets,
  gargoyle: Feather,
  dullahan: Ghost,
  vampire: Droplets,
  balrog: Flame,
};

export const TRAP_ICON: Record<TrapId, LucideIcon> = {
  "arrow-turret": Crosshair,
  "flame-turret": Flame,
  mine: Bomb,
  "spike-floor": Target,
  "poison-gas": Biohazard,
  "lightning-trap": Zap,
  "fire-tripwire": Cable,
  "crusher-wall": BrickWall,
};

export const ADVENTURER_ICON: Record<AdventurerId, LucideIcon> = {
  knight: Shield,
  archer: Crosshair,
  mage: WandSparkles,
  healer: Heart,
  paladin: Shield,
  ranger: Target,
  archmage: Sparkles,
  saint: HeartPulse,
};

export const ALLY_BOSS_ICON: Record<AllyBossId, LucideIcon> = {
  fenrir: Moon,
  chimera: Flame,
  "arcane-colossus": Eye,
  "corrupted-worldtree": TreeDeciduous,
  dragon: Crown,
};

const SIZE = {
  xs: { box: "size-[25px] rounded-lg border", icon: "size-3.5" },
  sm: { box: "size-8", icon: "size-4" },
  md: { box: "size-11", icon: "size-5" },
  lg: { box: "size-14", icon: "size-7" },
} as const;

export function Token({
  icon: Icon,
  tier,
  tone,
  size = "md",
  locked,
  className,
}: {
  icon: LucideIcon;
  tier?: UnitTier;
  /** 등급 대신 쓰는 색 (함정/모험가) */
  tone?: "trap" | "enemy" | "hero" | "boss";
  size?: keyof typeof SIZE;
  locked?: boolean;
  className?: string;
}) {
  const t = tier ? TIER_STYLE[tier] : null;
  const toneCls =
    tone === "trap"
      ? "border-orange-400/60 bg-gradient-to-b from-orange-900/70 to-stone-950 text-orange-200"
      : tone === "enemy"
        ? "border-red-400/50 bg-gradient-to-b from-red-900/60 to-stone-950 text-red-200"
        : tone === "hero"
          ? "border-yellow-300/70 bg-gradient-to-b from-yellow-800/60 to-red-950 text-yellow-100"
          : tone === "boss"
            ? "border-fuchsia-400/70 bg-gradient-to-b from-fuchsia-900/70 to-stone-950 text-fuchsia-100"
            : "";
  return (
    <div
      className={cx(
        "relative flex shrink-0 items-center justify-center rounded-xl border-2",
        SIZE[size].box,
        t ? cx(t.ring, t.bg, t.text, !locked && t.glow) : toneCls,
        locked && "border-stone-700 bg-stone-900 text-stone-600 grayscale",
        className,
      )}
    >
      <Icon className={SIZE[size].icon} strokeWidth={2.2} />
    </div>
  );
}
