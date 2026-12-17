// 게임 계산(src/game)을 화면 없이 돌려서 규칙이 맞는지 확인한다. 실행: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame as createLevelGame, PLAYER_ID } from '../src/game/game.js';
import { FREE_PLAY, TUTORIAL, loadLevel } from '../src/levels/index.js';
import {
  TICK_DT, SOLIDS, MAP, RADIUS, PLAYER_HP, WEAPONS, MOBS, WEAPON_SPAWNS, ARMOR_SPAWNS, ARMOR, FIRE_ZONES,
  MOB_MODE, stepPlayer,
} from '../src/rules/index.js';

// 대부분의 테스트는 모든 몹이 있는 자유 모드에서 확인한다
const createGame = (on) => createLevelGame(on, { level: FREE_PLAY });

const STAND = { x: 0, z: 0, m: 0, r: false };

/** 게임을 sec 초 진행한다. until 이 주어지면 참이 되는 순간 멈추고 true 를 돌려준다 */
function run(g, sec, { input = STAND, until } = {}) {
  const n = Math.ceil(sec / TICK_DT);
  for (let i = 0; i < n; i++) {
    g.tick(input);
    if (until?.()) return true;
  }
  return until ? false : true;
}

/** 몹 하나를 골라 가만히 세워 둔다 */
function freezeMob(g, kind, i = 0) {
  const [id, m] = [...g.state.mobs].filter(([, m]) => m.kind === kind)[i];
  g.internals.mobs.ai(id).stunUntil = 1e9;
  return [id, m];
}

/** 몹들이 끼어들지 않게 모두 멈춘다 */
function freezeAll(g) {
  for (const id of g.state.mobs.keys()) g.internals.mobs.ai(id).stunUntil = 1e9;
}

test('혼자 시작하면 내 캐릭터, 무기, 방어구, 몹이 맵에 놓인다', () => {
  const added = [];
  const g = createGame({ onItemAdd: id => added.push(id) });
  assert.equal(g.state.players.size, 1);
  assert.equal(g.player.hp, PLAYER_HP);
  assert.equal(g.state.items.size, WEAPON_SPAWNS.length + ARMOR_SPAWNS.length);
  assert.equal(added.length, g.state.items.size, '화면에 아이템이 생겼다고 알려야 함');
  assert.ok(g.state.mobs.size > 0);
});

