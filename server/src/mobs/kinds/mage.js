// 마법사 (2단계): 거리를 벌리며 마법탄을 쏘고, 너무 가까이 붙으면 순간이동해서 도망간다
import { MOB_ACT, collideCircle } from '@brs/shared';
import { act, faceTarget, keepDistance, ready, refresh, windup } from '../brain.js';

export function chase(c) {
  const { bolt, blink } = c.def;
  faceTarget(c, 0.3);

  if (c.d < blink.near && ready(c, 'blink', blink.cooldown)) {
    // 대상 반대쪽(조금 비틀어서)으로 순간이동. 집에서 너무 멀어지지 않게
    const away = Math.atan2(-c.dx, -c.dz) + (Math.random() - 0.5) * 1.6;
    const pos = { x: c.target.x + Math.sin(away) * blink.dist, z: c.target.z + Math.cos(away) * blink.dist };
    const hx = pos.x - c.ai.home.x, hz = pos.z - c.ai.home.z, hd = Math.hypot(hx, hz);
    const maxHome = c.def.leash - 5;
    if (hd > maxHome) { pos.x = c.ai.home.x + hx / hd * maxHome; pos.z = c.ai.home.z + hz / hd * maxHome; }
    collideCircle(pos, c.def.radius);
    c.m.x = pos.x; c.m.z = pos.z;
    act(c.m, MOB_ACT.BLINK);
    c.ai.next_bolt = Math.max(c.ai.next_bolt ?? 0, c.now + 0.6); // 나타나자마자 쏘지는 않음
    return { mx: 0, mz: 0, speed: 0 };
  }

  if (c.d <= bolt.range && ready(c, 'bolt', bolt.cooldown)) {
    windup(c, bolt.windup, () => {
      const n = refresh(c);
      if (!n) return;
      act(c.m, MOB_ACT.SHOOT);
      const aim = Math.atan2(n.dx, n.dz);
      c.m.facing = aim;
      c.room.combat.fire({
        from: 'mob', kind: 'darkbolt', x: c.m.x, z: c.m.z, aim,
        weapon: { damage: bolt.damage, range: bolt.range + 2, shot: { speed: bolt.speed, radius: 0.35 } },
      });
    });
  }
  return keepDistance(c, c.def.keepDist, c.def.run);
}
