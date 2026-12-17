// Run the fixed-step flight controller without WebGL or wall-clock waits.
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const T = require('../vendor/three.min.js')

const keys = new Set()
const wind = new T.Vector3()
const settings = { sensitivity: 1, invert: false, flight: 'arcade' }
const p = new T.Vector3()
const v = new T.Vector3()
const cam = new T.PerspectiveCamera()
const updateDrone = Object.assign(() => {}, {
  mesh: new T.Group(),
  gimbal: new T.Group(),
})
updateDrone.gimbal.position.set(0, -0.055, -0.115)
let clock = 0
const pilot = vm.createContext({
  THREE: T,
  T,
  p,
  v,
  cam,
  settings,
  updateDrone,
  weather: { wind },
  yaw: 0,
  pitch: 0,
  time: 0,
  race: false,
  key: (k) => Number(keys.has(k)),
  blocked: () => false,
  sunlight: new T.DirectionalLight(),
  performance: { now: () => (clock += 1000 / 60) },
})
vm.runInContext(fs.readFileSync('js/drone/flight.js', 'utf8'), pilot)

function reset(mode) {
  keys.clear()
  settings.flight = mode
  pilot.yaw = pilot.pitch = 0
  p.set(0, 5, 0)
  v.setScalar(0)
  wind.setScalar(0)
  pilot.resetFlight()
}
function ticks(count) {
  for (let i = 0; i < count; i++) pilot.fly(1 / 120)
}

reset('arcade')
settings.sensitivity = 0.5
pilot.aim(100, -150)
assert.equal(pilot.yaw, 0.2)
assert.equal(pilot.pitch, 0.3)
settings.invert = true
pilot.aim(0, -150)
assert.equal(pilot.pitch, 0)
pilot.aim(0, 10000)
assert(pilot.pitch > 1 && pilot.pitch < Math.PI / 2)

for (const mode of ['arcade', 'simulation']) {
  reset(mode)
  pilot.yaw = 0.9
  pilot.pitch = 0.42
  keys.add('KeyW')
  ticks(30)
  assert(v.length() < (mode === 'simulation' ? 3 : 8))
  ticks(240)
  pilot.chase()
  assert(cam.getWorldDirection(new T.Vector3()).angleTo(v) < 0.001)
  assert(Math.abs(v.length() - 8) < 0.01)
  keys.clear()
  ticks(360)
  assert(v.length() < 0.001)
  keys.add('KeyS')
  ticks(120)
  assert(v.y < -1 && v.z > 1)
}

reset('simulation')
wind.x = 11
ticks(30)
assert(p.x > 0.005, 'A sudden gust should push the drone')
ticks(600)
assert(
  v.length() < 0.001 && p.x < 0.3,
  'Hover should compensate for steady wind',
)
assert(Math.abs(p.y - 5) < 0.001)
keys.add('ArrowUp')
ticks(30)
assert(v.y > 0 && v.y < 2)

// Boost into a thin pane at an angle. One axis stops, the other slides.
reset('arcade')
pilot.blocked = (point) => Math.abs(point.x - 2) < 0.28
keys.add('KeyW').add('KeyD').add('ShiftLeft')
ticks(60)
assert(p.x <= 1.72 && p.x > 1.45 && v.x === 0)
assert(p.z < -11 && v.z < -25)

// A wall behind the craft must collapse the boom, even when zoomed out.
reset('arcade')
pilot.blocked = (point) => point.z > 0.39
pilot.zoomCamera(3000)
pilot.chase()
assert(!updateDrone.mesh.visible && !pilot.blocked(cam.position))
pilot.blocked = () => false
for (let i = 0; i < 60; i++) pilot.chase()
assert(updateDrone.mesh.visible && cam.position.distanceTo(p) > 4.9)
settings.firstPerson = true
pilot.chase()
assert(!updateDrone.mesh.visible && cam.position.distanceTo(p) < 0.2)
console.log('Flight modes, aiming, wind recovery, wall slide and camera passed')
