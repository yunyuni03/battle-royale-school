// 미니맵 (화면 오른쪽 위): 맵 모양, 내 위치와 바라보는 방향, 남은 보스 위치.
// 위쪽이 학교 건물 쪽(화면 위치 표시의 세로 + 방향)이다.
import { MAP, SCHOOL, TRACK, COURT, CRATES, LOW_WALLS, TREES } from './rules/index.js';

const $ = id => document.getElementById(id);

export function createMinimap() {
  const canvas = $('minimap');
  const ctx = canvas.getContext('2d');
  let size = 0;
  let base = null; // 바뀌지 않는 맵 그림 (한 번만 그림)

  function resize() {
    const css = canvas.clientWidth || 120;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (size === Math.round(css * dpr)) return;
    size = Math.round(css * dpr);
    canvas.width = canvas.height = size;
    base = drawBase();
  }

  /** 게임 좌표 -> 미니맵 픽셀 */
  const sx = x => (x + MAP) / (MAP * 2) * size;
  const sz = z => (z + MAP) / (MAP * 2) * size;
  const sl = l => l / (MAP * 2) * size;

  function drawBase() {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#7cc46a'; g.fillRect(0, 0, size, size);
    // 운동장 트랙
    g.strokeStyle = '#d9774b'; g.lineWidth = sl(TRACK.outer - TRACK.inner);
    g.beginPath(); g.arc(sx(TRACK.x), sz(TRACK.z), sl((TRACK.outer + TRACK.inner) / 2), 0, Math.PI * 2); g.stroke();
    // 농구장
    g.fillStyle = '#c9a77a';
    g.fillRect(sx(COURT.x - COURT.w / 2), sz(COURT.z - COURT.d / 2), sl(COURT.w), sl(COURT.d));
    // 학교 건물
    g.fillStyle = '#f2e6cf'; g.strokeStyle = '#8a7a63'; g.lineWidth = Math.max(1, size / 120);
    g.fillRect(sx(SCHOOL.x - SCHOOL.w / 2), sz(SCHOOL.z - SCHOOL.d / 2), sl(SCHOOL.w), sl(SCHOOL.d));
    g.strokeRect(sx(SCHOOL.x - SCHOOL.w / 2), sz(SCHOOL.z - SCHOOL.d / 2), sl(SCHOOL.w), sl(SCHOOL.d));
    // 상자, 낮은 벽, 나무
    g.fillStyle = '#a2794a';
    for (const k of CRATES) g.fillRect(sx(k.x - k.s / 2), sz(k.z - k.s / 2), sl(k.s), sl(k.s));
    g.fillStyle = '#9aa3a8';
    for (const w of LOW_WALLS) g.fillRect(sx(w.x - w.w / 2), sz(w.z - w.d / 2), sl(w.w), sl(w.d));
    g.fillStyle = '#3f8a3a';
    for (const t of TREES) { g.beginPath(); g.arc(sx(t.x), sz(t.z), sl(1.6 * t.s), 0, Math.PI * 2); g.fill(); }
    return c;
  }

  resize();
  addEventListener('resize', resize);

  return {
    /** me: {x, z, facing}, bosses: 살아 있는 보스 위치 [{x, z}], t: 화면 시간(초) */
    update(me, bosses, t) {
      resize();
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(base, 0, 0);
      // 보스: 깜빡이는 빨간 테두리의 흰 점
      const pulse = 1 + Math.sin(t * 6) * 0.25;
      for (const b of bosses) {
        const x = sx(b.x), y = sz(b.z);
        ctx.fillStyle = 'rgba(232,70,58,.35)';
        ctx.beginPath(); ctx.arc(x, y, size * 0.07 * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#e8463a'; ctx.lineWidth = size * 0.018;
        ctx.beginPath(); ctx.arc(x, y, size * 0.04, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      // 나: 바라보는 방향을 가리키는 삼각형
      const x = sx(me.x), y = sz(me.z), r = size * 0.055;
      const fx = Math.sin(me.facing), fz = Math.cos(me.facing);
      ctx.fillStyle = '#2f6bff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = size * 0.015;
      ctx.beginPath();
      ctx.moveTo(x + fx * r, y + fz * r);
      ctx.lineTo(x - fx * r * 0.7 + fz * r * 0.6, y - fz * r * 0.7 - fx * r * 0.6);
      ctx.lineTo(x - fx * r * 0.7 - fz * r * 0.6, y - fz * r * 0.7 + fx * r * 0.6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    },
  };
}
