import { Room } from '@colyseus/core';
import {
  MAX_PLAYERS, TICK_DT, ZONE_CYCLE, SHIRT_COLORS, RADIUS,
  PLAYER_HP, RESPAWN_TIME, REGEN_DELAY, REGEN_RATE,
  WEAPON_SPAWNS, weaponOf, findPickup, inSwing,
  WOLF, WOLF_HOMES, collideCircle,
  sanitizeInput, stepPlayer, spawnPoint,
} from '@brs/shared';
import { BattleState, Player, Item, Wolf, WOLF_MODE } from './state.js';

const MAX_QUEUE = 8;          // 밀린 입력은 이만큼만 보관
const MAX_STEPS_PER_TICK = 2; // 한 틱에 처리할 입력 수 (스피드핵 방지)
const HIT_SLACK = 0.5;        // 네트워크 지연을 감안해 공격 판정을 살짝 너그럽게

export class BattleRoom extends Room {
  maxClients = MAX_PLAYERS;
  maxMessagesPerSecond = 90;
  patchRate = 1000 / 20; // 1초에 20번 상태 전송

  onCreate() {
    this.state = new BattleState();
    this.state.zoneTime = ZONE_CYCLE;
    this.inputs = new Map(); // sessionId -> 입력 큐
    this.extra = new Map();  // sessionId -> 동기화하지 않는 서버 전용 값
    this.wolfAi = new Map(); // wolfId -> 늑대 AI 상태
    this.spawnCount = 0;
    this.itemCount = 0;
    this.now = 0;            // 방이 만들어진 뒤 흐른 시간 (초)

    for (const s of WEAPON_SPAWNS) this.addItem(s.kind, s.x, s.z);
    WOLF_HOMES.forEach((home, i) => this.addWolf(`w${i}`, home));

    this.onMessage('input', (client, raw) => {
      const q = this.inputs.get(client.sessionId);
      if (!q) return;
      q.push(sanitizeInput(raw));
      if (q.length > MAX_QUEUE) q.splice(0, q.length - MAX_QUEUE);
    });
    this.onMessage('interact', client => this.pickup(client.sessionId));
    this.onMessage('attack', (client, raw) => this.attack(client.sessionId, raw));

    this.setSimulationInterval(() => this.tick(), TICK_DT * 1000);
  }

  onJoin(client, options) {
    const p = new Player();
    const name = String(options?.name ?? '').trim().slice(0, 12);
    p.name = name || `학생${Math.floor(Math.random() * 900 + 100)}`;
    p.color = this.spawnCount % SHIRT_COLORS.length;
    const sp = spawnPoint(this.spawnCount++);
    p.x = sp.x; p.z = sp.z; p.vx = 0; p.vz = 0; p.facing = 0; p.seq = 0;
    p.hp = PLAYER_HP; p.weapon = ''; p.atk = 0; p.aim = 0;
    this.state.players.set(client.sessionId, p);
    this.inputs.set(client.sessionId, []);
    this.extra.set(client.sessionId, { nextAttack: 0, lastHurt: -99, respawnAt: 0 });
    console.log(`[입장] ${p.name} (${this.clients.length}명)`);
  }

  onLeave(client) {
    const p = this.state.players.get(client.sessionId);
    if (p?.weapon) this.addItem(p.weapon, p.x, p.z); // 들고 있던 무기는 그 자리에 떨어진다
    this.state.players.delete(client.sessionId);
    this.inputs.delete(client.sessionId);
    this.extra.delete(client.sessionId);
    console.log(`[퇴장] ${p?.name} (${this.clients.length}명)`);
  }

  // ---------- 무기 ----------
  addItem(kind, x, z) {
    const it = new Item();
    it.kind = kind;
    const pos = { x, z };
    collideCircle(pos, 0.4);
    it.x = pos.x; it.z = pos.z;
    this.state.items.set(`i${this.itemCount++}`, it);
  }

  /** 가장 가까운 무기를 줍는다. 이미 들고 있으면 바꿔 들고 원래 무기는 내려놓는다 */
  pickup(id) {
    const p = this.state.players.get(id);
    if (!p || p.hp <= 0) return;
    const found = findPickup(p, this.state.items);
    if (!found) return;
    const [itemId, it] = found;
    const kind = it.kind, x = it.x, z = it.z;
    this.state.items.delete(itemId);
    if (p.weapon) this.addItem(p.weapon, x, z);
    p.weapon = kind;
  }

