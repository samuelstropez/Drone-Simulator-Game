// Flight controller. World axes are east, up, south. Angles are radians.
// Thrust is expressed per kg so it can be summed with acceleration in m/s².
const gravity = 9.81
const flight = {
  target: new THREE.Vector3(),
  thrust: new THREE.Vector3(0, gravity, 0),
  demand: new THREE.Vector3(),
  air: new THREE.Vector3(),
  windEstimate: new THREE.Vector3(),
  turn: 0,
}
const axes = ['x', 'y', 'z']

function aim(dx, dy) {
  const sensitivity = 0.004 * settings.sensitivity
  yaw += dx * sensitivity
  pitch = T.MathUtils.clamp(
    pitch + dy * sensitivity * (settings.invert ? 1 : -1),
    -1.49,
    1.49,
  )
}

function resetFlight() {
  flight.turn = 0
  flight.thrust.set(0, gravity, 0)
  flight.windEstimate.copy(weather.wind)
  arm = zoom
  previous = 0
}

// A velocity controller with drag compensation, a finite motor response,
// a 43° bank limit and a maximum combined thrust of 1.9 g.
function updateThrust(dt, wind) {
  const { target, thrust, demand, air, windEstimate } = flight
  windEstimate.lerp(wind, 1 - Math.exp(-1.8 * dt))
  air.subVectors(v, windEstimate)
  demand.subVectors(target, v).multiplyScalar(4)
  demand.addScaledVector(air, 0.011 * air.length())
  demand.y = T.MathUtils.clamp(gravity + demand.y, 4.8, 16)
  const maxHorizontal = Math.min(
    demand.y * 0.933,
    Math.sqrt((1.9 * gravity) ** 2 - demand.y ** 2),
  )
  const horizontal = Math.hypot(demand.x, demand.z)
  if (horizontal > maxHorizontal) {
    demand.x *= maxHorizontal / horizontal
    demand.z *= maxHorizontal / horizontal
  }
  thrust.lerp(demand, 1 - Math.exp(-13 * dt))
}

function fly(dt) {
  const simulation = settings.flight === 'simulation'
  const turn = key('ArrowRight') - key('ArrowLeft')
  flight.turn +=
    (turn * 1.95 - flight.turn) * (1 - Math.exp(-(simulation ? 7 : 20) * dt))
  yaw += flight.turn * dt

  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const f = key('KeyW') - key('KeyS'),
    r = key('KeyD') - key('KeyA')
  const lift = key('ArrowUp') - key('ArrowDown')
  const boost = key('ShiftLeft') || key('ShiftRight')
  const topSpeed = simulation ? 24 : race ? 25 : 55
  const speed = boost ? topSpeed : 8
  flight.target
    .set(
      c * r + s * f * Math.cos(pitch),
      lift + f * Math.sin(pitch),
      s * r - c * f * Math.cos(pitch),
    )
    .normalize()
    .multiplyScalar(speed)

  // A closed shop shelters the drone from street-level gusts.
  const indoors =
    p.y < 4.15 && Math.abs(p.x) > 9 && Math.abs(p.x) < 28 && Math.abs(p.z) < 200
  const wind = indoors ? stillAir : weather.wind
  updateThrust(dt, wind)
  if (simulation) {
    const { air, thrust } = flight
    air.subVectors(v, wind)
    v.addScaledVector(air, -0.011 * air.length() * dt)
    v.addScaledVector(thrust, dt)
    v.y -= gravity * dt
  } else {
    // In arcade the assistance cancels gusts and brakes quickly. The same
    // thrust estimate still drives attitude, rotor speed and motor sound.
    v.lerp(flight.target, 1 - Math.exp(-9 * dt))
  }

  // Subdivide long moves to avoid tunnelling through even thin glazing.
  // Resolve one axis at a time so glancing impacts slide along the wall.
  const steps = Math.ceil((v.length() * dt) / 0.25)
  for (let i = 0; i < steps; i++) {
    for (const axis of axes) {
      if (v[axis] === 0) continue
      const old = p[axis]
      p[axis] += (v[axis] * dt) / steps
      if (blocked(p)) {
        p[axis] = old
        v[axis] = 0
        flight.thrust[axis] = axis === 'y' ? gravity : 0
      }
    }
  }
}

const stillAir = new THREE.Vector3()
const probe = new THREE.Vector3()
const back = new THREE.Vector3()
let zoom = 1.85,
  arm = zoom,
  previous = 0

function zoomCamera(deltaY) {
  zoom = T.MathUtils.clamp(zoom * Math.exp(deltaY * 0.001), 1.05, 5)
}

function chase() {
  const now = performance.now()
  const dt = Math.min(0.1, (now - previous) / 1000)
  previous = now
  cam.rotation.set(pitch, -yaw, 0, 'YXZ')
  updateDrone(time, p, yaw, pitch, flight.thrust)
  if (settings.firstPerson) {
    updateDrone.mesh.visible = false
    // Mount on the stabilised gimbal. Lens stays inside the collision hull.
    cam.position
      .copy(updateDrone.gimbal.position)
      .applyQuaternion(updateDrone.mesh.quaternion)
      .add(p)
    cam.translateZ(-0.044)
  } else {
    // Keep the reticle on the commanded heading even when the airframe
    // banks. A little extra boom length at speed gives room to see turns.
    const tilt = pitch - 0.205
    back.set(
      -Math.sin(yaw) * Math.cos(tilt),
      -Math.sin(tilt),
      Math.cos(yaw) * Math.cos(tilt),
    )
    const goal = Math.min(
      5,
      zoom + 0.32 * T.MathUtils.smoothstep(v.length(), 7, 26),
    )
    arm += (goal - arm) * (1 - Math.exp(-8 * dt))
    // Retract immediately around obstructions, extend smoothly in the clear.
    for (let d = 0.06; d < arm + 0.06; d += 0.06) {
      probe.copy(p).addScaledVector(back, d)
      if (blocked(probe)) {
        arm = Math.max(0, d - 0.065)
        break
      }
    }
    cam.position.copy(p).addScaledVector(back, arm)
    updateDrone.mesh.visible = arm > 0.44
  }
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
