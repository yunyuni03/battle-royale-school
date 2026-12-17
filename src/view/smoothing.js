// 틱 사이 이어 그리기: 게임 계산은 1/30초 단위라서 그대로 그리면 60Hz 이상 모니터에서 끊겨 보인다.
// 그래서 물체마다 바로 전 틱의 위치를 기억해 두고, 전 틱과 이번 틱 사이를
// alpha(0~1, 다음 틱까지 얼마나 왔는지)만큼 이어서 그린다.
import { TICK_DT } from '../rules/index.js';

const TELEPORT_DIST = 3; // 한 틱에 이보다 멀리 움직이면 순간이동(부활, 사슬 등)으로 보고 바로 옮긴다

/** 각도 a → b 를 f(0~1)만큼, 짧은 방향으로 돌린다 */
export function lerpAngle(a, b, f) {
  let d = b - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return a + d * f;
}

export function createSmoother() {
  const prev = new Map(); // 물체 -> 바로 전 틱의 { x, z, facing }

  return {
    /** 틱을 진행하기 직전에, 이어 그릴 물체들의 지금 위치를 기억한다 */
    capture(objects) {
      for (const o of objects) prev.set(o, { x: o.x, z: o.z, facing: o.facing });
    },
    /** 화면에 그릴 모습 { x, z, facing, speed } */
    sample(o, alpha) {
      const a = prev.get(o);
      const moved = a ? Math.hypot(o.x - a.x, o.z - a.z) : 0;
      if (!a || moved > TELEPORT_DIST) return { x: o.x, z: o.z, facing: o.facing, speed: 0 };
      const f = Math.max(0, Math.min(1, alpha));
      return {
        x: a.x + (o.x - a.x) * f,
        z: a.z + (o.z - a.z) * f,
        facing: lerpAngle(a.facing, o.facing, f),
        speed: moved / TICK_DT,
      };
    },
    forget(o) { prev.delete(o); },
  };
}
