// 약탈자 (1단계): 거리를 두고 엽총을 쏜다. 조준 시간이 길고 탄이 많이 퍼진다
import { MOB_ACT } from '../../../rules/index.js';
import { act, faceTarget, keepDistance, ready, refresh, windup } from '../brain.js';

export function chase(c) {
  const { gun } = c.def;
  faceTarget(c, 0.25);
  if (c.d <= gun.range && ready(c, 'gun', gun.cooldown)) {
    windup(c, gun.windup, () => {
      const n = refresh(c);
      if (!n) return;
      act(c.m, MOB_ACT.SHOOT);
      const aim = Math.atan2(n.dx, n.dz);
      c.m.facing = aim;
      c.game.combat.fire({
        from: 'mob', kind: 'pellet', x: c.m.x, z: c.m.z, aim, inaccuracy: gun.inaccuracy,
        weapon: { damage: gun.damage, range: gun.range + 2, shot: { count: gun.count, spread: gun.spread, speed: gun.speed, radius: 0.2 } },
      });
    });
  }
  return keepDistance(c, c.def.keepDist, c.def.run);
}
