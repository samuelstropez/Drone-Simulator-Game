if (!window.THREE)
  document.querySelector('#result').textContent =
    'Could not load Three.js. Check your connection and reload.'
const T = THREE,
  V = T.Vector3,
  world = new T.Scene(),
  cam = new T.PerspectiveCamera(66, 1, 0.035, 9000)
const renderer = new T.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
})
document.body.append(renderer.domElement)
const el = (id) => document.getElementById(id),
  menuBox = el('menu'),
  qualityBox = el('quality')
function resize() {
  const scale =
    qualityBox.value == 4
      ? Math.min(3840 / innerWidth, 2160 / innerHeight)
      : Math.min(
          qualityBox.value == 2
            ? 1.5
            : Math.min(devicePixelRatio, 2) * qualityBox.value,
          3840 / innerWidth,
          2160 / innerHeight,
        )
  renderer.setSize(innerWidth * scale, innerHeight * scale, false)
  renderer.domElement.style.cssText = 'width:100vw;height:100vh'
  cam.aspect = innerWidth / innerHeight
  cam.updateProjectionMatrix()
}
onresize = () => {
  resize()
  dirty = true
}
qualityBox.onchange = () => {
  onresize()
  setQuality()
}
resize()

// One world unit represents one metre. Index collision bounds by 32 m cells.
const cells = new Map(),
  footprints = []
function wall(x, y, z, w, h, d) {
  const a = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2]
  if (w > 3 && d > 3) footprints.push(a)
  for (
    let i = Math.floor((a[0] - 0.3) / 32);
    i <= Math.floor((a[1] + 0.3) / 32);
    i++
  )
    for (
      let j = Math.floor((a[4] - 0.3) / 32);
      j <= Math.floor((a[5] + 0.3) / 32);
      j++
    ) {
      const id = i * 1000 + j
      if (!cells.has(id)) cells.set(id, [])
      cells.get(id).push(a)
    }
}
for (const [lo, hi] of [
  [-3000, -540],
  [-260, 3000],
]) {
  const roadTexture = asphalt()
  roadTexture.repeat.set(500, (hi - lo) / 12)
  const terrain = new T.Mesh(
    new T.BoxGeometry(6000, 5, hi - lo),
    new T.MeshLambertMaterial({ map: roadTexture }),
  )
  terrain.position.set(0, -2.52, (lo + hi) / 2)
  terrain.receiveShadow = true
  world.add(terrain)
}

const night = { value: 0 }
const updateSky = addSky(),
  updateRiver = addRiver()
