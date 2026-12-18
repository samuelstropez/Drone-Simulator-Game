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
// The two High Street crossings share the same 40-second controller.
// Leave five seconds of all-red for buses to clear before inviting walkers.
const highStreetCrossings = [16, 48]
function pedestrianSignal(seconds, z) {
  const phase = seconds % 40
  return highStreetCrossings.includes(z) && phase >= 10 && phase < 20
    ? phase - 10
    : -1
}
function trafficDemand(hour, density) {
  const peak = Math.max(
    0,
    1 - Math.min(Math.abs(hour - 8), Math.abs(hour - 17.5)) / 2,
  )
  const daylight = Math.max(0, Math.min(1, (hour - 4) / 3, (23 - hour) / 3))
  return density * (0.49 + 0.3 * daylight + 0.21 * peak)
}

// Signed distance s always increases towards the front of a queue. All
// following distances and stop lines are measured bumper to bumper in metres.
function createHighStreetTraffic() {
  const lanes = [-1, 1].map((dir) => ({
    dir,
    from: dir > 0 ? -544 : -249,
    end: dir > 0 ? 249 : 544,
    lines: highStreetCrossings.map((z) => dir * z).sort((a, b) => a - b),
    // Align the front passenger doors with the actual bus stop poles.
    stops: (dir > 0 ? [-37, 188] : [-79, 158]).map((s) => s - 4.52),
    cars: [],
    nextId: 0,
  }))
  const length = lanes[0].end - lanes[0].from
  let last = -1,
    previousDensity = -1

  function spawn(lane, s, id) {
    const bus = id % 5 === 0
    const stop = lane.stops.filter((pos) => pos < s - 0.01).length
    const near =
      bus && stop < lane.stops.length
        ? Math.max(0, lane.stops[stop] - s)
        : Infinity
    const cruise = 7.5 + ((id * 5) % 14) * 0.1
    lane.cars.push({
      id,
      s,
      bus,
      cruise,
      stop,
      speed: Math.min(cruise, Math.sqrt(6 * near)),
      half: bus ? 5.63 : id % 7 === 0 ? 2.7 : 2.3,
      braking: bus && near < 0.01,
      dwell: 0,
      committed: null,
    })
  }

  function populate(lane, count) {
    lane.cars.length = 0
    if (!count) return
    lane.nextId = 200
    // Begin with a Route 76 at each of the two central stops.
    for (let i = count; i >= -count; i--) {
      const s = lane.stops[0] + i * (length / count)
      if (s >= lane.from && s < lane.end) spawn(lane, s, 100 + i)
    }
  }

  function drive(lane, dt, seconds, count, rain) {
    const cars = lane.cars,
      phase = seconds % 40
    const brake = 3.6,
      spacing = 1.9
    let rear = Infinity,
      leadSpeed = 0
    for (const c of cars) {
      const front = c.s + c.half,
        gap = rear - front - spacing
      const oldSpeed = c.speed
      rear = c.s - c.half
      // Leave a time gap as well as enough room for emergency braking
      // if the vehicle ahead brakes all the way to a standstill.
      const margin = brake * (0.87 + 0.45 * rain)
      const follow =
        Math.sqrt(Math.max(0, leadSpeed ** 2 + 2 * brake * gap + margin ** 2)) -
        margin
      leadSpeed = oldSpeed
      let limit = gap
      for (const crossing of lane.lines) {
        const line = crossing - 3.6 - front
        if (line < -0.001) continue
        // On amber, clear the crossing only if a safe stop is impossible.
        if (
          !c.amber &&
          phase >= 2 &&
          phase < 5 &&
          gap >= line + 6 + c.half * 2 &&
          oldSpeed > 0.4 &&
          line < oldSpeed ** 2 / (2 * brake) + oldSpeed * dt
        )
          c.committed = crossing
        const red =
          phase >= 2 && phase < 22 && (phase >= 5 || c.committed !== crossing)
        // Don't enter a crossing without space for the rear to clear it.
        if (red || gap < line + 6 + c.half * 2) limit = Math.min(limit, line)
      }

      c.amber = phase >= 2 && phase < 5
      if (c.bus && c.stop < lane.stops.length) {
        const distance = lane.stops[c.stop] - c.s
        if (distance < 0.01 && oldSpeed < 0.1) {
          c.dwell += dt
          if (c.dwell >= 5) {
            c.stop++
            c.dwell = 0
          }
        }
        limit = Math.min(limit, distance)
      }

      // Pick a speed that still permits a full stop after travelling the
      // trapezoidal distance for this step, even at a low render rate.
      const target = Math.min(
        c.cruise * (1 - rain * 0.19),
        follow,
        Math.sqrt(
          Math.max(
            0,
            2 * brake * limit - brake * dt * oldSpeed + ((brake * dt) / 2) ** 2,
          ),
        ) -
          (brake * dt) / 2,
      )
      const acceleration = c.bus ? 1.55 : 2.35
      const next = Math.max(
        0,
        oldSpeed - brake * dt,
        Math.min(target, oldSpeed + acceleration * dt),
      )
      const travel = (oldSpeed + next) * dt * 0.5
      c.s += Math.max(0, Math.min(limit, travel))
      c.speed = travel >= limit ? 0 : next
      c.braking = c.speed < 0.1 || c.speed < oldSpeed - 0.2 * dt
    }

    // Vary demand at the lane entrances without shifting moving vehicles.
    if (cars.length && cars[0].s > lane.end) cars.shift()
    if (
      cars.length < count &&
      (!cars.length ||
        cars[cars.length - 1].s - lane.from >= length / count - 0.5)
    )
      spawn(lane, lane.from, lane.nextId++)
  }

  function advance(seconds, hour, density, rain) {
    const count = Math.round(22 * trafficDemand(hour, density))
    if (
      last < 0 ||
      seconds < last ||
      seconds - last > 2 ||
      previousDensity !== density
    ) {
      // A restart or seek only needs the current signal cycle. Ordinary
      // frames retain the queues, including when the drone flies far away.
      last = seconds - (seconds % 40)
      for (const lane of lanes) populate(lane, count)
      previousDensity = density
    }
    while (last < seconds) {
      const dt = Math.min(seconds - last, 1 / 30)
      for (const lane of lanes) drive(lane, dt, last, count, rain)
      last += dt
    }
    return lanes
  }
  return advance
}

