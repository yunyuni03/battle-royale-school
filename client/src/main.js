import { TICK_DT, zoneRadius } from '@brs/shared';
import { createWorld, createCharacter } from './world.js';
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
const input = createInput(canvas, view);
const camFocus = { x: 0, z: 6 };

// ---------- 접속 ----------
let net = null;
let myChar = null;
const chars = new Map(); // 다른 플레이어 캐릭터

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
      onCount(n) { $('online').textContent = `접속 ${n}명`; },
      onDisconnect() {
        document.body.classList.remove('playing');
        document.exitPointerLock?.();
        $('lobby').style.display = '';
        status.className = 'err'; status.textContent = '서버와 연결이 끊어졌어요. 다시 입장해 주세요.';
        go.disabled = false;
        myChar?.dispose(); myChar = null;
        for (const c of chars.values()) c.dispose();
        chars.clear();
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

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  // 고정 틱(1/30초)마다 입력 전송 + 예측
  if (net?.me.pred) {
    acc += dt;
    let steps = 0;
    while (acc >= TICK_DT && steps < 4) {
      net.sendInput(input.sample(view.yaw));
      acc -= TICK_DT; steps++;
    }
    if (steps === 4) acc = 0;
  }

  let focus = camFocus;
  if (net?.me.pred && myChar) {
    const p = net.myRenderPos(dt);
    const sp = Math.hypot(net.me.pred.vx, net.me.pred.vz);
    myChar.update(p.x, p.z, net.me.pred.facing, sp, dt);
    focus = p;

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
      if (s) c.update(s.x, s.z, s.facing, s.speed, dt);
    }
  }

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
window.__game = { get net() { return net; }, view };
