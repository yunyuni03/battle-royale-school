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

// 서버를 띄우고 한 명 접속시킨 뒤 테스트 몸체를 실행
async function withRoom(name, fn) {
  const { matchMaker } = await import('@colyseus/core');
  const port = 4000 + Math.floor(Math.random() * 2000);
  const server = await startServer(port);
  try {
    const a = await new Client(`http://localhost:${port}`).joinOrCreate(ROOM_NAME, { name });
    const room = matchMaker.getLocalRoomById(a.roomId);
    await until(() => a.state.players?.size === 1);
    await fn({ a, room, p: room.state.players.get(a.sessionId) });
    await a.leave();
  } finally {
    await server.gracefullyShutdown(false);
  }
}
/** 몹 하나를 골라 가만히 세워 둔다 */
function freezeMob(room, kind, i = 0) {
  const [id, m] = [...room.state.mobs].filter(([, m]) => m.kind === kind)[i];
  room.mobs.ai(id).stunUntil = 1e9;
  return [id, m];
}

test('무기를 줍고 늑대를 물리친다', async () => {
  const { WEAPONS, MOBS, WEAPON_SPAWNS, ARMOR_SPAWNS } = await import('@brs/shared');
  await withRoom('검객', async ({ a, room, p }) => {
    assert.ok(await until(() => a.state.items?.size === WEAPON_SPAWNS.length + ARMOR_SPAWNS.length), '무기와 방어구가 맵에 놓여 있어야 함');
    assert.ok(a.state.mobs.size > 0, '몹이 있어야 함');

    // 롱소드 옆으로 순간이동시킨 뒤 줍기
    const [swordId, sword] = [...room.state.items].find(([, it]) => it.kind === 'longsword');
    p.x = sword.x + 0.8; p.z = sword.z;
    a.send('interact');
    assert.ok(await until(() => a.state.players.get(a.sessionId).weapon === 'longsword'), '롱소드를 들어야 함');
    assert.ok(!a.state.items.has(swordId), '주운 무기는 땅에서 사라져야 함');

    // 늑대 하나를 바로 앞에 두고 공격
    const [wid, w] = freezeMob(room, 'wolf', 0);
    w.x = p.x; w.z = p.z + 1.6;
    const itemsBefore = room.state.items.size;
    const hits = Math.ceil(MOBS.wolf.hp / WEAPONS.longsword.damage);
    for (let i = 0; i < hits; i++) {
      a.send('attack', { aim: 0 }); // +z 방향
      await wait(WEAPONS.longsword.cooldown * 1000 + 30);
    }
    assert.ok(await until(() => a.state.mobs.get(wid).mode === 2), '늑대가 쓰러져야 함');
    assert.equal(room.state.items.size, itemsBefore, '늑대는 아무것도 떨어뜨리지 않음');

    // 쿨다운보다 빠르게 연타해도 한 번만 들어간다
    const [wid2, w2] = freezeMob(room, 'wolf', 1);
    w2.x = p.x; w2.z = p.z - 1.6;
    for (let i = 0; i < 5; i++) a.send('attack', { aim: Math.PI });
    await wait(150);
    assert.equal(room.state.mobs.get(wid2).hp, MOBS.wolf.hp - WEAPONS.longsword.damage, '연타 방지');

    // 무기 칸은 2개: 빈 칸이 있으면 그 칸에 들어간다
    const [, club] = [...room.state.items].find(([, it]) => it.kind === 'club');
    p.x = club.x + 0.5; p.z = club.z;
    a.send('interact');
    assert.ok(await until(() => p.other === 'club'), '몽둥이는 2번 칸에');
    assert.equal(p.weapon, 'longsword', '들고 있던 롱소드는 그대로');

    // 1/2 키로 바꿔 들기
    a.send('slot', { n: 1 });
    assert.ok(await until(() => p.weapon === 'club' && p.other === 'longsword' && p.slot === 1));
    a.send('slot', { n: 0 });
    assert.ok(await until(() => p.weapon === 'longsword' && p.slot === 0));

    // 두 칸이 다 차 있으면 지금 든 무기를 내려놓고 바꾼다
    const [, katana] = [...room.state.items].find(([, it]) => it.kind === 'katana');
    p.x = katana.x + 0.5; p.z = katana.z;
    a.send('interact');
    assert.ok(await until(() => p.weapon === 'katana'));
    assert.equal(p.other, 'club');
    assert.ok(await until(() => [...a.state.items.values()].some(it => it.kind === 'longsword' && Math.hypot(it.x - p.x, it.z - p.z) < 2)), '롱소드가 바닥에 떨어져야 함');
  });
});

