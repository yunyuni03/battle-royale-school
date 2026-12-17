// 늑대 (1단계): 쫓아와서 문다. 아무것도 떨어뜨리지 않는 방해꾼
import { MOB_ACT } from '../../../rules/index.js';
import { act, faceTarget, ready, toward } from '../brain.js';

export function chase(c) {
  const { bite } = c.def;
  faceTarget(c, 0.35);
  if (c.d <= bite.range && ready(c, 'bite', bite.cooldown)) {
    act(c.m, MOB_ACT.MELEE);
    c.game.combat.hurtPlayer(c.targetId, c.target, bite.damage);
  }
  return toward(c, c.def.run, bite.range - 0.25);
}
