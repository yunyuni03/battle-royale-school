// 땅에 놓인 아이템: 무기와 방어구를 놓고, 줍고, 오래된 드랍은 치운다. 무기 칸(2개) 바꾸기도 여기서
import { WEAPON_SPAWNS, ARMOR_SPAWNS, ARMOR, isArmor, weaponOf, findPickup, collideCircle } from '../rules/index.js';
import { createItem } from './entities.js';

const DROP_LIFETIME = 90; // 몹이 떨어뜨린 무기는 이 시간(초) 안에 안 주우면 사라진다

export function createItems(game) {
  let count = 0;
  const expireAt = new Map(); // itemId -> 사라질 시각

  /** 아이템을 땅에 놓는다. ammo 를 안 주면 그 무기의 기본 탄 수. ttl 을 주면 그 뒤에 사라진다 */
  function add(kind, x, z, ammo, ttl) {
    const it = createItem();
    it.kind = kind;
    it.ammo = ammo ?? weaponOf(kind).ammo ?? 0;
    const pos = { x, z };
    collideCircle(pos, 0.4);
    it.x = pos.x; it.z = pos.z;
    const id = `i${count++}`;
    game.state.items.set(id, it);
    if (ttl) expireAt.set(id, game.now + ttl);
    return id;
  }

  function remove(id) {
    game.state.items.delete(id);
    expireAt.delete(id);
  }

  /** 두 칸의 무기를 모두 발밑에 내려놓는다 (쓰러지거나 나갈 때) */
  function dropAll(p) {
    if (p.weapon) add(p.weapon, p.x, p.z, p.ammo);
    if (p.other) add(p.other, p.x + 0.6, p.z, p.otherAmmo);
    p.weapon = ''; p.ammo = 0; p.other = ''; p.otherAmmo = 0;
  }

  /**
   * 가장 가까운 아이템을 줍는다.
   * - 방어구: 그 부위를 입는다 (이미 입은 부위는 못 주움)
   * - 투척단검: 단검이 든 칸이 있으면 그 칸에 개수가 쌓인다
   * - 다른 무기: 빈 칸에 넣는다. 두 칸이 다 차 있으면 지금 든 무기를 그 자리에 내려놓고 바꾼다
   */
  function pickup(id) {
    const p = game.state.players.get(id);
    if (!p || p.hp <= 0) return;
    const found = findPickup(p, game.state.items);
    if (!found) return;
    const [itemId, it] = found;
    const { kind, x, z, ammo } = it;
    remove(itemId);
    if (isArmor(kind)) { p.armor |= ARMOR[kind].bit; return; }
    const w = weaponOf(kind);
    const n = Math.max(1, ammo);
    if (w.maxAmmo && p.weapon === kind) { p.ammo = Math.min(w.maxAmmo, p.ammo + n); return; }
    if (w.maxAmmo && p.other === kind) { p.otherAmmo = Math.min(w.maxAmmo, p.otherAmmo + n); return; }
    if (!p.weapon) { p.weapon = kind; p.ammo = ammo; return; }
    if (!p.other) { p.other = kind; p.otherAmmo = ammo; return; }
    add(p.weapon, x, z, p.ammo);
    p.weapon = kind; p.ammo = ammo;
  }

  /** 1번/2번 칸으로 바꿔 든다 (n: 0 또는 1) */
  function selectSlot(id, n) {
    const p = game.state.players.get(id);
    n = Number(n);
    if (!p || p.hp <= 0 || (n !== 0 && n !== 1) || n === p.slot) return;
    [p.weapon, p.other] = [p.other, p.weapon];
    [p.ammo, p.otherAmmo] = [p.otherAmmo, p.ammo];
    p.slot = n;
  }

  function tick() {
    for (const [id, t] of expireAt) if (game.now >= t) remove(id);
  }

  function spawnAll() {
    for (const s of WEAPON_SPAWNS) add(s.kind, s.x, s.z);
    for (const s of ARMOR_SPAWNS) add(s.kind, s.x, s.z);
  }

  return { add, remove, dropAll, pickup, selectSlot, tick, spawnAll, DROP_LIFETIME };
}
