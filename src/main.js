// 시작점: 시작 화면, 게임 루프(고정 틱 계산 + 매 프레임 그리기), 카메라.
// 게임 계산은 game/, 그리기는 view/, 화면 위 정보는 hud.js, 조작은 input.js 에 있다.
import { TICK_DT, MOB_MODE, zoneRadius, weaponOf, findPickup, autoTarget } from './rules/index.js';
import { createGame } from './game/game.js';
import { createWorld, createCharacter, createPopups } from './view/world.js';
import { createGameView } from './view/gameView.js';
import { createSmoother } from './view/smoothing.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createMinimap } from './minimap.js';
import { createTutorial } from './tutorial.js';
import { createMissionHud } from './missionHud.js';
import { CURRENT_LEVEL } from './levels/index.js';

const $ = id => document.getElementById(id);
const canvas = $('c');
const world = createWorld(canvas);
const { renderer, scene, camera, sun } = world;

// ---------- 시선 (카메라) ----------
const view = {
  yaw: 0, pitch: 0.96, dist: 24,
  look(dx, dy, sens) {
    this.yaw -= dx * sens;
    this.pitch = Math.max(0.45, Math.min(1.35, this.pitch + dy * sens));
  },
  zoom(d) { this.dist = Math.max(10, Math.min(34, this.dist + d)); },
};
const camFocus = { x: 0, z: 6 };

// ---------- 게임 ----------
let game = null;
let myChar = null;
const popups = createPopups(scene);
const gameView = createGameView(scene, popups);
const smoother = createSmoother();
const hud = createHud();
const minimap = createMinimap();
const missionHud = createMissionHud(CURRENT_LEVEL);
const tutorial = createTutorial({ enabled: CURRENT_LEVEL.tutorial, goal: CURRENT_LEVEL.goal });
$('lobbygoal').textContent = CURRENT_LEVEL.goal ? `${CURRENT_LEVEL.name} 미션: ${CURRENT_LEVEL.goal}` : '';

const input = createInput(canvas, view, {
  onInteract: () => game?.player.hp > 0 && game.interact(),
  onSlot: n => game?.player.hp > 0 && game.selectSlot(n),
});

function startGame() {
  game = createGame(gameView.handlers, { level: CURRENT_LEVEL });
  const p = game.player;
  myChar = createCharacter(scene, { name: '나', color: p.color, isMe: true });
  camFocus.x = p.x; camFocus.z = p.z;
  view.yaw = 0; // 시작하면 정면을 보도록
  $('lobby').style.display = 'none';
  document.body.classList.add('playing');
}
$('start').addEventListener('click', startGame);

// ---------- 루프 ----------
let last = performance.now();
let acc = 0;
let nextSwing = 0; // 공격 버튼을 누르고 있을 때 다음에 휘두를 시각
let lastArmor = 0;

/** 고정 틱(1/30초)마다 게임 계산을 진행한다 */
function stepGame(dt) {
  acc += dt;
  let steps = 0;
  while (acc >= TICK_DT && steps < 4) {
    const i = input.sample(view.yaw);
    smoother.capture([game.player, ...game.state.mobs.values()]);
    game.tick(i);
    acc -= TICK_DT; steps++;
  }
  if (steps === 4) acc = 0; // 너무 밀리면(탭을 내렸다 올림 등) 따라잡지 않고 버린다
}

/** 공격: 버튼을 누르고 있으면 쿨다운마다 가까운 몹 쪽으로 휘두른다 */
function tryAttack(now, p) {
  const self = game.player;
  if (self.hp <= 0 || !input.attacking() || now < nextSwing) return;
  const w = weaponOf(self.weapon);
  nextSwing = now + w.cooldown * 1000;
  const target = autoTarget(p, w, gameView.mobPos.values());
  const aim = target ? Math.atan2(target.x - p.x, target.z - p.z) : p.facing;
  const dist = target ? Math.hypot(target.x - p.x, target.z - p.z) : 0; // 불덩이는 대상 자리에 떨어짐
  myChar.swing(aim, self.weapon);
  game.attack(aim, dist);
}

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  const t = now / 1000;

  let focus = camFocus;
  if (game) {
    stepGame(dt);
    const alpha = acc / TICK_DT;
    const self = game.player;
    const p = smoother.sample(self, alpha);
    focus = p;

    myChar.setWeapon(self.weapon);
    myChar.setDead(self.hp <= 0);
    myChar.setArmor(self.armor);
    if (self.armor < lastArmor) popups.spawn(p.x, 2.6, p.z, '방어!', '#8fb4d9'); // 방어구가 쓰러질 공격을 막음
    lastArmor = self.armor;
    tryAttack(now, p);
    const near = self.hp > 0 ? findPickup({ x: p.x, z: p.z, armor: self.armor }, game.state.items)?.[1] : null;
    hud.update(self, near, dt);
    tutorial.update(self, near, dt);
    missionHud.update(game.mission, dt);
    const bosses = [];
    for (const [id, m] of game.state.mobs) if (m.kind === 'boss' && m.mode !== MOB_MODE.DEAD && game.isBoss(id)) bosses.push(m);
    minimap.update(p, bosses, t);
    myChar.update(p.x, p.z, p.facing, p.speed, dt);

    const zt = game.state.zoneTime;
    world.zone.setRadius(zoneRadius(zt));
    hud.updateZone(zt, p, Math.hypot(p.x, p.z) > zoneRadius(zt));

    gameView.update({ smoother, alpha, gameMs: game.time + alpha * TICK_DT * 1000, dt, t });
  } else {
    // 시작 화면에서는 천천히 맵을 둘러본다
    view.yaw += dt * 0.08;
    world.zone.setRadius(zoneRadius(60));
  }
  popups.update(dt);

  // 카메라 따라가기
  const k = 1 - Math.exp(-dt * 10);
  camFocus.x += (focus.x - camFocus.x) * k;
  camFocus.z += (focus.z - camFocus.z) * k;
  const { yaw, pitch, dist } = view;
  camera.position.set(
    camFocus.x + Math.sin(yaw) * Math.cos(pitch) * dist,
    Math.sin(pitch) * dist,
    camFocus.z + Math.cos(yaw) * Math.cos(pitch) * dist,
  );
  camera.lookAt(camFocus.x, 1.2, camFocus.z);
  sun.position.set(camFocus.x + 8, 20, camFocus.z + 6);
  sun.target.position.set(camFocus.x, 0, camFocus.z);

  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 개발 중 확인용
window.__game = { get game() { return game; }, view, gameView };
