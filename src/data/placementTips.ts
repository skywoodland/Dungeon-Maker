/**
 * 배치 도움말 (SPEC §2.4.1) — 도크 카드를 잡을 때마다 '무슨 역할이고 어디에 두면 좋은지'를 보여 준다.
 * 카드별 [다시 보지 않기] 전까지 매번 표시. 수치는 balance.ts 가 기준이며 여기에는 쓰임새만 적는다.
 */
import type { AllyBossId, MonsterId, TrapId } from "../types/game";

export interface PlacementTip {
  /** 한 줄 역할 */
  role: string;
  /** 추천 위치 */
  where: string;
  /** 주의/조합 (선택) */
  note?: string;
}

export const TRAP_TIPS: Record<TrapId, PlacementTip> = {
  "arrow-turret": {
    role: "멀리서 한 명씩 계속 쏘는 포탑. 공중 적도 맞힌다.",
    where: "탱커 몬스터가 적을 붙잡는 저지선 뒤쪽 벽면. 통로가 꺾이는 모서리에 두면 적이 사거리 안에 오래 머문다.",
    note: "기사는 포탑을 먼저 노리고 1.5배 피해를 준다 — 반드시 탱커 뒤에 숨기자.",
  },
  "flame-turret": {
    role: "앞쪽 부채꼴로 화염을 뿜는 포탑. 화염에서 벗어난 적은 3초간 잔불 피해를 받는다.",
    where: "적이 줄지어 뭉치는 좁은 통로, 저지선 바로 뒤. 부채꼴이 통로 방향을 향하게.",
    note: "공중은 못 맞힌다. 기사의 표적이 되니 탱커 뒤에 두자.",
  },
  mine: {
    role: "밟으면 주변을 크게 폭발시키는 1회용 함정.",
    where: "탱커가 적을 막아 세우는 지점 바로 앞 통로 한가운데 — 적이 뭉친 순간 터진다.",
    note: "입구 근처에 두면 선두 한두 명에게만 터져 아깝다 — 설치 후 한 번 더 탭해 발동 딜레이를 설정해 보세요.",
  },
  "spike-floor": {
    role: "피해 + 출혈 + 3초간 60% 둔화. 적을 느리게 만드는 보조 함정.",
    where: "포탑·원거리 몬스터의 사거리 안 통로 — 느려진 적이 그만큼 오래 얻어맞는다.",
  },
  "poison-gas": {
    role: "폭발 범위 안의 적 모두를 중독시켜 5초간 지속 피해.",
    where: "적이 뭉치는 저지선 바로 앞 — 한 번에 많이 휘말릴수록 이득이다.",
    note: "힐러가 있는 웨이브에서 회복을 깎아 내기 좋다.",
  },
  "lightning-trap": {
    role: "벼락 피해 + 1.5초 기절. 가까이 붙은 적에게 연쇄로 번진다 (적마다 1회, 연쇄 5번째까지 기절).",
    where: "적이 줄지어 붙어 오는 통로 — 무리가 촘촘할수록 연쇄가 길게 이어진다.",
  },
  "fire-tripwire": {
    role: "벽에 붙이면 반대편 벽까지 선이 연결되고, 닿는 순간 선 전체가 폭발하고 3초간 강한 화상.",
    where: "적이 줄지어 지나가는 곧은 통로. 벽면 아무 곳에 대면 자동으로 가로질러 연결된다.",
    note: "1회용 — 적이 많이 모인 뒤 걸리도록 저지선 바로 앞이 좋다.",
  },
  "crusher-wall": {
    role: "벽에서 튀어나와 큰 피해를 주고 적을 40px 뒤로 밀쳐 낸다 (1회용).",
    where: "코어 바로 앞이나 저지선 근처 벽 — 밀려난 적이 다시 걸어오는 동안 시간을 번다.",
  },
};

