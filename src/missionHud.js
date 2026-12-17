// 미션 진행 표시: 남은 보스 수, 보스를 쓰러뜨렸을 때 알림, 미션 클리어 화면
const $ = id => document.getElementById(id);

export function createMissionHud(level) {
  let lastKilled = 0;
  let shownClear = false;
  let toastTimer = 0;
  const active = level.bosses.length > 0;
  $('mission').style.display = active ? '' : 'none';
  $('missionname').textContent = level.name;
  $('again').addEventListener('click', () => location.reload());

  function toast(text) {
    const el = $('toast');
    el.textContent = text;
    el.classList.remove('on'); void el.offsetWidth; // 애니메이션 다시 시작
    el.classList.add('on');
    toastTimer = 2.2;
  }

  return {
    /** mission: { total, killed, cleared, clearTime } */
    update(mission, dt) {
      if (!active) return;
      const text = `${mission.killed} / ${mission.total}`;
      if ($('missioncount').textContent !== text) $('missioncount').textContent = text;
      if (mission.killed > lastKilled) {
        if (!mission.cleared) toast(`보스 처치! (${mission.killed}/${mission.total})`);
        lastKilled = mission.killed;
      }
      if (toastTimer > 0 && (toastTimer -= dt) <= 0) $('toast').classList.remove('on');
      if (mission.cleared && !shownClear) {
        shownClear = true;
        const s = Math.round(mission.clearTime);
        $('cleartime').textContent = `걸린 시간 ${Math.floor(s / 60)}분 ${s % 60}초`;
        $('clear').classList.add('on');
        $('help').style.display = 'none';
      }
    },
  };
}
