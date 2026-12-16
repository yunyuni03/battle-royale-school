// 땅에 놓인 아이템: 무기와 방어구를 놓고, 줍고, 오래된 드랍은 치운다
import { WEAPON_SPAWNS, ARMOR_SPAWNS, ARMOR, isArmor, weaponOf, findPickup, collideCircle } from '@brs/shared';
import { Item } from './state.js';

const DROP_LIFETIME = 90; // 몹이 떨어뜨린 무기는 이 시간(초) 안에 안 주우면 사라진다

export function createItems(room) {
  let count = 0;
  const expireAt = new Map(); // itemId -> 사라질 시각

  /** 아이템을 땅에 놓는다. ammo 를 안 주면 그 무기의 기본 탄 수. ttl 을 주면 그 뒤에 사라진다 */
  function add(kind, x, z, ammo, ttl) {
    const it = new Item();
    it.kind = kind;
    it.ammo = ammo ?? weaponOf(kind).ammo ?? 0;
    const pos = { x, z };
    collideCircle(pos, 0.4);
    it.x = pos.x; it.z = pos.z;
    const id = `i${count++}`;
    room.state.items.set(id, it);
    if (ttl) expireAt.set(id, room.now + ttl);
    return id;
  }

  function remove(id) {
    room.state.items.delete(id);
    expireAt.delete(id);
  }

  /** 들고 있던 무기를 발밑에 내려놓는다 (남은 탄 수 그대로) */
  function dropHeld(p, x = p.x, z = p.z) {
    if (!p.weapon) return;
    add(p.weapon, x, z, p.ammo);
    p.weapon = ''; p.ammo = 0;
  }

  /**
   * 가장 가까운 아이템을 줍는다.
   * - 방어구: 그 부위를 입는다 (이미 입은 부위는 못 주움)
   * - 같은 투척단검: 개수가 늘어난다
   * - 다른 무기: 바꿔 들고 원래 무기는 그 자리에 내려놓는다
   */
  function pickup(id) {
    const p = room.state.players.get(id);
    if (!p || p.hp <= 0) return;
    const found = findPickup(p, room.state.items);
    if (!found) return;
    const [itemId, it] = found;
    const { kind, x, z, ammo } = it;
    remove(itemId);
    if (isArmor(kind)) { p.armor |= ARMOR[kind].bit; return; }
    const w = weaponOf(kind);
    if (kind === p.weapon && w.maxAmmo) { p.ammo = Math.min(w.maxAmmo, p.ammo + Math.max(1, ammo)); return; }
    if (p.weapon) add(p.weapon, x, z, p.ammo);
    p.weapon = kind;
    p.ammo = ammo;
  }

  function tick() {
    for (const [id, t] of expireAt) if (room.now >= t) remove(id);
  }

  function spawnAll() {
    for (const s of WEAPON_SPAWNS) add(s.kind, s.x, s.z);
    for (const s of ARMOR_SPAWNS) add(s.kind, s.x, s.z);
  }

  return { add, remove, dropHeld, pickup, tick, spawnAll, DROP_LIFETIME };
}
