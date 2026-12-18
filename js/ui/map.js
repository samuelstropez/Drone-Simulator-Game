// One north-up atlas serves the radar and the pan/zoom chart. Match the
// generator's X and Z axes, including cut-throughs in the shopping terraces.
function makeAtlas() {
  const atlas = document.createElement('canvas')
  atlas.width = atlas.height = 3072
  const g = atlas.getContext('2d')
  g.translate(1536, 1536)
  g.scale(0.64, 0.64)
  g.fillStyle = '#162435'
  g.fillRect(-2400, -2400, 4800, 4800)
  g.fillStyle = '#1e5164'
  g.fillRect(-2400, -540, 4800, 280)
  for (const { x, z, w, d, park } of neighbourhoods) {
    g.fillStyle = park ? '#2d5b52' : '#283b4b'
    g.fillRect(x, z, w, d)
  }
  g.fillStyle = '#376354'
  g.fillRect(-168, -140, 125, 92)
  g.fillStyle = '#536678'
  for (const [x, X, y, Y, z, Z] of footprints)
    if (Y > 1) g.fillRect(x, z, X - x, Z - z)
  g.fillStyle = '#a1acba'
  for (const x of bridges) g.fillRect(x - 10, -540, 20, 280)
  g.fillRect(millenniumX - 3, -540, 6, 280)
  for (let z = -192; z <= 192; z += 16) {
    for (const x of [-28, 9]) {
      g.fillStyle = '#8195a4'
      g.fillRect(x, z - 8, 19, 15)
      g.fillStyle = '#162435'
      g.fillRect(x, z - 2, 19, 4)
    }
  }
  return atlas
}
function createMap() {
  const atlas = makeAtlas()
  const mini = el('map').getContext('2d')
  const canvas = el('fullmap'),
    chart = el('chart')
  const centre = { x: 0, z: -300 }
  let zoom = 1,
    drag,
    wasRunning,
    pin = null
  function scale() {
    return (
      Math.min(canvas.clientWidth / 2500, canvas.clientHeight / 1470) * zoom
    )
  }
  function project(x, z) {
    return [
      canvas.clientWidth / 2 + (x - centre.x) * scale(),
      canvas.clientHeight / 2 + (z - centre.z) * scale(),
    ]
  }
  function unproject(x, y) {
    return {
      x: centre.x + (x - canvas.clientWidth / 2) / scale(),
      z: centre.z + (y - canvas.clientHeight / 2) / scale(),
    }
  }
  function base(g, w, h, x, z, k) {
    g.fillStyle = '#0f1b28'
    g.fillRect(0, 0, w, h)
    g.drawImage(
      atlas,
      w / 2 - (2400 + x) * k,
      h / 2 - (2400 + z) * k,
      4800 * k,
      4800 * k,
    )
  }
  function pilot(g, x, y, r) {
    g.save()
    g.translate(x, y)
    g.rotate(yaw)
    g.beginPath()
    g.moveTo(0, -r)
    g.lineTo(0.77 * r, 0.83 * r)
    g.lineTo(0, 0.5 * r)
    g.lineTo(-0.77 * r, 0.83 * r)
    g.closePath()
    g.lineWidth = 3
    g.strokeStyle = '#0b1725'
    g.stroke()
    g.fillStyle = '#d4ff58'
    g.fill()
    g.restore()
  }
  function circle(g, x, y, r, color, fill = false) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fillStyle = g.strokeStyle = color
    g.lineWidth = 3
    if (fill) g.fill()
    else g.stroke()
  }
  function radar() {
    const g = mini
    const k =
      210 / Math.max(90, p.y * 2.15, Math.abs(p.z + 400) < 140 ? 245 : 0)
    base(g, 420, 420, p.x, p.z, k)
    for (const site of locations) {
      const dx = (site.tx - p.x) * k,
        dz = (site.tz - p.z) * k
      if (dx * dx + dz * dz < 180 ** 2)
        circle(g, 210 + dx, 210 + dz, 6, '#e3edf8', true)
    }
    const target = race ? route[idx].p : pin
    if (target) {
      const dx = target.x - p.x,
        dz = target.z - p.z
      const s = Math.min(k, 176 / (Math.hypot(dx, dz) || 1))
      circle(g, 210 + dx * s, 210 + dz * s, 12, '#ffdb54')
    }
    pilot(g, 210, 210, 25)
    g.font = 'bold 26px Arial'
    g.fillStyle = 'white'
    g.fillText('N', 201, 36)
  }
  function paint() {
    if (chart.hidden) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const dpr = Math.min(2, devicePixelRatio)
    canvas.width = w * dpr
    canvas.height = h * dpr
    const g = canvas.getContext('2d')
    g.scale(dpr, dpr)
    base(g, w, h, centre.x, centre.z, scale())
    g.strokeStyle = '#b9d9e225'
    g.lineWidth = 1
    g.beginPath()
    for (let i = -2250; i <= 2250; i += 250) {
      g.moveTo(...project(i, -2300))
      g.lineTo(...project(i, 2300))
      g.moveTo(...project(-2300, i))
      g.lineTo(...project(2300, i))
    }
    g.stroke()
    g.strokeStyle = '#c3dff880'
    g.strokeRect(...project(-2300, -2300), 4600 * scale(), 4600 * scale())
    const labels = []
    g.font = 'bold 12px Manrope, Arial'
    for (const site of locations) {
      const [x, y] = project(site.tx, site.tz)
      const found = logbook.found.includes(site.id)
      circle(g, x, y, 5, found ? '#d4ff58' : 'white', true)
      const width = g.measureText(site.name).width
      if (x < 0 || x + width + 12 > w || y < 10 || y > h - 10) continue
      if (
        labels.some(
          ([left, top, right]) =>
            x + width + 8 > left && x + 8 < right && Math.abs(y - top) < 18,
        )
      )
        continue
      labels.push([x + 8, y, x + width + 10])
      g.lineWidth = 4
      g.strokeStyle = '#0b1322'
      g.strokeText(site.name, x + 8, y + 4)
      g.fillStyle = 'white'
      g.fillText(site.name, x + 8, y + 4)
    }
    if (started && race) {
      g.strokeStyle = '#f6cc62'
      g.beginPath()
      g.moveTo(...project(p.x, p.z))
      for (const gate of route.slice(idx))
        g.lineTo(...project(gate.p.x, gate.p.z))
      g.stroke()
      for (const gate of route.slice(idx))
        circle(g, ...project(gate.p.x, gate.p.z), 6, '#ffe175')
    }
    if (pin) circle(g, ...project(pin.x, pin.z), 10, '#ffdb54')
    if (started) pilot(g, ...project(p.x, p.z), 14)
    el('clearPin').disabled = !pin
    el('mapCaption').textContent = pin
      ? 'Waypoint  /  ' +
        Math.round(Math.hypot(pin.x - p.x, pin.z - p.z)) +
        ' m'
      : 'North ↑   /   ' + Math.round(100 / scale()) + ' m per 100 px'
  }
  function open() {
    wasRunning = running
    if (running) pause()
    menuBox.hidden = true
    chart.hidden = false
    zoom = 1
    centre.x = started ? p.x : 0
    centre.z = started ? p.z : -240
    paint()
  }
  function close() {
    chart.hidden = true
    if (wasRunning) resume()
    else menuBox.hidden = false
    dirty = true
  }
  function magnify(
    factor,
    x = canvas.clientWidth / 2,
    y = canvas.clientHeight / 2,
  ) {
    const old = unproject(x, y)
    zoom = T.MathUtils.clamp(zoom * factor, 0.25, 17)
    const next = unproject(x, y)
    centre.x += old.x - next.x
    centre.z += old.z - next.z
    bound()
    paint()
  }
  function bound() {
    centre.x = T.MathUtils.clamp(centre.x, -2300, 2300)
    centre.z = T.MathUtils.clamp(centre.z, -2300, 2300)
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    magnify(Math.exp(-e.deltaY * 0.002), e.offsetX, e.offsetY)
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.offsetX, y: e.offsetY, from: { ...centre }, moved: false }
  }
  canvas.onpointermove = (e) => {
    if (!drag) return
    const dx = e.offsetX - drag.x,
      dy = e.offsetY - drag.y
    if (Math.hypot(dx, dy) < 5 && !drag.moved) return
    drag.moved = true
    centre.x = drag.from.x - dx / scale()
    centre.z = drag.from.z - dy / scale()
    bound()
    paint()
  }
  canvas.onpointercancel = () => {
    drag = null
  }
  canvas.onpointerup = (e) => {
    if (drag && !drag.moved) {
      const candidate = unproject(e.offsetX, e.offsetY)
      if (Math.max(Math.abs(candidate.x), Math.abs(candidate.z)) <= 2300)
        pin = candidate
    }
    drag = null
    paint()
  }
  for (const site of locations) {
    const button = document.createElement('button')
    button.dataset.site = site.id
    button.innerHTML =
      '<small>' + (site.id < 10 ? site.id : '·') + '</small>' + site.name
    button.onclick = () => {
      chart.hidden = true
      pin = null
      visit(site.id)
    }
    el('places').append(button)
  }
  el('openMap').onclick = open
  el('return').onclick = close
  el('plus').onclick = () => magnify(1.4)
  el('minus').onclick = () => magnify(1 / 1.4)
  el('centre').onclick = () => {
    centre.x = started ? p.x : 0
    centre.z = started ? p.z : -240
    paint()
  }
  el('clearPin').onclick = () => {
    pin = null
    paint()
  }
  return {
    open,
    close,
    paint,
    radar,
    project,
    unproject,
    get waypoint() {
      return pin
    },
    get active() {
      return !chart.hidden
    },
    clear() {
      pin = null
    },
  }
}
