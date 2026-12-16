// 모양 만들 때 같이 쓰는 작은 도우미 (재질 캐시, 상자, 정리)
import * as THREE from 'three';

const matCache = new Map();
/** 같은 색은 재질 하나를 같이 쓴다 (dispose 하지 않음) */
export const mat = c => {
  if (!matCache.has(c)) matCache.set(c, new THREE.MeshLambertMaterial({ color: c }));
  return matCache.get(c);
};

/** 그림자가 지는 상자 */
export const box = (w, h, d, c) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof c === 'number' ? mat(c) : c);
  m.castShadow = m.receiveShadow = true;
  return m;
};

/** 그룹 g 에 m 을 (x,y,z) 위치로 붙이고 m 을 돌려준다 */
export const put = (g, m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); g.add(m); return m; };

export const cyl = (rt, rb, h, c, seg = 8) => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof c === 'number' ? mat(c) : c);
  m.castShadow = true;
  return m;
};

/** 모양(geometry)만 정리. 재질은 캐시라 남겨 둔다 */
export function disposeTree(o) { o.traverse(c => c.geometry?.dispose()); }

export const easeOut = t => 1 - (1 - t) * (1 - t);

/** 체력바용 스프라이트 (왼쪽 끝 기준) */
export function barSprite(color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ color, depthTest: false, transparent: true }));
  s.center.set(0, 0.5);
  s.renderOrder = 11;
  return s;
}
