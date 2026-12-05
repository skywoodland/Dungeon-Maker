"use client";

/**
 * 채색 아이콘 (v8) — 이미지 파일 없이 SVG 그라디언트 + 진한 외곽선으로 그린 게임 아이콘.
 * 선 아이콘(lucide) 대신 메뉴 · 재화 · 원형 버튼에 쓴다.
 */
import { useId, type ReactNode } from "react";

export type IconName =
  | "helmet"
  | "tree"
  | "scroll"
  | "book"
  | "chest"
  | "gear"
  | "swords"
  | "skull"
  | "portal"
  | "rune"
  | "castle"
  | "coin"
  | "gem"
  | "crystal"
  | "heart"
  | "star"
  | "lock"
  | "expand"
  | "trophy"
  | "crown"
  | "potion"
  | "back"
  | "flag"
  | "shield"
  | "flame"
  | "deck";

const INK = "#1a0e05";

function G({ id, stops, x2 = 0, y2 = 1 }: { id: string; stops: [number, string][]; x2?: number; y2?: number }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2={x2} y2={y2}>
      {stops.map(([o, c]) => (
        <stop key={o} offset={o} stopColor={c} />
      ))}
    </linearGradient>
  );
}
function R({ id, stops, cx = 0.4, cy = 0.35 }: { id: string; stops: [number, string][]; cx?: number; cy?: number }) {
  return (
    <radialGradient id={id} cx={cx} cy={cy} r="0.75">
      {stops.map(([o, c]) => (
        <stop key={o} offset={o} stopColor={c} />
      ))}
    </radialGradient>
  );
}

const GOLD: [number, string][] = [
  [0, "#fff6c4"],
  [0.35, "#ffd04a"],
  [0.7, "#d48a12"],
  [1, "#7a4306"],
];
const STEEL: [number, string][] = [
  [0, "#ffffff"],
  [0.4, "#c6d0da"],
  [0.75, "#7a8796"],
  [1, "#3a4350"],
];
const WOOD: [number, string][] = [
  [0, "#c48a52"],
  [0.5, "#8a5328"],
  [1, "#4a2a10"],
];

/** 하이라이트 (왼쪽 위 반사광) */
function Shine({ d }: { d: string }) {
  return <path d={d} fill="#fff" opacity="0.55" />;
}

