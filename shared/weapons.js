// 무기와 방어구 규칙. 수치를 바꾸면 서버와 화면에 같이 적용돼요.

// ---------- 무기 ----------
// 근접: range 플레이어 중심에서 닿는 거리, arc 휘두르는 각도(도), cooldown 다음 공격까지(초)
//       knockback 밀어내는 힘 (음수면 끌어당김), stun 맞은 몹이 멈칫하는 시간(초)
// 원거리(shot 이 있음): range 탄이 날아가는 최대 거리, shot.count 한 번에 나가는 탄 수,
//       shot.spread 퍼지는 각도(도), shot.speed 탄 속도, shot.falloff 멀어질수록 줄어드는 피해 비율
// fire: 탄이 떨어진 자리에 까는 불 장판 종류 (FIRE_ZONES)
// ammo: 주웠을 때 탄 수 (없으면 무제한). 다 쓰면 맨손이 된다
// tier: 'floor' 바닥에서 줍는 일상 물건, 'mob' 몹이 떨어뜨리는 무기
export const WEAPONS = {
  fist:      { name: '맨손',   damage: 6,  range: 1.5, arc: 80,  cooldown: 0.45, knockback: 0.3 },

  // 바닥 무기 (일상 물건)
  katana:    { name: '카타나',   tier: 'floor', damage: 22, range: 2.3, arc: 100, cooldown: 0.38, knockback: 0.5 },
  longsword: { name: '롱소드',   tier: 'floor', damage: 34, range: 2.9, arc: 130, cooldown: 0.68, knockback: 0.8 },
  club:      { name: '몽둥이',   tier: 'floor', damage: 28, range: 2.0, arc: 110, cooldown: 0.55, knockback: 1.6 },
  machete:   { name: '마체테',   tier: 'floor', damage: 26, range: 2.0, arc: 95,  cooldown: 0.42, knockback: 0.6 },
  pan:       { name: '프라이팬', tier: 'floor', damage: 18, range: 1.9, arc: 110, cooldown: 0.6,  knockback: 2.4, stun: 0.9 },
  dagger:    { name: '투척단검', tier: 'floor', damage: 20, range: 13,  cooldown: 0.45, knockback: 0.3, ammo: 1, maxAmmo: 10,
               shot: { count: 1, spread: 0, speed: 22, radius: 0.25 } },

  // 몹이 떨어뜨리는 무기
  shotgun:   { name: '엽총', tier: 'mob', damage: 13, range: 9, cooldown: 0.95, knockback: 0.9, ammo: 5,
               shot: { count: 5, spread: 26, speed: 26, radius: 0.2, falloff: 0.6 } },
  // 화염 완드: 불덩이가 날아가 떨어진 자리에 불 장판(fire)을 깐다. 직접 맞히는 피해는 없음
  wand:      { name: '화염 완드', tier: 'mob', damage: 0, range: 12, cooldown: 2, knockback: 0,
               shot: { count: 1, spread: 0, speed: 14, radius: 0.35 }, fire: 'playerFire' },
  claw:      { name: '클로', tier: 'mob', damage: 15, range: 1.9, arc: 120, cooldown: 0.22, knockback: 0.3 },
  chainsickle: { name: '처형의 사슬낫', tier: 'mob', damage: 45, range: 4.6, arc: 60, cooldown: 0.95, knockback: -1.2 },
};
// ---------- 불 장판 ----------
// 사이오닉 스톰처럼: 장판 안에 있으면 tick 초마다 damage 피해. 여러 장판이 겹쳐도 한 번만 들어가고,
// 밖으로 나가면 멈춘다. hurts: 'mob' 이면 몹만, 'player' 면 플레이어만 다친다
export const FIRE_ZONES = {
  playerFire: { radius: 2.5, duration: 3, tick: 0.5, damage: 6, hurts: 'mob' },    // 내 화염 완드
  mageFire:   { radius: 2.5, duration: 3, tick: 0.5, damage: 6, hurts: 'player' }, // 불의 마법사
};

// ---------- 무기 슬롯 ----------
export const WEAPON_SLOTS = 2;

export const weaponOf = kind => WEAPONS[kind] || WEAPONS.fist;
export const isRanged = kind => !!WEAPONS[kind]?.shot;

/** 맵에 처음 놓이는 바닥 무기 위치. 투척단검은 하나씩 여러 곳에 흩어져 있다 */
export const WEAPON_SPAWNS = [
  ['katana', 4, -17], ['katana', -14, 12], ['katana', 30, -12], ['katana', -30, -24],
  ['longsword', 20, 20], ['longsword', -24, -14], ['longsword', 14, 32], ['longsword', 34, 30],
  ['club', 6, 0], ['club', -8, -14], ['club', -20, 32], ['club', 12, -6],
  ['machete', -4, 4], ['machete', 24, -18], ['machete', -32, 8],
  ['pan', 0, 12], ['pan', 16, 4], ['pan', -12, -24],
  ['dagger', -2, 8], ['dagger', 8, 10], ['dagger', -10, 2], ['dagger', 2, -10], ['dagger', 14, 14],
  ['dagger', -18, 6], ['dagger', 22, 2], ['dagger', -6, 20], ['dagger', 10, 22], ['dagger', -22, -6],
  ['dagger', 28, 12], ['dagger', -14, -30], ['dagger', 26, -30], ['dagger', -26, 30],
].map(([kind, x, z]) => ({ kind, x, z }));

// ---------- 방어구 (희귀한 곳에 숨겨진 특별 아이템) ----------
// 입고 있으면 체력이 0 이하로 떨어질 공격을 한 번 막아 주고 그 부위는 부서진다.
// 부위마다 한 번씩이라 4부위를 다 입으면 4번까지 버틸 수 있다.
// bit: 플레이어가 입은 부위를 숫자 하나에 담기 위한 자리
export const ARMOR = {
  helmet: { name: '투구',   bit: 1 },
  chest:  { name: '흉갑',   bit: 2 },
  legs:   { name: '레깅스', bit: 4 },
  boots:  { name: '부츠',   bit: 8 },
};
export const ARMOR_KINDS = Object.keys(ARMOR);
/** 막을 때 먼저 부서지는 순서 (발 → 머리) */
export const ARMOR_BREAK_ORDER = ['boots', 'legs', 'chest', 'helmet'];
export const isArmor = kind => kind in ARMOR;

/** 방어구가 숨겨진 외진 곳: 학교 건물 뒤, 나무 사이 구석, 상자 더미 사이, 낮은 벽 뒤 */
export const ARMOR_SPAWNS = [
  ['helmet', -3, -30.5],   // 학교 건물 뒤편
  ['chest', -27, -31.5],   // 북서쪽 구석 나무 사이
  ['legs', 9, 5],          // 상자 더미 사이
  ['boots', -9.6, 29],     // 낮은 벽 뒤
].map(([kind, x, z]) => ({ kind, x, z }));

export const PICKUP_RANGE = 1.8;

/** 이 플레이어가 지금 주울 수 있는 아이템인지 (이미 입은 방어구 부위는 못 주움) */
export const canPickup = (player, item) => !isArmor(item.kind) || !((player.armor ?? 0) & ARMOR[item.kind].bit);

/** p 근처에서 주울 수 있는 가장 가까운 아이템 [id, item] (없으면 null) */
export function findPickup(p, items) {
  let best = null, bestD = PICKUP_RANGE;
  for (const [id, it] of items) {
    if (!canPickup(p, it)) continue;
    const d = Math.hypot(it.x - p.x, it.z - p.z);
    if (d <= bestD) { best = [id, it]; bestD = d; }
  }
  return best;
}
