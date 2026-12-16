// 서버와 클라이언트가 똑같이 쓰는 게임 규칙.
// 여기 값을 바꾸면 양쪽에 동시에 적용돼요.

/** 서버가 1초에 몇 번 게임을 계산하는지 */
export const TICK_RATE = 30;
export const TICK_DT = 1 / TICK_RATE;

export const MAX_PLAYERS = 30;
export const ROOM_NAME = 'battle';

// ---------- 이동 ----------
export const RADIUS = 0.5;
export const WALK = 6;
export const RUN = 10;
const ACCEL = 1 - Math.exp(-TICK_DT * 14); // 부드러운 가감속 (고정 틱이라 상수)
const TURN = 1 - Math.exp(-TICK_DT * 16);

// ---------- 자기장 ----------
export const ZONE_START = 36;
export const ZONE_MIN = 10;
export const ZONE_CYCLE = 60; // 초
export const zoneRadius = zoneTime => ZONE_MIN + (ZONE_START - ZONE_MIN) * (zoneTime / ZONE_CYCLE);

// ---------- 맵 ----------
export const MAP = 40; // 반지름 (맵은 80x80)

export const SCHOOL = { x: 4, z: -24, w: 22, d: 8 };
export const TRACK = { x: -14, z: 12, inner: 9, outer: 12 };
export const COURT = { x: 20, z: 20, w: 10, d: 16 };
export const HOOPS = [{ x: 20, z: 12.5, dir: 1 }, { x: 20, z: 27.5, dir: -1 }];
export const TREES = [[-30,-30],[-24,-33],[30,-32],[33,-20],[32,8],[28,30],[-32,30],[20,33],[-6,-34],[16,-12],[-30,-6],[34,22]]
  .map(([x, z], i) => ({ x, z, s: 0.9 + (i % 3) * 0.2 }));
export const CRATES = [[8,4,2],[10,6,2],[18,14,3],[22,10,2],[-4,-8,2],[2,18,2.5],[26,-4,2],[-26,18,2],[12,26,2],[-18,-18,3]]
  .map(([x, z, s], i) => ({ x, z, s, color: i % 3 }));
export const LOW_WALLS = [[20,-14,8,1],[-8,26,1,8],[30,0,1,6],[-20,-28,6,1]]
  .map(([x, z, w, d]) => ({ x, z, w, d }));

/** 충돌용 사각형 목록 {x, z, hw, hd} */
export const SOLIDS = [
  { x: SCHOOL.x, z: SCHOOL.z, hw: SCHOOL.w / 2, hd: SCHOOL.d / 2 },
  ...TREES.map(t => ({ x: t.x, z: t.z, hw: 0.5 * t.s, hd: 0.5 * t.s })),
  ...CRATES.map(c => ({ x: c.x, z: c.z, hw: c.s / 2, hd: c.s / 2 })),
  ...LOW_WALLS.map(w => ({ x: w.x, z: w.z, hw: w.w / 2, hd: w.d / 2 })),
  ...HOOPS.map(h => ({ x: h.x, z: h.z, hw: 0.3, hd: 0.3 })),
];

export function collide(p) {
  for (const s of SOLIDS) {
    const cx = Math.max(s.x - s.hw, Math.min(p.x, s.x + s.hw));
    const cz = Math.max(s.z - s.hd, Math.min(p.z, s.z + s.hd));
    let dx = p.x - cx, dz = p.z - cz;
    const d = Math.hypot(dx, dz);
    if (d < RADIUS) {
      if (d === 0) {
        dx = p.x - s.x; dz = p.z - s.z;
        const l = Math.hypot(dx, dz) || 1;
        p.x += dx / l * RADIUS; p.z += dz / l * RADIUS;
      } else {
        p.x += dx / d * (RADIUS - d); p.z += dz / d * (RADIUS - d);
      }
    }
  }
  const lim = MAP - 0.5 - RADIUS;
  p.x = Math.max(-lim, Math.min(lim, p.x));
  p.z = Math.max(-lim, Math.min(lim, p.z));
}

/** 입력 값을 안전한 범위로 정리 (서버가 클라이언트를 믿지 않도록) */
export function sanitizeInput(raw) {
  let x = Number(raw?.x) || 0, z = Number(raw?.z) || 0;
  const l = Math.hypot(x, z);
  if (l > 1) { x /= l; z /= l; }
  let m = Number(raw?.m);
  if (!(m >= 0)) m = 0;
  if (m > 1) m = 1;
  return { s: (raw?.s >>> 0), x, z, m: l > 0 ? m : 0, r: !!raw?.r };
}

/**
 * 플레이어 한 명을 한 틱(TICK_DT) 움직인다.
 * p: {x, z, vx, vz, facing}  input: {x, z, m, r}  (x,z 는 월드 기준 방향)
 * 서버와 클라이언트가 같은 함수를 써서 결과가 똑같이 나온다.
 */
export function stepPlayer(p, input) {
  const speed = (input.r ? RUN : WALK) * input.m;
  const tx = input.x * speed, tz = input.z * speed;
  p.vx += (tx - p.vx) * ACCEL;
  p.vz += (tz - p.vz) * ACCEL;
  p.x += p.vx * TICK_DT;
  p.z += p.vz * TICK_DT;
  collide(p);
  if (Math.hypot(p.vx, p.vz) > 0.3) {
    const target = Math.atan2(p.vx, p.vz);
    let diff = target - p.facing;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    p.facing += diff * TURN;
    p.facing = Math.atan2(Math.sin(p.facing), Math.cos(p.facing));
  }
}

