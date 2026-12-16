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

/** 탄 종류별 모양 */
function shotMesh(kind) {
  if (kind === 'dagger') {
    const g = new THREE.Group();
    const d = createWeaponMesh('dagger'); d.scale.setScalar(1.4); d.position.y = -0.4; d.rotation.x = 0;
    const spin = new THREE.Group(); spin.add(d); g.add(spin);
    g.userData.spin = spin;
    return g;
  }
  if (kind === 'wand') return glowBall(0x9b7bff, 0.28);       // 내 완드 마법탄
  if (kind === 'darkbolt') return glowBall(0x6a1b9a, 0.33);   // 마법사 마법탄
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
      }
    },
    clear() { for (const id of [...views.keys()]) this.remove(id); },
    views,
  };
}
