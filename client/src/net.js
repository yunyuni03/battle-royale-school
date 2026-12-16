// 서버 연결 + 내 캐릭터 예측/보정 + 다른 플레이어 보간
import { Client, Callbacks } from '@colyseus/sdk';
import { ROOM_NAME, ZONE_CYCLE, stepPlayer } from '@brs/shared';

const INTERP_DELAY = 100; // 다른 플레이어는 0.1초 전 모습을 부드럽게 보여준다

export function serverUrl() {
  if (import.meta.env.VITE_SERVER_URL) return import.meta.env.VITE_SERVER_URL;
  // 개발 중(vite)에는 게임 서버가 2567 포트에 따로 떠 있다
  if (import.meta.env.DEV) return `${location.protocol}//${location.hostname}:2567`;
  return location.origin; // 배포 후에는 같은 주소
}

export async function connect(name, handlers) {
  const client = new Client(serverUrl());
  const room = await client.joinOrCreate(ROOM_NAME, { name });
  const cb = Callbacks.get(room);

  const me = {
    sessionId: room.sessionId,
    pred: null,          // 예측한 내 상태 {x,z,vx,vz,facing}
    pending: [],         // 서버가 아직 처리하지 않은 내 입력
    seq: 0,
    error: { x: 0, z: 0 }, // 보정할 때 화면이 튀지 않도록 남겨두는 차이
  };
  const others = new Map(); // sessionId -> { player, snaps: [] }
  const wolves = new Map(); // wolfId -> { player: wolf, snaps: [] } (보간은 플레이어와 똑같이)
  const zone = { time: ZONE_CYCLE, at: performance.now() };

  cb.onAdd('players', (player, id) => {
    if (id === room.sessionId) {
      me.pred = { x: player.x, z: player.z, vx: 0, vz: 0, facing: player.facing };
      handlers.onSelf?.(player);
    } else {
      const o = { player, snaps: [] };
      others.set(id, o);
      pushSnap(o);
      handlers.onJoin?.(id, player);
    }
    handlers.onCount?.(room.state.players.size);
  });
  cb.onRemove('players', (_player, id) => {
    others.delete(id);
    handlers.onLeave?.(id);
    handlers.onCount?.(room.state.players.size);
  });
  cb.onAdd('items', (item, id) => handlers.onItemAdd?.(id, item));
  cb.onRemove('items', (_item, id) => handlers.onItemRemove?.(id));
  cb.onAdd('wolves', (wolf, id) => {
    const o = { player: wolf, snaps: [] };
    wolves.set(id, o);
    pushSnap(o);
    handlers.onWolfAdd?.(id, wolf);
  });
  cb.listen('zoneTime', t => { zone.time = t; zone.at = performance.now(); });

  room.onStateChange(state => {
    const now = performance.now();
    for (const o of others.values()) pushSnap(o, now);
    for (const o of wolves.values()) pushSnap(o, now);
    const sp = state.players.get(room.sessionId);
    if (sp && me.pred) reconcile(sp);
  });

  room.onLeave(code => handlers.onDisconnect?.(code));

  function pushSnap(o, t = performance.now()) {
    const p = o.player;
    // 부활처럼 순간이동했으면 미끄러지지 않게 이전 기록을 버린다
    const last = o.snaps[o.snaps.length - 1];
    if (last && Math.hypot(p.x - last.x, p.z - last.z) > 5) o.snaps.length = 0;
    o.snaps.push({ t, x: p.x, z: p.z, facing: p.facing });
    if (o.snaps.length > 30) o.snaps.shift();
  }

  // 서버가 확정한 위치에서, 아직 처리 안 된 입력을 다시 적용해 내 위치를 맞춘다
  function reconcile(sp) {
    const before = { x: me.pred.x, z: me.pred.z };
    me.pending = me.pending.filter(i => i.s > sp.seq);
    const p = { x: sp.x, z: sp.z, vx: sp.vx, vz: sp.vz, facing: sp.facing };
    for (const i of me.pending) stepPlayer(p, i);
    me.error.x += before.x - p.x;
    me.error.z += before.z - p.z;
    // 너무 멀리 틀어졌으면(순간이동 등) 그냥 바로 맞춘다
    if (Math.hypot(me.error.x, me.error.z) > 3) me.error.x = me.error.z = 0;
    me.pred = p;
  }

  return {
    room,
    me,
    others,
    wolves,
    /** 서버에 있는 내 플레이어 (체력, 무기 등) */
    get self() { return room.state.players.get(room.sessionId); },
    interact() { room.send('interact'); },
    attack(aim) { room.send('attack', { aim }); },
    /** 고정 틱마다 호출: 입력을 서버로 보내고 내 캐릭터를 미리 움직인다 */
    sendInput(input) {
      if (!me.pred) return;
      const i = { s: ++me.seq, ...input };
      me.pending.push(i);
      if (me.pending.length > 120) me.pending.shift();
      stepPlayer(me.pred, i);
      room.send('input', i);
    },
    /** 화면에 그릴 내 위치 (보정 차이를 서서히 줄임) */
    myRenderPos(dt) {
      const k = Math.exp(-dt * 12);
      me.error.x *= k; me.error.z *= k;
      return { x: me.pred.x + me.error.x, z: me.pred.z + me.error.z };
    },
    /** 다른 플레이어의 보간된 모습 */
    sampleOther(o) {
      const t = performance.now() - INTERP_DELAY;
      const s = o.snaps;
      if (!s.length) return null;
      let a = s[0], b = s[s.length - 1];
      if (t <= a.t) return { ...a, speed: 0 };
      if (t >= b.t) {
        const prev = s[s.length - 2];
        const speed = prev ? Math.hypot(b.x - prev.x, b.z - prev.z) / Math.max(0.001, (b.t - prev.t) / 1000) : 0;
        return { ...b, speed: t - b.t > 250 ? 0 : speed };
      }
      for (let i = s.length - 1; i > 0; i--) if (s[i - 1].t <= t) { a = s[i - 1]; b = s[i]; break; }
      const f = (t - a.t) / (b.t - a.t || 1);
      let df = b.facing - a.facing;
      df = Math.atan2(Math.sin(df), Math.cos(df));
      const dtS = Math.max(0.001, (b.t - a.t) / 1000);
      return {
        x: a.x + (b.x - a.x) * f,
        z: a.z + (b.z - a.z) * f,
        facing: a.facing + df * f,
        speed: Math.hypot(b.x - a.x, b.z - a.z) / dtS,
      };
    },
    /** 서버 자기장 시간을 받은 뒤 흐른 시간만큼 앞당겨 추정 */
    zoneTime() {
      let t = zone.time - (performance.now() - zone.at) / 1000;
      while (t <= 0) t += ZONE_CYCLE;
      return t;
    },
  };
}
