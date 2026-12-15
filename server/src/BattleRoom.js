import { Room } from '@colyseus/core';
import {
  MAX_PLAYERS, TICK_DT, ZONE_CYCLE, SHIRT_COLORS,
  sanitizeInput, stepPlayer, spawnPoint,
} from '@brs/shared';
import { BattleState, Player } from './state.js';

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
    this.spawnCount = 0;

    this.onMessage('input', (client, raw) => {
      const q = this.inputs.get(client.sessionId);
      if (!q) return;
      q.push(sanitizeInput(raw));
      if (q.length > MAX_QUEUE) q.splice(0, q.length - MAX_QUEUE);
    });

    this.setSimulationInterval(() => this.tick(), TICK_DT * 1000);
  }

  onJoin(client, options) {
    const p = new Player();
    const name = String(options?.name ?? '').trim().slice(0, 12);
    p.name = name || `학생${Math.floor(Math.random() * 900 + 100)}`;
    p.color = this.spawnCount % SHIRT_COLORS.length;
    const sp = spawnPoint(this.spawnCount++);
    p.x = sp.x; p.z = sp.z; p.vx = 0; p.vz = 0; p.facing = 0; p.seq = 0;
    this.state.players.set(client.sessionId, p);
    this.inputs.set(client.sessionId, []);
    console.log(`[입장] ${p.name} (${this.clients.length}명)`);
  }

  onLeave(client) {
    const p = this.state.players.get(client.sessionId);
    this.state.players.delete(client.sessionId);
    this.inputs.delete(client.sessionId);
    console.log(`[퇴장] ${p?.name} (${this.clients.length}명)`);
  }

  tick() {
    // 자기장: 60초마다 처음부터 다시 줄어드는 데모
    let zt = this.state.zoneTime - TICK_DT;
    if (zt <= 0) zt += ZONE_CYCLE;
    this.state.zoneTime = zt;

    for (const [id, p] of this.state.players) {
      const q = this.inputs.get(id);
      if (!q || q.length === 0) continue;
      // float32 로 저장되므로 계산은 일반 객체로 하고 다시 넣는다
      const sim = { x: p.x, z: p.z, vx: p.vx, vz: p.vz, facing: p.facing };
      let seq = p.seq;
      for (let i = 0; i < MAX_STEPS_PER_TICK && q.length; i++) {
        const input = q.shift();
        if (input.s <= seq) continue; // 오래된 입력 무시
        stepPlayer(sim, input);
        seq = input.s;
      }
      p.x = sim.x; p.z = sim.z; p.vx = sim.vx; p.vz = sim.vz; p.facing = sim.facing; p.seq = seq;
    }
  }
}
