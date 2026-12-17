// 튜토리얼 안내: 처음 하는 사람이 게임 방식을 알 수 있게 단계별로 짧게 알려준다.
//  1) 미션 목표   2) 무기 줍기 (줍기 버튼 강조)   3) 공격 (공격 버튼 강조)   4) 보스 찾아가기
// 보스 머리 위 화살표는 view/bossMarker.js, 미니맵은 minimap.js 에 있다.
const $ = id => document.getElementById(id);

const STEP = { GOAL: 0, PICKUP: 1, ATTACK: 2, FIND: 3, DONE: 4 };

export function createTutorial({ enabled, goal }) {
  const guide = $('guide');
  const touch = () => document.body.classList.contains('touch');
  let step = enabled ? STEP.GOAL : STEP.DONE;
  let stepT = 0;
  let lastAtk = -1;

  function show(html) {
    if (guide.innerHTML !== html) guide.innerHTML = html;
    guide.classList.toggle('on', !!html);
  }
  function go(s) { step = s; stepT = 0; }

  return {
    /** me: 내 플레이어, near: 주울 수 있는 아이템 (없으면 null) */
    update(me, near, dt) {
      stepT += dt;
      const attacked = lastAtk >= 0 && me.atk !== lastAtk;
      lastAtk = me.atk;
      const hasWeapon = !!(me.weapon || me.other);
      let pulseGrab = false, pulseAtk = false, html = '';

      switch (step) {
        case STEP.GOAL:
          html = `<b>미션</b> ${goal}<br><small>미니맵의 하얀 점, 머리 위 화살표가 보스예요</small>`;
          if (stepT > 5) go(hasWeapon ? STEP.ATTACK : STEP.PICKUP);
          break;
        case STEP.PICKUP:
          if (hasWeapon) { go(STEP.ATTACK); break; }
          if (near) {
            pulseGrab = true;
            html = touch() ? '노란 <b>줍기</b> 버튼을 눌러 무기를 주우세요' : '<kbd>E</kbd> 키를 눌러 무기를 주우세요';
          } else {
            html = '먼저 무기를 구해요. 바닥에 놓인 <b>무기 가까이</b> 가 보세요';
          }
          break;
        case STEP.ATTACK:
          pulseAtk = touch();
          html = touch()
            ? '<b>공격</b> 버튼을 누르면 가까운 몹을 자동으로 노려 때려요'
            : '<kbd>Space</kbd> 나 클릭으로 공격해요. 가까운 몹을 자동으로 노려요';
          if (attacked || stepT > 10) go(STEP.FIND);
          break;
        case STEP.FIND:
          html = '<b>화살표</b>를 따라 보스를 찾아가세요. <b>늑대</b>가 지키고 있어요!';
          if (stepT > 7) go(STEP.DONE);
          break;
      }
      // 무기가 없을 때 무기 근처에 가면 언제든 줍기 버튼을 강조
      if (enabled && !hasWeapon && near) pulseGrab = true;

      show(me.hp > 0 ? html : '');
      $('grab').classList.toggle('pulse', pulseGrab);
      $('prompt').classList.toggle('pulse', pulseGrab);
      $('atk').classList.toggle('pulse', pulseAtk);
    },
  };
}
