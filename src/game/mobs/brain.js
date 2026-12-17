// 몹 행동에 공통으로 쓰는 도우미. 몹 종류별 파일(kinds/)이 이걸 조합해 행동을 만든다.
//
// 몹 종류 파일은 chase(c) 하나를 내보낸다. 쫓는 대상이 있을 때 매 틱 불리고,
// 이번 틱에 움직일 방향과 속도 { mx, mz, speed } 를 돌려준다.
// c = { game, m(화면에 보이는 몹), ai(화면에 안 보이는 상태), def(MOBS 의 능력치), now,
//       target(쫓는 플레이어), targetId, dx, dz, d(대상까지 거리) }
import { MOB_ACT } from '../../rules/index.js';
import { turnTo } from '../geometry.js';

export const STOP = { mx: 0, mz: 0, speed: 0 };

/** 대상 쪽으로 speed 만큼 (stopDist 안이면 멈춤) */
export function toward(c, speed, stopDist = 0) {
  if (c.d <= stopDist || c.d < 1e-4) return STOP;
  return { mx: c.dx / c.d, mz: c.dz / c.d, speed };
}

/** 대상과 거리를 dist 근처로 유지 (가까우면 물러나고 멀면 다가감, 적당하면 옆으로 살살) */
export function keepDistance(c, dist, speed) {
  if (c.d < 1e-4) return STOP;
  const ux = c.dx / c.d, uz = c.dz / c.d;
  if (c.d < dist - 1.5) return { mx: -ux, mz: -uz, speed: speed * 0.8 };
  if (c.d > dist + 1.5) return { mx: ux, mz: uz, speed };
  const side = c.ai.strafe ?? (c.ai.strafe = Math.random() < 0.5 ? 1 : -1);
  return { mx: uz * side, mz: -ux * side, speed: c.def.walk * 0.6 };
}

/** 대상을 바라본다 */
export function faceTarget(c, k = 0.35) {
  c.m.facing = turnTo(c.m.facing, Math.atan2(c.dx, c.dz), k);
}

/** 화면에 동작을 알린다 (act 숫자가 바뀌면 화면이 그 동작을 재생) */
export function act(m, kind) {
  m.actKind = kind;
  m.act = (m.act + 1) % 256;
}

/**
 * delay 초 뒤에 fn 을 실행한다 (공격 준비 동작). 그 사이 몹은 제자리에 서 있고,
 * 프라이팬 등에 맞아 멈칫하면 취소된다.
 */
export function windup(c, delay, fn) {
  act(c.m, MOB_ACT.WINDUP);
  c.ai.pending = { at: c.now + delay, fn };
}

/** 지금 쫓는 대상이 살아 있으면 c 를 새로 계산해서 돌려준다 (준비 동작이 끝난 순간용) */
export function refresh(c) {
  const t = c.game.state.players.get(c.targetId);
  if (!t || t.hp <= 0) return null;
  const dx = t.x - c.m.x, dz = t.z - c.m.z;
  return { ...c, target: t, dx, dz, d: Math.hypot(dx, dz) };
}

/** 쿨다운이 끝났는지 확인하고, 끝났으면 다시 건다 */
export function ready(c, name, cooldown) {
  const key = `next_${name}`;
  if (c.now < (c.ai[key] ?? 0)) return false;
  c.ai[key] = c.now + cooldown;
  return true;
}
