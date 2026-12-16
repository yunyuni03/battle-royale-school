// 불 장판 그리기: 바닥에 퍼지는 불꽃 원 + 일렁이는 불길. 서버가 지우면 사라진다.
import * as THREE from 'three';
import { FIRE_ZONES } from '@brs/shared';

const FLAMES = 14;
const flameGeo = new THREE.ConeGeometry(0.28, 1, 6);
flameGeo.translate(0, 0.5, 0); // 바닥에서 위로 자라도록
const flameMats = [0xffd23a, 0xff8a1a, 0xff4b1a].map(color =>
  new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));

export function createFireViews(scene) {
  const views = new Map();

  function add(id, f) {
    const def = FIRE_ZONES[f.kind] ?? FIRE_ZONES.playerFire;
    const mine = def.hurts === 'mob'; // 내 화염 완드 불은 주황, 마법사 불은 더 붉게
    const root = new THREE.Group();
    root.position.set(f.x, 0, f.z);

    const groundMat = new THREE.MeshBasicMaterial({ color: mine ? 0xff7a1a : 0xe8331a, transparent: true, opacity: 0, depthWrite: false });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(def.radius, 40), groundMat);
    ground.rotation.x = -Math.PI / 2; ground.position.y = 0.05;
    const edgeMat = new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0, depthWrite: false });
    const edge = new THREE.Mesh(new THREE.RingGeometry(def.radius - 0.15, def.radius, 48), edgeMat);
    edge.rotation.x = -Math.PI / 2; edge.position.y = 0.06;
    root.add(ground, edge);

    // 원 안에 흩어진 불길
    const flames = [];
    for (let i = 0; i < FLAMES; i++) {
      const a = i * 2.399963, r = def.radius * Math.sqrt((i + 0.5) / FLAMES) * 0.9;
      const fl = new THREE.Mesh(flameGeo, flameMats[i % 3]);
      fl.position.set(Math.sin(a) * r, 0.05, Math.cos(a) * r);
      fl.userData.phase = Math.random() * 6;
      fl.userData.h = 0.6 + Math.random() * 0.9;
      root.add(fl);
      flames.push(fl);
    }
    scene.add(root);
    views.set(id, { root, def, f, flames, groundMat, edgeMat, ground, edge });
  }

  function remove(id) {
    const v = views.get(id);
    if (!v) return;
    scene.remove(v.root);
    v.ground.geometry.dispose(); v.edge.geometry.dispose();
    v.groundMat.dispose(); v.edgeMat.dispose();
    views.delete(id);
  }

  return {
    add,
    remove,
    /** serverNow: 지금 서버 시각 추정(ms), t: 화면 시간(초) */
    update(serverNow, t) {
      for (const v of views.values()) {
        const age = Math.max(0, (serverNow - v.f.t0) / 1000);
        const life = v.def.duration;
        // 처음 0.2초 동안 확 퍼지고, 마지막 0.4초 동안 사그라든다
        const grow = Math.min(1, age / 0.2);
        const fade = Math.max(0, Math.min(1, (life - age) / 0.4));
        const k = grow * fade;
        v.ground.scale.setScalar(0.3 + 0.7 * grow);
        v.groundMat.opacity = (0.32 + Math.sin(t * 9) * 0.05) * k;
        v.edgeMat.opacity = 0.75 * k;
        for (const fl of v.flames) {
          const p = fl.userData.phase;
          fl.scale.set(k, k * fl.userData.h * (0.7 + 0.3 * Math.sin(t * 11 + p)), k);
          fl.rotation.y = t * 2 + p;
        }
      }
    },
    clear() { for (const id of [...views.keys()]) remove(id); },
  };
}
