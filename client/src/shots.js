// 날아가는 탄 그리기: 서버가 알려준 출발점, 속도, 출발 시각으로 지금 위치를 계산해서 그린다.
// 맞거나 사거리 끝에 닿으면 서버가 지우고, 그때 화면에서도 사라진다.
import * as THREE from 'three';
import { createWeaponMesh } from './models/weapons.js';
import { disposeTree } from './models/parts.js';

const glowMats = new Map(); // 색마다 재질 하나를 같이 쓴다
const glowBall = (color, r) => {
  if (!glowMats.has(color)) glowMats.set(color, new THREE.MeshBasicMaterial({ color }));
  return new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), glowMats.get(color));
};

/** 불덩이: 밝은 속 + 겉불꽃 */
function fireball(color) {
  const g = new THREE.Group();
  const key = `fire${color}`;
  if (!glowMats.has(key)) glowMats.set(key, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }));
  const outer = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), glowMats.get(key));
  g.add(glowBall(0xfff1a0, 0.22), outer);
  g.userData.flicker = outer;
  return g;
}

/** 탄 종류별 모양 */
function shotMesh(kind) {
  if (kind === 'dagger') {
    const g = new THREE.Group();
    const d = createWeaponMesh('dagger'); d.scale.setScalar(1.4); d.position.y = -0.4; d.rotation.x = 0;
    const spin = new THREE.Group(); spin.add(d); g.add(spin);
    g.userData.spin = spin;
    return g;
  }
  if (kind === 'wand') return fireball(0xffa31a);     // 내 화염 완드 불덩이
  if (kind === 'fireball') return fireball(0xff4b1a); // 불의 마법사 불덩이
  return glowBall(0xffd23a, 0.16);                             // 엽총 탄 (내 것, 약탈자 것)
}

export function createShots(scene) {
  const views = new Map(); // shotId -> { mesh, shot }
  return {
    add(id, shot) {
      const mesh = shotMesh(shot.kind);
      mesh.position.set(shot.x, 1.2, shot.z);
      mesh.rotation.y = Math.atan2(shot.vx, shot.vz);
      scene.add(mesh);
      views.set(id, { mesh, shot });
    },
    remove(id) {
      const v = views.get(id);
      if (!v) return;
      scene.remove(v.mesh); disposeTree(v.mesh);
      views.delete(id);
    },
    /** serverNow: 지금 서버 시각 추정(ms) */
    update(serverNow, dt) {
      for (const { mesh, shot } of views.values()) {
        const t = Math.max(0, (serverNow - shot.t0) / 1000);
        mesh.position.set(shot.x + shot.vx * t, 1.2, shot.z + shot.vz * t);
        const spin = mesh.userData.spin;
        if (spin) spin.rotation.x += dt * 20; // 던진 단검은 빙글빙글
        const fl = mesh.userData.flicker;
        if (fl) fl.scale.setScalar(0.85 + Math.random() * 0.3); // 불덩이는 일렁임
      }
    },
    clear() { for (const id of [...views.keys()]) this.remove(id); },
    views,
  };
}
