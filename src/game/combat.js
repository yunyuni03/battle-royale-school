// 전투: 플레이어 공격(근접/원거리), 날아가는 탄, 플레이어가 맞았을 때(방어구 포함)
import {
  RADIUS, RESPAWN_TIME, ARMOR, ARMOR_BREAK_ORDER, MOB_MODE,
  weaponOf, mobOf, inSwing, insideSolid,
} from '../rules/index.js';
import { createShot } from './entities.js';

const HIT_SLACK = 0.5; // 화면에 보이는 위치와 계산 위치의 작은 차이를 감안해 근접 판정을 살짝 너그럽게

export function createCombat(game) {
  let shotCount = 0;
  const shotInfo = new Map(); // shotId -> 화면에 안 보이는 정보 (누가 쐈는지, 피해, 남은 거리...)

  // ---------- 플레이어 공격 ----------
  function attack(id, raw) {
    const p = game.state.players.get(id);
    const ex = game.extra.get(id);
    if (!p || !ex || p.hp <= 0) return;
    const weapon = weaponOf(p.weapon);
    // 쿨다운: 메시지가 몰려 도착할 수 있어 조금 여유를 둔다
    if (game.now < ex.nextAttack) return;
    ex.nextAttack = game.now + weapon.cooldown * 0.8;

    let aim = Number(raw?.aim);
    if (!Number.isFinite(aim)) aim = p.facing;
    aim = Math.atan2(Math.sin(aim), Math.cos(aim));
    p.aim = aim;
    p.atk = (p.atk + 1) % 256;

    if (weapon.shot) {
      fire({ from: 'player', owner: id, kind: p.weapon, x: p.x, z: p.z, aim, weapon, dist: Number(raw?.dist) });
      if (weapon.ammo) {
        p.ammo = Math.max(0, p.ammo - 1);
        if (p.ammo === 0) p.weapon = ''; // 다 쓰면 맨손
      }
      return;
    }
    for (const [mid, m] of game.state.mobs) {
      if (m.mode === MOB_MODE.DEAD) continue;
      if (!inSwing(p, aim, weapon, m, mobOf(m.kind).radius, HIT_SLACK)) continue;
      game.mobs.hurt(mid, weapon.damage, { from: p, by: id, knockback: weapon.knockback, stun: weapon.stun });
    }
  }

  // ---------- 날아가는 탄 ----------
  /**
   * 탄을 쏜다. from: 'player'(몹을 맞힘) 또는 'mob'(플레이어를 맞힘)
   * weapon: { damage, range, knockback, shot: {count, spread, speed, radius, falloff}, fire }
   * weapon.fire 가 있으면 탄이 떨어진 자리에 불 장판을 깐다. dist: 불덩이가 떨어질 거리 (없으면 사거리 끝)
   */
  function fire({ from, owner, kind, x, z, aim, weapon, inaccuracy = 0, dist }) {
    const { count = 1, spread = 0, speed, radius = 0.25, falloff = 0 } = weapon.shot;
    const sp = spread * Math.PI / 180;
    for (let i = 0; i < count; i++) {
      let a = aim + (count > 1 ? -sp / 2 + sp * i / (count - 1) : 0);
      a += (Math.random() * 2 - 1) * inaccuracy;
      const s = createShot();
      s.kind = kind;
      // 몸 바깥에서 출발
      s.x = x + Math.sin(a) * 0.6; s.z = z + Math.cos(a) * 0.6;
      s.vx = Math.sin(a) * speed; s.vz = Math.cos(a) * speed;
      s.t0 = game.state.time;
      const sid = `s${shotCount++}`;
      game.state.shots.set(sid, s);
      shotInfo.set(sid, {
        from, owner, radius, falloff, damage: weapon.damage, knockback: weapon.knockback ?? 0,
        range: weapon.fire && dist > 0 ? Math.max(2, Math.min(weapon.range, dist - 0.6)) : weapon.range,
        fire: weapon.fire, travelled: 0, x: s.x, z: s.z, vx: s.vx, vz: s.vz,
      });
    }
  }

  function removeShot(sid, landed) {
    const info = shotInfo.get(sid);
    game.state.shots.delete(sid);
    shotInfo.delete(sid);
    // 던진 단검은 떨어진 자리에 다시 놓여서 주울 수 있다
    const kind = landed?.kind;
    if (kind === 'dagger' && info) game.items.add('dagger', landed.x, landed.z, 1);
    // 불덩이는 떨어진 자리에 불 장판을 깐다
    if (info?.fire && landed) game.fire.add(info.fire, landed.x, landed.z, info.from === 'player' ? info.owner : null);
  }

  function stepShots(dt) {
    for (const [sid, info] of shotInfo) {
      const kind = game.state.shots.get(sid)?.kind;
      // 빠른 탄이 몸을 뚫고 지나가지 않도록 한 틱을 잘게 나눠 확인
      const stepLen = Math.hypot(info.vx, info.vz) * dt;
      const n = Math.max(1, Math.ceil(stepLen / 0.4));
      let done = false;
      for (let k = 0; k < n && !done; k++) {
        info.x += info.vx * dt / n; info.z += info.vz * dt / n;
        info.travelled += stepLen / n;
        const scale = 1 - info.falloff * Math.min(1, info.travelled / info.range);
        const dmg = Math.max(1, Math.round(info.damage * scale));
        if (info.from === 'player') {
          for (const [mid, m] of game.state.mobs) {
            if (m.mode === MOB_MODE.DEAD) continue;
            if (Math.hypot(m.x - info.x, m.z - info.z) > mobOf(m.kind).radius + info.radius) continue;
            if (info.damage > 0) game.mobs.hurt(mid, dmg, { from: { x: info.x - info.vx, z: info.z - info.vz }, by: info.owner, knockback: info.knockback });
            removeShot(sid, { kind, x: m.x, z: m.z });
            done = true; break;
          }
        } else {
          for (const [pid, p] of game.state.players) {
            if (p.hp <= 0) continue;
            if (Math.hypot(p.x - info.x, p.z - info.z) > RADIUS + info.radius) continue;
            if (info.damage > 0) hurtPlayer(pid, p, dmg);
            removeShot(sid, { kind, x: p.x, z: p.z });
            done = true; break;
          }
        }
        if (done) break;
        if (info.travelled >= info.range) {
          removeShot(sid, { kind, x: info.x, z: info.z });
          done = true;
        } else if (insideSolid(info.x, info.z)) {
          removeShot(sid, { kind, x: info.x - info.vx * dt / n, z: info.z - info.vz * dt / n });
          done = true;
        }
      }
    }
  }

  // ---------- 플레이어가 맞음 ----------
  /** 피해를 준다. 쓰러질 공격이면 방어구 한 부위가 대신 부서지며 막아 준다 */
  function hurtPlayer(id, p, dmg) {
    const ex = game.extra.get(id);
    if (!ex || p.hp <= 0) return;
    ex.lastHurt = game.now;
    if (dmg >= p.hp && p.armor) {
      const piece = ARMOR_BREAK_ORDER.find(k => p.armor & ARMOR[k].bit);
      p.armor &= ~ARMOR[piece].bit;
      return; // 이번 피해는 없던 걸로
    }
    p.hp = Math.max(0, p.hp - dmg);
    if (p.hp <= 0) {
      ex.respawnAt = game.now + RESPAWN_TIME;
      p.vx = 0; p.vz = 0;
      game.items.dropAll(p);
    }
  }

  return { attack, fire, stepShots, hurtPlayer };
}
