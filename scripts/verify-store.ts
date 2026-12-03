/**
 * 전역 스토어 검증 스크립트 — `npm run verify:store`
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
  const { baseReward, unitUpgradeCost } = await import("../src/data/balance");
  const store = useGameStore;
  const S = () => store.getState();

  let passed = 0;
  const test = async (name: string, fn: () => void | Promise<void>) => {
    store.getState().confirmNewGame();
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  };
  const give = (gold: number, magicStone: number) => store.setState({ gold, magicStone });
  const clearNormal = (from: number, to: number) => {
    for (let i = from; i <= to; i++) assert.equal(S().completeStage({ difficulty: "NORMAL", index: i }).ok, true, `N-${i}`);
  };
  const clearAdvanced = (from: number, to: number) => {
    for (let i = from; i <= to; i++) assert.equal(S().completeStage({ difficulty: "ADVANCED", index: i }).ok, true, `A-${i}`);
  };

  await S().hydrate();
  console.log("useGameStore 검증");

  await test("초기 상태: 일반 5종 + 초기 함정 2종 해금, 재화 0", () => {
    assert.deepEqual(Object.keys(S().unitLevels).sort(), ["bat", "goblin", "mud-golem", "skeleton", "spider"]);
    assert.deepEqual(Object.keys(S().trapLevels).sort(), ["arrow-turret", "mine"]);
    assert.equal(S().gold, 0);
    assert.equal(S().magicStone, 0);
  });

  await test("일반 Lv.5 도달 → 대응 고급 유닛 즉시 해금 + 알림 큐", () => {
    give(1e6, 1e6);
    for (let lv = 1; lv <= 3; lv++) assert.equal(S().upgradeUnit("mud-golem").ok, true);
    assert.equal(S().unitLevels["stone-golem"], undefined, "Lv.4 에서는 미해금");
    const r = S().upgradeUnit("mud-golem");
    assert.ok(r.ok && r.newLevel === 5);
    assert.equal(S().unitLevels["stone-golem"], 1);
    assert.equal(S().unitLevels["mud-golem"], 5, "하위 유닛은 소모되지 않음 (조합 아님)");
    assert.deepEqual(S().newlyUnlocked, [{ kind: "MONSTER", id: "stone-golem" }]);
    assert.equal(S().unitLevels["iron-golem"], undefined);
  });

  await test("고급 Lv.5 도달 → 희귀 해금, 정예 Lv.5 → 각성", () => {
    give(1e7, 1e7);
    for (let i = 0; i < 4; i++) S().upgradeUnit("goblin");
    for (let i = 0; i < 4; i++) S().upgradeUnit("hobgoblin");
    assert.equal(S().unitLevels.troll, 1);
    store.setState({ unitLevels: { ...S().unitLevels, dullahan: 4 } });
    S().upgradeUnit("dullahan");
    assert.deepEqual(S().awakenedUnits, ["dullahan"]);
    assert.deepEqual(S().newlyUnlocked.at(-1), { kind: "AWAKENING", id: "dullahan" });
  });

  await test("강화: 골드·마력석 차감, 부족/최대 레벨/미해금 거부", () => {
    const cost = unitUpgradeCost("COMMON", 1)!;
    assert.deepEqual(S().upgradeUnit("goblin"), { ok: false, reason: "NOT_ENOUGH_GOLD" });
    give(cost.gold, cost.magicStone);
    assert.equal(S().upgradeUnit("goblin").ok, true);
    assert.equal(S().gold, 0);
    assert.equal(S().magicStone, 0);
    assert.deepEqual(S().upgradeUnit("troll"), { ok: false, reason: "LOCKED" });
    give(1e9, 1e9);
    for (let i = 0; i < 20; i++) S().upgradeTrap("mine");
    assert.equal(S().trapLevels.mine, 10);
    assert.deepEqual(S().upgradeTrap("mine"), { ok: false, reason: "MAX_LEVEL" });
  });

  await test("completeStage 보상: 일반 최초 2배 / 재클리어 1배", () => {
    const b = baseReward(1);
    const first = S().completeStage({ difficulty: "NORMAL", index: 1 });
    assert.ok(first.ok && first.firstClear && first.multiplier === 2);
    assert.equal(S().gold, b.gold * 2);
    const again = S().completeStage({ difficulty: "NORMAL", index: 1 });
    assert.ok(again.ok && !again.firstClear && again.multiplier === 1);
    assert.equal(S().gold, b.gold * 3);
    assert.equal(S().stageRecords["NORMAL-1"]?.clearCount, 2);
  });

  await test("잠긴 스테이지는 클리어 불가", () => {
    assert.deepEqual(S().completeStage({ difficulty: "NORMAL", index: 3 }), { ok: false, reason: "STAGE_LOCKED" });
    assert.deepEqual(S().completeStage({ difficulty: "ADVANCED", index: 1 }), { ok: false, reason: "STAGE_LOCKED" });
  });

  await test("함정 층수 해금 3/7/12/18/25/32층", () => {
    clearNormal(1, 1);
    assert.equal(S().trapLevels["spike-floor"], undefined);
    const r = S().completeStage({ difficulty: "NORMAL", index: 2 }); // 3층 개방
    assert.ok(r.ok && r.unlocked.some((u) => u.kind === "TRAP" && u.id === "spike-floor"));
    clearNormal(3, 31);
    for (const t of ["spike-floor", "poison-gas", "flame-turret", "lightning-trap", "fire-tripwire", "crusher-wall"] as const) {
      assert.equal(S().trapLevels[t], 1, t);
    }
  });

  await test("일반 X-10 → 고급 X 챕터 + 다음 일반 챕터 개방", () => {
    clearNormal(1, 9);
    assert.equal(S().selectStage({ difficulty: "ADVANCED", index: 1 }), false);
    const r = S().completeStage({ difficulty: "NORMAL", index: 10 });
    assert.ok(r.ok);
    const keys = r.unlocked.filter((u) => u.kind === "STAGE").map((u) => (u as { key: string }).key);
    assert.deepEqual(keys.sort(), ["ADVANCED-1", "NORMAL-11"]);
    assert.equal(S().selectStage({ difficulty: "ADVANCED", index: 1 }), true);
    assert.equal(S().selectStage({ difficulty: "ADVANCED", index: 11 }), false);
  });

  await test("고급 보상: 최초 3.6배 / 재클리어 1.8배", () => {
    clearNormal(1, 10);
    const g0 = S().gold;
    const a = S().completeStage({ difficulty: "ADVANCED", index: 1 });
    assert.ok(a.ok && a.multiplier === 3.6);
    assert.equal(S().gold - g0, Math.round(baseReward(1).gold * 3.6));
    const b = S().completeStage({ difficulty: "ADVANCED", index: 1 });
    assert.ok(b.ok && b.multiplier === 1.8);
  });

  await test("고급 1-10 → 듀라한, 2-10 → 뱀파이어, 3-10 → 발록 해금", () => {
    clearNormal(1, 30);
    clearAdvanced(1, 9);
    assert.equal(S().unitLevels.dullahan, undefined);
    const r = S().completeStage({ difficulty: "ADVANCED", index: 10 });
    assert.ok(r.ok && r.unlocked.some((u) => u.kind === "MONSTER" && u.id === "dullahan"));
    assert.equal(S().unitLevels.dullahan, 1);
    assert.ok(S().newlyUnlocked.some((u) => u.kind === "MONSTER" && u.id === "dullahan"));
    clearAdvanced(11, 20);
    assert.equal(S().unitLevels.vampire, 1);
    assert.equal(S().unitLevels.balrog, undefined);
    clearAdvanced(21, 30);
    assert.equal(S().unitLevels.balrog, 1);
  });

  await test("failStage: 진행률 x 1배수 x 50%, selectedStage 사용", () => {
    assert.deepEqual(S().failStage(0.5), { ok: false, reason: "NO_STAGE" });
    S().selectStage({ difficulty: "NORMAL", index: 1 });
    const r = S().failStage(0.6);
    const b = baseReward(1);
    assert.ok(r.ok && !r.victory);
    assert.equal(S().gold, Math.round(b.gold * 0.6 * 0.5));
    assert.equal(S().magicStone, Math.round(b.magicStone * 0.6 * 0.5));
    assert.equal(S().stageRecords["NORMAL-1"], undefined, "패배는 클리어 기록 없음");
  });

  await test("sweepStage: 클리어한 스테이지만 1배수 즉시 지급", () => {
    assert.deepEqual(S().sweepStage({ difficulty: "NORMAL", index: 1 }), { ok: false, reason: "NOT_CLEARED" });
    clearNormal(1, 1);
    const g0 = S().gold;
    const r = S().sweepStage({ difficulty: "NORMAL", index: 1 });
    assert.ok(r.ok);
    assert.equal(S().gold - g0, baseReward(1).gold);
  });

  await test("씬 머신: 0.2초 페이드 + 허용되지 않는 전환 거부", async () => {
    store.setState({ currentScene: "LOADING", transitioning: false });
    assert.equal(S().changeScene("BATTLE"), false);
    assert.equal(S().changeScene("TITLE"), true);
    assert.equal(S().transitioning, true);
    assert.equal(S().currentScene, "LOADING");
    assert.equal(S().changeScene("STAGE_SELECT"), false, "전환 중 중복 요청 거부");
    await new Promise((r) => setTimeout(r, SCENE_FADE_MS + 20));
    assert.equal(S().currentScene, "TITLE");
    assert.equal(S().transitioning, false);
    store.setState({ currentScene: "DEPLOY" });
    assert.equal(S().changeScene("BATTLE"), true);
    assert.equal(S().currentScene, "BATTLE", "DEPLOY → BATTLE 심리스");
  });

  await test("자동 저장 + 새 게임 확인 + 리하이드레이트", async () => {
    clearNormal(1, 3);
    const raw = JSON.parse(localStorage.getItem(SAVE_STORAGE_KEY)!);
    assert.equal(raw.state.stageRecords["NORMAL-3"].cleared, true);
    assert.equal(raw.state.currentScene, undefined, "씬 상태는 저장하지 않음");
    const savedGold = S().gold;

    assert.equal(S().requestNewGame(), false);
    assert.equal(S().confirmingNewGame, true);
    S().cancelNewGame();
    assert.equal(S().gold, savedGold, "취소 시 유지");

    store.setState({ gold: 0, stageRecords: {} }, false);
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(raw));
    await store.persist.rehydrate();
    assert.equal(S().gold, savedGold);
    assert.equal(S().stageRecords["NORMAL-3"]?.cleared, true);

    S().requestNewGame();
    S().confirmNewGame();
    assert.equal(S().gold, 0);
    assert.deepEqual(S().stageRecords, {});
    assert.equal(S().requestNewGame(), true, "진행 없으면 확인 없이 초기화");
  });

  console.log(`\n${passed} passed`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
