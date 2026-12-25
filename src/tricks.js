// 기술 판정. 애매하면 평범한 연기로 처리한다. pitchDeg는 위를 볼 때 양수.
export const exhaleStyle = ({ strength, pitchDeg, aimsAtTray }) => {
  if (aimsAtTray && strength <= .35) return 'waterfall';
  if (pitchDeg > -25) return 'plain';
  return strength >= .7 ? 'dragon' : 'nose';
};
export const pulseStyle = ({ strength }) => (strength < .3 ? 'ghost' : strength < .7 ? 'ring' : 'smallRing');
export const isFrench = ({ amount, quietFor, pitchDeg }) => amount > .2 && quietFor >= .8 && pitchDeg >= 15;
export const isGhostPull = ({ ballAge, dist, headForwardSpeed }) => ballAge <= 1.5 && dist <= .25 && headForwardSpeed >= .35;
export const isTwirl = ({ grip, rollSpeed, heldFor }) => grip === 'scissor' && rollSpeed >= 9 && heldFor >= .08;
export const isLighterSnap = ({ wristSpeed, state }) => state === 'closed' && wristSpeed >= 8;

export function isToss({ vel, pos, mouth }) {
  if (vel.y < .5) return false;
  for (let t = 0; t < 1; t += .02) if (Math.hypot(pos.x + vel.x * t - mouth.x, pos.y + vel.y * t - 4.9 * t * t - mouth.y, pos.z + vel.z * t - mouth.z) <= .15) return true;
  return false;
}

export const TRICKS = [
  ['ring', '도넛', '연기를 머금고 "훅" 짧게 끊어 내쉬기'],
  ['rings', '연속 도넛', '짧게 여러 번 끊어 내쉬기'],
  ['through', '도넛 통과', '큰 도넛 뒤로 세고 짧게 불어 작은 도넛을 통과시키기'],
  ['push', '도넛 밀기', '도넛 뒤에서 손바닥으로 천천히 밀기'],
  ['heart', '하트', '도넛 위쪽을 손가락으로 살짝 누르기'],
  ['nose', '코로 내뿜기', '고개를 숙이고 내쉬기'],
  ['dragon', '드래곤', '고개를 숙이고 세게 내쉬기. 코와 입 양옆으로 나온다'],
  ['french', '프렌치 인헤일', '머금은 채 턱을 들고 잠시 멈추기. 입에서 코로 흘러 올라간다'],
  ['ghost', '고스트', '약하게 짧게 내쉬어 덩어리를 띄우고 고개를 내밀어 다시 삼키기'],
  ['waterfall', '폭포', '트레이를 향해 천천히 내쉬기. 연기가 바닥에 깔려 흐른다'],
  ['tornado', '토네이도', '깔린 연기를 손날로 훑어 올리기'],
  ['twirl', '손가락 돌리기', '끼운 담배를 손목을 빠르게 비틀어 한 바퀴 돌리기'],
  ['toss', '던져 물기', '담배를 입 쪽으로 살짝 던지기'],
  ['snap', '라이터 스냅', '라이터를 쥐고 손목을 털어 뚜껑 열기'],
].map(([id, name, how]) => ({ id, name, how }));
