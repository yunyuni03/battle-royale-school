// 미션: 레벨의 보스를 모두 쓰러뜨리면 클리어.
// 보스가 쓰러질 때마다 mobs/index.js 가 mobDied 를 부른다.
export function createMission(game, level) {
  const state = {
    total: level.bosses.length, // 쓰러뜨려야 할 보스 수 (0 이면 미션 없음)
    killed: 0,
    cleared: false,
    clearTime: 0, // 클리어까지 걸린 시간 (초)
  };
  const bossIds = new Set();

  return {
    state,
    /** 보스를 놓고 몹 id 를 기억해 둔다 */
    spawn() {
      for (const b of level.bosses) bossIds.add(game.mobs.add('boss', b));
    },
    isBoss: id => bossIds.has(id),
    mobDied(id) {
      if (!bossIds.has(id) || state.cleared) return;
      state.killed++;
      if (state.killed >= state.total) {
        state.cleared = true;
        state.clearTime = game.now;
      }
    },
  };
}
