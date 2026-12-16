// 다른 플레이어/늑대 보간: 서버에서 받은 위치 기록(스냅샷)을 조금 늦게, 사이사이를 이어서 보여준다

export const INTERP_DELAY = 100; // 다른 플레이어는 0.1초 전 모습을 부드럽게 보여준다
const MAX_SNAPS = 30;
const TELEPORT_DIST = 5; // 이보다 멀리 한 번에 움직이면 순간이동(부활 등)으로 본다

/** 각도 a → b 를 f(0~1)만큼, 짧은 방향으로 돌린다 */
export function lerpAngle(a, b, f) {
  let d = b - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  return a + d * f;
}

/**
 * 서버 시각 → 내 컴퓨터 시각 변환기.
 * 패킷이 도착한 순간이 아니라 서버가 계산한 시각으로 기록해야 네트워크 흔들림이나
 * 틱(30Hz)/전송(20Hz) 박자 차이에도 속도가 일정하게 보인다.
 */
export function createServerClock() {
  let offset = null, lastServer = -1;
  /** 이번 상태의 서버 시각(ms)을 내 컴퓨터 시각으로 바꾼다 (새 틱이 아니면 null) */
  function toLocal(serverMs) {
    const now = performance.now();
    if (!(serverMs > 0)) return now; // 시각을 안 보내는 서버(구버전)면 도착 시각 사용
    if (serverMs === lastServer) return null;
    lastServer = serverMs;
    const off = now - serverMs;
    // 가장 빨리 도착한 패킷 기준으로 맞추고, 느려지는 쪽으로는 천천히 따라간다
    if (offset === null || off < offset || off - offset > 1000) offset = off;
    else offset += (off - offset) * 0.02;
    return serverMs + offset;
  }
  /** 지금 서버 시각 추정(ms). 날아가는 탄 위치 계산용 */
  toLocal.serverNow = () => performance.now() - (offset ?? performance.now());
  return toLocal;
}

/** 보간할 대상 하나: { player(서버 데이터), snaps(위치 기록) } */
export function createTrack(player) {
  const o = { player, snaps: [] };
  pushSnap(o);
  return o;
}

/** 지금 서버 데이터의 위치를 시각 t 로 기록한다 */
export function pushSnap(o, t = performance.now()) {
  const p = o.player;
  const last = o.snaps[o.snaps.length - 1];
  if (last && t <= last.t) return;
  // 부활처럼 순간이동했으면 미끄러지지 않게 이전 기록을 버린다
  if (last && Math.hypot(p.x - last.x, p.z - last.z) > TELEPORT_DIST) o.snaps.length = 0;
  o.snaps.push({ t, x: p.x, z: p.z, facing: p.facing });
  if (o.snaps.length > MAX_SNAPS) o.snaps.shift();
}

/** INTERP_DELAY 만큼 과거 시점의 보간된 모습 {x, z, facing, speed} */
export function sampleTrack(o) {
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
}
