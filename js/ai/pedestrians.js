// Stable cohorts keep companions, players and stallholders together when the
// population budget changes. Crowd peaks track commuting and daylight hours.
function pedestrianSchedule(hour, rain) {
  const smooth = T.MathUtils.smoothstep
  const day = smooth(hour, 5, 9) * (1 - smooth(hour, 18, 23))
  const commute = Math.max(
    0,
    1 - Math.min(Math.abs(hour - 8), Math.abs(hour - 17.5)) / 2,
  )
  const outdoors = 1 - rain * 0.38
  const trade = smooth(hour, 6, 10) * (1 - smooth(hour, 19, 23))
  return {
    street: (0.32 + day * 0.53 + commute * 0.15) * outdoors,
    transit: (0.28 + 0.4 * day + 0.32 * commute) * outdoors,
    tourism: (0.42 + day * 0.58) * outdoors,
    sport: day * (1 - rain),
    shops: 0.13 + trade * 0.87,
    market: trade * outdoors,
    delivery: smooth(hour, 5, 7) * (1 - smooth(hour, 15, 19)),
  }
}

// The same 40 s signal cycle as High Street traffic. Pedestrians cross in both
// directions, browse the opposite shop, then return to the kerb for the next green.
function crossingTrip(t, route) {
  const { z, lane, sign } = route
  const elapsed = pedestrianSignal(t, z)
  const phase = (t + 70) % 80
  const direction = phase < 40 ? sign : -sign
  const green = elapsed >= 0
  const u = green ? elapsed : Math.max(10, phase % 40)
  const start = Math.abs(lane) * 0.6
  const walk = Math.min(8, Math.max(0, u - start))
  let x = -5.9 + walk * (11.8 / 8)
  let heading = (direction * Math.PI) / 2
  let state = green && walk > 0 && walk < 8 ? 'cross' : 'wait'
  let advance = walk * (11.8 / 8)
  if (!green && u < 37) {
    const outbound = Math.min(u - 10, 10)
    const inbound = Math.max(0, u - 27)
    x = 5.9 + (outbound - inbound) * 1.24
    advance += 1.24 * (outbound + inbound)
    state = u < 20 ? 'enter' : u < 27 ? 'browse' : 'exit'
    if (state === 'exit') heading *= -1
    if (state === 'browse') heading = lane > 0 ? 0 : Math.PI
  } else if (!green) heading *= -1
  return { X: x * direction, Z: z + lane, heading, advance, state }
}

// All active pedestrians claim a small disc in a local spatial hash. Test the
// current pavement and nearby parallel tracks before committing a foot position.
// The drone's collision index also includes shop counters, trees and street bins.
function pedestrianSpace() {
  const grid = new Map()
  const probe = { x: 0, y: 1, z: 0 }
  const turns = [0, 0.66, -0.66, 1.12, -1.12]
  function free(x, z, base) {
    probe.x = x
    probe.y = base + 0.92
    probe.z = z
    if (blocked(probe)) return false
    const key = Math.floor(x) * 10000 + Math.floor(z)
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const neighbours = grid.get(key + i * 10000 + j)
        if (!neighbours) continue
        for (const other of neighbours) {
          if ((x - other.x) ** 2 + (z - other.z) ** 2 < 0.55 ** 2) return false
        }
      }
    return true
  }
  function place(actor, x, z, heading, base, mobile, dt) {
    const lateralX = Math.cos(heading),
      lateralZ = -Math.sin(heading)
    const street = Math.abs(z) < 230 && Math.abs(x) > 5 && Math.abs(x) < 8.7
    for (const turn of turns) {
      if (turn && !mobile) break
      const X = x + lateralX * turn,
        Z = z + lateralZ * turn
      if (street && mobile && Math.abs(X) < 5.48) continue
      if (!free(X, Z, base)) continue
      // Ease back onto the original line once the obstacle has passed.
      const decay = Math.exp(-5 * dt)
      const sx = X + ((actor.offsetX || 0) - lateralX * turn) * decay
      const sz = Z + ((actor.offsetZ || 0) - lateralZ * turn) * decay
      const ease = (actor.offsetX || actor.offsetZ) && free(sx, sz, base)
      actor.x = ease ? sx : X
      actor.z = ease ? sz : Z
      actor.offsetX = actor.x - x
      actor.offsetZ = actor.z - z
      const key = Math.floor(actor.x) * 10000 + Math.floor(actor.z)
      if (!grid.has(key)) grid.set(key, [])
      grid.get(key).push(actor)
      return true
    }
    return false
  }
  return { clear: () => grid.clear(), place }
}

