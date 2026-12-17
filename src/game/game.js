// 게임 한 판: 브라우저 안에서 혼자 돌아가는 게임 계산.
// 매 틱 진행 순서를 정하고, 화면(main.js)이 부르는 조작(이동, 줍기, 공격, 무기 바꾸기)을 받는다.
// 실제 규칙은 기능별 파일에 있다: items.js(줍기/드랍/무기 칸), combat.js(공격/탄/피해), fire.js(불 장판), mobs/(몹)
import {
  TICK_DT, ZONE_CYCLE, PLAYER_HP, REGEN_DELAY, REGEN_RATE,
  sanitizeInput, stepPlayer, spawnPoint,
} from '../rules/index.js';
import { WatchedMap, createPlayer } from './entities.js';
import { createItems } from './items.js';
import { createCombat } from './combat.js';
import { createMobs } from './mobs/index.js';
import { createFire } from './fire.js';
import { createMission } from './mission.js';
import { CURRENT_LEVEL } from '../levels/index.js';

/** 플레이어(나)의 id. 몹과 탄 코드는 여러 대상을 다룰 수 있게 Map 으로 되어 있어서 id 가 필요하다 */
export const PLAYER_ID = 'me';

/**
 * 새 게임을 만든다.
 * on: 화면에 알릴 콜백 { onItemAdd, onItemRemove, onMobAdd, onShotAdd, onShotRemove, onFireAdd, onFireRemove }
 *     (모두 (id, 물체) 를 받는다. 게임을 만드는 순간 놓이는 아이템/몹도 알려준다)
 * opts.level: 할 레벨 (levels/index.js 의 loadLevel 결과). 없으면 지금 레벨(1단계)
 */
export function createGame(on = {}, { level = CURRENT_LEVEL } = {}) {
  const game = {
    state: {
      players: new Map(),
      items: new WatchedMap(on.onItemAdd, on.onItemRemove),
      mobs: new WatchedMap(on.onMobAdd, on.onMobRemove),
      shots: new WatchedMap(on.onShotAdd, on.onShotRemove),
      fires: new WatchedMap(on.onFireAdd, on.onFireRemove),
      zoneTime: ZONE_CYCLE,
      time: 0, // 게임 시각(ms). 탄과 불 장판 그리기의 기준
    },
    extra: new Map(), // id -> 화면에 안 보이는 플레이어 값 (공격 쿨다운, 마지막으로 맞은 시각...)
    now: 0,           // 게임이 시작된 뒤 흐른 시간 (초)
    dt: TICK_DT,
    spawnCount: 0,
  };
  game.items = createItems(game);
  game.combat = createCombat(game);
  game.mobs = createMobs(game);
  game.fire = createFire(game);
  game.mission = createMission(game, level);

  // 나
  const player = createPlayer();
  const sp = spawnPoint(game.spawnCount++);
  Object.assign(player, { x: sp.x, z: sp.z, hp: PLAYER_HP });
  game.state.players.set(PLAYER_ID, player);
  game.extra.set(PLAYER_ID, { nextAttack: 0, lastHurt: -99, respawnAt: 0, regen: 0 });

  game.items.spawnAll();
  game.mobs.spawnAll(level.mobs);
  game.mission.spawn();

  /** 한 틱 진행. input: { x, z (이동 방향), m (세기 0~1), r (달리기) } */
  function tick(input) {
    game.now += TICK_DT;
    game.state.time = Math.round(game.now * 1000);

    // 자기장: 60초마다 처음부터 다시 줄어드는 데모 (아직 피해 없음)
    let zt = game.state.zoneTime - TICK_DT;
    if (zt <= 0) zt += ZONE_CYCLE;
    game.state.zoneTime = zt;

    stepMe(input);
    game.mobs.tick();
    game.combat.stepShots(TICK_DT);
    game.fire.tick();
    game.items.tick();
  }

  function stepMe(input) {
    const p = player, ex = game.extra.get(PLAYER_ID);
    if (p.hp <= 0) {
      if (game.now >= ex.respawnAt) {
        const sp = spawnPoint(game.spawnCount++);
        p.x = sp.x; p.z = sp.z; p.vx = 0; p.vz = 0; p.hp = PLAYER_HP;
      }
      return; // 쓰러져 있으면 움직이지 않는다
    }
    if (p.hp < PLAYER_HP && game.now - ex.lastHurt > REGEN_DELAY) {
      ex.regen += REGEN_RATE * TICK_DT;
      if (ex.regen >= 1) { const n = Math.floor(ex.regen); ex.regen -= n; p.hp = Math.min(PLAYER_HP, p.hp + n); }
    }
    stepPlayer(p, sanitizeInput(input));
  }

  return {
    /** 게임 안의 모든 물체 (읽기용) */
    state: game.state,
    /** 나 */
    player,
    /** 지금 게임 시각(ms) */
    get time() { return game.state.time; },
    tick,
    /** 가까운 아이템 줍기 */
    interact() { game.items.pickup(PLAYER_ID); },
    /** 공격. aim: 방향(라디안), dist: 불덩이가 떨어질 거리 (조준한 대상까지) */
    attack(aim, dist) { game.combat.attack(PLAYER_ID, { aim, dist }); },
    /** 미션 진행 상황 { total, killed, cleared, clearTime } (읽기용) */
    mission: game.mission.state,
    /** 레벨 정보 { name, goal, tutorial } */
    level,
    /** 이 몹이 미션 보스인지 */
    isBoss: id => game.mission.isBoss(id),
    /** 1번/2번 무기 칸으로 바꿔 들기 (0 또는 1) */
    selectSlot(n) { game.items.selectSlot(PLAYER_ID, n); },
    /** 테스트와 개발용: 내부 모듈 (items, combat, mobs, fire, now...) */
    internals: game,
  };
}
