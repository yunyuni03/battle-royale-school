// 몹 모양과 동작 애니메이션. 몹마다 build 함수 하나.
// build(m) 은 m(색, 옵션) 으로 재질을 만들고 (맞았을 때 번쩍이게 몹마다 따로 씀)
// { body, barY, eyes, animate(a) } 를 돌려준다.
// a = { walkT, k(움직임 0~1), act(MOB_ACT), actT(그 동작 뒤 흐른 초), time, chase }
import * as THREE from 'three';
import { MOB_ACT } from '../../rules/index.js';
import { createWeaponMesh } from './weapons.js';

const part = (w, h, d, material, x, y, z) => {
  const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  p.position.set(x, y, z); p.castShadow = true; return p;
};
/** 회전축(관절)을 (x,y,z)에 두고 그 아래로 매달린 상자 */
const limb = (w, h, d, material, x, y, z) => {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z);
  pivot.add(part(w, h, d, material, 0, -h / 2, 0));
  return pivot;
};
/** 무기를 든 손 (팔 끝) */
function holdWeapon(arm, armLen, kind) {
  const w = createWeaponMesh(kind);
  w.position.set(0, -armLen + 0.04, 0.04);
  w.rotation.x = Math.PI / 2;
  arm.add(w);
  return w;
}

/** 오른팔 공격 동작: 근접은 내려치기, 준비는 들어올리기, 쏘기는 앞으로 내밀기 */
function armPose(a, sw) {
  const t = a.actT;
  if (a.act === MOB_ACT.MELEE && t < 0.35) { const u = t / 0.35; return -2.4 + u * 2.9 - Math.sin(u * Math.PI) * 0.2; }
  if (a.act === MOB_ACT.WINDUP && t < 1.2) return -2.4 * Math.min(1, t / 0.15);
  if (a.act === MOB_ACT.SHOOT && t < 0.4) return -1.5 + Math.sin(Math.min(1, t / 0.15) * Math.PI) * 0.4;
  if (a.act === MOB_ACT.CHAIN && t < 0.9) return t < 0.2 ? -2.6 : -1.5;
  return sw;
}

// ---------- 늑대 (1단계) ----------
export function buildWolf(m) {
  const fur = m(0x7d8691), light = m(0xc4cad0), dark = m(0x3b4048);
  const eye = m(0xffd23a, { basic: true });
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
  head.add(part(0.08, 0.07, 0.04, eye, -0.13, 0.12, 0.31), part(0.08, 0.07, 0.04, eye, 0.13, 0.12, 0.31));
  body.add(head);
  const tail = part(0.14, 0.14, 0.62, fur, 0, 0.92, -0.9); tail.rotation.x = 0.5;
  body.add(tail);
  const legs = [[-0.22, 0.45], [0.22, 0.45], [-0.22, -0.45], [0.22, -0.45]].map(([x, z]) => {
    const l = limb(0.16, 0.55, 0.16, fur, x, 0.55, z); body.add(l); return l;
  });
  return {
    body, barY: 1.9, scale: 1.2, eyes: [eye], walkScale: 3.2,
    animate(a) {
      const sw = Math.sin(a.walkT) * 0.6 * a.k;
      legs[0].rotation.x = sw; legs[3].rotation.x = sw;
      legs[1].rotation.x = -sw; legs[2].rotation.x = -sw;
      tail.rotation.y = Math.sin(a.walkT * 0.5 + a.time * 3) * 0.3;
      const b = a.act === MOB_ACT.MELEE ? Math.sin(Math.min(1, a.actT / 0.25) * Math.PI) : 0;
      head.position.z = 0.75 + b * 0.3;
      head.rotation.x = b * 0.3;
    },
  };
}

// ---------- 사람 모양 몹 공통 ----------
/**
 * 두 발로 서는 몹. o: { skin, shirt, pants, armLen, weapon, ... }
 * 머리(head)와 오른팔(armR)을 돌려주니 각자 모자나 망토를 붙이면 된다.
 */
