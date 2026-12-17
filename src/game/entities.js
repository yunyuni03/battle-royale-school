// 게임 안의 물체들(플레이어, 아이템, 몹, 탄, 불 장판)을 만드는 함수와,
// 물체가 생기고 사라질 때 화면에 알려주는 WatchedMap.

/**
 * 일반 Map 과 똑같이 쓰되, 새 항목이 생기거나 지워지면 알려준다.
 * 게임 계산(game/)은 화면을 모르고, 화면(view/)은 이 알림만 듣고 그린다.
 */
export class WatchedMap extends Map {
  constructor(onAdd, onRemove) {
    super();
    this.onAdd = onAdd;
    this.onRemove = onRemove;
  }
  set(id, value) {
    const isNew = !this.has(id);
    super.set(id, value);
    if (isNew) this.onAdd?.(id, value);
    return this;
  }
  delete(id) {
    const value = this.get(id);
    const had = super.delete(id);
    if (had) this.onRemove?.(id, value);
    return had;
  }
}

/** 플레이어 (나) */
export const createPlayer = () => ({
  name: '',
  color: 0,
  x: 0, z: 0, vx: 0, vz: 0, facing: 0,
  hp: 0,
  weapon: '',   // 지금 손에 든 칸의 무기 ('' 이면 맨손)
  atk: 0,       // 공격할 때마다 1씩 올라감 (휘두르는 모습 재생용)
  aim: 0,       // 마지막 공격 방향
  ammo: 0,      // 엽총/투척단검처럼 개수가 정해진 무기의 남은 수
  armor: 0,     // 입은 방어구 부위 (ARMOR 의 bit 를 더한 값)
  slot: 0,      // 지금 든 칸 번호 (0 = 1번 칸, 1 = 2번 칸)
  other: '',    // 들고 있지 않은 다른 칸의 무기
  otherAmmo: 0,
});

/** 땅에 떨어진 무기나 방어구 */
export const createItem = () => ({ kind: '', x: 0, z: 0, ammo: 0 });

/** 몹 (늑대, 약탈자, 늑대인간, 마법사, 유령사신) */
export const createMob = () => ({
  kind: '',
  x: 0, z: 0, facing: 0,
  hp: 0,
  mode: 0,    // MOB_MODE: 0 돌아다님, 1 추격, 2 쓰러짐
  act: 0,     // 동작할 때마다 1씩 올라감 (화면에서 동작 재생용)
  actKind: 0, // MOB_ACT: 어떤 동작인지
});

/** 날아가는 탄 (단검, 엽총 탄, 불덩이...). 직선으로 날아가서 화면은 출발점과 속도로 그린다 */
export const createShot = () => ({ kind: '', x: 0, z: 0, vx: 0, vz: 0, t0: 0 /* 출발한 게임 시각(ms) */ });

/** 바닥에 깔린 불 장판 */
export const createFireZone = () => ({ kind: '', x: 0, z: 0, t0: 0 /* 생긴 게임 시각(ms) */ });
