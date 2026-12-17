// 무기와 방어구 모양, 땅에 떨어진 아이템 모습
import * as THREE from 'three';
import { ARMOR, isArmor } from '../../rules/index.js';
import { box, cyl, put, mat, disposeTree } from './parts.js';

const STEEL = 0xcfd7de, DARK = 0x1d1d24;
const GEM = new THREE.MeshBasicMaterial({ color: 0xff6a1a }); // 화염 완드 끝 불 보석 (빛나서 그림자 영향 없음)

/** 무기 모양 (손잡이가 원점, 칼날/총구가 +y 방향) */
export function createWeaponMesh(kind) {
  const g = new THREE.Group();
  const add = (m, x, y, z) => put(g, m, x, y, z);
  switch (kind) {
    case 'katana': {
      add(box(0.08, 0.36, 0.08, DARK), 0, 0.02, 0);
      add(cyl(0.12, 0.12, 0.04, 0xd4a52a, 12), 0, 0.22, 0);
      add(box(0.05, 1.25, 0.03, 0xe6edf2), 0, 0.86, 0).rotation.z = -0.05; // 살짝 휜 느낌
      add(box(0.02, 1.2, 0.035, 0xffffff), 0.025, 0.86, 0);
      break;
    }
    case 'longsword': {
      add(box(0.1, 0.36, 0.1, 0x6b4a33), 0, 0.02, 0);
      add(box(0.14, 0.12, 0.14, 0xc9a640), 0, -0.2, 0);
      add(box(0.6, 0.09, 0.12, 0x8c939a), 0, 0.24, 0);
      add(box(0.16, 1.45, 0.05, STEEL), 0, 1.0, 0);
      const tip = add(new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 4), mat(STEEL)), 0, 1.83, 0);
      tip.rotation.y = Math.PI / 4; tip.scale.z = 0.35;
      break;
    }
    case 'machete': {
      // 검은 손잡이 + 넓고 끝이 굵어지는 칼날
      add(box(0.1, 0.34, 0.09, 0x2a2a2a), 0, 0.02, 0);
      add(box(0.16, 0.05, 0.1, 0x555555), 0, 0.2, 0);
      add(box(0.2, 0.9, 0.03, 0xb9c2c9), 0.03, 0.66, 0);
      add(box(0.26, 0.2, 0.03, 0xb9c2c9), 0.05, 1.08, 0);
      add(box(0.03, 1.0, 0.035, 0xffffff), 0.14, 0.75, 0);
      break;
    }
    case 'pan': {
      // 손잡이 끝에 둥근 프라이팬
      add(box(0.08, 0.5, 0.06, 0x3a2a20), 0, 0.1, 0);
      const pan = add(cyl(0.38, 0.32, 0.08, 0x3b3f45, 16), 0, 0.72, 0);
      pan.rotation.x = Math.PI / 2;
      const inner = add(cyl(0.32, 0.32, 0.02, 0x23262b, 16), 0, 0.72, 0.04);
      inner.rotation.x = Math.PI / 2;
      break;
    }
    case 'dagger': {
      add(box(0.07, 0.2, 0.07, 0x6b4a33), 0, 0, 0);
      add(box(0.22, 0.05, 0.08, 0xc9a640), 0, 0.12, 0);
      add(box(0.08, 0.42, 0.025, 0xe6edf2), 0, 0.35, 0);
      const tip = add(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 4), mat(0xe6edf2)), 0, 0.62, 0);
      tip.scale.z = 0.3;
      break;
    }
    case 'shotgun': {
      // 나무 개머리판 + 쌍열 총신
      add(box(0.14, 0.45, 0.2, 0x7a4a2a), 0, -0.12, -0.04);
      add(box(0.16, 0.3, 0.14, 0x7a4a2a), 0, 0.22, 0);
      add(cyl(0.045, 0.045, 0.95, 0x3a3d42), -0.045, 0.82, 0);
      add(cyl(0.045, 0.045, 0.95, 0x3a3d42), 0.045, 0.82, 0);
      add(box(0.16, 0.3, 0.1, 0x9a6a3c), 0, 0.6, -0.04);
      break;
    }
    case 'wand': {
      // 화염 완드: 그을린 지팡이 끝에 불꽃 모양 보석
      add(cyl(0.04, 0.03, 0.9, 0x3a2418, 6), 0, 0.35, 0);
      add(box(0.12, 0.06, 0.12, 0xb8321a), 0, 0.8, 0);
      const gem = add(new THREE.Mesh(new THREE.OctahedronGeometry(0.11), GEM), 0, 0.92, 0);
      gem.userData.glow = true;
      break;
    }
    case 'claw': {
      // 손등 장갑 + 세 갈래 칼날
      add(box(0.28, 0.24, 0.18, 0x3b3036), 0, 0.05, 0);
      for (const x of [-0.09, 0, 0.09]) {
        const b = add(box(0.035, 0.55, 0.035, 0xdfe5ea), x, 0.42, 0.02);
        b.rotation.x = 0.12;
        const tip = add(new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.12, 4), mat(0xdfe5ea)), x, 0.73, 0.06);
        tip.rotation.x = 0.12;
      }
      break;
    }
    case 'chainsickle': {
      // 짧은 손잡이 + 크게 휜 낫날 + 아래로 늘어진 사슬
      add(box(0.09, 0.55, 0.09, 0x2b2230), 0, 0.15, 0);
      add(box(0.13, 0.08, 0.13, 0x8f2a3a), 0, 0.46, 0);
      const blade = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 4, 12, Math.PI * 0.75), mat(0xc8ccd6));
      blade.castShadow = true;
      blade.rotation.z = Math.PI * 0.12; blade.scale.set(1, 1, 0.5);
      add(blade, -0.42, 0.5, 0);
      for (let i = 0; i < 5; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.016, 4, 8), mat(0x777b84));
        ring.rotation.y = i % 2 ? Math.PI / 2 : 0;
        add(ring, 0, -0.18 - i * 0.09, 0);
      }
      break;
    }
    default: {
      // 몽둥이: 아래가 가늘고 위가 굵은 나무
      add(cyl(0.15, 0.07, 1.15, 0x9a6a3c), 0, 0.5, 0);
      add(cyl(0.155, 0.155, 0.08, 0x5e3d22), 0, 0.82, 0);
      add(cyl(0.085, 0.085, 0.2, 0x3d2a1c), 0, 0.02, 0);
    }
  }
  g.traverse(m => { if (m.isMesh) m.castShadow = true; });
  return g;
}

