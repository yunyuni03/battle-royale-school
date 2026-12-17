// 몹 하나를 화면에 그린다: 모양(models/mobs.js) + 체력바, 맞으면 번쩍, 쓰러짐, 다시 나타남,
// 유령사신의 사슬, 마법사 순간이동 연기 같은 공통 효과
import * as THREE from 'three';
import { MOB_ACT, MOB_MODE, mobOf } from '../rules/index.js';
import { MOB_BUILDERS } from './models/mobs.js';
import { barSprite, disposeTree } from './models/parts.js';
import { createBossMarker } from './bossMarker.js';

const TIER_COLOR = { 0: 0xffffff, 1: 0xe8463a, 2: 0xff9f1a, 3: 0xa64dff }; // 체력바 색으로 단계 표시

export function createMobView(scene, kind) {
  const def = mobOf(kind);
  // 맞았을 때 하얗게 번쩍이도록 몹마다 재질을 따로 쓴다
  const mats = [];
  const m = (color, o = {}) => {
    const x = o.basic
      ? new THREE.MeshBasicMaterial({ color })
      : new THREE.MeshLambertMaterial({ color, transparent: o.opacity != null, opacity: o.opacity ?? 1 });
    mats.push(x);
    return x;
  };
  const model = (MOB_BUILDERS[kind] ?? MOB_BUILDERS.wolf)(m);
  const eyeColors = model.eyes.map(e => e.color.getHex());

  const root = new THREE.Group();
  root.add(model.body);

  // 체력바 (맞았을 때만 보임)
  const hpGroup = new THREE.Group(); hpGroup.position.y = model.barY / model.scale; hpGroup.visible = false;
  const bg = barSprite(0x1d2b36); bg.scale.set(1.24, 0.2, 1); bg.position.x = -0.62;
  const fill = barSprite(TIER_COLOR[def.tier] ?? 0xe8463a); fill.scale.set(1.16, 0.12, 1); fill.position.x = -0.58; fill.renderOrder = 12;
  hpGroup.add(bg, fill);
  root.add(hpGroup);

  // 유령사신 사슬: 던질 때 바라보는 방향으로 길게 뻗는다
  let chain = null;
  if (def.chain) {
    chain = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 1), new THREE.MeshBasicMaterial({ color: 0x9aa0aa }));
    chain.visible = false;
    root.add(chain);
  }
  // 순간이동 연기
  const puffMat = new THREE.MeshBasicMaterial({ color: 0xb59bff, transparent: true, opacity: 0, depthWrite: false });
  const puff = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), puffMat);
  puff.position.y = 1.2; puff.visible = false;
  scene.add(puff);

  // 보스: 머리 위 화살표
  const marker = def.boss ? createBossMarker(scene, model.barY + 0.2) : null;

  root.scale.setScalar(model.scale);
  root.visible = false;
  scene.add(root);

  let walkT = 0, flash = 0, deadT = 0, lastMode = -1, lastHp = -1, lastAct = -1, alpha = 1;
  let actKind = 0, actT = 9, actSeq = 0, puffT = 9;
  return {
    root,
    /** mob: 게임의 몹 데이터 {hp, mode, act, actKind}, s: 보간된 {x, z, facing, speed}. 맞은 양을 돌려준다 */
    update(mob, s, dt, time) {
      let damage = 0;
      if (lastHp >= 0 && mob.hp < lastHp) { damage = lastHp - mob.hp; flash = 1; }
      lastHp = mob.hp;
      if (lastAct >= 0 && mob.act !== lastAct) {
        actKind = mob.actKind; actT = 0; actSeq++;
        if (actKind === MOB_ACT.BLINK) { puffT = 0; puff.position.set(root.position.x, 1.2, root.position.z); }
      }
      lastAct = mob.act;
      if (mob.mode !== lastMode) {
        if (mob.mode === MOB_MODE.DEAD) deadT = 0;
        if (lastMode === MOB_MODE.DEAD || lastMode === -1) alpha = 0; // 새로 나타남
        lastMode = mob.mode;
      }
      actT += dt;
      root.position.set(s.x, 0, s.z);
      model.body.rotation.y = s.facing;

      const dead = mob.mode === MOB_MODE.DEAD;
      const speed = dead ? 0 : s.speed;
      walkT += dt * speed * model.walkScale;
      model.animate({
        walkT, k: Math.min(1, speed / 2), act: actKind, actT, actSeq, time,
        chase: mob.mode === MOB_MODE.CHASE,
      });
      // 쫓아올 때는 눈이 빨개진다
      model.eyes.forEach((e, i) => e.color.setHex(mob.mode === MOB_MODE.CHASE ? 0xff3b30 : eyeColors[i]));

      flash = Math.max(0, flash - dt * 6);
      for (const x of mats) if (x.emissive) x.emissive.setScalar(flash * 0.8);

      if (chain) {
        const throwing = actKind === MOB_ACT.CHAIN && actT < 0.9;
        chain.visible = throwing && !dead;
        if (throwing) {
          const out = actT < 0.6 ? actT / 0.6 : 1 - (actT - 0.6) / 0.3;
          const len = Math.max(0.01, def.chain.range * out) / model.scale;
          chain.scale.z = len;
          chain.position.set(Math.sin(s.facing) * len / 2, 1.6, Math.cos(s.facing) * len / 2);
          chain.rotation.y = s.facing;
        }
      }

      puffT += dt;
      puff.visible = puffT < 0.5;
      if (puff.visible) { puff.scale.setScalar(0.6 + puffT * 3); puffMat.opacity = 0.6 * (1 - puffT / 0.5); }

      if (dead) {
        deadT += dt;
        model.body.rotation.z = Math.min(1, deadT / 0.3) * Math.PI / 2;
        model.body.position.y = Math.min(1, deadT / 0.3) * 0.35;
        alpha = deadT > 1.2 ? Math.max(0, 1 - (deadT - 1.2) / 0.6) : 1;
      } else {
        model.body.rotation.z = 0; model.body.position.y = 0;
        alpha = Math.min(1, alpha + dt * 2);
      }
      model.body.scale.setScalar(0.4 + 0.6 * alpha);
      root.visible = alpha > 0.01;

      marker?.update(s.x, s.z, time, !dead);
      hpGroup.visible = !dead && mob.hp < def.hp;
      fill.scale.x = 1.16 * Math.max(0, mob.hp / def.hp);
      return damage;
    },
    dispose() {
      scene.remove(root, puff); disposeTree(root); puff.geometry.dispose();
      for (const x of mats) x.dispose();
      bg.material.dispose(); fill.material.dispose(); puffMat.dispose();
      chain?.material.dispose();
      marker?.dispose();
    },
  };
}
