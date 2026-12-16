// 서버 연결: 방에 들어가고, 서버 상태 변화를 예측(prediction.js)과 보간(interpolation.js)에 넘긴다
import { Client, Callbacks } from '@colyseus/sdk';
import { ROOM_NAME, ZONE_CYCLE } from '@brs/shared';
import { createPrediction } from './prediction.js';
import { createServerClock, createTrack, pushSnap, sampleTrack } from './interpolation.js';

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

  const prediction = createPrediction();
  const me = Object.assign(prediction.me, { sessionId: room.sessionId });
  const others = new Map(); // sessionId -> 보간 트랙 { player, snaps }
  const mobs = new Map(); // mobId -> 보간 트랙 (보간은 플레이어와 똑같이)
  const zone = { time: ZONE_CYCLE, at: performance.now() };
  const toLocalTime = createServerClock();

  cb.onAdd('players', (player, id) => {
    if (id === room.sessionId) {
      prediction.start(player);
      handlers.onSelf?.(player);
    } else {
      others.set(id, createTrack(player));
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
  cb.onAdd('mobs', (mob, id) => {
    mobs.set(id, createTrack(mob));
    handlers.onMobAdd?.(id, mob);
  });
  cb.onAdd('shots', (shot, id) => handlers.onShotAdd?.(id, shot));
  cb.onRemove('shots', (_shot, id) => handlers.onShotRemove?.(id));
  cb.onAdd('fires', (fire, id) => handlers.onFireAdd?.(id, fire));
  cb.onRemove('fires', (_fire, id) => handlers.onFireRemove?.(id));
  cb.listen('zoneTime', t => { zone.time = t; zone.at = performance.now(); });

  room.onStateChange(state => {
    const t = toLocalTime(state.time);
    if (t !== null) {
      for (const o of others.values()) pushSnap(o, t);
      for (const o of mobs.values()) pushSnap(o, t);
    }
    const sp = state.players.get(room.sessionId);
    if (sp && me.pred) prediction.reconcile(sp);
  });

  room.onLeave(code => handlers.onDisconnect?.(code));

  return {
    room,
    me,
    others,
    mobs,
    /** 서버에 있는 내 플레이어 (체력, 무기 등) */
    get self() { return room.state.players.get(room.sessionId); },
    interact() { room.send('interact'); },
    /** 공격. dist: 불덩이가 떨어질 거리 (조준한 대상까지) */
    attack(aim, dist) { room.send('attack', { aim, dist }); },
    /** 1번/2번 무기 칸으로 바꿔 들기 (0 또는 1) */
    selectSlot(n) { room.send('slot', { n }); },
    /** 고정 틱마다 호출: 내 캐릭터를 미리 움직이고 입력을 서버로 보낸다 */
    sendInput(input) {
      if (!me.pred) return;
      room.send('input', prediction.step(input));
    },
    /** 화면에 그릴 내 모습 (prediction.js 참고) */
    myRenderPos: prediction.renderPos,
    /** 지금 서버 시각 추정(ms) */
    serverNow: toLocalTime.serverNow,
    /** 다른 플레이어/몹의 보간된 모습 */
    sampleOther: sampleTrack,
    /** 서버 자기장 시간을 받은 뒤 흐른 시간만큼 앞당겨 추정 */
    zoneTime() {
      let t = zone.time - (performance.now() - zone.at) / 1000;
      while (t <= 0) t += ZONE_CYCLE;
      return t;
    },
  };
}
