// Deterministic, metre-scale scenery. All meshes share a small set of facade textures.
function addCity() {
  let state = 68374
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647
  function facade(glass) {
    const c = document.createElement('canvas')
    c.width = c.height = 512
    const g = c.getContext('2d')
    function rect(x, y, w, h, col) {
      g.fillStyle = col
      g.fillRect(x, y, w, h)
    }
    rect(0, 0, 512, 512, '#806f63')
    if (!glass) {
      for (let y = 0; y < 512; y += 4)
        for (let x = y % 8 ? -8 : 0; x < 512; x += 16) {
          const l = 55 + random() * 13
          rect(x, y, 15.5, 3.6, 'hsl(24,17%,' + l + '%)')
        }
    }
    for (let i = 0; i < (glass ? 8 : 4); i++)
      for (let j = 0; j < 4; j++) {
        let x = i * (glass ? 64 : 128),
          y = j * 128
        if (glass) {
          rect(x, y, 64, 128, '#2c4658')
          let l = 41 + random() * 14
          rect(x + 2, y + 4, 60, 97, 'hsl(202,27%,' + l + '%)')
          rect(x + 1, y + 1, 2, 127, '#abc6ce')
          rect(x + 1, y + 101, 62, 2, '#9db5bf')
          rect(x + 3, y + 105, 58, 20, '#4b6370')
          const pane = g.createLinearGradient(x + 3, y + 3, x + 32, y + 100)
          pane.addColorStop(0, '#c8e4ff3d')
          pane.addColorStop(0.48, '#c1e0f20a')
          pane.addColorStop(1, '#13233752')
          g.fillStyle = pane
          g.fillRect(x + 3, y + 4, 59, 96)
          for (let k = 0; k < 4; k++) rect(x + 4, y + 107 + 4 * k, 56, 1, '#203748')
          if (random() < 0.24) rect(x + 3, y + 4, 59, 94, '#cbdce238')
          if (random() < 0.18) rect(x + 7, y + 16, 47, 2, '#ffe7b2')
        } else {
          rect(x, y, 128, 7, '#d7ccba')
          rect(x, y + 7, 128, 4, '#6d6056')
          rect(x + 27, y + 22, 74, 91, '#544941')
          rect(x + 30, y + 25, 68, 87, '#e4dfcd')
          rect(x + 34, y + 29, 60, 79, random() < 0.16 ? '#f1c486' : '#394653')
          rect(x + 34, y + 29, 60, 9, '#1b222b57')
          rect(x + 34, y + 30, 60, random() * 48, '#c2bdac55')
          rect(x + 62, y + 29, 3, 80, '#c5bfae')
          rect(x + 32, y + 69, 63, 4, '#c5bfae')
          rect(x + 23, y + 111, 82, 6, '#e4d9c4')
          rect(x + 23, y + 117, 82, 4, '#514739')
          for (let k = 0; k < 9; k++) rect(x + 30 + 8 * k, y + 15, 7, 7, '#a78972')
          rect(x + 59, y + 11, 12, 13, '#d2bca0')
          rect(x + 29, y + 115, 70, 2, '#ead3b7')
        }
      }
    const texture = new T.CanvasTexture(c)
    texture.wrapS = texture.wrapT = T.RepeatWrapping
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = 4
    const mat = new T.MeshLambertMaterial({ map: texture })
    mat.customProgramCacheKey = () => (glass ? 'sl-glass' : 'sl-brick')
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec2 slFace;\n' +
        shader.vertexShader.replace(
          '#include <uv_vertex>',
          `
    #include <uv_vertex>
    float width=mix(instanceMatrix[0].x,instanceMatrix[2].z,abs(normal.x));
    vMapUv *= vec2(max(1.0,floor(width/14.+0.5)), floor(instanceMatrix[1].y/3.6+0.5)*.25);
    slFace=vec2(abs(normal.y),position.y+0.5);`,
        )
      shader.fragmentShader =
        'varying vec2 slFace;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
    vec3 panel=texture2D(map,vMapUv).rgb;
    panel *= mix(0.54,${glass ? '1.5' : '1.0'},sqrt(clamp(slFace.y,0.,1.)));
    diffuseColor.rgb *= mix(panel,vec3(.25,.255,.25),slFace.x);`,
        )
    }
    return mat
  }
  const materials = [facade(false), facade(true), new T.MeshLambertMaterial()]
  const batches = [[], [], []]
  function block(kind, x, y, z, w, h, d, color, solid = true) {
    batches[kind].push([x, y, z, w, h, d, color])
    if (solid) wall(x, y, z, w, h, d)
  }
  const masonry = [0xe1ab93, 0xc5ac9e, 0xdac5a8, 0xfff9ed, 0xf3d3bb, 0xbaa49c, 0xfdecd6]
  const steel = [0xb0ddf7, 0xf2ffff, 0xb9cedd, 0xc2f1ee]
  const choose = (colors) => colors[Math.floor(random() * colors.length)]
  const clusters = [
    [380, -62, 285, 245],
    [-780, -915, 196, 248],
    [1430, -695, 205, 260],
    [110, -820, 247, 164],
  ]
  function parcel(x, z, w, d) {
    let peak = 0
    for (let [cx, cz, top, radius] of clusters) {
      peak = Math.max(peak, top * (1 - Math.hypot(x - cx, z - cz) / radius))
    }
    const height =
      Math.round(
        (11 + random() * 15 + random() ** 9 * 29 + peak * (0.23 + random() * 0.85)) / 3.6,
      ) * 3.6
    const glass = height > 44 || random() < 0.13
    const tint = choose(glass ? steel : masonry)
    const steps = height > 85 ? 1 + Math.floor(random() * 4) : 1
    let base = 0
    for (let i = 0; i < steps; i++) {
      const level = i === steps - 1 ? height : Math.round((height * (i + 1)) / (steps * 3.6)) * 3.6
      block(glass ? 1 : 0, x, (base + level) / 2, z, w, level - base, d, tint)
      base = level
      if (i < steps - 1) {
        w *= 0.85
        d *= 0.88
      }
    }
    const roof = height > 50 ? 4 : 1.7
    block(
      2,
      x,
      height + roof / 2,
      z,
      w * (0.2 + random() * 0.44),
      roof,
      d * 0.41,
      choose([0x82796d, 0x66686a, 0x919590, 0x9e9688]),
    )
    // Keep the central roofscape varied without consuming more random
    // numbers, which would move every subsequent parcel and its traffic.
    if (Math.abs(x) < 760 && Math.abs(z + 220) < 570 && w > 14 && d > 15) {
      const style = Math.abs(Math.floor(x + z)) % 3
      if (style === 0 && !glass) {
        for (const side of [-1, 1]) {
          const u = x + side * w * 0.37
          block(2, u, height + 0.89, z + d * 0.33, 1.7, 1.96, 0.86, 0x906452)
          block(2, u, height + 1.94, z + d * 0.33, 1.99, 0.2, 1.02, 0xcab395, false)
        }
        block(2, x, height - 0.13, z, w + 0.39, 0.47, d + 0.39, 0xc9bfa8, false)
      } else if (style === 1) {
        for (const side of [-1, 1]) {
          const v = z + side * d * 0.32
          block(2, x, height + 0.42, v, w * 0.38, 0.83, 1.28, 0x858889)
          block(2, x, height + 0.85, v, w * 0.33, 0.08, 0.99, 0x444a50, false)
        }
      } else if (glass) {
        block(2, x, height + 0.19, z + d * 0.36, w * 0.62, 0.4, d * 0.19, 0x576e48)
      }
    }
    if (height > 120) {
      block(2, x, height + roof + 7, z, 0.5, 14, 0.5, 0x969690)
      block(2, x, height + roof + 14, z, 1, 1, 1, 0xee513c, false)
    }
  }
  function fillLot(x, z, w, depth) {
    const split = w * (0.38 + random() * 0.24)
    const cut = depth * (0.4 + random() * 0.2)
    block(2, x + w / 2, 0.04, z + depth / 2, w + 5, 0.08, depth + 5, 0x8e8e89, false)
    const park = random() < 0.045
    neighbourhoods.push({ x, z, w, d: depth, park })
    if (park) {
      block(2, x + w / 2, 0.11, z + depth / 2, w, 0.09, depth, 0x547143, false)
    } else {
      for (let [left, span] of [
        [x, split],
        [x + split, w - split],
      ]) {
        const width = span - 1 - random() * 5
        if (random() < 0.18) parcel(left + span / 2, z + depth / 2, width, depth - 6)
        else {
          parcel(left + span / 2, z + cut / 2, width, cut - 4)
          parcel(left + span / 2, z + (depth + cut) / 2, width, depth - cut - 4)
        }
      }
    }
  }
  // Unequal block widths, courts and terraces between the main roads.
  for (let [start, end] of [
    [-2400, -540],
    [-260, 2400],
  ]) {
    for (let z = start + 9; z < end - 35; ) {
      let depth = Math.min(59 + random() * 43, end - z - 9)
      for (let x = -2390; x < 2365; ) {
        let w = Math.min(52 + random() * 62, 2390 - x)
        if (x < 224 && x + w > 36 && z < -540 && z + depth > -610) {
          x = 225
          continue
        }
        if (x < 363 && x + w > 277 && z < -615 && z + depth > -707) {
          x = 364
          continue
        }
        if (x < 346 && x + w > 278 && z < -147 && z + depth > -213) {
          x = 347
          continue
        }
        if (x < 110 && x + w > (z < -27 ? -349 : -110) && z < 260 && z >= -260) {
          x = 117
          continue
        }
        for (const lot of cityLots(x, z, w, depth)) fillLot(...lot)
        x += w + 13 + random() * 10
      }
      const gap = 14 + random() * 12
      if ((z + depth > 320 || z + depth < -730) && z + depth + gap < end)
        avenues.push(z + depth + gap / 2)
      z += depth + gap
    }
  }
  for (const side of [-1, 1])
    for (let z = -170; z <= 220; z += 60) {
      if (side === -1 && z < 0) continue
      parcel(side * 60, z, 35, 46)
      parcel(side * 96, z, 28, 46)
    }
  for (const x of [-1850, -1100, -510, 550, 1980]) {
    block(2, x, -0.6, -400, 21, 1.2, 280, 0x616569)
    for (const a of [-10, 10]) block(2, x + a, 0.55, -400, 0.44, 1.1, 280, 0xb7bcbf)
  }
  // Sculpted glass towers. The faceted skins share one draw call.
  const vertices = [],
    colors = [],
    uv = [],
    indices = []
  function sculpt(x, z, radius, height, style) {
    const segments = style === 0 ? 8 : 24,
      levels = Math.ceil(height / 3.6)
    function radiusAt(t) {
      if (style === 0) return 0.06 + 0.94 * (1 - t)
      return Math.sqrt(Math.max(0.001, 1 - Math.pow((t - 0.39) / 0.61, 2)))
    }
    for (let level = 0; level < levels; level++) {
      const lo = level / levels,
        hi = (level + 1) / levels
      const r = radius * Math.max(radiusAt(lo), radiusAt(hi))
      wall(x, (height * (lo + hi)) / 2, z, 2 * r, height / levels, 2 * r)
      for (let i = 0; i < segments; i++) {
        const start = vertices.length / 3
        const light = 0.5 + 0.42 * lo
        for (const [a, b] of [
          [0, 0],
          [0, 1],
          [1, 1],
          [1, 0],
        ]) {
          const t = b ? hi : lo,
            angle = ((i + a) * Math.PI * 2) / segments + (style === 1 ? t * 1.6 : 0.2)
          const rad = radius * radiusAt(t)
          const rise = style === 0 && t > 0.82 ? Math.max(0, t - 0.82) * (i % 3) * 0.16 : 0
          vertices.push(x + Math.cos(angle) * rad, (t - rise) * height, z + Math.sin(angle) * rad)
          const tint =
            style === 1 && (i + Math.floor(level / 5)) % 6 < 2 ? 0.54 : i % 2 ? 0.91 : 1.06
          colors.push(light * tint * 0.81, light * tint * 1.15, light * tint * 1.42)
          uv.push((i + a) * (style === 0 ? 1.75 : 0.5), (level + b) / 4)
        }
        indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
      }
    }
  }
  sculpt(320, -660, 37, 310, 0)
  sculpt(312, -180, 28, 180, 1)
  const skin = new T.BufferGeometry()
  skin.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  skin.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  skin.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  skin.setIndex(indices)
  skin.computeVertexNormals()
  const landmark = new T.Mesh(
    skin,
    new T.MeshPhongMaterial({
      vertexColors: true,
      map: materials[1].map,
      specular: 0x99c2df,
      shininess: 28,
      side: T.DoubleSide,
    }),
  )
  landmark.castShadow = true
  world.add(landmark)
  for (const x of [53, 92]) parcel(x, -228, 32, 38)
  for (const x of [-75, -38]) parcel(x, -584, 30, 48)
  // A cheap peripheral skyline fills the terrain between the last city lots
  // and the horizon. These facades lie outside the 2.3 km flight limit, so
  // they need neither collision cells nor pedestrian simulation.
  for (let i = 0; i < 7; i++) {
    const radius = 2440 + i * 83
    for (let u = -radius + 42; u < radius; u += 84) {
      for (const s of [-1, 1]) {
        for (const [x, z] of [
          [s * radius, u],
          [u, s * radius],
        ]) {
          if (z > -584 && z < -216) continue
          const height = Math.round(4 + 7 * random() + 15 * random() ** 8) * 3.6
          const glass = height > 40
          block(
            glass ? 1 : 0,
            x,
            height / 2,
            z,
            46 + 28 * random(),
            height,
            44 + 27 * random(),
            choose(glass ? steel : masonry),
            false,
          )
        }
      }
    }
  }
  const cube = new T.BoxGeometry(),
    matrix = new T.Matrix4(),
    color = new T.Color()
  batches.forEach((items, type) => {
    const mesh = new T.InstancedMesh(cube, materials[type], items.length)
    items.forEach(([x, y, z, w, h, d, tint], i) => {
      mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z))
      mesh.setColorAt(i, color.setHex(tint))
    })
    mesh.receiveShadow = true
    mesh.castShadow = type !== 2
    mesh.name = ['Masonry terraces', 'Office towers', 'Rooftops and pavements'][type]
    world.add(mesh)
  })
}