// ---------- 방어구 ----------
const ARMOR_COLOR = 0x8fb4d9, ARMOR_TRIM = 0xd4a52a;

/** 방어구 한 부위 모양 (땅에 놓인 모습, 가운데가 원점) */
function createArmorMesh(kind) {
  const g = new THREE.Group();
  const add = (m, x, y, z) => put(g, m, x, y, z);
  if (kind === 'helmet') {
    add(box(0.86, 0.36, 0.86, ARMOR_COLOR), 0, 0.12, 0);
    add(box(0.9, 0.08, 0.9, ARMOR_TRIM), 0, -0.06, 0);
    add(box(0.12, 0.3, 0.1, ARMOR_COLOR), 0, -0.1, 0.42);
  } else if (kind === 'chest') {
    add(box(0.98, 0.8, 0.62, ARMOR_COLOR), 0, 0, 0);
    add(box(0.3, 0.12, 0.64, ARMOR_TRIM), 0, 0.28, 0);
  } else if (kind === 'legs') {
    add(box(0.36, 0.5, 0.36, ARMOR_COLOR), -0.2, 0, 0);
    add(box(0.36, 0.5, 0.36, ARMOR_COLOR), 0.2, 0, 0);
    add(box(0.8, 0.1, 0.38, ARMOR_TRIM), 0, 0.26, 0);
  } else {
    add(box(0.36, 0.22, 0.44, ARMOR_COLOR), -0.22, 0, 0.04);
    add(box(0.36, 0.22, 0.44, ARMOR_COLOR), 0.22, 0, 0.04);
  }
  return g;
}