// Signal heads and pedestrian lamps use the same clock as the lane simulation.
function addStreetSignals() {
  const hardware = [],
    lenses = []
  const pole = 0x272a2b,
    black = 0x13191c
  for (const z of highStreetCrossings) {
    for (const s of [-1, 1]) {
      const x = s * 5.21,
        at = z - s * 3.25
      wall(x, 1.8, at, 0.18, 3.6, 0.18)
      hardware.push(
        [x, 1.7, at, 0.115, 3.4, 0.115, pole],
        [x, 3.04, at, 0.49, 1.12, 0.21, 0xc3c6c0],
        [x, 3.04, at - s * 0.067, 0.43, 1.055, 0.18, black],
        [x, 1.15, at, 0.24, 0.32, 0.21, 0xeeb128],
        [x, 1.15, at - s * 0.11, 0.19, 0.26, 0.02, black],
        [x, 2, at, 0.245, 0.59, 0.34, black],
      )
      for (let i = 0; i < 3; i++) {
        const y = 3.35 - i * 0.31
        hardware.push([x, y + 0.137, at - s * 0.24, 0.31, 0.03, 0.18, black])
        lenses.push([x, y, at - s * 0.16, 0.111, 0.111, 0.055, i])
      }
      // Two perpendicular lamps face pedestrians across the street.
      for (let i = 0; i < 2; i++)
        lenses.push([
          x - s * 0.13,
          2.12 - i * 0.24,
          at,
          0.042,
          0.088,
          0.088,
          3 + i,
        ])
    }
  }
  // UK speed limit discs face approaching drivers.
  const disc = document.createElement('canvas')
  disc.width = disc.height = 128
  const context = disc.getContext('2d')
  context.fillStyle = '#fff'
  context.strokeStyle = '#c91022'
  context.lineWidth = 13
  context.beginPath()
  context.arc(64, 64, 56, 0, Math.PI * 2)
  context.fill()
  context.stroke()
  context.fillStyle = '#141414'
  context.textAlign = 'center'
  context.font = 'bold 64px Arial'
  context.fillText('20', 64, 85)
  const texture = new T.CanvasTexture(disc)
  texture.colorSpace = T.SRGBColorSpace
  const signs = new T.InstancedMesh(
    new T.PlaneGeometry(0.68, 0.68),
    new T.MeshBasicMaterial({ map: texture, alphaTest: 0.5 }),
    4,
  )
  const matrix = new T.Matrix4()
  signs.count = 0
  for (const dir of [-1, 1])
    for (const z of [-105, 105]) {
      const x = dir * 5.18
      hardware.push([x, 1.4, z, 0.075, 2.8, 0.075, 0x77797e])
      wall(x, 1.4, z, 0.12, 2.8, 0.12)
      signs.setMatrixAt(
        signs.count++,
        matrix
          .makeRotationY(dir > 0 ? Math.PI : 0)
          .setPosition(x, 2.64, z - dir * 0.05),
      )
    }
  world.add(signs)
  const lamps = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 6),
    new T.MeshBasicMaterial(),
    lenses.length,
  )
  const poles = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshLambertMaterial(),
    hardware.length,
  )
  const colour = new T.Color()
  for (const [data, mesh] of [
    [hardware, poles],
    [lenses, lamps],
  ]) {
    data.forEach(([x, y, z, w, h, d, value], i) => {
      mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z))
      mesh.setColorAt(i, colour.setHex(value))
    })
    world.add(mesh)
  }
  let previous = ''
  return (seconds) => {
    const phase = seconds % 40
    const walk = pedestrianSignal(seconds, 16) >= 0
    const state =
      phase < 2 || phase >= 22
        ? 'go'
        : phase < 5
          ? 'amber'
          : phase >= 20
            ? 'ready'
            : walk
              ? 'walk'
              : 'stop'
    if (state === previous) return
    previous = state
    const enabled = [
      state !== 'go' && state !== 'amber',
      state === 'amber' || state === 'ready',
      state === 'go',
      !walk,
      walk,
    ]
    const colours = [0xff2020, 0xffb319, 0x08ff97, 0xff2420, 0x08ff97]
    lenses.forEach((lens, i) => {
      const light = lens[6]
      lamps.setColorAt(
        i,
        colour
          .setHex(colours[light])
          .multiplyScalar(enabled[light] ? 1 : 0.034),
      )
    })
    lamps.instanceColor.needsUpdate = true
  }
}

