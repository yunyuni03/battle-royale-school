// 몹 관리: 만들기, 맞기, 쓰러지면 무기 떨어뜨리기, 다시 나타나기, 매 틱 움직이기.
// 몹마다 다른 공격 방식은 kinds/ 폴더에, 공통 도우미는 brain.js 에 있다.
import { MOB_MODE, RADIUS, mobOf, collideCircle } from '../../rules/index.js';
import { createMob } from '../entities.js';
import { turnTo, pushApart } from '../geometry.js';
import { BEHAVIORS } from './kinds/index.js';

export function createMobs(game) {
  const ais = new Map(); // mobId -> 화면에 안 보이는 상태
  let count = 0;

  function add(kind, home) {
    const def = mobOf(kind);
    const m = createMob();
    m.kind = kind;
    m.x = home.x; m.z = home.z; m.facing = Math.random() * Math.PI * 2;
    m.hp = def.hp; m.mode = MOB_MODE.ROAM; m.act = 0; m.actKind = 0;
    const id = `m${count++}`;
    game.state.mobs.set(id, m);
    ais.set(id, {
      def, home: { x: home.x, z: home.z }, tx: home.x, tz: home.z, idleUntil: Math.random() * 3,
      target: null, stunUntil: 0, respawnAt: 0, kx: 0, kz: 0, pending: null,
    });
    return id;
  }

  /** 레벨의 몹과 보스를 놓는다. list: [{kind, x, z}] */
  function spawnAll(list) {
    for (const h of list) add(h.kind, h);
  }

  /** 몹이 맞음. from: 때린 위치(밀려날 방향), by: 때린 플레이어, knockback 음수면 끌려옴, flinch: 멈칫하는지 */
  function hurt(id, dmg, { from, by, knockback = 0, stun = 0, flinch = true } = {}) {
    const m = game.state.mobs.get(id), ai = ais.get(id);
    if (!m || !ai || m.mode === MOB_MODE.DEAD) return;
    m.hp = Math.max(0, m.hp - dmg);
    if (from && !ai.def.stationary) {
      const dx = m.x - from.x, dz = m.z - from.z;
      const l = Math.hypot(dx, dz) || 1;
      ai.kx = dx / l * knockback * 8; ai.kz = dz / l * knockback * 8;
    }
    if (flinch) ai.stunUntil = Math.max(ai.stunUntil, game.now + 0.25 + stun);
    if (stun > 0) ai.pending = null; // 크게 멈칫하면 준비하던 공격이 취소된다
    if (by && game.state.players.has(by) && !ai.def.stationary) ai.target = by; // 때린 사람을 쫓아간다
    if (m.hp <= 0) {
      m.mode = MOB_MODE.DEAD;
      ai.respawnAt = game.now + ai.def.respawn;
      ai.target = null; ai.pending = null;
      // 몹마다 정해진 무기를 항상 떨어뜨린다
      if (ai.def.drop) game.items.add(ai.def.drop, m.x, m.z, undefined, game.items.DROP_LIFETIME);
      game.mission?.mobDied(id, m);
    } else if (!ai.def.stationary) {
      m.mode = MOB_MODE.CHASE;
    }
  }

  function step(id, m, ai) {
    const { def } = ai;
    const now = game.now;
    if (m.mode === MOB_MODE.DEAD) {
      if (now >= ai.respawnAt) {
        m.x = ai.home.x; m.z = ai.home.z; m.hp = def.hp; m.mode = MOB_MODE.ROAM;
        ai.target = null; ai.idleUntil = now + 1; ai.pending = null; ai.kx = ai.kz = 0;
      }
      return;
    }

    // 보스처럼 가만히 있는 몹: 움직이지 않고, 플레이어가 몸을 뚫고 지나가지 못하게만 한다
    if (def.stationary) {
      for (const p of game.state.players.values()) {
        if (p.hp > 0) pushApart(p, m, def.radius + RADIUS);
      }
      return;
    }

    // 넉백 (음수면 끌려옴)
    if (ai.kx || ai.kz) {
      m.x += ai.kx * game.dt; m.z += ai.kz * game.dt;
      const k = Math.exp(-game.dt * 12);
      ai.kx *= k; ai.kz *= k;
      if (Math.hypot(ai.kx, ai.kz) < 0.05) ai.kx = ai.kz = 0;
    }

    // 목표 정하기: 쫓던 사람이 쓰러졌거나 집에서 너무 멀어지면 포기
    let target = ai.target ? game.state.players.get(ai.target) : null;
    const fromHome = Math.hypot(m.x - ai.home.x, m.z - ai.home.z);
    if (target && (target.hp <= 0 || fromHome > def.leash)) { target = null; ai.target = null; ai.pending = null; }
    if (!target && fromHome < def.leash - 4) {
      let bestD = def.aggro;
      for (const [pid, p] of game.state.players) {
        if (p.hp <= 0) continue;
        const d = Math.hypot(p.x - m.x, p.z - m.z);
        if (d < bestD) { bestD = d; target = p; ai.target = pid; }
      }
    }

    let mv = { mx: 0, mz: 0, speed: 0 };
    if (now < ai.stunUntil) {
      // 멈칫
    } else if (ai.pending) {
      // 공격 준비 중: 제자리에서 기다렸다가 실행
      if (now >= ai.pending.at) { const fn = ai.pending.fn; ai.pending = null; fn(); }
    } else if (target) {
      m.mode = MOB_MODE.CHASE;
      const dx = target.x - m.x, dz = target.z - m.z;
      mv = BEHAVIORS[m.kind].chase({ game, m, ai, def, now, target, targetId: ai.target, dx, dz, d: Math.hypot(dx, dz) });
    } else {
      m.mode = MOB_MODE.ROAM;
      mv = roam(m, ai, fromHome);
    }

    const bx = m.x, bz = m.z;
    m.x += mv.mx * mv.speed * game.dt; m.z += mv.mz * mv.speed * game.dt;

    // 플레이어나 다른 몹과 겹치지 않게
    for (const p of game.state.players.values()) {
      if (p.hp > 0) pushApart(m, p, def.radius + RADIUS);
    }
    for (const [oid, o] of game.state.mobs) {
      if (oid !== id && o.mode !== MOB_MODE.DEAD) pushApart(m, o, def.radius + mobOf(o.kind).radius);
    }
    const pos = { x: m.x, z: m.z };
    collideCircle(pos, def.radius);
    m.x = pos.x; m.z = pos.z;

    // 돌아다니다 장애물에 막혀 거의 못 움직였으면 집으로
    if (!target && mv.speed > 0 && Math.hypot(m.x - bx, m.z - bz) < mv.speed * game.dt * 0.2) {
      ai.tx = ai.home.x; ai.tz = ai.home.z;
      if (Math.hypot(m.x - ai.home.x, m.z - ai.home.z) < 1) ai.idleUntil = now + 1;
    }
  }

  /** 집 주변을 어슬렁: 목적지로 걷다가 도착하면 잠깐 쉬고 새 목적지 */
  function roam(m, ai, fromHome) {
    const { def } = ai;
    const dx = ai.tx - m.x, dz = ai.tz - m.z;
    const d = Math.hypot(dx, dz);
    if (game.now < ai.idleUntil) return { mx: 0, mz: 0, speed: 0 };
    if (d < 0.4) {
      ai.idleUntil = game.now + 1.5 + Math.random() * 3;
      const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * def.roam;
      ai.tx = ai.home.x + Math.sin(a) * r; ai.tz = ai.home.z + Math.cos(a) * r;
      return { mx: 0, mz: 0, speed: 0 };
    }
    m.facing = turnTo(m.facing, Math.atan2(dx, dz), 0.15);
    const speed = fromHome > def.roam + 2 ? def.run * 0.6 : def.walk; // 멀리 왔으면 서둘러 돌아감
    return { mx: dx / d, mz: dz / d, speed };
  }

  function tick() {
    for (const [id, m] of game.state.mobs) step(id, m, ais.get(id));
  }

  return { add, spawnAll, hurt, tick, ai: id => ais.get(id) };
}