export const MONSTER_TIPS: Record<MonsterId, PlacementTip> = {
  "mud-golem": {
    role: "느리지만 단단한 탱커. 지상 모험가를 붙잡아 세운다.",
    where: "통로가 좁아지는 곳에 세워 '저지선'을 만든다. 그 뒤에 딜러 몬스터와 포탑을 두자.",
  },
  goblin: {
    role: "빠르게 찌르는 근접 딜러.",
    where: "탱커 바로 뒤나 옆 — 붙잡힌 적을 빨리 처리한다.",
    note: "체력이 낮아 맨 앞에 혼자 두면 금방 쓰러진다.",
  },
  skeleton: {
    role: "공격과 방어를 겸하는 딜탱. 혼자서도 꽤 버틴다.",
    where: "탱커 옆에 붙여 저지선을 두껍게 하거나, 두 번째 저지선으로.",
  },
  spider: {
    role: "벽에 숨어 있다가 지나가는 적에게 뛰어드는 매복꾼.",
    where: "저지선 근처 벽면 — 멈춰 선 적에게 바로 덮친다.",
    note: "벽면에만 놓을 수 있다.",
  },
  bat: {
    role: "공중에서 물어뜯어 출혈을 거는 딜러. 지상 적을 막지는 못한다.",
    where: "저지선 바로 위 공중 — 탱커가 붙잡은 적을 함께 공격한다.",
    note: "궁수는 공중 유닛을 먼저 쏜다. 궁수가 많은 웨이브엔 탱커를 늘리자.",
  },
  "stone-golem": {
    role: "물리 피해를 15% 덜 받는 탱커.",
    where: "기사·궁수(물리) 위주 웨이브의 최전선 저지선.",
  },
  hobgoblin: {
    role: "덩치 큰 고블린 전사. 단단하고 아프게 때리는 딜탱.",
    where: "저지선 탱커 옆 — 함께 버티면서 피해를 낸다.",
  },
  "skeleton-mage": {
    role: "뒤에서 마법 탄을 쏘는 원거리 딜러.",
    where: "저지선 뒤쪽 안전한 곳. 앞에 탱커가 꼭 있어야 한다.",
    note: "마법 피해라 단단한 기사에게도 잘 들어간다.",
  },
  "venom-spider": {
    role: "벽에서 뛰어들어 독을 주입하는 매복꾼.",
    where: "저지선 근처 벽면 — 독이 쌓이는 동안 적이 붙잡혀 있게.",
  },
  "vampire-bat": {
    role: "출혈 + 준 피해의 30% 흡혈로 오래 버티는 공중 딜러.",
    where: "저지선 위 공중. 적을 막지는 못하니 지상 탱커와 함께.",
  },
  "iron-golem": {
    role: "물리 피해 25% 감소, 3타마다 주변을 내리찍는 최상급 탱커.",
    where: "적이 가장 많이 몰리는 핵심 길목의 맨 앞.",
  },
  troll: {
    role: "초당 체력 3%를 재생하는 딜탱. 오래 싸울수록 강하다.",
    where: "긴 싸움이 벌어지는 저지선, 또는 코어 앞 두 번째 방어선.",
  },
  lich: {
    role: "원거리 공격과 함께 8초마다 해골 병사를 불러내는 소환사.",
    where: "저지선 뒤 안전한 곳 — 소환된 해골이 추가 저지선이 된다.",
  },
  "giant-spider": {
    role: "벽에서 뛰어들어 주변에 독을 흩뿌리는 광역 매복꾼.",
    where: "적이 뭉치는 저지선 근처 벽면.",
  },
  gargoyle: {
    role: "날아다니는 근접 딜러. 3타마다 흡혈 마법으로 체력을 회복.",
    where: "저지선 위 공중 — 붙잡힌 적을 함께 때린다.",
  },
  dullahan: {
    role: "전방을 크게 베는 광역 근접. 쓰러질 때 1회 4초간 불사.",
    where: "저지선 맨 앞 — 뭉쳐 오는 적을 한꺼번에 벤다.",
  },
  vampire: {
    role: "공중에서 적 후방의 힐러·마법사·궁수에게 급강하하는 암살자.",
    where: "적이 지나가는 통로 위 공중 아무 곳 — 알아서 후방을 노린다. 저지선 근처면 더 좋다.",
  },
  balrog: {
    role: "광역 화염 투사체로 화상 + 화염 장판을 남기는 공중 딜러.",
    where: "적이 뭉치는 저지선 위 공중.",
  },
};

export const BOSS_TIPS: Record<AllyBossId, PlacementTip> = {
  fenrir: {
    role: "빠르게 덮치며 출혈을 겹겹이 쌓는 아군 보스.",
    where: "주 저지선 근처 — 붙잡힌 적들에게 연속으로 뛰어든다.",
  },
  chimera: {
    role: "독과 화염이 섞인 브레스를 뿜는 광역 아군 보스.",
    where: "적이 뭉치는 좁은 통로 끝, 저지선 바로 뒤.",
  },
  "arcane-colossus": {
    role: "마법 저항 50%, 직선으로 관통하는 레이저를 쏘는 아군 보스.",
    where: "긴 직선 통로 끝 — 레이저 한 줄에 여러 명을 꿰뚫는다.",
  },
  "corrupted-worldtree": {
    role: "광역 속박 + 독, 공격할 때마다 주변 아군을 치유하는 아군 보스.",
    where: "몬스터들이 모인 저지선 한가운데 — 아군을 살리며 적을 묶는다.",
  },
  dragon: {
    role: "광역 화염 브레스로 화상을 입히고 1.5초 공포로 적을 뒤로 돌려보내는 아군 보스.",
    where: "코어 앞 최후 방어선 위 — 공포로 밀려난 적이 다시 와야 한다.",
  },
};

/* ───────────── 카드별 '이미 본 도움말' (처음 잡을 때 한 번만 자동 표시) ───────────── */
const KEY = "dm_placement_tips_off";

function read(): Set<string> {
  try {
    const raw = localStorage.getItem(KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

export function isTipOff(key: string): boolean {
  return read().has(key);
}

export function turnTipOff(key: string) {
  const s = read();
  s.add(key);
  try {
    localStorage.setItem(KEY, JSON.stringify([...s]));
  } catch {
    /* 저장 불가 환경 무시 */
  }
}

export function resetTips() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* 무시 */
  }
}

export function hasTipsOff(): boolean {
  return read().size > 0;
}
