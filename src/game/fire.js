// 불 장판: 화염 완드와 불의 마법사가 깐다.
// 사이오닉 스톰처럼 장판 안에 있으면 일정 간격으로 피해를 받고, 여러 장판이 겹쳐도 한 번만 들어간다.
import { FIRE_ZONES, MOB_MODE, RADIUS, mobOf } from '../rules/index.js';
import { createFireZone } from './entities.js';

export function createFire(game) {
  let count = 0;
  const ends = new Map();     // zoneId -> 꺼지는 시각
  const nextBurn = new Map(); // 대상 id -> 다음에 피해를 받을 수 있는 시각 (겹쳐도 한 번만)

  /** (x, z) 에 kind 장판을 깐다. owner: 깐 플레이어 (몹이 쫓아갈 대상) */
  function add(kind, x, z, owner) {
    const def = FIRE_ZONES[kind];
    if (!def) return;
    const f = createFireZone();
    f.kind = kind; f.x = x; f.z = z; f.t0 = game.state.time;
    const id = `f${count++}`;
    game.state.fires.set(id, f);
    ends.set(id, { at: game.now + def.duration, owner });
  }

  /** 대상(target, 반지름 r)이 hurts 쪽을 다치게 하는 장판 안에 있으면 그 장판 정보를 돌려준다 */
  function zoneAt(target, r, hurts) {
    for (const [id, f] of game.state.fires) {
      const def = FIRE_ZONES[f.kind];
      if (def.hurts !== hurts) continue;
      if (Math.hypot(target.x - f.x, target.z - f.z) <= def.radius + r * 0.5) return { def, owner: ends.get(id)?.owner };
    }
    return null;
  }

  /** 겹쳐도 tick 마다 한 번만 피해 */
  function canBurn(key, def) {
    if (game.now < (nextBurn.get(key) ?? 0)) return false;
    nextBurn.set(key, game.now + def.tick);
    return true;
  }

  function tick() {
    for (const [id, e] of ends) {
      if (game.now >= e.at) { game.state.fires.delete(id); ends.delete(id); }
    }
    if (ends.size === 0) return;
    for (const [pid, p] of game.state.players) {
      if (p.hp <= 0) continue;
      const z = zoneAt(p, RADIUS, 'player');
      if (z && canBurn(pid, z.def)) game.combat.hurtPlayer(pid, p, z.def.damage);
    }
    for (const [mid, m] of game.state.mobs) {
      if (m.mode === MOB_MODE.DEAD) continue;
      const z = zoneAt(m, mobOf(m.kind).radius, 'mob');
      if (z && canBurn(mid, z.def)) game.mobs.hurt(mid, z.def.damage, { by: z.owner, flinch: false });
    }
  }

  function forget(key) { nextBurn.delete(key); }

  return { add, tick, forget };
}
