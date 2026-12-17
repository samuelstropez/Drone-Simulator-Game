// Riverside elevation, internal courtyards and skyline of the Palace of Westminster.
// The separate Elizabeth Tower sits on the east end of the terrace.
function addPalace() {
  const stone = 0xb39568,
    trim = 0xd6ba8e,
    dark = 0x756048,
    lead = 0x404747
  const cubes = [],
    arches = [],
    spires = [],
    roofs = []
  const solid = (x, y, z, w, h, d, c) => {
    cubes.push([x, y, z, w, h, d, c])
    wall(x, y, z, w, h, d)
  }
  function stonework(x, y, z, w, h, d, c = trim) {
    cubes.push([x, y, z, w, h, d, c])
  }
  function pinnacle(x, y, z, r, h) {
    stonework(x, y + h * 0.2, z, r * 0.9, h * 0.4, r * 0.9, stone)
    stonework(x, y + h * 0.4, z, r * 1.16, h * 0.05, r * 1.16)
    spires.push([x, y + h * 0.71, z, r, h * 0.6, r, trim])
  }
  // A single high-resolution repeat contains the pointed window tracery, trefoils and glass.
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 512
  const g = c.getContext('2d')
  g.fillStyle = '#bb986c'
  g.fillRect(0, 0, 256, 512)
  for (let i = 0; i < 512; i += 16) {
    g.fillStyle = '#967c56'
    g.fillRect(0, i, 256, 1)
    for (let j = i % 32 ? 0 : 34; j < 256; j += 68) g.fillRect(j, i, 1, 16)
  }
  function lancet(x, y, w, h, t, col) {
    g.beginPath()
    g.moveTo(x - w / 2, y)
    g.lineTo(x - w / 2, y - h + w * 0.65)
    g.quadraticCurveTo(x - w * 0.48, y - h + w * 0.25, x, y - h)
    g.quadraticCurveTo(
      x + w * 0.48,
      y - h + w * 0.25,
      x + w / 2,
      y - h + w * 0.65,
    )
    g.lineTo(x + w / 2, y)
    g.closePath()
    g.fillStyle = col
    g.fill()
    g.strokeStyle = '#dac093'
    g.lineWidth = t
    g.stroke()
  }
  lancet(128, 479, 213, 457, 11, '#4d4234')
  lancet(128, 469, 190, 426, 6, '#292b28')
  const glass = g.createLinearGradient(0, 170, 0, 477)
  glass.addColorStop(0, '#5d6f73')
  glass.addColorStop(0.7, '#302f2d')
  glass.addColorStop(1, '#515856')
  for (let i = 0; i < 4; i++) {
    const x = 59 + i * 46
    lancet(x, 466, 42, 299 + (i === 1 || i === 2 ? 25 : 0), 5, glass)
    g.fillStyle = '#ad9776'
    for (let k = 0; k < 8; k++) g.fillRect(x - 20, 219 + k * 33, 40, 2)
    g.fillRect(x, 205, 2, 261)
  }
  g.fillStyle = '#d2ad79'
  g.fillRect(32, 330, 190, 9)
  for (const [x, y, r] of [
    [128, 105, 32],
    [80, 143, 17],
    [176, 143, 17],
  ]) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.strokeStyle = '#c8af80'
    g.lineWidth = 6
    g.stroke()
    for (let k = 0; k < 4; k++) {
      g.beginPath()
      g.arc(
        x + 0.46 * r * Math.cos(k * 1.57),
        y + 0.46 * r * Math.sin(k * 1.57),
        r * 0.4,
        0,
        Math.PI * 2,
      )
      g.lineWidth = 3
      g.stroke()
    }
  }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  function wing(x, z, w, d, h, floors, pointed = true) {
    solid(x, h / 2, z, w, h, d, stone)
    for (const y of [1.3, 4.1, h - 0.8, h])
      stonework(x, y, z, w + 0.75, 0.44, d + 0.75, y === 1.3 ? dark : trim)
    for (let i = 1; i < floors; i++)
      stonework(x, 4 + ((h - 5) * i) / floors, z, w + 0.31, 0.35, d + 0.31)
    for (let s of [-1, 1])
      for (let lateral = 0; lateral < 2; lateral++) {
        const width = lateral ? d : w,
          count = Math.round(width / 3.65),
          span = width / count
        for (let k = 0; k <= count; k++) {
          const a = -width / 2 + k * span,
            bx = lateral ? x + s * (w / 2 + 0.14) : x + a,
            bz = lateral ? z + a : z + s * (d / 2 + 0.14)
          stonework(bx, h / 2, bz, 0.52, h + 0.5, 0.52)
          if (k % 3 === 0 || k === count) pinnacle(bx, h, bz, 0.85, 3.6)
          if (k === count) continue
          for (let j = 0; j < floors; j++) {
            const sh = (h - 5) / floors
            arches.push([
              lateral ? x + s * (w / 2 + 0.033) : bx + span / 2,
              4 + sh * (j + 0.5),
              lateral ? bz + span / 2 : z + s * (d / 2 + 0.033),
              span - 0.43,
              sh - 0.22,
              1,
              0xffffff,
              lateral ? (s * Math.PI) / 2 : s > 0 ? 0 : Math.PI,
            ])
          }
        }
      }
    if (pointed) {
      const rh = Math.min(7, Math.min(w, d) * 0.33)
      roofs.push([x, h + rh * 0.5, z, w - 0.6, rh, d - 0.6, lead])
      wall(x, h + rh * 0.33, z, w * 0.78, rh * 0.66, d * 0.78)
    }
  }
  // Wide paved river walk with a low parapet.
  solid(-191, 0.14, -250, 290, 0.28, 16, 0xb2a490)
  solid(-191, 0.75, -257.4, 290, 1.1, 0.48, stone)
  for (let x = -335; x < -47; x += 4.5)
    stonework(x, 1.05, -257.4, 0.7, 1.62, 0.74)
  for (let x = -302; x <= -78; x += 56) {
    wing(x, -230, 55.95, 24, 24.5, 3)
    wing(x, -168, 55.95, 20, 20.5, 3)
    wing(x, -198, 15, 40, 19.4, 2)
  }
  for (let x = -274; x <= -106; x += 56) {
    wing(x, -236, 14, 19, 31, 4)
    for (let a of [-1, 1]) {
      stonework(x + a * 6, 17, -245.75, 2, 34, 2, stone)
      pinnacle(x + a * 6, 34, -245.75, 2, 8)
    }
  }
  wing(-73, -195, 18, 46, 26, 3)
  // Victoria Tower and its flagpole.
  wing(-318, -173, 28, 28, 91, 8, false)
  for (let a of [-1, 1])
    for (let b of [-1, 1]) {
      const x = -318 + a * 13,
        z = -173 + b * 13
      solid(x, 46, z, 3.2, 92, 3.2, stone)
      pinnacle(x, 92, z, 3.4, 7)
    }
  for (let y of [66, 69, 85, 89, 91]) stonework(-318, y, -173, 30, 0.58, 30)
  stonework(-318, 102, -173, 0.28, 23, 0.28, lead)
  stonework(-314.8, 110, -173, 6.4, 3.1, 0.11, 0x274076)
  stonework(-314.8, 110, -173, 6.4, 0.86, 0.14, 0xf6ebdd)
  stonework(-314.8, 110, -173, 1, 3, 0.14, 0xf6ebdd)
  stonework(-314.8, 110, -173, 6.4, 0.47, 0.17, 0xa52728)
  stonework(-314.8, 110, -173, 0.56, 3, 0.17, 0xa52728)
  // Octagonal central lantern and tapered spire.
  wing(-190, -198, 19, 19, 39, 4, false)
  for (let i = 0; i < 8; i++) {
    const x = -190 + 7 * Math.sin((i * Math.PI) / 4),
      z = -198 + 7 * Math.cos((i * Math.PI) / 4)
    stonework(x, 47, z, 1.25, 16, 1.25)
    pinnacle(x, 55, z, 1.65, 8)
  }
  solid(-190, 46, -198, 10, 14, 10, dark)
  spires.push([-190, 71, -198, 11.6, 36, 11.6, stone])
  wall(-190, 64, -198, 9, 24, 9)
  wall(-190, 81, -198, 3, 10, 3)
  const temp = new T.Object3D(),
    col = new T.Color()
  function batch(data, geometry, texture = null) {
    const m = new T.InstancedMesh(
      geometry,
      new T.MeshLambertMaterial({ map: texture }),
      data.length,
    )
    data.forEach(([x, y, z, w, h, d, color, angle = 0], i) => {
      temp.position.set(x, y, z)
      temp.rotation.y = angle
      temp.scale.set(w, h, d)
      temp.updateMatrix()
      m.setMatrixAt(i, temp.matrix)
      m.setColorAt(i, col.set(color))
    })
    m.castShadow = !texture
    m.receiveShadow = true
    world.add(m)
  }
  batch(cubes, new T.BoxGeometry())
  batch(arches, new T.PlaneGeometry(), map)
  batch(spires, new T.ConeGeometry(0.68, 1, 8))
  batch(roofs, new T.CylinderGeometry(0.39, 0.707, 1, 4).rotateY(Math.PI / 4))
}
// Parliament Square inspired gardens, civic offices and Gothic abbey.
function addSquare() {
  let seed = 4731
  const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const blocks = [],
    trees = [],
    spires = [],
    discs = []
  const stone = 0xb8ae95,
    trim = 0xd7cbb2,
    roof = 0x48545b,
    glass = 0x31454f,
    iron = 0x233030
  const b = (x, y, z, w, h, d, c, rx = 0, ry = 0, rz = 0) =>
    blocks.push([x, y, z, w, h, d, c, rx, ry, rz])
  const cone = (x, y, z, r, h, c) =>
    spires.push([x, y, z, r, h, r, c, 0, Math.PI / 4, 0])
  const disc = (x, y, z, r, d, c) =>
    discs.push([x, y, z, r, d, r, c, Math.PI / 2, 0, 0])
  function mass(x, z, w, h, d, c = stone) {
    b(x, h / 2, z, w, h, d, c)
    wall(x, h / 2, z, w, h, d)
  }
  function batch(data, geo) {
    const m = new T.InstancedMesh(
        geo,
        new T.MeshLambertMaterial(),
        data.length,
      ),
      t = new T.Object3D()
    data.forEach(([x, y, z, w, h, d, c, a, l, r], i) => {
      t.position.set(x, y, z)
      t.scale.set(w, h, d)
      t.rotation.set(a, l, r)
      t.updateMatrix()
      m.setMatrixAt(i, t.matrix)
      m.setColorAt(i, new T.Color(c))
    })
    m.castShadow = m.receiveShadow = true
    world.add(m)
  }
  // West towers and buttresses
  b(-229, 0.045, -98, 145, 0.09, 82, 0xaca69b)
  mass(-231, -99, 114, 31, 17)
  for (const s of [-1, 1]) {
    b(-231, 34, -99 + s * 4.5, 114, 0.65, 11.1, roof, s * 0.61)
    mass(-232, -99 + s * 12, 112, 18, 8)
    const z = -99 + s * 12
    mass(-288, z, 15, 59, 15)
    for (let j = 0; j < 4; j++) {
      const x = -288 + (j % 2 ? 7 : -7),
        p = z + (j < 2 ? 7 : -7)
      b(x, 30, p, 1.9, 60, 1.9, trim)
      b(x, 61, p, 1.2, 6, 1.2, stone)
      cone(x, 65.8, p, 1.05, 4.4, trim)
    }
    for (const y of [2, 17, 30, 39, 55, 58.9]) b(-288, y, z, 16, 0.7, 16, trim)
    for (let i = -2; i <= 2; i++) {
      b(-288 + i * 2.3, 47, z + s * 7.53, 1.63, 12, 0.16, glass)
      b(-295.56, 47, z + i * 2.3, 0.17, 12, 1.62, glass)
      b(-280.45, 47, z + i * 2.3, 0.17, 12, 1.62, glass)
      for (const y of [9, 23, 34])
        b(-295.54, y, z + i * 2.3, 0.2, 6.3, 1.32, 0x837d70)
    }
    for (let i = 0; i < 17; i++) {
      const x = -277 + i * 6.1
      b(x, 11, -99 + s * 16.6, 1.35, 22, 2.2, trim)
      b(x, 22.4, -99 + s * 16.6, 0.85, 3, 0.85, stone)
      cone(x, 25.4, -99 + s * 16.6, 0.74, 3, trim)
      b(x, 21, -99 + s * 12.2, 1.05, 1.7, 10, trim, s * 0.68)
      for (const [y, u, height] of [
        [10, 16.1, 10],
        [24, 8.59, 8],
      ]) {
        const p = -99 + s * u
        for (let n = 0; n < 3; n++)
          b(x + 1.6 + n * 1.42, y, p, 1.19, height, 0.18, glass)
        for (const k of [-1, 1])
          b(
            x + 3 + k * 0.93,
            y + height / 2,
            p,
            2.88,
            0.43,
            0.3,
            trim,
            0,
            0,
            -k * 0.79,
          )
        b(x + 3, y - 1, p, 4.4, 0.22, 0.24, trim)
      }
    }
    b(-231, 31, -99 + s * 8.55, 114, 0.9, 0.7, trim)
    b(-232, 18, -99 + s * 16, 111, 0.64, 0.81, trim)
    // Transept tracery
    const end = -99 + s * 31
    mass(-218, -99 + s * 19, 23, 31, 24)
    for (const k of [-1, 1]) {
      b(-218 + 6 * k, 34, -99 + s * 19, 14, 0.7, 24, roof, 0, 0, -k * 0.5)
      b(-218 + 10 * k, 17, end, 2, 34, 2, trim)
      cone(-218 + 10 * k, 37, end, 1.35, 7, trim)
    }
    disc(-218, 22, end + s * 0.12, 7, 0.45, trim)
    disc(-218, 22, end + s * 0.39, 6.2, 0.21, glass)
    for (let k = 0; k < 10; k++) {
      b(
        -218,
        22,
        end + s * 0.57,
        0.17,
        12,
        0.12,
        trim,
        0,
        0,
        (k * Math.PI) / 10,
      )
      b(-227 + k * 2, 8, end + s * 0.08, 1.4, 10, 0.22, glass)
    }
    disc(-218, 22, end + s * 0.69, 1.6, 0.18, trim)
  }
  // Civic façades
  function office(x, z, w, d, h) {
    mass(x, z, w, h, d, 0xa89985)
    b(x, h, z, w + 1, 0.75, d + 1, trim)
    b(x, h + 1.45, z, w - 3, 2.5, d - 3, roof)
    for (const s of [-1, 1]) {
      for (let y = 3; y < h - 1; y += 4) {
        b(x, y - 1.4, z + (s * d) / 2, w, 0.38, 0.7, trim)
        b(x + (s * w) / 2, y - 1.4, z, 0.7, 0.38, d, trim)
        for (let i = -w / 2 + 2; i < w / 2; i += 3.5)
          b(x + i, y, z + (s * d) / 2, 1.85, 2.47, 0.2, glass)
        for (let i = -d / 2 + 2; i < d / 2; i += 3.5)
          b(x + (s * w) / 2, y, z + i, 0.2, 2.47, 1.85, glass)
      }
      for (let j = -3; j <= 3; j++)
        b(x + j * 2.8, 5, z + s * (d / 2 + 0.7), 0.76, 10, 0.94, trim)
      b(x, 10, z + s * (d / 2 + 0.7), 20, 0.88, 2.7, trim)
    }
  }
  office(-326, -89, 26, 83, 22)
  office(-266, -43, 73, 20, 21)
  office(-188, -43, 65, 20, 17)
  office(-99, -44, 89, 20, 21)
  // Lawn, promenades, perimeter trees and seating
  b(-99, 0.046, -101, 101, 0.094, 78, 0xc2b9a2)
  for (let i = 0; i < 22; i++)
    b(-141 + i * 4, 0.103, -101, 4, 0.032, 65, i % 2 ? 0x648142 : 0x688747)
  for (const s of [-1, 1]) {
    b(-99, 0.125, -101, 105, 0.036, 2.35, 0xc6b99e, 0, s * 0.628)
    for (let i = 0; i < 10; i++) {
      const x = -140 + i * 9,
        z = -101 + s * 35
      if (i % 3 !== 1) tree(x, z)
      else {
        b(x, 0.63, z, 2.4, 1.12, 1.3, stone)
        b(x, 1.25, z, 2.6, 0.2, 1.5, trim)
        b(x, 2.22, z, 1.03, 2, 0.86, 0x495b50)
        trees.push([x, 3.44, z, 0.35, 0.45, 0.35, 0x495b50, 0, 0, 0])
        wall(x, 1.8, z, 2.4, 3.6, 1.3)
      }
      const bx = -99 + s * 46,
        bz = -131 + i * 6.6
      if (i % 2) tree(bx, bz)
      else {
        b(bx, 0.62, bz, 0.65, 0.13, 2.42, 0x744e34)
        b(bx + s * 0.31, 0.95, bz, 0.1, 0.66, 2.42, 0x765338)
        for (const k of [-1, 1])
          b(bx, 0.36, bz + k * 0.86, 0.6, 0.49, 0.09, iron)
      }
    }
  }
  function tree(x, z) {
    b(x, 2.8, z, 0.56, 5.6, 0.56, 0x594434)
    wall(x, 2.8, z, 0.56, 5.6, 0.56)
    for (let j = 0; j < 15; j++) {
      const a = j * 2.4,
        r = rng() * 2.9,
        l = 1.45 + rng() * 1.55
      trees.push([
        x + r * Math.sin(a),
        7.8 + rng() * 3.1 - r * 0.83,
        z + r * Math.cos(a),
        l,
        l * 1.22,
        l,
        [0x627733, 0x455e2c, 0x708e3f, 0x4c743a][j % 4],
        r,
        a,
        0,
      ])
    }
  }
  batch(blocks, new T.BoxGeometry())
  batch(trees, new T.IcosahedronGeometry(1, 0))
  batch(spires, new T.ConeGeometry(1, 1, 4))
  batch(discs, new T.CylinderGeometry(1, 1, 1, 36))
}
// Twin Gothic towers and suspension spans, centred on the east crossing.
function addTowerBridge() {
  const X = 1190,
    Z = -400,
    stone = 0xbcb2a0,
    cap = 0xd5cbbb,
    blue = 0x4587aa,
    deep = 0x295b7d,
    white = 0xe2e4da,
    roof = 0x405263,
    glass = 0x253b46
  const obj = new T.Object3D(),
    up = new T.Vector3(0, 1, 0),
    batches = [[], [], [], []]
  function part(k, x, y, z, w, h, d, c, q) {
    obj.position.set(X + x, y, Z + z)
    obj.scale.set(w, h, d)
    obj.quaternion.identity()
    if (q) obj.quaternion.copy(q)
    obj.updateMatrix()
    batches[k].push([obj.matrix.clone(), new T.Color(c)])
  }
  function box(x, y, z, w, h, d, c, solid = false, k = 0) {
    part(k, x, y, z, w, h, d, c)
    if (solid) wall(X + x, y, Z + z, w, h, d)
  }
  function beam(x, y, z, u, v, w, size, color) {
    const axis = new T.Vector3(u - x, v - y, w - z)
    part(
      0,
      (x + u) / 2,
      (y + v) / 2,
      (z + w) / 2,
      size,
      axis.length(),
      size,
      color,
      new T.Quaternion().setFromUnitVectors(up, axis.normalize()),
    )
  }
  box(0, -0.59, 0, 19, 1.18, 280, 0x484e54, true)
  for (let z = -138; z < 140; z += 4) box(0, 0.015, z, 0.13, 0.03, 1.8, white)
  for (const s of [-1, 1]) {
    box(s * 7.5, 0.08, 0, 4, 0.16, 280, 0x9a9890)
    for (let x of [5, 5.2]) box(s * x, 0.013, 0, 0.09, 0.03, 280, 0xd7ad57)
    box(s * 9.43, 0.7, 0, 0.23, 1.4, 280, blue, true)
    box(s * 9.43, 1.45, 0, 0.3, 0.1, 280, white)
    box(s * 9.61, -0.42, 0, 0.2, 0.81, 280, deep)
    for (let z = -140; z <= 140; z += 2)
      box(s * 9.6, 0.81, z, 0.18, 1.34, 0.19, white)
    for (let z = -130; z < 140; z += 20) {
      box(s * 8.96, 2.46, z, 0.16, 4.92, 0.16, deep, true)
      box(s * 8.96, 4.67, z, 0.15, 0.13, 1.66, deep)
      for (let d of [-0.7, 0, 0.7]) {
        const y = d ? 5.04 : 5.55
        part(2, s * 8.96, y, z + d, 0.237, 0.37, 0.237, 0xffe7b5)
        box(s * 8.96, y + 0.36, z + d, 0.47, 0.12, 0.47, deep)
      }
    }
    // Two box trusses connect the towers above the rising roadway.
    const a = 6.9 * s
    box(a, 35, 0, 3.4, 3, 67, 0x466571, true)
    for (let y of [33.12, 36.78]) box(a, y, 0, 3.96, 0.6, 68, blue)
    for (let b of [-1, 1]) {
      const x = a + b * 1.8
      for (let j = -32; j < 32; j += 4) {
        beam(x, 33.42, j, x, 36.57, j + 4, 0.22, white)
        beam(x, 36.57, j, x, 33.42, j + 4, 0.22, white)
        box(x, 35, j, 0.24, 3.44, 0.29, blue)
      }
      box(x, 34.97, 0, 0.24, 0.13, 66, white)
    }
    for (const end of [-1, 1]) {
      const height = (t) => 3.4 + 35 * (1 - t) ** 2
      for (let i = 0; i < 44; i++) {
        const z = end * (45 + 2 * i),
          y = height(i / 44),
          h = height((i + 1) / 44),
          u = z + 2 * end
        for (let offset of [0, 1.45]) {
          beam(8.1 * s, y + offset, z, 8.1 * s, h + offset, u, 0.62, blue)
          beam(
            8.1 * s,
            y + offset + 0.34,
            z,
            8.1 * s,
            h + offset + 0.34,
            u,
            0.11,
            white,
          )
        }
        beam(8.1 * s, y, z, 8.1 * s, h + 1.45, u, 0.25, white)
        wall(
          X + 8.1 * s,
          (y + h) / 2 + 0.72,
          Z + (u + z) / 2,
          0.7,
          2.1 + Math.abs(y - h),
          2,
        )
        if (i % 2 === 0) box(8.1 * s, y / 2, z, 0.18, y, 0.18, deep, true)
      }
      box(8.1 * s, 2.8, end * 133, 2.3, 5.6, 3.4, stone, true, 3)
      box(8.1 * s, 5.65, end * 133, 2.7, 0.44, 3.8, cap)
    }
  }
  for (const end of [-1, 1]) {
    const z = 40 * end
    box(0, -3.75, z, 30, 7.2, 17, stone, true, 3)
    for (const s of [-1, 1]) {
      part(1, s * 15, -3.75, z, 8.5, 7.2, 8.5, stone)
      box(s * 9.3, 24, z, 6.4, 48, 15, stone, true, 3)
    }
    box(0, 30.9, z, 12.2, 34.2, 14.9, stone, true, 3)
    // Segmented arch and projecting limestone surround.
    for (let i = -12; i < 12; i++) {
      const x = (i + 0.5) * 0.51,
        y = 7.6 + Math.sqrt(Math.max(0, 37.21 - x * x))
      box(x, (y + 14) / 2, z, 0.52, 14 - y, 15, stone, true)
    }
    for (const side of [-1, 1]) {
      const f = z + side * 7.65
      for (let i = 0; i < 24; i++) {
        const angle = (Math.PI * (i + 0.5)) / 24
        part(
          0,
          6.52 * Math.cos(angle),
          7.6 + 6.52 * Math.sin(angle),
          f,
          0.82,
          0.83,
          0.53,
          cap,
          new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), angle),
        )
      }
      for (const x of [-6.53, 6.53]) box(x, 3.8, f, 0.85, 7.6, 0.56, cap)
      for (const y of [18, 24, 30, 39, 44]) {
        for (let x = -7.5; x <= 7.5; x += 2.5) {
          box(x, y, f, 1.41, 3.03, 0.24, cap)
          box(x, y, f + side * 0.14, 1.04, 2.68, 0.12, glass)
          box(x, y, f + side * 0.23, 0.12, 2.7, 0.12, stone)
          box(x, y + 0.4, f + side * 0.24, 1.1, 0.1, 0.13, stone)
        }
      }
      for (const s of [-1, 1]) {
        const x = s * 10.8,
          q = z + side * 6.3
        box(x, 25, q, 4.4, 50, 4.4, stone, true, 3)
        for (let h of [2, 14, 32, 40, 47, 50])
          box(x, h, q, 4.94, 0.56, 4.94, cap)
        for (let h = 5; h < 49; h += 5) {
          box(x, h, q + side * 2.23, 0.57, 1.95, 0.2, glass)
          box(x + s * 2.23, h, q, 0.2, 1.95, 0.57, glass)
        }
        for (let i = 0; i < 12; i++) {
          const w = 4.88 - 0.38 * i
          box(x, 50.6 + i * 0.79, q, w, 0.83, w, roof, i % 2 === 0)
        }
        box(x, 60.72, q, 0.11, 3.1, 0.11, 0xab833b)
        part(2, x, 62.32, q, 0.23, 0.32, 0.23, 0xe4b554)
      }
    }
    for (let h of [15, 21, 27, 32, 37, 41.5, 46, 48])
      box(0, h, z, 25.8, 0.39, 15.8, cap)
    for (let i = 0; i < 20; i++) {
      const w = 20 - 0.78 * i,
        d = 14.3 - 0.67 * i
      box(0, 48.5 + i * 0.57, z, w, 0.6, d, roof, i % 2 === 0)
    }
    box(0, 61.3, z, 0.16, 6.4, 0.16, white)
    box(1.28, 63.44, z, 2.56, 1.6, 0.06, white)
    box(1.29, 63.44, z, 2.56, 0.31, 0.08, 0xbb3233)
    box(1.29, 63.44, z, 0.31, 1.6, 0.08, 0xbb3233)
  }
  const masonry = document.createElement('canvas')
  masonry.width = masonry.height = 512
  const g = masonry.getContext('2d')
  g.fillStyle = '#b9b5ae'
  g.fillRect(0, 0, 512, 512)
  for (let j = 0; j < 32; j++)
    for (let i = -1; i < 16; i++) {
      const c = 224 + Math.floor(Math.sin(i * 3.215 + j * 7.3) * 15)
      g.fillStyle = 'rgb(' + c + ',' + c + ',' + (c - 2) + ')'
      g.fillRect(i * 32 + (j % 2) * 16, j * 16, 31.3, 15.35)
    }
  const map = new T.CanvasTexture(masonry)
  map.colorSpace = T.SRGBColorSpace
  const geometry = [
    new T.BoxGeometry(),
    new T.CylinderGeometry(1, 1, 1, 24),
    new T.SphereGeometry(1, 10, 8),
    new T.BoxGeometry(),
  ]
  batches.forEach((list, k) => {
    const m = new T.InstancedMesh(
      geometry[k],
      new T.MeshStandardMaterial({
        map: k === 3 ? map : null,
        roughness: 0.76,
      }),
      list.length,
    )
    list.forEach(([matrix, color], i) => {
      m.setMatrixAt(i, matrix)
      m.setColorAt(i, color)
    })
    m.name = 'Tower Bridge'
    m.castShadow = m.receiveShadow = true
    world.add(m)
  })
}
