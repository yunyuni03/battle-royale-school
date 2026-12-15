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
}, 'Player');

export const BattleState = schema({
  players: t.map(Player),
  zoneTime: t.float32(),
}, 'BattleState');
