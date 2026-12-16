import {
  TICK_DT, zoneRadius, PLAYER_HP, RESPAWN_TIME, MOB_MODE, ARMOR, ARMOR_KINDS, isArmor, weaponOf, findPickup, autoTarget,
} from '@brs/shared';
import { createWorld, createCharacter, createPopups } from './world.js';
import { createItemView } from './models/weapons.js';
import { createMobView } from './mobView.js';
import { createShots } from './shots.js';
import { createFireViews } from './fireZones.js';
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
const input = createInput(canvas, view, {
  onInteract: () => net?.self?.hp > 0 && net.interact(),
  onSlot: n => net?.self?.hp > 0 && net.selectSlot(n),
});
const camFocus = { x: 0, z: 6 };

// ---------- 접속 ----------
let net = null;
let myChar = null;
const chars = new Map(); // 다른 플레이어 캐릭터
const items = new Map(); // 땅에 떨어진 무기와 방어구
const mobViews = new Map();
const shots = createShots(scene);
const fires = createFireViews(scene);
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
      onItemAdd(id, it) { items.set(id, Object.assign(createItemView(scene, it.kind, it.x, it.z), { x: it.x, z: it.z, ammo: it.ammo })); },
      onItemRemove(id) { items.get(id)?.dispose(); items.delete(id); },
      onMobAdd(id, mob) { mobViews.set(id, createMobView(scene, mob.kind)); },
      onShotAdd(id, shot) { shots.add(id, shot); },
      onShotRemove(id) { shots.remove(id); },
      onFireAdd(id, f) { fires.add(id, f); },
      onFireRemove(id) { fires.remove(id); },
      onCount(n) { $('online').textContent = `접속 ${n}명`; },
      onDisconnect() {
        document.body.classList.remove('playing');
        document.exitPointerLock?.();
        $('lobby').style.display = '';
        status.className = 'err'; status.textContent = '서버와 연결이 끊어졌어요. 다시 입장해 주세요.';
        go.disabled = false;
        myChar?.dispose(); myChar = null;
        for (const m of [chars, items, mobViews]) { for (const v of m.values()) v.dispose(); m.clear(); }
        shots.clear(); fires.clear();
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
let lastArmor = 0;
const mobPos = new Map(); // 이번 프레임에 그린 몹 위치 (자동 조준용)

/** 줍기 버튼에 쓸 말 */
function pickupLabel(item, me) {
  if (isArmor(item.kind)) return `${ARMOR[item.kind].name} 입기`;
  const name = weaponOf(item.kind).name;
  const stacks = weaponOf(item.kind).maxAmmo && (item.kind === me.weapon || item.kind === me.other);
  if (stacks) return `${name} 줍기 (+${Math.max(1, item.ammo)})`;
  const full = me.weapon && me.other; // 두 칸이 다 차 있으면 지금 든 무기와 바꾼다
  return full ? `${name}${withRo(name)} 바꾸기` : `${name} 줍기`;
}

/** 받침에 따라 '로' / '으로' (받침 ㄹ 은 '로') */
function withRo(word) {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  if (c < 0 || c > 11171) return '로';
  const jong = c % 28;
  return jong === 0 || jong === 8 ? '로' : '으로';
}

function updateHud(me, near) {
  const hp = me.hp;
  $('hpfill').style.width = `${(hp / PLAYER_HP) * 100}%`;
  $('hptext').textContent = hp;
  $('hpbar').classList.toggle('low', hp <= 30);
  // 무기 칸 2개: 지금 든 칸은 진하게
  const slotKinds = me.slot === 0 ? [[me.weapon, me.ammo], [me.other, me.otherAmmo]] : [[me.other, me.otherAmmo], [me.weapon, me.ammo]];
  slotKinds.forEach(([kind, ammo], i) => {
    const sw = weaponOf(kind);
    const text = kind ? (sw.ammo ? `${sw.name} ×${ammo}` : sw.name) : '비어 있음';
    const el = $(`slot${i}`);
    const html = `<b>${i + 1}</b>${text}`;
    if (el.innerHTML !== html) el.innerHTML = html;
    el.classList.toggle('on', i === me.slot);
    $(`slotbtn${i}`).classList.toggle('on', i === me.slot);
  });
  $('armor').innerHTML = ARMOR_KINDS.map(k => `<i class="${me.armor & ARMOR[k].bit ? 'on' : ''}">${ARMOR[k].name}</i>`).join('');
  const label = near ? pickupLabel(near, me) : '';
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
    // 틱 사이를 이어 그려서 모니터 주사율(60/144Hz...)대로 부드럽게 움직인다
    const p = net.myRenderPos(dt, acc / TICK_DT);
    const self = net.self;
    focus = p;
    if (self) {
      myChar.setWeapon(self.weapon);
      myChar.setDead(self.hp <= 0);
      myChar.setArmor(self.armor);
      if (self.armor < lastArmor) popups.spawn(p.x, 2.6, p.z, '방어!', '#8fb4d9'); // 방어구가 쓰러질 공격을 막음
      lastArmor = self.armor;
      // 공격: 버튼을 누르고 있으면 쿨다운마다 휘두른다
      if (self.hp > 0 && input.attacking() && now >= nextSwing) {
        const w = weaponOf(self.weapon);
        nextSwing = now + w.cooldown * 1000;
        const target = autoTarget(p, w, mobPos.values());
        const aim = target ? Math.atan2(target.x - p.x, target.z - p.z) : p.facing;
        const dist = target ? Math.hypot(target.x - p.x, target.z - p.z) : 0; // 불덩이는 대상 자리에 떨어짐
        myChar.swing(aim, self.weapon);
        net.attack(aim, dist);
      }
      const near = self.hp > 0 ? findPickup({ x: p.x, z: p.z, armor: self.armor }, items)?.[1] : null;
      updateHud(self, near);
    }
    myChar.update(p.x, p.z, p.facing, p.speed, dt);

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
      c.setArmor(pl.armor);
      if (c.lastAtk !== pl.atk) {
        if (c.lastAtk >= 0) c.swing(pl.aim, pl.weapon);
        c.lastAtk = pl.atk;
      }
      c.update(s.x, s.z, s.facing, s.speed, dt);
    }
    mobPos.clear();
    for (const [id, o] of net.mobs) {
      const v = mobViews.get(id);
      const s = v && net.sampleOther(o);
      if (!s) continue;
      const dmg = v.update(o.player, s, dt, now / 1000);
      if (dmg) popups.spawn(s.x, 2.1, s.z, String(dmg), o.player.hp <= 0 ? '#ffd23a' : '#fff');
      if (o.player.mode !== MOB_MODE.DEAD) mobPos.set(id, s);
    }
  }
  const t = now / 1000;
  for (const it of items.values()) it.update(t);
  if (net) shots.update(net.serverNow(), dt);
  fires.update(net ? net.serverNow() : 0, t);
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
window.__game = { get net() { return net; }, view, items, mobViews, shots };
