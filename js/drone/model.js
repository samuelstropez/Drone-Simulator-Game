// Quadcopter in metres. Bake the small rigid fittings into a single hull.
function addDrone() {
  const drone = new T.Group(),
    gimbal = new T.Group()
  drone.add(gimbal)
  world.add(drone)
  const shell = 0xcbd2d7,
    carbon = 0x263646,
    metal = 0xa1afbd,
    black = 0x080e17,
    stripe = 0xff6a18
  const paint = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.32,
  })
  // The hull and camera share one program. A per-vertex finish selects
  // carbon weave, satin paint, machined metal or the pilot's accent colour.
  const liveries = { signal: stripe, arctic: 0x48ddff, orchid: 0xd16aff }
  const accent = new T.Color(stripe)
  paint.customProgramCacheKey = () => 'skylark-hull'
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.accent = { value: accent }
    shader.vertexShader =
      `
      attribute float finish;
      varying float coating;
      varying vec3 localPart;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      coating = finish;
      localPart = position;
    `,
      )
    shader.fragmentShader =
      `
      uniform vec3 accent;
      varying float coating;
      varying vec3 localPart;
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        vec2 threads = vec2(localPart.x + localPart.y, localPart.z - localPart.y) * 1100.;
        float grain = sin(threads.x + threads.y) * cos(threads.x - threads.y);
        float weave = grain * (1. - smoothstep(1., 4., length(fwidth(threads))));
        if (coating > 2.5) diffuseColor.rgb = accent;
        else if (abs(coating - 1.) < .1) diffuseColor.rgb *= 1. + .28 * weave;
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        if (abs(coating - 1.) < .1) roughnessFactor += .12 * weave;
        if (abs(coating - 2.) < .1) roughnessFactor = .25;
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        #include <metalnessmap_fragment>
        if (abs(coating - 2.) < .1) metalnessFactor = .69;
        if (coating > 2.5) metalnessFactor = .11;
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
        // Soft sky reflection on edge facets without a cube-map capture.
        float edge = 1. - max(dot(normal, normalize(vViewPosition)), 0.);
        float above = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix).y;
        outgoingLight += vec3(.26,.34,.47) * (.04 + .42 * edge * edge) * smoothstep(-.35,.9,above);
        outgoingLight += diffuseColor.rgb * (coating > 2.5 ? .24 : .055);
        #include <opaque_fragment>
      `,
        )
  }
  const unlit = new T.MeshBasicMaterial({ vertexColors: true })
  const body = [],
    bulbs = [],
    camParts = []
  function piece(target, g, c, x, y, z, rx = 0, ry = 0, rz = 0) {
    g.rotateX(rx)
    g.rotateY(ry)
    g.rotateZ(rz)
    g.translate(x, y, z)
    const finish = c === carbon ? 1 : c === metal ? 2 : c === stripe ? 3 : 0
    target.push([g.index ? g.toNonIndexed() : g, new T.Color(c), finish])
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
      colour = [],
      finishes = []
    for (const [g, c, finish] of target) {
      pos.push(...g.attributes.position.array)
      normal.push(...g.attributes.normal.array)
      for (let n = 0; n < g.attributes.position.count; n++) {
        colour.push(c.r, c.g, c.b)
        finishes.push(finish)
      }
      g.dispose()
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colour, 3))
    if (material === paint)
      geo.setAttribute('finish', new T.Float32BufferAttribute(finishes, 1))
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
  panel(stripe, [
    [-0.043, 0.051, 0.038, 0.004],
    [0.08, 0.052, 0.04, 0.007],
    [0.117, 0.045, 0.036, 0.006],
  ])
  // Ribbed battery release, removable hatch and countersunk fasteners.
  box(body, stripe, 0, 0.055, -0.07, 0.069, 0.003, 0.009)
  box(body, stripe, 0, 0.028, 0.141, 0.083, 0.022, 0.005)
  box(body, black, 0, 0.031, 0.144, 0.054, 0.011, 0.004)
  box(body, carbon, 0, 0.059, 0.048, 0.048, 0.005, 0.031)
  for (let j = -1; j <= 1; j++)
    box(body, metal, 0, 0.062, 0.048 + j * 0.008, 0.038, 0.002, 0.003)
  for (const side of [-1, 1])
    for (const z of [-0.013, 0.072]) {
      tube(body, black, side * 0.025, 0.059, z, 0.0038, 0.003)
      box(body, metal, side * 0.025, 0.0606, z, 0.004, 0.001, 0.001, 0, 0.55)
    }
  box(body, black, 0, 0.009, 0.141, 0.068, 0.034, 0.007)
  for (let n = -1; n <= 1; n++)
    box(body, metal, 0, 0.006 + n * 0.008, 0.146, 0.059, 0.002, 0.003)
  for (let n = 0; n < 4; n++)
    box(bulbs, 0x65ffd5, (n - 1.5) * 0.012, 0.031, 0.147, 0.008, 0.005, 0.004)
  const rotors = [],
    discGeo = new T.RingGeometry(0.014, 0.117, 96, 1)
  // Concentric translucent tips and swept twin blades share one texture.
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')
  ctx.translate(128, 128)
  for (let i = 16; i <= 128; i++) {
    ctx.strokeStyle =
      i > 123
        ? 'rgba(218,238,255,.44)'
        : i > 117
          ? 'rgba(143,180,205,.32)'
          : 'rgba(36,45,60,.23)'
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
  // Individual phases and motor speeds, a single draw for all four discs.
  const propellers = new T.InstancedMesh(discGeo, blur, 4)
  propellers.instanceMatrix.setUsage(T.DynamicDrawUsage)
  propellers.frustumCulled = false
  drone.add(propellers)
  const hub = new T.Object3D()
  for (const s of [-1, 1]) {
    for (const end of [-1, 1]) {
      const x = 0.203 * s,
        z = 0.161 * end,
        angle = -s * end * 0.627
      for (const [k, w, col] of [
        [0.5, 0.214, carbon],
        [0.5, 0.202, shell],
        [0.73, 0.042, stripe],
        [0.9, 0.044, carbon],
      ]) {
        box(
          body,
          col,
          s * (0.034 + 0.169 * k),
          col === carbon ? 0.001 : 0.012,
          end * (0.039 + 0.122 * k),
          w,
          col === stripe ? 0.029 : 0.024,
          col === stripe ? 0.038 : 0.033,
          0,
          angle,
        )
      }
      tube(body, shell, x, 0.011, z, 0.032, 0.046)
      tube(body, stripe, x, 0.017, z, 0.0324, 0.012)
      // Exposed segments of the copper stator under the rotor bell.
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4
        box(
          body,
          0xae5b31,
          x + 0.025 * Math.cos(a),
          0.046,
          z + 0.025 * Math.sin(a),
          0.002,
          0.009,
          0.007,
          0,
          -a,
        )
      }
      tube(body, metal, x, 0.034, z, 0.029, 0.009)
      tube(body, black, x, 0.047, z, 0.025, 0.018)
      tube(body, stripe, x, 0.055, z, 0.0255, 0.004)
      tube(body, carbon, x, 0.066, z, 0.014, 0.019)
      tube(body, metal, x, 0.077, z, 0.007, 0.004)
      // A proud lens and reflector keep the running lights visible over the
      // lip of the lower motor casing when viewed from the chase camera.
      const nav = end === 1 ? 0xff4934 : 0x60ffe1
      tube(body, black, x, -0.006, z, 0.033, 0.019)
      tube(bulbs, nav, x, -0.006, z, 0.034, 0.011)
      box(
        bulbs,
        end === 1 ? 0xffaaa1 : 0xcbfff6,
        x,
        -0.006,
        z + end * 0.034,
        0.022,
        0.005,
        0.003,
      )
      box(body, carbon, x, -0.047, z, 0.018, 0.074, 0.024, -end * 0.18)
      box(body, black, x, -0.085, z + end * 0.007, 0.022, 0.009, 0.041)
      rotors.push({ s, end, x, z, phase: rotors.length * 1.12 })
    }
    box(
      body,
      stripe,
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
  const look = new T.Euler()
  const view = new T.Quaternion()
  let previousTime = 0
  function update(t, p, yaw, pitch, thrust) {
    accent.setHex(liveries[settings.livery] ?? stripe)
    const dt = T.MathUtils.clamp(t - previousTime, 0, 0.25)
    previousTime = t
    const forward = thrust.x * Math.sin(yaw) - thrust.z * Math.cos(yaw)
    const right = thrust.x * Math.cos(yaw) + thrust.z * Math.sin(yaw)
    drone.position.copy(p)
    drone.rotation.set(
      -Math.atan2(forward, thrust.y) + 0.006 * Math.sin(t * 3),
      -yaw,
      -Math.atan2(right, Math.hypot(thrust.y, forward)) +
        0.005 * Math.cos(t * 4) +
        0.0015 * Math.sin(t * 73),
      'YXZ',
    )
    // Counter-bank the gimbal in body coordinates, including steep climbs.
    view.setFromEuler(look.set(pitch, -yaw, 0, 'YXZ'))
    gimbal.quaternion.copy(drone.quaternion).invert().multiply(view)
    update.rpm = 5100 * Math.sqrt(thrust.length() / gravity)
    update.load = T.MathUtils.clamp((update.rpm - 3600) / 3700, 0, 1)
    for (let i = 0; i < rotors.length; i++) {
      const rotor = rotors[i]
      const { s, end, x, z } = rotor
      const differential = (forward * end - right * s) * 0.006
      const rpm = update.rpm * (1 + differential + 0.002 * Math.sin(t * 7 + i))
      rotor.phase =
        (rotor.phase + (dt * s * end * rpm * Math.PI) / 30) % (2 * Math.PI)
      hub.position.set(x, 0.066, z)
      hub.rotation.set(-Math.PI / 2, 0, rotor.phase)
      hub.updateMatrix()
      propellers.setMatrixAt(i, hub.matrix)
    }
    propellers.instanceMatrix.needsUpdate = true
  }
  update.mesh = drone
  update.gimbal = gimbal
  update.rpm = 5100
  update.load = 0.405
  return update
}
