// London terrace kit. All dimensions in metres, local X points into the shop.
function addShops() {
  const plain = new T.MeshLambertMaterial(),
    groups = new Map(),
    cube = new T.BoxGeometry()
  let seed = 94121
  const rnd = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  function texture(w, h, paint) {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    paint(canvas.getContext('2d'), w, h)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    return new T.MeshLambertMaterial({ map })
  }
  const stone = [0xd0b79d, 0xe3cfaa, 0xc4b49f, 0xb8a897, 0xd0c1af]
  const masonry = ['#945749', '#796958', '#c2ac93', '#844b36', '#b38564']
  const fronts = masonry.map((brick, n) =>
    texture(1024, 256, (c, w, h) => {
      c.fillStyle = '#ac9b8b'
      c.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 5)
        for (let x = y % 10 ? -8 : 0; x < w; x += 15) {
          c.fillStyle = brick
          c.fillRect(x, y, 14.6, 4.5)
          c.fillStyle = 'rgba(21,16,13,' + rnd() * 0.22 + ')'
          c.fillRect(x, y, 14.6, 4.5)
        }
      for (let k = 0; k < 5; k++) {
        const x = 64 + k * 200
        c.fillStyle = '#342c2677'
        c.fillRect(x - 16, 30, 154, 195)
        c.fillStyle = '#d7c5aa'
        c.fillRect(x - 15, 27, 150, 182)
        c.fillStyle = '#796e62'
        c.fillRect(x - 9, 35, 138, 180)
        const grad = c.createLinearGradient(0, 40, 0, 210)
        grad.addColorStop(0, '#8197a3')
        grad.addColorStop(0.4, '#4e6575')
        grad.addColorStop(1, '#172937')
        c.fillStyle = rnd() < 0.13 ? '#e6b574' : grad
        c.fillRect(x, 42, 120, 162)
        c.fillStyle = '#2639437d'
        for (let j = 0; j < 6; j++)
          c.fillRect(x + j * 20, 100 + rnd() * 54, 20, 54)
        c.fillStyle = '#e7dacc94'
        const blind = 6 + rnd() * 38
        c.fillRect(x, 42, 120, blind)
        c.fillStyle = '#eddecd'
        for (let j = 0; j <= 3; j++) c.fillRect(x + j * 40 - 1, 42, 3, 164)
        for (let j = 0; j <= 4; j++)
          c.fillRect(x, 42 + j * 40, 120, j === 2 ? 6 : 3)
        c.fillStyle = '#ece0cf'
        c.fillRect(x - 19, 20, 158, 10)
        c.fillRect(x - 22, 209, 164, 10)
        c.fillStyle = '#31251d66'
        c.fillRect(x - 22, 219, 164, 9)
        c.fillStyle = '#9b9489'
        c.fillRect(x - 10, 9, 140, 11)
      }
    }),
  )
  const brands = [
    ['HART & FINCH', 'BOOKSELLERS', 0x19413d],
    ['MONMOUTH', 'COFFEE HOUSE', 0x602b2d],
    ['BELL STREET', 'FLOWERS & GIFTS', 0x385e4a],
    ['THE GUILD', 'PUBLIC HOUSE', 0x202931],
    ['FINCHLEY', 'TAILORS', 0x23374b],
    ['LARK & RYE', 'BAKERY', 0x825438],
    ['WEST END', 'RECORDS', 0x293b44],
    ['THE ARCADE', 'ART & DESIGN', 0x542739],
  ]
  const signs = brands.map(([name, type, col]) =>
    texture(768, 96, (c, w, h) => {
      c.fillStyle = '#' + col.toString(16)
      c.fillRect(0, 0, w, h)
      c.strokeStyle = '#c5a365'
      c.lineWidth = 2
      c.strokeRect(5, 5, w - 10, h - 10)
      c.textAlign = 'center'
      c.fillStyle = '#fff1cd'
      c.font = 'bold 49px Georgia, serif'
      c.fillText(name.split('').join(' '), 384, 55)
      c.font = '16px Arial'
      c.fillText(type.split('').join(' '), 384, 79)
    }),
  )
  const shelves = texture(512, 256, (c, w, h) => {
    c.fillStyle = '#291912'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 5; i++) {
      for (let x = 4; x < 505;) {
        const bw = 5 + rnd() * 12,
          bh = 28 + rnd() * 18
        c.fillStyle = [
          '#934c31',
          '#d2aa67',
          '#b68c5d',
          '#2d4453',
          '#642a2b',
          '#446263',
          '#dbd0b7',
        ][Math.floor(rnd() * 7)]
        c.fillRect(x, i * 51 + 46 - bh, bw - 1, bh)
        c.fillStyle = '#ebd6a7'
        c.fillRect(x, i * 51 + 39, bw - 1, 2)
        x += bw
      }
      c.fillStyle = '#976b44'
      c.fillRect(0, i * 51 + 46, 512, 5)
    }
  })
  // One atlas for masonry, gold lettering and trade-specific displays. Insetting
  // each region keeps bilinear samples inside the painted canvas.
  const atlas = document.createElement('canvas')
  atlas.width = atlas.height = 2048
  const brush = atlas.getContext('2d'),
    regions = new Map()
  function pack(mat, x, y) {
    const c = mat.map.image
    brush.drawImage(c, x, y)
    regions.set(mat, [
      (x + 1) / 2048,
      1 - (y + c.height - 1) / 2048,
      (c.width - 2) / 2048,
      (c.height - 2) / 2048,
    ])
  }
  fronts.forEach((a, i) => pack(a, (i % 2) * 1024, Math.floor(i / 2) * 256))
  signs.forEach((a, i) => pack(a, (i % 2) * 768, 768 + Math.floor(i / 2) * 96))
  const displays = brands.map((_, id) => {
    const mat =
      id === 0
        ? shelves
        : texture(512, 256, (g, w, h) => {
            const gradient = g.createLinearGradient(0, 0, 0, h)
            gradient.addColorStop(0, '#261910')
            gradient.addColorStop(1, '#634334')
            g.fillStyle = gradient
            g.fillRect(0, 0, w, h)
            const palette = [
              '#a34b31',
              '#c38938',
              '#cbb180',
              '#23534f',
              '#753434',
              '#575e4c',
              '#455567',
            ]
            for (let j = 0; j < 3; j++) {
              const y = j * 84 + 77
              for (let m = 0; m < 12; m++) {
                const x = m * 42 + 23
                g.fillStyle = palette[(id * m + 3 * j) % 7]
                if (id === 1 || id === 3) {
                  g.fillRect(x - 9, y - 41, 18, 40)
                  g.fillRect(x - 4, y - 59, 8, 19)
                  g.fillStyle = '#ddbc7f'
                  g.fillRect(x - 5, y - 61, 10, 5)
                  g.fillStyle = '#ede0ba'
                  g.fillRect(x - 9, y - 33, 18, 17)
                  g.fillStyle = '#64372a'
                  g.fillRect(x - 5, y - 29, 10, 3)
                } else if (id === 5) {
                  g.fillStyle = '#d99e57'
                  g.beginPath()
                  g.ellipse(x, y - 14, 17, 13, 0, 0, 7)
                  g.fill()
                  g.fillStyle = '#fae0a2'
                  for (let k = -1; k <= 1; k++)
                    g.fillRect(x + k * 7, y - 23, 3, 11)
                } else if (id === 2) {
                  g.fillStyle = '#bf7450'
                  g.fillRect(x - 12, y - 24, 24, 24)
                  g.fillStyle = '#658048'
                  g.fillRect(x - 5, y - 43, 10, 19)
                  for (let k = -1; k <= 1; k++) {
                    g.fillStyle = ['#c96967', '#e997a1', '#f0d27d'][
                      (m + j + k + 3) % 3
                    ]
                    g.beginPath()
                    g.arc(x + k * 10, y - 40 - (1 - Math.abs(k)) * 11, 10, 0, 7)
                    g.fill()
                  }
                } else {
                  g.fillRect(x - 17, y - 44, 34, 43)
                  g.fillStyle = id === 6 ? '#16191b' : '#d9c29d'
                  g.beginPath()
                  g.arc(x, y - 25, 14, 0, 7)
                  g.fill()
                  g.fillStyle = '#c78269'
                  g.fillRect(x - 4, y - 29, 8, 8)
                }
              }
              g.fillStyle = '#bb885c'
              g.fillRect(0, y, 512, 7)
              g.fillStyle = '#20170f'
              g.fillRect(0, y + 7, 512, 5)
            }
          })
    pack(mat, (id % 4) * 512, 1152 + Math.floor(id / 4) * 256)
    return mat
  })
  const atlasMap = new T.CanvasTexture(atlas)
  atlasMap.colorSpace = T.SRGBColorSpace
  atlasMap.anisotropy = 8
  const printed = new T.MeshLambertMaterial({ map: atlasMap })
  printed.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute vec4 facadeRect;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        '#include <uv_vertex>\n vMapUv=facadeRect.xy+vMapUv*facadeRect.zw;',
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      if(vMapUv.y<0.625) {
        float letters=step(0.44,vMapUv.y);
        outgoingLight+=diffuseColor.rgb*vec3(1.,.75,.39)*mix(.26,.8,letters);
      }
      #include <opaque_fragment>`,
    )
  }
  const gold = 0xb89551,
    iron = 0x222a2d
  const oak = texture(512, 512, (g, w, h) => {
    g.fillStyle = '#5e3f2a'
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < 16; i++)
      for (let j = -1; j < 4; j++) {
        let x = j * 128 + ((i * 53) % 128),
          y = i * 32
        g.fillStyle = ['#bc9265', '#b1855f', '#b68a65', '#c69764'][
          (i + j + 4) % 4
        ]
        g.fillRect(x, y, 127, 31)
        g.fillStyle = '#5b3a2427'
        for (let n = 0; n < 9; n++)
          g.fillRect(
            x + ((n * i * 109) % 65),
            y + ((n * 71 + i) % 30),
            48 + n,
            1,
          )
      }
  })
  oak.map.wrapS = oak.map.wrapT = T.RepeatWrapping
  oak.map.repeat.set(4, 4)
  const strips = texture(256, 128, (g, w, h) => {
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? '#fff5db' : '#55453a'
      g.fillRect(i * 16, 0, 16, h)
    }
  })
  const lamps = new T.MeshBasicMaterial({ color: 0xffd790 })
  const glazing = new T.MeshPhongMaterial({
    color: 0x82aabd,
    opacity: 0.29,
    transparent: true,
    depthWrite: false,
    shininess: 55,
  })
  const light = new T.MeshBasicMaterial({ color: 0xffecc4 })
  const board = new T.PlaneGeometry()
  for (const side of [-1, 1])
    for (let i = -12; i <= 12; i++) {
      const z = i * 16,
        floors = 2 + Math.floor(rnd() * 4),
        roof = 4.6 + floors * 3.6
      const n = Math.floor(rnd() * 5),
        brand = (i + 12 + (side + 1) * 2) % 8,
        paint = brands[brand][2],
        trim = stone[n]
      function put(material, x, y, d, w, h, l, color, rot = 0, tilt = 0) {
        const region = regions.get(material)
        if (region) material = printed
        if (!groups.has(material)) groups.set(material, [])
        groups
          .get(material)
          .push([side * x, y, z + d, w, h, l, color, rot, tilt, region])
      }
      function box(x, y, d, w, h, l, color, solid = false, mat = plain) {
        put(mat, x, y, d, w, h, l, color)
        if (solid) wall(side * x, y, z + d, w, h, l)
      }
      function panel(x, y, d, width, height, dir, mat) {
        put(
          mat,
          x,
          y,
          d,
          width,
          height,
          0,
          0xffffff,
          (dir * side * Math.PI) / 2,
        )
      }
      box(18.5, (roof + 4.6) / 2, 0, 19, roof - 4.6, 15.99, trim, true)
      box(18.5, 4.38, 0, 19, 0.44, 15.99, 0xcebda8, true)
      box(18.5, roof + 0.16, 0, 19.46, 0.32, 16, trim, true)
      box(18.5, roof + 0.37, 0, 18.85, 0.12, 15.53, 0x474744)
      box(18.5, roof + 0.78, 0, 6, 0.72, 4, 0x646464, true)
      // Lead flashing, roof lantern and side parapets.
      for (const s of [-1, 1]) {
        box(18.5, roof + 0.66, s * 7.84, 19, 0.51, 0.3, trim)
        box(18.5, roof + 0.94, s * 7.84, 19, 0.08, 0.39, 0x847b70)
        box(18.5, roof + 0.67, s * 2.06, 6.03, 0.1, 0.09, iron)
      }
      for (let j = -2; j <= 2; j++)
        box(18.5 + j * 1.1, roof + 1.15, 0, 1, 0.06, 3.78, 0x374b57)
      for (const a of [-1, 1]) {
        box(18.5, 2.08, a * 7.88, 19, 4.16, 0.24, 0xbfaa8b, true)
        box(15, roof + 1, a * 7.25, 2, 1.4, 0.8, 0x846453, true)
        for (let j = -1; j <= 1; j++)
          box(15 + j * 0.6, roof + 1.98, a * 7.25, 0.36, 0.7, 0.36, 0xa76341)
        const x = a === -1 ? 9 : 28
        for (let f = 0; f < floors; f++) {
          panel(x + a * 0.02, 6.4 + f * 3.6, 0, 16, 3.6, a, fronts[n])
          box(x + a * 0.09, 4.65 + f * 3.6, 0, 0.22, 0.11, 16, trim)
          for (let m = -2; m <= 2; m++)
            box(x + a * 0.1, 5.19 + f * 3.6, m * 3.125, 0.27, 0.1, 2.43, trim)
        }
        box(x + a * 0.14, roof - 0.08, 0, 0.31, 0.15, 16, 0x51443a)
        box(x + a * 0.22, roof + 0.07, 0, 0.45, 0.14, 16, trim)
        box(x + a * 0.14, roof / 2, 7.76, 0.15, roof, 0.15, iron)
        for (let f = 0; f < floors; f++)
          box(x + a * 0.14, 5.4 + 3.6 * f, 7.76, 0.2, 0.11, 0.22, 0x626567)
        box(x + a * 0.12, 4.66, 0, 0.46, 0.19, 16, trim)
        box(x, 4.07, 0, 0.28, 1.06, 16, paint, true)
        panel(x + a * 0.18, 4.07, 0, 8, 1, a, signs[brand])
        for (const b of [-1, 1]) {
          // Decorative shopfront panelling, transom mouldings and brass edge trim.
          box(x + a * 0.14, 0.48, b * 5, 0.04, 0.034, 5.64, gold)
          box(x + a * 0.14, 0.12, b * 5, 0.04, 0.05, 5.64, iron)
          box(x + a * 0.149, 1.67, b * 2.12, 0.06, 3.28, 0.058, gold)
          box(
            x + a * 0.26,
            3.02,
            b * 2.36,
            0.18,
            0.46,
            0.16,
            0xffffff,
            false,
            lamps,
          )
          box(x + a * 0.25, 3.28, b * 2.36, 0.28, 0.09, 0.24, iron)
          box(x + a * 0.25, 2.76, b * 2.36, 0.24, 0.07, 0.24, iron)
          if ([1, 2, 3, 5].includes(brand)) {
            // Alternating fabric awnings leave the full 4 m centre open.
            put(
              strips,
              x + a * 0.69,
              3.13,
              b * 5,
              1.25,
              0.065,
              5.67,
              brand === 2 ? 0x92b280 : 0xfad5ac,
              0,
              -a * side * 0.37,
            )
            box(x + a * 1.28, 2.83, b * 5, 0.07, 0.21, 5.67, paint)
            box(x + a * 1.28, 2.72, b * 5, 0.08, 0.03, 5.67, gold)
          }
          wall(side * x, 1.78, z + b * 5, 0.22, 3.56, 6)
          box(x, 0.3, b * 5, 0.25, 0.6, 6, paint)
          box(x, 2, b * 5, 0.045, 2.98, 5.66, 0xffffff, false, glazing)
          box(x, 2.94, b * 5, 0.15, 0.08, 6, paint)
          for (let j = 0; j < 4; j++)
            box(
              x,
              1.75,
              b * (2.12 + j * 1.91),
              0.25,
              3.5,
              j === 0 ? 0.24 : 0.105,
              paint,
            )
          box(x + a * 0.15, 3.42, b * 5, 0.5, 0.17, 6, paint)
          box(x + a * 0.15, 3.32, b * 5, 0.5, 0.035, 6, 0xc69d58)
          box(x - a * 1.5, 0.47, b * 5, 1.6, 0.94, 4.4, 0x6c4831, true)
          for (let j = -2; j <= 2; j++) {
            const height = 0.2 + rnd() * 0.65
            const product = [0xb87552, 0x9b3528, 0x4a6353, 0xdec89e, 0x283344][
              j + 2
            ]
            const item = b * 5 + j * 0.76
            if (brand === 1 || brand === 3) {
              box(x - a * 1.5, 1.13, item, 0.23, 0.39, 0.23, product)
              box(x - a * 1.5, 1.41, item, 0.1, 0.18, 0.1, product)
              box(x - a * 1.5, 1.51, item, 0.12, 0.04, 0.12, gold)
              box(x - a * 1.5, 1.14, item, 0.24, 0.13, 0.24, 0xf6e5c9)
            } else if (brand === 2) {
              box(x - a * 1.5, 1.1, item, 0.36, 0.32, 0.34, 0xb97450)
              box(x - a * 1.5, 1.31, item, 0.24, 0.25, 0.28, 0x2c633f)
              box(
                x - a * 1.5,
                1.48,
                item,
                0.34,
                0.14,
                0.34,
                j % 2 ? 0xf1b392 : 0xf6e9a2,
              )
            } else {
              box(x - a * 1.5, 1.02, item, 0.6, 0.16, 0.51, 0x634838)
              box(
                x - a * 1.5,
                1.11 + height * 0.22,
                item,
                0.34,
                height * 0.44,
                0.44,
                product,
              )
              box(
                x - a * 1.5,
                1.12 + height * 0.44,
                item,
                0.35,
                0.025,
                0.46,
                0xffe8bc,
              )
            }
          }
        }
        box(18.5, 3.31, a * 7.73, 18.8, 1.65, 0.09, paint)
        box(18.5, 2.48, a * 7.1, 17.14, 0.11, 1.05, gold)
        box(18.5, 2.41, a * 6.72, 17, 0.035, 0.052, 0xffffff, false, lamps)
        box(18.5, 1.2, a * 7.2, 17, 2.4, 0.75, 0x533620, true)
        for (let j = -1; j <= 1; j++)
          put(
            displays[brand],
            18.5 + j * 5.55,
            1.22,
            a * 6.81,
            5.55,
            2.32,
            0,
            0xffffff,
            a === 1 ? Math.PI : 0,
          )
        box(18.5, 0.54, a * 4, 9, 1.08, 1.3, 0x674832, true)
        box(18.5, 1.13, a * 4, 9.2, 0.12, 1.45, 0xd8b68c)
        for (let j = -2; j <= 2; j++) {
          box(
            18.5 + j * 3.5,
            4.1,
            a * 3.5,
            1.7,
            0.06,
            0.23,
            0xffffff,
            false,
            light,
          )
          box(18.5 + j * 2, 1.27, a * 4, 1, 0.17, 0.7, paint)
          box(18.5 + j * 2, 1.38, a * 4, 0.78, 0.07, 0.48, gold)
          box(18.5 + j * 2, 3.76, a * 4, 0.03, 0.8, 0.03, iron)
          box(18.5 + j * 2, 3.36, a * 4, 0.57, 0.15, 0.57, paint)
          box(
            18.5 + j * 2,
            3.27,
            a * 4,
            0.51,
            0.06,
            0.51,
            0xffffff,
            false,
            lamps,
          )
        }
      }
      box(18.5, 0.025, 0, 19, 0.05, 15.8, 0xffffff, false, oak)
      for (const s of [-1, 1])
        box(18.5 + s * 8, 0.065, 0, 1.76, 0.02, 3.66, 0x473c32)
      box(18.5, 4.146, 0, 18.9, 0.02, 15.6, 0xf2ddba)
    }
  const transform = new T.Object3D(),
    color = new T.Color()
  for (const [material, list] of groups) {
    const mesh = new T.InstancedMesh(
      list[0][5] === 0 ? board : cube,
      material,
      list.length,
    )
    if (material === printed)
      board.setAttribute(
        'facadeRect',
        new T.InstancedBufferAttribute(
          new Float32Array(list.flatMap((entry) => entry[9])),
          4,
        ),
      )
    list.forEach(([x, y, z, w, h, l, col, rot, tilt], id) => {
      transform.position.set(x, y, z)
      transform.rotation.set(0, rot, tilt)
      transform.scale.set(w, h, l || 1)
      transform.updateMatrix()
      mesh.setMatrixAt(id, transform.matrix)
      mesh.setColorAt(id, color.set(col))
    })
    mesh.castShadow = material === plain
    mesh.receiveShadow = true
    world.add(mesh)
  }
}