function humanoid(m, o) {
  const skin = m(o.skin), shirt = m(o.shirt), pants = m(o.pants);
  const body = new THREE.Group();
  const legL = limb(0.32, 0.7, 0.32, pants, -0.2, 0.7, 0), legR = limb(0.32, 0.7, 0.32, pants, 0.2, 0.7, 0);
  const torso = part(0.9, 0.9, 0.55, shirt, 0, 1.15, 0);
  const head = new THREE.Group(); head.position.y = 2;
  head.add(part(0.72, 0.72, 0.72, skin, 0, 0, 0));
  const eye = m(o.eye ?? 0x1d2b36, { basic: !!o.glowEyes });
  head.add(part(0.1, 0.12, 0.05, eye, -0.16, 0.05, 0.37), part(0.1, 0.12, 0.05, eye, 0.16, 0.05, 0.37));
  const armL = limb(0.25, 0.8, 0.25, shirt, -0.6, 1.55, 0);
  const armR = limb(0.25, 0.8, 0.25, shirt, 0.6, 1.55, 0);
  const held = o.weapon ? holdWeapon(armR, 0.8, o.weapon) : null;
  body.add(legL, legR, torso, head, armL, armR);
  return {
    body, head, torso, armL, armR, held, eyes: [eye], m,
    pose(a) {
      const sw = Math.sin(a.walkT) * 0.7 * a.k;
      legL.rotation.x = sw; legR.rotation.x = -sw;
      armL.rotation.x = -sw;
      armR.rotation.x = armPose(a, a.chase ? -0.5 : sw * 0.5);
    },
  };
}

// ---------- 약탈자 (1단계): 두건, 반다나, 엽총 ----------
export function buildRaider(m) {
  const h = humanoid(m, { skin: 0xd9a57a, shirt: 0x6b5a3a, pants: 0x3a3a3a, weapon: 'shotgun' });
  const cloth = m(0x8f2a2a);
  h.head.add(part(0.76, 0.22, 0.76, cloth, 0, 0.33, 0));            // 두건
  h.head.add(part(0.74, 0.24, 0.08, cloth, 0, -0.18, 0.36));        // 얼굴 가리개
  h.torso.add(part(0.95, 0.12, 0.6, m(0x2b2218), 0, -0.25, 0));     // 탄띠
  h.torso.add(part(0.12, 0.95, 0.6, m(0x2b2218), 0.2, 0, 0)).rotation.z = 0.6;
  return { body: h.body, barY: 3.0, scale: 1, eyes: h.eyes, walkScale: 1.6, animate: h.pose };
}

// ---------- 불의 마법사 (2단계): 붉은 뾰족 모자, 불꽃 무늬 로브, 화염 완드 ----------
export function buildMage(m) {
  const h = humanoid(m, { skin: 0xf0d2b0, shirt: 0xa8321e, pants: 0xa8321e, weapon: 'wand', eye: 0xff9a1a, glowEyes: true });
  const robe = m(0x7a1f14), trim = m(0xffa31a);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.06, 10), robe);
  brim.position.y = 0.38; h.head.add(brim);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 8), robe);
  hat.position.set(0, 0.85, -0.05); hat.rotation.x = -0.15; hat.castShadow = true; h.head.add(hat);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 0.9, 8), robe);
  skirt.position.y = 0.45; skirt.castShadow = true; h.body.add(skirt);
  h.torso.add(part(0.92, 0.1, 0.57, trim, 0, -0.38, 0));
  skirt.add(part(1.2, 0.1, 1.2, trim, 0, -0.38, 0));                 // 로브 끝 불꽃색 띠
  h.head.add(part(0.5, 0.35, 0.1, m(0x5a3a2a), 0, -0.38, 0.33));     // 그을린 수염
  return {
    body: h.body, barY: 3.4, scale: 1, eyes: h.eyes, walkScale: 1.6,
    animate(a) {
      h.pose(a);
      // 마법 준비할 때 완드가 빛남
      const charging = (a.act === MOB_ACT.WINDUP && a.actT < 0.6) || (a.act === MOB_ACT.SHOOT && a.actT < 0.2);
      h.held?.traverse(o => { if (o.userData.glow) o.scale.setScalar(charging ? 1.8 + Math.sin(a.time * 30) * 0.3 : 1); });
    },
  };
}

