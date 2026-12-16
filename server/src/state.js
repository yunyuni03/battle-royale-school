import { schema, t } from '@colyseus/schema';

// 모든 접속자에게 자동으로 동기화되는 데이터
export const Player = schema({
  name: t.string(),
  color: t.uint8(),
  x: t.float32(),
  z: t.float32(),
  vx: t.float32(),
  vz: t.float32(),
  facing: t.float32(),
  seq: t.uint32(), // 서버가 마지막으로 처리한 입력 번호 (내 캐릭터 보정용)
  hp: t.uint8(),
  weapon: t.string(), // '' 이면 맨손
  atk: t.uint8(),     // 공격할 때마다 1씩 올라감 (휘두르는 모습 재생용)
  aim: t.float32(),   // 마지막 공격 방향
  ammo: t.uint8(),    // 엽총/투척단검처럼 개수가 정해진 무기의 남은 수
  armor: t.uint8(),   // 입은 방어구 부위 (ARMOR 의 bit 를 더한 값)
}, 'Player');

// 땅에 떨어진 무기나 방어구
export const Item = schema({
  kind: t.string(),
  x: t.float32(),
  z: t.float32(),
  ammo: t.uint8(),
}, 'Item');

// 몹 (늑대, 약탈자, 늑대인간, 마법사, 유령사신)
export const Mob = schema({
  kind: t.string(),
  x: t.float32(),
  z: t.float32(),
  facing: t.float32(),
  hp: t.uint16(),
  mode: t.uint8(),  // MOB_MODE: 0 돌아다님, 1 추격, 2 쓰러짐
  act: t.uint8(),   // 동작할 때마다 1씩 올라감 (화면에서 동작 재생용)
  actKind: t.uint8(), // MOB_ACT: 어떤 동작인지
}, 'Mob');

// 날아가는 탄 (단검, 엽총 탄, 마법탄...). 직선으로 날아가서 화면은 출발점과 속도로 그린다
export const Shot = schema({
  kind: t.string(),
  x: t.float32(),
  z: t.float32(),
  vx: t.float32(),
  vz: t.float32(),
  t0: t.float64(), // 출발한 서버 시각(ms)
}, 'Shot');

export const BattleState = schema({
  players: t.map(Player),
  items: t.map(Item),
  mobs: t.map(Mob),
  shots: t.map(Shot),
  zoneTime: t.float32(),
  time: t.float64(), // 서버 시뮬레이션 시각(ms). 다른 플레이어/늑대 보간의 기준 시계
}, 'BattleState');