addCity()
addShops()
addStreet()
addEmbankment()
addPalace()
addSquare()
addTowerBridge()
const updateDrone = addDrone()
const districtLife = buildNeighbourhoods()
const updatePeople = addPeople()
const updateTraffic = addTraffic()
const atlas = document.createElement('canvas')
atlas.width = atlas.height = 2400
{
  const g = atlas.getContext('2d')
  g.translate(1200, 1200)
  g.scale(0.5, 0.5)
  g.fillStyle = '#102337'
  g.fillRect(-2400, -2400, 4800, 4800)
  g.fillStyle = '#197999'
  g.fillRect(-2400, -540, 4800, 280)
  g.fillStyle = '#556d80'
  for (const [x, X, y, Y, z, Z] of footprints) g.fillRect(x, z, X - x, Z - z)
  g.fillStyle = '#93acb5'
  g.fillRect(-12, -540, 24, 280)
  g.fillRect(1178, -540, 24, 280)
  for (let z = -192; z <= 192; z += 16)
    for (const x of [-28, 9]) {
      g.fillStyle = '#657990'
      g.fillRect(x, z - 8, 19, 15)
      g.fillStyle = '#102337'
      g.fillRect(x, z - 2, 19, 4)
    }
}
// Ultra and 4K favour texture clarity and higher shadow resolution.
const sunlight = world.children.find((o) => o.isDirectionalLight)
const setNight = addNightLights()
setNight(true)
function toggleNight() {
  setNight(!night.value)
  dirty = true
}
el('light').onclick = toggleNight
const sunOffset = sunlight.position.clone()
world.add(sunlight.target)
function setQuality() {
  const high = Number(qualityBox.value) >= 2
  const size = Math.min(
    renderer.capabilities.maxTextureSize,
    high ? 4096 : Number(qualityBox.value) === 0.65 ? 1024 : 2048,
  )
  const shadow = sunlight.shadow
  shadow.mapSize.set(size, size)
  shadow.map?.dispose()
  shadow.map = null
  renderer.shadowMap.needsUpdate = true
  world.traverse((o) => {
    const tex = o.material?.map
    if (tex) {
      tex.anisotropy = Math.min(
        renderer.capabilities.getMaxAnisotropy(),
        high ? 16 : 4,
      )
      tex.needsUpdate = true
    }
  })
}
setQuality()
const visibility = prepareVisibility(world, cam, sunlight)
const route = [
  [0, 2, 48, 'High Street'],
  [18, 2, 48, 'Through the shop'],
  [34, 2, 48, 'East exit'],
  [34, 2, 16, 'Market Lane'],
  [18, 2, 16, 'Return arcade'],
  [0, 2, 16, 'West exit'],
  [0, 9, -105, 'High Street north'],
  [0, 18, -235, 'Clock tower'],
  [0, 32, -405, 'Thames crossing'],
  [125, 78, -500, 'Wheel approach'],
].map(([x, y, z, title]) => ({ p: new V(x, y, z), title }))
const ring = new T.Mesh(
  new T.TorusGeometry(1.36, 0.085, 10, 64),
  new T.MeshBasicMaterial({ color: 0xffcb30 }),
)
world.add(ring)
const p = new V(),
  v = new V(),
  keys = new Set(),
  ctx = el('map').getContext('2d')
let yaw = 0,
  pitch = 0,
  idx = 0,
  running = false,
  race = true,
  time = 0,
  started = false,
  frames = 0,
  fps = 0,
  lastFps = 0
function respawn() {
  p.copy(race && idx ? route[idx - 1].p : new V(0, 2, 69))
  v.setScalar(0)
  pitch = 0
  yaw = 0
  if (race) {
    let d = route[idx].p.clone().sub(p)
    yaw = Math.atan2(d.x, -d.z)
    pitch = Math.atan2(d.y, Math.hypot(d.x, d.z))
  }
}
function start(mode) {
  race = mode
  idx = time = 0
  started = true
  respawn()
  resume()
}
function resume() {
  last = performance.now()
  lastFps = last
  frames = 0
  running = true
  menuBox.hidden = true
  keys.clear()
}
function pause() {
  running = false
  dirty = true
  keys.clear()
  menuBox.hidden = false
  el('go').textContent = started ? 'Resume ▶' : 'Start run ▶'
  el('free').textContent = started && !race ? 'Start run' : 'Free flight'
  el('result').textContent =
    'Fly the gold rings from the high street to the river.'
}
el('go').onclick = () => (started ? resume() : start(true))
el('free').onclick = () => start(started && !race)
const sites = {
  1: [66, 70, -369, -159, 31, -220],
  2: [1010, 56, -406, 1190, 24, -400],
  4: [54, 48, -422, 130, 64, -575],
  3: [-91, 53, -85, -230, 20, -100],
}
function visit(id) {
  start(false)
  if (id == 4) setNight(true)
  const [x, y, z, tx, ty, tz] = sites[id]
  p.set(x, y, z)
  yaw = Math.atan2(tx - x, z - tz)
  pitch = Math.atan2(ty - y, Math.hypot(tx - x, tz - z))
}
document
  .querySelectorAll('[data-site]')
  .forEach((button) => (button.onclick = () => visit(button.dataset.site)))