// Metre-scale pedestrians. Bodies are lofted through horizontal ellipses.
// Draw calls scale with the number of shapes, independently of crowd size.
function addPeople() {
  const tau = 2 * Math.PI,
    paint = new T.Color(),
    pivot = new T.Object3D()
  const mat = new T.MeshStandardMaterial({ roughness: 0.86 })
  function loft(rows, n = 10) {
    const v = [],
      ix = []
    rows.forEach(([y, w, d, z = 0], j) => {
      for (let i = 0; i < n; i++) {
        v.push(w * Math.sin((i * tau) / n), y, z + d * Math.cos((i * tau) / n))
        if (j) {
          const a = (j - 1) * n + i,
            b = (j - 1) * n + ((i + 1) % n)
          ix.push(a, b, a + n, b, b + n, a + n)
        }
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    g.setIndex(ix)
    g.computeVertexNormals()
    return g
  }
  const meshes = []
  function pool(g, size, material = mat) {
    const m = new T.InstancedMesh(g, material, size)
    m.frustumCulled = false
    m.receiveShadow = true
    m.count = 0
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    world.add(m)
    meshes.push(m)
    return m
  }
  const ball = pool(new T.SphereGeometry(1, 9, 6), 10800)
  const limb = pool(
    loft([
      [-0.55, 0, 0],
      [-0.51, 0.69, 0.72],
      [-0.45, 0.76, 0.71],
      [-0.12, 0.94, 0.96],
      [0.29, 1, 1],
      [0.46, 0.89, 0.9],
      [0.55, 0, 0],
    ]),
    3500,
  )
  const body = pool(
    loft([
      [0, 0, 0],
      [0.015, 0.197, 0.144],
      [0.09, 0.192, 0.142],
      [0.24, 0.17, 0.13],
      [0.38, 0.19, 0.148, 0.01],
      [0.48, 0.194, 0.124],
      [0.53, 0.15, 0.1],
      [0.56, 0.08, 0.082],
      [0.567, 0, 0],
    ]),
    300,
  )
  const head = pool(
    loft([
      [-0.118, 0, 0, 0.068],
      [-0.112, 0.038, 0.045, 0.048],
      [-0.08, 0.062, 0.076, 0.02],
      [-0.038, 0.075, 0.097],
      [0.018, 0.079, 0.099],
      [0.075, 0.073, 0.085, -0.008],
      [0.109, 0.044, 0.059, -0.008],
      [0.123, 0, 0],
    ]),
    300,
  )
  const shadow = pool(
    new T.SphereGeometry(1, 12, 5),
    300,
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.29,
      depthWrite: false,
    }),
  )
  const footballTexture = document.createElement('canvas')
  footballTexture.width = 256
  footballTexture.height = 128
  const brush = footballTexture.getContext('2d')
  brush.fillStyle = '#fff7da'
  brush.fillRect(0, 0, 256, 128)
  brush.fillStyle = '#19263a'
  for (let j = 0; j < 4; j++)
    for (let k = -1; k < 6; k++) {
      brush.beginPath()
      for (let a = 0; a < 5; a++)
        brush.lineTo(
          (k + 0.5 * (j % 2)) * 51.2 + 12 * Math.cos((a * tau) / 5),
          16 + j * 32 + 11 * Math.sin((a * tau) / 5),
        )
      brush.closePath()
      brush.fill()
    }
  const leather = new T.CanvasTexture(footballTexture)
  leather.colorSpace = T.SRGBColorSpace
  const footballs = pool(
    new T.SphereGeometry(1, 20, 14),
    32,
    new T.MeshStandardMaterial({ map: leather }),
  )
  const block = pool(new T.BoxGeometry(), 1050)
  const canopy = pool(
    new T.SphereGeometry(1, 10, 4, 0, tau, 0, Math.PI * 0.45),
    220,
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
  )
  const silhouette = pool(
    loft(
      [
        [-0.5, 0.78, 0.92],
        [0.34, 1, 1],
        [0.5, 0.1, 0.1],
      ],
      6,
    ),
    1100,
    new T.MeshLambertMaterial(),
  )
  const people = Array.from({ length: 90 }, (_, i) => {
    return {
      scale: 0.925 + ((i * 13) % 15) * 0.009,
      coat: [
        0x35566c, 0x232634, 0x824433, 0x364637, 0xb9976a, 0x5c2031, 0x41445a,
        0x22201f, 0xa65921,
      ][i % 9],
      skin: [
        0xaa7050, 0xe4b18d, 0x794431, 0xe9be9e, 0xc69066, 0x90593d, 0xe1ad8e,
      ][i % 7],
      hair: [0x39251e, 0x1a1515, 0x211816, 0x402e20, 0x9b7851, 0x5c3925][i % 6],
      pants: [0x253242, 0x222733, 0x46403c, 0x3d5169, 0x1d2024][i % 5],
    }
  })
  // Replay route progress analytically. Only nearby visitors
  // retain a short-lived reaction state, and no off-screen timers are scheduled.
  const shopPath = [
    [0, 6.3, -6],
    [5, 6.3, 0],
    [14, 17, 0],
    [16, 17, 2.85],
    [21, 17, 2.85],
    [23, 17, 0.68],
    [32, 7.3, 0.68],
    [36, 6.3, -6],
  ]
  const space = pedestrianSpace()
  const agents = new Map()
  const local = []
  let previous = -1,
    frame = 0
  return function updatePeople(t, p) {
    let dt = t - previous
    if (dt < 0 || dt > 1) {
      agents.clear()
      dt = 0
    }
    previous = t
    frame++
    space.clear()
    local.length = 0
    meshes.forEach((m) => (m.count = 0))
    const info = {
      count: 0,
      walkers: 0,
      near: 0,
      nearest: null,
      umbrellas: 0,
      reacting: 0,
      crossing: 0,
    }
    let closest = 25 ** 2
    const load = pedestrianSchedule(weather.hour, weather.rain)
    const density = settings.crowds
    // nearby also updates street props, even with crowds turned off.
    const routes = districtLife.nearby(p)
    if (!density || p.y > 160) {
      agents.clear()
      return info
    }
    for (const route of routes) {
      if (route.chance >= density * load[route.schedule]) continue
      const { x, z, dx, dz, job, offset, speed } = route
      if (Math.abs(x - p.x) > 160 + dx || Math.abs(z - p.z) > 160 + dz) continue
      const actor = agents.get(route.id)
      const clock = t - (actor?.delay || 0)
      const duration = route.length / speed
      const lap = duration + route.pause
      const phase = (clock + offset) % (lap * 2),
        sign = phase < lap ? 1 : -1
      const u = phase % lap
      const progress = duration ? sign * (2 * Math.min(1, u / duration) - 1) : 0
      let X = x + dx * progress,
        Z = z + dz * progress
      if (route.bridge === 1190) {
        const arch = Math.abs(Math.abs(Z + 400) - 40)
        X -= route.sign * 1.64 * (1 - T.MathUtils.smoothstep(arch, 8, 18))
      }
      if (route.detour)
        Z += 2.6 * T.MathUtils.smoothstep(7 - Math.abs(X - x), 0, 4)
      if (job === 'buy') {
        const q = Math.max(0, Math.abs(((t + offset) % 14) - 7) - 3)
        X += q * 1.2
        Z += Math.min(0.8, q * 0.72)
      }
      const distance = (X - p.x) ** 2 + (Z - p.z) ** 2 + p.y * p.y
      if (distance < 155 ** 2)
        local.push({
          route,
          X,
          Z,
          distance,
          sign,
          walking: u < duration,
          advance: speed * Math.min(u, duration),
        })
    }
    // Give fixed locations and traffic-signal crossings right of way.
    if (local.length > 220) {
      local.sort((a, b) => a.distance - b.distance)
      local.length = 220
    }
    local.sort(
      (a, b) =>
        Number(a.walking) - Number(b.walking) || a.route.id - b.route.id,
    )
    for (const entry of local) {
      const id = entry.route.id
      pose(people[id % people.length], id, entry)
    }
    for (const [id, actor] of agents)
      if (actor.frame !== frame) agents.delete(id)
    function pose({ scale, coat, skin, hair, pants }, i, entry) {
      const { route } = entry
      const { job } = route
      let x = entry.X,
        Z = entry.Z,
        base = route.base
      let moving = entry.walking ? 1 : 0
      let advance = entry.advance
      let heading = Math.atan2(route.dx * entry.sign, route.dz * entry.sign)
      let bag = job === 'bag',
        shop = false,
        kick = 0,
        parcel = false
      const football = job === 'play',
        dog = job === 'dog'
      const jog = job === 'run',
        chat = job === 'chat'
      const shopper = job === 'shopper' || job === 'delivery'
      const music = job === 'music'
      const cross = job === 'cross'
      if (job === 'wait' || chat || music || job === 'watch') {
        heading = (-route.sign * Math.PI) / 2 + 0.12 * Math.sin(t + i)
      }
      if (job === 'photo') heading = route.sign === 1 ? Math.PI : 0
      if (job === 'vendor' || job === 'clerk') {
        heading = 0
        shop = true
      }
      if (job === 'sit') {
        heading = (-route.sign * Math.PI) / 2
        base -= 0.31
      }
      if (job === 'buy') {
        const q = (t + route.offset) % 14
        heading = q < 4 ? -Math.PI / 2 : q < 10 ? Math.PI : Math.PI / 2
        shop = q >= 4 && q < 10
        moving = shop ? 0 : 1
        advance = Math.min(q, 4) + Math.max(0, q - 10)
        bag = q > 8
      }
      if (jog) {
        advance *= 0.74
        coat = [0x17b697, 0xf15a34, 0x2b538a, 0x913c7a][i % 4]
      }
      if (cross) {
        const trip = crossingTrip(t, route)
        x = trip.X
        Z = trip.Z
        base = Math.abs(x) > 9 ? 0.055 : 0.025
        heading = trip.heading
        advance = trip.advance
        shop = trip.state === 'browse'
        moving = shop || trip.state === 'wait' ? 0 : 1
        bag = trip.state === 'exit'
      }
      // Two pairs pass a ball across the grass. The receiver steps into each pass.
      if (football) {
        const side = route.sign,
          cx = route.x
        const clock = t / 1.85 + route.offset,
          cycle = clock % 2
        const contact =
          side < 0 ? Math.min(cycle, 2 - cycle) : Math.abs(cycle - 1)
        kick = Math.max(0, 1 - contact * 6)
        x = cx + side * (5.8 + 0.35 * Math.sin(contact * Math.PI))
        Z = route.z + 0.12
        heading = (-side * Math.PI) / 2
        base = route.base
        coat = side < 0 ? 0xca2b40 : 0x137bd6
        pants = 0x152944
        moving = 0.14
        advance = t * 1.8
        if (side === -1) {
          const u = clock % 1
          pivot.position.set(
            cx + (cycle < 1 ? 1 : -1) * (u - 0.5) * 10.6,
            base + 0.12 + 1.4 * u * (1 - u),
            Z - 0.12,
          )
          pivot.rotation.set(0, 0, t * 6)
          pivot.scale.setScalar(0.115)
          pivot.updateMatrix()
          footballs.setMatrixAt(footballs.count, pivot.matrix)
          footballs.setColorAt(footballs.count++, paint.setHex(0xffffff))
        }
      } else if (shopper) {
        // Follow a door, counter and exit route. Pick up the bag after browsing.
        const side = route.sign,
          row = route.z
        const u = (t + route.offset) % 36
        const delivery = job === 'delivery'
        const path = shopPath
        let j = 0
        while (path[j + 1][0] < u) j++
        const [a, b, c] = path[j],
          [end, d, e] = path[j + 1],
          q = (u - a) / (end - a)
        x = side * (b + (d - b) * q)
        Z = row + c + (e - c) * q
        base = Math.abs(x) > 9 ? 0.055 : 0.025
        shop = j === 3
        bag = !delivery && u >= 20.4
        parcel = delivery && u < 18.5
        if (delivery) coat = 0xe66324
        heading = shop ? 0 : Math.atan2(side * (d - b), e - c)
        moving = shop ? 0 : 1
        advance = 1.2 * (u - Math.min(5, Math.max(0, u - 16)))
      }
      if ((x - p.x) ** 2 + (Z - p.z) ** 2 + p.y * p.y > 160 ** 2) return
      let actor = agents.get(i)
      if (!actor) {
        actor = { phase: 'normal', look: 0, delay: 0 }
        agents.set(i, actor)
      }
      actor.frame = frame
      if (!space.place(actor, x, Z, heading, base, moving && !cross, dt)) return
      x = actor.x
      Z = actor.z
      const dist = (x - p.x) ** 2 + (Z - p.z) ** 2 + p.y * p.y
      const indoor = ((cross || shopper) && Math.abs(x) > 8) || job === 'clerk'
      const umbrella =
        !indoor &&
        !jog &&
        !football &&
        !music &&
        job !== 'vendor' &&
        job !== 'sit' &&
        job !== 'delivery' &&
        weather.rain > 0.07 + (i % 10) * 0.056
      const reading = job === 'sit'
      const photo = job === 'photo' && !umbrella && (t + route.offset) % 10 < 6
      const phone =
        ((job === 'wait' && i % 2) || (job === 'photo' && !photo)) && !umbrella
      const coffee = job === 'wait' && !phone
      const sip = coffee ? Math.max(0, Math.sin(t * 0.94 + i)) ** 4 : 0
      const nearDrone = dist - p.y ** 2 + (p.y - 1.56) ** 2
      if (!cross && !football && !music && !shop && !shopper) {
        if (
          actor.phase === 'normal' &&
          nearDrone < 3.7 ** 2 &&
          !blocked({
            x: (x + p.x) / 2,
            y: (p.y + 1.55) / 2,
            z: (Z + p.z) / 2,
          })
        ) {
          actor.phase = 'watch'
          actor.until = t + 1.2 + (i % 7) * 0.19
        }
        if (actor.phase === 'watch') {
          if (nearDrone > 6 ** 2 || t > actor.until) actor.phase = 'resume'
          else {
            actor.bearing = Math.atan2(p.x - x, p.z - Z)
            if (moving && !route.group) actor.delay += Math.min(0.25, dt)
            info.reacting++
          }
        }
        if (actor.phase === 'resume' && nearDrone > 7 ** 2)
          actor.phase = 'normal'
        const target = actor.phase === 'watch' ? 1 : 0
        actor.look += (target - actor.look) * (1 - Math.exp(-7 * dt))
        if (actor.look > 0.002) {
          const yaw = actor.bearing - heading
          const turn = Math.atan2(Math.sin(yaw), Math.cos(yaw))
          heading +=
            actor.look *
            (reading || route.group
              ? T.MathUtils.clamp(turn, -0.48, 0.48)
              : turn)
          if (!route.group) moving *= 1 - actor.look
        }
      }
      info.count++
      if (moving > 0.2) info.walkers++
      if (cross && Math.abs(x) < 5) info.crossing++
      if (umbrella) info.umbrellas++
      if (dist <= 25 ** 2) {
        info.near++
        if (dist < closest) {
          closest = dist
          info.nearest = { x, z: Z, moving: moving > 0.2, chat: chat || shop }
        }
      }

      if (umbrella) {
        const tilt = T.MathUtils.clamp(weather.wind.x * 0.012, -0.15, 0.15)
        pivot.rotation.set(0, 0, tilt)
        pivot.position.set(
          x + (-0.2 * Math.cos(heading) + 0.18 * Math.sin(heading)) * scale,
          base + 1.798 * scale,
          Z + (0.18 * Math.cos(heading) + 0.2 * Math.sin(heading)) * scale,
        )
        pivot.scale.set(0.615, 0.293, 0.615).multiplyScalar(scale)
        pivot.updateMatrix()
        canopy.setMatrixAt(canopy.count, pivot.matrix)
        canopy.setColorAt(
          canopy.count++,
          paint.setHex(
            [0xb02c46, 0x182338, 0x3f5263, 0xedb956, 0x1c6c77][i % 5],
          ),
        )
      }
      const phase = (tau * advance) / (1.46 * scale) + i
      if (dist > 36 ** 2) {
        // Distant silhouettes keep a visible stride with no articulated joints.
        const stride = 0.36 * Math.sin(phase) * moving
        for (const [dx, dy, turn, w, h, c] of [
          [-0.094, 0.432, -stride, 0.09, 0.87, pants],
          [0.094, 0.432, stride, 0.09, 0.87, pants],
          [0, 1.147, 0.04, 0.248, 0.71, coat],
          [0, 1.584, 0, 0.103, 0.278, hair],
        ]) {
          pivot.rotation.set(turn, heading, 0, 'YXZ')
          pivot.position.set(
            x + Math.cos(heading) * dx - Math.sin(heading) * turn * 0.42,
            base + dy * scale,
            Z - Math.sin(heading) * dx - Math.cos(heading) * turn * 0.42,
          )
          pivot.scale.set(w, h * scale, dy > 1 && dy < 1.5 ? 0.141 : 0.101)
          pivot.updateMatrix()
          silhouette.setMatrixAt(silhouette.count, pivot.matrix)
          silhouette.setColorAt(silhouette.count++, paint.setHex(c))
        }
        return
      }
      const hip =
          (reading ? 0.903 : 0.935) +
          (jog ? 0.072 * Math.abs(Math.sin(phase)) : 0) -
          0.022 * Math.cos(2 * phase) * moving,
        sway = 0.021 * Math.sin(phase) * moving
      const cos = Math.cos(heading),
        sin = Math.sin(heading)
      const dark = 0x201c1d,
        shoe = i % 3 ? dark : 0xe3e1d7,
        scarf = [0x8d3536, 0x234853, 0xd4b992, 0x62636c][i % 4]
      const gaze =
        (reading || phone ? 0.31 : -0.018) * (1 - actor.look) -
        actor.look *
          T.MathUtils.clamp(
            Math.atan2(p.y - 1.58, Math.hypot(x - p.x, Z - p.z)),
            -0.48,
            0.71,
          )
      function put(m, X, Y, D, w, h, d, color, angle = 0, roll = 0) {
        // Apply the same neck rotation to hair, ears and facial features.
        if (
          m === head ||
          (m === ball && Y > hip + 0.59 && Math.abs(X) < 0.15 && D < 0.16)
        ) {
          const c = Math.cos(gaze),
            s = Math.sin(gaze),
            y = Y - hip - 0.72,
            z = D - 0.04
          Y = hip + 0.72 + y * c - z * s
          D = 0.04 + y * s + z * c
          angle += gaze
        }

        pivot.position.set(
          x + (cos * X + sin * D) * scale,
          base + Y * scale,
          Z + (cos * D - sin * X) * scale,
        )
        pivot.rotation.set(angle, heading, roll, 'YXZ')
        pivot.scale.set(w * scale, h * scale, d * scale)
        pivot.updateMatrix()
        m.setMatrixAt(m.count, pivot.matrix)
        m.setColorAt(m.count++, paint.setHex(color))
      }
      function segment(X, y1, z1, y2, z2, r, c) {
        put(
          limb,
          X,
          (y1 + y2) / 2,
          (z1 + z2) / 2,
          r,
          Math.hypot(y1 - y2, z1 - z2),
          r,
          c,
          Math.atan2(z1 - z2, y1 - y2),
        )
      }
      if (dog) {
        const fur = i % 3 === 0 ? 0x54382b : i % 3 === 1 ? 0xc28548 : 0xceb99b
        const step = phase * 1.75,
          dx = 0.86,
          dz = 0.68 + 0.14 * Math.sin(t * 2),
          h = 0.42 + 0.021 * moving * Math.cos(step * 2)
        put(ball, dx, h, dz, 0.154, 0.17, 0.36, fur)
        put(ball, dx, h + 0.16, dz + 0.29, 0.142, 0.157, 0.153, fur)
        put(ball, dx, h + 0.1, dz + 0.43, 0.095, 0.072, 0.115, 0xd9b38a)
        put(ball, dx, h + 0.13, dz + 0.523, 0.052, 0.041, 0.045, dark)
        put(ball, dx, h + 0.07, dz + 0.22, 0.158, 0.035, 0.15, 0xd33529)
        put(
          ball,
          dx + 0.08 * Math.sin(t * 7),
          h + 0.126,
          dz - 0.37,
          0.039,
          0.042,
          0.2,
          fur,
          0.81,
        )
        for (const a of [-1, 1]) {
          put(
            ball,
            dx + a * 0.13,
            h + 0.135,
            dz + 0.27,
            0.05,
            0.125,
            0.068,
            0x563627,
          )
          put(
            ball,
            dx + a * 0.061,
            h + 0.18,
            dz + 0.414,
            0.019,
            0.018,
            0.019,
            dark,
          )
          for (const b of [-1, 1]) {
            const reach = Math.sin(step) * a * b * moving
            segment(
              dx + a * 0.096,
              h - 0.03,
              dz + b * 0.203,
              0.045 + 0.08 * Math.max(0, reach),
              dz + b * 0.203 + 0.139 * reach,
              0.053,
              fur,
            )
          }
        }
        for (let k = 0; k < 24; k++) {
          const q = k / 23
          put(
            ball,
            0.24 + (dx - 0.24) * q,
            0.79 + q * (h + 0.12 - 0.79) - 0.5 * q * (1 - q),
            0.12 + q * (dz + 0.11),
            0.021,
            0.018,
            0.029,
            0xaa3325,
          )
        }
      }
      // Personal items belong to the same local frame as the arm rig.
      if (umbrella) {
        put(block, -0.2, 1.59, 0.18, 0.018, 1.08, 0.018, dark)
        put(ball, -0.2, 2.085, 0.18, 0.021, 0.05, 0.021, dark)
      }
      if (parcel) {
        put(block, 0, 1.086, 0.327, 0.405, 0.265, 0.335, 0xb68754)
        put(block, 0, 1.086, 0.328, 0.057, 0.268, 0.338, 0xe0bb73)
        put(block, 0.111, 1.126, 0.496, 0.088, 0.054, 0.003, 0xede9d7)
      }
      if (music) {
        put(ball, 0.127, 1.03, 0.236, 0.218, 0.231, 0.081, 0x98431d)
        put(ball, -0.091, 1.09, 0.241, 0.169, 0.179, 0.078, 0xbb6029)
        put(block, -0.35, 1.163, 0.263, 0.6, 0.06, 0.049, 0x4f3025, 0, -0.28)
        put(ball, -0.013, 1.08, 0.313, 0.052, 0.056, 0.012, dark)
        put(block, 0, 0.064, 0.62, 0.77, 0.093, 0.31, 0x382a32)
        put(block, 0, 0.114, 0.62, 0.71, 0.01, 0.267, 0x772e39)
      }
      if (reading)
        for (const side of [-1, 1]) {
          put(
            block,
            side * 0.102,
            1.054,
            0.36,
            0.217,
            0.26,
            0.042,
            0x84462f,
            -0.76,
            side * 0.1,
          )
          put(
            block,
            side * 0.102,
            1.033,
            0.333,
            0.21,
            0.245,
            0.032,
            0xf5e9cd,
            -0.76,
            side * 0.1,
          )
        }
      const Y = hip + 0.72
      put(
        shadow,
        0,
        job === 'sit' ? 0.33 : 0.012,
        0,
        0.26,
        0.008,
        0.405,
        0x08090b,
      )
      put(
        body,
        sway,
        hip - 0.066,
        0,
        0.91 + (i % 5) * 0.054,
        1,
        0.94 + (i % 4) * 0.066,
        coat,
        0.05,
      )
      put(ball, sway, Y - 0.143, 0.033, 0.062, 0.103, 0.059, skin)
      put(head, sway, Y, 0.04, 1, 1, 1, skin)
      put(ball, sway, Y + 0.073, 0.017, 0.086, 0.068, 0.11, hair)
      put(ball, sway, Y + 0.012, -0.014, 0.085, 0.104, 0.068, hair)
      if (i % 3 === 0)
        put(ball, sway, Y - 0.04, -0.046, 0.098, 0.168, 0.067, hair)
      if (i % 5 === 1)
        put(ball, sway, Y + 0.01, -0.102, 0.065, 0.075, 0.07, hair)
      if (i % 7 === 3 || jog) {
        put(ball, sway, Y + 0.088, 0.03, 0.103, 0.066, 0.12, coat)
        put(ball, sway, Y + 0.054, 0.12, 0.102, 0.012, 0.085, coat)
      }
      if (i % 2 === 0) {
        put(ball, sway, Y - 0.155, 0.033, 0.117, 0.063, 0.116, scarf)
        put(
          ball,
          sway + 0.055,
          Y - 0.29,
          0.171,
          0.047,
          0.174,
          0.023,
          scarf,
          -0.12,
        )
      }
      if (i % 4 === 1)
        put(ball, sway, hip + 0.26, -0.161, 0.154, 0.224, 0.098, pants)
      for (let side of [-1, 1]) {
        const a = phase + (side > 0 ? Math.PI : 0),
          u = (a / tau) % 1
        // Plant each foot for half a stride and bend the knee during recovery.
        const swing = Math.max(0, -Math.sin(a)),
          az =
            job === 'sit'
              ? 0.49
              : moving *
                  (u < 0.5
                    ? 0.365 - u * 1.46
                    : -0.365 + 0.73 * (2 * u - 1) ** 2 * (5 - 4 * u)) +
                (side === 1 ? 0.48 * kick : 0)
        const ay =
            job === 'sit'
              ? 0.39
              : 0.082 + 0.137 * swing * moving + (side === 1 ? 0.22 * kick : 0),
          reach = Math.hypot(hip - ay, az)
        // Straighten the supporting leg as the body settles into a stationary stance.
        const segmentLength = reading ? 0.455 : 0.431 + moving * 0.017
        const bend = Math.sqrt(
          Math.max(0.0009, segmentLength ** 2 - reach ** 2 / 4),
        )
        const ky = (hip + ay) / 2 + (bend * az) / reach,
          kz = az * 0.5 + (bend * (hip - ay)) / reach
        const lx = side * 0.099 + sway * 0.4
        segment(lx, hip, 0, ky, kz, 0.092, pants)
        segment(lx, ky, kz, ay, az, 0.072, pants)
        put(
          ball,
          lx,
          ay - 0.024,
          az + 0.052,
          0.062,
          0.058,
          0.139,
          shoe,
          0.46 * swing * moving,
        )
        const sx = sway + side * 0.201
        let ez = -0.024 - 0.15 * Math.cos(a) * moving
        let wz = 2 * ez + 0.106,
          wy = hip - 0.112 + 0.06 * Math.cos(a) ** 2
        if (photo) {
          wz = 0.34
          wy = 1.5
          if (side === 1) {
            put(block, 0, 1.51, 0.35, 0.36, 0.16, 0.05, 0x212535)
            put(ball, 0, 1.51, 0.394, 0.065, 0.065, 0.055, dark)
            put(ball, 0, 1.51, 0.439, 0.047, 0.047, 0.016, 0x557b85)
          }
        } else if (jog) {
          wz = 0.23 + ez
          wy = 1.17 + 0.11 * Math.sin(a)
        } else if (parcel || reading || music) {
          wz = 0.34
          wy = music
            ? 1.12 + (side === 1 ? 0.11 * Math.sin(13 * t) : 0.06)
            : 1.064
          ez *= 0.2
        } else if (shop) {
          wz = 0.4
          wy = 1.18 + 0.07 * Math.sin(t * 4)
        } else if (dog && side === 1) {
          wz = 0.12
        } else if (phone && side === 1) {
          wz = 0.3
          wy = 1.32 + 0.022 * Math.sin(t * 3)
          put(block, sx, wy + 0.047, wz, 0.089, 0.17, 0.017, 0x181923, 0.25)
          put(
            block,
            sx,
            wy + 0.054,
            wz - 0.012,
            0.077,
            0.144,
            0.005,
            0x82c6ee,
            0.25,
          )
        } else if (coffee && side === 1) {
          wz = 0.284 - 0.121 * sip
          wy = 1.14 + 0.338 * sip
          put(ball, sx - 0.04, wy, wz, 0.049, 0.081, 0.049, 0xe3d6bc)
          put(ball, sx - 0.04, wy + 0.069, wz, 0.057, 0.012, 0.057, dark)
        } else if (umbrella && side === -1) {
          wz = 0.18
          wy = 1.217
          ez = 0
        } else if (chat && side === 1) {
          wy = 1.1 + 0.14 * Math.sin(t * 3 + i)
        }
        if (bag && side === 1) {
          put(
            block,
            sx + 0.084,
            wy - 0.37,
            wz,
            0.18,
            0.37,
            0.32,
            i % 2 ? 0xe3b068 : 0x57968a,
          )
          for (const sign of [-1, 1])
            segment(
              sx + 0.04,
              wy - 0.04,
              wz,
              wy - 0.21,
              wz + 0.1 * sign,
              0.012,
              0x6b4621,
            )
        }
        put(ball, sx, hip + 0.36, 0.018, 0.084, 0.114, 0.095, coat)
        segment(sx, hip + 0.403, 0.014, hip + 0.133, ez, 0.082, coat)
        segment(sx, hip + 0.133, ez, wy, wz, 0.068, coat)
        put(ball, sx, wy - 0.046, wz + 0.011, 0.036, 0.083, 0.046, skin)
        if (dist < 22 ** 2) {
          put(
            ball,
            sway + side * 0.077,
            Y - 0.028,
            0.034,
            0.013,
            0.027,
            0.017,
            skin,
          )
          put(
            ball,
            sway + side * 0.031,
            Y - 0.007,
            0.131,
            0.012,
            0.005,
            0.005,
            dark,
          )
          put(
            ball,
            sway + side * 0.031,
            Y + 0.007,
            0.131,
            0.019,
            0.004,
            0.004,
            hair,
            0,
            side * -0.12,
          )
          if (i % 5 === 0)
            put(
              ball,
              sway + side * 0.032,
              Y - 0.006,
              0.134,
              0.03,
              0.021,
              0.008,
              0x22222b,
            )
        }
      }
      if (dist < 22 ** 2) {
        put(ball, sway, Y - 0.037, 0.139, 0.013, 0.025, 0.015, skin, -0.32)
        put(ball, sway, Y - 0.075, 0.137, 0.021, 0.003, 0.003, 0x833f35)
        put(ball, sway, Y - 0.361, 0.163, 0.004, 0.183, 0.009, dark, -0.12)
      }
    }
    for (const m of meshes)
      if (m.count) {
        m.instanceMatrix.needsUpdate = true
        m.instanceColor.needsUpdate = true
      }
    return info
  }
}

// City parcels supply their real pavement limits. Only nearby routes need posing.
const neighbourhoods = [],
  bridges = [-1850, -1100, -510, 0, 550, 1190, 1980]
function buildNeighbourhoods() {
  let state = 741712
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647
  const hubs = new Map(),
    longRoutes = []
  function district(x, z) {
    const key = Math.floor(x / 100) * 1000 + Math.floor(z / 100)
    if (!hubs.has(key)) hubs.set(key, { routes: [], props: [] })
    return hubs.get(key)
  }
  function route(x, z, dx, dz, job, base = 0.09, options = {}) {
    const id = ++total
    const path = {
      x,
      z,
      dx,
      dz,
      job,
      base,
      id,
      offset: random() * 650,
      pace: 1.03 + random() * 0.56,
      ...options,
    }
    if (!path.schedule) {
      if (job === 'play' || job === 'run') path.schedule = 'sport'
      else if (job === 'clerk') path.schedule = 'shops'
      else if (job === 'wait') path.schedule = 'transit'
      else if (job === 'vendor' || job === 'buy') path.schedule = 'market'
      else if (
        job === 'photo' ||
        path.bridge !== undefined ||
        Math.abs(z + 400) < 145
      )
        path.schedule = 'tourism'
      else path.schedule = 'street'
    }
    const cohort = path.group || id
    path.chance = ((Math.imul(cohort, 2654435761) >>> 0) + 0.5) / 4294967296
    const length = 2 * Math.hypot(dx, dz)
    path.speed = path.pace * (job === 'run' ? 2.14 : 1)
    path.heading = Math.atan2(dx, dz)
    path.length = length
    path.pause =
      job === 'run'
        ? 0.75
        : job === 'dog'
          ? 3.6 + (id % 3)
          : 1.4 + (cohort % 5) * 0.74
    // Long bridge and shopping street routes also reach beyond the source cell.
    if (dx > 55 || dz > 55) longRoutes.push(path)
    else district(x, z).routes.push(path)
  }
  function prop(x, y, z, w, h, d, c, type = 0) {
    district(x, z).props.push([x, y, z, w, h, d, c, type])
  }
  let total = 0,
    parks = 0,
    markets = 0
  function tree(x, z) {
    prop(x, 2.1, z, 0.35, 4.2, 0.35, 0x554334)
    for (let j = 0; j < 5; j++) {
      const a = j * 1.26
      prop(
        x + Math.cos(a),
        4.3 + random() * 1.7,
        z + Math.sin(a),
        1.65,
        1.8,
        1.65,
        [0x375638, 0x668449, 0x527244, 0x718653][j % 4],
        1,
      )
    }
    wall(x, 2, z, 0.35, 4, 0.35)
  }
  function kiosk(x, z) {
    markets++
    const awning = [0x147468, 0xaa3941, 0x344667, 0x985321][markets % 4]
    prop(x, 0.56, z, 3.8, 1, 1.35, 0x785541)
    prop(x, 1.1, z, 4, 0.12, 1.5, 0xc49268)
    for (let u = -4; u <= 4; u++) {
      const colour = u % 2 ? 0xffedd1 : awning
      prop(x + u * 0.5, 2.48, z, 0.5, 0.16, 2.28, colour)
      prop(x + u * 0.5, 2.32, z + 1.1, 0.5, 0.26, 0.07, colour)
      for (let j = 0; j < 3; j++) {
        const c = [0xc73e31, 0xfaba50, 0x93b63a][Math.floor((u + 4) / 3)]
        if (markets % 3 === 0) {
          prop(
            x + u * 0.39,
            1.21 + j * 0.102,
            z + 0.18,
            0.32,
            0.09,
            0.42,
            [0x304468, 0xeab344, 0xf4e6cb][(u + 4 + j) % 3],
          )
        } else if (markets % 3 === 1) {
          prop(x + u * 0.39, 1.3, z, 0.27, 0.28, 0.31, 0xb26747)
          prop(x + u * 0.39, 1.51, z + 0.12 * j, 0.145, 0.2, 0.15, 0x437548, 1)
          prop(x + u * 0.39, 1.66, z + 0.12 * j, 0.109, 0.105, 0.12, c, 1)
        } else prop(x + u * 0.39, 1.23, z + 0.18 * j, 0.15, 0.135, 0.15, c, 1)
      }
    }
    for (const a of [-1, 1])
      prop(x + a * 1.86, 1.73, z, 0.07, 1.55, 0.07, 0x342a28)
    wall(x, 1.27, z, 4, 2.54, 1.6)
    const shift = random() * 19,
      group = total + 1
    route(x, z - 1.17, 0, 0, 'vendor', 0.09, { offset: shift, group })
    route(x, z + 1.22, 0, 0, 'buy', 0.09, { offset: shift, group })
  }
  for (const { x, z, w, d, park } of neighbourhoods) {
    const cx = x + w / 2,
      cz = z + d / 2,
      hasKiosk = !park && random() < 0.3
    // Independent routes, with pedestrian traffic on all four edges.
    for (const a of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const role = random()
        route(
          cx,
          z + (a === 1 ? d + 1.04 : -1.04) + 0.72 * (j - 1),
          w * 0.46,
          0,
          role < 0.18
            ? 'dog'
            : role < 0.33
              ? 'run'
              : role < 0.58
                ? 'bag'
                : 'walk',
          0.09,
          { detour: hasKiosk && a === 1 },
        )
      }
      for (let j = 0; j < 2; j++)
        route(
          x + (a === 1 ? w + 1.05 : -1.05) + a * j * 0.77,
          cz,
          0,
          d * 0.46,
          random() < 0.2 ? 'dog' : 'walk',
        )
    }
    if (park) {
      parks++
      for (const a of [-1, 1]) {
        for (let j = 0; j < 5; j++)
          tree(cx + (j - 2) * w * 0.19, cz + a * (d / 2 - 4))
        route(cx, cz + a * d * 0.27, w * 0.38, 0, 'run', 0.16)
        route(cx + a * w * 0.32, cz, 0, d * 0.29, 'dog', 0.16)
      }
      const offset = random() * 6,
        group = total + 1
      for (const sign of [-1, 1])
        route(cx, cz, 0, 0, 'play', 0.16, { sign, offset, group })
      for (const a of [-1, 1]) {
        prop(cx + a * 8, 0.18, cz, 0.09, 0.025, 8, 0xf1eee0)
        prop(cx, 0.18, cz + a * 4, 16, 0.025, 0.09, 0xf1eee0)
      }
    } else {
      if (hasKiosk) kiosk(cx, z + d + 1)
      for (const a of [-1, 1]) {
        const lx = x + w * (a < 0 ? 0.14 : 0.86)
        prop(lx, 2.55, z - 2.26, 0.095, 5, 0.095, 0x303941)
        wall(lx, 2.55, z - 2.26, 0.095, 5, 0.095)
        prop(lx, 5, z - 2.26, 0.5, 0.42, 0.5, 0xffdfa3, 2)
        if (random() < 0.46) tree(lx, z + d + 2.73)
      }
      // Visitors waiting and talking outside the building.
      if (random() < 0.55) {
        const group = total + 1
        for (const a of [-1, 1])
          route(cx + a * 0.75, z + 0.63, 0, 0, 'chat', 0.09, { sign: a, group })
      }
    }
  }
  // Stop the promenade paths before the traffic on each crossing.
  for (const side of [-1, 1]) {
    const stops = [-2300, ...bridges, 2300]
    for (let k = 1; k < stops.length; k++) {
      const start = stops[k - 1] + 14,
        span = stops[k] - 14 - start
      const sections = Math.ceil(span / 68),
        width = span / sections
      for (let j = 0; j < sections; j++) {
        const x = start + width * (j + 0.5),
          z = -400 + side * 143
        for (let i = 0; i < 7; i++)
          route(
            x,
            z + ((i % 3) - 1) * 0.68,
            width / 2 - 1,
            0,
            ['dog', 'bag', 'walk', 'run', 'walk', 'walk', 'run'][i],
            0.063,
          )
        route(x, z - side * 1.04, 0, 0, 'photo', 0.063, { sign: side })
      }
    }
    for (const x of bridges) {
      // Sidewalks step up from the roadway. Only the centre arch fits on Tower Bridge.
      const edge = x === 1190 ? 6.16 : x === 0 ? 10.2 : 8.4
      const base = x === 1190 ? 0.165 : x === 0 ? 0.115 : 0.015
      for (let j = 0; j < 22; j++)
        route(
          x + side * (edge + ((j % 3) - 1) * 0.69),
          -400,
          0,
          136,
          j % 6 === 1 ? 'run' : j % 5 === 0 ? 'bag' : 'walk',
          base,
          { bridge: x, sign: side },
        )
    }
    for (let j = 0; j < 36; j++)
      route(
        side * (j % 2 ? 6.04 : 6.97),
        0,
        0,
        227,
        j % 5 === 1 ? 'run' : j % 3 ? 'walk' : 'bag',
        0.03,
      )
    for (const z of [-158, -37, 79, 188]) {
      const sx = z === -37 || z === 188 ? 1 : -1
      route(sx * 5.63, z + side * 2.1, 0, 0, 'wait', 0.03, { sign: sx })
    }
    // Promenade, bench readers, and two pairs practising passes in the square.
    for (let j = 0; j < 14; j++)
      route(
        -99 + side * (40 + (j % 2)),
        -100,
        0,
        30,
        j % 4 === 0 ? 'dog' : 'walk',
        0.13,
      )
    for (let j = 0; j < 5; j++)
      route(-99 + side * 45.91, -131 + j * 13.2, 0, 0, 'sit', 0.095, {
        sign: side,
      })
    for (let lane = 0; lane < 2; lane++)
      route(-99, -92 - 19 * lane, 0, 0, 'play', 0.13, {
        sign: side,
        offset: lane * 0.51,
        group: -1 - lane,
      })
    for (let j = 0; j < 6; j++)
      route(side * 6.4, j * 52 - 129, 0, 17, 'dog', 0.025)
    for (let j = 0; j < 25; j++) {
      const row = 16 * (j - 12)
      if (j % 3 === 0) route(side * 18.5, row - 5.76, 0, 0, 'clerk', 0.055)
    }
  }
  // Independent cohorts share a walking pace, destination and arrival time.
  // Align these paths with the clear walks reserved in addDistricts().
  function procession(x, z, dx, dz, pairs, base = 0.09) {
    for (let j = 0; j < pairs; j++) {
      const group = total + 1,
        offset = random() * 330,
        pace = 1.1 + random() * 0.44
      const lane = ((j % 3) - 1) * 1.25
      for (const side of [-1, 1]) {
        const shift = lane + side * 0.395
        route(
          x + (dz ? shift : 0),
          z + (dx ? shift : 0),
          dx,
          dz,
          j % 4 === 0 && side === 1 ? 'bag' : 'walk',
          base,
          { group, offset, pace, schedule: 'tourism' },
        )
      }
    }
  }
  procession(millenniumX, -400, 0, 135, 15, 0.08)
  for (const z of [71, 104, 151]) procession(-239, z, 74, 0, 8)
  for (const x of [-309, -169]) procession(x, 112, 0, 48, 6)
  procession(679, -242, 78, 0, 10)
  procession(1705, -238.5, 182, 0, 23)
  for (const [x, z] of [
    [-218, 71],
    [649, -241],
    [1666, -238],
  ]) {
    const group = total + 1
    route(x, z, 0, 0, 'music', 0.09, { sign: 1, schedule: 'market', group })
    for (let j = -1; j <= 1; j++)
      route(x - 2.2 + Math.abs(j) * 0.25, z + j * 0.92, 0, 0, 'watch', 0.09, {
        sign: -1,
        schedule: 'market',
        group,
      })
  }
  for (const z of highStreetCrossings)
    for (const lane of [-1.21, -0.39, 0.39, 1.21])
      route(0, z, 0, 0, 'cross', 0.025, {
        lane,
        sign: Math.sign(lane),
        schedule: 'transit',
      })
  for (const side of [-1, 1]) {
    for (let j = 0; j < 25; j++) {
      const delivery = (j + side) % 7 === 0
      route(
        side * 12,
        16 * (j - 12),
        0,
        0,
        delivery ? 'delivery' : 'shopper',
        0.025,
        { sign: side, schedule: delivery ? 'delivery' : 'shops' },
      )
    }
  }
  // Pairs circulate between the Eye ticket area and riverside. Visitors stop
  // on the inner edge of the plaza to frame the wheel without blocking paths.
  procession(130, -553, 81, 0, 11)
  procession(130, -562, 23, 0, 4)
  for (const x of [84, 107, 119, 142, 169])
    route(x, -555.5, 0, 0, 'photo', 0.09, { sign: 1 })
  const dummy = new T.Object3D(),
    colour = new T.Color()
  const meshes = [
    new T.BoxGeometry(),
    new T.IcosahedronGeometry(1, 0),
    new T.BoxGeometry(),
  ].map((geo, i) => {
    const mesh = new T.InstancedMesh(
      geo,
      i === 2 ? new T.MeshBasicMaterial() : new T.MeshLambertMaterial(),
      12000,
    )
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.count = 0
    world.add(mesh)
    return mesh
  })
  let previous = null,
    near = []
  function nearby(p) {
    const a = Math.floor(p.x / 100),
      b = Math.floor(p.z / 100),
      id = a * 1000 + b
    if (previous === id) return near
    previous = id
    near = []
    for (const r of longRoutes) {
      if (
        Math.abs(r.x - a * 100 - 50) <= 210 + r.dx &&
        Math.abs(r.z - b * 100 - 50) <= 210 + r.dz
      )
        near.push(r)
    }
    meshes.forEach((m) => (m.count = 0))
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        const hub = hubs.get((a + i) * 1000 + b + j)
        if (!hub) continue
        for (const r of hub.routes) {
          if (
            Math.abs(r.x - a * 100 - 50) <= 220 + r.dx &&
            Math.abs(r.z - b * 100 - 50) <= 220 + r.dz
          )
            near.push(r)
        }
        for (const [x, y, z, w, h, d, c, k] of hub.props) {
          const m = meshes[k]
          dummy.position.set(x, y, z)
          dummy.scale.set(w, h, d)
          dummy.updateMatrix()
          m.setMatrixAt(m.count, dummy.matrix)
          m.setColorAt(m.count++, colour.setHex(c))
        }
      }
    for (const m of meshes)
      if (m.count) {
        for (const attr of [m.instanceMatrix, m.instanceColor]) {
          attr.clearUpdateRanges()
          attr.addUpdateRange(0, attr.itemSize * m.count)
          attr.needsUpdate = true
        }
      }
    return near
  }
  return { nearby, total, parks, markets, meshes }
}
