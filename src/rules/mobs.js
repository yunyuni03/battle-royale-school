// 몹 규칙: 단계(tier), 능력치, 떨어뜨리는 무기, 사는 곳.
// 1단계: 기본템으로도 쉽게 잡음 / 2단계: 조금 파밍한 뒤 / 3단계: 충분히 준비한 뒤

// 모든 몹에 공통인 값
// radius 몸 크기, hp 체력, walk 어슬렁 속도, run 쫓을 때 속도 (플레이어 달리기 10)
// aggro 이 거리 안에 들어오면 쫓아옴, leash 집에서 이만큼 멀어지면 포기
// roam 집 주변 돌아다니는 반경, respawn 쓰러진 뒤 다시 나타나기까지(초), drop 떨어뜨리는 무기
export const MOBS = {
  // 1단계: 아무것도 떨어뜨리지 않고 플레이어를 방해하는 역할
  wolf: {
    name: '늑대', tier: 1, radius: 0.55, hp: 70, walk: 2.2, run: 6.4,
    aggro: 7, leash: 18, roam: 7, respawn: 15, drop: null,
    bite: { range: 1.35, damage: 9, cooldown: 1.2 },
  },
  // 1단계: 거리를 두고 엽총을 쏘지만 느리고 부정확하다
  raider: {
    name: '약탈자', tier: 1, radius: 0.5, hp: 90, walk: 1.8, run: 4.2,
    aggro: 11, leash: 20, roam: 6, respawn: 30, drop: 'shotgun',
    keepDist: 6,
    gun: { range: 10, damage: 6, cooldown: 2.4, windup: 0.5, count: 3, spread: 30, inaccuracy: 0.25, speed: 20 },
  },
  // 2단계: 빠르게 달려들어 연속으로 할퀸다
  werewolf: {
    name: '늑대인간', tier: 2, radius: 0.65, hp: 180, walk: 2.4, run: 7.8,
    aggro: 9, leash: 22, roam: 6, respawn: 45, drop: 'claw',
    claw: { range: 1.7, damage: 8, cooldown: 1.1, combo: 2, comboGap: 0.22 },
    lunge: { min: 3, max: 7, speed: 17, time: 0.3, cooldown: 4 },
  },
  // 2단계: 거리를 벌리며 불덩이를 던져 불 장판을 깔고, 가까이 붙으면 순간이동한다
  mage: {
    name: '불의 마법사', tier: 2, radius: 0.5, hp: 120, walk: 1.8, run: 4.6,
    aggro: 12, leash: 20, roam: 6, respawn: 45, drop: 'wand',
    keepDist: 8,
    fireball: { range: 13, cooldown: 3.2, windup: 0.6, speed: 12, fire: 'mageFire' },
    blink: { near: 3.5, dist: 7, cooldown: 6 },
  },
  // 3단계: 반투명한 사신. 멀리서 사슬낫을 던져 끌어당기고, 가까이서는 크게 벤다
  reaper: {
    name: '유령사신', tier: 3, radius: 0.6, hp: 350, walk: 1.6, run: 4.8,
    aggro: 10, leash: 18, roam: 5, respawn: 90, drop: 'chainsickle',
    scythe: { range: 2.4, damage: 22, cooldown: 1.5, windup: 0.4 },
    chain: { min: 3.5, range: 8, width: 0.9, damage: 12, cooldown: 5, windup: 0.6, pullTo: 1.8 },
  },
  // 미션 목표: 움직이지도 공격하지도 않는 새하얀 몹. 레벨 파일(src/levels/)에서 위치를 정한다
  // stationary: 제자리에 가만히 있음 (밀리지도 않음), respawn Infinity: 다시 나타나지 않음
  boss: {
    name: '보스', tier: 0, boss: true, stationary: true, radius: 0.9, hp: 200, walk: 0, run: 0,
    aggro: 0, leash: Infinity, roam: 0, respawn: Infinity, drop: null,
  },
};
export const MOB_KINDS = Object.keys(MOBS);
export const mobOf = kind => MOBS[kind] || MOBS.wolf;

/** 몹이 사는 곳. 센 몹일수록 적고 외진 곳에 있다 */
export const MOB_HOMES = [
  ['wolf', -31, -13], ['wolf', -16, -32], ['wolf', 28, -26], ['wolf', 33, -8],
  ['wolf', -30, 24], ['wolf', 4, 34], ['wolf', 32, 34],
  ['raider', -28, 2], ['raider', 26, 8], ['raider', -16, 35],
  ['werewolf', 34, -34], ['werewolf', -34, 34],
  ['mage', -34, -22], ['mage', 34, 18],
  ['reaper', 20, -34],
].map(([kind, x, z]) => ({ kind, x, z }));

/** 몹 상태 (화면에서 모습을 정할 때 씀) */
export const MOB_MODE = { ROAM: 0, CHASE: 1, DEAD: 2 };

/** 몹 동작 종류: 화면에서 어떤 동작을 보여줄지 */
export const MOB_ACT = { NONE: 0, MELEE: 1, WINDUP: 2, SHOOT: 3, BLINK: 4, CHAIN: 5 };
