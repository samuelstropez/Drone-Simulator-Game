// Compressed, hand-positioned London sites in the existing metre grid. The
// reserve rectangles also keep procedural pavements and their routes outside.
// Extents are [west, east, minZ, maxZ]. None intersect the east-west avenues.
const districtSites = {
  docks: [1510, 1900, -249, 124],
  cathedral: [580, 779, -249, -116],
  bankside: [567, 790, -717, -551],
  fortress: [925, 1160, -249, -59],
  trafalgar: [-332, -146, 45, 226],
  palace: [-899, -674, 15, 207],
  battersea: [-1630, -1370, -718, -551],
}
const millenniumX = 683

// Clip a generated block against each site, preserving the buildable strips.
// Keep a gap for raised kerbs on the cut sides.
function cityLots(x, z, w, d) {
  let lots = [[x, z, w, d]]
  for (const [left, right, back, front] of Object.values(districtSites)) {
    if (x + w < left - 6 || x > right + 6 || z + d < back - 6 || z > front + 6) continue
    const remainder = []
    function strip(a, b, width, depth) {
      if (width >= 32 && depth >= 34) remainder.push([a, b, width, depth])
    }
    for (const [a, b, width, depth] of lots) {
      const i = a + width,
        j = b + depth
      if (i < left - 6 || a > right + 6 || j < back - 6 || b > front + 6) {
        remainder.push([a, b, width, depth])
        continue
      }
      strip(a, b, left - 6 - a, depth)
      strip(right + 6, b, i - right - 6, depth)
      const u = Math.max(a, left - 6)
      const span = Math.min(i, right + 6) - u
      strip(u, b, span, back - 6 - b)
      strip(u, front + 6, span, j - front - 6)
    }
    lots = remainder
  }
  return lots
}

