// 불의 마법사 (2단계): 거리를 벌리며 불덩이를 던져 대상 발밑에 불 장판을 깔고, 너무 가까이 붙으면 순간이동해서 도망간다
import { MOB_ACT, collideCircle } from '../../../rules/index.js';
import { act, faceTarget, keepDistance, ready, refresh, windup } from '../brain.js';

export function chase(c) {
  const { fireball, blink } = c.def;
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
    c.ai.next_fireball = Math.max(c.ai.next_fireball ?? 0, c.now + 0.6); // 나타나자마자 쏘지는 않음
    return { mx: 0, mz: 0, speed: 0 };
  }

  if (c.d <= fireball.range && ready(c, 'fireball', fireball.cooldown)) {
    windup(c, fireball.windup, () => {
      const n = refresh(c);
      if (!n) return;
      act(c.m, MOB_ACT.SHOOT);
      const aim = Math.atan2(n.dx, n.dz);
      c.m.facing = aim;
      // 대상이 지금 서 있는 곳에 떨어진다 (피하려면 움직여야 함)
      c.game.combat.fire({
        from: 'mob', kind: 'fireball', x: c.m.x, z: c.m.z, aim, dist: n.d + 0.6,
        weapon: { damage: 0, range: fireball.range + 1, fire: fireball.fire, shot: { speed: fireball.speed, radius: 0.35 } },
      });
    });
  }
  return keepDistance(c, c.def.keepDist, c.def.run);
}