  attack(id, raw) {
    const p = this.state.players.get(id);
    const ex = this.extra.get(id);
    if (!p || !ex || p.hp <= 0) return;
    const weapon = weaponOf(p.weapon);
    // 쿨다운: 메시지가 몰려 도착할 수 있어 조금 여유를 둔다
    if (this.now < ex.nextAttack) return;
    ex.nextAttack = this.now + weapon.cooldown * 0.8;

    let aim = Number(raw?.aim);
    if (!Number.isFinite(aim)) aim = p.facing;
    aim = Math.atan2(Math.sin(aim), Math.cos(aim));
    p.aim = aim;
    p.atk = (p.atk + 1) % 256;

    for (const [wid, w] of this.state.wolves) {
      if (w.mode === WOLF_MODE.DEAD) continue;
      if (!inSwing(p, aim, weapon, w, WOLF.radius, HIT_SLACK)) continue;
      this.hurtWolf(wid, w, weapon, p, id);
    }
  }

  // ---------- 늑대 ----------
  addWolf(id, home) {
    const w = new Wolf();
    w.x = home.x; w.z = home.z; w.facing = Math.random() * Math.PI * 2;
    w.hp = WOLF.hp; w.mode = WOLF_MODE.ROAM; w.bite = 0;
    this.state.wolves.set(id, w);
    this.wolfAi.set(id, {
      home, tx: home.x, tz: home.z, idleUntil: Math.random() * 3,
      target: null, nextBite: 0, stunUntil: 0, respawnAt: 0, kx: 0, kz: 0,
    });
  }

  hurtWolf(wid, w, weapon, attacker, attackerId) {
    const ai = this.wolfAi.get(wid);
    w.hp = Math.max(0, w.hp - weapon.damage);
    // 맞은 방향으로 밀려나고 잠깐 멈칫
    const dx = w.x - attacker.x, dz = w.z - attacker.z;
    const l = Math.hypot(dx, dz) || 1;
    ai.kx = dx / l * weapon.knockback * 8; ai.kz = dz / l * weapon.knockback * 8;
    ai.stunUntil = this.now + 0.25;
    ai.target = attackerId; // 때린 사람을 쫓아간다
    if (w.hp <= 0) {
      w.mode = WOLF_MODE.DEAD;
      ai.respawnAt = this.now + WOLF.respawn;
      ai.target = null;
    } else {
      w.mode = WOLF_MODE.CHASE;
    }
  }

  stepWolf(wid, w) {
    const ai = this.wolfAi.get(wid);
    if (w.mode === WOLF_MODE.DEAD) {
      if (this.now >= ai.respawnAt) {
        w.x = ai.home.x; w.z = ai.home.z; w.hp = WOLF.hp; w.mode = WOLF_MODE.ROAM;
        ai.target = null; ai.idleUntil = this.now + 1;
      }
      return;
    }

    // 넉백
    if (ai.kx || ai.kz) {
      w.x += ai.kx * TICK_DT; w.z += ai.kz * TICK_DT;
      const k = Math.exp(-TICK_DT * 12);
      ai.kx *= k; ai.kz *= k;
      if (Math.hypot(ai.kx, ai.kz) < 0.05) ai.kx = ai.kz = 0;
    }

    // 목표 정하기: 쫓던 사람이 사라졌거나 너무 멀어지면 포기
    let target = ai.target ? this.state.players.get(ai.target) : null;
    const fromHome = Math.hypot(w.x - ai.home.x, w.z - ai.home.z);
    if (target && (target.hp <= 0 || fromHome > WOLF.leash)) { target = null; ai.target = null; }
    if (!target && fromHome < WOLF.leash - 4) {
      let bestD = WOLF.aggro;
      for (const [pid, p] of this.state.players) {
        if (p.hp <= 0) continue;
        const d = Math.hypot(p.x - w.x, p.z - w.z);
        if (d < bestD) { bestD = d; target = p; ai.target = pid; }
      }
    }

    let mx = 0, mz = 0, speed = 0;
    if (this.now < ai.stunUntil) {
      // 멈칫
    } else if (target) {
      w.mode = WOLF_MODE.CHASE;
      const dx = target.x - w.x, dz = target.z - w.z;
      const d = Math.hypot(dx, dz);
      w.facing = turnTo(w.facing, Math.atan2(dx, dz), 0.35);
      if (d > WOLF.biteRange - 0.25) { mx = dx / d; mz = dz / d; speed = WOLF.run; }
      if (d <= WOLF.biteRange && this.now >= ai.nextBite) {
        ai.nextBite = this.now + WOLF.biteCooldown;
        w.bite = (w.bite + 1) % 256;
        this.hurtPlayer(ai.target, target, WOLF.biteDamage);
      }
    } else {
      w.mode = WOLF_MODE.ROAM;
      // 집 주변을 어슬렁: 목적지로 걷다가 도착하면 잠깐 쉬고 새 목적지
      const dx = ai.tx - w.x, dz = ai.tz - w.z;
      const d = Math.hypot(dx, dz);
      if (this.now < ai.idleUntil) {
        // 쉬는 중
      } else if (d < 0.4) {
        ai.idleUntil = this.now + 1.5 + Math.random() * 3;
        const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * WOLF.roam;
        ai.tx = ai.home.x + Math.sin(a) * r; ai.tz = ai.home.z + Math.cos(a) * r;
      } else {
        mx = dx / d; mz = dz / d;
        speed = fromHome > WOLF.roam + 2 ? WOLF.run * 0.6 : WOLF.walk; // 멀리 왔으면 서둘러 돌아감
        w.facing = turnTo(w.facing, Math.atan2(dx, dz), 0.15);
      }
    }

    const bx = w.x, bz = w.z;
    w.x += mx * speed * TICK_DT; w.z += mz * speed * TICK_DT;

    // 플레이어나 다른 늑대와 겹치지 않게
    for (const p of this.state.players.values()) {
      if (p.hp <= 0) continue;
      pushApart(w, p, WOLF.radius + RADIUS);
    }
    for (const [oid, o] of this.state.wolves) {
      if (oid === wid || o.mode === WOLF_MODE.DEAD) continue;
      pushApart(w, o, WOLF.radius * 2);
    }
    const pos = { x: w.x, z: w.z };
    collideCircle(pos, WOLF.radius);
    w.x = pos.x; w.z = pos.z;

    // 장애물에 막혀 거의 못 움직였으면 다른 곳으로
    if (!target && speed > 0 && Math.hypot(w.x - bx, w.z - bz) < speed * TICK_DT * 0.2) {
      ai.tx = ai.home.x; ai.tz = ai.home.z;
      if (Math.hypot(w.x - ai.home.x, w.z - ai.home.z) < 1) ai.idleUntil = this.now + 1;
    }
  }

