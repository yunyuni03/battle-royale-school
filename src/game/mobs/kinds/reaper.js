// 유령사신 (3단계): 멀리 있으면 사슬낫을 던져 끌어당기고, 가까우면 크게 벤다
import { MOB_ACT, RADIUS, collide } from '../../../rules/index.js';
import { act, faceTarget, ready, refresh, toward, windup } from '../brain.js';

export function chase(c) {
  const { scythe, chain } = c.def;
  faceTarget(c, 0.25);

  if (c.d >= chain.min && c.d <= chain.range && ready(c, 'chain', chain.cooldown)) {
    const aim = Math.atan2(c.dx, c.dz);
    c.m.facing = aim;
    act(c.m, MOB_ACT.CHAIN); // 화면: 사슬을 던지는 모습
    c.ai.pending = {
      at: c.now + chain.windup,
      fn: () => {
        const n = refresh(c);
        if (!n) return;
        // 던진 방향 직선 위에 아직 있으면 걸려서 끌려온다
        const ux = Math.sin(aim), uz = Math.cos(aim);
        const along = n.dx * ux + n.dz * uz;
        const side = Math.abs(n.dx * uz - n.dz * ux);
        if (along < 0 || along > chain.range + 0.5 || side > chain.width + RADIUS) return;
        c.game.combat.hurtPlayer(n.targetId, n.target, chain.damage);
        if (n.target.hp <= 0) return;
        const pos = { x: c.m.x + ux * chain.pullTo, z: c.m.z + uz * chain.pullTo };
        collide(pos);
        n.target.x = pos.x; n.target.z = pos.z; n.target.vx = 0; n.target.vz = 0;
        c.ai.next_scythe = Math.min(c.ai.next_scythe ?? 0, c.now + 0.3); // 끌어오면 바로 벤다
      },
    };
    return { mx: 0, mz: 0, speed: 0 };
  }

  if (c.d <= scythe.range && ready(c, 'scythe', scythe.cooldown)) {
    windup(c, scythe.windup, () => {
      act(c.m, MOB_ACT.MELEE);
      const n = refresh(c);
      if (n && n.d <= scythe.range + 0.4) c.game.combat.hurtPlayer(n.targetId, n.target, scythe.damage);
    });
  }
  return toward(c, c.def.run, scythe.range - 0.6);
}
