// 서버 연결 + 내 캐릭터 예측/보정 + 다른 플레이어 보간
import { Client, Callbacks } from '@colyseus/sdk';
import { ROOM_NAME, ZONE_CYCLE, stepPlayer } from '@brs/shared';

const INTERP_DELAY = 100; // 다른 플레이어는 0.1초 전 모습을 부드럽게 보여준다

const lerpAngle = (a, b, f) => {
  let d = b - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return a + d * f;
};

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
    prev: null,          // 바로 전 틱의 내 상태 (틱 사이를 화면 프레임마다 이어 그리기용)
    pending: [],         // 서버가 아직 처리하지 않은 내 입력
    seq: 0,
    error: { x: 0, z: 0 }, // 보정할 때 화면이 튀지 않도록 남겨두는 차이
  };
  const others = new Map(); // sessionId -> { player, snaps: [] }
  const wolves = new Map(); // wolfId -> { player: wolf, snaps: [] } (보간은 플레이어와 똑같이)
  const zone = { time: ZONE_CYCLE, at: performance.now() };
  // 서버 시각 → 내 컴퓨터 시각 차이. 패킷이 도착한 순간이 아니라 서버가 계산한 시각으로
  // 기록해야 네트워크 흔들림이나 틱(30Hz)/전송(20Hz) 박자 차이에도 속도가 일정하게 보인다.
  const clock = { offset: null, lastServer: -1 };

  cb.onAdd('players', (player, id) => {
    if (id === room.sessionId) {
      me.pred = { x: player.x, z: player.z, vx: 0, vz: 0, facing: player.facing };
      me.prev = { ...me.pred };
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
    const t = snapTime(state.time);
    if (t !== null) {
      for (const o of others.values()) pushSnap(o, t);
      for (const o of wolves.values()) pushSnap(o, t);
    }
    const sp = state.players.get(room.sessionId);
    if (sp && me.pred) reconcile(sp);
  });

  room.onLeave(code => handlers.onDisconnect?.(code));

  /** 이번 상태의 서버 시각을 내 컴퓨터 시각으로 바꾼다 (새 틱이 아니면 null) */
  function snapTime(serverMs) {
    const now = performance.now();
    if (!(serverMs > 0)) return now; // 시각을 안 보내는 서버(구버전)면 도착 시각 사용
    if (serverMs === clock.lastServer) return null;
    clock.lastServer = serverMs;
    const off = now - serverMs;
    // 가장 빨리 도착한 패킷 기준으로 맞추고, 느려지는 쪽으로는 천천히 따라간다
    if (clock.offset === null || off < clock.offset || off - clock.offset > 1000) clock.offset = off;
    else clock.offset += (off - clock.offset) * 0.02;
    return serverMs + clock.offset;
  }

  function pushSnap(o, t = performance.now()) {
    const p = o.player;
    // 부활처럼 순간이동했으면 미끄러지지 않게 이전 기록을 버린다
    const last = o.snaps[o.snaps.length - 1];
    if (last && t <= last.t) return;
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
    // 바로 전 틱 상태도 같은 만큼 옮겨서, 틱 사이 이어 그리기가 어긋나지 않게 한다
    me.prev.x += p.x - before.x;
    me.prev.z += p.z - before.z;
    // 너무 멀리 틀어졌으면(순간이동 등) 그냥 바로 맞춘다
    if (Math.hypot(me.error.x, me.error.z) > 3) {
      me.error.x = me.error.z = 0;
      me.prev = { ...p };
    }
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
      me.prev = { ...me.pred };
      stepPlayer(me.pred, i);
      room.send('input', i);
    },
    /**
     * 화면에 그릴 내 모습.
     * 게임 계산은 1/30초 단위라서 그대로 그리면 60Hz 이상 모니터에서 30fps처럼 끊겨 보인다.
     * 그래서 전 틱과 이번 틱 사이를 alpha(0~1, 다음 틱까지 얼마나 왔는지)만큼 이어서 그린다.
     */
    myRenderPos(dt, alpha) {
      const k = Math.exp(-dt * 12);
      me.error.x *= k; me.error.z *= k;
      const a = me.prev, b = me.pred;
      const f = Math.max(0, Math.min(1, alpha));
      return {
        x: a.x + (b.x - a.x) * f + me.error.x,
        z: a.z + (b.z - a.z) * f + me.error.z,
        facing: lerpAngle(a.facing, b.facing, f),
        speed: Math.hypot(a.vx + (b.vx - a.vx) * f, a.vz + (b.vz - a.vz) * f),
      };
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
      const dtS = Math.max(0.001, (b.t - a.t) / 1000);
      return {
        x: a.x + (b.x - a.x) * f,
        z: a.z + (b.z - a.z) * f,
        facing: lerpAngle(a.facing, b.facing, f),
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
