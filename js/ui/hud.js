let toastUntil = 0
function notifyPilot(message) {
  el('toast').textContent = message
  toastUntil = performance.now() + 3100
}
const degrees = (angle) =>
  ((Math.round((angle * 180) / Math.PI) % 360) + 360) % 360
function district() {
  const { x, z } = p
  if (Math.abs(z + 400) < 140) {
    if (Math.abs(x - 1190) < 36) return 'Tower Bridge'
    if (Math.abs(x) < 35) return 'Westminster Bridge'
    if (Math.abs(x - millenniumX) < 20) return 'Millennium Bridge'
    return 'River Thames'
  }
  if (Math.abs(x) < 35 && Math.abs(z) < 205) return 'High Street'
  if (z < -540) {
    if (x < -900) return 'Battersea'
    if (x > 500) return 'Bankside'
    return 'South Bank'
  }
  if (x > 1410) return 'Canary Wharf'
  if (x > 930) return 'Tower Hill'
  if (x > 220) return 'City of London'
  if (x < -630) return 'Belgravia'
  if (z > 230) return 'West End'
  return 'Westminster'
}
function compass() {
  const g = el('compass').getContext('2d')
  const heading = degrees(yaw)
  g.clearRect(0, 0, 720, 88)
  g.textAlign = 'center'
  g.shadowColor = '#041023'
  g.shadowBlur = 5
  g.lineWidth = 2
  for (let d = -65; d <= 65; d++) {
    const a = (heading + d + 360) % 360
    if (a % 5 || Math.abs(d) < 10) continue
    const x = 360 + d * 5.5
    g.globalAlpha = Math.min(1, (65 - Math.abs(d)) / 16)
    g.fillStyle = a === 0 ? '#d4ff58' : 'white'
    g.fillRect(x, 45, 2, a % 15 ? 10 : 18)
    if (a % 15 === 0) {
      g.font = a % 45 ? '19px Plex' : 'bold 23px Manrope'
      g.fillText(
        a % 45 ? a : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][a / 45],
        x,
        35,
      )
    }
  }
  g.globalAlpha = 1
  g.fillStyle = '#0b1726b8'
  g.fillRect(315, 5, 90, 50)
  g.fillStyle = '#fff'
  g.font = '25px Plex'
  g.fillText(String(heading).padStart(3, '0') + '°', 360, 39)
  g.fillStyle = '#d4ff58'
  g.beginPath()
  g.moveTo(351, 61)
  g.lineTo(369, 61)
  g.lineTo(360, 74)
  g.fill()
}
const mark = new THREE.Vector3()
function updateHud() {
  const target = race ? route[idx].p : navigation.waypoint
  const dy = race ? target.y - p.y : 0
  const distance = target ? Math.hypot(target.x - p.x, dy, target.z - p.z) : 0
  if (running && !race && target && distance < 9) {
    navigation.clear()
    notifyPilot('Waypoint reached')
  }
  el('hud').hidden = !running || !settings.hud
  if (el('hud').hidden) return
  el('stage').textContent = race
    ? courses[courseId].name +
      '  •  ' +
      (idx + 1) +
      ' / ' +
      route.length +
      '  •  ' +
      time.toFixed(1) +
      ' s'
    : 'London  /  Free flight'
  el('goal').textContent = race ? route[idx].title : district()
  el('nav').textContent = target
    ? (race ? '' : 'Waypoint  ·  ') +
      Math.round(distance) +
      ' m' +
      (race
        ? '  ·  ' +
          (Math.abs(dy) < 1
            ? 'Level'
            : (dy > 0 ? 'Climb ' : 'Descend ') + Math.abs(dy).toFixed(1) + ' m')
        : '')
    : ''
  el('speed').textContent = Math.round(v.length() * 3.6)
  el('height').textContent = p.y.toFixed(1)
  el('fpsReadout').textContent = settings.counter ? fps + ' FPS' : ''
  if (performance.now() > toastUntil) el('toast').textContent = ''
  const marker = el('marker')
  marker.hidden = true
  if (target && (!race || distance > 42)) {
    cam.updateMatrixWorld()
    mark.set(target.x, race ? target.y : p.y, target.z).project(cam)
    if (
      mark.z <= 1 &&
      mark.z >= -1 &&
      Math.abs(mark.x) < 0.97 &&
      Math.abs(mark.y) < 0.94
    ) {
      marker.hidden = false
      marker.style.left = 50 + mark.x * 50 + '%'
      marker.style.top = 50 - mark.y * 50 + '%'
    }
  }
  compass()
  navigation.radar()
}
