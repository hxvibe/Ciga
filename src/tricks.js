// 기술 판정. pitchDeg는 위를 볼 때 양수. want: 트레이에 펼쳐 둔 기술 카드. 그 기술 쪽으로 너그럽게 본다
export const exhaleStyle = ({ strength, pitchDeg, aimsAtTray, want }) => {
  const nose = want === 'nose' || want === 'dragon';
  if (aimsAtTray && !nose && strength <= (want === 'waterfall' ? .8 : .4)) return 'waterfall';
  if (pitchDeg > (nose ? -12 : -22)) return 'plain';
  return strength >= (want === 'dragon' ? .3 : want === 'nose' ? .9 : .7) ? 'dragon' : 'nose';
};
const RINGS = ['ring', 'rings', 'push', 'heart']; // 이 카드에서는 세든 약하든 도넛
export const pulseStyle = ({ strength, want, big = false }) => { // big: 앞에 큰 도넛이 떠 있다
  if (RINGS.includes(want)) return 'ring';
  if (want === 'through') return big ? 'smallRing' : 'ring';
  if (want === 'ghost') return 'ghost';
  return strength < .25 ? 'ghost' : strength < .75 ? 'ring' : 'smallRing';
};
export const isFrench = ({ amount, quietFor, pitchDeg, want }) => amount > .12 && quietFor >= .4 && pitchDeg >= (want === 'french' ? 6 : 10);
export const isGhostPull = ({ ballAge, dist, headForwardSpeed }) => ballAge <= 3.2 && dist <= .32 && headForwardSpeed >= .2;
export const isTwirl = ({ grip, rollSpeed, heldFor }) => grip === 'scissor' && rollSpeed >= 7 && heldFor >= .06;
export const isLighterSnap = ({ wristSpeed, state }) => state === 'closed' && wristSpeed >= 6;

export function isToss({ vel, pos, mouth }) {
  if (vel.y < .5) return false;
  for (let t = 0; t < 1; t += .02) if (Math.hypot(pos.x + vel.x * t - mouth.x, pos.y + vel.y * t - 4.9 * t * t - mouth.y, pos.z + vel.z * t - mouth.z) <= .15) return true;
  return false;
}

export const TRICKS = [
  ['ring', '도넛', '담배를 입에서 떼고, 촛불을 끄듯 "훅" 짧게 끊어 내쉬기'],
  ['rings', '연속 도넛', '한 번 머금고 "훅, 훅, 훅" 여러 번 끊어 내쉬기'],
  ['through', '도넛 통과', '도넛을 하나 띄우고 바로 "훅" 한 번 더. 작은 도넛이 따라가 통과한다'],
  ['push', '도넛 밀기', '도넛 뒤에서 손바닥으로 천천히 밀기'],
  ['heart', '하트', '떠 있는 도넛 위쪽에 손끝을 살짝 대고 있기'],
  ['nose', '코로 내뿜기', '고개를 조금 숙이고 "후-" 내쉬기'],
  ['dragon', '드래곤', '고개를 조금 숙이고 세게 "후-" 내쉬기. 코와 입 양옆으로 나온다'],
  ['french', '프렌치 인헤일', '머금은 채 턱을 살짝 들고 숨을 멈추기. 입에서 코로 흘러 올라간다'],
  ['ghost', '고스트', '"훅" 내쉬어 덩어리를 띄우고, 고개를 내밀어 다시 삼키기'],
  ['waterfall', '폭포', '트레이를 보면서 천천히 "후-" 내쉬기. 연기가 바닥에 깔려 흐른다'],
  ['tornado', '토네이도', '깔린 연기를 손날로 훑어 올리기'],
  ['twirl', '손가락 돌리기', '검지와 중지 사이에 끼운 담배를 손목을 비틀어 한 바퀴 돌리기'],
  ['toss', '던져 물기', '담배를 입 쪽으로 살짝 던지기'],
  ['snap', '라이터 스냅', '라이터를 쥐고 손목을 털어 뚜껑 열기'],
].map(([id, name, how]) => ({ id, name, how }));
