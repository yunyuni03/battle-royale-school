import { TICK_DT, zoneRadius, PLAYER_HP, RESPAWN_TIME, WEAPONS, weaponOf, findPickup, autoAim } from '@brs/shared';
import { createWorld, createCharacter, createItemView, createWolf, createPopups } from './world.js';
import { createInput } from './input.js';
import { connect } from './net.js';

const $ = id => document.getElementById(id);
const canvas = $('c');
const world = createWorld(canvas);
const { renderer, scene, camera, sun } = world;

// ---------- 시선 (카메라) ----------
const view = {
  yaw: 0, pitch: 0.96, dist: 24,
  look(dx, dy, sens) {
    this.yaw -= dx * sens;
    this.pitch = Math.max(0.45, Math.min(1.35, this.pitch + dy * sens));
  },
  zoom(d) { this.dist = Math.max(10, Math.min(34, this.dist + d)); },
};
const input = createInput(canvas, view, { onInteract: () => net?.self?.hp > 0 && net.interact() });
const camFocus = { x: 0, z: 6 };

// ---------- 접속 ----------
let net = null;
let myChar = null;
const chars = new Map(); // 다른 플레이어 캐릭터
const items = new Map(); // 땅에 떨어진 무기
const wolfViews = new Map();
const popups = createPopups(scene);

const nameInput = $('name');
nameInput.value = localStorage.getItem('brs:name') || '';

$('join').addEventListener('submit', async e => {
  e.preventDefault();
  const go = $('go'), status = $('status');
  go.disabled = true;
  status.className = ''; status.textContent = '서버에 연결하는 중…';
  const name = nameInput.value.trim();
  localStorage.setItem('brs:name', name);
  try {
    net = await connect(name, {
      onSelf(p) {
        myChar = createCharacter(scene, { name: p.name, color: p.color, isMe: true });
        camFocus.x = p.x; camFocus.z = p.z;
      },
      onJoin(id, p) { chars.set(id, createCharacter(scene, { name: p.name, color: p.color, isMe: false })); },
      onLeave(id) { chars.get(id)?.dispose(); chars.delete(id); },
      onItemAdd(id, it) { items.set(id, Object.assign(createItemView(scene, it.kind, it.x, it.z), { x: it.x, z: it.z })); },
      onItemRemove(id) { items.get(id)?.dispose(); items.delete(id); },
      onWolfAdd(id) { wolfViews.set(id, createWolf(scene)); },
      onCount(n) { $('online').textContent = `접속 ${n}명`; },
      onDisconnect() {
        document.body.classList.remove('playing');
        document.exitPointerLock?.();
        $('lobby').style.display = '';
        status.className = 'err'; status.textContent = '서버와 연결이 끊어졌어요. 다시 입장해 주세요.';
        go.disabled = false;
        myChar?.dispose(); myChar = null;
        for (const m of [chars, items, wolfViews]) { for (const v of m.values()) v.dispose(); m.clear(); }
        net = null;
        $('online').textContent = '연결 끊김';
      },
    });
    view.yaw = 0; // 입장하면 정면을 보도록
    $('lobby').style.display = 'none';
    document.body.classList.add('playing');
    nameInput.blur();
  } catch (err) {
    console.error(err);
    status.className = 'err';
    status.textContent = '서버에 연결할 수 없어요. 서버가 켜져 있는지 확인해 주세요.';
    go.disabled = false;
  }
});

// ---------- 루프 ----------
let last = performance.now();
let acc = 0;
let nextSwing = 0;   // 내 공격 쿨다운 (화면에서 먼저 확인)
let lastHp = PLAYER_HP;
let deadAt = 0;
let hurtTimer = 0;
const wolfPos = new Map(); // 이번 프레임에 그린 늑대 위치 (자동 조준용)

