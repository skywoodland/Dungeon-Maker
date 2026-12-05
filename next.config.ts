import type { NextConfig } from "next";

// 게임 천국(game-heaven-tau.vercel.app/dmk/)에 넣을 때만: NEXT_PUBLIC_BASE_PATH=/dmk 로 빌드하면
// 정적 파일(out/)로 내보내고 모든 주소 앞에 /dmk 를 붙인다. 평소 Vercel 배포(dungeon-maker-mu)는 그대로.
//  - pageExtensions ["tsx"]: app/manifest.ts(설치용 PWA 정보)를 빼고 만든다. cacheComponents 를 켠 채로는
//    manifest 를 정적 파일로 내보낼 수 없고, 게임 천국 안에서는 홈 화면 설치가 필요 없다.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  ...(basePath
    ? {
        output: "export" as const, basePath, trailingSlash: true, images: { unoptimized: true }, pageExtensions: ["tsx"],
        // 정적 내보내기는 PPR(cacheComponents·partialPrefetching)을 지원하지 않는다
        cacheComponents: false, partialPrefetching: false,
      }
    : {}),
};

export default nextConfig;
