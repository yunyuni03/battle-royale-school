// 렌더러, 맵, 캐릭터 모양 (프로토타입과 같은 모습)
import * as THREE from 'three';
import {
  MAP, SCHOOL, TRACK, COURT, HOOPS, TREES, CRATES, LOW_WALLS, SHIRT_COLORS, WALK, WOLF, weaponOf,
} from '@brs/shared';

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

const matCache = new Map();
const mat = c => {
  if (!matCache.has(c)) matCache.set(c, new THREE.MeshLambertMaterial({ color: c }));
  return matCache.get(c);
};
const box = (w, h, d, c) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
  m.castShadow = m.receiveShadow = true;
  return m;
};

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

  let walkT = 0;
  let weaponKind = null, held = null;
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
      const arc = w.arc * Math.PI / 180;
      slash.geometry.dispose();
      slash.geometry = new THREE.RingGeometry(0.7, w.range, 24, 1, -Math.PI / 2 - arc / 2, arc);
      slash.geometry.rotateX(-Math.PI / 2);
      slash.rotation.y = aim;
      slash.visible = true;
    },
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
        if (t < 0.25) { const u = t / 0.25; yaw = 1.4 * u; pitch = -0.6 - 0.9 * u; ext = u; }
        else if (t < 0.7) { const u = easeOut((t - 0.25) / 0.45); yaw = 1.4 - 3.0 * u; pitch = -1.5; ext = 1; }
        else { const u = (t - 0.7) / 0.3; yaw = -1.6 * (1 - u); pitch = -1.5 * (1 - u) + sw * u; ext = 1 - u; }
        armR.rotation.set(pitch, yaw, 0);
        if (held) held.rotation.x = Math.PI / 2 + ext * Math.PI / 2;
        slashMat.opacity = t < 0.25 ? 0 : 0.45 * (1 - (t - 0.25) / 0.75);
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
      ring.material.dispose(); slashMat.dispose();
    },
  };
}

const easeOut = t => 1 - (1 - t) * (1 - t);
function disposeTree(o) { o.traverse(c => c.geometry?.dispose()); }

// ---------- 무기 ----------
/** 무기 모양 (손잡이가 원점, 칼날이 +y 방향) */
export function createWeaponMesh(kind) {
  const g = new THREE.Group();
  const add = (m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m; };
  if (kind === 'katana') {
    add(box(0.08, 0.36, 0.08, 0x1d1d24), 0, 0.02, 0);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 12), mat(0xd4a52a)), 0, 0.22, 0);
    const blade = add(box(0.05, 1.25, 0.03, 0xe6edf2), 0, 0.86, 0);
    blade.rotation.z = -0.05; // 살짝 휜 느낌
    add(box(0.02, 1.2, 0.035, 0xffffff), 0.025, 0.86, 0);
  } else if (kind === 'longsword') {
    add(box(0.1, 0.36, 0.1, 0x6b4a33), 0, 0.02, 0);
    add(box(0.14, 0.12, 0.14, 0xc9a640), 0, -0.2, 0);
    add(box(0.6, 0.09, 0.12, 0x8c939a), 0, 0.24, 0);
    add(box(0.16, 1.45, 0.05, 0xcfd7de), 0, 1.0, 0);
    const tip = add(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 4), mat(0xcfd7de)), 0, 1.83, 0);
    tip.rotation.y = Math.PI / 4; tip.scale.z = 0.35;
  } else {
    // 몽둥이: 아래가 가늘고 위가 굵은 나무
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.07, 1.15, 8), mat(0x9a6a3c)), 0, 0.5, 0);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.08, 8), mat(0x5e3d22)), 0, 0.82, 0);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.2, 8), mat(0x3d2a1c)), 0, 0.02, 0);
  }
  g.traverse(m => { if (m.isMesh) m.castShadow = true; });
  return g;
}

const ITEM_GLOW = { katana: 0xff5b5b, longsword: 0x58b4ff, club: 0xffb547 };

/** 땅에 떨어진 무기: 빙글빙글 돌며 반짝이는 링 */
export function createItemView(scene, kind, x, z) {
  const root = new THREE.Group();
  const spin = new THREE.Group();
  const w = createWeaponMesh(kind);
  w.rotation.z = Math.PI / 2; w.position.x = 0.7; // 가운데를 축으로 눕힘
  spin.add(w);
  spin.scale.setScalar(1.3);
  spin.position.y = 0.45;
  const glowMat = new THREE.MeshBasicMaterial({ color: ITEM_GLOW[kind] ?? 0xffffff, transparent: true, opacity: 0.6, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.8, 32), glowMat);
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.04;
  root.add(spin, glow);
  root.position.set(x, 0, z);
  scene.add(root);
  const phase = Math.random() * 6;
  return {
    kind,
    update(t) {
      spin.rotation.y = t * 1.2 + phase;
      spin.position.y = 0.45 + Math.sin(t * 2.4 + phase) * 0.08;
      glowMat.opacity = 0.45 + Math.sin(t * 3 + phase) * 0.2;
    },
    dispose() { scene.remove(root); disposeTree(root); glowMat.dispose(); },
  };
}

// ---------- 늑대 ----------
function barSprite(color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ color, depthTest: false, transparent: true }));
  s.center.set(0, 0.5);
  s.renderOrder = 11;
  return s;
}

