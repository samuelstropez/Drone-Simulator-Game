const el = (id) => document.getElementById(id)
const menuBox = el('menu')
const T = THREE,
  V = T.Vector3
const world = new T.Scene()
const cam = new T.PerspectiveCamera(66, 1, 0.035, 9000)
const renderer = new T.WebGLRenderer({
  antialias: settings.aa,
  powerPreference: 'high-performance',
})
document.body.append(renderer.domElement)
renderer.domElement.addEventListener('webglcontextlost', (event) => {
  event.preventDefault()
  pause()
  el('result').textContent =
    'Graphics context lost. Reload to restart the renderer.'
})
for (const [lo, hi] of [
  [-3000, -540],
  [-260, 3000],
]) {
  const roadTexture = asphalt()
  roadTexture.repeat.set(500, (hi - lo) / 12)
  const terrain = new T.Mesh(
    // Subdivide the six-kilometre slab. Near-plane clipping of kilometre-
    // long triangles can otherwise put tarmac in front of interior floors.
    new T.BoxGeometry(6000, 5, hi - lo, 48, 1, Math.ceil((hi - lo) / 125)),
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
addDistricts()
const updateDrone = addDrone()
const districtLife = buildNeighbourhoods()
const updatePeople = addPeople()
const updateTraffic = addTraffic()
const sunlight = world.children.find((o) => o.isDirectionalLight)
const setNight = addNightLights()
const sunOffset = sunlight.position.clone()
world.add(sunlight.target)
const weather = createWeather()
const sound = createAudio()
let crowdInfo = null
const visibility = prepareVisibility(world, cam, sunlight)
const ring = new T.Mesh(
  new T.TorusGeometry(1.36, 0.085, 10, 64),
  new T.MeshBasicMaterial({ color: 0xffcb30 }),
)
world.add(ring)
const p = new V(),
  v = new V(),
  keys = new Set()
const key = (k) => Number(keys.has(k))
let running = false,
  started = false,
  race = false,
  time = 0,
  yaw = 0,
  pitch = 0
let courseId = 0,
  route = [],
  runDifficulty = 'Standard',
  idx = 0
let dirty = true,
  last = 0,
  lastFps = 0,
  fps = 0,
  frames = 0,
  nextFrame = 0
let benchmark = null,
  benchResult = '',
  viewIndex = 0,
  previewTime = 0
const scenes = [
  {
    id: 4,
    name: 'South Bank',
    x: 365,
    y: 66,
    z: -385,
    yaw: -1.2,
    pitch: -0.065,
  },
  locations[1],
  locations[2],
  locations[5],
  locations[6],
  locations[11],
]
const updateTokens = createTokens()
let pendingPhoto = false
const display = createDisplay()
const navigation = createMap()
const menus = createMenus()
const ground = new V()
const cameraLocal = new V()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

function rotateScene(delta) {
  viewIndex = (viewIndex + delta + scenes.length) % scenes.length
  previewTime = 0
  dirty = true
  menus.refresh()
}
function toggleNight() {
  setNight(!night.value)
  settings.hour = weather.hour
  saveSettings()
  dirty = true
}
function respawn() {
  resetFlight()
  if (race && idx) p.copy(route[idx - 1].p)
  else p.fromArray(race ? courses[courseId].start : courses[0].start)
  v.setScalar(0)
  pitch = yaw = 0
  if (race) {
    const d = route[idx].p.clone().sub(p)
    yaw = Math.atan2(d.x, -d.z)
    pitch = Math.atan2(d.y, Math.hypot(d.x, d.z))
  }
}
function start(mode, id = 0) {
  race = mode
  courseId = id
  route = courses[id].gates.map(([x, y, z, title]) => ({
    p: new V(x, y, z),
    title,
  }))
  runDifficulty = settings.difficulty
  ring.scale.setScalar(gateSizes[runDifficulty] / 1.32)
  idx = time = 0
  started = true
  el('result').textContent = ''
  el('toast').textContent = ''
  respawn()
  resume()
}
function resume() {
  if (!started) return
  document.activeElement?.blur()
  last = lastFps = performance.now()
  frames = nextFrame = 0
  running = true
  menuBox.hidden = true
  keys.clear()
  sound.start()
  dirty = true
}
function pause() {
  pendingPhoto = false
  running = false
  if (document.pointerLockElement) document.exitPointerLock()
  sound.pause()
  keys.clear()
  el('hud').hidden = true
  menuBox.hidden = false
  menus.back()
  dirty = true
}
function visit(id) {
  launchAt(locations[id])
  if (+id === 4) setNight(true)
}
function launchAt(site) {
  start(false)
  p.set(site.x, site.y, site.z)
  yaw = site.yaw
  pitch = site.pitch
  resetFlight()
}
function step(dt) {
  time += dt
  fly(dt)
  if (race) checkCourse()
}
function events() {
  onresize = () => {
    if (benchmark) endBenchmark(true)
    display.resize()
    navigation.paint()
    dirty = true
  }
  onblur = () => {
    if (benchmark) endBenchmark(true)
    else if (running) pause()
  }
  onkeydown = (e) => {
    if (benchmark) {
      if (e.code === 'Escape') endBenchmark(true)
      return
    }
    if (navigation.active) {
      if (!e.repeat && (e.code === 'KeyM' || e.code === 'Escape'))
        navigation.close()
      return
    }
    if (!running) {
      if (!e.repeat) menus.keydown(e)
      return
    }
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    keys.add(e.code)
    if (e.repeat) return
    if (e.code === 'Escape') pause()
    if (e.code === 'KeyM') navigation.open()
    if (e.code === 'Space') pitch = 0
    if (e.code === 'KeyR') respawn()
    if (e.code === 'KeyN') toggleNight()
    if (e.code === 'KeyP' && !race && !e.ctrlKey && !e.metaKey)
      pendingPhoto = true
    if (e.code === 'KeyV') settings.firstPerson = !settings.firstPerson
    if (e.code === 'KeyH') settings.hud = !settings.hud
    if (!race && /^[0-9]$/.test(e.key)) visit(+e.key)
    if (!race && e.code === 'KeyF') {
      p.set(-170, 390, 180)
      v.setScalar(0)
      pitch = -0.58
      yaw = 0.48
      resetFlight()
    }
  }
  onkeyup = (e) => keys.delete(e.code)
  onmousemove = (e) => {
    if (running && (e.buttons === 1 || document.pointerLockElement))
      aim(e.movementX, e.movementY)
  }
  renderer.domElement.onwheel = (e) => {
    if (running) zoomCamera(e.deltaY)
  }
  let dragged = false
  renderer.domElement.onmousedown = () => {
    dragged = false
  }
  renderer.domElement.onmousemove = (e) => {
    if (e.buttons === 1) dragged = true
  }
  renderer.domElement.onclick = async () => {
    if (!running || dragged || document.pointerLockElement || !settings.capture)
      return
    try {
      await renderer.domElement.requestPointerLock()
    } catch {
      notifyPilot('Mouse capture unavailable  ·  Drag to aim')
    }
  }
  document.onpointerlockchange = () => {
    if (running && !document.pointerLockElement) pause()
  }
}
function beginBenchmark() {
  benchmark = {
    start: performance.now(),
    frames: [],
    p: p.clone(),
    v: v.clone(),
    yaw,
    pitch,
    time,
  }
  menuBox.hidden = true
  el('benchmark').hidden = false
  el('benchmark').textContent = 'Preparing benchmark…'
  nextFrame = 0
}
function endBenchmark(cancelled) {
  const b = benchmark
  if (!cancelled && b.frames.length >= 3) {
    const ms = b.frames.sort((a, b) => a - b)
    const average = ms.reduce((sum, n) => sum + n, 0) / ms.length
    benchResult =
      display.size.x +
      ' × ' +
      display.size.y +
      '  ·  ' +
      settings.quality +
      '  ·  ' +
      (1000 / average).toFixed(1) +
      ' FPS average  ·  ' +
      ms[Math.floor(ms.length * 0.95)].toFixed(1) +
      ' ms at the 95th percentile  ·  ' +
      ms.length +
      ' samples'
  } else
    benchResult = cancelled
      ? 'Benchmark cancelled.'
      : 'Too few frames to measure. Try a lower preset.'
  p.copy(b.p)
  v.copy(b.v)
  yaw = b.yaw
  pitch = b.pitch
  time = b.time
  benchmark = null
  el('benchmark').hidden = true
  menuBox.hidden = false
  menus.open('graphics')
  el('panel').scrollTop = el('panel').scrollHeight
  dirty = true
}
function sampleBenchmark(now) {
  const b = benchmark,
    elapsed = (now - b.start) / 1000
  if (elapsed > 2) {
    if (b.last !== undefined) b.frames.push(now - b.last)
    b.last = now
  }
  if (elapsed > 17) {
    endBenchmark(false)
    return
  }
  el('benchmark').textContent =
    'Benchmark  ·  ' +
    (elapsed < 2 ? 'Warming up' : Math.ceil(17 - elapsed) + ' s') +
    '  ·  Esc to cancel'
  time = elapsed
  p.set(450 - 26 * elapsed, 70 + Math.sin(elapsed * 0.3) * 26, -400)
  yaw = -1.58 + 0.47 * Math.sin(0.42 * elapsed)
  pitch = -0.21
  v.set(-26, 0, 0)
  draw()
}
function showcase() {
  const scene = scenes[viewIndex]
  const t = previewTime
  p.set(
    scene.x + Math.sin(t * 0.08) * 8,
    scene.y + Math.sin(t * 0.23) * 1.6,
    scene.z,
  )
  yaw = scene.yaw + Math.sin(t * 0.105) * 0.029
  pitch = scene.pitch
  cam.position.copy(p)
  cam.rotation.set(pitch, -yaw, 0, 'YXZ')
  // Position a real, full-sized airframe close to the lens. Keep the prop
  // tips inside the viewport even in portrait and on ultrawide displays.
  const distance = Math.max(0.78, 1.46 / cam.aspect)
  cameraLocal.set(0.219 * cam.aspect * distance, -0.12 * distance, -distance)
  cameraLocal.y += 0.012 * Math.sin(t * 1.8)
  cameraLocal.applyQuaternion(cam.quaternion).add(p)
  ground.set(0, 9.81, 0.32)
  updateDrone(
    t,
    cameraLocal,
    yaw - 2.38 + 0.08 * Math.cos(0.67 * t),
    -0.09,
    ground,
  )
  updateDrone.mesh.visible = true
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
function draw(dt = 0) {
  const preview = !started && !benchmark
  if (preview) showcase()
  const seconds = preview ? previewTime : time
  weather.update(dt, seconds, p)
  cam.position.copy(p)
  updateSky(seconds, p)
  updateRiver(seconds, p)
  crowdInfo = updatePeople(seconds, p)
  updateTraffic(seconds, p)
  if (!preview) chase()
  if (running) {
    sound.update(dt)
    if (!race) discover()
  }
  ring.visible = running && race
  if (ring.visible) {
    ring.position.copy(route[idx].p)
    ring.lookAt(p)
  }
  updateTokens()
  updateHud()
  prepareFrame(renderer, visibility)
  display.render(dt)
  if (pendingPhoto) {
    pendingPhoto = false
    takePhoto()
  }
  el('loading').hidden = true
}
function loop(now) {
  requestAnimationFrame(loop)
  if (navigation.active || document.hidden) return
  const preview = !started && !benchmark
  const cap = preview ? Math.min(settings.cap || 30, 30) : settings.cap
  if (!dirty && !benchmark && !running && (!preview || reducedMotion.matches))
    return
  if (!dirty && cap && now < nextFrame - 0.4) return
  if (cap) {
    const interval = 1000 / cap
    nextFrame =
      nextFrame && Math.abs(now - nextFrame) < interval
        ? nextFrame + interval
        : now + interval
  }
  dirty = false
  if (benchmark) {
    sampleBenchmark(now)
    return
  }
  const elapsed = T.MathUtils.clamp((now - last) / 1000, 0, 0.25)
  last = now
  if (running) {
    frames++
    if (now - lastFps >= 700) {
      fps = Math.round((frames * 1000) / (now - lastFps))
      frames = 0
      lastFps = now
    }
    let left = elapsed
    while (running && left > 0) {
      const tick = Math.min(left, 1 / 120)
      step(tick)
      left -= tick
    }
  } else if (preview && !reducedMotion.matches) previewTime += elapsed
  draw(running ? elapsed : 0)
}
events()
weather.setHour(settings.hour)
weather.setWeather(settings.conditions)
display.apply()
menus.refresh()
respawn()
requestAnimationFrame(loop)
