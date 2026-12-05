"use client";

/**
 * 게임 로고 (v8) — 금속 방패 문장 + 양쪽 날개(왼쪽 깃털: 모험가 · 오른쪽 박쥐 날개: 던전) + 금빛 제목 + 붉은 리본.
 * 이미지 파일 없이 SVG 와 글꼴로만 그린다.
 */
export function TitleEmblem({ small }: { small?: boolean }) {
  const w = small ? 300 : 400;
  return (
    <div className="relative flex flex-col items-center" style={{ width: w }}>
      <svg viewBox="0 0 400 170" width={w} height={(w * 170) / 400} aria-hidden style={{ filter: "drop-shadow(0 6px 6px rgb(0 0 0 / 0.6))" }}>
        <defs>
          <linearGradient id="te-steel" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.45" stopColor="#c4ccd6" />
            <stop offset="0.8" stopColor="#6a7686" />
            <stop offset="1" stopColor="#2e3640" />
          </linearGradient>
          <linearGradient id="te-gold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff6c4" />
            <stop offset="0.4" stopColor="#ffcf3f" />
            <stop offset="0.75" stopColor="#c47a0c" />
            <stop offset="1" stopColor="#6a3a06" />
          </linearGradient>
          <linearGradient id="te-feather" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.7" stopColor="#d8dce6" />
            <stop offset="1" stopColor="#8a90a0" />
          </linearGradient>
          <linearGradient id="te-bat" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#5a5a6a" />
            <stop offset="0.6" stopColor="#2a2a36" />
            <stop offset="1" stopColor="#101018" />
          </linearGradient>
          <linearGradient id="te-wood" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#9a6a3e" />
            <stop offset="0.5" stopColor="#6a4222" />
            <stop offset="1" stopColor="#3e2410" />
          </linearGradient>
        </defs>
        {/* 왼쪽 깃털 날개 */}
        {[0, 1, 2, 3, 4].map((i) => (
          <path
            key={`f${i}`}
            d={`M150 ${70 + i * 6} C ${120 - i * 14} ${40 + i * 10}, ${70 - i * 12} ${18 + i * 14}, ${30 - i * 4} ${10 + i * 18} C ${70 - i * 6} ${44 + i * 10}, ${110 - i * 6} ${70 + i * 8}, 150 ${88 + i * 6} Z`}
            fill="url(#te-feather)"
            stroke="#1a0e05"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        ))}
        {/* 오른쪽 박쥐 날개 */}
        <path
          d="M250 70 C 290 40, 340 20, 375 12 L 362 40 L 388 46 L 360 66 L 380 82 L 346 88 L 356 106 L 318 100 L 250 100 Z"
          fill="url(#te-bat)"
          stroke="#1a0e05"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path d="M262 76 L 368 18 M270 86 L 384 48 M276 94 L 376 84 M282 100 L 350 106" stroke="#7a7a8e" strokeWidth="2" opacity="0.7" />
        {/* 방패 문장 */}
        <path d="M200 6 L 258 22 C 258 70 238 102 200 120 C 162 102 142 70 142 22 Z" fill="url(#te-steel)" stroke="#1a0e05" strokeWidth="4" strokeLinejoin="round" />
        <path d="M200 18 L 246 30 C 246 68 230 94 200 108 C 170 94 154 68 154 30 Z" fill="#3a1a5a" stroke="#1a0e05" strokeWidth="2" />
        <path d="M200 30 L 214 62 L 200 96 L 186 62 Z" fill="url(#te-gold)" stroke="#1a0e05" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M200 34 L 196 60 L 200 60 Z" fill="#fff" opacity="0.7" />
        {/* 나무 판 */}
        <path d="M40 104 L 360 104 L 372 122 L 360 160 L 40 160 L 28 122 Z" fill="url(#te-wood)" stroke="#1a0e05" strokeWidth="4" strokeLinejoin="round" />
        <path d="M44 110 L 356 110" stroke="#c49a6a" strokeWidth="2" opacity="0.6" />
        {[52, 348].map((x) => (
          <circle key={x} cx={x} cy="132" r="5" fill="url(#te-gold)" stroke="#1a0e05" strokeWidth="2" />
        ))}
      </svg>
      <p className="ec-gold absolute leading-none whitespace-nowrap" style={{ top: (w * 108) / 400, fontSize: small ? 34 : 46 }}>
        모험가 출입금지
      </p>
      {/* 리본 */}
      <div className="relative -mt-2 flex h-7 items-center justify-center px-8">
        <svg viewBox="0 0 220 28" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
          <path d="M0 6 L18 6 L18 26 L0 26 L8 16 Z M220 6 L202 6 L202 26 L220 26 L212 16 Z" fill="#6a0c06" stroke="#1a0e05" strokeWidth="2" />
          <path d="M14 2 L206 2 L206 22 L14 22 Z" fill="#c8301e" stroke="#1a0e05" strokeWidth="2.5" />
          <path d="M16 6 L204 6" stroke="#ff9a7a" strokeWidth="1.5" opacity="0.7" />
        </svg>
        <span className="ec-text relative text-[13px] leading-none">여긴 우리 던전이다</span>
      </div>
    </div>
  );
}