onblur = () => {
  if (running) pause()
}
onkeydown = (e) => {
  if (e.code === 'Escape' && !e.repeat) {
    if (running) pause()
    else if (started) resume()
    return
  }
  if (e.code === 'KeyN' && !e.repeat) toggleNight()
  if (!running) return
  if (e.code === 'Space') {
    pitch = 0
    e.preventDefault()
  }
  if (!race && sites[e.key] && !e.repeat) visit(e.key)
  keys.add(e.code)
  if (e.code === 'KeyR') respawn()
  if (!race && e.code === 'KeyF') {
    p.set(-170, 390, 180)
    v.setScalar(0)
    pitch = -0.58
    yaw = 0.48
  }
}
onkeyup = (e) => keys.delete(e.code)
onmousemove = (e) => {
  if (running && e.buttons === 1) {
    yaw += e.movementX * 0.004
    pitch = T.MathUtils.clamp(pitch - e.movementY * 0.004, -1.4, 1.4)
  }
}
const key = (k) => Number(keys.has(k))
function blocked({ x, y, z }) {
  if (Math.abs(x) > 2300 || Math.abs(z) > 2300 || y < 0.38 || y > 700)
    return true
  for (const a of cells.get(Math.floor(x / 32) * 1000 + Math.floor(z / 32)) ||
    [])
    if (
      x > a[0] - 0.28 &&
      x < a[1] + 0.28 &&
      y > a[2] - 0.28 &&
      y < a[3] + 0.28 &&
      z > a[4] - 0.28 &&
      z < a[5] + 0.28
    )
      return true
  return false
}
const flightVector = new V()
function step(dt) {
  time += dt
  yaw += (key('ArrowRight') - key('ArrowLeft')) * dt * 1.95
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    f = key('KeyW') - key('KeyS'),
    r = key('KeyD') - key('KeyA')
  const desired = flightVector
    .set(
      c * r + s * f * Math.cos(pitch),
      key('ArrowUp') - key('ArrowDown') + f * Math.sin(pitch),
      s * r - c * f * Math.cos(pitch),
    )
    .normalize()
    .multiplyScalar(
      key('ShiftLeft') || key('ShiftRight') ? (race ? 25 : 55) : 8,
    )
  v.lerp(desired, 1 - Math.exp(-9 * dt))
  for (const axis of ['x', 'y', 'z']) {
    const old = p[axis]
    p[axis] += v[axis] * dt
    if (blocked(p)) {
      p[axis] = old
      v[axis] = 0
    }
  }
  if (race && p.distanceTo(route[idx].p) < 1.32 && ++idx === route.length) {
    started = false
    pause()
    let best = time
    try {
      best = Math.min(time, Number(localStorage.skylarkRiverBest) || Infinity)
      localStorage.skylarkRiverBest = best
    } catch {}
    el('result').textContent =
      'Course complete!  ' +
      time.toFixed(2) +
      ' s   •   Best ' +
      best.toFixed(2) +
      ' s'
    idx = 0
    respawn()
  }
}
function radar(target) {
  const g = ctx
  g.fillStyle = '#102337'
  g.fillRect(0, 0, 420, 420)

  const scale =
    210 / Math.max(76, p.y * 2.2, p.z < -260 && p.z > -540 ? 260 : 0)
  const r = 105 / scale
  g.drawImage(
    atlas,
    1200 + p.x / 2 - r,
    1200 + p.z / 2 - r,
    2 * r,
    2 * r,
    0,
    0,
    420,
    420,
  )
  if (race) {
    const dx = target.x - p.x,
      dz = target.z - p.z,
      k = Math.min(scale, 178 / (Math.hypot(dx, dz) || 1))
    g.strokeStyle = '#ffd342'
    g.lineWidth = 5
    g.beginPath()
    g.arc(210 + dx * k, 210 + dz * k, 13, 0, 7)
    g.stroke()
  }
  g.save()
  g.translate(210, 210)
  g.rotate(yaw)
  g.fillStyle = '#6bffdc'
  g.beginPath()
  g.moveTo(0, -23)
  g.lineTo(16, 16)
  g.lineTo(0, 10)
  g.lineTo(-16, 16)
  g.fill()
  g.restore()
  g.font = 'bold 24px Arial'
  g.fillStyle = 'white'
  g.fillText('N', 201, 31)
}
// Sweep from the drone towards the desired camera position in small steps.
// Contract immediately at a wall and ease back out once the view clears.
let zoom = 2.1,
  arm = zoom,
  previous = 0
