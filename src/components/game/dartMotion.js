// SVG 좌표계에서 바늘 끝이 회전축이다. 위로 향할 때의 각도는 0도다.
const PULL_MS = 160
const HIT_MS = PULL_MS + 330
const ZOOM_MS = HIT_MS + 135
export const THROW_MS = ZOOM_MS + 800

const clamp = t => Math.min(1, Math.max(0, t))
function smooth(t) {
  const u = clamp(t)
  return u * u * (3 - 2 * u)
}

export function dartPose(ms, [x, y]) {
  const pull = smooth(ms / PULL_MS)
  const flight = clamp((ms - PULL_MS) / (HIT_MS - PULL_MS))
  const impact = clamp((ms - HIT_MS) / 270)
  const zoom = smooth((ms - ZOOM_MS) / (THROW_MS - ZOOM_MS))

  // 살짝 당긴 뒤 착지 직전까지 가속한다. 가까운 섬에도 위에서 떨어지지 않게 활꼴 높이를 제한한다.
  const progress = flight * (.65 + .35 * flight)
  const dx = x - 300
  const up = 480 - y
  const arc = Math.min(60, up * .5)
  const rise = up + arc * (1 - 2 * progress)
  const direction = Math.atan2(dx, rise)
  const recoil = 13 * pull * (1 - progress)
  const flex = Math.sin(impact * Math.PI * 5) * (1 - impact) ** 3
  const distance = Math.hypot(dx, rise)

  // 뒤에서 바라본 몸통 길이는 비행 방향과 지도 면 사이의 각도에 따라 달라진다.
  const lean = Math.max(.48, distance / Math.hypot(distance, 245))
  return {
    pull, flight, impact, zoom,
    x: 300 + dx * progress - recoil * Math.sin(direction),
    y: 480 - up * progress - arc * progress * (1 - progress) + recoil * Math.cos(direction),
    angle: direction * 180 / Math.PI * pull + 10 * flex,
    lean: .58 - .14 * pull + (lean - .44) * flight + .08 * flex,
    roll: 35 + flight * 90,
    size: 1.39 + .09 * pull - .44 * progress,
    kick: -7 * flex,
  }
}
