// 조작: 키보드(WASD/방향키/Shift), 마우스 시선, 모바일 가상 조이스틱 + 오른손 시선 드래그
const $ = id => document.getElementById(id);

export function createInput(canvas, view, { onInteract, onSlot } = {}) {
  const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
  if (isTouch) {
    document.body.classList.add('touch');
    $('help').textContent = '왼쪽 드래그 이동 · 오른쪽 드래그 시선';
    $('lockhint').remove();
  }
  const active = () => document.body.classList.contains('playing');

  const keys = {};
  addEventListener('keydown', e => {
    if (!active()) return;
    if (e.code === 'KeyE' && !e.repeat) onInteract?.();
    if ((e.code === 'Digit1' || e.code === 'Numpad1') && !e.repeat) onSlot?.(0);
    if ((e.code === 'Digit2' || e.code === 'Numpad2') && !e.repeat) onSlot?.(1);
    keys[e.code] = true;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    hideHelp();
  });
  addEventListener('keyup', e => { keys[e.code] = false; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

  const stick = $('stick'), knob = $('knob');
  const joy = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  const R = 55;
  const lookT = { id: null, x: 0, y: 0 };
  let mouseDrag = false;
  let mouseAttack = false;

  canvas.addEventListener('pointerdown', e => {
    if (!active()) return;
    if (e.pointerType === 'mouse') {
      hideHelp();
      if (document.pointerLockElement !== canvas) {
        try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (_) {}
        mouseDrag = true; // 포인터 잠금이 막혀도 드래그로 회전
      } else if (e.button === 0) {
        mouseAttack = true; // 시선이 잠긴 상태에서 클릭 = 공격
      }
      return;
    }
    if (e.clientX > innerWidth / 2) {
      if (lookT.id !== null) return;
      lookT.id = e.pointerId; lookT.x = e.clientX; lookT.y = e.clientY;
      canvas.setPointerCapture(e.pointerId); hideHelp();
      return;
    }
    if (joy.id !== null) return;
    joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = joy.y = 0;
    stick.style.left = e.clientX + 'px'; stick.style.top = e.clientY + 'px';
    stick.classList.add('on'); knob.style.transform = '';
    canvas.setPointerCapture(e.pointerId); hideHelp();
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId === lookT.id) {
      view.look(e.clientX - lookT.x, e.clientY - lookT.y, 0.008);
      lookT.x = e.clientX; lookT.y = e.clientY;
      return;
    }
    if (e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    joy.x = dx / R; joy.y = dy / R;
    knob.style.transform = `translate(${dx}px,${dy}px)`;
  });
  addEventListener('mousemove', e => {
    if (document.pointerLockElement === canvas || mouseDrag) view.look(e.movementX, e.movementY, 0.0035);
  });
  addEventListener('mouseup', () => { mouseDrag = false; mouseAttack = false; });
  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    if (locked) mouseDrag = false;
    const h = $('lockhint'); if (h) h.style.opacity = locked ? 0 : 1;
  });
  canvas.addEventListener('wheel', e => { e.preventDefault(); view.zoom(e.deltaY * 0.02); }, { passive: false });
  const endJoy = e => {
    if (e.pointerId === lookT.id) { lookT.id = null; return; }
    if (e.pointerId !== joy.id) return;
    joy.id = null; joy.x = joy.y = 0; stick.classList.remove('on');
  };
  canvas.addEventListener('pointerup', endJoy);
  canvas.addEventListener('pointercancel', endJoy);

  let dashHeld = false;
  const dashBtn = $('dash');
  dashBtn.addEventListener('pointerdown', e => { e.preventDefault(); dashHeld = true; dashBtn.classList.add('on'); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) dashBtn.addEventListener(ev, () => { dashHeld = false; dashBtn.classList.remove('on'); });

  let atkHeld = false;
  const atkBtn = $('atk');
  atkBtn.addEventListener('pointerdown', e => { e.preventDefault(); atkHeld = true; atkBtn.classList.add('on'); hideHelp(); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) atkBtn.addEventListener(ev, () => { atkHeld = false; atkBtn.classList.remove('on'); });
  $('grab').addEventListener('pointerdown', e => { e.preventDefault(); onInteract?.(); });
  // 휴대폰: 무기 칸 버튼
  for (const n of [0, 1]) $(`slotbtn${n}`).addEventListener('pointerdown', e => { e.preventDefault(); onSlot?.(n); });

  let helpShown = true;
  function hideHelp() {
    if (!helpShown) return;
    helpShown = false;
    setTimeout(() => { $('help').style.opacity = 0; }, 2500);
  }

  /** 지금 입력을 월드 기준 이동 방향으로 바꿔서 돌려준다 */
  function sample(yaw) {
    let ix = 0, iz = 0;
    if (keys.KeyW || keys.ArrowUp) iz -= 1;
    if (keys.KeyS || keys.ArrowDown) iz += 1;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1;
    if (keys.KeyD || keys.ArrowRight) ix += 1;
    let mag = Math.hypot(ix, iz);
    if (mag > 0) { ix /= mag; iz /= mag; mag = 1; }
    if (joy.id !== null) {
      const jm = Math.hypot(joy.x, joy.y);
      if (jm > 0.12) { ix = joy.x / jm; iz = joy.y / jm; mag = Math.min(1, (jm - 0.12) / 0.75); }
    }
    // 시선 기준으로 회전: 화면 위(-z) = 카메라가 보는 방향
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const wx = ix * c + iz * sn, wz = -ix * sn + iz * c;
    return { x: wx, z: wz, m: mag, r: !!(keys.ShiftLeft || keys.ShiftRight || dashHeld) };
  }

  /** 공격 버튼을 누르고 있는지 (누르고 있으면 쿨다운마다 계속 휘두른다) */
  const attacking = () => active() && (atkHeld || mouseAttack || !!keys.Space || !!keys.KeyJ);

  return { sample, attacking };
}
