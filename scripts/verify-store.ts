/**
 * 전역 스토어 검증 스크립트 — `npm run verify:store` (SPEC_V3)
 * Node 에서 localStorage 를 메모리 폴리필로 대체해 useGameStore 의 핵심 규칙을 검증한다.
 */

import assert from "node:assert/strict";

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, String(v));
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
}
(globalThis as unknown as { localStorage: MemoryStorage }).localStorage = new MemoryStorage();

async function main() {
  const { useGameStore, SAVE_STORAGE_KEY, SCENE_FADE_MS } = await import("../src/store/useGameStore");
  const { BRANCH_COST, BRANCH_RESET_COST, UNSUMMONED_XP_RATIO, stageReward, stageXp, unitTrainCost } = await import("../src/data/balance");
  const { emptyBattleStats } = await import("../src/data/missions");
  const { DAILY_MISSIONS, DAILY_STONE_REWARD } = await import("../src/data/missions");
  type Stats = ReturnType<typeof emptyBattleStats>;
  const store = useGameStore;
  const S = () => store.getState();

  /** 모든 종류의 스테이지 임무를 충족하는 전투 통계 (★3) */
  const PERFECT: Stats = {
    leaks: 0,
    summoned: { goblin: 99, "mud-golem": 99, skeleton: 99, spider: 99, bat: 99, "stone-golem": 99, hobgoblin: 99, "skeleton-mage": 99, "venom-spider": 99, "vampire-bat": 99 },
    trapsPlaced: 0,
    trapKills: 99,
    lordKills: 99,
    kills: 50,
    lordDeaths: 0,
    skillCasts: 99,
    earlyCalls: 99,
  };

  let passed = 0;
  const test = async (name: string, fn: () => void | Promise<void>) => {
    store.getState().confirmNewGame();
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  };
  const give = (gold: number, magicStone: number) => store.setState({ gold, magicStone });
  const win = (difficulty: "NORMAL" | "ADVANCED", index: number, stats: Stats = PERFECT) => S().finishStage(true, stats, 1, { difficulty, index });
  const clearNormal = (from: number, to: number) => {
    for (let i = from; i <= to; i++) assert.equal(win("NORMAL", i).ok, true, `N-${i}`);
  };
  const clearHero = (from: number, to: number) => {
    for (let i = from; i <= to; i++) assert.equal(win("ADVANCED", i).ok, true, `H-${i}`);
  };

  await S().hydrate();
  console.log("useGameStore 검증");

  await test("새 세이브 키 · 초기 상태: 일반 5종 + 함정 2종 + 군주 펜리르, 기본 덱", () => {
    assert.equal(SAVE_STORAGE_KEY, "dungeon_maker_v3_save");
    assert.deepEqual(Object.keys(S().unitLevels).sort(), ["bat", "goblin", "mud-golem", "skeleton", "spider"]);
    assert.deepEqual(Object.keys(S().trapLevels).sort(), ["arrow-turret", "mine"]);
    assert.deepEqual(Object.keys(S().lordLevels), ["fenrir"]);
    assert.equal(S().deck.monsters.length, 5);
    assert.deepEqual(S().deck.traps, ["arrow-turret", "mine"]);
    assert.equal(S().deck.lord, "fenrir");
    assert.equal(S().gold, 0);
  });

  await test("덱 편성: 몬스터 최대 6 · 최소 1, 함정 최대 2, 미해금 거부", () => {
    assert.deepEqual(S().toggleDeckMonster("troll"), { ok: false, reason: "LOCKED" });
    store.setState({ unitLevels: { ...S().unitLevels, "stone-golem": 1, hobgoblin: 1 } });
    assert.equal(S().toggleDeckMonster("stone-golem").ok, true);
    assert.deepEqual(S().toggleDeckMonster("hobgoblin"), { ok: false, reason: "DECK_FULL" });
    assert.equal(S().toggleDeckMonster("goblin").ok, true, "빼기");
    assert.equal(S().toggleDeckMonster("hobgoblin").ok, true);
    for (const id of ["mud-golem", "skeleton", "spider", "bat", "stone-golem"] as const) S().toggleDeckMonster(id);
    assert.deepEqual(S().deck.monsters, ["hobgoblin"]);
    assert.deepEqual(S().toggleDeckMonster("hobgoblin"), { ok: false, reason: "DECK_MIN" });
    store.setState({ trapLevels: { ...S().trapLevels, "spike-floor": 1 } });
    assert.deepEqual(S().toggleDeckTrap("spike-floor"), { ok: false, reason: "DECK_FULL" });
    assert.equal(S().toggleDeckTrap("mine").ok, true);
    assert.equal(S().toggleDeckTrap("spike-floor").ok, true);
    assert.deepEqual(S().setLord("chimera"), { ok: false, reason: "LOCKED" });
  });

  await test("골드 훈련: 남은 경험치만큼 비용, 부족 시 거부", () => {
    const cost = unitTrainCost("COMMON", 1, 0)!;
    assert.deepEqual(S().trainUnit("goblin"), { ok: false, reason: "NOT_ENOUGH_GOLD" });
    give(cost, 0);
    const r = S().trainUnit("goblin");
    assert.ok(r.ok && r.newLevel === 2);
    assert.equal(S().gold, 0);
    store.setState({ unitXp: { goblin: 30 } });
    assert.ok(unitTrainCost("COMMON", 2, 30)! < unitTrainCost("COMMON", 2, 0)!, "경험치가 쌓였으면 더 싸다");
    assert.deepEqual(S().trainUnit("troll"), { ok: false, reason: "LOCKED" });
  });

  await test("Lv.10 → 진화 분기 알림 + 상위 유닛 해금 (하위 유닛 유지)", () => {
    give(1e9, 0);
    store.setState({ unitLevels: { ...S().unitLevels, "mud-golem": 9 } });
    const r = S().trainUnit("mud-golem");
    assert.ok(r.ok && r.newLevel === 10);
    assert.deepEqual(r.unlocked, [
      { kind: "BRANCH_READY", id: "mud-golem" },
      { kind: "MONSTER", id: "stone-golem" },
    ]);
    assert.equal(S().unitLevels["stone-golem"], 1);
    assert.equal(S().unitLevels["mud-golem"], 10);
    assert.deepEqual(S().trainUnit("mud-golem"), { ok: false, reason: "MAX_LEVEL" }, "일반 최대 Lv.10");
  });

  await test("진화 분기: Lv.10 전 거부 · 마력석 소모 · 초기화", () => {
    assert.deepEqual(S().chooseBranch("goblin", "A"), { ok: false, reason: "NOT_READY" });
    store.setState({ unitLevels: { ...S().unitLevels, goblin: 10 } });
    assert.deepEqual(S().chooseBranch("goblin", "A"), { ok: false, reason: "NOT_ENOUGH_MAGIC_STONE" });
    give(0, BRANCH_COST.COMMON + BRANCH_RESET_COST);
    assert.equal(S().chooseBranch("goblin", "B").ok, true);
    assert.equal(S().unitBranches.goblin, "B");
    assert.deepEqual(S().chooseBranch("goblin", "A"), { ok: false, reason: "MAX_LEVEL" }, "이미 선택");
    assert.equal(S().resetBranch("goblin").ok, true);
    assert.equal(S().unitBranches.goblin, undefined);
    assert.equal(S().magicStone, 0);
  });

  await test("함정 강화 · 군주 훈련", () => {
    give(1e9, 1e9);
    assert.equal(S().upgradeTrap("mine").ok, true);
    assert.equal(S().trapLevels.mine, 2);
    const r = S().trainLord("fenrir");
    assert.ok(r.ok && r.newLevel === 2);
    assert.deepEqual(S().trainLord("dragon"), { ok: false, reason: "LOCKED" });
  });

  await test("승리 보상: 최초 2.5배 / 재클리어 1배 · 별 최고 기록 유지", () => {
    const first = win("NORMAL", 1);
    assert.ok(first.ok && first.firstClear && first.multiplier === 2.5 && first.stars === 3);
    const expectGold = stageReward({ stage: 1, difficulty: "NORMAL", victory: true, firstClear: true }).gold;
    assert.equal(S().gold, expectGold);
    const again = win("NORMAL", 1, { ...emptyBattleStats(), leaks: 2 });
    assert.ok(again.ok && !again.firstClear && again.multiplier === 1 && again.stars === 1, `코어 통과 → ★1 (${again.ok && again.stars})`);
    assert.equal(S().stageRecords["NORMAL-1"]?.stars, 3, "최고 별점 유지");
    assert.equal(S().stageRecords["NORMAL-1"]?.clearCount, 2);
  });

  await test("경험치: 소환한 덱 몬스터 100% · 안 쓴 덱 몬스터 25% · 군주 100%", () => {
    const stats: Stats = { ...emptyBattleStats(), summoned: { goblin: 3 } };
    const r = win("NORMAL", 1, stats);
    assert.ok(r.ok);
    const base = stageXp({ stage: 1, difficulty: "NORMAL", victory: true, firstClear: true });
    const gob = r.xp.find((x) => x.ref.id === "goblin")!;
    const bat = r.xp.find((x) => x.ref.id === "bat")!;
    const lord = r.xp.find((x) => x.ref.kind === "BOSS")!;
    assert.equal(gob.xp, base);
    assert.equal(bat.xp, Math.round(base * UNSUMMONED_XP_RATIO));
    assert.equal(lord.xp, base);
    assert.ok((S().unitXp.goblin ?? 0) > 0 || (S().unitLevels.goblin ?? 1) > 1);
  });

  await test("패배: 진행률 x 50%, 클리어 기록 없음 · 잠긴 스테이지 거부", () => {
    assert.deepEqual(S().finishStage(false, emptyBattleStats(), 0.5), { ok: false, reason: "NO_STAGE" });
    S().selectStage({ difficulty: "NORMAL", index: 1 });
    const r = S().finishStage(false, emptyBattleStats(), 0.6);
    assert.ok(r.ok && !r.victory && r.stars === 0);
    assert.equal(S().gold, stageReward({ stage: 1, difficulty: "NORMAL", victory: false, firstClear: false, waveClearRatio: 0.6 }).gold);
    assert.equal(S().stageRecords["NORMAL-1"], undefined);
    assert.deepEqual(win("NORMAL", 3), { ok: false, reason: "STAGE_LOCKED" });
    assert.deepEqual(win("ADVANCED", 1), { ok: false, reason: "STAGE_LOCKED" });
  });

  await test("함정 해금: 3/6/10/15/20/26층 도달", () => {
    clearNormal(1, 1);
    assert.equal(S().trapLevels["spike-floor"], undefined);
    const r = win("NORMAL", 2);
    assert.ok(r.ok && r.unlocked.some((u) => u.kind === "TRAP" && u.id === "spike-floor"));
    clearNormal(3, 25);
    assert.equal(Object.keys(S().trapLevels).length, 8, "8종 모두 해금");
  });

  await test("일반 X-8 → 영웅 X 챕터 + 다음 챕터 + 새 군주", () => {
    clearNormal(1, 7);
    assert.equal(S().selectStage({ difficulty: "ADVANCED", index: 1 }), false);
    const r = win("NORMAL", 8);
    assert.ok(r.ok);
    const keys = r.unlocked.filter((u) => u.kind === "STAGE").map((u) => (u as { key: string }).key);
    assert.deepEqual(keys.sort(), ["ADVANCED-1", "NORMAL-9"]);
    assert.ok(r.unlocked.some((u) => u.kind === "LORD" && u.id === "chimera"));
    assert.equal(S().lordLevels.chimera, 1);
    assert.equal(S().setLord("chimera").ok, true);
    assert.equal(S().selectStage({ difficulty: "ADVANCED", index: 9 }), false);
  });

  await test("영웅 보상 x1.5 · 영웅 1-8/2-8/3-8 → 듀라한/뱀파이어/발록", () => {
    clearNormal(1, 24);
    const g0 = S().gold;
    const a = win("ADVANCED", 1);
    assert.ok(a.ok && a.multiplier === 2.5 * 1.5);
    assert.equal(S().gold - g0, stageReward({ stage: 1, difficulty: "ADVANCED", victory: true, firstClear: true }).gold);
    clearHero(2, 7);
    assert.equal(S().unitLevels.dullahan, undefined);
    const r = win("ADVANCED", 8);
    assert.ok(r.ok && r.unlocked.some((u) => u.kind === "MONSTER" && u.id === "dullahan"));
    clearHero(9, 16);
    assert.equal(S().unitLevels.vampire, 1);
    clearHero(17, 24);
    assert.equal(S().unitLevels.balrog, 1);
  });

  await test("유물: 별 12개마다 받기 · 착용 최대 2 · 첫 수령 시 힌트 1회", () => {
    const recs: Record<string, { cleared: boolean; clearCount: number; stars: number }> = {};
    for (let i = 1; i <= 8; i++) recs[`NORMAL-${i}`] = { cleared: true, clearCount: 1, stars: 3 };
    store.setState({ stageRecords: recs as never });
    assert.deepEqual(S().claimRelic("rusty-gear"), { ok: true, showHint: true });
    assert.deepEqual(S().claimRelic("golem-heartstone"), { ok: true, showHint: false });
    assert.deepEqual(S().claimRelic("sharp-fang"), { ok: false, reason: "LOCKED" }, "36개 필요");
    assert.deepEqual(S().equippedRelics, ["rusty-gear", "golem-heartstone"]);
    assert.equal(S().toggleRelic("rusty-gear"), true);
    assert.deepEqual(S().equippedRelics, ["golem-heartstone"]);
  });

  await test("일일 임무: 전투 진행 반영 · 목표 달성 후 받기 1회", () => {
    const big: Stats = { ...PERFECT, kills: 999, summoned: { goblin: 999 } };
    for (let i = 0; i < 3; i++) win("NORMAL", 1, big);
    const d = S().daily;
    const ready = Object.keys(DAILY_MISSIONS).filter((k) => (d.progress[k as keyof typeof d.progress] ?? 0) >= DAILY_MISSIONS[k as keyof typeof DAILY_MISSIONS].target);
    assert.ok(ready.length > 0, `달성한 임무 ${ready.join(",")}`);
    const id = ready[0] as keyof typeof DAILY_MISSIONS;
    const stone0 = S().magicStone;
    const r = S().claimDaily(id);
    assert.ok(r.ok);
    assert.equal(S().magicStone - stone0, DAILY_STONE_REWARD);
    assert.deepEqual(S().claimDaily(id), { ok: false, reason: "NOT_READY" }, "중복 수령 불가");
  });

  await test("씬 머신: 페이드 + 허용되지 않는 전환 거부", async () => {
    store.setState({ currentScene: "LOADING", transitioning: false });
    assert.equal(S().changeScene("BATTLE"), false);
    assert.equal(S().changeScene("TITLE"), true);
    assert.equal(S().transitioning, true);
    assert.equal(S().changeScene("STAGE_SELECT"), false, "전환 중 중복 요청 거부");
    await new Promise((r) => setTimeout(r, SCENE_FADE_MS + 20));
    assert.equal(S().currentScene, "TITLE");
    store.setState({ currentScene: "DEPLOY" });
    assert.equal(S().changeScene("BATTLE"), true);
    assert.equal(S().currentScene, "BATTLE", "DEPLOY → BATTLE 심리스");
  });

  await test("자동 저장 + 새 게임 확인 + 리하이드레이트 + 손상 덱 보정", async () => {
    clearNormal(1, 3);
    const raw = JSON.parse(localStorage.getItem(SAVE_STORAGE_KEY)!);
    assert.equal(raw.state.stageRecords["NORMAL-3"].cleared, true);
    assert.equal(raw.state.currentScene, undefined, "씬 상태는 저장하지 않음");
    const savedGold = S().gold;
    assert.equal(S().requestNewGame(), false);
    S().cancelNewGame();
    assert.equal(S().gold, savedGold, "취소 시 유지");

    raw.state.deck = { monsters: ["troll", "goblin"], traps: ["crusher-wall"], lord: "dragon" };
    store.setState({ gold: 0, stageRecords: {} }, false);
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(raw));
    await store.persist.rehydrate();
    assert.equal(S().gold, savedGold);
    assert.equal(S().stageRecords["NORMAL-3"]?.cleared, true);
    assert.ok(!S().deck.monsters.includes("troll") && S().deck.monsters.includes("goblin"), "미해금 몬스터는 덱에서 제거");
    assert.equal(S().deck.lord, "fenrir", "미해금 군주 → 펜리르");

    S().requestNewGame();
    S().confirmNewGame();
    assert.equal(S().gold, 0);
    assert.deepEqual(S().stageRecords, {});
  });

  console.log(`\n${passed} passed`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
