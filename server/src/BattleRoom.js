// 게임 방: 접속/퇴장, 메시지 받기, 매 틱 진행 순서를 정한다.
// 실제 규칙은 기능별 파일에 있다: items.js(줍기/드랍/무기 칸), combat.js(공격/탄/피해), fire.js(불 장판), mobs/(몹)
import { Room } from '@colyseus/core';
import {
  MAX_PLAYERS, TICK_DT, ZONE_CYCLE, SHIRT_COLORS,
  PLAYER_HP, REGEN_DELAY, REGEN_RATE,
  sanitizeInput, stepPlayer, spawnPoint,
} from '@brs/shared';
import { BattleState, Player } from './state.js';
import { createItems } from './items.js';
import { createCombat } from './combat.js';
import { createMobs } from './mobs/index.js';
import { createFire } from './fire.js';

const MAX_QUEUE = 8;          // 밀린 입력은 이만큼만 보관
const MAX_STEPS_PER_TICK = 2; // 한 틱에 처리할 입력 수 (스피드핵 방지)

export class BattleRoom extends Room {
  maxClients = MAX_PLAYERS;
  maxMessagesPerSecond = 90;
  patchRate = 1000 / 20; // 1초에 20번 상태 전송

  onCreate() {
    this.state = new BattleState();
    this.state.zoneTime = ZONE_CYCLE;
    this.inputs = new Map(); // sessionId -> 입력 큐
    this.extra = new Map();  // sessionId -> 동기화하지 않는 서버 전용 값
    this.spawnCount = 0;
    this.now = 0;            // 방이 만들어진 뒤 흐른 시간 (초)
    this.dt = TICK_DT;

    this.items = createItems(this);
    this.combat = createCombat(this);
    this.mobs = createMobs(this);
    this.fire = createFire(this);
    this.items.spawnAll();
    this.mobs.spawnAll();

    this.onMessage('input', (client, raw) => {
      const q = this.inputs.get(client.sessionId);
      if (!q) return;
      q.push(sanitizeInput(raw));
      if (q.length > MAX_QUEUE) q.splice(0, q.length - MAX_QUEUE);
    });
    this.onMessage('interact', client => this.items.pickup(client.sessionId));
    this.onMessage('slot', (client, raw) => this.items.selectSlot(client.sessionId, raw?.n));
    this.onMessage('attack', (client, raw) => this.combat.attack(client.sessionId, raw));

    this.setSimulationInterval(() => this.tick(), TICK_DT * 1000);
  }

  onJoin(client, options) {
    const p = new Player();
    const name = String(options?.name ?? '').trim().slice(0, 12);
    p.name = name || `학생${Math.floor(Math.random() * 900 + 100)}`;
    p.color = this.spawnCount % SHIRT_COLORS.length;
    const sp = spawnPoint(this.spawnCount++);
    p.x = sp.x; p.z = sp.z; p.vx = 0; p.vz = 0; p.facing = 0; p.seq = 0;
    p.hp = PLAYER_HP; p.weapon = ''; p.atk = 0; p.aim = 0; p.ammo = 0; p.armor = 0;
    p.slot = 0; p.other = ''; p.otherAmmo = 0;
    this.state.players.set(client.sessionId, p);
    this.inputs.set(client.sessionId, []);
    this.extra.set(client.sessionId, { nextAttack: 0, lastHurt: -99, respawnAt: 0 });
    console.log(`[입장] ${p.name} (${this.clients.length}명)`);
  }

  onLeave(client) {
    const p = this.state.players.get(client.sessionId);
    if (p) this.items.dropAll(p); // 들고 있던 무기는 그 자리에 떨어진다
    this.fire.forget(client.sessionId);
    this.state.players.delete(client.sessionId);
    this.inputs.delete(client.sessionId);
    this.extra.delete(client.sessionId);
    console.log(`[퇴장] ${p?.name} (${this.clients.length}명)`);
  }

  // ---------- 매 틱 ----------
  tick() {
    this.now += TICK_DT;
    this.state.time = Math.round(this.now * 1000);

    // 자기장: 60초마다 처음부터 다시 줄어드는 데모
    let zt = this.state.zoneTime - TICK_DT;
    if (zt <= 0) zt += ZONE_CYCLE;
    this.state.zoneTime = zt;

    for (const [id, p] of this.state.players) this.stepPlayer(id, p);
    this.mobs.tick();
    this.combat.stepShots(TICK_DT);
    this.fire.tick();
    this.items.tick();
  }

  stepPlayer(id, p) {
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
    if (!q || q.length === 0) return;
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
}