// One transparent quad per nearby vehicle supplies contact darkening, pools
// under the dipped beams and an elongated brake-light reflection on wet roads.
function vehiclePools(lights, rain) {
  const geometry = new T.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)
  const state = new T.InstancedBufferAttribute(new Float32Array(192 * 2), 2)
  state.setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('footprint', state)
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { lights, rain },
    vertexShader: `
      attribute vec2 footprint;
      varying vec2 road;
      varying vec2 info;
      void main(){
        road=position.xz*vec2(2.75,footprint.x+7.);
        info=footprint;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 road;
      varying vec2 info;
      uniform float lights, rain;
      void main(){
        float x=abs(road.x);
        float z=abs(road.y)-info.x;
        float contact=(1.-smoothstep(.74,1.5,x))*(1.-smoothstep(-.15,.56,z));
        vec2 beam=vec2((x-.68)*1.13,(z-1.7)*.4);
        float light=exp(-dot(beam,beam))*smoothstep(-.65,.36,z);
        bool front=road.y>0.;
        float power=front ? lights*.28 : (.04+.23*info.y)*rain;
        float halo=light*power;
        vec3 tint=front ? vec3(1.,.89,.64) : vec3(.84,.025,.01);
        float a=contact*.46+halo;
        gl_FragColor=vec4(tint*halo/max(a,.001),a);
        #include <colorspace_fragment>
      }`,
  })
  const pools = new T.InstancedMesh(geometry, material, state.count)
  pools.frustumCulled = false
  pools.count = 0
  pools.name = 'Traffic contact shadows and lamp pools'
  world.add(pools)
  return pools
}

