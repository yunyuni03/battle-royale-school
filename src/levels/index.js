// 레벨(미션) 목록. 레벨 파일의 [가로, 세로] 좌표를 게임 안 좌표 {x, z} 로 바꿔 준다.
// (화면 오른쪽 위에 보이는 세로 값은 게임 안 z 의 반대 부호라서 z = -세로)
import { MOB_HOMES } from '../rules/index.js';
import tutorial from './tutorial.js';

/** 레벨 파일을 게임이 쓰는 모양으로 바꾼다 */
export function loadLevel(def) {
  return {
    name: def.name ?? '',
    goal: def.goal ?? '',
    tutorial: !!def.tutorial,
    bosses: (def.bosses ?? []).map(([x, y]) => ({ kind: 'boss', x, z: -y })),
    mobs: (def.mobs ?? []).map(([kind, x, y]) => ({ kind, x, z: -y })),
  };
}

/** 1단계: 튜토리얼 미션 */
export const TUTORIAL = loadLevel(tutorial);

/** 미션 없이 모든 몹이 사는 자유 모드 (예전 방식, 테스트에서 씀) */
export const FREE_PLAY = { name: '자유 모드', goal: '', tutorial: false, bosses: [], mobs: MOB_HOMES };

/** 지금 시작할 레벨 */
export const CURRENT_LEVEL = TUTORIAL;
