// Through roads follow the clear strips between the generated rows of buildings.
const avenues = []
function asphalt() {
  const surface = document.createElement('canvas')
  surface.width = surface.height = 512
  const g = surface.getContext('2d'),
    data = g.createImageData(512, 512)
  let state = 7312
  for (let i = 0; i < data.data.length; i += 4) {
    const tone = 75 + ((state = (state * 16807) % 2147483647) / 2147483647) * 29
    data.data[i] = tone
    data.data[i + 1] = tone + 3
    data.data[i + 2] = tone + 7
    data.data[i + 3] = 255
  }
  g.putImageData(data, 0, 0)
  const tex = new T.CanvasTexture(surface)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.colorSpace = T.SRGBColorSpace
  return tex
}
// Bake the geometry for each vehicle only once. A complete moving vehicle then
// costs one instance transform, including its tyres, glazing and lamps.
function addTraffic() {
  const palette = [
    0x193342, 0xbfc9d2, 0x774038, 0x344860, 0x31566a, 0xacada6, 0xe2ded6,
    0x253732, 0x631f23, 0x111b28,
  ]
  const metal = 0xabb1b3,
    black = 0x111419,
    glass = 0x344e62,
    red = 0xbd172c
  const cube = new T.BoxGeometry(),
    cylinder = new T.CylinderGeometry(1, 1, 1, 12)
  const matrix = new T.Matrix4(),
    q = new T.Quaternion(),
    point = new T.Vector3(),
    size = new T.Vector3(),
    rgb = new T.Color()
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  material.customProgramCacheKey = () => 'vehicle-coat-v2'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.trafficNight = night
    shader.vertexShader =
      'attribute vec2 finish; varying float lampStrength;\n' +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        `
    vColor.xyz = color * mix(vec3(1.),instanceColor,finish.x);
    lampStrength=finish.y;
  `,
      )
    shader.fragmentShader =
      'uniform float trafficNight; varying float lampStrength;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    outgoingLight += diffuseColor.rgb * lampStrength * (.4 + 1.7 * trafficNight);
    #include <opaque_fragment>`,
      )
  }
  const moving = []
  function model(kind, detailed, capacity) {
    const positions = [],
      colours = [],
      finish = [],
      indices = []
    function colour(c) {
      rgb.setHex(c === null ? 0xffffff : c)
    }
    function vertex(x, y, z, paint, glow) {
      positions.push(x, y, z)
      colours.push(rgb.r, rgb.g, rgb.b)
      finish.push(paint ? 1 : 0, glow)
    }
    function part(x, y, z, w, h, d, c, glow = 0, tyre = false) {
      const src = tyre ? cylinder : cube
      const a = src.attributes.position,
        index = src.index.array,
        offset = positions.length / 3
      colour(c)
      for (let i = 0; i < a.count; i++) {
        const ax = a.getX(i),
          ay = a.getY(i),
          az = a.getZ(i)
        vertex(
          x + (tyre ? -ay : ax) * w,
          y + (tyre ? ax : ay) * h,
          z + az * d,
          c === null,
          glow,
        )
      }
      for (const i of index) indices.push(offset + i)
    }
    // Eight-sided sections give the bonnet, roof and windscreens a tapered profile.
    function shell(c, ...rings) {
      colour(c)
      function outline([y, w, back, front, cut]) {
        return [
          [w, y, front - cut],
          [w - cut, y, front],
          [-w + cut, y, front],
          [-w, y, front - cut],
          [-w, y, back + cut],
          [-w + cut, y, back],
          [w - cut, y, back],
          [w, y, back + cut],
        ]
      }
      function polygon(points) {
        const i = positions.length / 3
        for (const [x, y, z] of points) vertex(x, y, z, c === null, 0)
        for (let j = 2; j < points.length; j++)
          indices.push(i, i + j - 1, i + j)
      }
      let prev = outline(rings[0])
      polygon(prev)
      for (const ring of rings.slice(1)) {
        const next = outline(ring)
        for (let i = 0; i < 8; i++) {
          const j = (i + 1) % 8
          polygon([prev[i], next[i], next[j], prev[j]])
        }
        prev = next
      }
      polygon(prev.reverse())
    }
    const bus = kind === 'bus',
      van = kind === 'van',
      cab = kind === 'taxi'
    const width = bus ? 1.24 : van ? 1 : 0.92,
      length = bus ? 5.57 : van ? 2.64 : 2.24
    const radius = bus ? 0.51 : van ? 0.38 : 0.334
    if (bus) {
      shell(
        red,
        [0.28, 1.17, -5.45, 5.45, 0.24],
        [0.48, 1.24, -5.57, 5.57, 0.31],
        [4.22, 1.24, -5.57, 5.57, 0.31],
        [4.37, 1.15, -5.49, 5.49, 0.34],
      )
      for (const y of [1.73, 3.52]) {
        shell(
          glass,
          [y - 0.58, 1.251, -5.59, 5.59, 0.33],
          [y + 0.57, 1.251, -5.59, 5.59, 0.33],
        )
        if (detailed)
          for (const a of [-1, 1]) {
            for (let i = -4; i <= 4; i++)
              part(a * 1.261, y, i * 1.15, 0.028, 1.16, 0.078, black)
            part(a * 1.265, y + 0.31, 0, 0.025, 0.04, 10.48, black)
            part(a * 0.42, y, 5.603, 0.055, 1.15, 0.03, black)
          }
      }
      part(0, 4.43, -1.9, 1.65, 0.15, 3.1, 0x686a6b)
      part(0, 2.615, 5.585, 1.92, 0.46, 0.044, black)
      if (detailed) {
        for (const a of [-1, 1]) {
          part(a * 1.25, 2.62, -0.51, 0.035, 0.465, 7.76, 0xd7d7cf, 0.12)
          part(a * 1.28, 2.08, 5.27, 0.13, 0.42, 0.18, black)
          for (let i = -5; i <= 5; i++)
            part(a * 1.279, 2.62, -0.52 + i * 0.59, 0.022, 0.09, 0.37, 0x2a465d)
        }
        for (const dz of [-1.14, 4.52])
          for (const k of [-0.32, 0.32]) {
            part(1.265, 1.4, dz + k, 0.055, 2.1, 0.615, black)
            part(1.296, 1.49, dz + k, 0.014, 1.79, 0.51, glass)
          }
        // Destination display digits.
        for (let i = 0; i < 2; i++) {
          const xc = i * 0.19 + 0.48
          for (const j of i ? [0, 1, 2, 3, 4, 5] : [0, 6, 5]) {
            const [x, y] = [
              [0, 0.155],
              [-0.076, 0.08],
              [0, 0],
              [-0.076, -0.08],
              [0, -0.155],
              [0.076, -0.08],
              [0.076, 0.08],
            ][j]
            part(
              xc + x,
              2.615 + y,
              5.62,
              x ? 0.026 : 0.145,
              x ? 0.136 : 0.026,
              0.024,
              0xffe2a4,
              1,
            )
          }
        }
        for (let i = 0; i < 12; i++)
          part(
            -0.78 + i * 0.084,
            2.6,
            5.62,
            0.056,
            0.11 + 0.05 * (i % 2),
            0.02,
            0xffeac1,
            0.86,
          )
      }
    } else if (van) {
      shell(
        null,
        [0.24, 0.89, -2.6, 2.58, 0.14],
        [0.57, 1, -2.64, 2.64, 0.16],
        [1.12, 1, -2.64, 2.58, 0.21],
      )
      shell(
        glass,
        [1.12, 0.987, -2.62, 2.21, 0.19],
        [2.06, 0.92, -2.57, 1.5, 0.18],
      )
      part(0, 1.68, -0.95, 1.99, 1.18, 3.37, null)
      part(0, 2.205, -0.53, 1.86, 0.21, 3.99, null)
      if (detailed) {
        part(0, 1.37, -2.647, 0.017, 1.65, 0.012, black)
        for (const a of [-1, 1])
          part(a * 0.998, 1.5, -1.07, 0.02, 0.34, 2.66, 0x41556d)
      }
    } else {
      const roof = cab ? 1.79 : 1.44
      shell(
        null,
        [0.23, 0.82, -2.11, 2.12, 0.17],
        [0.42, 0.925, -2.24, 2.24, 0.21],
        [0.77, 0.93, -2.23, 2.17, 0.19],
        [0.97, 0.868, -2.12, 1.39, 0.27],
      )
      shell(
        glass,
        [0.97, 0.866, cab ? -2.05 : -1.85, 1.41, 0.21],
        [roof - 0.07, 0.742, cab ? -1.88 : -1.14, cab ? 0.9 : 0.64, 0.185],
      )
      shell(
        null,
        [roof - 0.07, 0.75, cab ? -1.89 : -1.15, cab ? 0.9 : 0.65, 0.18],
        [roof, 0.67, cab ? -1.79 : -1.06, cab ? 0.83 : 0.56, 0.2],
      )
      if (cab) part(0, 1.889, 0.55, 0.51, 0.173, 0.235, 0xffad2b, 0.95)
      if (detailed) {
        for (const a of [-1, 1]) {
          part(0.81 * a, (roof + 0.92) / 2, -0.26, 0.156, roof - 1, 0.11, black)
          part(0.906 * a, 0.83, -0.25, 0.041, 0.11, 3.13, 0x727b7e)
          for (const k of [-0.94, 0.49])
            part(0.925 * a, 0.78, k, 0.034, 0.043, 0.197, metal)
        }
      }
    }
    part(0, 0.46, length + 0.005, 0.86, 0.25, 0.045, black)
    part(0, 0.72, -length - 0.024, 0.525, 0.129, 0.043, 0xf4c544, 0.14)
    part(0, 0.41, length + 0.038, 0.522, 0.123, 0.025, 0xe5e5d7, 0.13)
    for (const s of [-1, 1]) {
      part(
        s * (width - 0.294),
        0.655,
        length - 0.025,
        0.356,
        0.13,
        0.127,
        0xffefc5,
        1.15,
      )
      part(
        s * (width - 0.298),
        0.71,
        -length + 0.007,
        0.34,
        0.16,
        0.085,
        0xe81a20,
        1.12,
      )
      if (detailed && !bus) {
        part(s * (width + 0.066), 1.088, 1.06, 0.195, 0.132, 0.171, null)
        if (cab)
          for (let k = -3; k <= 3; k++)
            part(k * 0.087, 0.656, 2.245, 0.03, 0.328, 0.028, metal)
      }
      for (const sign of [-1, 1]) {
        const z = sign * (bus ? 3.38 : van ? 1.84 : 1.413)
        if (detailed) {
          part(
            s * (width - 0.061),
            radius,
            z,
            0.26,
            radius,
            radius,
            black,
            0,
            true,
          )
          part(
            s * (width + 0.076),
            radius,
            z,
            0.026,
            radius * 0.607,
            radius * 0.607,
            metal,
            0,
            true,
          )
          part(
            s * (width + 0.092),
            radius,
            z,
            0.015,
            radius * 0.337,
            radius * 0.337,
            0x4b515b,
            0,
            true,
          )
        } else
          part(
            s * (width - 0.061),
            radius,
            z,
            0.23,
            radius * 1.87,
            radius * 1.78,
            black,
          )
      }
    }
    const geo = new T.BufferGeometry()
    for (const [attr, items, dim] of [
      ['position', positions, 3],
      ['color', colours, 3],
      ['finish', finish, 2],
    ])
      geo.setAttribute(attr, new T.Float32BufferAttribute(items, dim))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const m = new T.InstancedMesh(geo, material, capacity)
    m.frustumCulled = false
    m.receiveShadow = true
    m.count = 0
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    m.setColorAt(0, rgb.setHex(0xffffff))
    m.instanceColor.setUsage(T.DynamicDrawUsage)
    m.name = 'Traffic ' + kind + (detailed ? ' close' : ' distant')
    moving.push(m)
    world.add(m)
    return m
  }
  const cars = model('car', true, 96),
    vans = model('van', true, 48),
    cabs = model('taxi', true, 56),
    buses = model('bus', true, 36)
  const distant = model('car', false, 368),
    redBuses = model('bus', false, 96)
  const axis = new T.Vector3(0, 1, 0)
  const lanes = avenues.map((z) => ({
    cross: true,
    centre: z,
    start: -2430,
    end: 2430,
  }))
  for (const x of bridges)
    lanes.push({
      cross: false,
      centre: x,
      start: -544,
      end: x === 0 ? 249 : -256,
    })
  const stripes = new T.InstancedMesh(
    cube,
    new T.MeshLambertMaterial({ color: 0xe9dfcd }),
    4000,
  )
  stripes.frustumCulled = false
  world.add(stripes)
  moving.push(stripes)
  function place(m, x, z, heading, id) {
    if (m.count >= m.instanceMatrix.count) return
    q.setFromAxisAngle(axis, heading)
    matrix.compose(point.set(x, 0.01, z), q, size.set(1, 1, 1))
    m.setMatrixAt(m.count, matrix)
    const c =
      m === cabs
        ? 0x171920
        : m === vans
          ? 0xe0ded8
          : palette[id % palette.length]
    m.setColorAt(m.count++, rgb.setHex(c))
  }
  return (t, p) => {
    for (const mesh of moving) mesh.count = 0
    lanes.forEach(({ cross, centre, start, end }, i) => {
      const along = cross ? p.x : p.z,
        side = cross ? p.z : p.x
      if (
        Math.abs(side - centre) > 300 ||
        along < start - 300 ||
        along > end + 300
      )
        return
      if (cross)
        for (let x = 7 * Math.floor((along - 300) / 7); x < along + 300; x += 7)
          stripes.setMatrixAt(
            stripes.count++,
            matrix.makeScale(3, 0.01, 0.12).setPosition(x, -0.012, centre),
          )
      const length = end - start,
        n = Math.floor(length / (cross ? 56 : 43))
      for (const dir of [-1, 1]) {
        const speed = 6.6 + ((i + dir + 5) % 5) * 0.69
        const phase = (t * speed + i * 83 + dir * 17 + length) % length
        for (let j = 0; j < n; j++) {
          const u =
            (phase + (j * length) / n + Math.sin(j * 13 + i) * 5 + length) %
            length
          const at = dir > 0 ? start + u : end - u
          const distance = Math.hypot(side - centre, at - along, p.y)
          if (distance > 300) continue
          const id = j + 3 * i + 4
          const bus = (!cross && centre === 0 && j % 5 === 1) || id % 19 === 0
          const m =
            distance > 105
              ? bus
                ? redBuses
                : distant
              : bus
                ? buses
                : id % 4 === 0
                  ? cabs
                  : id % 7 === 0
                    ? vans
                    : cars
          const lane = dir * (bus ? 2.8 : 1.91)
          place(
            m,
            cross ? at : centre + lane,
            cross ? centre - lane : at,
            cross ? (dir * Math.PI) / 2 : dir > 0 ? 0 : Math.PI,
            id,
          )
        }
      }
    })
    for (const mesh of moving)
      if (mesh.count) {
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
  }
}
