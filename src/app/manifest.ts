import type { MetadataRoute } from "next";
import { asset } from "@/lib/basePath";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "모험가 출입금지",
    short_name: "출입금지",
    description: "출입금지 팻말을 무시하는 모험가들로부터 던전 코어를 지켜라 — 모바일 가로형 던전 디펜스",
    start_url: asset("/"),
    scope: asset("/"),
    // 설치 후 실행 시 상태바·주소창 없이 전체 화면 (지원 안 하면 standalone 으로 대체)
    display: "fullscreen",
    display_override: ["fullscreen", "standalone"],
    orientation: "landscape",
    background_color: "#0a0a0c",
    theme_color: "#0a0a0c",
    lang: "ko",
    categories: ["games"],
    icons: [
      { src: asset("/icons/icon-192.png"), sizes: "192x192", type: "image/png", purpose: "any" },
      { src: asset("/icons/icon-512.png"), sizes: "512x512", type: "image/png", purpose: "any" },
      { src: asset("/icons/maskable-512.png"), sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