// Bikes use the outer lanes of Westminster Bridge and the near kerbs of
// through roads. Pose knees from the crank angle in the bicycle's local plane.
function trafficCycles(moving) {
  const material = new T.MeshLambertMaterial()
  function pool(shape, capacity) {
    const mesh = new T.InstancedMesh(shape, material, capacity)
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.count = 0
    moving.push(mesh)
    world.add(mesh)
    return mesh
  }
  const wheels = pool(new T.TorusGeometry(0.327, 0.027, 5, 20), 64)
  const parts = pool(new T.BoxGeometry(), 768)
  const heads = pool(new T.IcosahedronGeometry(1, 1), 64)
  const transform = new T.Object3D(),
    matrix = new T.Matrix4(),
    colour = new T.Color()
  const frame = 0x38577a,
    black = 0x1e2228,
    skin = 0xb88865
  function piece(m, c, x, y, z, w, h, d, pitch = 0, yaw = 0) {
    transform.position.set(x, y, z)
    transform.rotation.set(pitch, yaw, 0)
    transform.scale.set(w, h, d)
    transform.updateMatrix()
    m.setMatrixAt(m.count, transform.matrix.premultiply(matrix))
    m.setColorAt(m.count++, colour.setHex(c))
  }
  function bar(c, x, y, z, v, u, w) {
    piece(
      parts,
      c,
      x,
      (y + v) * 0.5,
      (z + u) * 0.5,
      w,
      Math.hypot(y - v, z - u),
      w,
      Math.atan2(u - z, v - y),
    )
  }
  function rider(x, z, yaw, phase, shirt) {
    if (wheels.count >= 64) return
    matrix.makeRotationY(yaw).setPosition(x, 0, z)
    for (const end of [-1, 1])
      piece(wheels, black, 0, 0.35, end * 0.525, 1, 1, 1, 0, Math.PI / 2)
    bar(frame, 0, 0.35, -0.525, 0.89, -0.16, 0.044)
    bar(frame, 0, 0.35, -0.525, 0.34, 0, 0.04)
    bar(frame, 0, 0.34, 0, 0.89, -0.16, 0.04)
    bar(frame, 0, 0.34, 0, 0.83, 0.39, 0.049)
    bar(frame, 0, 0.89, -0.16, 0.83, 0.39, 0.04)
    bar(black, 0, 0.35, 0.525, 1.08, 0.32, 0.045)
    piece(parts, black, 0, 1.08, 0.32, 0.57, 0.035, 0.04)
    bar(shirt, 0, 0.91, -0.16, 1.4, 0.12, 0.277)
    piece(heads, skin, 0, 1.54, 0.18, 0.108, 0.136, 0.112)
    piece(heads, black, 0, 1.62, 0.17, 0.136, 0.085, 0.159)
    for (const s of [-1, 1]) {
      const y = 0.35 + 0.156 * s * Math.cos(phase),
        z = 0.156 * s * Math.sin(phase)
      const ky = 0.54 + 0.1 * s * Math.cos(phase),
        kz = 0.19 + 0.066 * s * Math.sin(phase)
      bar(black, s * 0.117, 0.92, -0.16, ky, kz, 0.121)
      bar(black, s * 0.117, ky, kz, y, z, 0.101)
      piece(parts, 0xd6d8de, s * 0.117, y, z, 0.108, 0.083, 0.234)
      bar(shirt, s * 0.16, 1.36, 0.115, 0.99, 0.195, 0.092)
      bar(skin, s * 0.174, 0.99, 0.195, 1.08, 0.32, 0.073)
    }
  }
  function route(cross, centre, start, end, offset, seconds, p, density) {
    if (Math.abs((cross ? p.z : p.x) - centre) > 100) return
    const length = end - start
    const count = Math.ceil(length / 116)
    for (const dir of [-1, 1]) {
      for (let i = 0; i < count; i++) {
        if (((i + 2 + dir) * 0.618034) % 1 >= density) continue
        const advance =
          (seconds * 5.43 + 72 + (i * length) / count + 34 * dir) % length
        const at = dir === 1 ? start + advance : end - advance
        const x = cross ? at : centre + dir * offset
        const z = cross ? centre - dir * offset : at
        if ((x - p.x) ** 2 + (z - p.z) ** 2 + p.y ** 2 > 95 ** 2) continue
        rider(
          x,
          z,
          cross ? (dir * Math.PI) / 2 : dir === 1 ? 0 : Math.PI,
          seconds * 5.1 + i,
          i % 2 ? 0xdf9a27 : 0x1d8889,
        )
      }
    }
  }
  return (seconds, p, density) => {
    if (!density || p.y > 95) return
    route(false, 0, -540, -260, 6.6, seconds, p, density)
    for (const z of avenues)
      route(true, z, -2430, 2430, 3.95, seconds, p, density)
  }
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
  const lights = { value: 0 },
    wet = { value: 0 }
  const pools = vehiclePools(lights, wet)
  const material = new T.MeshLambertMaterial({ vertexColors: true })
  material.customProgramCacheKey = () => 'vehicle-coat-v3'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.dipped = lights
    shader.vertexShader =
      'attribute vec2 finish, vehicleState; uniform float dipped; varying float lampStrength;\n' +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        `
    vColor.xyz = color * mix(vec3(1.),instanceColor,finish.x);
    // Negative finish values mark brake lamps and the two turn signals.
    lampStrength=finish.y*(.36+1.7*dipped);
    if(finish.y<0.){
      if(finish.y> -1.5) lampStrength=.12+.34*dipped+2.4*vehicleState.x;
      else {
        bool indicating=(finish.y> -2.5 ? vehicleState.y : -vehicleState.y)>.5;
        lampStrength=indicating ? 2.5 : .015;
        if(!indicating) vColor.xyz*=.3;
      }
    }
  `,
      )
    shader.fragmentShader =
      'varying float lampStrength;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    outgoingLight += diffuseColor.rgb * lampStrength;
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
      ambulance = kind === 'ambulance',
      van = kind === 'van' || ambulance,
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
        // Lower deck engine bay, bumper and a rear destination display.
        part(0, 0.35, -0.42, 2.09, 0.31, 9.7, black)
        part(0, 0.42, -5.49, 2.21, 0.12, 0.22, black)
        part(0, 1.68, -5.607, 2.05, 1.19, 0.06, red)
        for (let i = 0; i < 6; i++)
          part(-0.39, 1.41 + i * 0.103, -5.65, 0.94, 0.05, 0.025, black)
        part(0, 3.82, -5.603, 1.94, 0.04, 0.045, black)
        part(0, 3.52, -5.603, 0.062, 1.15, 0.045, black)
        part(-0.58, 2.615, -5.585, 0.61, 0.46, 0.044, black)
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
            for (const end of [-1, 1])
              part(
                end * (xc + x),
                2.615 + y,
                end * 5.62,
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
      if (ambulance) {
        part(0, 2.366, 0.92, 1.73, 0.123, 0.21, 0x1c48ac)
        for (const s of [-1, 1]) {
          for (let i = 0; i < 7; i++)
            for (let j = 0; j < 2; j++)
              part(
                s * 1.004,
                1.08 + j * 0.37,
                i * 0.5 - 2.32,
                0.016,
                0.37,
                0.5,
                (i + j) % 2 ? 0x228145 : 0xe0e833,
              )
          part(s * 0.47, 1.27, -2.654, 0.9, 0.29, 0.025, 0xeae13e)
          part(s * 0.47, 1.6, -2.654, 0.9, 0.29, 0.025, 0xcd2830)
          part(s * 0.91, 2.35, -2.39, 0.14, 0.125, 0.14, 0x1c48ac)
        }
      } else if (detailed) {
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
        -1,
      )
      if (bus && detailed)
        for (const end of [-1, 1])
          part(
            s * (width - 0.28),
            0.932,
            end * (length + 0.025),
            0.264,
            0.089,
            0.058,
            0xff8a15,
            s === 1 ? -2 : -3,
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
    geo.setAttribute(
      'vehicleState',
      new T.InstancedBufferAttribute(
        new Float32Array(capacity * 2),
        2,
      ).setUsage(T.DynamicDrawUsage),
    )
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
  const cars = model('car', true, 48),
    vans = model('van', true, 20),
    cabs = model('taxi', true, 20),
    buses = model('bus', true, 16),
    ambulances = model('ambulance', true, 8)
  const distant = model('car', false, 256),
    redBuses = model('bus', false, 64)
  const axis = new T.Vector3(0, 1, 0)
  const lanes = avenues.map((z) => ({
    cross: true,
    centre: z,
    start: -2430,
    end: 2430,
  }))
  for (const x of bridges)
    if (x !== 0) lanes.push({ cross: false, centre: x, start: -544, end: -256 })

  const stripes = new T.InstancedMesh(
    cube,
    new T.MeshLambertMaterial({ color: 0xe9dfcd }),
    1200,
  )
  stripes.frustumCulled = false
  world.add(stripes)
  moving.push(stripes, pools)
  const highStreet = createHighStreetTraffic()
  const signals = addStreetSignals()
  const cycles = trafficCycles(moving)
  let nearestDistance = Infinity,
    last = -1,
    roadSeconds = 0
  const closest = { x: 0, z: 0, speed: 0, bus: false }

  function place(
    x,
    z,
    heading,
    id,
    bus,
    distance2,
    speed,
    braking = false,
    signal = 0,
  ) {
    const m =
      distance2 > 95 ** 2
        ? bus
          ? redBuses
          : distant
        : bus
          ? buses
          : id % 7 === 0
            ? id % 49 === 0
              ? ambulances
              : vans
            : id % 4 === 0
              ? cabs
              : cars
    if (m.count >= m.instanceMatrix.count) return
    q.setFromAxisAngle(axis, heading)
    matrix.compose(point.set(x, 0.01, z), q, size.set(1, 1, 1))
    m.setMatrixAt(m.count, matrix)
    m.geometry.attributes.vehicleState.setXY(m.count, braking ? 1 : 0, signal)
    const c =
      m === ambulances
        ? 0xdeddc4
        : !bus && id % 7 === 0
          ? 0xe0ded8
          : id % 4 === 0
            ? 0x171920
            : palette[id % palette.length]
    m.setColorAt(m.count++, rgb.setHex(c))
    if (distance2 < 95 ** 2 && pools.count < pools.instanceMatrix.count) {
      const half = bus ? 5.57 : id % 7 === 0 ? 2.64 : 2.24
      matrix.compose(point.set(x, 0.037, z), q, size.set(2.75, 1, half + 7))
      pools.geometry.attributes.footprint.setXY(pools.count, half, +braking)
      pools.setMatrixAt(pools.count++, matrix)
    }
    if (distance2 < nearestDistance) {
      nearestDistance = distance2
      closest.x = x
      closest.z = z
      closest.speed = speed
      closest.bus = bus
    }
  }

  function updateTraffic(t, p) {
    for (const mesh of moving) mesh.count = 0
    nearestDistance = Infinity
    signals(t)
    wet.value = weather.rain
    lights.value = Math.max(night.value, Math.min(1, wet.value * 1.4))
    const density = trafficDemand(weather.hour, settings.traffic)
    const speedFactor = 1 - 0.19 * wet.value
    roadSeconds =
      last < 0 || t < last ? t : roadSeconds + (t - last) * speedFactor
    last = t
    const range = 200 + 115 * settings.traffic
    const far2 = range ** 2
    for (const { dir, stops, cars } of highStreet(
      t,
      weather.hour,
      settings.traffic,
      wet.value,
    )) {
      for (const car of cars) {
        const z = dir * car.s
        if (Math.abs(z - p.z) > range || Math.abs(p.x) > range + 4) continue
        let lateral = 2.17,
          signal = 0
        if (car.bus) {
          for (const stop of stops) {
            const delta = stop - car.s
            if (Math.abs(delta) > 24) continue
            // Pull into the kerb using a smooth approach and indicate on exit.
            lateral +=
              1.34 * (1 - T.MathUtils.smoothstep(Math.abs(delta), 0.2, 19))
            if ((t * 1.5) % 1 < 0.5)
              signal =
                delta > 0.2 ? 1 : car.dwell > 3.6 || delta < -0.2 ? -1 : 0
          }
        }
        const x = dir * lateral
        const distance2 = (x - p.x) ** 2 + (z - p.z) ** 2 + p.y ** 2
        if (distance2 <= far2)
          place(
            x,
            z,
            dir > 0 ? 0 : Math.PI,
            car.id,
            car.bus,
            distance2,
            car.speed,
            car.braking,
            signal,
          )
      }
    }

    // Long uninterrupted roads use analytic, constant-spacing streams. A
    // stable per-vehicle threshold avoids redistributing cars as demand varies.
    lanes.forEach(({ cross, centre, start, end }, i) => {
      const along = cross ? p.x : p.z,
        side = cross ? p.z : p.x
      if (
        Math.abs(side - centre) > range ||
        along < start - range ||
        along > end + range
      )
        return
      if (cross)
        for (
          let x = 7 * Math.floor((along - range) / 7);
          x < along + range;
          x += 7
        ) {
          if (stripes.count >= stripes.instanceMatrix.count) break
          stripes.setMatrixAt(
            stripes.count++,
            matrix.makeScale(3, 0.01, 0.12).setPosition(x, -0.012, centre),
          )
        }
      if (!density) return
      const length = end - start,
        n = Math.floor(length / (cross ? 46 : 39))
      for (const dir of [-1, 1]) {
        const speed = 6.6 + ((i + dir + 5) % 5) * 0.54
        const phase =
          (roadSeconds * speed + i * 83 + dir * 17 + length) % length
        for (let j = 0; j < n; j++) {
          const id = j + 3 * i + 4 + (dir > 0 ? 137 : 0)
          if ((id * 0.618034) % 1 > density) continue
          const u =
            (phase + (j * length) / n + Math.sin(j * 13 + i) * 5 + length) %
            length
          const at = dir > 0 ? start + u : end - u
          const offset = dir * (id % 19 === 0 ? 2.11 : 1.91)
          const x = cross ? at : centre + offset
          const z = cross ? centre - offset : at
          const distance2 = (p.x - x) ** 2 + (p.z - z) ** 2 + p.y ** 2
          if (distance2 > far2) continue
          place(
            x,
            z,
            cross ? (dir * Math.PI) / 2 : dir > 0 ? 0 : Math.PI,
            id,
            id % 19 === 0,
            distance2,
            speed * speedFactor,
          )
        }
      }
    })
    cycles(roadSeconds, p, density)
    updateTraffic.nearest = nearestDistance < Infinity ? closest : null
    for (const mesh of moving)
      if (mesh.count) {
        mesh.instanceMatrix.needsUpdate = true
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
        const state =
          mesh.geometry.attributes.vehicleState ||
          mesh.geometry.attributes.footprint
        if (state) {
          state.clearUpdateRanges()
          state.addUpdateRange(0, mesh.count * state.itemSize)
          state.needsUpdate = true
        }
      }
  }
  updateTraffic.nearest = null
  return updateTraffic
}