test('늑대는 가까이 오면 쫓아와서 문다', async () => {
  const { PLAYER_HP } = await import('@brs/shared');
  await withRoom('미끼', async ({ a, room, p }) => {
    const [wid, w] = [...room.state.mobs].find(([, m]) => m.kind === 'wolf');
    p.x = w.x + 4; p.z = w.z;
    assert.ok(await until(() => room.state.mobs.get(wid).mode === 1), '쫓아오기 시작해야 함');
    assert.ok(await until(() => a.state.players.get(a.sessionId).hp < PLAYER_HP, 4000), '물려서 체력이 줄어야 함');
  });
});

test('투척단검은 하나씩 주워 모이고, 던지면 몹을 맞힌 뒤 바닥에 떨어진다', async () => {
  const { WEAPONS, MOBS } = await import('@brs/shared');
  await withRoom('투척', async ({ a, room, p }) => {
    const daggers = [...room.state.items].filter(([, it]) => it.kind === 'dagger');
    p.weapon = 'katana'; // 다른 칸에 무기가 있어도 단검은 한 칸에 쌓인다
    for (const [, d] of daggers.slice(0, 2)) {
      p.x = d.x + 0.5; p.z = d.z;
      a.send('interact');
      await wait(120);
    }
    assert.equal(p.other, 'dagger');
    assert.equal(p.otherAmmo, 2, '단검 두 개를 주우면 한 칸에 2개');
    a.send('slot', { n: 1 });
    assert.ok(await until(() => p.weapon === 'dagger' && p.ammo === 2));

    const [mid, m] = freezeMob(room, 'raider');
    p.x = 0; p.z = 0;
    m.x = 0; m.z = 6;
    a.send('attack', { aim: 0 });
    assert.ok(await until(() => room.state.mobs.get(mid).hp === MOBS.raider.hp - WEAPONS.dagger.damage), '단검이 맞아야 함');
    assert.equal(p.ammo, 1, '하나 썼으니 1개 남음');
    assert.ok(await until(() => [...room.state.items.values()].some(it => it.kind === 'dagger' && Math.hypot(it.x - m.x, it.z - m.z) < 1.5)), '던진 단검을 다시 주울 수 있어야 함');
    await wait(WEAPONS.dagger.cooldown * 1000 + 50);
    a.send('attack', { aim: Math.PI });
    assert.ok(await until(() => p.weapon === '' && p.ammo === 0), '다 던지면 맨손');
  });
});

test('몹은 쓰러지면 자기 무기를 항상 떨어뜨린다', async () => {
  const { MOBS } = await import('@brs/shared');
  await withRoom('사냥꾼', async ({ room }) => {
    for (const kind of ['raider', 'werewolf', 'mage', 'reaper']) {
      const [mid, m] = freezeMob(room, kind);
      room.mobs.hurt(mid, 9999, {});
      assert.equal(m.mode, 2);
      const drop = [...room.state.items.values()].find(it => it.kind === MOBS[kind].drop && Math.hypot(it.x - m.x, it.z - m.z) < 1.5);
      assert.ok(drop, `${kind} 는 ${MOBS[kind].drop} 를 떨어뜨려야 함`);
    }
  });
});

test('엽총은 5발, 산탄이 몹을 여러 발 맞힌다', async () => {
  await withRoom('사수', async ({ a, room, p }) => {
    const [mid, m] = freezeMob(room, 'reaper');
    room.items.add('shotgun', 0, 0);
    p.x = 0.3; p.z = 0;
    a.send('interact');
    assert.ok(await until(() => p.weapon === 'shotgun' && p.ammo === 5));
    m.x = 0.3; m.z = 2.5;
    const hp0 = m.hp;
    a.send('attack', { aim: 0 });
    assert.ok(await until(() => p.ammo === 4));
    await wait(200);
    assert.ok(hp0 - m.hp > 13 * 2, `가까이서 쏘면 여러 발 맞음 (피해 ${hp0 - m.hp})`);
  });
});

