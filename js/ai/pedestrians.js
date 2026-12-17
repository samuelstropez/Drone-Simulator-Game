// Metre-scale pedestrians. Bodies are lofted through horizontal ellipses.
// Draw calls scale with the number of shapes, independently of crowd size.
function addPeople() {
  const tau = 2 * Math.PI,
    paint = new T.Color(),
    pivot = new T.Object3D()
  const mat = new T.MeshStandardMaterial({ roughness: 0.86 })
  function loft(rows) {
    const v = [],
      ix = [],
      n = 16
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
  const ball = pool(new T.SphereGeometry(1, 12, 9), 10800)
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
  const people = Array.from({ length: 90 }, (_, i) => {
    const side = i % 2 ? 1 : -1,
      dir = i % 4 < 2 ? 1 : -1
    return {
      side,
      dir,
      x: side * 6 + dir * 0.44 + 0.1 * Math.sin(i * 5),
      z: (Math.floor(i / 4) * 28.4 + (i % 4) * 6.3 + 4) % 400,
      speed: 1.08 + ((i * 7) % 13) / 24,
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
  return function updatePeople(t, p) {
    meshes.forEach((m) => (m.count = 0))
    // Reuse the original shoppers, with one path per high-street shop.
    people.forEach((person, i) => {
      if (i >= 16 && (i < 32 || i >= 56)) pose(person, i)
    })
    const local = []
    for (const route of districtLife.nearby(p)) {
      const { x, z, dx, dz, job, offset, pace } = route
      if (Math.abs(x - p.x) > 160 + dx || Math.abs(z - p.z) > 160 + dz) continue
      const length = route.length / 2,
        running = job === 'run'
      const speed = route.speed
      const duration = (2 * length) / speed
      const lap = duration + route.pause
      const phase = (t + offset) % (lap * 2),
        sign = phase < lap ? 1 : -1
      const u = phase % lap
      const progress = length ? sign * (2 * Math.min(1, u / duration) - 1) : 0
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
    local.sort((a, b) => a.distance - b.distance)
    for (const entry of local.slice(0, 220)) {
      const id = entry.route.id
      pose(people[id % people.length], id + 90, entry)
    }
    function pose(
      { dir, x, z, speed, scale, coat, skin, hair, pants },
      i,
      entry,
    ) {
      let advance = t * speed,
        Z = dir * (((z + advance + 200) % 400) - 200),
        heading = dir === 1 ? 0 : Math.PI
      let moving = 1,
        base = 0.025,
        bag = false,
        shop = false,
        kick = 0
      const route = entry?.route,
        job = route?.job
      const football = i < 4 || job === 'play',
        dog = (i >= 4 && i < 16) || job === 'dog',
        shopper = (i >= 16 && i < 32) || (i >= 56 && !entry)
      const jog = job === 'run',
        photo = job === 'photo',
        chat = job === 'chat'
      if (entry) {
        x = entry.X
        Z = entry.Z
        base = route.base
        moving = entry.walking ? 1 : 0
        advance = entry.advance
        heading = Math.atan2(route.dx * entry.sign, route.dz * entry.sign)
        bag = job === 'bag'
        if (job === 'wait' || chat)
          heading = (-route.sign * Math.PI) / 2 + 0.12 * Math.sin(t + i)
        if (photo) heading = route.sign === 1 ? Math.PI : 0
        if (job === 'vendor') {
          heading = 0
          shop = true
        }
        if (job === 'clerk') {
          heading = 0
          shop = true
        }
        if (job === 'sit') {
          heading = (-route.sign * Math.PI) / 2
          shop = true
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
      }
      // Two pairs pass a ball across the grass. The receiver steps into each pass.
      if (football) {
        const side = route?.sign ?? (i % 2 ? 1 : -1),
          lane = route ? 0 : Math.floor(i / 2),
          cx = route?.x ?? -99
        const clock = t / 1.85 + lane * 0.51 + (route?.offset || 0),
          cycle = clock % 2
        const contact =
          side < 0 ? Math.min(cycle, 2 - cycle) : Math.abs(cycle - 1)
        kick = Math.max(0, 1 - contact * 6)
        x = cx + side * (5.8 + 0.35 * Math.sin(contact * Math.PI))
        Z = (route?.z ?? -92 - 19 * lane) + 0.12
        heading = (-side * Math.PI) / 2
        base = route?.base ?? 0.2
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
        const side = i % 2 ? 1 : -1,
          row = 16 * (((((i < 56 ? i - 16 : i - 40) >> 1) * 7 + 15) % 25) - 12)
        const u = (t + (i - 17) * 2.7 + 36) % 36
        const path = [
          [0, 6.3, -6],
          [5, 6.3, 0],
          [14, 17, 0],
          [16, 17, 2.85],
          [21, 17, 2.85],
          [23, 17, 0.68],
          [32, 7.3, 0.68],
          [36, 6.3, -6],
        ]
        let j = 0
        while (path[j + 1][0] < u) j++
        const [a, b, c] = path[j],
          [end, d, e] = path[j + 1],
          q = (u - a) / (end - a)
        x = side * (b + (d - b) * q)
        Z = row + c + (e - c) * q
        base = Math.abs(x) > 9 ? 0.055 : 0.025
        shop = j === 3
        bag = u >= 20.4
        heading = shop ? 0 : Math.atan2(side * (d - b), e - c)
        moving = shop ? 0 : 1
        advance = 1.2 * (u - Math.min(5, Math.max(0, u - 16)))
      } else if (dog && !entry) {
        const side = i % 2 ? 1 : -1
        x = side * 6.5
        const walk = (t + (i - 5) * 4 + 60) % 60
        const u = walk < 30 ? walk : 60 - walk
        Z = Math.floor((i - 4) / 2) * 48 - 126 + 1.26 * Math.min(27, u)
        if (i <= 5) Z += 184
        moving = u < 27 ? 1 : 0
        heading = walk < 30 ? 0 : Math.PI
        advance = u * 1.26
      }
      const dist = (x - p.x) ** 2 + (Z - p.z) ** 2 + p.y * p.y
      if (dist > 160 * 160) return
      if (dist > 45 ** 2) {
        // Small projected silhouettes keep distant crowds inexpensive.
        pivot.rotation.set(0, heading, 0)
        for (const [dy, h, c] of [
          [0.43, 0.84, pants],
          [1.14, 0.64, coat],
          [1.59, 0.23, hair],
        ]) {
          pivot.position.set(x, base + dy * scale, Z)
          pivot.scale.set(dy > 1.5 ? 0.18 : 0.36, h * scale, 0.24)
          pivot.updateMatrix()
          block.setMatrixAt(block.count, pivot.matrix)
          block.setColorAt(block.count++, paint.setHex(c))
        }
        return
      }
      const phase = (tau * advance) / (1.46 * scale) + i,
        hip =
          0.903 +
          (jog ? 0.072 * Math.abs(Math.sin(phase)) : 0) -
          0.022 * Math.cos(2 * phase) * moving,
        sway = 0.021 * Math.sin(phase) * moving
      const cos = Math.cos(heading),
        sin = Math.sin(heading)
      const dark = 0x201c1d,
        shoe = i % 3 ? dark : 0xe3e1d7,
        scarf = [0x8d3536, 0x234853, 0xd4b992, 0x62636c][i % 4]
      function put(m, X, Y, D, w, h, d, color, angle = 0, roll = 0) {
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
      put(body, sway, hip - 0.066, 0, i % 3 === 0 ? 0.92 : 1, 1, 1, coat, 0.05)
      put(ball, sway, Y - 0.143, 0.033, 0.062, 0.103, 0.059, skin)
      put(head, sway, Y, 0.04, 1, 1, 1, skin)
      put(ball, sway, Y + 0.073, 0.017, 0.086, 0.068, 0.11, hair)
      put(ball, sway, Y + 0.012, -0.014, 0.085, 0.104, 0.068, hair)
      if (i % 3 === 0)
        put(ball, sway, Y - 0.04, -0.046, 0.098, 0.168, 0.067, hair)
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
        const bend = Math.sqrt(Math.max(0.0009, 0.455 ** 2 - reach ** 2 / 4))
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
          0.46 * swing,
        )
        const sx = sway + side * 0.201,
          ez = -0.024 - 0.15 * Math.cos(a) * moving,
          wz = photo
            ? 0.34
            : jog
              ? 0.23 + ez
              : dog && side > 0
                ? 0.12
                : shop
                  ? 0.4
                  : 2 * ez + 0.106,
          wy = photo
            ? 1.5
            : jog
              ? 1.17 + 0.11 * Math.sin(a)
              : chat && side === 1
                ? 1.1 + 0.14 * Math.sin(t * 3 + i)
                : shop
                  ? 1.18 + 0.07 * Math.sin(t * 4)
                  : hip - 0.112 + 0.06 * Math.cos(a) ** 2
        if (photo && side === 1)
          put(block, 0, 1.51, 0.35, 0.36, 0.16, 0.05, 0x212535)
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
    const length = 2 * Math.hypot(dx, dz)
    path.speed = path.pace * (job === 'run' ? 2.14 : 1)
    path.heading = Math.atan2(dx, dz)
    path.length = length
    path.pause =
      job === 'run'
        ? 0.75
        : job === 'dog'
          ? 3.6 + (id % 3)
          : 1.4 + (id % 5) * 0.74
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
    const shift = random() * 19
    route(x, z - 1.17, 0, 0, 'vendor', 0.09, { offset: shift })
    route(x, z + 1.22, 0, 0, 'buy', 0.09, { offset: shift })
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
      const offset = random() * 6
      for (const sign of [-1, 1])
        route(cx, cz, 0, 0, 'play', 0.16, { sign, offset })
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
      if (random() < 0.55)
        for (const a of [-1, 1])
          route(cx + a * 0.75, z + 0.63, 0, 0, 'chat', 0.09, { sign: a })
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
      })
    for (let j = 0; j < 6; j++)
      route(side * 6.4, j * 52 - 129, 0, 17, 'dog', 0.025)
    for (let j = 0; j < 25; j++) {
      const row = 16 * (j - 12)
      if (j % 3 === 0) route(side * 18.5, row - 5.76, 0, 0, 'clerk', 0.055)
    }
  }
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
