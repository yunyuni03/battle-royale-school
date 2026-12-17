// 게임 속 물체(땅의 아이템, 몹, 날아가는 탄, 불 장판)를 화면에 그린다.
// 게임(game/)이 물체를 만들고 지울 때 보내는 알림(handlers)을 받아 화면 물체를 만들고 지운다.
import { MOB_MODE } from '../rules/index.js';
import { createItemView } from './models/weapons.js';
import { createMobView } from './mobView.js';
import { createShots } from './shots.js';
import { createFireViews } from './fireZones.js';

export function createGameView(scene, popups) {
  const items = new Map(); // 땅에 떨어진 무기와 방어구
  const mobViews = new Map();
  const shots = createShots(scene);
  const fires = createFireViews(scene);
  const mobPos = new Map(); // 이번 프레임에 그린 살아 있는 몹 위치 (자동 조준용)

  /** createGame 에 넘길 알림 받는 곳 */
  const handlers = {
    onItemAdd(id, it) { items.set(id, Object.assign(createItemView(scene, it.kind, it.x, it.z), { x: it.x, z: it.z, kind: it.kind, ammo: it.ammo })); },
    onItemRemove(id) { items.get(id)?.dispose(); items.delete(id); },
    onMobAdd(id, mob) { mobViews.set(id, { view: createMobView(scene, mob.kind), mob }); },
    onMobRemove(id) { mobViews.get(id)?.view.dispose(); mobViews.delete(id); },
    onShotAdd(id, shot) { shots.add(id, shot); },
    onShotRemove(id) { shots.remove(id); },
    onFireAdd(id, f) { fires.add(id, f); },
    onFireRemove(id) { fires.remove(id); },
  };

  return {
    handlers,
    items,
    mobPos,
    /** 매 프레임. smoother/alpha: 틱 사이 이어 그리기, gameMs: 지금 게임 시각(ms), t: 화면 시간(초) */
    update({ smoother, alpha, gameMs, dt, t }) {
      mobPos.clear();
      for (const [id, { view, mob }] of mobViews) {
        const s = smoother.sample(mob, alpha);
        const dmg = view.update(mob, s, dt, t);
        if (dmg) popups.spawn(s.x, 2.1, s.z, String(dmg), mob.hp <= 0 ? '#ffd23a' : '#fff');
        if (mob.mode !== MOB_MODE.DEAD) mobPos.set(id, s);
      }
      for (const it of items.values()) it.update(t);
      shots.update(gameMs, dt);
      fires.update(gameMs, t);
    },
    /** 화면의 게임 물체를 모두 지운다 */
    clear() {
      for (const v of items.values()) v.dispose();
      for (const { view } of mobViews.values()) view.dispose();
      items.clear(); mobViews.clear(); mobPos.clear();
      shots.clear(); fires.clear();
    },
  };
}
