// Free-flight goals have no timer or activity picker. Discover tokens in
// place and photograph subjects through the actual flight camera.
const tokenSites = [
  ['The bakery on the east side of High Street', 18, 2, 80],
  ['Between the two walkways of Tower Bridge', 1190, 37, -400],
  ['Over the ticket plaza at the Eye', 130, 5, -553],
  ['Above the cross on St Paul’s', 687, 115, -183],
  ['At the tip of One Canada Square', 1700, 240, -105],
]
function createTokens() {
  const geometry = new T.OctahedronGeometry(0.46)
  const material = new T.MeshStandardMaterial({
    color: 0xf3ff89,
    emissive: 0x87951b,
    roughness: 0.32,
    metalness: 0.5,
  })
  const tokens = tokenSites.map(([, x, y, z]) => {
    const token = new T.Mesh(geometry, material)
    token.visible = false
    token.position.set(x, y, z)
    world.add(token)
    return token
  })
  return function updateTokens() {
    for (const [id, token] of tokens.entries()) {
      const distance = token.position.distanceToSquared(p)
      token.visible =
        running && !race && distance < 90 ** 2 && !logbook.tokens.includes(id)
      if (!token.visible) continue
      token.rotation.y = time * 1.8
      token.position.y = tokenSites[id][2] + 0.16 * Math.sin(2 * time)
      if (distance < 1.8 ** 2) {
        token.visible = false
        logbook.tokens.push(id)
        writeSave('skylark.log', logbook)
        notifyPilot(
          'Sky token  ·  ' + logbook.tokens.length + ' / ' + tokens.length,
        )
      }
    }
  }
}
const subjects = [
  { name: 'Elizabeth Tower', point: [-55, 70, -230] },
  { name: 'London Eye', point: [130, 70, -575] },
  { name: 'Tower Bridge', point: [1190, 30, -400] },
]
function framedSubject() {
  const point = new V()
  const sample = new V()
  for (const subject of subjects) {
    point.fromArray(subject.point)
    const range = point.distanceTo(cam.position)
    if (range < 50 || range > 420) continue
    const screen = point.clone().project(cam)
    if (
      screen.z > 1 ||
      screen.z < -1 ||
      Math.abs(screen.x) > 0.34 ||
      Math.abs(screen.y) > 0.47
    )
      continue
    // Stop short of each structure so the landmark itself doesn't occlude
    // its centre. Use the collision index instead of raycasting the city.
    let clear = true
    for (let d = 1; d < range - 21; d += 1.5) {
      if (blocked(sample.lerpVectors(cam.position, point, d / range))) {
        clear = false
        break
      }
    }
    if (clear) return subject.name
  }
  return null
}
function takePhoto() {
  const subject = framedSubject()
  renderer.domElement.toBlob((blob) => {
    if (!blob) {
      notifyPilot('Could not capture this frame')
      return
    }
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.download =
      'SKYLARK-' + (subject || 'London') + '-' + Date.now() + '.png'
    link.href = url
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
    if (subject && !logbook.photos.includes(subject)) {
      logbook.photos.push(subject)
      writeSave('skylark.log', logbook)
    }
    notifyPilot(
      subject
        ? subject +
            '  ·  ' +
            logbook.photos.length +
            ' / ' +
            subjects.length +
            ' photos'
        : 'Photo captured',
    )
  }, 'image/png')
}