function updateHud(me, near) {
  const hp = me.hp;
  $('hpfill').style.width = `${(hp / PLAYER_HP) * 100}%`;
  $('hptext').textContent = hp;
  $('hpbar').classList.toggle('low', hp <= 30);
  $('weapon').textContent = weaponOf(me.weapon).name;
  const label = near ? `${WEAPONS[near.kind].name}${me.weapon ? '로 바꾸기' : ' 줍기'}` : '';
  $('promptname').textContent = label;
  $('prompt').classList.toggle('on', !!near);
  $('grab').classList.toggle('on', !!near);
  $('grab').textContent = label;

  if (hp < lastHp && hp > 0) { $('hurt').classList.add('on'); hurtTimer = 0.12; }
  if (hp <= 0 && lastHp > 0) deadAt = performance.now();
  lastHp = hp;
  $('dead').classList.toggle('on', hp <= 0);
  if (hp <= 0) {
    const left = Math.max(1, Math.ceil(RESPAWN_TIME - (performance.now() - deadAt) / 1000));
    $('deadtime').textContent = `${left}초 뒤 다시 일어나요`;
  }
}

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  // 고정 틱(1/30초)마다 입력 전송 + 예측
  if (net?.me.pred) {
    acc += dt;
    let steps = 0;
    const alive = net.self?.hp > 0;
    while (acc >= TICK_DT && steps < 4) {
      const i = input.sample(view.yaw);
      if (!alive) { i.x = 0; i.z = 0; i.m = 0; } // 쓰러져 있으면 제자리
      net.sendInput(i);
      acc -= TICK_DT; steps++;
    }
    if (steps === 4) acc = 0;
  }

  let focus = camFocus;
  if (net?.me.pred && myChar) {
    const p = net.myRenderPos(dt);
    const sp = Math.hypot(net.me.pred.vx, net.me.pred.vz);
    const self = net.self;
    focus = p;
    if (self) {
      myChar.setWeapon(self.weapon);
      myChar.setDead(self.hp <= 0);
      // 공격: 버튼을 누르고 있으면 쿨다운마다 휘두른다
      if (self.hp > 0 && input.attacking() && now >= nextSwing) {
        const w = weaponOf(self.weapon);
        nextSwing = now + w.cooldown * 1000;
        const aim = autoAim(p, net.me.pred.facing, w, wolfPos.values());
        myChar.swing(aim, self.weapon);
        net.attack(aim);
      }
      const near = self.hp > 0 ? findPickup(p, items)?.[1] : null;
      updateHud(self, near);
    }
    myChar.update(p.x, p.z, net.me.pred.facing, sp, dt);

    const zt = net.zoneTime();
    world.zone.setRadius(zoneRadius(zt));
    $('zone').textContent = `0:${String(Math.ceil(zt)).padStart(2, '0')}`;
    const outside = Math.hypot(p.x, p.z) > zoneRadius(zt);
    $('pos').textContent = outside ? '자기장 밖!' : `${p.x.toFixed(0)}, ${(-p.z).toFixed(0)}`;
    $('pos').style.color = outside ? '#8a5cff' : '';
  } else {
    // 로비에서는 천천히 맵을 둘러본다
    view.yaw += dt * 0.08;
    world.zone.setRadius(zoneRadius(60));
  }

  if (net) {
    for (const [id, o] of net.others) {
      const c = chars.get(id);
      const s = c && net.sampleOther(o);
      if (!s) continue;
      const pl = o.player;
      c.setWeapon(pl.weapon);
      c.setDead(pl.hp <= 0);
      if (c.lastAtk !== pl.atk) {
        if (c.lastAtk >= 0) c.swing(pl.aim, pl.weapon);
        c.lastAtk = pl.atk;
      }
      c.update(s.x, s.z, s.facing, s.speed, dt);
    }
    wolfPos.clear();
    for (const [id, o] of net.wolves) {
      const v = wolfViews.get(id);
      const s = v && net.sampleOther(o);
      if (!s) continue;
      const dmg = v.update(o.player, s, dt);
      if (dmg) popups.spawn(s.x, 2.1, s.z, String(dmg), o.player.hp <= 0 ? '#ffd23a' : '#fff');
      if (o.player.mode !== 2) wolfPos.set(id, s);
    }
  }
  const t = now / 1000;
  for (const it of items.values()) it.update(t);
  popups.update(dt);
  if (hurtTimer > 0 && (hurtTimer -= dt) <= 0) $('hurt').classList.remove('on');

  // 카메라 따라가기
  const k = 1 - Math.exp(-dt * 10);
  camFocus.x += (focus.x - camFocus.x) * k;
  camFocus.z += (focus.z - camFocus.z) * k;
  const { yaw, pitch, dist } = view;
  camera.position.set(
    camFocus.x + Math.sin(yaw) * Math.cos(pitch) * dist,
    Math.sin(pitch) * dist,
    camFocus.z + Math.cos(yaw) * Math.cos(pitch) * dist,
  );
  camera.lookAt(camFocus.x, 1.2, camFocus.z);
  sun.position.set(camFocus.x + 8, 20, camFocus.z + 6);
  sun.target.position.set(camFocus.x, 0, camFocus.z);

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 개발 중 확인용
window.__game = { get net() { return net; }, view, items, wolfViews };
