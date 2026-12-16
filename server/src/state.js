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
}, 'Player');

// 땅에 떨어진 무기
export const Item = schema({
  kind: t.string(),
  x: t.float32(),
  z: t.float32(),
}, 'Item');

export const Wolf = schema({
  x: t.float32(),
  z: t.float32(),
  facing: t.float32(),
  hp: t.uint8(),
  mode: t.uint8(),  // 0 돌아다님, 1 추격, 2 쓰러짐
  bite: t.uint8(),  // 물 때마다 1씩 올라감
}, 'Wolf');

export const WOLF_MODE = { ROAM: 0, CHASE: 1, DEAD: 2 };

export const BattleState = schema({
  players: t.map(Player),
  items: t.map(Item),
  wolves: t.map(Wolf),
  zoneTime: t.float32(),
  time: t.float64(), // 서버 시뮬레이션 시각(ms). 다른 플레이어/늑대 보간의 기준 시계
}, 'BattleState');
