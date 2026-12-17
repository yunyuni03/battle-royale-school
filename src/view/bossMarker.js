// 보스 머리 위에 떠서 위아래로 움직이는 화살표 ("이걸 잡으세요" 표시).
// 멀리서도 보이도록 그림자 영향 없는 밝은 색이고, 보스가 쓰러지면 사라진다.
import * as THREE from 'three';

const COLOR = 0xffc21a;
const EDGE = 0xe8463a;

export function createBossMarker(scene, height) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: COLOR });
  const edge = new THREE.MeshBasicMaterial({ color: EDGE });
  // 아래를 가리키는 원뿔 + 기둥
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.0, 4), mat);
  tip.rotation.x = Math.PI; tip.rotation.y = Math.PI / 4;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.9, 0.42), mat);
  shaft.position.y = 0.9;
  const rim = new THREE.Mesh(new THREE.ConeGeometry(0.88, 1.15, 4), edge);
  rim.rotation.copy(tip.rotation); rim.position.y = 0.02; rim.scale.setScalar(1);
  rim.renderOrder = -1;
  g.add(rim, tip, shaft);
  scene.add(g);

  return {
    /** x, z: 보스 위치, t: 화면 시간(초), visible: 보스가 살아 있는지 */
    update(x, z, t, visible) {
      g.visible = visible;
      if (!visible) return;
      g.position.set(x, height + 0.4 + Math.abs(Math.sin(t * 3)) * 0.5, z);
      g.rotation.y = t * 1.5;
    },
    dispose() {
      scene.remove(g);
      g.traverse(o => o.geometry?.dispose());
      mat.dispose(); edge.dispose();
    },
  };
}
