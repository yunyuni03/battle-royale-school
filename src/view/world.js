// 렌더러, 맵, 캐릭터 모양 (프로토타입과 같은 모습). 무기/몹 모양은 models/ 폴더에 있다
import * as THREE from 'three';
import {
  MAP, SCHOOL, TRACK, COURT, HOOPS, TREES, CRATES, LOW_WALLS, SHIRT_COLORS, WALK, weaponOf,
} from '../rules/index.js';
import { box, disposeTree, easeOut, mat } from './models/parts.js';
import { createWeaponMesh, createWornArmor } from './models/weapons.js';

// 예전 three.js(r128)와 같은 밝기로 맞추기
const L = Math.PI;

export function createWorld(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x7fc4e8);
  scene.fog = new THREE.Fog(0x7fc4e8, 40, 75);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x88a070, 0.55 * L));
  const sun = new THREE.DirectionalLight(0xffffff, 0.6 * L);
  sun.position.set(8, 20, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 60 });
  sun.shadow.bias = -0.0005;
  scene.add(sun, sun.target);

  buildMap(scene);
  const zone = buildZone(scene);

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = w < h ? 55 : 40; // 세로 화면은 시야를 넓게
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  return { renderer, scene, camera, sun, zone };
}

function buildMap(scene) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(MAP * 2, MAP * 2), mat(0x9ccf6a));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const grid = new THREE.GridHelper(MAP * 2, 40, 0x7fae52, 0x7fae52);
  grid.position.y = 0.01; scene.add(grid);

  const track = new THREE.Mesh(new THREE.RingGeometry(TRACK.inner, TRACK.outer, 48), mat(0xd9a26a));
  track.rotation.x = -Math.PI / 2; track.position.set(TRACK.x, 0.02, TRACK.z); track.receiveShadow = true; scene.add(track);

  for (const [x, z, w, d] of [[0, -MAP, MAP * 2, 1], [0, MAP, MAP * 2, 1], [-MAP, 0, 1, MAP * 2], [MAP, 0, 1, MAP * 2]]) {
    const wall = box(w, 1.6, d, 0xe8e2d4); wall.position.set(x, 0.8, z); scene.add(wall);
  }

  // 학교 건물
  const school = new THREE.Group();
  const body = box(SCHOOL.w, 7, SCHOOL.d, 0xf2e6d0); body.position.y = 3.5; school.add(body);
  const roof = box(SCHOOL.w + 1, 0.6, SCHOOL.d + 1, 0xc0504a); roof.position.y = 7.3; school.add(roof);
  for (let i = 0; i < 6; i++) for (let f = 0; f < 2; f++) {
    const win = box(2, 1.4, 0.2, 0x5aa9d6); win.position.set(-8.5 + i * 3.4, 2.2 + f * 2.8, 4.05); school.add(win);
  }
  const door = box(3, 3, 0.3, 0x6b4a33); door.position.set(0, 1.5, 4.1); school.add(door);
  const clock = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.3, 24), mat(0xffffff));
  clock.rotation.x = Math.PI / 2; clock.position.set(0, 5.6, 4.15); school.add(clock);
  school.position.set(SCHOOL.x, 0, SCHOOL.z); scene.add(school);

  for (const { x, z, s } of TREES) {
    const g = new THREE.Group();
    const trunk = box(0.6 * s, 1.6 * s, 0.6 * s, 0x8a5a3b); trunk.position.y = 0.8 * s; g.add(trunk);
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6 * s, 0), mat(0x4f9a4a));
    leaf.position.y = 2.6 * s; leaf.castShadow = true; g.add(leaf);
    g.position.set(x, 0, z); scene.add(g);
  }

  const crateCol = [0xe0a84b, 0x6fa8dc, 0xe8463a];
  for (const { x, z, s, color } of CRATES) {
    const c = box(s, s, s, crateCol[color]); c.position.set(x, s / 2, z); scene.add(c);
  }
  for (const { x, z, w, d } of LOW_WALLS) {
    const m = box(w, 1.3, d, 0xb7b0a2); m.position.set(x, 0.65, z); scene.add(m);
  }

  const court = new THREE.Mesh(new THREE.PlaneGeometry(COURT.w, COURT.d), mat(0x5c8fb8));
  court.rotation.x = -Math.PI / 2; court.position.set(COURT.x, 0.02, COURT.z); court.receiveShadow = true; scene.add(court);
  for (const { x, z, dir } of HOOPS) {
    const g = new THREE.Group();
    const pole = box(0.3, 4, 0.3, 0x555555); pole.position.y = 2; g.add(pole);
    const board = box(2, 1.3, 0.15, 0xffffff); board.position.set(0, 3.8, 0.4 * dir); g.add(board);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.06, 6, 16), mat(0xff7a1a));
    ring.rotation.x = Math.PI / 2; ring.position.set(0, 3.3, 0.9 * dir); g.add(ring);
    g.position.set(x, 0, z); scene.add(g);
  }
}

