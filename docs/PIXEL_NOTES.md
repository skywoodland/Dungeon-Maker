# 도트 전면 교체 (PIXEL-10, 게임천국 작업자2) — 12-15

로컬 브랜치 `game-heaven/pixel` 에만 커밋. 원본 GitHub(main)·dungeon-maker-mu Vercel 에는 올리지 않음 — 반영은 사용자 결정.
게임천국 반영 = `tools/build-dmk.ps1`(복사만) → games/D002-모험가출입금지.

## 단계 ① 전투 화면 (완료)
- AI 그림 `public/sprites/*.webp`(45) · 벡터 `spritesHQ.ts` · `spriteImages.ts` · 옛 벡터 실루엣 함수 삭제
  → `src/components/stage/pixelSprites.ts` 코드 도트 53종 (사람형 치비 32판 빌더: 머리 장식 13·무기 12·방패·망토·귀 / 골렘 · 거미 · 박쥐 · 가고일 · 늑대·사자·그리핀 · 용·발록 · 세계수 · 거상 · 수레 / 함정 8, 터렛 머리 16방향).
  `sprites.ts` 는 입구만 남김(drawSprite/drawSpriteLit → drawPixelSprite). 번쩍임·덮는 색·외형 색(recolor) 그대로 지원.
- AI 바닥 `public/terrain/*.webp` · `terrainArt.ts` 삭제 → `terrain.ts` 도트 굽기: 그림 1픽셀 = 월드 2, 값 노이즈 4톤 + 바이어 디더,
  길에서 멀수록 어둠 5단계 디더, 연석, 보로노이 자갈길, 테마 무늬(이끼 풀·협곡 지층·수정 맥·성당 바닥돌·용암 균열), 장식 도트, 마법진, 입구 동굴.
  배치는 연속 좌표 그대로(SPEC §0.2) — 격자는 그림 픽셀일 뿐.
- 코어·보조 코어의 `gem()`·`dais()` 도트 캐시판(빛 4단계·룬 고리 4단계).
- 줌이 연속이라 전체 저해상 버퍼 대신 스프라이트마다 이웃 픽셀 확대(화면에서 1픽셀 미만으로 작아질 때만 부드럽게).
- 도구: `lib/pxcore.ts`(게임천국 px-core TS판). 확인: 테마 5종 굽기 160~220ms, 콘솔 오류 0.

## 남은 단계
- ② UI 픽셀 스킨(Galmuri·패널·단추·GameIcons), 전투 HUD·원형 메뉴·해골 표식·투사체·효과 도트화
- ③ 타이틀(TitleClash)·월드맵(WorldMapArt)·챕터 그림·card/promo

## B방법: 0x72 DungeonTileset II 로 인물 교체 (12-16, 작업자2)
- 팩: 0x72 "16x16 DungeonTileset II" v1.7 (CC0) — public/px72/atlas.png + CREDITS.md, 좌표·대응표는 src/components/stage/px72.ts(MAP72).
- pixelSprites.ts drawPixelSprite: MAP72 에 있고 아틀라스가 왔으면 0x72 그림 먼저(4장 애니, 모험가는 run · 몬스터는 idle), 손에 0x72 무기 합성, 일부 몬스터는 색만 바꿈(hue). 판 높이 30px 이상(큰 괴물)은 0.075r, 나머지 0.09r × s.
  번쩍임·덮는 색·외형 색(recolor)·오라·날기 흔들림 그대로. 아틀라스 전·짝 없는 개체는 원래 코드 도트.
- 짝: 모험가 15·보스 5 = elf/lizard/knight/dwarf/wizzard/doc/angel + 무기, 몬스터 = muddy·ogre(돌·철)·big_demon(비전·발록)·goblin·orc_warrior·big_zombie·skelet·necromancer·imp(가고일)·masked_orc(듀라한)·chort(뱀파이어), 함정 spike-floor = floor_spikes_anim.
- 그대로 코드 도트: 거미 3·박쥐 2·펜리르·키메라·그리핀·용·세계수·보물 수레·함정 6·포탑 2, 바닥 굽기(terrain.ts) — 팩 바닥은 돌 던전 타일뿐이라 숲·협곡·용암 테마를 못 그림.
- 확인: tools/px/test/dmk-shot.js k72 <port> <view> 45 (7wave·8wave2 = 웨이브 장면), 시트 window.__pxSheet(3) → shots/dmk/sheet_0x72.png, CPU4x 7.9ms, 콘솔 오류 0. 홍보 tools/px/test/dmk-promo.js → promo/dmk/1~5.