test('입력대로 움직이고, 이상한 입력도 달리기 속도를 넘지 못한다', () => {
  const g = createGame();
  freezeAll(g);
  const z0 = g.player.z;
  run(g, 1, { input: { x: 0, z: -1, m: 1, r: false } });
  const moved = z0 - g.player.z;
  assert.ok(moved > 3 && moved < 7, `약 5칸 정도 움직여야 함 (실제 ${moved.toFixed(2)})`);
  const z1 = g.player.z;
  run(g, 10 * TICK_DT, { input: { x: 0, z: -999, m: 999, r: true } });
  assert.ok(z1 - g.player.z <= 10 * (10 / 30) + 0.01, '달리기 속도를 넘으면 안 됨');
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

test('무기를 줍고 늑대를 물리친다, 무기 칸 2개', () => {
  const g = createGame();
  const p = g.player;
  freezeAll(g);

  // 롱소드 옆으로 옮긴 뒤 줍기
  const [swordId, sword] = [...g.state.items].find(([, it]) => it.kind === 'longsword');
  p.x = sword.x + 0.8; p.z = sword.z;
  g.interact();
  assert.equal(p.weapon, 'longsword', '롱소드를 들어야 함');
  assert.ok(!g.state.items.has(swordId), '주운 무기는 땅에서 사라져야 함');

  // 늑대 하나를 바로 앞에 두고 공격
  const [, w] = freezeMob(g, 'wolf', 0);
  w.x = p.x; w.z = p.z + 1.6;
  const itemsBefore = g.state.items.size;
  const hits = Math.ceil(MOBS.wolf.hp / WEAPONS.longsword.damage);
  for (let i = 0; i < hits; i++) {
    g.attack(0); // +z 방향
    run(g, WEAPONS.longsword.cooldown + 0.05);
  }
  assert.equal(w.mode, 2, '늑대가 쓰러져야 함');
  assert.equal(g.state.items.size, itemsBefore, '늑대는 아무것도 떨어뜨리지 않음');

  // 쿨다운보다 빠르게 연타해도 한 번만 들어간다
  const [, w2] = freezeMob(g, 'wolf', 1);
  w2.x = p.x; w2.z = p.z - 1.6;
  for (let i = 0; i < 5; i++) g.attack(Math.PI);
  assert.equal(w2.hp, MOBS.wolf.hp - WEAPONS.longsword.damage, '연타 방지');

  // 빈 칸이 있으면 그 칸에 들어간다
  const [, club] = [...g.state.items].find(([, it]) => it.kind === 'club');
  p.x = club.x + 0.5; p.z = club.z;
  g.interact();
  assert.equal(p.other, 'club', '몽둥이는 2번 칸에');
  assert.equal(p.weapon, 'longsword', '들고 있던 롱소드는 그대로');

  // 1/2 키로 바꿔 들기
  g.selectSlot(1);
  assert.ok(p.weapon === 'club' && p.other === 'longsword' && p.slot === 1);
  g.selectSlot(0);
  assert.ok(p.weapon === 'longsword' && p.slot === 0);

  // 두 칸이 다 차 있으면 지금 든 무기를 내려놓고 바꾼다
  const [, katana] = [...g.state.items].find(([, it]) => it.kind === 'katana');
  p.x = katana.x + 0.5; p.z = katana.z;
  g.interact();
  assert.equal(p.weapon, 'katana');
  assert.equal(p.other, 'club');
  assert.ok([...g.state.items.values()].some(it => it.kind === 'longsword' && Math.hypot(it.x - p.x, it.z - p.z) < 2), '롱소드가 바닥에 떨어져야 함');
});

test('늑대는 가까이 오면 쫓아와서 문다', () => {
  const g = createGame();
  const p = g.player;
  const [, w] = [...g.state.mobs].find(([, m]) => m.kind === 'wolf');
  p.x = w.x + 4; p.z = w.z;
  assert.ok(run(g, 3, { until: () => w.mode === 1 }), '쫓아오기 시작해야 함');
  assert.ok(run(g, 4, { until: () => p.hp < PLAYER_HP }), '물려서 체력이 줄어야 함');
});

test('투척단검은 하나씩 주워 모이고, 던지면 몹을 맞힌 뒤 바닥에 떨어진다', () => {
  const g = createGame();
  const p = g.player;
  freezeAll(g);
  const daggers = [...g.state.items].filter(([, it]) => it.kind === 'dagger');
  p.weapon = 'katana'; // 다른 칸에 무기가 있어도 단검은 한 칸에 쌓인다
  for (const [, d] of daggers.slice(0, 2)) {
    p.x = d.x + 0.5; p.z = d.z;
    g.interact();
  }
  assert.equal(p.other, 'dagger');
  assert.equal(p.otherAmmo, 2, '단검 두 개를 주우면 한 칸에 2개');
  g.selectSlot(1);
  assert.ok(p.weapon === 'dagger' && p.ammo === 2);

  const [, m] = freezeMob(g, 'raider');
  p.x = 0; p.z = 0; m.x = 0; m.z = 6;
  g.attack(0);
  assert.ok(run(g, 2, { until: () => m.hp === MOBS.raider.hp - WEAPONS.dagger.damage }), '단검이 맞아야 함');
  assert.equal(p.ammo, 1, '하나 썼으니 1개 남음');
  assert.ok([...g.state.items.values()].some(it => it.kind === 'dagger' && Math.hypot(it.x - m.x, it.z - m.z) < 1.5), '던진 단검을 다시 주울 수 있어야 함');
  run(g, WEAPONS.dagger.cooldown + 0.05);
  g.attack(Math.PI);
  assert.ok(p.weapon === '' && p.ammo === 0, '다 던지면 맨손');
});

test('몹은 쓰러지면 자기 무기를 항상 떨어뜨리고, 안 주우면 사라진다', () => {
  const g = createGame();
  for (const kind of ['raider', 'werewolf', 'mage', 'reaper']) {
    const [mid, m] = freezeMob(g, kind);
    g.internals.mobs.hurt(mid, 9999, {});
    assert.equal(m.mode, 2);
    const drop = [...g.state.items.values()].find(it => it.kind === MOBS[kind].drop && Math.hypot(it.x - m.x, it.z - m.z) < 1.5);
    assert.ok(drop, `${kind} 는 ${MOBS[kind].drop} 를 떨어뜨려야 함`);
  }
  const drops = () => [...g.state.items.values()].filter(it => WEAPONS[it.kind]?.tier === 'mob').length;
  assert.equal(drops(), 4);
  run(g, g.internals.items.DROP_LIFETIME + 1);
  assert.equal(drops(), 0, '오래 두면 사라짐');
});

test('엽총은 5발, 산탄이 몹을 여러 발 맞힌다', () => {
  const g = createGame();
  const p = g.player;
  freezeAll(g);
  const [, m] = freezeMob(g, 'reaper');
  g.internals.items.add('shotgun', 0, 0);
  p.x = 0.3; p.z = 0;
  g.interact();
  assert.ok(p.weapon === 'shotgun' && p.ammo === 5);
  m.x = 0.3; m.z = 2.5;
  const hp0 = m.hp;
  g.attack(0);
  assert.equal(p.ammo, 4);
  run(g, 0.2);
  assert.ok(hp0 - m.hp > 13 * 2, `가까이서 쏘면 여러 발 맞음 (피해 ${hp0 - m.hp})`);
});

test('방어구는 쓰러질 공격을 한 번 막고 부서진다', () => {
  const g = createGame();
  const p = g.player;
  const { combat } = g.internals;
  const [, helmet] = [...g.state.items].find(([, it]) => it.kind === 'helmet');
  p.x = helmet.x + 0.4; p.z = helmet.z;
  g.interact();
  assert.equal(p.armor, ARMOR.helmet.bit, '투구를 입어야 함');

  p.hp = 10;
  combat.hurtPlayer(PLAYER_ID, p, 5);
  assert.equal(p.hp, 5, '쓰러지지 않는 공격은 그냥 맞음');
  assert.equal(p.armor, ARMOR.helmet.bit, '방어구 그대로');
  combat.hurtPlayer(PLAYER_ID, p, 50);
  assert.equal(p.hp, 5, '쓰러질 공격은 막아 줌');
  assert.equal(p.armor, 0, '투구가 부서짐');
  combat.hurtPlayer(PLAYER_ID, p, 50);
  assert.equal(p.hp, 0, '방어구가 없으면 쓰러짐');
});

test('쓰러지면 무기를 떨어뜨리고 3초 뒤 다시 일어난다', () => {
  const g = createGame();
  const p = g.player;
  freezeAll(g);
  p.weapon = 'katana';
  g.internals.combat.hurtPlayer(PLAYER_ID, p, 999);
  assert.equal(p.hp, 0);
  assert.equal(p.weapon, '');
  assert.ok([...g.state.items.values()].some(it => it.kind === 'katana' && Math.hypot(it.x - p.x, it.z - p.z) < 1));
  assert.ok(run(g, 3.5, { until: () => p.hp === PLAYER_HP }), '다시 일어나야 함');
});

test('약탈자와 마법사는 멀리서 쏘고, 유령사신은 사슬로 끌어당긴다', () => {
  const g = createGame();
  const p = g.player;
  for (const kind of ['raider', 'mage']) { // 마법사는 발밑에 불 장판
    const [, m] = [...g.state.mobs].find(([, m]) => m.kind === kind);
    p.hp = PLAYER_HP; p.armor = 0;
    p.x = m.x + 5; p.z = m.z;
    assert.ok(run(g, 4, { until: () => g.state.shots.size > 0 }), `${kind} 가 탄을 쏴야 함`);
    // 약탈자 탄은 부정확해서 빗나갈 수 있으니 몇 번 쏠 시간을 준다
    assert.ok(run(g, 8, { until: () => p.hp < PLAYER_HP }), `${kind} 탄에 맞아야 함`);
    p.x = 0; p.z = 6; run(g, 0.6);
  }
  const [, r] = [...g.state.mobs].find(([, m]) => m.kind === 'reaper');
  p.hp = PLAYER_HP;
  p.x = r.x - 6; p.z = r.z;
  assert.ok(run(g, 4, { until: () => Math.hypot(p.x - r.x, p.z - r.z) < MOBS.reaper.chain.pullTo + 1.2 }), '사슬에 끌려와야 함');
});

test('화염 완드는 불 장판을 깔고, 장판 안의 몹은 겹쳐도 0.5초마다 한 번씩만 탄다', () => {
  const fz = FIRE_ZONES.playerFire;
  const g = createGame();
  const p = g.player;
  freezeAll(g);
  p.weapon = 'wand';
  const [, m] = freezeMob(g, 'werewolf');
  p.x = 0; p.z = 0; m.x = 0; m.z = 7;
  g.attack(0, 7);
  assert.ok(run(g, 2, { until: () => g.state.fires.size === 1 }), '불 장판이 생겨야 함');
  const [, f] = [...g.state.fires][0];
  assert.ok(Math.hypot(f.x - m.x, f.z - m.z) < 1.5, '조준한 곳 근처에 떨어져야 함');
  g.internals.fire.add('playerFire', m.x, m.z, PLAYER_ID); // 겹쳐서 하나 더
  run(g, 1.6);
  const burned = MOBS.werewolf.hp - m.hp;
  const max = fz.damage * (Math.floor(1.6 / fz.tick) + 2);
  assert.ok(burned >= fz.damage * 2 && burned <= max, `겹쳐도 한 장판만큼 탐 (피해 ${burned})`);
  assert.ok(run(g, fz.duration + 1, { until: () => g.state.fires.size === 0 }), '시간이 지나면 꺼져야 함');
  const hp = m.hp; run(g, 0.7);
  assert.equal(m.hp, hp, '꺼진 뒤에는 피해 없음');
  assert.equal(p.hp, PLAYER_HP, '내 장판에 나는 안 다침');
});

// ---------- 미션 (1단계) ----------

test('레벨 파일의 [가로, 세로] 좌표는 화면 위치 표시와 같다 (세로 = -z)', () => {
  const lv = loadLevel({ bosses: [[5, 10]], mobs: [['wolf', -3, -7]] });
  assert.deepEqual(lv.bosses[0], { kind: 'boss', x: 5, z: -10 });
  assert.deepEqual(lv.mobs[0], { kind: 'wolf', x: -3, z: 7 });
});

test('1단계: 보스 2마리와 호위 늑대가 놓이고, 바닥 무기도 그대로 있다', () => {
  const g = createLevelGame({}, { level: TUTORIAL });
  const kinds = [...g.state.mobs.values()].map(m => m.kind);
  assert.equal(kinds.filter(k => k === 'boss').length, 2);
  assert.ok(kinds.every(k => k === 'boss' || k === 'wolf'), '튜토리얼은 늑대만');
  assert.equal(g.mission.total, 2);
  assert.equal(g.state.items.size, WEAPON_SPAWNS.length + ARMOR_SPAWNS.length);
});

test('보스는 맞아도 움직이지 않고, 다시 나타나지 않으며, 다 쓰러뜨리면 미션 클리어', () => {
  const g = createLevelGame({}, { level: loadLevel({ bosses: [[0, -20], [10, -20]], mobs: [] }) });
  const bosses = [...g.state.mobs].filter(([, m]) => m.kind === 'boss');
  const [id, boss] = bosses[0];
  const x0 = boss.x, z0 = boss.z;
  g.internals.mobs.hurt(id, 10, { from: { x: x0 - 1, z: z0 }, by: PLAYER_ID, knockback: 3 });
  run(g, 2);
  assert.equal(boss.x, x0); assert.equal(boss.z, z0);
  assert.equal(g.mission.killed, 0);

  g.internals.mobs.hurt(id, 9999, { by: PLAYER_ID });
  assert.equal(g.mission.killed, 1);
  assert.equal(g.mission.cleared, false);
  run(g, 120);
  assert.equal(boss.mode, MOB_MODE.DEAD, '보스는 다시 나타나지 않음');

  g.internals.mobs.hurt(bosses[1][0], 9999, { by: PLAYER_ID });
  assert.equal(g.mission.cleared, true);
});

test('보스 몸을 뚫고 지나갈 수 없다', () => {
  const g = createLevelGame({}, { level: loadLevel({ bosses: [[0, -14]], mobs: [] }) });
  const boss = [...g.state.mobs.values()][0];
  g.player.x = boss.x; g.player.z = boss.z + 3;
  run(g, 2, { input: { x: 0, z: -1, m: 1, r: false } });
  assert.ok(Math.hypot(g.player.x - boss.x, g.player.z - boss.z) >= MOBS.boss.radius + RADIUS - 0.05);
});