function addDistricts() {
  const limestone = 0xd7cbb4,
    ivory = 0xefe6d5,
    shadow = 0x95897c,
    lead = 0x556067,
    bronze = 0x485954,
    gold = 0xd69c49,
    granite = 0x888687,
    windowPane = 0x354351,
    grass = 0x607543,
    brick = 0x965b46,
    steel = 0xc9d4d8,
    coal = 0x2b353e,
    sides = [-1, 1],
    tau = Math.PI * 2
  const batches = new Map()
  const cube = new T.BoxGeometry()
  const shapes = {
    block: cube,
    glass: cube,
    light: cube,
    column: new T.CylinderGeometry(1, 1, 1, 12),
    dome: new T.SphereGeometry(1, 32, 12, 0, tau, 0, Math.PI / 2),
    pyramid: new T.ConeGeometry(Math.SQRT2 / 2, 1, 4, 1, false, Math.PI / 4),
    cap: new T.ConeGeometry(1, 1, 12),
    foliage: new T.IcosahedronGeometry(1, 0),
  }
  const object = new T.Object3D()
  function put(type, x, y, z, w, h, d, color, rotation = 0) {
    object.position.set(x, y, z)
    object.scale.set(w, h, d)
    if (rotation.isQuaternion) object.quaternion.copy(rotation)
    else object.rotation.set(0, rotation, 0)
    object.updateMatrix()
    if (!batches.has(type)) batches.set(type, [])
    batches.get(type).push([object.matrix.clone(), color])
  }
  function slab(x, y, z, w, h, d, c = limestone, rotation) {
    put('block', x, y, z, w, h, d, c, rotation)
  }
  function solid(x, y, z, w, h, d, color, type = 'block') {
    put(type, x, y, z, w, h, d, color)
    wall(x, y, z, w, h, d)
  }
  function cylinder(x, y, z, r, h, color, solid = false) {
    put('column', x, y, z, r, h, r, color)
    if (solid) wall(x, y, z, r * 1.86, h, r * 1.86)
  }
  const up = new T.Vector3(0, 1, 0),
    axis = new T.Vector3(),
    rotation = new T.Quaternion()
  function beam(x, y, z, tx, ty, tz, width, color) {
    axis.set(tx - x, ty - y, tz - z)
    const h = axis.length()
    rotation.setFromUnitVectors(up, axis.normalize())
    slab((x + tx) / 2, (y + ty) / 2, (z + tz) / 2, width, h, width, color, rotation)
  }
  function tree(x, z, size = 1) {
    cylinder(x, 2.4 * size, z, 0.23 * size, 4.8 * size, 0x534533, true)
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + x + z
      put(
        'foliage',
        x + size * 1.7 * Math.cos(a),
        (6.3 - 0.45 * i) * size,
        z + size * 1.7 * Math.sin(a),
        2.6 * size,
        3.1 * size,
        2.5 * size,
        [0x57733c, 0x5d7940, 0x375f36, 0x64833b, 0x406837, 0x6f853d][i],
        a,
      )
    }
  }
  function flag(x, y, z) {
    cylinder(x, y + 4.6, z, 0.076, 9.2, granite, true)
    slab(x + 2.2, y + 7.9, z, 4.4, 2.3, 0.05, 0x243c62)
    for (const s of sides) {
      beam(x, y + 7.9 + s, z, x + 4.4, y + 7.9 - s, z, 0.24, ivory)
      beam(x, y + 7.9 + s, z, x + 4.4, y + 7.9 - s, z, 0.13, 0xcd3643)
    }
    for (const [weight, thickness, c] of [
      [0.69, 0.27, ivory],
      [0.42, 0.31, 0xcd3643],
    ]) {
      slab(x + 2.2, y + 7.9, z, 4.4, weight, thickness, c)
      slab(x + 2.2, y + 7.9, z, weight, 2.3, thickness, c)
    }
  }
  function lantern(x, y, z, radius) {
    cylinder(x, y + 1, z, radius, 2, ivory, true)
    cylinder(x, y + 3, z, radius * 0.76, 3.4, windowPane, true)
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8
      cylinder(
        x + Math.cos(a) * radius * 0.8,
        y + 3,
        z + Math.sin(a) * radius * 0.8,
        0.26,
        3.8,
        limestone,
      )
    }
    cylinder(x, y + 4.8, z, radius, 0.57, ivory)
    put('dome', x, y + 5, z, radius * 0.94, radius, radius * 0.94, lead)
    cylinder(x, y + 7.1, z, 0.17, 4.9, gold, true)
    slab(x, y + 8.7, z, 2.1, 0.27, 0.27, gold)
  }
  function portico(x, z, span, h, count) {
    for (let i = 0; i < count; i++) {
      const u = x + (i / (count - 1) - 0.5) * (span - 2)
      cylinder(u, h / 2, z, 0.78, h, ivory, true)
      for (const y of [1.2, h - 0.65]) cylinder(u, y, z, 1.06, 0.97, limestone)
    }
    solid(x, h + 0.7, z, span + 3, 1.55, 8, ivory)
    put('pyramid', x, h + 4, z, span + 3, 5.4, 12, limestone)
    wall(x, h + 2.7, z, span * 0.7, 3.3, 6.2)
    for (let i = 0; i < 5; i++) {
      const d = 9 - i
      solid(x, 0.13 + 0.26 * i, z, span + d, 0.26, d * 1.5, limestone)
    }
  }
  for (const [west, east, back, front] of Object.values(districtSites))
    slab((west + east) / 2, 0.032, (back + front) / 2, east - west, 0.096, front - back, 0xbab6ab)

  // Finish the terrace ends against the actual shop roof heights. The
  // structural walls already provide collision, so these are shallow reveals.
  for (const side of sides) {
    const x = side * 18.5
    for (const end of sides) {
      const z = end * 200
      const wallFace = footprints.find(
        ([left, right, base, , back, front]) =>
          x > left &&
          x < right &&
          z - 8 * end > back &&
          z - 8 * end < front &&
          Math.abs(base - 4.6) < 0.01 &&
          Math.abs(right - left - 19) < 0.01,
      )
      if (!wallFace) continue
      const top = wallFace[3]
      for (let y = 6.4; y < top; y += 3.6) {
        for (let j = -2; j <= 2; j++) {
          const u = x + 3.5 * j
          slab(u, y, z, 1.97, 2.73, 0.15, ivory)
          slab(u, y, z, 1.66, 2.38, 0.19, windowPane)
          slab(u, y + 0.42, z, 1.69, 0.08, 0.22, ivory)
          slab(u, y, z, 0.08, 2.4, 0.23, ivory)
          slab(u, y - 1.28, z, 2.2, 0.18, 0.47, ivory)
        }
      }
      for (const y of [4.51, top]) slab(x, y, z, 19.37, 0.38, 0.53, ivory)
      for (let j = -2; j <= 2; j++) {
        const u = x + 3.5 * j
        slab(u, 2, z, 2.84, 3.93, 0.13, lead)
        slab(u, 2.06, z, 2.48, 2.8, 0.19, windowPane)
        slab(u, 2.6, z, 2.48, 0.08, 0.22, steel)
        slab(u, 2.1, z, 0.1, 2.8, 0.24, steel)
      }
    }
  }

  // Kiosk glazing and cast iron frame share the masonry instance batch.
  function phoneBox(x, z) {
    const red = 0xb82520
    solid(x, 1.27, z, 0.96, 2.52, 0.96, red)
    slab(x, 2.52, z, 1.06, 0.11, 1.06, red)
    put('dome', x, 2.56, z, 0.53, 0.14, 0.53, red)
    for (const s of sides) {
      slab(x, 1.17, z + 0.48 * s, 0.77, 1.79, 0.06, windowPane)
      slab(x + 0.48 * s, 1.17, z, 0.06, 1.79, 0.77, windowPane)
      for (let j = 0; j < 7; j++) {
        slab(x, 0.49 + j * 0.225, z + 0.51 * s, 0.83, 0.033, 0.024, red)
        slab(x + 0.51 * s, 0.49 + j * 0.225, z, 0.024, 0.033, 0.83, red)
      }
      for (const a of sides) {
        slab(x + 0.26 * a, 1.17, z + 0.511 * s, 0.045, 1.82, 0.028, red)
        slab(x + 0.511 * s, 1.17, z + 0.26 * a, 0.028, 1.82, 0.045, red)
      }
      put('light', x, 2.28, z + 0.483 * s, 0.81, 0.16, 0.021, ivory)
      put('light', x + 0.483 * s, 2.28, z, 0.021, 0.16, 0.81, ivory)
    }
  }
  for (const z of [-202.2, -203.6]) phoneBox(-11, z)
  phoneBox(11, 202)

  // Bridge landing: inset lawns on both sides of the carriageway, a footway
  // to the palace and open sight lines from the Westminster course checkpoint.
  for (const s of sides) {
    slab(18.8 * s, 0.023, -227, 19.6, 0.066, 54, 0xb9b09f)
    slab(30 * s, 0.026, -189, 4, 0.066, 22, 0xb9b09f)
    slab(46.2 * s, 0.021, -227, 20.6, 0.066, 54, 0xb7afa4)
    slab(31.8 * s, 0.019, -251, 8, 0.065, 8, 0xb9b09f)
    for (let i = -244; i <= -202; i += 6) slab(32.3 * s, -0.011, i, 0.11, 0.008, 2.7, ivory)
    for (const z of [-215, -238]) {
      const u = 18.9 * s
      slab(u, 0.12, z, 14.1, 0.19, 18, limestone)
      slab(u, 0.22, z, 13.4, 0.09, 17.2, 0x738647)
      for (const edge of sides) {
        slab(u + edge * 6.38, 0.54, z, 0.58, 0.7, 16.9, 0x405828)
        slab(u, 0.54, z + edge * 8.21, 12.4, 0.71, 0.56, 0x496131)
        tree(u + edge * 3.9, z - edge * 4.1, 1.31)
        const v = z + edge * 5.2
        cylinder(27.1 * s, 0.64, v, 0.18, 1.14, coal, true)
        cylinder(27.1 * s, 1, v, 0.188, 0.1, gold)
      }
      cylinder(u, 0.28, z, 2.9, 0.11, 0x716348)
      for (let j = 0; j < 12; j++) {
        const a = (j * tau) / 12
        put(
          'foliage',
          u + Math.cos(a) * 2.1,
          0.54,
          z + Math.sin(a) * 2.1,
          0.73,
          0.37,
          0.79,
          j % 2 ? 0xd48553 : 0xb7352b,
          a,
        )
      }
    }
    for (const z of [-211, -227, -243]) tree(39.2 * s, z, 1.28)
  }
  slab(-48, 0.022, -176, 24, 0.065, 48, limestone)
  slab(-49, 0.092, -179, 17, 0.094, 37, grass)
  for (const v of [-191, -181, -171]) tree(-45, v, 1.38)
  // Beyond the approach gardens the adjacent office blocks meet the promenade.
  slab(83, 0.024, -227, 55, 0.068, 54, 0xbab3a5)
  for (const x of [55, 72, 85, 101]) tree(x, -250, 0.98)

  // One Canada Square, stepped commercial towers and a dockside rail canopy.
  // Heights include the 30 m pyramid on the 235 m centrepiece.
  function tower(x, z, w, d, h, color, pyramid = false) {
    const roof = pyramid ? h - 30 : h - 6
    solid(x, roof / 2, z, w, roof, d, color, 'glass')
    solid(x, 4, z, w + 6, 8, d + 6, 0xc5cbcb, 'glass')
    for (const s of sides) {
      for (const u of [-0.48, -0.24, 0, 0.24, 0.48]) {
        slab(x + w * u, roof / 2, z + (s * d) / 2, 0.66, roof, 0.83, steel)
        slab(x + (s * w) / 2, roof / 2, z + d * u, 0.83, roof, 0.66, steel)
      }
      for (const t of sides)
        slab(
          x + s * (w / 2 - 0.8),
          roof / 2,
          z + t * (d / 2 - 0.8),
          2.1,
          roof,
          2.1,
          pyramid ? steel : lead,
        )
    }
    for (let y = roof; y > 8; y -= 36) {
      slab(x, y - 1.2, z, w + 1, 2, d + 1, lead)
      slab(x, y - 0.2, z, w + 1.2, 0.45, d + 1.2, steel)
    }
    if (pyramid) {
      put('pyramid', x, roof + 15, z, w, 30, d, 0xc0d3da)
      for (let i = 0; i < 10; i++) {
        const fraction = 1 - i / 10
        wall(x, roof + 1.5 + 3 * i, z, w * fraction, 3, d * fraction)
      }
      for (const s of sides)
        for (let j = -4; j <= 4; j++) {
          beam(x + (w * j) / 8, roof, z + (d * s) / 2, x, h, z, 0.25, lead)
          beam(x + (w * s) / 2, roof, z + (d * j) / 8, x, h, z, 0.25, lead)
        }
      put('light', x, h + 0.2, z, 1, 1.4, 1, 0xff482a)
    } else {
      solid(x, roof + 3, z, w * 0.78, 6, d * 0.82, granite)
      for (const s of sides) put('light', x + s * (w / 2 - 0.4), roof, z, 0.48, 0.48, d, 0xdff9ff)
    }
  }
  tower(1700, -105, 51, 51, 235, 0xe1ebeb, true)
  tower(1608, -65, 53, 53, 200, 0xbbd7ea)
  tower(1799, -61, 53, 53, 200, 0xa9ced5)
  tower(1871, 50, 41, 48, 158, 0x96c2c0)
  tower(1549, 61, 48, 51, 142, 0xc8deed)
  tower(1709, 62, 71, 40, 99, 0xd1d5e1)
  tower(1548, -120, 38, 56, 76, 0xccddee)
  tower(1850, -124, 48, 44, 75, 0xe1edff)
  // Quayside stone, low planting and the access roads serving the towers.
  slab(1705, 0.123, -230, 390, 0.087, 9, grass)
  slab(1705, 0.123, -151, 390, 0.087, 9, grass)
  for (const x of [1654, 1753]) {
    slab(x, 0.111, -14, 9.2, 0.068, 272, 0x56595c)
    for (const s of sides) slab(x + 4.53 * s, 0.11, -14, 0.22, 0.13, 272, limestone)
    for (let z = -146; z < 122; z += 7) slab(x, 0.153, z, 0.14, 0.016, 2.1, ivory)
  }
  for (const z of [-34, 31, 102]) {
    // Keep the road clear of the trading floors on the north side.
    const a = z !== 102 ? 1654 : 1510
    const b = z !== 102 ? 1753 : 1900
    slab((a + b) / 2, 0.12, z, b - a, 0.08, 10.4, 0x515457)
    for (let x = a + 4; x < b; x += 7) slab(x, 0.17, z, 2.1, 0.016, 0.14, ivory)
  }
  for (let x = 1521; x < 1896; x += 13) {
    const z = -219
    cylinder(x, 2.47, z, 0.105, 4.78, lead, true)
    put('light', x, 4.9, z, 0.42, 0.68, 0.42, 0xffe5a4)
    if (x % 2) {
      solid(x, 0.51, z + 3, 3.06, 0.38, 0.86, 0x66523c)
      slab(x, 0.75, z + 3.4, 3.1, 0.73, 0.14, 0x775e42)
    }
  }
  // Raised glass barrel vault with a repetitive steel diagrid.
  solid(1700, 4.5, -185, 221, 9, 30, 0x85acb4, 'glass')
  for (let j = 0; j < 10; j++) {
    const a = (j * Math.PI) / 10,
      b = a + Math.PI / 10
    const y = 9 + Math.sin(a) * 12,
      v = 9 + Math.sin(b) * 12
    const z = -185 + Math.cos(a) * 15,
      u = -185 + Math.cos(b) * 15
    const tilt = new T.Quaternion().setFromAxisAngle(
      new T.Vector3(1, 0, 0),
      -Math.atan2(v - y, u - z),
    )
    put(
      'block',
      1700,
      (y + v) / 2,
      (z + u) / 2,
      221,
      0.38,
      Math.hypot(v - y, u - z),
      0x507787,
      tilt,
    )
    wall(1700, (y + v) / 2, (z + u) / 2, 221, Math.abs(v - y) + 0.3, Math.abs(u - z) + 0.3)
    for (let x = 1590; x < 1810; x += 11) {
      beam(x, y, z, x + 11, v, u, 0.51, ivory)
      beam(x, v, u, x + 11, y, z, 0.51, ivory)
    }
  }
  for (let x = 1526; x < 1900; x += 19) {
    tree(x, -228, 0.76)
    if (x > 1570 && x < 1820 && Math.abs(x - 1654) > 6 && Math.abs(x - 1753) > 6)
      tree(x, -150, 0.92)
  }
  for (let x = 1567; x < 1850; x += 17) {
    if (Math.abs(x - 1654) < 6 || Math.abs(x - 1753) < 6) continue
    tree(x, -17)
    tree(x, 21)
  }
  for (const [x, w] of [
    [1586, 119],
    [1703, 83],
    [1820, 117],
  ])
    slab(x, 0.09, 2, w, 0.022, 27, grass)
  for (const x of [1550, 1850]) {
    slab(x, 0.152, -187, 62, 0.1, 42, 0x396771)
    for (const s of sides) solid(x, 0.32, -187 + 21 * s, 62, 0.55, 0.4, granite)
  }

  // St Paul's: western steps, twin campaniles, cruciform plan and
  // concentric galleries under a lead dome. The cross reaches 111 metres.
  function cathedral(x, z) {
    solid(x - 4, 14, z, 137, 28, 42, limestone)
    solid(x, 14, z, 45, 28, 84, limestone)
    for (const s of sides) {
      for (let i = -6; i <= 5; i++) {
        if (Math.abs(i) < 3) continue
        const u = x + 10 * i
        for (const y of [8, 20]) {
          slab(u, y, z + s * 21, 5.2, 9, 0.6, shadow)
          slab(u, y, z + s * 21, 4.4, 8.1, 0.76, windowPane)
          slab(u, y, z + s * 21, 0.39, 8.3, 0.81, ivory)
          slab(u, y + 0.8, z + s * 21, 4.6, 0.35, 0.86, ivory)
        }
        for (const a of sides) cylinder(u + a * 3.9, 13.6, z + s * 21, 0.79, 27, ivory)
        cylinder(u, 30, z + s * 20, 1.1, 3.7, ivory)
      }
      for (let i = -3; i <= 3; i++) {
        cylinder(x + 5.4 * i, 14, z + s * 42, 1.1, 27.9, ivory, true)
        slab(x + 5.4 * i, 14, z + s * 42, 2.1, 2, 3.2, limestone)
        slab(x + 5.4 * i, 27, z + s * 42, 2.7, 2, 3.2, limestone)
      }
      cylinder(x, 1.3, z + s * 40, 10, 2.6, ivory, true)
      cylinder(x, 1, z + s * 40, 11, 1.8, limestone, true)
      cylinder(x, 0.39, z + s * 40, 12, 0.78, shadow, true)
      const cx = x - 71,
        cz = z + s * 20
      solid(cx, 16.5, cz, 15, 33, 14, limestone)
      for (const y of [11, 24]) {
        slab(cx, y, cz + s * 7.01, 5, 7, 0.38, lead)
        slab(cx - 7.51, y, cz, 0.38, 7, 5, lead)
      }
      for (const y of [17, 32]) slab(cx, y, cz, 16, 1.4, 15, ivory)
      cylinder(cx, 37, cz, 5.9, 9, shadow, true)
      for (let i = 0; i < 8; i++)
        cylinder(
          cx + 5.95 * Math.cos((i * tau) / 8),
          37.4,
          cz + 5.95 * Math.sin((i * tau) / 8),
          0.79,
          10,
          ivory,
        )
      cylinder(cx, 42, cz, 7, 1.8, ivory)
      put('dome', cx, 42, cz, 6.8, 6.3, 6.8, lead)
      wall(cx, 45, cz, 10.5, 6, 10.5)
      lantern(cx, 47, cz, 2.7)
      put('cap', cx, 56, cz, 2.8, 8.3, 2.8, lead)
      cylinder(cx, 57.6, cz, 0.18, 8.2, gold, true)
    }
    // The upper and lower colonnades of the west front.
    for (let i = -3; i <= 3; i++) {
      const cz = z + i * 3.7
      cylinder(x - 77, 15.7, cz, 0.93, 27, ivory, true)
      cylinder(x - 77, 15, cz, 1.29, 1.8, shadow)
      cylinder(x - 77, 28.5, cz, 1.29, 1.2, limestone)
      if (Math.abs(i) % 2 === 0) slab(x - 72.1, 6, cz, 0.3, 10, 3, coal)
    }
    solid(x - 75, 14.5, z, 8.4, 1.4, 27, ivory)
    solid(x - 75, 29, z, 8.9, 1.7, 27, ivory)
    put('pyramid', x - 75, 32.7, z, 11, 6.5, 27, limestone)
    for (let i = 0; i < 8; i++) {
      const w = 12 - i
      solid(x - 75 - w / 2, 0.14 + i * 0.28, z, w, 0.28, 25, ivory)
    }
    for (const y of [2, 14, 27]) {
      slab(x - 4, y, z, 138, 1.25, 43.9, ivory)
      slab(x, y, z, 46, 1.25, 87, ivory)
    }
    solid(x - 4, 29, z, 135, 2, 38, lead)
    solid(x, 29, z, 39, 2, 80, lead)
    solid(x - 4, 31.5, z, 130, 3.1, 19, lead)
    cylinder(x, 37, z, 25.3, 11, limestone, true)
    cylinder(x, 43, z, 26.2, 2.1, ivory)
    cylinder(x, 50, z, 22.2, 13.1, shadow, true)
    for (let i = 0; i < 32; i++) {
      const a = (tau * i) / 32,
        u = Math.sin(a),
        v = Math.cos(a)
      cylinder(x + u * 24, 50.4, z + v * 24, 0.83, 13.4, ivory, true)
      slab(x + u * 22, 49.3, z + v * 22, 2.4, 8.3, 0.79, windowPane, a)
      cylinder(x + u * 24, 56.2, z + v * 24, 1.14, 1.4, limestone)
    }
    cylinder(x, 57.9, z, 26, 2.8, ivory, true)
    cylinder(x, 60, z, 23, 2, shadow)
    cylinder(x, 65, z, 20.6, 11.8, limestone, true)
    for (let i = 0; i < 24; i++) {
      const a = (tau * i) / 24
      slab(x + Math.sin(a) * 20.4, 65.5, z + Math.cos(a) * 20.4, 2.7, 5.1, 1.1, windowPane, a)
    }
    cylinder(x, 70, z, 21.9, 2, ivory)
    put('dome', x, 70, z, 20.5, 27, 20.5, 0x62767d)
    // Approximating the curved roof with short bands avoids a solid cube in
    // the flight path between the dome and the outer galleries.
    for (let j = 0; j < 10; j++) {
      const a = (tau * j) / 40,
        b = (tau * (j + 1)) / 40
      const r = Math.cos(a) * 20.5,
        s = Math.cos(b) * 20.5
      const y = 70 + Math.sin(a) * 27,
        h = 70 + Math.sin(b) * 27
      for (let i = 0; i < 16; i++) {
        const u = Math.cos((i * tau) / 16),
          v = Math.sin((i * tau) / 16)
        beam(x + u * r, y, z + v * r, x + u * s, h, z + v * s, 0.47, 0x94a3a8)
      }
      wall(x, (y + h) / 2, z, 1.9 * r, h - y, 1.9 * r)
    }
    cylinder(x, 97, z, 5.9, 2.7, ivory, true)
    cylinder(x, 99.5, z, 4.4, 2.3, shadow, true)
    cylinder(x, 101, z, 5.6, 1, ivory)
    lantern(x, 101.4, z, 3.1)
    for (const s of sides) {
      slab(x + s * 61, 0.086, z - 46, 41, 0.012, 13, grass)
      slab(x + s * 61, 0.086, z + 46, 41, 0.012, 13, grass)
      for (const a of [-1, 0, 1]) {
        tree(x + s * 61 + a * 14, z - 46)
        tree(x + s * 61 + a * 14, z + 46)
      }
    }
  }
  cathedral(687, -183)

  // Tower of London. Two rings of crenellations frame the White Tower.
  function fortress(x, z) {
    const stone = 0xb6a78c
    slab(x, 0.135, z, 208, 0.115, 176, 0x7e9251)
    slab(x, 0.226, z, 166, 0.096, 131, 0xb5ac9d)
    function turret(u, v, r, h, roof) {
      cylinder(u, h / 2, v, r, h, stone, true)
      cylinder(u, h - 0.5, v, r + 0.45, 1.4, limestone)
      for (let i = 0; i < 12; i++) {
        const a = (i * tau) / 12
        slab(
          u + Math.sin(a) * (r - 0.2),
          h + 0.75,
          v + Math.cos(a) * (r - 0.2),
          r / 4,
          1.5,
          1.1,
          limestone,
          a,
        )
        if (i % 2 === 0)
          slab(u + Math.sin(a) * r, h - 4.5, v + Math.cos(a) * r, 0.63, 2.7, 0.2, coal, a)
      }
      if (roof) {
        put('cap', u, h + 3, v, r - 0.5, 6.1, r - 0.5, lead)
        wall(u, h + 2.7, v, r, 5.4, r)
      }
    }
    for (const s of sides) {
      for (const [w, d, h] of [
        [83, 65, 9],
        [55, 44, 12],
      ]) {
        const cz = z + s * d
        for (const a of sides) {
          const len = w - 6
          solid(x + a * (len / 2 + 6), h / 2, cz, len, h, 3.9, stone)
          solid(x + a * (len / 2 + 6), h, cz, len, 1.18, 4.25, limestone)
          turret(x + a * w, cz, 7.4, h + 6, w === 55)
          turret(x + a * 9, cz, 4.5, h + 5, true)
        }
        solid(x, h - 2, cz, 13, 4.1, 4.1, stone)
        solid(x + s * w, h / 2, z, 4, h, 2 * d, stone)
        solid(x + s * w, h, z, 4.3, 1.2, 2 * d, limestone)
        for (let j = -w; j <= w; j += 3.5) slab(x + j, h + 1.22, cz, 1.64, 1.4, 3.76, limestone)
        for (let j = -d; j <= d; j += 3.5)
          slab(x + s * w, h + 1.22, z + j, 3.85, 1.4, 1.62, limestone)
        turret(x + s * w, z, 6.9, h + 5, true)
      }
      for (const a of sides) tree(x + s * 98, z + a * 29)
    }
    solid(x, 14, z, 38, 28, 32, 0xe5dac2)
    for (const s of sides) {
      for (let i = -2; i <= 2; i++) {
        slab(x + i * 6.1, 13, z + s * 16, 1.2, 26, 1.3, limestone)
        if (i === 2) continue
        for (const y of [9, 17, 24]) {
          slab(x + i * 6.1 + 3, y, z + s * 16, 1.7, 3, 0.3, windowPane)
          slab(x + s * 19, y, z + i * 6.1 + 3, 0.3, 3, 1.7, windowPane)
        }
      }
      for (const a of sides) {
        const u = x + a * 17,
          v = z + s * 14
        solid(u, 15.4, v, 6, 30.8, 6, ivory)
        cylinder(u, 32, v, 2.4, 4, limestone, true)
        put('dome', u, 34, v, 2.7, 3.4, 2.7, lead)
        cylinder(u, 37, v, 0.18, 5, gold, true)
      }
    }
    flag(x, 28, z)
  }
  fortress(1040, -155)

  // National Gallery steps, Nelson's Column, twin fountains and lion plinths.
  function square(x, z) {
    solid(x, 10, z + 60, 167, 20, 44, limestone)
    solid(x, 20.5, z + 60, 168, 1.3, 45, ivory)
    solid(x, 22, z + 60, 152, 2, 39, lead)
    cylinder(x, 26.1, z + 54, 11, 8, ivory, true)
    put('dome', x, 30, z + 54, 10.5, 9, 10.5, lead)
    wall(x, 33.9, z + 54, 15, 7.8, 15)
    portico(x, z + 34.4, 35, 18, 8)
    for (const s of sides) {
      for (let j = 0; j < 11; j++) {
        const u = x + s * (24 + 5.4 * j)
        slab(u, 10.5, z + 38, 2.9, 8, 0.4, windowPane)
        slab(u, 10.5, z + 38, 0.36, 8.2, 0.6, ivory)
        slab(u, 10.5, z + 38, 3.1, 0.42, 0.6, ivory)
        slab(u + s * 2.25, 11, z + 38, 0.84, 17.9, 1.3, ivory)
      }
      // Benches and twin lanterns line the side paths off the central walks.
      for (const row of [-47, -8, 12]) {
        const u = x + 62 * s,
          v = z + row
        solid(u, 0.48, v, 1, 0.32, 4.2, 0x635444)
        slab(u + 0.4 * s, 0.94, v, 0.17, 0.93, 4.2, 0x635444)
        for (const a of sides) solid(u, 0.22, v + 1.6 * a, 0.81, 0.31, 0.14, coal)
        cylinder(u, 2.66, v + 3, 0.12, 5.2, coal, true)
        slab(u, 5.14, v + 3, 0.127, 0.127, 1.81, coal)
        for (const a of sides) {
          put('light', u, 5.51, v + 3 + 0.71 * a, 0.42, 0.66, 0.42, 0xffdc9d)
          put('cap', u, 5.93, v + 3 + 0.71 * a, 0.41, 0.34, 0.41, coal)
        }
      }
      const cx = x + s * 36
      cylinder(cx, 0.39, z, 13.4, 0.68, shadow, true)
      cylinder(cx, 0.76, z, 12.9, 0.13, 0x438e96)
      cylinder(cx, 1.9, z, 1.55, 2.8, bronze, true)
      cylinder(cx, 3.1, z, 4.1, 0.47, bronze)
      cylinder(cx, 3.78, z, 1.2, 1.37, bronze)
      cylinder(cx, 4.47, z, 2.3, 0.21, bronze)
      for (let j = 0; j < 18; j++) {
        const a = (j * tau) / 18
        const c = Math.cos(a),
          d = Math.sin(a)
        beam(cx, 4.48, z, cx + 2.6 * c, 5.8, z + 2.6 * d, 0.12, 0xa3ced2)
        beam(cx + 2.6 * c, 5.8, z + 2.6 * d, cx + 4.6 * c, 0.83, z + 4.6 * d, 0.105, 0xc5e4ee)
      }
      for (const u of sides) {
        const v = x + s * 5.8,
          w = z - 44 + u * 5.8
        solid(v, 0.84, w, 2.4, 1.47, 4, granite)
        put('foliage', v, 2.1, w, 1, 0.79, 1.93, bronze)
        put('foliage', v, 2.92, w + u * 1.15, 0.87, 0.93, 0.87, bronze)
      }
      for (let j = 0; j < 6; j++) tree(x + s * 80, z - 62 + j * 17, 0.95)
    }
    const centre = z - 44
    solid(x, 1, centre, 10, 2, 10, shadow)
    solid(x, 5, centre, 7.5, 6.5, 7.5, granite)
    solid(x, 8.5, centre, 8, 0.95, 8, ivory)
    cylinder(x, 26.3, centre, 1.87, 35.2, granite, true)
    cylinder(x, 43.3, centre, 2.42, 3, bronze, true)
    solid(x, 45.25, centre, 5.3, 1.1, 5.3, lead)
    cylinder(x, 48, centre, 1.02, 4.5, shadow, true)
    put('foliage', x, 50.88, centre, 0.72, 0.8, 0.72, shadow)
    slab(x, 51.25, centre, 1.8, 0.5, 0.6, lead)
  }
  square(-239, 129)

  // East front of Buckingham Palace, courtyard, garden and Victoria Memorial.
  function palace(x, z) {
    slab(x - 19, 0.132, z, 145, 0.12, 173, grass)
    solid(x + 21, 11.7, z, 29, 23.4, 116, limestone)
    solid(x - 55, 9.6, z, 19, 19.2, 116, 0xbda58b)
    for (const s of sides) {
      solid(x - 19, 10, z + s * 49, 78, 20, 18, 0xbfae94)
      slab(x - 18, 20, z + s * 49, 78.7, 0.7, 18.9, lead)
      solid(x + 23, 12.1, z + s * 49, 32, 24.2, 19, limestone)
      slab(x + 22, 24.4, z + s * 49, 35, 1.1, 21, ivory)
      for (let i = 0; i < 16; i++) {
        const a = x - 65 + 5 * i
        for (const y of [5, 12.4, 17.2]) slab(a, y, z + s * 58, 2.1, 3.5, 0.33, windowPane)
      }
      for (let i = 0; i < 9; i++) tree(x - 81 + i * 13, z + s * 76)
      for (let i = 0; i < 6; i++) tree(x - 84, z + s * (i * 11 + 7), 1.18)
    }
    for (let j = -12; j <= 12; j++) {
      const v = z + 4.45 * j
      const face = x + (Math.abs(j) >= 10 ? 39 : 35.5)
      for (const [y, h] of [
        [4, 4.5],
        [12, 5.8],
        [18.3, 3.5],
      ]) {
        slab(face + 0.12, y, v, 0.39, h + 0.9, 3.2, ivory)
        slab(face + 0.38, y, v, 0.25, h, 2.3, windowPane)
        slab(face + 0.54, y, v, 0.17, h, 0.17, ivory)
        slab(face + 0.56, y, v, 0.16, 0.18, 2.4, ivory)
      }
      slab(face, 12.8, v - 2.18, 1, 18, 1.1, ivory)
      cylinder(face - 0.2, 23.8, v, 0.46, 1.4, ivory)
      if (j % 2 === 0) {
        slab(x + 31, 25.3, v, 1.6, 4, 1.8, granite)
        slab(x + 31, 27.4, v, 1.9, 0.51, 2.1, ivory)
      }
    }
    for (const h of [1, 7.4, 21.7, 23.3]) slab(x + 22, h, z, 29.4, 1, 116.9, ivory)
    solid(x + 13, 24, z, 17, 1, 115, lead)
    solid(x + 37, 7.3, z, 9, 1.6, 29, ivory)
    solid(x + 38, 24, z, 8, 1.6, 29, ivory)
    for (let j = -2; j <= 2; j++) {
      cylinder(x + 40, 12, z + j * 5.6, 1.02, 23.3, ivory, true)
      cylinder(x + 40, 21.9, z + j * 5.6, 1.5, 1.8, limestone)
    }
    flag(x + 39, 25, z)
    for (const s of sides) {
      solid(x + 61, 1.4, z + s * 38, 0.3, 2.8, 64, coal)
      for (let i = 0; i < 7; i++) {
        const a = z + s * (6 + 10.65 * i)
        solid(x + 61, 2.1, a, 1.3, 4.2, 1.3, ivory)
        cylinder(x + 61, 4.5, a, 0.49, 0.83, gold)
      }
    }
    const a = x + 90
    cylinder(a, 0.51, z, 14, 1, shadow, true)
    cylinder(a, 1.1, z, 11, 1, ivory, true)
    cylinder(a, 2, z, 9.2, 0.9, limestone, true)
    cylinder(a, 2.46, z, 8.6, 0.15, 0x67aab2)
    solid(a, 5.7, z, 7.7, 7.1, 7.7, ivory)
    cylinder(a, 11.7, z, 2.7, 7.1, limestone, true)
    cylinder(a, 15.5, z, 3.1, 0.77, ivory)
    cylinder(a, 17.9, z, 1, 4.3, gold, true)
    for (const s of sides) beam(a, 18.3, z, a, 21.1, z + s * 2.5, 1.1, gold)
  }
  palace(-798, 112)

  // Former power stations: ribbed brick turbine halls and tall stacks.
  function turbineHall(x, z, w, h, depth) {
    solid(x, h / 2, z, w, h, depth, brick)
    solid(x, h + 0.42, z, w + 1, 0.84, depth + 1, lead)
    for (const s of sides) {
      const front = z + (s * depth) / 2
      for (let i = 3; i < w - 1; i += 5) {
        const u = x - w / 2 + i
        slab(u, h * 0.51, front, 3.1, h * 0.71, 0.36, windowPane)
        slab(u - 2.1, h * 0.5, front, 1.34, h, 0.99, 0xb47054)
        for (const t of sides) slab(u + t * 0.54, h * 0.51, front, 0.16, h * 0.71, 0.45, granite)
      }
      for (let i = 1; i < 11; i++) slab(x, h * (0.16 + 0.062 * i), front, w, 0.19, 0.39, lead)
      for (let i = 2; i < depth - 1; i += 4) {
        slab(x + (s * w) / 2, h * 0.53, z - depth / 2 + i, 0.34, h * 0.69, 2.3, windowPane)
        slab(x + (s * w) / 2, h * 0.5, z - depth / 2 + i - 1.8, 0.95, h, 0.83, 0xaf6951)
      }
      slab(x, h - 1.1, front, w, 0.87, 1.4, 0xb58561)
    }
  }
  function battersea(x, z) {
    turbineHall(x, z, 102, 37, 112)
    turbineHall(x, z, 34, 46, 111)
    for (const s of sides) {
      const u = x + s * 51
      turbineHall(u, z, 21, 34, 107)
      for (const t of sides) {
        const v = z + 47 * t
        solid(u, 22, v, 18.5, 44, 18.5, 0x9b5c47)
        for (const h of [35, 40, 44]) slab(u, h, v, 19.2, 0.62, 19.2, 0xbb876c)
        cylinder(u, 45, v, 7.5, 4, 0xba8062, true)
        for (let i = 0; i < 10; i++) {
          const radius = 5.05 - 0.15 * i
          cylinder(u, 49.5 + i * 5.4, v, radius, 5.4, ivory, true)
          cylinder(u, 52.2 + i * 5.4, v, radius + 0.16, 0.29, limestone)
        }
        cylinder(u, 101, v, 4.5, 1, ivory, true)
        cylinder(u, 101.55, v, 3.5, 0.13, coal)
      }
      for (let j = 0; j < 7; j++) {
        const v = z - 44 + j * 14.6
        solid(x + s * 28, 38, v, 16.5, 3.2, 5.1, 0x5a777d)
        tree(x + s * 94, v, 1.15)
      }
      slab(x + s * 96, 0.09, z, 43, 0.018, 137, grass)
    }
  }
  battersea(-1500, -637)

  function bankside(x, z) {
    turbineHall(x, z, 190, 28, 55)
    solid(x, 30, z, 184, 4.6, 42, 0xb2cbd0, 'glass')
    solid(x, 33.5, z, 175, 2.5, 38, 0xe3edea, 'glass')
    const cz = z + 29
    for (let j = 0; j < 10; j++) {
      const w = 13 - 0.57 * j
      solid(x, 4.95 + j * 9.9, cz, w, 9.9, w, 0x9c624b)
      for (const s of sides) {
        slab(x + s * (w / 2 - 0.78), 4.95 + j * 9.9, cz + w / 2, 0.77, 9.9, 0.67, 0xbd7a58)
        slab(x + (s * w) / 2, 4.95 + j * 9.9, cz, 0.67, 9.9, 0.77, 0xbd7a58)
      }
    }
    solid(x, 98, cz, 8.6, 1.6, 8.6, 0xb0d2d7, 'glass')
    for (let j = 0; j < 11; j++) {
      const w = 59 - j * 3.1,
        d = 44 - j * 2.2
      const u = x - 48 + j * 0.6
      solid(u, 3 + j * 5.92, z - 57, w, 5.94, d, 0x92614f)
      slab(u, 2.1 + j * 5.92, z - 57, w + 0.14, 0.85, d + 0.14, windowPane)
    }
    for (const s of sides) {
      slab(x + s * 54, 0.091, z + 54, 79, 0.018, 29, grass)
      for (let j = 0; j < 6; j++) tree(x + s * (21 + j * 13), z + 61)
    }
  }
  bankside(678, -629)

  // Cable-supported Millennium footbridge. The deck and the riverside paths
  // are level in this compressed world. Keep both ferry channels unobstructed.
  const mx = millenniumX
  solid(mx, -0.31, -400, 5.6, 0.77, 280, granite)
  for (const s of sides) {
    const u = mx + s * 2.65
    solid(u, 0.66, -400, 0.1, 1.22, 280, steel)
    for (let j = -539; j < -260; j += 3) slab(u, 0.65, j, 0.135, 1.21, 0.14, steel)
    for (let j = -538; j < -260; j += 7) slab(mx, -0.25, j, 8.8, 0.45, 0.58, lead)
    for (const v of [-463, -337]) {
      cylinder(mx, -4.7, v, 3.2, 4.6, granite)
      beam(mx, -3.4, v, mx + s * 5.3, 1.9, v, 1.43, steel)
    }
    for (const [a, b] of [
      [-540, -463],
      [-463, -337],
      [-337, -260],
    ]) {
      const cableY = (t) => 1.9 - 2.8 * 4 * t * (1 - t)
      for (let i = 0; i < 18; i++) {
        const v = a + ((b - a) * i) / 18
        const y = cableY(i / 18)
        const x = mx + 4.45 * s
        beam(x, y, v, x, cableY((i + 1) / 18), v + (b - a) / 18, 0.28, steel)
        beam(x, y, v, u, -0.17, v, 0.19, lead)
      }
    }
  }
  for (const x of [-1850, -1100, -510, 550, 1980]) {
    for (const z of [-497, -441, -327, -293]) {
      slab(x, -4, z, 20, 6.1, 3.9, granite)
      slab(x, -1.3, z, 20.5, 0.98, 5.4, limestone)
    }
    for (const s of sides) {
      slab(x + 10 * s, 1.27, -400, 0.53, 0.19, 280, limestone)
      for (let i = -530; i < -260; i += 20) {
        const u = x + 9.7 * s
        cylinder(u, 2.4, i, 0.109, 4.8, coal, true)
        put('light', u, 4.9, i, 0.47, 0.57, 0.47, 0xffdb98)
      }
    }
  }

  // Reuse the city's window program, including its nighttime occupancy mask.
  const masonry = new T.MeshLambertMaterial()
  masonry.customProgramCacheKey = () => 'sl-historic'
  masonry.onBeforeCompile = (shader) => {
    shader.uniforms.dusk = atmosphere.darkness
    shader.vertexShader =
      'varying vec3 site;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n site = (instanceMatrix * vec4(position,1.)).xyz;',
      )
    shader.fragmentShader =
      'uniform float dusk; varying vec3 site;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        // Amber uplights follow the facades, contracting towards the foot.
        float height = max(site.y,0.);
        float lamp = pow(.5+.5*cos((site.x+site.z)*.83),3.);
        float wash = smoothstep(1.,8.,height)*(1.-smoothstep(17.,107.,height));
        vec3 glow = site.x>1500. ? vec3(.27,.51,.65) : vec3(.89,.49,.21);
        totalEmissiveRadiance += diffuseColor.rgb*dusk*glow*wash*(.64+.66*lamp);
      `,
      )
  }
  const lit = new T.MeshBasicMaterial()
  for (const [type, data] of batches) {
    const material =
      type === 'glass'
        ? world.getObjectByName('Office towers').material
        : type === 'light'
          ? lit
          : masonry
    const mesh = new T.InstancedMesh(shapes[type], material, data.length)
    mesh.name = 'Districts • ' + type
    // Keep smaller cross-district batches inside the visibility index too.
    mesh.userData.maxDistance = type === 'light' ? 720 : 3200
    const tint = new T.Color()
    data.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, tint.setHex(color))
    })
    mesh.castShadow = mesh.receiveShadow = type !== 'light'
    world.add(mesh)
  }
}