  hurtPlayer(id, p, dmg) {
    const ex = this.extra.get(id);
    if (!ex || p.hp <= 0) return;
    p.hp = Math.max(0, p.hp - dmg);
    ex.lastHurt = this.now;
    if (p.hp <= 0) {
      ex.respawnAt = this.now + RESPAWN_TIME;
      p.vx = 0; p.vz = 0;
      if (p.weapon) { this.addItem(p.weapon, p.x, p.z); p.weapon = ''; }
    }
  }

  // ---------- 매 틱 ----------
  tick() {
    this.now += TICK_DT;
    this.state.time = Math.round(this.now * 1000);

    // 자기장: 60초마다 처음부터 다시 줄어드는 데모
    let zt = this.state.zoneTime - TICK_DT;
    if (zt <= 0) zt += ZONE_CYCLE;
    this.state.zoneTime = zt;

    for (const [id, p] of this.state.players) {
      const ex = this.extra.get(id);
      if (p.hp <= 0) {
        if (this.now >= ex.respawnAt) {
          const sp = spawnPoint(this.spawnCount++);
          p.x = sp.x; p.z = sp.z; p.vx = 0; p.vz = 0; p.hp = PLAYER_HP;
        }
      } else if (p.hp < PLAYER_HP && this.now - ex.lastHurt > REGEN_DELAY) {
        ex.regen = (ex.regen || 0) + REGEN_RATE * TICK_DT;
        if (ex.regen >= 1) { const n = Math.floor(ex.regen); ex.regen -= n; p.hp = Math.min(PLAYER_HP, p.hp + n); }
      }

      const q = this.inputs.get(id);
      if (!q || q.length === 0) continue;
      // float32 로 저장되므로 계산은 일반 객체로 하고 다시 넣는다
      const sim = { x: p.x, z: p.z, vx: p.vx, vz: p.vz, facing: p.facing };
      let seq = p.seq;
      for (let i = 0; i < MAX_STEPS_PER_TICK && q.length; i++) {
        const input = q.shift();
        if (input.s <= seq) continue; // 오래된 입력 무시
        if (p.hp > 0) stepPlayer(sim, input); // 쓰러져 있으면 움직이지 않는다
        seq = input.s;
      }
      p.x = sim.x; p.z = sim.z; p.vx = sim.vx; p.vz = sim.vz; p.facing = sim.facing; p.seq = seq;
    }

    for (const [wid, w] of this.state.wolves) this.stepWolf(wid, w);
  }
}

function turnTo(a, target, k) {
  let diff = target - a;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const r = a + diff * k;
  return Math.atan2(Math.sin(r), Math.cos(r));
}

/** a 를 b 에서 최소 dist 만큼 떨어뜨린다 (a 만 움직임) */
function pushApart(a, b, dist) {
  const dx = a.x - b.x, dz = a.z - b.z;
  const d = Math.hypot(dx, dz);
  if (d >= dist) return;
  if (d < 1e-4) { a.x += dist; return; }
  a.x += dx / d * (dist - d); a.z += dz / d * (dist - d);
}