function buildZone(scene) {
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 12, 64, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x8a5cff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
  );
  wall.position.y = 6; scene.add(wall);
  const edge = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 96), new THREE.MeshBasicMaterial({ color: 0x8a5cff }));
  edge.rotation.x = -Math.PI / 2; edge.position.y = 0.04; scene.add(edge);
  return {
    setRadius(r) { wall.scale.set(r, 1, r); edge.scale.set(r, r, 1); },
  };
}

// ---------- 캐릭터 ----------
function nameTag(text, isMe) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.font = '700 30px "Noto Sans KR", sans-serif';
  const w = Math.min(248, g.measureText(text).width + 28);
  g.fillStyle = isMe ? 'rgba(232,70,58,.92)' : 'rgba(29,43,54,.78)';
  g.beginPath(); g.roundRect((256 - w) / 2, 8, w, 48, 24); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 33, 230);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(3, 0.75, 1);
  s.position.y = 3.1;
  s.renderOrder = 10;
  return s;
}

export function createCharacter(scene, { name, color, isMe }) {
  const shirt = SHIRT_COLORS[color % SHIRT_COLORS.length];
  const root = new THREE.Group();
  const body = new THREE.Group();
  const legL = box(0.32, 0.7, 0.32, 0x2b3a55), legR = legL.clone();
  legL.position.set(-0.2, 0.35, 0); legR.position.set(0.2, 0.35, 0);
  const torso = box(0.9, 0.9, 0.55, shirt); torso.position.y = 1.15;
  const tie = box(0.14, 0.45, 0.05, 0xe8463a); tie.position.set(0, 1.3, 0.3);
  const head = box(0.75, 0.75, 0.75, 0xffd7b0); head.position.y = 2;
  const hair = box(0.8, 0.28, 0.8, 0x2a2018); hair.position.y = 2.42;
  const eyeL = box(0.1, 0.12, 0.05, 0x1d2b36), eyeR = eyeL.clone();
  eyeL.position.set(-0.16, 2.05, 0.38); eyeR.position.set(0.16, 2.05, 0.38);
  const armL = box(0.25, 0.8, 0.25, shirt);
  armL.position.set(-0.6, 1.15, 0);
  // 오른팔은 어깨를 축으로 돌아가야 무기를 휘두를 수 있다
  const armR = new THREE.Group();
  armR.rotation.order = 'YXZ';
  armR.position.set(0.6, 1.55, 0);
  const armRMesh = box(0.25, 0.8, 0.25, shirt); armRMesh.position.y = -0.4; armR.add(armRMesh);
  const hand = new THREE.Group(); hand.position.set(0, -0.78, 0.04); armR.add(hand);
  const bag = box(0.7, 0.75, 0.3, 0xe0a84b); bag.position.set(0, 1.2, -0.42);
  const upper = [torso, tie, head, hair, eyeL, eyeR, armL, armR, bag];
  for (const m of upper) m.userData.y0 = m.position.y;
  body.add(legL, legR, ...upper);
  root.add(body);

  // 발 아래 링: 내 캐릭터는 흰색, 다른 사람은 옷 색
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 0.75, 32),
    new THREE.MeshBasicMaterial({ color: isMe ? 0xffffff : shirt, transparent: true, opacity: 0.7 }),
  );
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03;
  root.add(ring);
  const tag = nameTag(name, isMe);
  root.add(tag);
  scene.add(root);

  // 공격 범위를 보여주는 부채꼴 (휘두를 때 잠깐)
  const slashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const slash = new THREE.Mesh(new THREE.BufferGeometry(), slashMat);
  slash.position.y = 0.06; slash.visible = false;
  root.add(slash);

  // 입은 방어구 (부위별로 몸에 붙임)
  const armor = createWornArmor({ head, torso, legL, legR });

  let walkT = 0;
  let weaponKind = null, held = null, ranged = false;
  let swingT = 1, swingDur = 0.3, swingAim = 0;
  let dead = false, deadT = 0;
  return {
    root,
    lastAtk: -1,
    get weapon() { return weaponKind; },
    /** 들고 있는 무기 바꾸기 ('' = 맨손) */
    setWeapon(kind) {
      if (kind === weaponKind) return;
      weaponKind = kind;
      if (held) { hand.remove(held); disposeTree(held); held = null; }
      if (kind) { held = createWeaponMesh(kind); held.rotation.x = Math.PI / 2; hand.add(held); }
    },
    /** 무기 휘두르기: aim 방향으로, 무기 사거리만큼 부채꼴 표시 */
    swing(aim, kind) {
      const w = weaponOf(kind);
      swingT = 0; swingAim = aim; swingDur = Math.min(0.32, w.cooldown * 0.8);
      ranged = !!w.shot;
      if (ranged) { swingDur = 0.22; slash.visible = false; return; } // 던지기/쏘기는 부채꼴 없이
      const arc = w.arc * Math.PI / 180;
      slash.geometry.dispose();
      slash.geometry = new THREE.RingGeometry(0.7, w.range, 24, 1, -Math.PI / 2 - arc / 2, arc);
      slash.geometry.rotateX(-Math.PI / 2);
      slash.rotation.y = aim;
      slash.visible = true;
    },
    /** 입은 방어구 부위 표시 (ARMOR bit 를 더한 값) */
    setArmor(mask) { armor.set(mask); },
    setDead(v) { if (v !== dead) { dead = v; deadT = 0; } },
    /** 위치, 바라보는 방향, 속도로 모습 갱신 */
    update(x, z, facing, speed, dt) {
      root.position.set(x, 0, z);
      if (dead) speed = 0;
      walkT += dt * speed * 1.6;
      const k = Math.min(1, speed / WALK);
      const sw = Math.sin(walkT) * k * 0.7;
      legL.rotation.x = sw; legR.rotation.x = -sw;
      armL.rotation.x = -sw;
      const bob = Math.abs(Math.sin(walkT)) * k * 0.08;
      for (const m of upper) m.position.y = m.userData.y0 + bob;

      // 휘두르기: 들어올림 → 크게 가로로 베기 → 제자리
      let face = facing;
      if (swingT < 1) {
        swingT = Math.min(1, swingT + dt / swingDur);
        const t = swingT;
        face = swingAim;
        let yaw, pitch, ext;
        if (ranged) { yaw = 0; pitch = -1.55 + Math.sin(t * Math.PI) * 0.5; ext = 0; } // 앞으로 내밀었다 반동
        else if (t < 0.25) { const u = t / 0.25; yaw = 1.4 * u; pitch = -0.6 - 0.9 * u; ext = u; }
        else if (t < 0.7) { const u = easeOut((t - 0.25) / 0.45); yaw = 1.4 - 3.0 * u; pitch = -1.5; ext = 1; }
        else { const u = (t - 0.7) / 0.3; yaw = -1.6 * (1 - u); pitch = -1.5 * (1 - u) + sw * u; ext = 1 - u; }
        armR.rotation.set(pitch, yaw, 0);
        if (held) held.rotation.x = Math.PI / 2 + ext * Math.PI / 2;
        if (!ranged) slashMat.opacity = t < 0.25 ? 0 : 0.45 * (1 - (t - 0.25) / 0.75);
        if (t >= 1) slash.visible = false;
      } else {
        armR.rotation.set(held ? -0.35 + sw * 0.5 : sw, 0, 0);
        if (held) held.rotation.x = Math.PI / 2;
      }
      body.rotation.y = face;

      // 쓰러짐
      deadT += dt;
      const fall = dead ? Math.min(1, deadT / 0.35) : 0;
      body.rotation.x = -fall * Math.PI / 2;
      body.position.y = fall * 0.25;
      ring.visible = !dead;
    },
    dispose() {
      scene.remove(root);
      root.traverse(o => o.geometry?.dispose());
      tag.material.map.dispose(); tag.material.dispose();
      ring.material.dispose(); slashMat.dispose(); armor.dispose();
    },
  };
}


// ---------- 떠오르는 피해 숫자 ----------
export function createPopups(scene) {
  const list = [];
  return {
    spawn(x, y, z, text, color = '#fff') {
      const c = document.createElement('canvas'); c.width = 128; c.height = 64;
      const g = c.getContext('2d');
      g.font = '400 44px "Black Han Sans", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 8; g.strokeStyle = 'rgba(29,43,54,.9)'; g.strokeText(text, 64, 34);
      g.fillStyle = color; g.fillText(text, 64, 34);
      const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
      s.scale.set(1.6, 0.8, 1); s.position.set(x + (Math.random() - 0.5) * 0.5, y, z); s.renderOrder = 20;
      scene.add(s);
      list.push({ s, t: 0 });
    },
    update(dt) {
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.t += dt;
        p.s.position.y += dt * 1.6;
        p.s.material.opacity = Math.min(1, 2.5 * (1 - p.t / 0.9));
        if (p.t > 0.9) { scene.remove(p.s); p.s.material.map.dispose(); p.s.material.dispose(); list.splice(i, 1); }
      }
    },
  };
}