/** 캐릭터 몸에 입히는 방어구. parts: {head, torso, legL, legR} (캐릭터 몸의 부위) */
export function createWornArmor({ head, torso, legL, legR }) {
  const pieces = {
    helmet: [[head, (() => { const g = createArmorMesh('helmet'); g.position.y = 0.3; return g; })()]],
    chest: [[torso, createArmorMesh('chest')]],
    legs: [legL, legR].map(leg => {
      const g = new THREE.Group();
      put(g, box(0.38, 0.36, 0.38, ARMOR_COLOR), 0, 0.12, 0);
      return [leg, g];
    }),
    boots: [legL, legR].map(leg => {
      const g = new THREE.Group();
      put(g, box(0.38, 0.2, 0.44, ARMOR_COLOR), 0, -0.27, 0.04);
      return [leg, g];
    }),
  };
  let mask = -1;
  return {
    set(m) {
      if (m === mask) return;
      mask = m;
      for (const [kind, list] of Object.entries(pieces)) {
        const on = !!(m & ARMOR[kind].bit);
        for (const [parent, g] of list) {
          if (on && !g.parent) parent.add(g);
          if (!on && g.parent) parent.remove(g);
        }
      }
    },
    dispose() { for (const list of Object.values(pieces)) for (const [, g] of list) disposeTree(g); },
  };
}

// ---------- 땅에 떨어진 아이템 ----------
const ITEM_GLOW = {
  katana: 0xff5b5b, longsword: 0x58b4ff, club: 0xffb547, machete: 0x7bd66b, pan: 0xb0b6bd, dagger: 0xffffff,
  shotgun: 0xff8a3d, wand: 0xff6a1a, claw: 0xc0392b, chainsickle: 0x6b2a5e,
};
const ARMOR_GLOW = 0xffd23a;

/** 땅에 떨어진 무기나 방어구: 빙글빙글 돌며 반짝이는 링 (방어구와 몹 무기는 더 크게 빛남) */
export function createItemView(scene, kind, x, z) {
  const root = new THREE.Group();
  const spin = new THREE.Group();
  const armor = isArmor(kind);
  if (armor) {
    const a = createArmorMesh(kind);
    spin.add(a);
    spin.scale.setScalar(0.9);
  } else {
    const w = createWeaponMesh(kind);
    // 가운데를 축으로 눕힘
    const len = { dagger: 0.35, pan: 0.5, claw: 0.35, wand: 0.5, chainsickle: 0.3 }[kind] ?? 0.7;
    w.rotation.z = Math.PI / 2; w.position.x = len;
    spin.add(w);
    spin.scale.setScalar(kind === 'dagger' ? 1.6 : 1.3);
  }
  spin.position.y = 0.45;
  const special = armor || ['shotgun', 'wand', 'claw', 'chainsickle'].includes(kind);
  const glowMat = new THREE.MeshBasicMaterial({ color: armor ? ARMOR_GLOW : ITEM_GLOW[kind] ?? 0xffffff, transparent: true, opacity: 0.6, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.RingGeometry(special ? 0.6 : 0.55, special ? 1.0 : 0.8, 32), glowMat);
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.04;
  root.add(spin, glow);
  // 특별한 아이템은 위로 빛기둥
  let beam = null;
  if (special) {
    beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.6, 4, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: glowMat.color, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.position.y = 2;
    root.add(beam);
  }
  root.position.set(x, 0, z);
  scene.add(root);
  const phase = Math.random() * 6;
  return {
    kind,
    update(t) {
      spin.rotation.y = t * 1.2 + phase;
      spin.position.y = 0.45 + Math.sin(t * 2.4 + phase) * 0.08;
      glowMat.opacity = 0.45 + Math.sin(t * 3 + phase) * 0.2;
      if (beam) beam.material.opacity = 0.12 + Math.sin(t * 2 + phase) * 0.06;
    },
    dispose() { scene.remove(root); disposeTree(root); glowMat.dispose(); beam?.material.dispose(); },
  };
}
