// 서버를 띄우고 두 명이 접속해서 서로의 움직임이 보이는지 확인
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../server/src/app.js';
import { Client } from '@colyseus/sdk';
import { ROOM_NAME, SOLIDS, MAP, RADIUS, stepPlayer } from '@brs/shared';

const wait = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 3000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (fn()) return true; await wait(20); }
  return false;
};

test('두 플레이어가 같은 방에서 서로의 움직임을 본다', async () => {
  const port = 3900 + Math.floor(Math.random() * 90);
  const server = await startServer(port);
  try {
    const url = `http://localhost:${port}`;
    const a = await new Client(url).joinOrCreate(ROOM_NAME, { name: '철수' });
    const b = await new Client(url).joinOrCreate(ROOM_NAME, { name: '영희' });
    assert.equal(a.roomId, b.roomId, '같은 방에 들어가야 함');
    assert.ok(await until(() => b.state.players?.size === 2), 'B 가 2명을 봐야 함');

    const start = b.state.players.get(a.sessionId);
    const z0 = start.z;
    assert.equal(start.name, '철수');

    // A 가 앞(-z)으로 1초 동안 걷는다
    for (let s = 1; s <= 30; s++) { a.send('input', { s, x: 0, z: -1, m: 1, r: false }); await wait(33); }
    assert.ok(await until(() => b.state.players.get(a.sessionId).seq === 30), '서버가 입력을 모두 처리해야 함');
    const moved = z0 - b.state.players.get(a.sessionId).z;
    assert.ok(moved > 3 && moved < 7, `약 5칸 정도 움직여야 함 (실제 ${moved.toFixed(2)})`);

    // 이상한 입력(엄청 큰 값)은 걷기 속도 이상으로 움직이지 못한다
    const z1 = b.state.players.get(a.sessionId).z;
    for (let s = 31; s <= 40; s++) a.send('input', { s, x: 0, z: -999, m: 999, r: true });
    assert.ok(await until(() => b.state.players.get(a.sessionId).seq === 40));
    assert.ok(z1 - b.state.players.get(a.sessionId).z <= 10 * (10 / 30) + 0.01, '달리기 속도를 넘으면 안 됨');

    await a.leave();
    assert.ok(await until(() => b.state.players.size === 1), 'A 가 나가면 B 화면에서도 사라져야 함');
    await b.leave();
  } finally {
    await server.gracefullyShutdown(false);
  }
});

test('벽과 장애물을 통과하지 못한다', () => {
  const p = { x: 0, z: 0, vx: 0, vz: 0, facing: 0 };
  for (let i = 0; i < 30 * 20; i++) stepPlayer(p, { x: 1, z: 0, m: 1, r: true });
  assert.ok(p.x <= MAP - 0.5 - RADIUS + 1e-9, '맵 밖으로 나가면 안 됨');
  for (const s of SOLIDS) {
    const inside = Math.abs(p.x - s.x) < s.hw && Math.abs(p.z - s.z) < s.hd;
    assert.ok(!inside);
  }
});

test('무기를 줍고 늑대를 물리친다', async () => {
  const { matchMaker } = await import('@colyseus/core');
  const { WEAPONS, WOLF, WEAPON_SPAWNS } = await import('@brs/shared');
  const port = 3990 + Math.floor(Math.random() * 9);
  const server = await startServer(port);
  try {
    const a = await new Client(`http://localhost:${port}`).joinOrCreate(ROOM_NAME, { name: '검객' });
    const room = matchMaker.getLocalRoomById(a.roomId);
    assert.ok(await until(() => a.state.items?.size === WEAPON_SPAWNS.length), '무기가 맵에 놓여 있어야 함');
    assert.ok(a.state.wolves.size > 0, '늑대가 있어야 함');

    // 롱소드 옆으로 순간이동시킨 뒤 줍기
    const [swordId, sword] = [...room.state.items].find(([, it]) => it.kind === 'longsword');
    const p = room.state.players.get(a.sessionId);
    p.x = sword.x + 0.8; p.z = sword.z;
    a.send('interact');
    assert.ok(await until(() => a.state.players.get(a.sessionId).weapon === 'longsword'), '롱소드를 들어야 함');
    assert.ok(!a.state.items.has(swordId), '주운 무기는 땅에서 사라져야 함');

    // 늑대 하나를 바로 앞에 두고 공격
    const [wid, w] = [...room.state.wolves][0];
    room.wolfAi.get(wid).stunUntil = 1e9; // 테스트 중에는 가만히
    w.x = p.x; w.z = p.z + 1.6;
    const hits = Math.ceil(WOLF.hp / WEAPONS.longsword.damage);
    for (let i = 0; i < hits; i++) {
      a.send('attack', { aim: 0 }); // +z 방향
      await wait(WEAPONS.longsword.cooldown * 1000 + 30);
    }
    assert.ok(await until(() => a.state.wolves.get(wid).mode === 2), '늑대가 쓰러져야 함');

    // 쿨다운보다 빠르게 연타해도 한 번만 들어간다
    const [wid2, w2] = [...room.state.wolves][1];
    room.wolfAi.get(wid2).stunUntil = 1e9;
    w2.x = p.x; w2.z = p.z - 1.6;
    for (let i = 0; i < 5; i++) a.send('attack', { aim: Math.PI });
    await wait(150);
    assert.equal(room.state.wolves.get(wid2).hp, WOLF.hp - WEAPONS.longsword.damage, '연타 방지');

    // 다른 무기를 주우면 원래 들던 무기는 바닥에 내려놓는다
    const [, club] = [...room.state.items].find(([, it]) => it.kind === 'club');
    p.x = club.x + 0.5; p.z = club.z;
    a.send('interact');
    assert.ok(await until(() => a.state.players.get(a.sessionId).weapon === 'club'));
    assert.ok([...a.state.items.values()].some(it => it.kind === 'longsword' && Math.hypot(it.x - p.x, it.z - p.z) < 2), '롱소드가 바닥에 떨어져야 함');
    await a.leave();
  } finally {
    await server.gracefullyShutdown(false);
  }
});

test('늑대는 가까이 오면 쫓아와서 문다', async () => {
  const { matchMaker } = await import('@colyseus/core');
  const { PLAYER_HP } = await import('@brs/shared');
  const port = 3800 + Math.floor(Math.random() * 90);
  const server = await startServer(port);
  try {
    const a = await new Client(`http://localhost:${port}`).joinOrCreate(ROOM_NAME, { name: '미끼' });
    const room = matchMaker.getLocalRoomById(a.roomId);
    const [wid, w] = [...room.state.wolves][0];
    const p = room.state.players.get(a.sessionId);
    p.x = w.x + 4; p.z = w.z;
    assert.ok(await until(() => room.state.wolves.get(wid).mode === 1), '쫓아오기 시작해야 함');
    assert.ok(await until(() => a.state.players.get(a.sessionId).hp < PLAYER_HP, 4000), '물려서 체력이 줄어야 함');
    await a.leave();
  } finally {
    await server.gracefullyShutdown(false);
  }
});
