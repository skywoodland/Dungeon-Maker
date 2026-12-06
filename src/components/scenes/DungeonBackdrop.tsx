"use client";

/** 다크 던전 분위기 배경 — 석조 아치, 횃불, 떠오르는 불씨 (결정적 배치: SSR 불일치 없음) */

const EMBERS = Array.from({ length: 28 }, (_, i) => ({
  left: (i * 97 + 17) % 720,
  bottom: (i * 37) % 120,
  delay: (i * 0.73) % 6,
  dur: 5 + ((i * 1.31) % 3),
  size: 1.5 + (i % 3),
}));

function Torch({ x }: { x: number }) {
  return (
    <div className="absolute" style={{ left: x - 30, top: 150 }}>
      <div
        className="absolute -top-16 -left-10 size-[140px] animate-flicker rounded-full"
        style={{ background: "radial-gradient(circle, rgb(255 170 60 / 0.35), rgb(255 120 30 / 0.08) 45%, transparent 70%)" }}
      />
      <div className="relative left-[24px] h-4 w-3 animate-flicker rounded-t-full bg-gradient-to-t from-orange-600 via-amber-400 to-yellow-100 blur-[0.5px]" />
      <div className="relative left-[22px] h-7 w-4 rounded-b-sm bg-gradient-to-b from-stone-600 to-stone-900" />
    </div>
  );
}

export function DungeonBackdrop({ intensity = 1 }: { intensity?: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" style={{ opacity: intensity }}>
      {/* 하늘 없는 심연 그라데이션 */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 80% 55% at 50% 42%, rgb(70 40 25 / 0.55), transparent 70%), linear-gradient(180deg, #08070a 0%, #15110f 45%, #0b0a0c 100%)",
        }}
      />
      {/* 석조 벽돌 패턴 */}
      <div
        className="absolute inset-0 opacity-[0.18]"
        style={{
          backgroundImage:
            "linear-gradient(rgb(0 0 0 / 0.9) 1px, transparent 1px), linear-gradient(90deg, rgb(0 0 0 / 0.9) 1px, transparent 1px)",
          backgroundSize: "44px 22px, 44px 44px",
          backgroundPosition: "0 0, 22px 0",
        }}
      />
      {/* 아치형 던전 입구 */}
      <svg className="absolute top-[45px] left-[180px]" width="360" height="360" viewBox="0 0 360 360" aria-hidden>
        <defs>
          <radialGradient id="gate" cx="50%" cy="70%" r="60%">
            <stop offset="0%" stopColor="#2a0b08" />
            <stop offset="55%" stopColor="#0c0507" />
            <stop offset="100%" stopColor="#000" />
          </radialGradient>
          <linearGradient id="stone" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#3a332c" />
            <stop offset="100%" stopColor="#15120f" />
          </linearGradient>
        </defs>
        <path d="M70 360 V170 A110 110 0 0 1 290 170 V360 Z" fill="url(#stone)" />
        <path d="M100 360 V180 A80 80 0 0 1 260 180 V360 Z" fill="url(#gate)" />
        {/* 아치 돌 블록 */}
        {Array.from({ length: 9 }, (_, i) => {
          const a = Math.PI - (i / 8) * Math.PI;
          const x1 = 180 + Math.cos(a) * 82;
          const y1 = 180 - Math.sin(a) * 82;
          const x2 = 180 + Math.cos(a) * 108;
          const y2 = 180 - Math.sin(a) * 108;
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#0b0907" strokeWidth="2" />;
        })}
        {/* 심연의 눈 */}
        <ellipse cx="160" cy="250" rx="5" ry="2.2" fill="#ff3b2f" opacity="0.75" />
        <ellipse cx="200" cy="250" rx="5" ry="2.2" fill="#ff3b2f" opacity="0.75" />
        {/* 바닥 계단 */}
        <rect x="88" y="330" width="184" height="10" fill="#1d1916" />
        <rect x="76" y="340" width="208" height="20" fill="#14110f" />
      </svg>
      <Torch x={150} />
      <Torch x={570} />
      {/* 불씨 */}
      {EMBERS.map((e, i) => (
        <span
          key={i}
          className="absolute animate-ember-rise rounded-full bg-amber-300"
          style={{
            left: e.left,
            bottom: e.bottom,
            width: e.size,
            height: e.size,
            animationDelay: `${e.delay}s`,
            animationDuration: `${e.dur}s`,
            boxShadow: "0 0 6px 1px rgb(255 170 60 / 0.8)",
          }}
        />
      ))}
      {/* 비네트 */}
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 45%, transparent 45%, rgb(0 0 0 / 0.85) 100%)" }} />
    </div>
  );
}

export function GameLogo({ small }: { small?: boolean }) {
  return (
    <div className="flex flex-col items-center">
      <p className={small ? "text-[11.5px] font-bold tracking-[0.5em] text-amber-500/80" : "text-[12px] font-bold tracking-[0.55em] text-amber-500/80"}>
        KEEP OUT, ADVENTURERS
      </p>
      <h1
        className={
          (small ? "text-[32px]" : "text-[36px]") +
          " mt-1 bg-gradient-to-b from-amber-50 via-amber-300 to-orange-700 bg-clip-text font-black tracking-tight text-transparent drop-shadow-[0_3px_0_rgb(0_0_0/0.9)]"
        }
      >
        모험가 출입금지
      </h1>
      <div className="mt-1.5 flex items-center gap-2">
        <span className="h-px w-10 bg-gradient-to-r from-transparent to-amber-600" />
        <span className="text-[11.5px] font-bold tracking-[0.3em] text-amber-200/70">여긴 우리 집이다</span>
        <span className="h-px w-10 bg-gradient-to-l from-transparent to-amber-600" />
      </div>
    </div>
  );
}
