// Metre-scale street furniture for the central shopping district.
function addStreet() {
  let state = 524
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647
  const boxes = [],
    poles = [],
    leaves = [],
    bulbs = []
  const dark = 0x222932,
    black = 0x141a20,
    white = 0xe7e1cb,
    yellow = 0xe6a626
  function box(x, y, z, w, h, d, c, rx = 0, ry = 0, rz = 0) {
    boxes.push([x, y, z, w, h, d, c, rx, ry, rz])
  }
  function rod(x, y, z, r, h, c, rx = 0, rz = 0) {
    poles.push([x, y, z, r, h, r, c, rx, 0, rz])
  }
  function batch(data, geometry, emissive = false) {
    const mesh = new T.InstancedMesh(
      geometry,
      emissive ? new T.MeshBasicMaterial() : new T.MeshLambertMaterial(),
      data.length,
    )
    const temp = new T.Object3D()
    data.forEach(([x, y, z, w, h, d, c, rx, ry, rz], i) => {
      temp.position.set(x, y, z)
      temp.scale.set(w, h, d)
      temp.rotation.set(rx, ry, rz)
      temp.updateMatrix()
      mesh.setMatrixAt(i, temp.matrix)
      mesh.setColorAt(i, new T.Color(c))
    })
    mesh.castShadow = mesh.receiveShadow = !emissive
    world.add(mesh)
  }
  // Draw a tile of aggregate, tyre wear and repaired seams, or flagstones.
  function surface(paving) {
    const c = document.createElement('canvas')
    c.width = c.height = 768
    const g = c.getContext('2d'),
      pixels = g.createImageData(768, 768)
    const tyreTracks = Float32Array.from(
      { length: 768 },
      (_, x) =>
        12 * Math.sin(((x - 115) * Math.PI) / 384) ** 6 -
        4 * Math.cos(x * 0.07),
    )
    const rgba = pixels.data
    for (let y = 0, i = 0; y < 768; y++)
      for (let x = 0; x < 768; x++, i += 4) {
        const grey =
          (paving ? 155 : 66 - tyreTracks[x]) +
          (random() - 0.5) * (paving ? 22 : 40)
        rgba[i] = grey + (paving ? 6 : -3)
        rgba[i + 1] = grey
        rgba[i + 2] = grey + (paving ? -6 : 4)
        rgba[i + 3] = 255
      }
    g.putImageData(pixels, 0, 0)
    if (paving) {
      for (let i = 0; i < 8; i++)
        for (let j = -1; j < 6; j++) {
          const x = i * 96,
            y = j * 128 + (i % 2) * 64
          g.fillStyle = 'rgba(0,0,0,' + random() * 0.13 + ')'
          g.fillRect(x, y, 96, 128)
          g.strokeStyle = '#716f69'
          g.lineWidth = 2
          g.strokeRect(x, y, 96, 128)
          g.strokeStyle = '#bbb9ae'
          g.lineWidth = 1
          g.strokeRect(x + 2, y + 2, 92, 124)
        }
    } else {
      for (let i = 0; i < 14; i++) {
        let x = random() * 768,
          y = random() * 768
        g.strokeStyle = 'rgba(15,20,22,.35)'
        g.lineWidth = random() * 2
        g.beginPath()
        g.moveTo(x, y)
        for (let j = 0; j < 15; j++)
          g.lineTo((x += random() * 10 - 4), (y += random() * 8))
        g.stroke()
      }
      for (let i = 0; i < 1400; i++) {
        g.fillStyle = random() > 0.5 ? '#dfd9c340' : '#15141952'
        g.fillRect(random() * 768, random() * 768, random() * 2, random() * 2)
      }
    }
    const map = new T.CanvasTexture(c)
    map.wrapS = map.wrapT = T.RepeatWrapping
    map.repeat.set(1, paving ? 128 : 51)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 8
    const mat = new T.MeshLambertMaterial({ map })
    for (const x of paving ? [-7, 7] : [0]) {
      const plane = new T.Mesh(new T.PlaneGeometry(paving ? 4 : 10, 510), mat)
      plane.rotation.x = -Math.PI / 2
      plane.position.set(x, paving ? 0.02 : 0.008, -5)
      plane.receiveShadow = true
      world.add(plane)
    }
  }
  surface(false)
  surface(true)
  for (let z = -256; z < 248; z += 6)
    if (Math.abs(z - 48) > 5 && Math.abs(z - 16) > 5)
      box(0, 0.014, z, 0.105, 0.008, 2, white)
  for (const z of [16, 48]) {
    for (let x = -4; x <= 4; x++) box(x, 0.017, z, 0.5, 0.01, 3.2, white)
    for (const s of [-1, 1]) {
      box(0, 0.018, z + 3 * s, 9, 0.01, 0.18, white)
      const x = s * 5.15
      rod(x, 1.4, z - 2.5, 0.056, 2.8, black)
      for (let k = 0; k < 3; k++)
        rod(x, 0.7 + k * 0.65, z - 2.5, 0.058, 0.3, white)
      leaves.push([x, 2.86, z - 2.5, 0.17, 0.17, 0.17, 0xffaf17, 0, 0, 0])
    }
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      let start = -260
      for (const end of [...(s === 1 ? [-37, 188] : [-158, 79]), 260]) {
        const length = end - 10 - start
        box(
          s * (4.64 + k * 0.17),
          0.015,
          start + length / 2,
          0.084,
          0.008,
          length,
          yellow,
        )
        start = end + 10
      }
    }
    for (let z = -259; z < 250; z += 2)
      box(s * 5.05, 0.026, z, 0.22, 0.034, 1.98, 0xbcb7a9)
    for (let z = -247; z < 246; z += 24) {
      const x = s * 5.26
      if (
        Math.abs(z - 48) < 3 ||
        Math.abs(z - 16) < 3 ||
        (s === 1 ? [-37, 188] : [-158, 79]).some(
          (stop) => Math.abs(z - stop) < 5,
        )
      )
        continue
      wall(x, 3, z, 0.2, 6, 0.2)
      rod(x, 3, z, 0.066, 6, dark)
      rod(x, 0.62, z, 0.13, 1.24, black)
      rod(x, 1.2, z, 0.15, 0.09, dark)
      rod(x - s * 0.65, 6, z, 0.048, 1.45, dark, 0, Math.PI / 2)
      box(x - s * 1.5, 6, z, 0.82, 0.14, 0.38, dark)
      bulbs.push([x - s * 1.5, 5.92, z, 0.7, 0.05, 0.32, 0xffefc4, 0, 0, 0])
      const tz = z + 9
      if (Math.abs(tz - 48) < 5 || Math.abs(tz - 16) < 5) continue
      const tx = s * 7.71
      box(tx, 0.045, tz, 1.36, 0.055, 1.4, 0x49463b)
      wall(tx, 2.2, tz, 0.32, 4.4, 0.32)
      rod(tx, 2.35, tz, 0.15, 4.7, 0x675340)
      for (let j = 0; j < 5; j++) {
        const theta = j * 2.4
        rod(
          tx + 0.32 * Math.cos(theta),
          3.7 + random(),
          tz + 0.32 * Math.sin(theta),
          0.071,
          2.2,
          0x6e5944,
          0.46 * Math.sin(theta),
          -0.46 * Math.cos(theta),
        )
      }
      for (let j = 0; j < 38; j++) {
        const a = random() * Math.PI * 2,
          r = Math.sqrt(random()) * 1.62
        const scale = 0.52 + random() * 0.63
        leaves.push([
          tx + r * Math.cos(a),
          4.8 + random() * 2.9 - r * 0.55,
          tz + r * Math.sin(a),
          scale * 0.87,
          scale * 1.18,
          scale,
          [0x45622f, 0x587632, 0x75913e, 0x38512b, 0x859641][j % 5],
          a,
          r,
          a,
        ])
      }
      rod(x, 0.5, z + 1, 0.285, 0.95, dark)
      rod(x, 1, z + 1, 0.31, 0.1, black)
      rod(x, 0.85, z + 1, 0.29, 0.035, 0xb4a36e)
      wall(x, 0.5, z + 1, 0.58, 1, 0.58)
    }
  }
  // The poles align with the actual stopping points in the traffic timetable.
  const face = document.createElement('canvas')
  face.width = 256
  face.height = 384
  const ctx = face.getContext('2d')
  ctx.fillStyle = '#f7f5ed'
  ctx.fillRect(0, 0, 256, 384)
  ctx.fillStyle = '#c6263d'
  ctx.beginPath()
  ctx.arc(128, 99, 74, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.beginPath()
  ctx.arc(128, 99, 51, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#c6263d'
  ctx.fillRect(26, 80, 204, 38)
  ctx.fillStyle = 'white'
  ctx.textAlign = 'center'
  ctx.font = 'bold 26px Arial'
  ctx.fillText('BUS STOP', 128, 108)
  ctx.fillStyle = '#162638'
  ctx.fillRect(0, 190, 256, 194)
  ctx.fillStyle = 'white'
  ctx.font = 'bold 64px Arial'
  ctx.fillText('76', 128, 265)
  ctx.font = 'bold 32px Arial'
  ctx.fillText('Waterloo', 128, 329)
  const signMap = new T.CanvasTexture(face)
  signMap.colorSpace = T.SRGBColorSpace
  const mat = new T.MeshBasicMaterial({ map: signMap, side: T.DoubleSide })
  const panel = new T.PlaneGeometry(0.52, 0.78)
  for (const [s, z] of [
    [1, -37],
    [1, 188],
    [-1, -158],
    [-1, 79],
  ]) {
    const x = 5.24 * s
    rod(x, 1.65, z, 0.047, 3.3, dark)
    rod(x, 1.1, z, 0.049, 0.56, 0xbd273b)
    wall(x, 1.65, z, 0.11, 3.3, 0.11)
    const sign = new T.Mesh(panel, mat)
    sign.position.set(x, 3, z + 0.24 * s)
    sign.rotation.y = (-s * Math.PI) / 2
    world.add(sign)
    box(s * 4.84, 0.018, z, 0.19, 0.011, 20, yellow)
    for (let i = -9; i <= 9; i += 2)
      box(s * 2.02, 0.017, z + i, 0.12, 0.01, 1, yellow)
    for (const side of [-1, 1])
      for (const a of [2.45, 3.52, 4.58])
        box(s * a, 0.017, z + side * 9.97, 0.62, 0.01, 0.12, yellow)
  }
  batch(bulbs, new T.BoxGeometry(), true)
  batch(boxes, new T.BoxGeometry())
  batch(poles, new T.CylinderGeometry(1, 1, 1, 12))
  batch(leaves, new T.IcosahedronGeometry(1, 0))
}

// Tiled promenades on both banks, with openings at the bridge approaches.
function addEmbankment() {
  const crossing = [-1850, -1100, -510, 0, 550, 1190, 1980]
  const cubes = [],
    leaves = []
  let seed = 1975
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const b = (...a) => cubes.push(a)
  for (const s of [-1, 1]) {
    const bank = -400 + s * 140
    for (let x = -2300; x < 2300; x += 4) {
      if (crossing.some((i) => Math.abs(x - i) < 16)) continue
      const z = bank + s * 1.2
      b(
        x,
        0.025,
        bank + s * 2.5,
        3.97,
        0.06,
        5,
        rand() > 0.5 ? 0xada89e : 0xbbb7ab,
      )
      b(x, 0.53, z, 0.09, 1.04, 0.09, 0x243735)
      for (const y of [0.42, 1.02]) b(x, y, z, 4, 0.074, 0.074, 0x344044)
      if (x % 20 === 0) {
        b(x, 2.4, z, 0.15, 4.8, 0.15, 0x1a302c)
        b(x, 5, z, 0.55, 0.86, 0.55, 0xffeac0)
        b(x, 5.47, z, 0.68, 0.12, 0.68, 0x263737)
        wall(x, 2.4, z, 0.15, 4.8, 0.15)
      }
      if (x % 12 === 0 && !(s === 1 && x < -40 && x > -345)) {
        const tz = bank + s * 4.6
        b(x, 2.5, tz, 0.44, 5, 0.44, 0x594632)
        wall(x, 2.5, tz, 0.44, 5, 0.44)
        for (let j = 0; j < 5; j++) {
          const a = j * 1.26,
            r = 1.6 + rand()
          leaves.push([
            x + 1.45 * Math.cos(a),
            5.4 + rand() * 2,
            tz + 1.45 * Math.sin(a),
            r,
            r * 1.23,
            r,
            [0x536c38, 0x668244, 0x395f38, 0x748d48][Math.floor(rand() * 4)],
          ])
        }
      }
    }
  }
  const obj = new T.Object3D()
  for (const [items, geometry] of [
    [cubes, new T.BoxGeometry()],
    [leaves, new T.IcosahedronGeometry(1, 0)],
  ]) {
    const mesh = new T.InstancedMesh(
      geometry,
      new T.MeshLambertMaterial(),
      items.length,
    )
    items.forEach(([x, y, z, w, h, d, c], i) => {
      obj.position.set(x, y, z)
      obj.scale.set(w, h, d)
      obj.updateMatrix()
      mesh.setMatrixAt(i, obj.matrix)
      mesh.setColorAt(i, new T.Color(c))
    })
    mesh.castShadow = mesh.receiveShadow = true
    world.add(mesh)
  }
}