// ---------- 늑대인간 (2단계): 크고 구부정한 털북숭이, 긴 발톱 ----------
export function buildWerewolf(m) {
  const fur = m(0x5a4636), light = m(0x9a8470), dark = m(0x2a2018);
  const eye = m(0xffd23a, { basic: true });
  const body = new THREE.Group();
  const legL = limb(0.38, 0.8, 0.42, fur, -0.26, 0.8, 0), legR = limb(0.38, 0.8, 0.42, fur, 0.26, 0.8, 0);
  const chest = new THREE.Group(); chest.position.y = 0.85; chest.rotation.x = 0.35; // 앞으로 구부정
  chest.add(part(1.1, 1.0, 0.7, fur, 0, 0.5, 0));
  chest.add(part(0.8, 0.7, 0.1, light, 0, 0.45, 0.36));
  const head = new THREE.Group(); head.position.set(0, 1.15, 0.25);
  head.add(part(0.6, 0.55, 0.6, fur, 0, 0, 0));
  head.add(part(0.34, 0.28, 0.45, light, 0, -0.1, 0.45));
  head.add(part(0.12, 0.09, 0.06, dark, 0, -0.02, 0.68));
  head.add(part(0.09, 0.08, 0.04, eye, -0.15, 0.1, 0.31), part(0.09, 0.08, 0.04, eye, 0.15, 0.1, 0.31));
  const earL = part(0.15, 0.3, 0.1, fur, -0.2, 0.4, -0.05), earR = earL.clone(); earR.position.x = 0.2;
  earL.rotation.z = 0.25; earR.rotation.z = -0.25;
  head.add(earL, earR);
  chest.add(head);
  const arms = [-1, 1].map(s => {
    const a = limb(0.3, 1.05, 0.3, fur, s * 0.72, 0.9, 0);
    for (const x of [-0.08, 0, 0.08]) a.add(part(0.04, 0.3, 0.04, m(0xeeeeee), x, -1.15, 0.08));
    chest.add(a);
    return a;
  });
  body.add(legL, legR, chest);
  return {
    body, barY: 3.0, scale: 1.15, eyes: [eye], walkScale: 2,
    animate(a) {
      const sw = Math.sin(a.walkT) * 0.8 * a.k;
      legL.rotation.x = sw; legR.rotation.x = -sw;
      const t = a.actT;
      let swing = -sw * 0.6, other = sw * 0.6, crouch = 0;
      if (a.act === MOB_ACT.MELEE && t < 0.25) { const u = t / 0.25; swing = -2.2 + u * 2.8; other = -0.6; }
      if (a.act === MOB_ACT.WINDUP && t < 0.35) { swing = other = -1.8; crouch = Math.sin(t / 0.35 * Math.PI); }
      // 연속 할퀴기는 오른손, 왼손 번갈아
      const right = a.actSeq % 2 === 0;
      arms[right ? 1 : 0].rotation.x = swing; arms[right ? 0 : 1].rotation.x = other;
      chest.rotation.x = 0.35 + crouch * 0.4;
      head.rotation.x = -0.3 - crouch * 0.2;
    },
  };
}

