// 화면 위 정보 표시(HUD): 체력, 무기 칸 2개, 방어구, 줍기 안내, 맞았을 때 붉은 화면, 쓰러짐 안내
import { PLAYER_HP, RESPAWN_TIME, ARMOR, ARMOR_KINDS, isArmor, weaponOf } from './rules/index.js';

const $ = id => document.getElementById(id);

/** 받침에 따라 '로' / '으로' (받침 ㄹ 은 '로') */
function withRo(word) {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  if (c < 0 || c > 11171) return '로';
  const jong = c % 28;
  return jong === 0 || jong === 8 ? '로' : '으로';
}

/** 줍기 버튼에 쓸 말 */
function pickupLabel(item, me) {
  if (isArmor(item.kind)) return `${ARMOR[item.kind].name} 입기`;
  const name = weaponOf(item.kind).name;
  const stacks = weaponOf(item.kind).maxAmmo && (item.kind === me.weapon || item.kind === me.other);
  if (stacks) return `${name} 줍기 (+${Math.max(1, item.ammo)})`;
  const full = me.weapon && me.other; // 두 칸이 다 차 있으면 지금 든 무기와 바꾼다
  return full ? `${name}${withRo(name)} 바꾸기` : `${name} 줍기`;
}

export function createHud() {
  let lastHp = PLAYER_HP;
  let deadAt = 0;
  let hurtTimer = 0;

  return {
    /** me: 내 플레이어, near: 주울 수 있는 가장 가까운 아이템 (없으면 null) */
    update(me, near, dt) {
      const hp = me.hp;
      $('hpfill').style.width = `${(hp / PLAYER_HP) * 100}%`;
      $('hptext').textContent = hp;
      $('hpbar').classList.toggle('low', hp <= 30);
      // 무기 칸 2개: 지금 든 칸은 진하게
      const slotKinds = me.slot === 0 ? [[me.weapon, me.ammo], [me.other, me.otherAmmo]] : [[me.other, me.otherAmmo], [me.weapon, me.ammo]];
      slotKinds.forEach(([kind, ammo], i) => {
        const sw = weaponOf(kind);
        const text = kind ? (sw.ammo ? `${sw.name} ×${ammo}` : sw.name) : '비어 있음';
        const el = $(`slot${i}`);
        const html = `<b>${i + 1}</b>${text}`;
        if (el.innerHTML !== html) el.innerHTML = html;
        el.classList.toggle('on', i === me.slot);
        $(`slotbtn${i}`).classList.toggle('on', i === me.slot);
      });
      const armor = ARMOR_KINDS.map(k => `<i class="${me.armor & ARMOR[k].bit ? 'on' : ''}">${ARMOR[k].name}</i>`).join('');
      if ($('armor').innerHTML !== armor) $('armor').innerHTML = armor;
      const label = near ? pickupLabel(near, me) : '';
      $('promptname').textContent = label;
      $('prompt').classList.toggle('on', !!near);
      $('grab').classList.toggle('on', !!near);
      $('grab').textContent = label;

      if (hp < lastHp && hp > 0) { $('hurt').classList.add('on'); hurtTimer = 0.12; }
      if (hurtTimer > 0 && (hurtTimer -= dt) <= 0) $('hurt').classList.remove('on');
      if (hp <= 0 && lastHp > 0) deadAt = performance.now();
      lastHp = hp;
      $('dead').classList.toggle('on', hp <= 0);
      if (hp <= 0) {
        const left = Math.max(1, Math.ceil(RESPAWN_TIME - (performance.now() - deadAt) / 1000));
        $('deadtime').textContent = `${left}초 뒤 다시 일어나요`;
      }
    },
    /** 자기장 남은 시간과 내 위치 */
    updateZone(zoneTime, p, outside) {
      $('zone').textContent = `0:${String(Math.ceil(zoneTime)).padStart(2, '0')}`;
      $('pos').textContent = outside ? '자기장 밖!' : `${p.x.toFixed(0)}, ${(-p.z).toFixed(0)}`;
      $('pos').style.color = outside ? '#8a5cff' : '';
    },
  };
}