export function createWolf(scene) {
  // 맞았을 때 하얗게 번쩍이도록 늑대마다 재질을 따로 쓴다
  const mats = [];
  const m = c => { const x = new THREE.MeshLambertMaterial({ color: c }); mats.push(x); return x; };
  const fur = m(0x7d8691), light = m(0xc4cad0), dark = m(0x3b4048);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd23a }); mats.push(eyeMat);
  const part = (w, h, d, material, x, y, z) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    p.position.set(x, y, z); p.castShadow = true; return p;
  };

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.add(part(0.7, 0.55, 1.3, fur, 0, 0.78, 0));
  body.add(part(0.56, 0.2, 1.0, light, 0, 0.5, 0.05));
  const head = new THREE.Group(); head.position.set(0, 1.0, 0.75);
  head.add(part(0.5, 0.46, 0.5, fur, 0, 0.05, 0.05));
  head.add(part(0.28, 0.22, 0.38, light, 0, -0.05, 0.45));
  head.add(part(0.1, 0.08, 0.06, dark, 0, 0.03, 0.65));
  const earL = part(0.13, 0.24, 0.08, fur, -0.15, 0.36, -0.05), earR = earL.clone(); earR.position.x = 0.15;
  earL.rotation.z = 0.2; earR.rotation.z = -0.2;
  head.add(earL, earR);
  head.add(part(0.08, 0.07, 0.04, eyeMat, -0.13, 0.12, 0.31), part(0.08, 0.07, 0.04, eyeMat, 0.13, 0.12, 0.31));
  body.add(head);
  const tail = part(0.14, 0.14, 0.62, fur, 0, 0.92, -0.9); tail.rotation.x = 0.5;
  body.add(tail);
  const legs = [[-0.22, 0.45], [0.22, 0.45], [-0.22, -0.45], [0.22, -0.45]].map(([x, z]) => {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.55, z);
    pivot.add(part(0.16, 0.55, 0.16, fur, 0, -0.27, 0));
    body.add(pivot);
    return pivot;
  });
  root.add(body);

  // 체력바 (맞았을 때만 보임)
  const hpGroup = new THREE.Group(); hpGroup.position.y = 1.9; hpGroup.visible = false;
  const bg = barSprite(0x1d2b36); bg.scale.set(1.24, 0.2, 1); bg.position.x = -0.62;
  const fill = barSprite(0xe8463a); fill.scale.set(1.16, 0.12, 1); fill.position.x = -0.58; fill.renderOrder = 12;
  hpGroup.add(bg, fill);
  root.add(hpGroup);

  root.scale.setScalar(1.2);
  root.visible = false;
  scene.add(root);

  let walkT = 0, flash = 0, biteT = 1, deadT = 0, lastMode = -1, lastHp = -1, lastBite = -1, alpha = 1;
  return {
    root,
    /** w: {hp, mode, bite}  s: 보간된 {x, z, facing, speed} — 맞은 양을 돌려준다 */
    update(w, s, dt) {
      let damage = 0;
      if (lastHp >= 0 && w.hp < lastHp) { damage = lastHp - w.hp; flash = 1; }
      if (lastBite >= 0 && w.bite !== lastBite) biteT = 0;
      lastHp = w.hp; lastBite = w.bite;
      if (w.mode !== lastMode) {
        if (w.mode === 2) deadT = 0;
        if (lastMode === 2 || lastMode === -1) { alpha = 0; } // 새로 나타남
        lastMode = w.mode;
      }
      root.visible = true;
      root.position.set(s.x, 0, s.z);
      body.rotation.y = s.facing;

      const dead = w.mode === 2;
      const speed = dead ? 0 : s.speed;
      walkT += dt * speed * 3.2;
      const k = Math.min(1, speed / 2);
      const sw = Math.sin(walkT) * 0.6 * k;
      legs[0].rotation.x = sw; legs[3].rotation.x = sw;
      legs[1].rotation.x = -sw; legs[2].rotation.x = -sw;
      tail.rotation.y = Math.sin(walkT * 0.5 + performance.now() / 300) * 0.3;
      eyeMat.color.setHex(w.mode === 1 ? 0xff3b30 : 0xffd23a);

      biteT = Math.min(1, biteT + dt / 0.25);
      head.position.z = 0.75 + Math.sin(biteT * Math.PI) * 0.3;
      head.rotation.x = Math.sin(biteT * Math.PI) * 0.3;

      flash = Math.max(0, flash - dt * 6);
      for (const x of mats) if (x.emissive) x.emissive.setScalar(flash * 0.8);

      if (dead) {
        deadT += dt;
        body.rotation.z = Math.min(1, deadT / 0.3) * Math.PI / 2;
        body.position.y = Math.min(1, deadT / 0.3) * 0.35;
        alpha = deadT > 1.2 ? Math.max(0, 1 - (deadT - 1.2) / 0.6) : 1;
      } else {
        body.rotation.z = 0; body.position.y = 0;
        alpha = Math.min(1, alpha + dt * 2);
      }
      body.scale.setScalar(0.4 + 0.6 * alpha);
      root.visible = alpha > 0.01;

      hpGroup.visible = !dead && w.hp < WOLF.hp;
      fill.scale.x = 1.16 * Math.max(0, w.hp / WOLF.hp);
      return damage;
    },
    dispose() {
      scene.remove(root); disposeTree(root);
      for (const x of mats) x.dispose();
      bg.material.dispose(); fill.material.dispose();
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
