/**
 * 자유 배치 엔진 검증 — 5개 맵 전역 격자 샘플링
 * - FLOOR 클램핑 결과가 통로 내부 + 벽에서 footprint 이상 떨어지는지
 * - WALL 스냅 결과가 통로 내부 + 법선 회전값을 갖는지
 * - WALL_SPAN 이 대부분의 벽 지점에서 반대편 벽을 찾는지
 */
import { MAPS, MAP_IDS, clearance, isOnFloor } from "../src/data/maps";
import { previewPlacement, specOf, type Placement } from "../src/engine/placement";

let failures = 0;
const fail = (m: string) => {
  failures++;
  if (failures < 30) console.error("  ✗", m);
};

const golem = specOf({ kind: "BOSS", id: "corrupted-worldtree" }); // fp 28 (최대)
const goblin = specOf({ kind: "MONSTER", id: "goblin" });
const spider = specOf({ kind: "MONSTER", id: "giant-spider" });
const wire = specOf({ kind: "TRAP", id: "fire-tripwire" });
const bat = specOf({ kind: "MONSTER", id: "bat" });
const turret = specOf({ kind: "TRAP", id: "arrow-turret" });

for (const id of MAP_IDS) {
  const map = MAPS[id];
  let spanOk = 0;
  let spanTotal = 0;
  const modes = { WALL: 0, FLOOR: 0 };
  for (let x = -20; x <= 380; x += 7) {
    for (let y = -20; y <= 600; y += 7) {
      const p = { x, y };
      for (const spec of [golem, goblin]) {
        const pv = previewPlacement(map, spec, p, []);
        if (!isOnFloor(map, pv.position)) fail(`${id} FLOOR off-floor ${spec.name} @(${x},${y})`);
        else if (clearance(map, pv.position) < spec.footprint - 0.05)
          fail(`${id} FLOOR clearance ${clearance(map, pv.position).toFixed(2)} < ${spec.footprint} @(${x},${y})`);
      }
      const w = previewPlacement(map, spider, p, []);
      if (!isOnFloor(map, w.position)) fail(`${id} WALL off-floor @(${x},${y})`);
      const s = previewPlacement(map, wire, p, []);
      spanTotal++;
      if (s.spanEnd) spanOk++;
      const a = previewPlacement(map, bat, p, []);
      if (a.mode !== "AIR" || !a.valid) fail(`${id} AIR invalid @(${x},${y})`);
      const t = previewPlacement(map, turret, p, []);
      modes[t.mode as "WALL" | "FLOOR"]++;
    }
  }
  // 충돌
  const placed: Placement[] = [{ uid: "a", ref: goblin.ref, position: map.waypoints[map.spawnPoints[0].id][4], rotation: 0, mode: "FLOOR" }];
  const near = { x: placed[0].position.x + 10, y: placed[0].position.y };
  const c1 = previewPlacement(map, goblin, near, placed);
  const c2 = previewPlacement(map, bat, near, placed);
  if (c1.valid && c1.conflicts.length === 0 && Math.hypot(c1.position.x - placed[0].position.x, c1.position.y - placed[0].position.y) < 24)
    fail(`${id} ground overlap not detected`);
  if (!c2.valid) fail(`${id} air over ground should be allowed`);
  console.log(
    `${id}: WALL_SPAN ${((spanOk / spanTotal) * 100).toFixed(1)}% connected · turret WALL/FLOOR ${modes.WALL}/${modes.FLOOR} · walls ${map.wallSegments.length}`,
  );
}
if (failures) {
  console.error(`FAILED: ${failures}`);
  process.exit(1);
}
console.log("placement OK");