/** 겹치지 않는 시작 위치 */
export function spawnPoint(index) {
  const a = index * 2.399963; // 황금각으로 퍼뜨리기
  const r = 4 + (index % 6) * 2.2;
  const p = { x: Math.sin(a) * r, z: 6 + Math.cos(a) * r };
  collide(p);
  return p;
}

export const SHIRT_COLORS = [0x2f4f8f, 0xc0392b, 0x27ae60, 0x8e44ad, 0xd68910, 0x16a085, 0xd35400, 0x34495e, 0xc2185b, 0x5d4037];

// ---------- 체력 ----------
export const PLAYER_HP = 100;
export const RESPAWN_TIME = 3;      // 쓰러진 뒤 부활까지 (초)
export const REGEN_DELAY = 5;       // 마지막으로 맞은 뒤 이 시간이 지나면 회복 시작
export const REGEN_RATE = 4;        // 초당 회복량

// ---------- 무기 ----------
// range: 플레이어 중심에서 닿는 거리, arc: 휘두르는 각도(도), cooldown: 다음 공격까지(초)
export const WEAPONS = {
  fist:      { name: '맨손',   damage: 6,  range: 1.5, arc: 80,  cooldown: 0.45, knockback: 0.3 },
  katana:    { name: '카타나', damage: 22, range: 2.3, arc: 100, cooldown: 0.38, knockback: 0.5 },
  longsword: { name: '롱소드', damage: 34, range: 2.9, arc: 130, cooldown: 0.68, knockback: 0.8 },
  club:      { name: '몽둥이', damage: 28, range: 2.0, arc: 110, cooldown: 0.55, knockback: 1.6 },
};
export const WEAPON_KINDS = ['katana', 'longsword', 'club'];
export const weaponOf = kind => WEAPONS[kind] || WEAPONS.fist;

/** 맵에 처음 놓이는 무기 위치 */
export const WEAPON_SPAWNS = [
  ['katana', 4, -17], ['katana', -14, 12], ['katana', 30, -12], ['katana', -30, -24],
  ['longsword', 20, 20], ['longsword', -24, -14], ['longsword', 14, 32], ['longsword', 34, 30],
  ['club', 6, 0], ['club', -8, -14], ['club', -20, 32], ['club', 12, -6],
].map(([kind, x, z]) => ({ kind, x, z }));

export const PICKUP_RANGE = 1.8;

/** p 근처에서 주울 수 있는 가장 가까운 아이템 [id, item] (없으면 null) */
export function findPickup(p, items) {
  let best = null, bestD = PICKUP_RANGE;
  for (const [id, it] of items) {
    const d = Math.hypot(it.x - p.x, it.z - p.z);
    if (d <= bestD) { best = [id, it]; bestD = d; }
  }
  return best;
}

/** 공격 범위 안에 있는지: 거리 + 휘두르는 각도 */
export function inSwing(p, aim, weapon, target, targetRadius, slack = 0) {
  const dx = target.x - p.x, dz = target.z - p.z;
  const d = Math.hypot(dx, dz);
  if (d - targetRadius > weapon.range + slack) return false;
  if (d < RADIUS + targetRadius) return true; // 딱 붙어 있으면 방향 상관없이
  let diff = Math.atan2(dx, dz) - aim;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  return Math.abs(diff) <= (weapon.arc / 2) * Math.PI / 180 + slack * 0.3;
}

/** 자동 조준: 사거리 근처의 가장 가까운 대상 쪽을 본다 (없으면 facing 그대로) */
export function autoAim(p, facing, weapon, targets) {
  let best = null, bestD = weapon.range + 1.2;
  for (const t of targets) {
    const d = Math.hypot(t.x - p.x, t.z - p.z);
    if (d < bestD) { best = t; bestD = d; }
  }
  return best ? Math.atan2(best.x - p.x, best.z - p.z) : facing;
}

// ---------- 늑대 ----------
export const WOLF = {
  radius: 0.55,
  hp: 70,
  walk: 2.2,        // 돌아다닐 때 속도
  run: 6.4,         // 쫓아올 때 속도 (플레이어 달리기 10보다 느림)
  aggro: 7,         // 이 거리 안에 들어오면 쫓아온다
  leash: 18,        // 집에서 이만큼 멀어지면 포기하고 돌아간다
  roam: 7,          // 집 주변 이 반경 안을 돌아다닌다
  biteRange: 1.35,
  biteDamage: 9,
  biteCooldown: 1.2,
  respawn: 15,      // 쓰러진 뒤 다시 나타나기까지 (초)
};
export const WOLF_HOMES = [[-31, -13], [-16, -32], [28, -26], [33, -8], [-30, 24], [4, 34], [32, 34]]
  .map(([x, z]) => ({ x, z }));

/** 늑대용 충돌 (반지름만 다름) */
export function collideCircle(p, r) {
  for (const s of SOLIDS) {
    const cx = Math.max(s.x - s.hw, Math.min(p.x, s.x + s.hw));
    const cz = Math.max(s.z - s.hd, Math.min(p.z, s.z + s.hd));
    let dx = p.x - cx, dz = p.z - cz;
    const d = Math.hypot(dx, dz);
    if (d < r) {
      if (d === 0) { dx = p.x - s.x; dz = p.z - s.z; const l = Math.hypot(dx, dz) || 1; p.x += dx / l * r; p.z += dz / l * r; }
      else { p.x += dx / d * (r - d); p.z += dz / d * (r - d); }
    }
  }
  const lim = MAP - 0.5 - r;
  p.x = Math.max(-lim, Math.min(lim, p.x));
  p.z = Math.max(-lim, Math.min(lim, p.z));
}