test('방어구는 쓰러질 공격을 한 번 막고 부서진다', async () => {
  const { ARMOR } = await import('@brs/shared');
  await withRoom('기사', async ({ a, room, p }) => {
    const [, helmet] = [...room.state.items].find(([, it]) => it.kind === 'helmet');
    p.x = helmet.x + 0.4; p.z = helmet.z;
    a.send('interact');
    assert.ok(await until(() => p.armor === ARMOR.helmet.bit), '투구를 입어야 함');
    a.send('interact'); // 이미 입은 부위는 또 못 주움 (근처에 없음)

    p.hp = 10;
    room.combat.hurtPlayer(a.sessionId, p, 5);
    assert.equal(p.hp, 5, '쓰러지지 않는 공격은 그냥 맞음');
    assert.equal(p.armor, ARMOR.helmet.bit, '방어구 그대로');
    room.combat.hurtPlayer(a.sessionId, p, 50);
    assert.equal(p.hp, 5, '쓰러질 공격은 막아 줌');
    assert.equal(p.armor, 0, '투구가 부서짐');
    room.combat.hurtPlayer(a.sessionId, p, 50);
    assert.equal(p.hp, 0, '방어구가 없으면 쓰러짐');
  });
});

test('약탈자와 마법사는 멀리서 쏘고, 유령사신은 사슬로 끌어당긴다', async () => {
  const { PLAYER_HP, MOBS } = await import('@brs/shared');
  await withRoom('표적', async ({ room, p }) => {
    for (const kind of ['raider', 'mage']) { // 마법사는 발밑에 불 장판
      const [, m] = [...room.state.mobs].find(([, m]) => m.kind === kind);
      p.hp = PLAYER_HP; p.armor = 0;
      p.x = m.x + 5; p.z = m.z;
      assert.ok(await until(() => room.state.shots.size > 0, 4000), `${kind} 가 탄을 쏴야 함`);
      // 약탈자 탄은 부정확해서 빗나갈 수 있으니 몇 번 쏠 시간을 준다
      assert.ok(await until(() => p.hp < PLAYER_HP, 8000), `${kind} 탄에 맞아야 함`);
      p.x = 0; p.z = 6; await wait(600);
    }
    const [, r] = [...room.state.mobs].find(([, m]) => m.kind === 'reaper');
    p.hp = PLAYER_HP;
    p.x = r.x - 6; p.z = r.z;
    assert.ok(await until(() => Math.hypot(p.x - r.x, p.z - r.z) < MOBS.reaper.chain.pullTo + 1.2, 4000), '사슬에 끌려와야 함');
  });
});

test('화염 완드는 불 장판을 깔고, 장판 안의 몹은 겹쳐도 0.5초마다 한 번씩만 탄다', async () => {
  const { FIRE_ZONES, MOBS } = await import('@brs/shared');
  const fz = FIRE_ZONES.playerFire;
  await withRoom('화염술사', async ({ a, room, p }) => {
    p.weapon = 'wand';
    const [mid, m] = freezeMob(room, 'werewolf');
    p.x = 0; p.z = 0; m.x = 0; m.z = 7;
    a.send('attack', { aim: 0, dist: 7 });
    assert.ok(await until(() => room.state.fires.size === 1, 2000), '불 장판이 생겨야 함');
    const [, f] = [...room.state.fires][0];
    assert.ok(Math.hypot(f.x - m.x, f.z - m.z) < 1.5, '조준한 곳 근처에 떨어져야 함');
    room.fire.add('playerFire', m.x, m.z, a.sessionId); // 겹쳐서 하나 더
    await wait(1600);
    const burned = MOBS.werewolf.hp - m.hp;
    const max = fz.damage * (Math.floor(1.6 / fz.tick) + 2);
    assert.ok(burned >= fz.damage * 2 && burned <= max, `겹쳐도 한 장판만큼 탐 (피해 ${burned})`);
    assert.ok(await until(() => room.state.fires.size === 0, (fz.duration + 1) * 1000), '시간이 지나면 꺼져야 함');
    const hp = m.hp; await wait(700);
    assert.equal(m.hp, hp, '꺼진 뒤에는 피해 없음');
    assert.equal(p.hp, 100, '내 장판에 나는 안 다침');
    void mid;
  });
});