renderer.domElement.onwheel = (e) => {
  if (running)
    zoom = T.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.001), 1.05, 5)
}
const probe = new V(),
  back = new V()
function chase() {
  const now = performance.now(),
    dt = Math.min(0.1, (now - previous) / 1000)
  previous = now
  const tilt = T.MathUtils.clamp(pitch - 0.16, -1.56, 1.36)
  back.set(
    -Math.sin(yaw) * Math.cos(tilt),
    -Math.sin(tilt),
    Math.cos(yaw) * Math.cos(tilt),
  )
  let limit = zoom
  for (let d = 0.06; d <= zoom + 0.06; d += 0.06) {
    probe.copy(p).addScaledVector(back, d)
    if (blocked(probe)) {
      limit = Math.max(0.04, d - 0.07)
      break
    }
  }
  arm = Math.min(limit, arm + (limit - arm) * (1 - Math.exp(-8 * dt)))
  cam.position.copy(p).addScaledVector(back, arm)
  cam.rotation.set(pitch, -yaw, 0, 'YXZ')
  updateDrone(time, p, v, yaw)
  updateDrone.mesh.rotation.x += pitch * 0.45
  updateDrone.mesh.visible = arm > 0.38
  if (
    Math.hypot(
      p.x - sunlight.target.position.x,
      p.z - sunlight.target.position.z,
    ) > 65
  ) {
    sunlight.target.position.set(p.x, 0, p.z)
    sunlight.position.copy(sunOffset).add(sunlight.target.position)
    renderer.shadowMap.needsUpdate = true
  }
}
function draw() {
  cam.position.copy(p)
  updateSky?.(time, p)
  updateRiver?.(time, p)
  updatePeople?.(time, p)
  updateTraffic(time, p)
  chase()
  const target = route[idx].p
  ring.visible = race && running
  ring.position.copy(target)
  ring.lookAt(p)
  const dy = target.y - p.y
  el('stage').textContent = race
    ? 'THAMES RUN   ' +
      (idx + 1) +
      ' / ' +
      route.length +
      '   •   ' +
      time.toFixed(1) +
      ' s'
    : 'LONDON   /   EXPLORE'
  el('goal').textContent = race ? route[idx].title : 'Free flight'
  el('nav').textContent = race
    ? Math.round(p.distanceTo(target)) +
      ' m away   •   ' +
      (Math.abs(dy) < 1
        ? 'Level'
        : (dy > 0 ? 'Climb ' : 'Descend ') + Math.abs(dy).toFixed(1) + ' m')
    : '1 Westminster · 2 Bridge · 3 Abbey · 4 Eye'
  el('stats').textContent =
    Math.round(v.length() * 3.6) +
    ' km/h   |   ' +
    p.y.toFixed(1) +
    ' m   |   ' +
    fps +
    ' FPS'
  radar(target)
  visibility.refresh(renderer.shadowMap.needsUpdate)
  renderer.render(world, cam)
}
let last = performance.now(),
  dirty = true
function loop(now) {
  let dt = Math.min(0.25, (now - last) / 1000)
  last = now
  if (now - lastFps > 700) {
    fps = Math.round((frames * 1000) / (now - lastFps))
    frames = 0
    lastFps = now
  }
  if (running) frames++
  while (running && dt > 0) {
    let tick = Math.min(dt, 1 / 120)
    step(tick)
    dt -= tick
  }
  if (running || dirty) {
    draw()
    dirty = false
  }
  requestAnimationFrame(loop)
}
respawn()
p.set(-63, 49, -427)
pitch = 0.01
yaw = 0.38
requestAnimationFrame(loop)