// ---------- 유령사신 (3단계): 떠다니는 반투명 검은 로브, 사슬낫 ----------
export function buildReaper(m) {
  const robe = m(0x1d1a24, { opacity: 0.82 }), inner = m(0x0a0a10, { opacity: 0.9 });
  const bone = m(0xe8e2d4, { opacity: 0.9 });
  const eye = m(0x7cf0ff, { basic: true });
  const body = new THREE.Group();
  const float = new THREE.Group(); body.add(float);
  const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.7, 8, 1, true), robe);
  skirt.position.y = 1.0; skirt.rotation.y = Math.PI / 8; float.add(skirt);
  float.add(part(0.95, 0.9, 0.65, robe, 0, 1.75, 0));
  const head = new THREE.Group(); head.position.y = 2.5; float.add(head);
  head.add(part(0.85, 0.85, 0.85, robe, 0, 0.05, -0.04));             // 두건
  head.add(part(0.6, 0.6, 0.1, inner, 0, -0.02, 0.38));              // 어두운 얼굴
  head.add(part(0.12, 0.08, 0.05, eye, -0.14, 0.05, 0.44), part(0.12, 0.08, 0.05, eye, 0.14, 0.05, 0.44));
  const armL = limb(0.24, 0.9, 0.24, robe, -0.62, 2.1, 0);
  const armR = limb(0.24, 0.9, 0.24, robe, 0.62, 2.1, 0);
  armR.add(part(0.16, 0.16, 0.16, bone, 0, -0.95, 0));
  armL.add(part(0.16, 0.16, 0.16, bone, 0, -0.95, 0));
  // 큰 낫: 긴 자루 + 휜 날
  const scythe = new THREE.Group();
  scythe.add(part(0.08, 2.2, 0.08, m(0x3a2a20), 0, 0.5, 0));
  const blade = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.06, 4, 12, Math.PI * 0.7), m(0xc8ccd6));
  blade.position.set(-0.7, 1.5, 0); blade.rotation.z = Math.PI * 0.15; blade.scale.z = 0.5;
  scythe.add(blade);
  scythe.position.set(0, -0.95, 0.05); scythe.rotation.x = Math.PI / 2;
  armR.add(scythe);
  float.add(armL, armR);
  return {
    body, barY: 3.6, scale: 1.15, eyes: [eye], walkScale: 1,
    animate(a) {
      float.position.y = 0.25 + Math.sin(a.time * 2) * 0.12;
      skirt.rotation.y = Math.PI / 8 + Math.sin(a.time * 1.3) * 0.1;
      armL.rotation.x = -0.4 + Math.sin(a.time * 1.7) * 0.1;
      armR.rotation.x = armPose(a, a.chase ? -0.6 : -0.2);
      if (a.act === MOB_ACT.CHAIN && a.actT < 0.9) armL.rotation.x = -1.6;
    },
  };
}

// ---------- 보스 (미션 목표): 가만히 서 있는 새하얀 덩치 ----------
export function buildBoss(m) {
  const white = m(0xffffff), shade = m(0xe9eef2);
  const eye = m(0x9aa6b0, { basic: true });
  const body = new THREE.Group();
  const torso = new THREE.Group(); body.add(torso);
  torso.add(part(1.5, 1.6, 1.1, white, 0, 1.5, 0));
  torso.add(part(1.2, 0.3, 0.9, shade, 0, 0.62, 0));
  const head = part(1.05, 0.95, 0.95, white, 0, 2.85, 0.05); torso.add(head);
  head.add(part(0.16, 0.12, 0.04, eye, -0.22, 0.05, 0.49), part(0.16, 0.12, 0.04, eye, 0.22, 0.05, 0.49));
  const armL = limb(0.42, 1.3, 0.42, white, -0.98, 2.15, 0), armR = limb(0.42, 1.3, 0.42, white, 0.98, 2.15, 0);
  torso.add(armL, armR);
  body.add(part(0.5, 0.7, 0.5, shade, -0.38, 0.35, 0), part(0.5, 0.7, 0.5, shade, 0.38, 0.35, 0));
  return {
    body, barY: 4.6, scale: 1.25, eyes: [eye], walkScale: 0,
    animate(a) {
      // 숨쉬듯 천천히 들썩
      const b = Math.sin(a.time * 2);
      torso.position.y = b * 0.04;
      armL.rotation.z = -0.12 - b * 0.04; armR.rotation.z = 0.12 + b * 0.04;
    },
  };
}

export const MOB_BUILDERS = { boss: buildBoss, wolf: buildWolf, raider: buildRaider, mage: buildMage, werewolf: buildWerewolf, reaper: buildReaper };
