/** 맵 검증 — npm run verify:maps */
import { MAP_IDS, resolveMap, validateMap } from "../src/data/maps";

let bad = 0;
for (const id of MAP_IDS) {
  const problems = validateMap(id);
  const m = resolveMap(id);
  console.log(id, m.def.name, `경로 ${m.routes.length} · 보조 코어 ${m.subCores.length} · 장식 ${m.decor.length}`, problems.length ? `문제: ${problems.join(" ; ")}` : "ok");
  bad += problems.length;
}
process.exit(bad ? 1 : 0);
