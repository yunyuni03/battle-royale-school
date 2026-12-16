// 내 캐릭터 예측/보정: 서버 응답을 기다리지 않고 먼저 움직이고, 서버 결과가 오면 맞춘다
import { stepPlayer } from '@brs/shared';
import { lerpAngle } from './interpolation.js';

const MAX_PENDING = 120;
const SNAP_DIST = 3; // 이보다 크게 틀어지면(순간이동 등) 부드럽게 말고 바로 맞춘다

export function createPrediction() {
  const me = {
    pred: null,            // 예측한 내 상태 {x,z,vx,vz,facing}
    prev: null,            // 바로 전 틱의 내 상태 (틱 사이를 화면 프레임마다 이어 그리기용)
    pending: [],           // 서버가 아직 처리하지 않은 내 입력
    seq: 0,
    error: { x: 0, z: 0 }, // 보정할 때 화면이 튀지 않도록 남겨두는 차이
  };

  return {
    me,
    /** 서버에 내 플레이어가 처음 생겼을 때 */
    start(player) {
      me.pred = { x: player.x, z: player.z, vx: 0, vz: 0, facing: player.facing };
      me.prev = { ...me.pred };
    },
    /** 고정 틱마다: 입력에 번호를 붙여 기억하고 내 캐릭터를 한 틱 움직인다. 보낼 입력을 돌려준다 */
    step(input) {
      const i = { s: ++me.seq, ...input };
      me.pending.push(i);
      if (me.pending.length > MAX_PENDING) me.pending.shift();
      me.prev = { ...me.pred };
      stepPlayer(me.pred, i);
      return i;
    },
    /** 서버가 확정한 위치에서, 아직 처리 안 된 입력을 다시 적용해 내 위치를 맞춘다 */
    reconcile(sp) {
      const before = { x: me.pred.x, z: me.pred.z };
      me.pending = me.pending.filter(i => i.s > sp.seq);
      const p = { x: sp.x, z: sp.z, vx: sp.vx, vz: sp.vz, facing: sp.facing };
      for (const i of me.pending) stepPlayer(p, i);
      me.error.x += before.x - p.x;
      me.error.z += before.z - p.z;
      // 바로 전 틱 상태도 같은 만큼 옮겨서, 틱 사이 이어 그리기가 어긋나지 않게 한다
      me.prev.x += p.x - before.x;
      me.prev.z += p.z - before.z;
      if (Math.hypot(me.error.x, me.error.z) > SNAP_DIST) {
        me.error.x = me.error.z = 0;
        me.prev = { ...p };
      }
      me.pred = p;
    },
    /**
     * 화면에 그릴 내 모습 {x, z, facing, speed}.
     * 게임 계산은 1/30초 단위라서 그대로 그리면 60Hz 이상 모니터에서 30fps처럼 끊겨 보인다.
     * 그래서 전 틱과 이번 틱 사이를 alpha(0~1, 다음 틱까지 얼마나 왔는지)만큼 이어서 그린다.
     */
    renderPos(dt, alpha) {
      const k = Math.exp(-dt * 12);
      me.error.x *= k; me.error.z *= k;
      const a = me.prev, b = me.pred;
      const f = Math.max(0, Math.min(1, alpha));
      return {
        x: a.x + (b.x - a.x) * f + me.error.x,
        z: a.z + (b.z - a.z) * f + me.error.z,
        facing: lerpAngle(a.facing, b.facing, f),
        speed: Math.hypot(a.vx + (b.vx - a.vx) * f, a.vz + (b.vz - a.vz) * f),
      };
    },
  };
}
