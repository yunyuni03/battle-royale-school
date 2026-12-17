// 늑대인간 (2단계): 멀리 있으면 확 덮쳐 오고, 붙으면 두 번 연속 할퀸다
import { MOB_ACT } from '../../../rules/index.js';
import { act, faceTarget, ready, refresh, toward } from '../brain.js';

export function chase(c) {
  const { claw, lunge } = c.def;
  const ai = c.ai;

  // 덮치는 중: 정한 방향으로 빠르게
  if (ai.lungeUntil > c.now) return { mx: ai.lx, mz: ai.lz, speed: lunge.speed };

  faceTarget(c, 0.4);
  if (c.d >= lunge.min && c.d <= lunge.max && ready(c, 'lunge', lunge.cooldown)) {
    ai.lungeUntil = c.now + lunge.time;
    ai.lx = c.dx / c.d; ai.lz = c.dz / c.d;
    act(c.m, MOB_ACT.WINDUP); // 화면: 몸을 웅크렸다 튀어나감
    return { mx: ai.lx, mz: ai.lz, speed: lunge.speed };
  }

  if (c.d <= claw.range && ready(c, 'claw', claw.cooldown)) {
    act(c.m, MOB_ACT.MELEE);
    c.game.combat.hurtPlayer(c.targetId, c.target, claw.damage);
    // 연속 할퀴기: 조금 뒤에 한 번 더 (그때도 가까이 있으면 맞음)
    let left = claw.combo - 1;
    const again = () => {
      const n = refresh(c);
      if (!n || left-- <= 0) return;
      act(c.m, MOB_ACT.MELEE);
      if (n.d <= claw.range + 0.3) c.game.combat.hurtPlayer(n.targetId, n.target, claw.damage);
      if (left > 0) ai.pending = { at: c.game.now + claw.comboGap, fn: again };
    };
    ai.pending = { at: c.now + claw.comboGap, fn: again };
  }
  return toward(c, c.def.run, claw.range - 0.35);
}
