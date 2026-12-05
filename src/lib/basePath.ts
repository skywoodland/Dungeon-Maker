/**
 * 하위 경로 배포용 주소 도우미.
 * - 기본(dungeon-maker-mu.vercel.app): NEXT_PUBLIC_BASE_PATH 없음 → 주소 그대로.
 * - 게임 천국(game-heaven-tau.vercel.app/dmk/)에 넣을 때: 빌드 시 NEXT_PUBLIC_BASE_PATH=/dmk 로 정적 내보내기.
 *   next/link 는 basePath 를 알아서 붙이지만, 코드에 직접 적은 public/ 파일 주소(소리·아이콘)는 asset() 으로 감싸야 한다.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const asset = (p: string) => `${BASE_PATH}${p}`;
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://dungeon-maker-mu.vercel.app";
