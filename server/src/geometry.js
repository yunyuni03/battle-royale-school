// 서버에서 쓰는 작은 계산 도우미

/** 각도 a 를 target 쪽으로 k(0~1)만큼 돌린다 */
export function turnTo(a, target, k) {
  let diff = target - a;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const r = a + diff * k;
  return Math.atan2(Math.sin(r), Math.cos(r));
}

/** a 를 b 에서 최소 dist 만큼 떨어뜨린다 (a 만 움직임) */
export function pushApart(a, b, dist) {
  const dx = a.x - b.x, dz = a.z - b.z;
  const d = Math.hypot(dx, dz);
  if (d >= dist) return;
  if (d < 1e-4) { a.x += dist; return; }
  a.x += dx / d * (dist - d); a.z += dz / d * (dist - d);
}
