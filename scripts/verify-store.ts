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
  /** 1-1 도전 과제(고블린 2기) 충족 */
  const CH_OK = { placed: { "MONSTER:goblin": 2 }, trapKills: 0, bossAlive: false, skillsUsed: 0 };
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

  const COMMONS = ["mud-golem", "goblin", "skeleton", "spider", "bat"] as const;
  /** 같은 등급 균형 규칙 때문에 일반 5종을 lv 까지 고르게 올린다 */
  const raiseCommons = (lv: number, except?: string) => {
    for (let l = 1; l < lv; l++) for (const id of COMMONS) if (id !== except) assert.equal(S().upgradeUnit(id).ok, true, `${id} Lv.${l + 1}`);
  };

  await test("같은 등급 균형: 가장 낮은 레벨 유닛만 강화 가능", () => {
    give(1e6, 1e6);
    assert.equal(S().upgradeUnit("goblin").ok, true);
    const r = S().upgradeUnit("goblin");
    assert.ok(!r.ok && r.reason === "TIER_BALANCE");
    for (const id of COMMONS) if (id !== "goblin") assert.equal(S().upgradeUnit(id).ok, true);
    assert.equal(S().upgradeUnit("goblin").ok, true, "모두 Lv.2 → 다시 강화 가능");
  });

  await test("일반 Lv.10 도달 → 대응 고급 유닛 즉시 해금 + 알림 큐", () => {
    give(1e7, 1e7);
    raiseCommons(9);
    assert.equal(S().unitLevels["stone-golem"], undefined, "Lv.9 에서는 미해금");
    const r = S().upgradeUnit("mud-golem");
    assert.ok(r.ok && r.newLevel === 10);
    assert.equal(S().unitLevels["stone-golem"], 1);
    assert.equal(S().unitLevels["mud-golem"], 10, "하위 유닛은 소모되지 않음 (조합 아님)");
    assert.deepEqual(S().newlyUnlocked, [{ kind: "MONSTER", id: "stone-golem" }]);
    assert.equal(S().unitLevels["iron-golem"], undefined);
  });

  await test("고급 Lv.10 도달 → 희귀 해금, 정예 Lv.10 → 각성 (정예 최대 Lv.20)", () => {
    give(1e9, 1e9);
    store.setState({ unitLevels: { ...S().unitLevels, "mud-golem": 10, goblin: 10, skeleton: 10, spider: 10, bat: 10, hobgoblin: 1 } });
    for (let i = 0; i < 8; i++) assert.equal(S().upgradeUnit("hobgoblin").ok, true, "해금된 고급이 홉고블린뿐");
    assert.equal(S().unitLevels.troll, undefined, "고급 Lv.9 에서는 미해금");
    S().upgradeUnit("hobgoblin");
    assert.equal(S().unitLevels.troll, 1);
    store.setState({ unitLevels: { ...S().unitLevels, dullahan: 9 } });
    S().upgradeUnit("dullahan");
    assert.deepEqual(S().awakenedUnits, ["dullahan"]);
    assert.deepEqual(S().newlyUnlocked.at(-1), { kind: "AWAKENING", id: "dullahan" });
    for (let i = 10; i < 20; i++) assert.equal(S().upgradeUnit("dullahan").ok, true, `정예 Lv.${i + 1}`);
    assert.equal(S().unitLevels.dullahan, 20);
    assert.deepEqual(S().upgradeUnit("dullahan"), { ok: false, reason: "MAX_LEVEL" });
    assert.deepEqual(S().upgradeUnit("mud-golem"), { ok: false, reason: "MAX_LEVEL" }, "일반은 Lv.10 최대");
  });

  await test("강화: 골드·마력석 차감, 부족/최대 레벨/미해금 거부", () => {
    const cost = unitUpgradeCost("COMMON", 1)!;
    assert.deepEqual(S().upgradeUnit("goblin"), { ok: false, reason: "NOT_ENOUGH_GOLD" });
    give(cost.gold, cost.magicStone);
    assert.equal(S().upgradeUnit("goblin").ok, true);
    assert.equal(S().gold, 0);
    assert.equal(S().magicStone, 0);
    assert.deepEqual(S().upgradeUnit("troll"), { ok: false, reason: "LOCKED" });
  });

  await test("함정 강화 한도 = 해금 수, 새 함정은 직전 한도 레벨, 8종 해금 시 Lv.12", () => {
    give(1e9, 1e9);
    assert.equal(S().upgradeTrap("mine").ok, true);
    assert.deepEqual(S().upgradeTrap("mine"), { ok: false, reason: "TRAP_CAP" });
    assert.ok(!S().upgradeTrap("mine").ok);
    assert.equal(S().upgradeTrap("arrow-turret").ok, true);
    clearNormal(1, 2); // 3층 개방 → 가시 바닥 해금
    assert.equal(S().trapLevels["spike-floor"], 2, "해금 직전 한도 Lv.2");
    assert.equal(S().upgradeTrap("spike-floor").ok, true, "한도 Lv.3 개방");
    assert.deepEqual(S().upgradeTrap("spike-floor"), { ok: false, reason: "TRAP_CAP" });
    assert.equal(S().upgradeTrap("mine").ok, true);
    const blocked = S().upgradeTrap("mine");
    assert.ok(!blocked.ok);
    assert.equal(S().upgradeTrap("arrow-turret").ok, true);
    store.setState({ trapLevels: { "arrow-turret": 11, mine: 11, "spike-floor": 11, "poison-gas": 11, "flame-turret": 11, "lightning-trap": 11, "fire-tripwire": 11, "crusher-wall": 11 } });
    assert.equal(S().upgradeTrap("mine").ok, true, "8종 해금 → 한도 Lv.12");
    assert.deepEqual(S().upgradeTrap("mine"), { ok: false, reason: "MAX_LEVEL" });
  });

  await test("completeStage 보상: 최초 2.5배 / 재클리어 1배, 별점 최고 기록", () => {
    const b = baseReward(1);
    const first = S().completeStage({ difficulty: "NORMAL", index: 1 }, { leaks: 1, leftover: 0, challenge: CH_OK });
    assert.ok(first.ok && first.firstClear && first.multiplier === 2.5 && first.stars === 1, "과제만 충족 → ★1");
    assert.equal(S().gold, Math.round(b.gold * 2.5));
    const again = S().completeStage({ difficulty: "NORMAL", index: 1 }, { leaks: 0, leftover: 2, challenge: CH_OK });
    assert.ok(again.ok && !again.firstClear && again.multiplier === 1 && again.stars === 3);
    assert.equal(S().gold, Math.round(b.gold * 2.5) + b.gold);
    S().completeStage({ difficulty: "NORMAL", index: 1 }, { leaks: 0, leftover: 0, challenge: CH_OK });
    assert.equal(S().stageRecords["NORMAL-1"]?.clearCount, 3);
    assert.equal(S().stageRecords["NORMAL-1"]?.stars, 3, "최고 별점 유지");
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
    ["spike-floor", "poison-gas", "flame-turret", "lightning-trap", "fire-tripwire", "crusher-wall"].forEach((t, i) => {
      assert.equal(S().trapLevels[t as keyof ReturnType<typeof S>["trapLevels"]], i + 2, `${t} 시작 레벨`);
    });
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

  await test("고급 보상: 일반과 동일 (최초 2.5배 / 재클리어 1배)", () => {
    clearNormal(1, 10);
    const g0 = S().gold;
    const a = S().completeStage({ difficulty: "ADVANCED", index: 1 });
    assert.ok(a.ok && a.multiplier === 2.5);
    assert.equal(S().gold - g0, Math.round(baseReward(1).gold * 2.5));
    const b = S().completeStage({ difficulty: "ADVANCED", index: 1 });
    assert.ok(b.ok && b.multiplier === 1);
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

  await test("failStage: 처치 웨이브 비율 x 1배수 x 70%, selectedStage 사용", () => {
    assert.deepEqual(S().failStage(0.5), { ok: false, reason: "NO_STAGE" });
    S().selectStage({ difficulty: "NORMAL", index: 1 });
    const r = S().failStage(0.6);
    const b = baseReward(1);
    assert.ok(r.ok && !r.victory);
    assert.equal(S().gold, Math.round(b.gold * 0.6 * 0.7));
    assert.equal(S().magicStone, Math.round(b.magicStone * 0.6 * 0.7));
    assert.equal(S().stageRecords["NORMAL-1"], undefined, "패배는 클리어 기록 없음");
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

  await test("v3 별 변환: 일반 n → n-1, 고급 ≥2 → 1", async () => {
    const raw = {
      version: 2,
      state: {
        stageRecords: {
          "NORMAL-1": { cleared: true, clearCount: 1, stars: 3 },
          "NORMAL-2": { cleared: true, clearCount: 1, stars: 1 },
          "ADVANCED-1": { cleared: true, clearCount: 1, stars: 2 },
          "ADVANCED-2": { cleared: true, clearCount: 1, stars: 1 },
        },
      },
    };
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(raw));
    await store.persist.rehydrate();
    const r = S().stageRecords;
    assert.equal(r["NORMAL-1"]?.stars, 2);
    assert.equal(r["NORMAL-2"]?.stars, 0);
    assert.equal(r["ADVANCED-1"]?.stars, 1);
    assert.equal(r["ADVANCED-2"]?.stars, 0);
    assert.equal(r["NORMAL-2"]?.cleared, true, "클리어 기록은 유지");
  });

  await test("유물: 별 15개마다 받기 · 착용 최대 2 · 첫 수령 시 힌트 1회", () => {
    const recs: Record<string, { cleared: boolean; clearCount: number; stars: number }> = {};
    for (let i = 1; i <= 10; i++) recs[`NORMAL-${i}`] = { cleared: true, clearCount: 1, stars: 3 };
    store.setState({ stageRecords: recs as never });
    assert.deepEqual(S().claimRelic("golem-heartstone"), { ok: true, showHint: true });
    assert.deepEqual(S().claimRelic("rusty-gear"), { ok: true, showHint: false });
    assert.deepEqual(S().claimRelic("sharp-fang"), { ok: false, reason: "LOCKED" }, "45개 필요");
    assert.deepEqual(S().equippedRelics, ["golem-heartstone", "rusty-gear"]);
    assert.equal(S().toggleRelic("rusty-gear"), true);
    assert.deepEqual(S().equippedRelics, ["golem-heartstone"]);
  });

  await test("스킬: 일반 1-10 최초 클리어 → 메테오 획득 + 자동 장착", () => {
    clearNormal(1, 9);
    assert.deepEqual(S().equippedSkills, []);
    const r = S().completeStage({ difficulty: "NORMAL", index: 10 });
    assert.ok(r.ok && r.unlocked.some((n) => n.kind === "SKILL" && n.id === "meteor"));
    assert.deepEqual(S().equippedSkills, ["meteor"]);
    assert.equal(S().toggleSkill("tornado"), false, "미획득 스킬은 장착 불가");
  });

  console.log(`\n${passed} passed`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
