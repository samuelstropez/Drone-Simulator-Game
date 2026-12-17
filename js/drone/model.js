// Quadcopter in metres. Bake the small rigid fittings into a single hull.
function addDrone() {
  const drone = new T.Group(),
    gimbal = new T.Group()
  drone.add(gimbal)
  world.add(drone)
  const shell = 0x394554,
    carbon = 0x171d27,
    metal = 0x8794a3,
    black = 0x080e17,
    orange = 0xf56b1c
  const paint = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.32,
  })
  const unlit = new T.MeshBasicMaterial({ vertexColors: true })
  const body = [],
    bulbs = [],
    camParts = []
  function piece(target, g, c, x, y, z, rx = 0, ry = 0, rz = 0) {
    g.rotateX(rx)
    g.rotateY(ry)
    g.rotateZ(rz)
    g.translate(x, y, z)
    target.push([g.index ? g.toNonIndexed() : g, new T.Color(c)])
  }
  function box(target, c, x, y, z, w, h, d, rx, ry, rz) {
    piece(target, new T.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz)
  }
  function tube(target, c, x, y, z, r, h, rx = 0, rz = 0) {
    piece(target, new T.CylinderGeometry(r, r, h, 20), c, x, y, z, rx, 0, rz)
  }
  function bake(target, parent, material) {
    const pos = [],
      normal = [],
      colour = []
    for (const [g, c] of target) {
      pos.push(...g.attributes.position.array)
      normal.push(...g.attributes.normal.array)
      for (let n = 0; n < g.attributes.position.count; n++)
        colour.push(c.r, c.g, c.b)
      g.dispose()
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colour, 3))
    const m = new T.Mesh(geo, material)
    m.receiveShadow = true
    parent.add(m)
  }
  // Chamfered body panels, with varying sections from nose to battery hatch.
  function panel(c, rows) {
    const points = [],
      indices = []
    rows.forEach(([z, y, w, h], j) => {
      for (const [a, b] of [
        [1, -0.55],
        [1, 0.55],
        [0.7, 1],
        [-0.7, 1],
        [-1, 0.55],
        [-1, -0.55],
        [-0.7, -1],
        [0.7, -1],
      ])
        points.push(w * a, y + h * b, z)
      if (j)
        for (let k = 0; k < 8; k++) {
          const a = (j - 1) * 8 + k,
            b = (j - 1) * 8 + ((k + 1) % 8)
          indices.push(a, b, a + 8, b, b + 8, a + 8)
        }
    })
    for (let j = 1; j < 7; j++) {
      const f = 8 * (rows.length - 1)
      indices.push(0, j + 1, j, f, f + j, f + j + 1)
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    g.setIndex(indices)
    const flat = g.toNonIndexed()
    flat.computeVertexNormals()
    piece(body, flat, c, 0, 0, 0)
  }
  panel(carbon, [
    [-0.145, 0.005, 0.046, 0.022],
    [-0.1, 0, 0.065, 0.04],
    [0.065, 0, 0.059, 0.042],
    [0.14, 0.006, 0.043, 0.032],
  ])
  panel(shell, [
    [-0.15, 0.019, 0.042, 0.009],
    [-0.084, 0.034, 0.065, 0.017],
    [0.092, 0.036, 0.057, 0.016],
    [0.14, 0.028, 0.043, 0.011],
  ])
  panel(0x57606b, [
    [-0.043, 0.051, 0.038, 0.004],
    [0.08, 0.052, 0.04, 0.007],
    [0.117, 0.045, 0.036, 0.006],
  ])
  box(body, orange, 0, 0.055, -0.07, 0.069, 0.003, 0.009)
  box(body, black, 0, 0.009, 0.141, 0.068, 0.034, 0.007)
  for (let n = -1; n <= 1; n++)
    box(body, metal, 0, 0.006 + n * 0.008, 0.146, 0.059, 0.002, 0.003)
  for (let n = 0; n < 4; n++)
    box(bulbs, 0x65ffd5, (n - 1.5) * 0.012, 0.031, 0.142, 0.008, 0.004, 0.004)
  const rotors = [],
    discGeo = new T.RingGeometry(0.014, 0.117, 96, 1)
  // Concentric translucent tips and swept twin blades share one texture.
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')
  ctx.translate(128, 128)
  for (let i = 16; i <= 128; i++) {
    ctx.strokeStyle = i > 120 ? 'rgba(255,149,56,.46)' : 'rgba(14,22,32,.16)'
    ctx.beginPath()
    ctx.arc(0, 0, i, 0, Math.PI * 2)
    ctx.stroke()
  }
  for (let j = 0; j < 2; j++) {
    ctx.rotate(Math.PI)
    for (let i = 0; i < 18; i++) {
      ctx.rotate(0.027)
      ctx.fillStyle = 'rgba(12,17,22,' + (0.01 + 0.00017 * i * i) + ')'
      ctx.beginPath()
      ctx.moveTo(0, -8)
      ctx.lineTo(90, -12)
      ctx.lineTo(126, -5)
      ctx.lineTo(125, 4)
      ctx.lineTo(80, 8)
      ctx.lineTo(0, 8)
      ctx.fill()
    }
    ctx.rotate(-0.027 * 18)
  }
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  const blur = new T.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  for (const s of [-1, 1]) {
    for (const end of [-1, 1]) {
      const x = 0.203 * s,
        z = 0.161 * end,
        angle = -s * end * 0.627
      for (const [k, w, col] of [
        [0.5, 0.214, carbon],
        [0.5, 0.202, shell],
        [0.78, 0.018, orange],
        [0.9, 0.044, carbon],
      ]) {
        box(
          body,
          col,
          s * (0.034 + 0.169 * k),
          col === carbon ? 0.001 : 0.012,
          end * (0.039 + 0.122 * k),
          w,
          0.024,
          col === orange ? 0.036 : 0.033,
          0,
          angle,
        )
      }
      tube(body, carbon, x, 0.011, z, 0.031, 0.05)
      tube(body, metal, x, 0.034, z, 0.029, 0.009)
      tube(body, black, x, 0.047, z, 0.025, 0.018)
      tube(body, orange, x, 0.055, z, 0.0255, 0.004)
      tube(body, carbon, x, 0.066, z, 0.014, 0.019)
      tube(body, metal, x, 0.077, z, 0.007, 0.004)
      tube(bulbs, end === 1 ? 0xff4228 : 0x70ffe0, x, -0.009, z, 0.0315, 0.008)
      box(body, carbon, x, -0.047, z, 0.018, 0.074, 0.024, -end * 0.18)
      box(body, black, x, -0.085, z + end * 0.007, 0.022, 0.009, 0.041)
      const prop = new T.Mesh(discGeo, blur)
      prop.position.set(x, 0.066, z)
      prop.rotation.x = -Math.PI / 2
      drone.add(prop)
      rotors.push([prop, s * end])
    }
    box(
      body,
      orange,
      s * 0.057,
      0.026,
      0.088,
      0.006,
      0.013,
      0.042,
      0,
      -s * 0.15,
    )
    box(body, carbon, s * 0.036, -0.035, -0.114, 0.009, 0.065, 0.016)
    tube(body, metal, s * 0.034, -0.055, -0.115, 0.013, 0.014, 0, Math.PI / 2)
    for (let j = 0; j < 6; j++)
      box(
        body,
        black,
        s * 0.063,
        0.006,
        -0.035 + j * 0.012,
        0.005,
        0.021,
        0.006,
        0.32,
      )
  }
  gimbal.position.set(0, -0.055, -0.115)
  box(camParts, shell, 0, 0, 0, 0.059, 0.048, 0.046)
  tube(camParts, carbon, 0, 0, -0.025, 0.023, 0.022, Math.PI / 2)
  tube(camParts, metal, 0, 0, -0.037, 0.021, 0.004, Math.PI / 2)
  tube(camParts, black, 0, 0, -0.04, 0.018, 0.004, Math.PI / 2)
  tube(camParts, 0x27466e, 0, 0, -0.043, 0.012, 0.003, Math.PI / 2)
  bake(body, drone, paint)
  bake(bulbs, drone, unlit)
  bake(camParts, gimbal, paint)
  const update = function (t, p, v, yaw) {
    const forward = v.x * Math.sin(yaw) - v.z * Math.cos(yaw)
    const right = v.x * Math.cos(yaw) + v.z * Math.sin(yaw)
    drone.position.copy(p)
    drone.rotation.set(
      -Math.atan(forward * 0.025) + 0.009 * Math.sin(t * 3),
      -yaw,
      -Math.atan(right * 0.028) + 0.008 * Math.cos(t * 4),
      'YXZ',
    )
    gimbal.rotation.x = -0.1 - drone.rotation.x
    gimbal.rotation.z = -drone.rotation.z
    for (const [prop, dir] of rotors) prop.rotation.z = dir * t * 41
  }
  update.mesh = drone
  return update
}