export function GameIcon({ name, size = 28, className }: { name: IconName; size?: number; className?: string }) {
  const u = useId().replace(/:/g, "");
  const id = (k: string) => `${u}${k}`;
  const url = (k: string) => `url(#${id(k)})`;
  let body: ReactNode = null;
  const sw = { stroke: INK, strokeWidth: 2.6, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

  switch (name) {
    case "helmet":
      body = (
        <>
          <defs>
            <G id={id("g")} stops={GOLD} />
            <G id={id("h")} stops={[[0, "#fffdf2"], [0.6, "#e9dcc0"], [1, "#9a8a6a"]]} />
          </defs>
          <path d="M14 30 C6 26 4 14 9 6 C10 15 15 20 21 22 Z" fill={url("h")} {...sw} />
          <path d="M50 30 C58 26 60 14 55 6 C54 15 49 20 43 22 Z" fill={url("h")} {...sw} />
          <path d="M14 40 C14 22 22 13 32 13 C42 13 50 22 50 40 L50 50 L42 54 L42 44 L22 44 L22 54 L14 50 Z" fill={url("g")} {...sw} />
          <path d="M29 14 L32 8 L35 14 L35 44 L29 44 Z" fill={url("g")} {...sw} />
          <path d="M22 44 L42 44 L40 34 L24 34 Z" fill="#2a1a0c" {...sw} />
          <Shine d="M18 34 C18 24 22 18 28 16 C24 22 22 28 22 34 Z" />
        </>
      );
      break;
    case "tree":
      body = (
        <>
          <defs>
            <R id={id("l")} stops={[[0, "#d9ff8a"], [0.5, "#5cbf2a"], [1, "#1f5a0c"]]} />
            <G id={id("w")} stops={WOOD} x2={1} y2={0} />
          </defs>
          <path d="M28 58 L30 38 L22 32 L27 31 L31 35 L32 26 L34 34 L40 30 L44 31 L35 39 L37 58 Z" fill={url("w")} {...sw} />
          <path d="M32 6 C44 6 52 12 52 22 C58 26 56 38 46 38 C42 42 22 42 18 38 C8 38 6 26 12 22 C12 12 20 6 32 6 Z" fill={url("l")} {...sw} />
          <circle cx="24" cy="24" r="3" fill="#ffd04a" stroke={INK} strokeWidth="1.6" />
          <circle cx="40" cy="20" r="3" fill="#ffd04a" stroke={INK} strokeWidth="1.6" />
          <circle cx="36" cy="32" r="3" fill="#ffd04a" stroke={INK} strokeWidth="1.6" />
          <Shine d="M18 20 C20 13 26 10 32 10 C26 13 22 17 21 22 Z" />
        </>
      );
      break;
    case "scroll":
      body = (
        <>
          <defs>
            <G id={id("p")} stops={[[0, "#fff6dc"], [0.6, "#ecd29a"], [1, "#b88a4a"]]} />
            <G id={id("g")} stops={GOLD} />
          </defs>
          <path d="M16 10 L48 10 L48 50 C48 56 44 58 40 58 L16 58 C12 58 10 55 10 52 L16 50 Z" fill={url("p")} {...sw} />
          <path d="M12 10 C8 10 8 18 12 18 L20 18 L20 10 Z" fill={url("g")} {...sw} />
          <path d="M22 24 L42 24 M22 32 L42 32 M22 40 L36 40" stroke="#7a5326" strokeWidth="3" strokeLinecap="round" />
          <path d="M36 46 L42 52 L54 36" fill="none" stroke="#1a8a2a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M36 46 L42 52 L54 36" fill="none" stroke="#7cf05a" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
      break;
    case "book":
      body = (
        <>
          <defs>
            <G id={id("c")} stops={[[0, "#ff8a5a"], [0.5, "#b8301a"], [1, "#5a0f06"]]} />
            <G id={id("p")} stops={[[0, "#fffbe8"], [1, "#d8c08a"]]} />
            <G id={id("g")} stops={GOLD} />
          </defs>
          <path d="M8 14 C16 10 26 10 32 16 C38 10 48 10 56 14 L56 52 C48 48 38 48 32 54 C26 48 16 48 8 52 Z" fill={url("c")} {...sw} />
          <path d="M12 16 C18 14 26 14 31 19 L31 50 C26 46 18 45 12 47 Z" fill={url("p")} {...sw} />
          <path d="M52 16 C46 14 38 14 33 19 L33 50 C38 46 46 45 52 47 Z" fill={url("p")} {...sw} />
          <path d="M16 24 L27 25 M16 31 L27 32 M37 25 L48 24 M37 32 L48 31" stroke="#a88a5a" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="32" cy="56" r="4" fill={url("g")} stroke={INK} strokeWidth="2" />
        </>
      );
      break;
    case "chest":
      body = (
        <>
          <defs>
            <G id={id("w")} stops={WOOD} />
            <G id={id("g")} stops={GOLD} />
            <R id={id("o")} stops={[[0, "#fffbe0"], [0.4, "#ffd04a"], [1, "rgba(255,180,40,0)"]]} cx={0.5} cy={0.5} />
          </defs>
          <circle cx="32" cy="22" r="18" fill={url("o")} />
          <path d="M8 30 L56 30 L54 56 L10 56 Z" fill={url("w")} {...sw} />
          <path d="M8 30 C8 16 18 12 32 12 C46 12 56 16 56 30 Z" fill={url("w")} {...sw} />
          <path d="M8 30 L56 30 L56 36 L8 36 Z M20 13 L20 56 M44 13 L44 56" fill="none" stroke={INK} strokeWidth="2.6" />
          <path d="M17 14 L23 14 L23 56 L17 56 Z M41 14 L47 14 L47 56 L41 56 Z" fill={url("g")} {...sw} />
          <rect x="27" y="30" width="10" height="12" rx="2" fill={url("g")} {...sw} />
          <circle cx="32" cy="36" r="2" fill={INK} />
        </>
      );
      break;
    case "gear":
      body = (
        <>
          <defs>
            <G id={id("s")} stops={STEEL} />
          </defs>
          <path
            d="M28 4 L36 4 L37 11 L43 13.5 L48.5 9 L54.5 15 L50 20.5 L52.5 26.5 L60 27.5 L60 36.5 L52.5 37.5 L50 43.5 L54.5 49 L48.5 55 L43 50.5 L37 53 L36 60 L28 60 L27 53 L21 50.5 L15.5 55 L9.5 49 L14 43.5 L11.5 37.5 L4 36.5 L4 27.5 L11.5 26.5 L14 20.5 L9.5 15 L15.5 9 L21 13.5 L27 11 Z"
            fill={url("s")}
            {...sw}
          />
          <circle cx="32" cy="32" r="10" fill="#2a3340" {...sw} />
          <Shine d="M14 24 C16 16 22 12 28 11 C22 16 19 20 18 26 Z" />
        </>
      );
      break;
    case "swords":
      body = (
        <>
          <defs>
            <G id={id("s")} stops={STEEL} x2={1} y2={0} />
            <G id={id("g")} stops={GOLD} />
          </defs>
          {[1, -1].map((s) => (
            <g key={s} transform={s < 0 ? "translate(64 0) scale(-1 1)" : undefined}>
              <path d="M10 6 L18 8 L46 40 L40 46 L8 18 Z" fill={url("s")} {...sw} />
              <path d="M36 50 L50 36 L54 40 L40 54 Z" fill={url("g")} {...sw} />
              <path d="M46 46 L56 56" stroke={INK} strokeWidth="8" strokeLinecap="round" />
              <path d="M46 46 L56 56" stroke="#7a4a20" strokeWidth="4.5" strokeLinecap="round" />
              <circle cx="57" cy="57" r="4" fill={url("g")} stroke={INK} strokeWidth="2" />
            </g>
          ))}
        </>
      );
      break;
    case "skull":
      body = (
        <>
          <defs>
            <G id={id("b")} stops={[[0, "#ffffff"], [0.6, "#e6dcc6"], [1, "#9a8c70"]]} />
            <G id={id("f")} stops={[[0, "#fff0a0"], [0.4, "#ff8a1a"], [1, "#b81a0a"]]} />
          </defs>
          <path d="M10 30 C6 18 14 4 22 12 C22 2 30 0 32 6 C34 0 42 2 42 12 C50 4 58 18 54 30 Z" fill={url("f")} {...sw} />
          <path d="M14 30 C14 18 22 12 32 12 C42 12 50 18 50 30 C50 38 46 41 44 42 L44 52 L20 52 L20 42 C18 41 14 38 14 30 Z" fill={url("b")} {...sw} />
          <ellipse cx="25" cy="31" rx="5.5" ry="6" fill="#1a0a0a" />
          <ellipse cx="39" cy="31" rx="5.5" ry="6" fill="#1a0a0a" />
          <circle cx="25" cy="31" r="2" fill="#ff5a2a" />
          <circle cx="39" cy="31" r="2" fill="#ff5a2a" />
          <path d="M30 40 L32 36 L34 40 Z" fill="#1a0a0a" />
          <path d="M26 46 L26 52 M32 46 L32 52 M38 46 L38 52" stroke={INK} strokeWidth="2" />
        </>
      );
      break;
    case "portal":
      body = (
        <>
          <defs>
            <R id={id("v")} stops={[[0, "#ffffff"], [0.25, "#e3b8ff"], [0.6, "#7a2ae0"], [1, "#1a0640"]]} cx={0.5} cy={0.5} />
            <G id={id("s")} stops={[[0, "#9a9ab0"], [1, "#3a3a4a"]]} />
          </defs>
          <path d="M10 58 L10 28 C10 14 20 6 32 6 C44 6 54 14 54 28 L54 58 Z" fill={url("s")} {...sw} />
          <path d="M17 58 L17 29 C17 19 24 13 32 13 C40 13 47 19 47 29 L47 58 Z" fill={url("v")} {...sw} />
          <path d="M32 22 C40 22 42 34 34 36 C28 37 27 30 32 29" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />
          <path d="M22 50 C26 44 38 44 42 50" fill="none" stroke="#f0d8ff" strokeWidth="2" opacity="0.7" />
        </>
      );
      break;
    case "rune":
      body = (
        <>
          <defs>
            <G id={id("s")} stops={[[0, "#c9d6e0"], [0.6, "#7a8a99"], [1, "#3a4652"]]} />
            <R id={id("o")} stops={[[0, "#e8fbff"], [0.5, "#38c9f0"], [1, "rgba(30,140,220,0)"]]} cx={0.5} cy={0.5} />
          </defs>
          <circle cx="32" cy="32" r="26" fill={url("o")} />
          <path d="M20 8 L44 8 L54 30 L44 58 L20 58 L10 30 Z" fill={url("s")} {...sw} />
          <path d="M26 20 L38 20 L28 32 L40 32 L26 46" fill="none" stroke="#062a3a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M26 20 L38 20 L28 32 L40 32 L26 46" fill="none" stroke="#7ef0ff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
      break;
    case "castle":
      body = (
        <>
          <defs>
            <G id={id("s")} stops={[[0, "#f0e2c4"], [0.6, "#bfa77e"], [1, "#6e5a3a"]]} />
            <G id={id("r")} stops={[[0, "#ff7a5a"], [1, "#8a1a0a"]]} />
          </defs>
          <path d="M10 58 L10 24 L16 24 L16 18 L22 18 L22 24 L28 24 L28 30 L36 30 L36 24 L42 24 L42 18 L48 18 L48 24 L54 24 L54 58 Z" fill={url("s")} {...sw} />
          <path d="M8 24 L19 8 L30 24 Z M34 24 L45 8 L56 24 Z" fill={url("r")} {...sw} />
          <path d="M26 58 L26 46 C26 40 38 40 38 46 L38 58 Z" fill="#3a2410" {...sw} />
          <rect x="14" y="34" width="6" height="8" rx="3" fill="#3a2410" />
          <rect x="44" y="34" width="6" height="8" rx="3" fill="#3a2410" />
        </>
      );
      break;
    case "coin":
      body = (
        <>
          <defs>
            <G id={id("g")} stops={GOLD} />
          </defs>
          <circle cx="32" cy="32" r="26" fill={url("g")} {...sw} />
          <circle cx="32" cy="32" r="18" fill="none" stroke="#9a5a08" strokeWidth="3" />
          <path d="M32 18 L36 28 L46 28 L38 34 L41 45 L32 38 L23 45 L26 34 L18 28 L28 28 Z" fill="#fff3b0" stroke="#9a5a08" strokeWidth="2" strokeLinejoin="round" />
          <Shine d="M14 24 C18 14 26 10 32 10 C24 14 19 20 18 28 Z" />
        </>
      );
      break;
    case "gem":
      body = (
        <>
          <defs>
            <G id={id("a")} stops={[[0, "#eafcff"], [0.5, "#4fd6f2"], [1, "#0a6a9a"]]} />
            <G id={id("b")} stops={[[0, "#9ff0ff"], [1, "#0a4a7a"]]} />
          </defs>
          <path d="M14 22 L22 10 L42 10 L50 22 L32 56 Z" fill={url("a")} {...sw} />
          <path d="M14 22 L50 22 M22 10 L26 22 L32 56 L38 22 L42 10" fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path d="M26 22 L32 56 L14 22 Z" fill={url("b")} opacity="0.6" />
          <Shine d="M22 12 L28 12 L24 20 L18 20 Z" />
        </>
      );
      break;
    case "crystal":
      body = (
        <>
          <defs>
            <G id={id("a")} stops={[[0, "#f3e8ff"], [0.45, "#a774ff"], [1, "#3a0f8a"]]} />
            <R id={id("o")} stops={[[0, "rgba(220,190,255,0.9)"], [1, "rgba(120,60,240,0)"]]} cx={0.5} cy={0.5} />
          </defs>
          <circle cx="32" cy="32" r="28" fill={url("o")} />
          <path d="M32 4 L46 26 L32 60 L18 26 Z" fill={url("a")} {...sw} />
          <path d="M18 26 L46 26 M32 4 L32 60" stroke={INK} strokeWidth="1.8" opacity="0.6" />
          <Shine d="M30 10 L24 24 L30 24 Z" />
        </>
      );
      break;
    case "heart":
      body = (
        <>
          <defs>
            <G id={id("r")} stops={[[0, "#ff9a8a"], [0.45, "#e8241a"], [1, "#7a0606"]]} />
          </defs>
          <path d="M32 56 C14 44 6 34 6 22 C6 12 14 6 22 6 C27 6 30 9 32 13 C34 9 37 6 42 6 C50 6 58 12 58 22 C58 34 50 44 32 56 Z" fill={url("r")} {...sw} />
          <Shine d="M14 20 C14 14 18 11 23 11 C19 14 17 17 17 22 Z" />
        </>
      );
      break;
    case "star":
      body = (
        <>
          <defs>
            <G id={id("g")} stops={GOLD} />
          </defs>
          <path d="M32 4 L40 23 L60 24 L44 37 L50 58 L32 46 L14 58 L20 37 L4 24 L24 23 Z" fill={url("g")} {...sw} />
          <Shine d="M30 12 L26 24 L16 25 L26 27 Z" />
        </>
      );
      break;
    case "lock":
      body = (
        <>
          <defs>
            <G id={id("s")} stops={STEEL} />
            <G id={id("g")} stops={GOLD} />
          </defs>
          <path d="M20 30 L20 20 C20 12 26 8 32 8 C38 8 44 12 44 20 L44 30" fill="none" stroke={INK} strokeWidth="10" />
          <path d="M20 30 L20 20 C20 12 26 8 32 8 C38 8 44 12 44 20 L44 30" fill="none" stroke={url("s")} strokeWidth="5.5" />
          <rect x="12" y="28" width="40" height="30" rx="6" fill={url("g")} {...sw} />
          <circle cx="32" cy="40" r="4" fill={INK} />
          <path d="M32 42 L32 50" stroke={INK} strokeWidth="4" strokeLinecap="round" />
        </>
      );
      break;
    case "expand":
      body = (
        <>
          <defs>
            <G id={id("s")} stops={STEEL} />
          </defs>
          {["M8 24 L8 8 L24 8", "M40 8 L56 8 L56 24", "M56 40 L56 56 L40 56", "M24 56 L8 56 L8 40"].map((d) => (
            <g key={d}>
              <path d={d} fill="none" stroke={INK} strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
              <path d={d} fill="none" stroke={url("s")} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          ))}
        </>
      );
      break;
    case "trophy":
      body = (
        <>
          <defs>
            <G id={id("g")} stops={GOLD} />
          </defs>
          <path d="M18 8 L46 8 L46 22 C46 32 40 38 32 38 C24 38 18 32 18 22 Z" fill={url("g")} {...sw} />
          <path d="M18 14 C8 14 8 28 20 30 M46 14 C56 14 56 28 44 30" fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />
          <path d="M18 14 C8 14 8 28 20 30 M46 14 C56 14 56 28 44 30" fill="none" stroke="#f2b230" strokeWidth="3" strokeLinecap="round" />
          <path d="M28 38 L36 38 L36 46 L44 52 L44 58 L20 58 L20 52 L28 46 Z" fill={url("g")} {...sw} />
          <Shine d="M22 12 L28 12 L26 28 C24 26 22 22 22 18 Z" />
        </>
      );
      break;
    case "crown":
      body = (
        <>
          <defs>
            <G id={id("g")} stops={GOLD} />
          </defs>
          <path d="M8 50 L6 18 L20 32 L32 10 L44 32 L58 18 L56 50 Z" fill={url("g")} {...sw} />
          <rect x="8" y="48" width="48" height="8" rx="2" fill={url("g")} {...sw} />
          <circle cx="32" cy="38" r="5" fill="#e8241a" stroke={INK} strokeWidth="2" />
          <circle cx="18" cy="42" r="3.5" fill="#38c9f0" stroke={INK} strokeWidth="1.8" />
          <circle cx="46" cy="42" r="3.5" fill="#5ad04a" stroke={INK} strokeWidth="1.8" />
        </>
      );
      break;
    case "potion":
      body = (
        <>
          <defs>
            <G id={id("l")} stops={[[0, "#bff4ff"], [0.5, "#2aa8f0"], [1, "#0a3a8a"]]} />
          </defs>
          <path d="M26 6 L38 6 L38 20 C50 24 54 32 54 40 C54 52 44 58 32 58 C20 58 10 52 10 40 C10 32 14 24 26 20 Z" fill="#dff4ff" fillOpacity="0.35" {...sw} />
          <path d="M13 38 C20 34 44 34 51 38 C52 50 44 55 32 55 C20 55 12 50 13 38 Z" fill={url("l")} />
          <rect x="24" y="2" width="16" height="7" rx="2" fill="#a8743a" {...sw} />
          <Shine d="M18 30 C20 26 24 24 27 23 C24 28 22 32 22 38 L17 38 Z" />
        </>
      );
      break;
    case "back":
      body = (
        <>
          <defs>
            <G id={id("g")} stops={GOLD} />
          </defs>
          <path d="M8 32 L30 10 L30 22 L56 22 L56 42 L30 42 L30 54 Z" fill={url("g")} {...sw} />
          <Shine d="M14 32 L28 18 L28 25 Z" />
        </>
      );
      break;
    case "flag":
      body = (
        <>
          <defs>
            <G id={id("g")} stops={GOLD} />
            <G id={id("c")} stops={[[0, "#fff3d8"], [1, "#d8b880"]]} />
          </defs>
          <path d="M18 6 L18 58" stroke={INK} strokeWidth="6" strokeLinecap="round" />
          <path d="M18 6 L18 58" stroke="#8a5a28" strokeWidth="3" strokeLinecap="round" />
          <path d="M20 8 C30 4 38 14 52 9 L48 22 L54 32 C40 37 32 27 20 31 Z" fill={url("c")} {...sw} />
          <circle cx="18" cy="6" r="4" fill={url("g")} stroke={INK} strokeWidth="2" />
          <ellipse cx="22" cy="58" rx="12" ry="4" fill={url("g")} stroke={INK} strokeWidth="2" />
        </>
      );
      break;
    case "shield":
      body = (
        <>
          <defs>
            <G id={id("s")} stops={STEEL} />
            <G id={id("b")} stops={[[0, "#5ab0ff"], [1, "#0a2a6a"]]} />
          </defs>
          <path d="M32 4 L56 12 C56 34 48 50 32 60 C16 50 8 34 8 12 Z" fill={url("s")} {...sw} />
          <path d="M32 12 L48 17 C48 33 42 44 32 51 C22 44 16 33 16 17 Z" fill={url("b")} stroke={INK} strokeWidth="2" />
          <path d="M24 30 L30 36 L41 24" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
      break;
    case "flame":
      body = (
        <>
          <defs>
            <G id={id("f")} stops={[[0, "#fff6b0"], [0.4, "#ffae2a"], [0.8, "#e8401a"], [1, "#8a0f06"]]} />
          </defs>
          <path d="M32 4 C36 16 50 22 50 40 C50 52 42 60 32 60 C22 60 14 52 14 40 C14 30 20 24 24 18 C26 26 30 28 32 28 C30 20 30 12 32 4 Z" fill={url("f")} {...sw} />
          <path d="M32 34 C36 40 42 44 40 50 C38 56 26 56 25 49 C24 44 28 40 32 34 Z" fill="#fff6c0" />
        </>
      );
      break;
    case "deck":
      body = (
        <>
          <defs>
            <G id={id("c")} stops={[[0, "#5ad0e0"], [1, "#0a3a4a"]]} />
            <G id={id("g")} stops={GOLD} />
          </defs>
          <rect x="6" y="14" width="26" height="38" rx="4" transform="rotate(-14 19 33)" fill={url("c")} {...sw} />
          <rect x="32" y="14" width="26" height="38" rx="4" transform="rotate(14 45 33)" fill={url("c")} {...sw} />
          <rect x="19" y="10" width="26" height="40" rx="4" fill={url("g")} {...sw} />
          <path d="M32 18 L36 28 L32 40 L28 28 Z" fill="#fff6c4" stroke={INK} strokeWidth="1.8" />
        </>
      );
      break;
  }

  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden style={{ overflow: "visible", filter: "drop-shadow(0 2px 1.5px rgb(0 0 0 / 0.55))" }}>
      {body}
    </svg>
  );
}
