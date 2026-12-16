// A camera-centred sky dome. Bake the noise once so the cloud cost stays
// bounded at high display resolutions, even when looking straight up.
function addSky() {
  const haze = new T.Color(0xd8dee0)
  world.background = haze
  world.fog = new T.FogExp2(haze, 0.00087)
  const key = new T.DirectionalLight(0xffe2b9, 2.65)
  key.position.set(-121, 184, -232)
  const direction = key.position.clone().normalize()
  key.castShadow = true
  Object.assign(key.shadow.camera, {
    left: -136,
    right: 136,
    top: 144,
    bottom: -144,
    near: 8,
    far: 560,
  })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.normalBias = 0.065
  key.shadow.bias = -0.00016
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  world.add(key, new T.HemisphereLight(0xd7edff, 0xd0b3a1, 1.97))

  const n = 512,
    data = new Uint8Array(n * n),
    field = new Float32Array(n * n)
  let seed = 204815
  const noise = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296 - 0.5
  const ease = (x) => x * x * (3 - 2 * x)
  for (let cells = 8, weight = 0.78; cells <= n; cells *= 2, weight *= 0.585) {
    const grid = Float32Array.from({ length: cells * cells }, noise)
    for (let y = 0; y < n; y++) {
      const v = (y * cells) / n,
        j = Math.floor(v),
        b = ease(v - j)
      const r0 = j * cells,
        r1 = ((j + 1) % cells) * cells
      for (let x = 0; x < n; x++) {
        const u = (x * cells) / n,
          i = Math.floor(u),
          a = ease(u - i),
          k = (i + 1) % cells
        field[y * n + x] +=
          weight *
          ((1 - b) * (grid[r0 + i] * (1 - a) + grid[r0 + k] * a) +
            b * (grid[r1 + i] * (1 - a) + grid[r1 + k] * a))
      }
    }
  }
  for (let i = 0; i < data.length; i++)
    data[i] = Math.min(255, Math.max(0, 128 + field[i] * 236))
  const clouds = new T.DataTexture(data, n, n, T.RedFormat)
  clouds.wrapS = clouds.wrapT = T.RepeatWrapping
  clouds.generateMipmaps = true
  clouds.minFilter = T.LinearMipmapLinearFilter
  clouds.magFilter = T.LinearFilter
  clouds.needsUpdate = true

  const uniforms = {
    night,
    sunDirection: { value: direction },
    drift: { value: 0 },
    cloudField: { value: clouds },
    horizon: { value: haze },
  }
  const material = new T.ShaderMaterial({
    uniforms,
    side: T.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      uniform vec3 sunDirection,horizon;
      uniform sampler2D cloudField;
      uniform float drift,night;
      float cloud(vec2 uv){
        float broad=texture2D(cloudField,uv).r;
        float detail=texture2D(cloudField,uv*3.72+vec2(.1,drift)).r;
        return broad*.77+detail*.23;
      }
      void main(){
        vec3 d=normalize(ray);
        float h=max(d.y,0.);
        float mu=clamp(dot(d,sunDirection),0.,1.);
        vec3 daylight=mix(vec3(.34,.58,.84),vec3(.059,.226,.51),pow(h,.56));
        vec3 light=vec3(1.,.775,.52);
        daylight+=light*(.125*pow(mu,5.)+.29*pow(mu,46.)+.43*pow(mu,380.));
        daylight+=vec3(2.4,1.9,1.4)*smoothstep(.99992,.99998,mu);
        vec2 uv=d.xz*vec2(.163,.22)/(h+.046)+vec2(drift,.64);
        float body=cloud(uv);
        float cover=smoothstep(.51,.655,body);
        float relief=clamp(.54+(body-cloud(uv+sunDirection.xz*.015))*4.7,0.,1.);
        vec3 cloudColor=mix(vec3(.39,.474,.594),vec3(1.,.98,.916),relief);
        cloudColor+=light*pow(mu,9.)*(.15+.3*(1.-cover));
        daylight=mix(daylight,cloudColor,cover*.93);
        vec3 dusk=mix(vec3(.085,.055,.108),vec3(.003,.005,.025),smoothstep(.0,.52,h));
        dusk+=cover*vec3(.035,.032,.055)*relief;
        gl_FragColor=vec4(mix(mix(horizon,daylight,1.-exp(-h*8.8)),dusk,night),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const dome = new T.Mesh(new T.SphereGeometry(7400, 48, 24), material)
  dome.frustumCulled = false
  dome.renderOrder = 10000
  world.add(dome)
  return function updateSky(seconds, position) {
    dome.position.copy(position)
    uniforms.drift.value = seconds * 0.00068
  }
}
// River, clock tower and observation wheel. All positions are in metres.
function addRiver() {
  const clock = { value: 0 }
  const water = new T.Mesh(
    new T.PlaneGeometry(5400, 280),
    new T.ShaderMaterial({
      uniforms: { clock, night },
      vertexShader: `varying vec3 point;
    void main(){point=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);}`,
      fragmentShader: `uniform float clock,night; varying vec3 point;
    void main(){
      vec3 v=normalize(cameraPosition-point);
      vec2 p=point.xz,grad=vec2(0.);
      float k=.78;
      for(int i=0;i<8;i++){
        float a=float(i)*2.39;
        vec2 dir=vec2(cos(a),sin(a)*1.75);
        float phase=k*dot(dir,p)+clock*sqrt(k)*1.4;
        grad+=dir*cos(phase)*.038/(1.+length(fwidth(p))*k);
        p+=dir*.22*sin(phase);
        k*=1.74;
      }
      vec3 n=normalize(vec3(grad.x,1.,grad.y));
      vec3 r=reflect(-v,n);
      vec3 sky=mix(vec3(.84,.83,.79),vec3(.13,.38,.65),smoothstep(-.12,.75,r.y));
      float f=.075+.86*pow(1.-clamp(dot(n,v),0.,1.),3.);
      float shore=min(-point.z-260.,540.+point.z);
      float glow=pow(max(0.,dot(r,normalize(vec3(-121.,184.,-232.)))),150.);
      vec3 col=mix(vec3(.061,.113,.103)+.05*grad.y,sky,f)+glow*vec3(1.8,1.52,1.);
      // Choppy reflections of the two embankments and the bridge.
      vec2 bank=point.xz+grad*min(shore,50.)*2.;
      float quay=sin(floor(bank.x*.083)*73.84)*7.+14.;
      float stripe=smoothstep(.48,.5,fract(bank.x*.37));
      float reflection=(1.-smoothstep(quay*.7,quay+7.,shore+grad.x*17.))*f;
      col=mix(col,vec3(.086,.097,.098)+.045*stripe,reflection);
      float shimmer=pow(max(0.,dot(r,normalize(vec3(-121.,184.,-232.)))),670.);
      col+=vec3(4.,3.7,2.6)*shimmer;
      col*=.45+.55*smoothstep(0.,8.,shore);
      col*=.48+.52*smoothstep(11.,16.,min(abs(point.x),abs(point.x-1190.)));
      if(night>.5){
        vec3 dark=vec3(.004,.009,.025)+f*vec3(.026,.027,.045);
        float ripple=sin(point.z*1.8+clock*2.+point.x*.26)*sin(point.x*.91-clock*.7);
        float glint=clamp(.28+grad.y*2.8+ripple*.32,.04,1.);
        float scatter=bank.x+grad.y*shore*.71+ripple*(1.+shore*.063);
        float streak=pow(max(0.,cos(scatter*.31416)),12.)*glint;
        streak*=.59+.41*sin(scatter*.126+1.8);
        dark+=vec3(.96,.5,.12)*streak*exp(-shore*.029);
        float lights=exp(-abs(point.x-130.+grad.x*80.)*.023)*exp(-abs(point.z+540.)*.012);
        dark+=vec3(.46,.038,.95)*lights*(.09+glint*glint*1.3+streak);
        dark+=vec3(.89,.43,.07)*exp(-abs(point.x+149.+grad.x*200.)*.008)*exp(-abs(point.z+260.)*.014)*(.06+glint*.47+streak);
        col=dark;
      }
      gl_FragColor=vec4(mix(col,mix(vec3(.687,.73,.745),vec3(.04,.026,.07),night),1.-exp(-.000000757*dot(cameraPosition-point,cameraPosition-point))),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  )
  water.rotation.x = -Math.PI / 2
  water.position.set(0, -6.5, -400)
  world.add(water)
  const shapes = [[], [], []],
    o = new T.Object3D(),
    up = new T.Vector3(0, 1, 0)
  function place(type, x, y, z, w, h, d, color, q) {
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    o.quaternion.identity()
    if (q) o.quaternion.copy(q)
    o.updateMatrix()
    shapes[type].push([o.matrix.clone(), new T.Color(color)])
  }
  function box(...args) {
    place(0, ...args)
  }
  function rod(a, b, r, color) {
    const delta = b.clone().sub(a),
      mid = a.clone().lerp(b, 0.5)
    place(
      1,
      mid.x,
      mid.y,
      mid.z,
      r,
      delta.length(),
      r,
      color,
      new T.Quaternion().setFromUnitVectors(up, delta.normalize()),
    )
  }
  const stone = 0xb69f7a,
    trim = 0xe2c99b,
    roof = 0x355057,
    green = 0x427665,
    ivory = 0xe4e5df
  for (const z of [-259.75, -540.25]) {
    box(0, -3.6, z, 5400, 7, 0.5, 0x857d6d)
    box(0, -5.79, z, 5400, 1.6, 0.6, 0x413f34)
    box(0, -0.25, z, 5400, 0.3, 0.8, 0xc6bca6)
    for (let x = -2300; x < 2300; x += 17)
      box(x, -3.4, z, 0.66, 6.29, 0.78, 0x706857)
  }
  box(0, -0.46, -400, 24, 0.9, 280, 0x505457)
  for (const x of [-4, 0, 4])
    for (let z = -262; z > -540; z -= 5) box(x, 0.005, z, 0.12, 0.01, 2, ivory)
  for (const s of [-1, 1]) {
    box(s * 10.5, 0.055, -400, 3, 0.11, 280, 0xaeaaa1)
    wall(s * 11.85, 0.65, -400, 0.3, 1.3, 280)
    for (const y of [0.16, 0.97, 1.24, -0.62])
      box(s * 11.85, y, -400, 0.31, 0.14, 280, green)
    for (let z = -260; z >= -540; z -= 1)
      box(s * 11.85, 0.67, z, 0.12, 1.15, 0.12, green)
    for (let z = -270; z >= -540; z -= 20) {
      box(s * 11.6, 2.05, z, 0.18, 4.1, 0.18, green)
      box(s * 11.6, 0.55, z, 0.45, 1.1, 0.45, green)
      box(s * 11.6, 4, z, 0.18, 0.13, 1.65, green)
      for (const d of [-0.72, 0, 0.72]) {
        place(
          2,
          s * 11.6,
          4.4 + (d ? 0 : 0.45),
          z + d,
          0.24,
          0.42,
          0.24,
          0xffe9bc,
        )
        box(s * 11.6, 4.79 + (d ? 0 : 0.45), z + d, 0.42, 0.13, 0.42, green)
      }
      wall(s * 11.6, 2.6, z, 0.46, 5.2, 0.5)
    }
  }
  for (let z = -300; z > -540; z -= 40) {
    box(0, -4, z, 28, 6.4, 3.9, stone)
    box(0, -1.44, z, 27, 1.42, 5.3, green)
    box(0, -5.9, z, 29, 1.4, 4.3, 0x4b4a3f)
  }

  // Tiered limestone shaft and four clock dials.
  const X = -55,
    Z = -230
  box(X, 31, Z, 12, 62, 12, stone)
  wall(X, 33, Z, 13, 66, 13)
  function side(s, u, y, v, w, h, d, c) {
    if (s % 2 === 0) box(X + u, y, Z + (s ? -v : v), w, h, d, c)
    else box(X + (s === 1 ? v : -v), y, Z + u, d, h, w, c)
  }
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const g = canvas.getContext('2d')
  g.translate(256, 256)
  function disc(radius, c) {
    g.fillStyle = c
    g.beginPath()
    g.arc(0, 0, radius, 0, Math.PI * 2)
    g.fill()
  }
  disc(255, '#cfa454')
  disc(243, '#243542')
  disc(233, '#fff3d7')
  g.fillStyle = '#142e48'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = 'bold 42px Georgia'
  for (let i = 0; i < 60; i++) {
    g.fillRect(-2, -232, 4, i % 5 ? 9 : 19)
    if (i % 5 === 0)
      g.fillText(
        [
          'XII',
          'I',
          'II',
          'III',
          'IV',
          'V',
          'VI',
          'VII',
          'VIII',
          'IX',
          'X',
          'XI',
        ][i / 5],
        0,
        -188,
      )
    g.rotate(Math.PI / 30)
  }
  disc(154, '#b38d45')
  disc(148, '#fff8de')
  g.fillStyle = '#102c47'
  g.rotate(-Math.PI / 3)
  g.fillRect(-8, -122, 16, 151)
  g.rotate((2 * Math.PI) / 3)
  g.fillRect(-5, -195, 10, 220)
  disc(15, '#102c47')
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  const dial = new T.MeshBasicMaterial({ map: tex })
  for (let s = 0; s < 4; s++) {
    for (let j = -5; j <= 5; j++) {
      side(s, j, 27, 6.03, 0.43, 47, 0.15, 0x695740)
      side(s, j, 27, 6.21, 0.17, 47, 0.28, trim)
      side(s, j, 69, 4.77, 0.57, 6, 0.16, 0x273635)
    }
    for (const j of [-5.6, 5.6]) {
      side(s, j, 35, 6.21, 0.9, 70, 1.05, trim)
      side(s, j, 70, 6.21, 0.4, 6, 0.46, roof)
    }
    side(s, 0, 57, 6.1, 8.8, 8.8, 0.3, roof)
    const dialMesh = new T.Mesh(new T.CircleGeometry(3.62, 64), dial)
    dialMesh.rotation.y = (s * Math.PI) / 2
    dialMesh.position.set(
      X + Math.sin((s * Math.PI) / 2) * 6.31,
      57,
      Z + Math.cos((s * Math.PI) / 2) * 6.31,
    )
    world.add(dialMesh)
  }
  for (let y of [1, 5, 13, 21, 29, 37, 45, 50, 51, 52, 62, 63, 65])
    box(X, y, Z, 13.5, 0.54, 13.5, trim)
  box(X, 69, Z, 9.4, 8, 9.4, stone)
  wall(X, 70, Z, 10, 8, 10)
  for (let i = 0; i < 36; i++) {
    const w = 10 - i * 0.27
    box(X, 73 + i * 0.55, Z, w, 0.58, w, i % 8 === 0 ? stone : roof)
    if (i % 4 === 0) wall(X, 74 + i * 0.55, Z, w, 2.25, w)
  }
  box(X, 94, Z, 0.28, 4, 0.28, 0xbe9641)

  // Steel truss rim, spokes and glazed capsules.
  function rim(i, r, d) {
    const a = (i * Math.PI) / 64
    return new T.Vector3(130 + Math.cos(a) * r, 70 + Math.sin(a) * r, -575 + d)
  }
  for (let i = 0; i < 128; i++) {
    for (let d of [-2, 2]) {
      rod(rim(i, 63, d), rim(i + 1, 63, d), 0.31, ivory)
      rod(rim(i, 63, d), rim(i + 1, 60, 0), 0.14, ivory)
    }
    rod(rim(i, 60, 0), rim(i + 1, 60, 0), 0.26, ivory)
    const a = rim(i + 0.5, 62, 0)
    wall(a.x, a.y, a.z, 3, 3, 4)
    if (i % 4 === 0) {
      const b = rim(i, 63, 0)
      for (const d of [-4, 4]) rod(rim(i, 60, 0), rim(0, 0, d), 0.066, ivory)
      place(2, b.x, b.y, b.z, 2.25, 1.98, 3.9, 0x668b9f)
      box(b.x, b.y - 1.23, b.z, 3.7, 0.39, 5.8, ivory)
      wall(b.x, b.y, b.z, 4.5, 4, 7.8)
    }
  }
  rod(rim(0, 0, -12), rim(0, 0, 8), 2.8, ivory)
  for (const d of [-24, 24])
    rod(rim(0, 0, -9), new T.Vector3(130 + d, 0, -600), 1.55, ivory)
  const geometries = [
    new T.BoxGeometry(),
    new T.CylinderGeometry(1, 1, 1, 8),
    new T.SphereGeometry(1, 16, 10),
  ]
  shapes.forEach((list, k) => {
    const batch = new T.InstancedMesh(
      geometries[k],
      new T.MeshStandardMaterial({ roughness: k === 2 ? 0.26 : 0.72 }),
      list.length,
    )
    list.forEach(([m, c], i) => {
      batch.setMatrixAt(i, m)
      batch.setColorAt(i, c)
    })
    batch.castShadow = batch.receiveShadow = true
    world.add(batch)
  })
  // Two opposing lanes between bridge piers. Local +X is the bow.
  const ferries = []
  const wakeMaterial = new T.ShaderMaterial({
    uniforms: { clock },
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 coord;
      void main(){coord=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 coord;uniform float clock;
      void main(){
        float d=1.-coord.x;
        float side=abs(coord.y-.5)*2.;
        float noise=sin(87.*side+clock*3.)*sin(d*73.-clock*5.);
        float arc=side-(.155+.73*d+.018*noise);
        float edge=exp(-abs(arc)*49.)+.38*exp(-abs(arc+.067)*75.);
        float wash=exp(-side*6.)*(.54+.28*noise);
        float alpha=clamp((edge+wash)*(1.-d)*(1.+noise*.37),0.,.83);
        gl_FragColor=vec4(.8,.91,.89,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const wakeGeometry = new T.PlaneGeometry(49, 29)
  const cabinMaterial = new T.MeshLambertMaterial()
  const segment = new T.BoxGeometry()
  for (let lane = 0; lane < 2; lane++) {
    const sign = lane === 0 ? 1 : -1
    const body = new T.Group(),
      details = []
    function part(x, y, z, w, h, d, color, angle = 0) {
      const transform = new T.Object3D()
      transform.position.set(x, y, z)
      transform.rotation.z = angle
      transform.scale.set(w, h, d)
      transform.updateMatrix()
      details.push([transform.matrix, new T.Color(color)])
    }
    const accent = lane ? 0xc93924 : 0x1d6687,
      glass = 0x183746
    for (const side of [-1, 1]) {
      part(-1, 0.23, side * 2.4, 21, 1.33, 1.2, 0x203241)
      for (let k = 0; k < 9; k++)
        part(
          9.7 + k * 0.4,
          0.32 + k * 0.045,
          side * 2.4,
          0.41,
          1.25 - k * 0.078,
          1.22 - k * 0.108,
          0x203241,
        )
      part(-0.2, 1.08, side * 3, 21.5, 0.45, 0.17, accent)
      part(-0.8, 2, side * 2.68, 17.6, 1.1, 0.1, glass)
      for (let j = -9; j <= 8; j += 1.55)
        part(j, 2, side * 2.75, 0.067, 1.17, 0.11, ivory)
      for (let j = -10; j <= 11; j += 2.6)
        part(j, 1.47, side * 2.94, 0.05, 0.65, 0.055, ivory)
      part(0.4, 1.81, side * 2.94, 21.3, 0.045, 0.05, ivory)
      part(-2, 3.13, side * 2.1, 8, 0.36, 0.67, 0xcbd0d0)
      part(6, 3.54, side * 1.67, 3.3, 0.72, 0.12, glass)
    }
    part(0, 0.91, 0, 23, 0.42, 5.9, ivory)
    part(-0.8, 1.96, 0, 17.5, 1.7, 5.31, ivory)
    part(8, 2.04, 0, 0.1, 1.13, 5.22, glass)
    part(-0.8, 2.76, 0, 18.73, 0.26, 5.77, ivory)
    part(6, 3.37, 0, 3.45, 1.1, 3.32, ivory)
    part(7.74, 3.53, 0, 0.14, 0.72, 3.33, glass, 0.13)
    part(6, 3.98, 0, 3.98, 0.17, 3.88, accent)
    part(5, 4.5, 0, 0.09, 1.01, 0.09, ivory)
    part(5, 4.9, 0, 0.17, 0.13, 1.12, ivory)
    const vessel = new T.InstancedMesh(segment, cabinMaterial, details.length)
    details.forEach(([m, c], i) => {
      vessel.setMatrixAt(i, m)
      vessel.setColorAt(i, c)
    })
    const wake = new T.Mesh(wakeGeometry, wakeMaterial)
    wake.rotation.x = -Math.PI * 0.5
    wake.position.set(-35.5, 0.065, 0)
    body.add(vessel, wake)
    body.rotation.y = lane * Math.PI
    for (let j = 0; j < 7; j++) {
      const boat = body.clone()
      world.add(boat)
      boat.position.set(0, -6.5, lane ? -400 : -373)
      ferries.push({ boat, sign, start: j * 740 + (lane ? 245 : -145) })
    }
  }
  return (t) => {
    clock.value = t
    for (const { boat, sign, start } of ferries) {
      const u = start + sign * t * (sign > 0 ? 6.5 : 7.2)
      boat.position.x = ((((u + 2590) % 5180) + 5180) % 5180) - 2590
      boat.position.y = -6.5 + 0.045 * Math.sin(t * 1.79 + start)
    }
  }
}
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
  const masonry = [
    0xe1ab93, 0xc5ac9e, 0xdac5a8, 0xfff9ed, 0xf3d3bb, 0xbaa49c, 0xfdecd6,
  ]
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
        (11 +
          random() * 15 +
          random() ** 9 * 29 +
          peak * (0.23 + random() * 0.85)) /
          3.6,
      ) * 3.6
    const glass = height > 44 || random() < 0.13
    const tint = choose(glass ? steel : masonry)
    const steps = height > 85 ? 1 + Math.floor(random() * 4) : 1
    let base = 0
    for (let i = 0; i < steps; i++) {
      const level =
        i === steps - 1
          ? height
          : Math.round((height * (i + 1)) / (steps * 3.6)) * 3.6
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
    if (height > 120) {
      block(2, x, height + roof + 7, z, 0.5, 14, 0.5, 0x969690)
      block(2, x, height + roof + 14, z, 1, 1, 1, 0xee513c, false)
    }
  }
  // Unequal block widths, courts and terraces between the main roads.
  for (let [start, end] of [
    [-2400, -540],
    [-260, 2400],
  ]) {
    for (let z = start + 9; z < end - 35;) {
      let depth = Math.min(59 + random() * 43, end - z - 9)
      for (let x = -2390; x < 2365;) {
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
        if (x < 110 && x + w > (z < -27 ? -349 : -110) && z < 260) {
          x = 117
          continue
        }
        const split = w * (0.38 + random() * 0.24)
        const cut = depth * (0.4 + random() * 0.2)
        block(
          2,
          x + w / 2,
          0.04,
          z + depth / 2,
          w + 5,
          0.08,
          depth + 5,
          0x8e8e89,
          false,
        )
        const park = random() < 0.045
        neighbourhoods.push({ x, z, w, d: depth, park })
        if (park) {
          block(
            2,
            x + w / 2,
            0.11,
            z + depth / 2,
            w,
            0.09,
            depth,
            0x547143,
            false,
          )
        } else {
          for (let [left, span] of [
            [x, split],
            [x + split, w - split],
          ]) {
            const width = span - 1 - random() * 5
            if (random() < 0.18)
              parcel(left + span / 2, z + depth / 2, width, depth - 6)
            else {
              parcel(left + span / 2, z + cut / 2, width, cut - 4)
              parcel(
                left + span / 2,
                z + (depth + cut) / 2,
                width,
                depth - cut - 4,
              )
            }
          }
        }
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
    for (const a of [-10, 10])
      block(2, x + a, 0.55, -400, 0.44, 1.1, 280, 0xb7bcbf)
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
            angle =
              ((i + a) * Math.PI * 2) / segments + (style === 1 ? t * 1.6 : 0.2)
          const rad = radius * radiusAt(t)
          const rise =
            style === 0 && t > 0.82 ? Math.max(0, t - 0.82) * (i % 3) * 0.16 : 0
          vertices.push(
            x + Math.cos(angle) * rad,
            (t - rise) * height,
            z + Math.sin(angle) * rad,
          )
          const tint =
            style === 1 && (i + Math.floor(level / 5)) % 6 < 2
              ? 0.54
              : i % 2
                ? 0.91
                : 1.06
          colors.push(
            light * tint * 0.81,
            light * tint * 1.15,
            light * tint * 1.42,
          )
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
    mesh.name = ['Masonry terraces', 'Office towers', 'Rooftops and pavements'][
      type
    ]
    world.add(mesh)
  })
}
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
      function put(material, x, y, d, w, h, l, color, rot = 0) {
        if (!groups.has(material)) groups.set(material, [])
        groups.get(material).push([side * x, y, z + d, w, h, l, color, rot])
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
        box(x + a * 0.12, 4.66, 0, 0.46, 0.19, 16, trim)
        box(x, 4.07, 0, 0.28, 1.06, 16, paint, true)
        panel(x + a * 0.18, 4.07, 0, 8, 1, a, signs[brand])
        for (const b of [-1, 1]) {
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
            box(
              x - a * 1.5,
              0.94 + height / 2,
              b * 5 + j * 0.76,
              0.5,
              height,
              0.51,
              [0xb87552, 0x9b3528, 0x4a6353, 0xdec89e, 0x283344][j + 2],
            )
          }
        }
        box(18.5, 1.2, a * 7.2, 17, 2.4, 0.75, 0x533620, true)
        for (let j = -1; j <= 1; j++)
          put(
            shelves,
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
          box(18.5 + j * 2, 1.44, a * 4, 1, 0.5, 0.7, paint)
        }
      }
      box(18.5, 0.025, 0, 19, 0.05, 15.8, 0x99734f)
    }
  const transform = new T.Object3D(),
    color = new T.Color()
  for (const [material, list] of groups) {
    const mesh = new T.InstancedMesh(
      list[0][5] === 0 ? board : cube,
      material,
      list.length,
    )
    list.forEach(([x, y, z, w, h, l, col, rot], id) => {
      transform.position.set(x, y, z)
      transform.rotation.y = rot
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
// Metre-scale street furniture for the central shopping district.
function addStreet() {
  let state = 524
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647
  const boxes = [],
    poles = [],
    leaves = []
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
  function batch(data, geometry) {
    const mesh = new T.InstancedMesh(
      geometry,
      new T.MeshLambertMaterial(),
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
    mesh.castShadow = mesh.receiveShadow = true
    world.add(mesh)
  }
  // Draw a tile of aggregate, tyre wear and repaired seams, or flagstones.
  function surface(paving) {
    const c = document.createElement('canvas')
    c.width = c.height = 768
    const g = c.getContext('2d'),
      pixels = g.createImageData(768, 768)
    for (let y = 0, i = 0; y < 768; y++)
      for (let x = 0; x < 768; x++, i += 4) {
        const wear = Math.pow(Math.sin(((x - 115) * Math.PI) / 384), 6)
        const grey =
          (paving ? 155 : 66 - 12 * wear) +
          (random() - 0.5) * (paving ? 22 : 40) +
          4 * Math.cos(x * 0.07) * Math.sin(y * 0.14)
        pixels.data.set(
          [grey + (paving ? 6 : -3), grey, grey + (paving ? -6 : 4), 255],
          i,
        )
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
    for (let k = 0; k < 2; k++)
      box(s * (4.64 + k * 0.17), 0.015, -5, 0.084, 0.008, 510, yellow)
    for (let z = -259; z < 250; z += 2)
      box(s * 5.05, 0.026, z, 0.22, 0.034, 1.98, 0xbcb7a9)
    for (let z = -247; z < 246; z += 24) {
      const x = s * 5.26
      if (Math.abs(z - 48) < 3 || Math.abs(z - 16) < 3) continue
      wall(x, 3, z, 0.2, 6, 0.2)
      rod(x, 3, z, 0.066, 6, dark)
      rod(x, 0.62, z, 0.13, 1.24, black)
      rod(x, 1.2, z, 0.15, 0.09, dark)
      rod(x - s * 0.65, 6, z, 0.048, 1.45, dark, 0, Math.PI / 2)
      box(x - s * 1.5, 6, z, 0.82, 0.14, 0.38, dark)
      box(x - s * 1.5, 5.92, z, 0.7, 0.05, 0.32, 0xffefc4)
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
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 92
  const g = canvas.getContext('2d')
  g.fillStyle = '#101519'
  g.fillRect(0, 0, 512, 92)
  g.fillStyle = '#fff5cf'
  g.font = 'bold 57px Arial'
  g.fillText('Waterloo', 20, 66)
  g.font = 'bold 77px Arial'
  g.fillText('76', 395, 72)
  const signage = new T.CanvasTexture(canvas)
  signage.colorSpace = T.SRGBColorSpace
  const signMaterial = new T.MeshBasicMaterial({ map: signage })
  function bus(x, z, dir) {
    const red = 0xc31825,
      glass = 0x22333d
    wall(x, 2.15, z, 2.53, 4.3, 11.2)
    box(x, 2.31, z, 2.5, 3.93, 11.2, red)
    box(x, 4.31, z, 2.38, 0.09, 11.02, 0xa53237)
    box(x, 4.415, z - 0.95, 1.62, 0.16, 3.8, 0x7d8080)
    box(x, 0.39, z, 2.53, 0.22, 11.23, black)
    for (const height of [1.68, 3.46]) {
      box(x, height, z, 2.52, 1.19, 11.23, black)
      for (const s of [-1, 1]) {
        for (let i = -4; i <= 4; i++)
          box(x + 1.266 * s, height, z + i * 1.214, 0.024, 1.08, 1.16, glass)
        box(x, height, z + 5.62 * s, 2.36, 1.075, 0.04, glass)
      }
    }
    for (const s of [-1, 1]) {
      const side = x + s * 1.26
      for (const axle of [-3.5, 3.12]) {
        rod(side, 0.54, z + dir * axle, 0.53, 0.17, black, 0, Math.PI / 2)
        rod(
          side + s * 0.1,
          0.54,
          z + dir * axle,
          0.305,
          0.05,
          0x797c79,
          0,
          Math.PI / 2,
        )
        rod(
          side + s * 0.14,
          0.54,
          z + dir * axle,
          0.155,
          0.044,
          dark,
          0,
          Math.PI / 2,
        )
      }
      box(x + s * 0.9, 0.68, z + dir * 5.62, 0.39, 0.17, 0.046, 0xffefd1)
      box(x + s * 1.32, 2.5, z + dir * 5.49, 0.22, 0.4, 0.18, black)
      box(side, 2.59, z, 0.055, 0.48, 8.75, 0xe9e2cf)
    }
    for (const off of [0.25, 4.55])
      for (const k of [-0.31, 0.31]) {
        box(x + dir * 1.29, 1.38, z + dir * (off + k), 0.06, 2.08, 0.62, black)
        box(
          x + dir * 1.332,
          1.39,
          z + dir * (off + k),
          0.035,
          1.92,
          0.51,
          glass,
        )
      }
    const sign = new T.Mesh(new T.PlaneGeometry(2.21, 0.397), signMaterial)
    sign.position.set(x, 2.57, z + 5.624 * dir)
    sign.rotation.y = dir === 1 ? 0 : Math.PI
    world.add(sign)
  }
  bus(3.55, -37, 1)
  bus(-3.55, 79, -1)
  bus(-3.55, -158, -1)
  bus(3.55, 188, 1)
  batch(boxes, new T.BoxGeometry())
  batch(poles, new T.CylinderGeometry(1, 1, 1, 12))
  batch(leaves, new T.IcosahedronGeometry(1, 0))
}
// Metre-scale pedestrians. Bodies are lofted through horizontal ellipses.
// Draw calls scale with the number of shapes, independently of crowd size.
function addPeople() {
  const tau = 2 * Math.PI,
    paint = new T.Color(),
    pivot = new T.Object3D()
  const mat = new T.MeshStandardMaterial({ roughness: 0.86 })
  function loft(rows) {
    const v = [],
      ix = [],
      n = 16
    rows.forEach(([y, w, d, z = 0], j) => {
      for (let i = 0; i < n; i++) {
        v.push(w * Math.sin((i * tau) / n), y, z + d * Math.cos((i * tau) / n))
        if (j) {
          const a = (j - 1) * n + i,
            b = (j - 1) * n + ((i + 1) % n)
          ix.push(a, b, a + n, b, b + n, a + n)
        }
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    g.setIndex(ix)
    g.computeVertexNormals()
    return g
  }
  const meshes = []
  function pool(g, size, material = mat) {
    const m = new T.InstancedMesh(g, material, size)
    m.frustumCulled = false
    m.receiveShadow = true
    m.count = 0
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    world.add(m)
    meshes.push(m)
    return m
  }
  const ball = pool(new T.SphereGeometry(1, 12, 9), 10800)
  const limb = pool(
    loft([
      [-0.55, 0, 0],
      [-0.51, 0.69, 0.72],
      [-0.45, 0.76, 0.71],
      [-0.12, 0.94, 0.96],
      [0.29, 1, 1],
      [0.46, 0.89, 0.9],
      [0.55, 0, 0],
    ]),
    3500,
  )
  const body = pool(
    loft([
      [0, 0, 0],
      [0.015, 0.197, 0.144],
      [0.09, 0.192, 0.142],
      [0.24, 0.17, 0.13],
      [0.38, 0.19, 0.148, 0.01],
      [0.48, 0.194, 0.124],
      [0.53, 0.15, 0.1],
      [0.56, 0.08, 0.082],
      [0.567, 0, 0],
    ]),
    300,
  )
  const head = pool(
    loft([
      [-0.118, 0, 0, 0.068],
      [-0.112, 0.038, 0.045, 0.048],
      [-0.08, 0.062, 0.076, 0.02],
      [-0.038, 0.075, 0.097],
      [0.018, 0.079, 0.099],
      [0.075, 0.073, 0.085, -0.008],
      [0.109, 0.044, 0.059, -0.008],
      [0.123, 0, 0],
    ]),
    300,
  )
  const shadow = pool(
    new T.SphereGeometry(1, 12, 5),
    300,
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.29,
      depthWrite: false,
    }),
  )
  const footballTexture = document.createElement('canvas')
  footballTexture.width = 256
  footballTexture.height = 128
  const brush = footballTexture.getContext('2d')
  brush.fillStyle = '#fff7da'
  brush.fillRect(0, 0, 256, 128)
  brush.fillStyle = '#19263a'
  for (let j = 0; j < 4; j++)
    for (let k = -1; k < 6; k++) {
      brush.beginPath()
      for (let a = 0; a < 5; a++)
        brush.lineTo(
          (k + 0.5 * (j % 2)) * 51.2 + 12 * Math.cos((a * tau) / 5),
          16 + j * 32 + 11 * Math.sin((a * tau) / 5),
        )
      brush.closePath()
      brush.fill()
    }
  const leather = new T.CanvasTexture(footballTexture)
  leather.colorSpace = T.SRGBColorSpace
  const footballs = pool(
    new T.SphereGeometry(1, 20, 14),
    32,
    new T.MeshStandardMaterial({ map: leather }),
  )
  const block = pool(new T.BoxGeometry(), 1050)
  const people = Array.from({ length: 90 }, (_, i) => {
    const side = i % 2 ? 1 : -1,
      dir = i % 4 < 2 ? 1 : -1
    return {
      side,
      dir,
      x: side * 6 + dir * 0.44 + 0.1 * Math.sin(i * 5),
      z: (Math.floor(i / 4) * 28.4 + (i % 4) * 6.3 + 4) % 400,
      speed: 1.08 + ((i * 7) % 13) / 24,
      scale: 0.925 + ((i * 13) % 15) * 0.009,
      coat: [
        0x35566c, 0x232634, 0x824433, 0x364637, 0xb9976a, 0x5c2031, 0x41445a,
        0x22201f, 0xa65921,
      ][i % 9],
      skin: [
        0xaa7050, 0xe4b18d, 0x794431, 0xe9be9e, 0xc69066, 0x90593d, 0xe1ad8e,
      ][i % 7],
      hair: [0x39251e, 0x1a1515, 0x211816, 0x402e20, 0x9b7851, 0x5c3925][i % 6],
      pants: [0x253242, 0x222733, 0x46403c, 0x3d5169, 0x1d2024][i % 5],
    }
  })
  return function updatePeople(t, p) {
    meshes.forEach((m) => (m.count = 0))
    people.forEach((person, i) => pose(person, i))
    const local = []
    for (const route of districtLife.nearby(p)) {
      const { x, z, dx, dz, job, offset, pace } = route
      if (Math.abs(x - p.x) > 160 + dx || Math.abs(z - p.z) > 160 + dz) continue
      const length = Math.hypot(dx, dz),
        running = job === 'run'
      const speed = running ? pace * 2.14 : pace
      const duration = (2 * length) / speed
      const lap = duration + (running ? 0.15 : 1.8 + (offset % 4))
      const phase = (t + offset) % (lap * 2),
        sign = phase < lap ? 1 : -1
      const u = phase % lap
      const progress = length ? sign * (2 * Math.min(1, u / duration) - 1) : 0
      let X = x + dx * progress,
        Z = z + dz * progress
      if (route.detour)
        Z += 2.6 * T.MathUtils.smoothstep(7 - Math.abs(X - x), 0, 4)
      if (job === 'buy') {
        const q = Math.max(0, Math.abs(((t + offset) % 14) - 7) - 3)
        X += q * 1.2
        Z += Math.min(0.8, q * 0.72)
      }
      const distance = (X - p.x) ** 2 + (Z - p.z) ** 2 + p.y * p.y
      if (distance < 155 ** 2)
        local.push({
          route,
          X,
          Z,
          distance,
          sign,
          walking: u < duration,
          advance: speed * Math.min(u, duration),
        })
    }
    local.sort((a, b) => a.distance - b.distance)
    for (const entry of local.slice(0, 220)) {
      const id = entry.route.id
      pose(people[id % people.length], id + 90, entry)
    }
    function pose(
      { dir, x, z, speed, scale, coat, skin, hair, pants },
      i,
      entry,
    ) {
      let advance = t * speed,
        Z = dir * (((z + advance + 200) % 400) - 200),
        heading = dir === 1 ? 0 : Math.PI
      let moving = 1,
        base = 0.025,
        bag = false,
        shop = false,
        kick = 0
      const route = entry?.route,
        job = route?.job
      const football = i < 4 || job === 'play',
        dog = (i >= 4 && i < 16) || job === 'dog',
        shopper = (i >= 16 && i < 32) || (i >= 56 && !entry)
      const jog = job === 'run',
        photo = job === 'photo',
        chat = job === 'chat'
      if (entry) {
        x = entry.X
        Z = entry.Z
        base = route.base
        moving = entry.walking ? 1 : 0
        advance = entry.advance
        heading = Math.atan2(route.dx * entry.sign, route.dz * entry.sign)
        bag = job === 'bag'
        if (job === 'wait' || chat)
          heading = (-route.sign * Math.PI) / 2 + 0.12 * Math.sin(t + i)
        if (photo) heading = route.sign === 1 ? Math.PI : 0
        if (job === 'vendor') {
          heading = 0
          shop = true
        }
        if (job === 'buy') {
          const q = (t + route.offset) % 14
          heading = q < 4 ? -Math.PI / 2 : q < 10 ? Math.PI : Math.PI / 2
          shop = q >= 4 && q < 10
          moving = shop ? 0 : 1
          advance = Math.min(q, 4) + Math.max(0, q - 10)
          bag = q > 8
        }
        if (jog) {
          advance *= 0.74
          coat = [0x17b697, 0xf15a34, 0x2b538a, 0x913c7a][i % 4]
        }
      }
      // Two pairs pass a ball across the grass. The receiver steps into each pass.
      if (football) {
        const side = route?.sign ?? (i % 2 ? 1 : -1),
          lane = route ? 0 : Math.floor(i / 2),
          cx = route?.x ?? -99
        const clock = t / 1.85 + lane * 0.51 + (route?.offset || 0),
          cycle = clock % 2
        const contact =
          side < 0 ? Math.min(cycle, 2 - cycle) : Math.abs(cycle - 1)
        kick = Math.max(0, 1 - contact * 6)
        x = cx + side * (5.8 + 0.35 * Math.sin(contact * Math.PI))
        Z = (route?.z ?? -92 - 19 * lane) + 0.12
        heading = (-side * Math.PI) / 2
        base = route?.base ?? 0.2
        coat = side < 0 ? 0xca2b40 : 0x137bd6
        pants = 0x152944
        moving = 0.14
        advance = t * 1.8
        if (side === -1) {
          const u = clock % 1
          pivot.position.set(
            cx + (cycle < 1 ? 1 : -1) * (u - 0.5) * 10.6,
            base + 0.12 + 1.4 * u * (1 - u),
            Z - 0.12,
          )
          pivot.rotation.set(0, 0, t * 6)
          pivot.scale.setScalar(0.115)
          pivot.updateMatrix()
          footballs.setMatrixAt(footballs.count, pivot.matrix)
          footballs.setColorAt(footballs.count++, paint.setHex(0xffffff))
        }
      } else if (shopper) {
        // Follow a door, counter and exit route. Pick up the bag after browsing.
        const side = i % 2 ? 1 : -1,
          row = 16 * (((((i < 56 ? i - 16 : i - 40) >> 1) * 7 + 15) % 25) - 12)
        const u = (t + (i - 17) * 2.7 + 36) % 36
        const path = [
          [0, 6.3, -6],
          [5, 6.3, 0],
          [14, 17, 0],
          [16, 17, 2.85],
          [21, 17, 2.85],
          [23, 17, 0.68],
          [32, 7.3, 0.68],
          [36, 6.3, -6],
        ]
        let j = 0
        while (path[j + 1][0] < u) j++
        const [a, b, c] = path[j],
          [end, d, e] = path[j + 1],
          q = (u - a) / (end - a)
        x = side * (b + (d - b) * q)
        Z = row + c + (e - c) * q
        base = Math.abs(x) > 9 ? 0.055 : 0.025
        shop = j === 3
        bag = u >= 20.4
        heading = shop ? 0 : Math.atan2(side * (d - b), e - c)
        moving = shop ? 0 : 1
        advance = 1.2 * (u - Math.min(5, Math.max(0, u - 16)))
      } else if (dog && !entry) {
        const side = i % 2 ? 1 : -1
        x = side * 6.5
        const walk = (t + (i - 5) * 4 + 60) % 60
        const u = walk < 30 ? walk : 60 - walk
        Z = Math.floor((i - 4) / 2) * 48 - 126 + 1.26 * Math.min(27, u)
        if (i <= 5) Z += 184
        moving = u < 27 ? 1 : 0
        heading = walk < 30 ? 0 : Math.PI
        advance = u * 1.26
      }
      const dist = (x - p.x) ** 2 + (Z - p.z) ** 2 + p.y * p.y
      if (dist > 160 * 160) return
      if (dist > 58 ** 2) {
        // Small projected silhouettes keep distant crowds inexpensive.
        pivot.rotation.set(0, heading, 0)
        for (const [dy, h, c] of [
          [0.43, 0.84, pants],
          [1.14, 0.64, coat],
          [1.59, 0.23, hair],
        ]) {
          pivot.position.set(x, base + dy * scale, Z)
          pivot.scale.set(dy > 1.5 ? 0.18 : 0.36, h * scale, 0.24)
          pivot.updateMatrix()
          block.setMatrixAt(block.count, pivot.matrix)
          block.setColorAt(block.count++, paint.setHex(c))
        }
        return
      }
      const phase = (tau * advance) / (1.46 * scale) + i,
        hip =
          0.903 +
          (jog ? 0.072 * Math.abs(Math.sin(phase)) : 0) -
          0.022 * Math.cos(2 * phase) * moving,
        sway = 0.021 * Math.sin(phase) * moving
      const cos = Math.cos(heading),
        sin = Math.sin(heading)
      const dark = 0x201c1d,
        shoe = i % 3 ? dark : 0xe3e1d7,
        scarf = [0x8d3536, 0x234853, 0xd4b992, 0x62636c][i % 4]
      function put(m, X, Y, D, w, h, d, color, angle = 0, roll = 0) {
        pivot.position.set(
          x + (cos * X + sin * D) * scale,
          base + Y * scale,
          Z + (cos * D - sin * X) * scale,
        )
        pivot.rotation.set(angle, heading, roll, 'YXZ')
        pivot.scale.set(w * scale, h * scale, d * scale)
        pivot.updateMatrix()
        m.setMatrixAt(m.count, pivot.matrix)
        m.setColorAt(m.count++, paint.setHex(color))
      }
      function segment(X, y1, z1, y2, z2, r, c) {
        put(
          limb,
          X,
          (y1 + y2) / 2,
          (z1 + z2) / 2,
          r,
          Math.hypot(y1 - y2, z1 - z2),
          r,
          c,
          Math.atan2(z1 - z2, y1 - y2),
        )
      }
      if (dog) {
        const fur = i % 3 === 0 ? 0x54382b : i % 3 === 1 ? 0xc28548 : 0xceb99b
        const step = phase * 1.75,
          dx = 0.86,
          dz = 0.68 + 0.14 * Math.sin(t * 2),
          h = 0.42 + 0.021 * moving * Math.cos(step * 2)
        put(ball, dx, h, dz, 0.154, 0.17, 0.36, fur)
        put(ball, dx, h + 0.16, dz + 0.29, 0.142, 0.157, 0.153, fur)
        put(ball, dx, h + 0.1, dz + 0.43, 0.095, 0.072, 0.115, 0xd9b38a)
        put(ball, dx, h + 0.13, dz + 0.523, 0.052, 0.041, 0.045, dark)
        put(ball, dx, h + 0.07, dz + 0.22, 0.158, 0.035, 0.15, 0xd33529)
        put(
          ball,
          dx + 0.08 * Math.sin(t * 7),
          h + 0.126,
          dz - 0.37,
          0.039,
          0.042,
          0.2,
          fur,
          0.81,
        )
        for (const a of [-1, 1]) {
          put(
            ball,
            dx + a * 0.13,
            h + 0.135,
            dz + 0.27,
            0.05,
            0.125,
            0.068,
            0x563627,
          )
          put(
            ball,
            dx + a * 0.061,
            h + 0.18,
            dz + 0.414,
            0.019,
            0.018,
            0.019,
            dark,
          )
          for (const b of [-1, 1]) {
            const reach = Math.sin(step) * a * b * moving
            segment(
              dx + a * 0.096,
              h - 0.03,
              dz + b * 0.203,
              0.045 + 0.08 * Math.max(0, reach),
              dz + b * 0.203 + 0.139 * reach,
              0.053,
              fur,
            )
          }
        }
        for (let k = 0; k < 24; k++) {
          const q = k / 23
          put(
            ball,
            0.24 + (dx - 0.24) * q,
            0.79 + q * (h + 0.12 - 0.79) - 0.5 * q * (1 - q),
            0.12 + q * (dz + 0.11),
            0.021,
            0.018,
            0.029,
            0xaa3325,
          )
        }
      }
      const Y = hip + 0.72
      put(shadow, 0, 0.012, 0, 0.26, 0.008, 0.405, 0x08090b)
      put(body, sway, hip - 0.066, 0, i % 3 === 0 ? 0.92 : 1, 1, 1, coat, 0.05)
      put(ball, sway, Y - 0.143, 0.033, 0.062, 0.103, 0.059, skin)
      put(head, sway, Y, 0.04, 1, 1, 1, skin)
      put(ball, sway, Y + 0.073, 0.017, 0.086, 0.068, 0.11, hair)
      put(ball, sway, Y + 0.012, -0.014, 0.085, 0.104, 0.068, hair)
      if (i % 3 === 0)
        put(ball, sway, Y - 0.04, -0.046, 0.098, 0.168, 0.067, hair)
      if (i % 2 === 0) {
        put(ball, sway, Y - 0.155, 0.033, 0.117, 0.063, 0.116, scarf)
        put(
          ball,
          sway + 0.055,
          Y - 0.29,
          0.171,
          0.047,
          0.174,
          0.023,
          scarf,
          -0.12,
        )
      }
      if (i % 4 === 1)
        put(ball, sway, hip + 0.26, -0.161, 0.154, 0.224, 0.098, pants)
      for (let side of [-1, 1]) {
        const a = phase + (side > 0 ? Math.PI : 0),
          u = (a / tau) % 1
        // Plant each foot for half a stride and bend the knee during recovery.
        const swing = Math.max(0, -Math.sin(a)),
          az =
            moving *
              (u < 0.5
                ? 0.365 - u * 1.46
                : -0.365 + 0.73 * (2 * u - 1) ** 2 * (5 - 4 * u)) +
            (side === 1 ? 0.48 * kick : 0)
        const ay =
            0.082 + 0.137 * swing * moving + (side === 1 ? 0.22 * kick : 0),
          reach = Math.hypot(hip - ay, az)
        const bend = Math.sqrt(Math.max(0.0009, 0.455 ** 2 - reach ** 2 / 4))
        const ky = (hip + ay) / 2 + (bend * az) / reach,
          kz = az * 0.5 + (bend * (hip - ay)) / reach
        const lx = side * 0.099 + sway * 0.4
        segment(lx, hip, 0, ky, kz, 0.092, pants)
        segment(lx, ky, kz, ay, az, 0.072, pants)
        put(
          ball,
          lx,
          ay - 0.024,
          az + 0.052,
          0.062,
          0.058,
          0.139,
          shoe,
          0.46 * swing,
        )
        const sx = sway + side * 0.201,
          ez = -0.024 - 0.15 * Math.cos(a) * moving,
          wz = photo
            ? 0.34
            : jog
              ? 0.23 + ez
              : dog && side > 0
                ? 0.12
                : shop
                  ? 0.4
                  : 2 * ez + 0.106,
          wy = photo
            ? 1.5
            : jog
              ? 1.17 + 0.11 * Math.sin(a)
              : chat && side === 1
                ? 1.1 + 0.14 * Math.sin(t * 3 + i)
                : shop
                  ? 1.18 + 0.07 * Math.sin(t * 4)
                  : hip - 0.112 + 0.06 * Math.cos(a) ** 2
        if (photo && side === 1)
          put(block, 0, 1.51, 0.35, 0.36, 0.16, 0.05, 0x212535)
        if (bag && side === 1) {
          put(
            block,
            sx + 0.084,
            wy - 0.37,
            wz,
            0.18,
            0.37,
            0.32,
            i % 2 ? 0xe3b068 : 0x57968a,
          )
          for (const sign of [-1, 1])
            segment(
              sx + 0.04,
              wy - 0.04,
              wz,
              wy - 0.21,
              wz + 0.1 * sign,
              0.012,
              0x6b4621,
            )
        }
        put(ball, sx, hip + 0.36, 0.018, 0.084, 0.114, 0.095, coat)
        segment(sx, hip + 0.403, 0.014, hip + 0.133, ez, 0.082, coat)
        segment(sx, hip + 0.133, ez, wy, wz, 0.068, coat)
        put(ball, sx, wy - 0.046, wz + 0.011, 0.036, 0.083, 0.046, skin)
        if (dist < 22 ** 2) {
          put(
            ball,
            sway + side * 0.077,
            Y - 0.028,
            0.034,
            0.013,
            0.027,
            0.017,
            skin,
          )
          put(
            ball,
            sway + side * 0.031,
            Y - 0.007,
            0.131,
            0.012,
            0.005,
            0.005,
            dark,
          )
          put(
            ball,
            sway + side * 0.031,
            Y + 0.007,
            0.131,
            0.019,
            0.004,
            0.004,
            hair,
            0,
            side * -0.12,
          )
          if (i % 5 === 0)
            put(
              ball,
              sway + side * 0.032,
              Y - 0.006,
              0.134,
              0.03,
              0.021,
              0.008,
              0x22222b,
            )
        }
      }
      if (dist < 22 ** 2) {
        put(ball, sway, Y - 0.037, 0.139, 0.013, 0.025, 0.015, skin, -0.32)
        put(ball, sway, Y - 0.075, 0.137, 0.021, 0.003, 0.003, 0x833f35)
        put(ball, sway, Y - 0.361, 0.163, 0.004, 0.183, 0.009, dark, -0.12)
      }
    }
    for (const m of meshes)
      if (m.count) {
        m.instanceMatrix.needsUpdate = true
        m.instanceColor.needsUpdate = true
      }
  }
}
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
// Quadcopter in metres. Bake the small rigid fittings into a single hull.
function addDrone() {
  const drone = new T.Group(),
    gimbal = new T.Group()
  drone.add(gimbal)
  world.add(drone)
  const shell = 0x394554,
    carbon = 0x171d27,
    metal = 0x8794a3,
    black = 0x080e17,
    orange = 0xf56b1c
  const paint = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.44,
    metalness: 0.32,
  })
  const unlit = new T.MeshBasicMaterial({ vertexColors: true })
  const body = [],
    bulbs = [],
    camParts = []
  function piece(target, g, c, x, y, z, rx = 0, ry = 0, rz = 0) {
    g.rotateX(rx)
    g.rotateY(ry)
    g.rotateZ(rz)
    g.translate(x, y, z)
    target.push([g.index ? g.toNonIndexed() : g, new T.Color(c)])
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
      colour = []
    for (const [g, c] of target) {
      pos.push(...g.attributes.position.array)
      normal.push(...g.attributes.normal.array)
      for (let n = 0; n < g.attributes.position.count; n++)
        colour.push(c.r, c.g, c.b)
      g.dispose()
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colour, 3))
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
  panel(0x57606b, [
    [-0.043, 0.051, 0.038, 0.004],
    [0.08, 0.052, 0.04, 0.007],
    [0.117, 0.045, 0.036, 0.006],
  ])
  box(body, orange, 0, 0.055, -0.07, 0.069, 0.003, 0.009)
  box(body, black, 0, 0.009, 0.141, 0.068, 0.034, 0.007)
  for (let n = -1; n <= 1; n++)
    box(body, metal, 0, 0.006 + n * 0.008, 0.146, 0.059, 0.002, 0.003)
  for (let n = 0; n < 4; n++)
    box(bulbs, 0x65ffd5, (n - 1.5) * 0.012, 0.031, 0.142, 0.008, 0.004, 0.004)
  const rotors = [],
    discGeo = new T.RingGeometry(0.014, 0.117, 96, 1)
  // Concentric translucent tips and swept twin blades share one texture.
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')
  ctx.translate(128, 128)
  for (let i = 16; i <= 128; i++) {
    ctx.strokeStyle = i > 120 ? 'rgba(255,149,56,.46)' : 'rgba(14,22,32,.16)'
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
  for (const s of [-1, 1]) {
    for (const end of [-1, 1]) {
      const x = 0.203 * s,
        z = 0.161 * end,
        angle = -s * end * 0.627
      for (const [k, w, col] of [
        [0.5, 0.214, carbon],
        [0.5, 0.202, shell],
        [0.78, 0.018, orange],
        [0.9, 0.044, carbon],
      ]) {
        box(
          body,
          col,
          s * (0.034 + 0.169 * k),
          col === carbon ? 0.001 : 0.012,
          end * (0.039 + 0.122 * k),
          w,
          0.024,
          col === orange ? 0.036 : 0.033,
          0,
          angle,
        )
      }
      tube(body, carbon, x, 0.011, z, 0.031, 0.05)
      tube(body, metal, x, 0.034, z, 0.029, 0.009)
      tube(body, black, x, 0.047, z, 0.025, 0.018)
      tube(body, orange, x, 0.055, z, 0.0255, 0.004)
      tube(body, carbon, x, 0.066, z, 0.014, 0.019)
      tube(body, metal, x, 0.077, z, 0.007, 0.004)
      tube(bulbs, end === 1 ? 0xff4228 : 0x70ffe0, x, -0.009, z, 0.0315, 0.008)
      box(body, carbon, x, -0.047, z, 0.018, 0.074, 0.024, -end * 0.18)
      box(body, black, x, -0.085, z + end * 0.007, 0.022, 0.009, 0.041)
      const prop = new T.Mesh(discGeo, blur)
      prop.position.set(x, 0.066, z)
      prop.rotation.x = -Math.PI / 2
      drone.add(prop)
      rotors.push([prop, s * end])
    }
    box(
      body,
      orange,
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
  const update = function (t, p, v, yaw) {
    const forward = v.x * Math.sin(yaw) - v.z * Math.cos(yaw)
    const right = v.x * Math.cos(yaw) + v.z * Math.sin(yaw)
    drone.position.copy(p)
    drone.rotation.set(
      -Math.atan(forward * 0.025) + 0.009 * Math.sin(t * 3),
      -yaw,
      -Math.atan(right * 0.028) + 0.008 * Math.cos(t * 4),
      'YXZ',
    )
    gimbal.rotation.x = -0.1 - drone.rotation.x
    gimbal.rotation.z = -drone.rotation.z
    for (const [prop, dir] of rotors) prop.rotation.z = dir * t * 41
  }
  update.mesh = drone
  return update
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
// Emissive accents are batched and only drawn at night.
function addNightLights() {
  const accents = new T.Group()
  world.add(accents)
  const lamps = [],
    temp = new T.Object3D()
  function lamp(x, y, z, w, h, d, color) {
    lamps.push([x, y, z, w, h, d, color])
  }
  for (const radius of [60, 63]) {
    const ring = new T.Mesh(
      new T.TorusGeometry(radius, 0.62, 6, 160),
      new T.MeshBasicMaterial({ color: 0xe295ff }),
    )
    ring.position.set(130, 70, -572.6)
    accents.add(ring)
  }
  for (let i = 0; i < 128; i++) {
    const a = (i * Math.PI) / 64
    lamp(130 + 63 * Math.cos(a), 70 + 63 * Math.sin(a), -571, 1, 1, 1, 0xffccff)
  }
  for (let x = -2200; x <= 2200; x += 20)
    for (const z of [-258.8, -541.2]) {
      if (Math.abs(x) > 15 && Math.abs(x - 1190) > 17)
        lamp(x, 5, z, 0.66, 1, 0.66, 0xffd597)
    }
  for (const s of [-1, 1])
    for (let z = -270; z >= -540; z -= 20)
      lamp(s * 11.6, 5, z, 0.6, 1, 0.6, 0xffefb6)
  const bulbs = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial(),
    lamps.length,
  )
  lamps.forEach(([x, y, z, w, h, d, c], i) => {
    temp.position.set(x, y, z)
    temp.scale.set(w, h, d)
    temp.updateMatrix()
    bulbs.setMatrixAt(i, temp.matrix)
    bulbs.setColorAt(i, new T.Color(c))
  })
  accents.add(bulbs)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d'),
    grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, '#ffffff')
  grad.addColorStop(0.2, '#ffffff55')
  grad.addColorStop(1, '#ffffff00')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  const dots = new T.BufferGeometry().setFromPoints(
    lamps.map((a) => new T.Vector3(...a.slice(0, 3))),
  )
  dots.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      lamps.flatMap((a, i) => new T.Color(i < 128 ? 0xac24ff : a[6]).toArray()),
      3,
    ),
  )
  accents.add(
    new T.Points(
      dots,
      new T.PointsMaterial({
        size: 10,
        map: new T.CanvasTexture(canvas),
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    ),
  )
  const hemi = world.children.find((o) => o.isHemisphereLight)
  const day = hemi.color.clone(),
    ground = hemi.groundColor.clone()
  // Give landmark stonework warm floodlighting, and light selected windows.
  const seen = new Set()
  world.traverse((o) => {
    const m = o.material
    if (
      !m ||
      !o.isInstancedMesh ||
      seen.has(m) ||
      !(m.isMeshStandardMaterial || m.isMeshLambertMaterial)
    )
      return
    seen.add(m)
    const compile = m.onBeforeCompile,
      cache = m.customProgramCacheKey()
    m.customProgramCacheKey = () => cache + '-dusk'
    m.onBeforeCompile = function (shader, r) {
      compile.call(m, shader, r)
      shader.uniforms.night = night
      shader.vertexShader =
        'varying vec3 districtPos;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\n districtPos=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;',
        )
      shader.fragmentShader =
        'varying vec3 districtPos; uniform float night;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
    if(night>.5){
      vec3 q=districtPos;
      if(q.x< -42.&&q.x> -342.&&q.z< -151.&&q.z> -260.&&q.y>1.)
        outgoingLight+=diffuseColor.rgb*vec3(1.68,.89,.25)*(.65+.35*cos(q.x*.58));
      if(q.x>60.&&q.x<200.&&q.z< -567.&&q.z> -605.&&q.y>5.)
        outgoingLight+=diffuseColor.rgb*vec3(.91,.09,1.75);
      if(abs(q.x-1190.)<20.&&q.z< -260.&&q.z> -540.)
        outgoingLight+=diffuseColor.rgb*vec3(.55,.66,.95);
      if(q.y>4.&&diffuseColor.b>diffuseColor.r*1.19&&diffuseColor.b<.4){
        vec3 tile=floor(q/vec3(3.,3.6,3.));
        if(fract(sin(dot(tile,vec3(31.,17.,61.)))*4321.)>.64)outgoingLight+=vec3(.56,.32,.13);
      }
    }
    #include <opaque_fragment>`,
        )
    }
  })
  return function setNight(enabled) {
    night.value = enabled ? 1 : 0
    accents.visible = enabled
    sunlight.intensity = enabled ? 0.48 : 2.65
    sunlight.color.setHex(enabled ? 0xb2cffa : 0xffe2b9)
    hemi.intensity = enabled ? 0.89 : 1.97
    if (enabled) {
      hemi.color.setHex(0x91abeb)
      hemi.groundColor.setHex(0x756582)
    } else {
      hemi.color.copy(day)
      hemi.groundColor.copy(ground)
    }
    world.fog.color.setHex(enabled ? 0x392e51 : 0xd8dee0)
    el('light').textContent = enabled ? 'N · Daylight' : 'N · Night'
  }
}
// City parcels supply their real pavement limits. Only nearby routes need posing.
const neighbourhoods = [],
  bridges = [-1850, -1100, -510, 0, 550, 1190, 1980]
function buildNeighbourhoods() {
  let state = 741712
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647
  const hubs = new Map()
  function district(x, z) {
    const key = Math.floor(x / 100) * 1000 + Math.floor(z / 100)
    if (!hubs.has(key)) hubs.set(key, { routes: [], props: [] })
    return hubs.get(key)
  }
  function route(x, z, dx, dz, job, base = 0.09, options = {}) {
    const id = ++total
    district(x, z).routes.push({
      x,
      z,
      dx,
      dz,
      job,
      base,
      id,
      offset: random() * 650,
      pace: 1.03 + random() * 0.56,
      ...options,
    })
  }
  function prop(x, y, z, w, h, d, c, type = 0) {
    district(x, z).props.push([x, y, z, w, h, d, c, type])
  }
  let total = 0,
    parks = 0,
    markets = 0
  function tree(x, z) {
    prop(x, 2.1, z, 0.35, 4.2, 0.35, 0x554334)
    for (let j = 0; j < 5; j++) {
      const a = j * 1.26
      prop(
        x + Math.cos(a),
        4.3 + random() * 1.7,
        z + Math.sin(a),
        1.65,
        1.8,
        1.65,
        [0x375638, 0x668449, 0x527244, 0x718653][j % 4],
        1,
      )
    }
    wall(x, 2, z, 0.35, 4, 0.35)
  }
  function kiosk(x, z) {
    markets++
    const awning = [0x147468, 0xaa3941, 0x344667, 0x985321][markets % 4]
    prop(x, 0.56, z, 3.8, 1, 1.35, 0x785541)
    prop(x, 1.1, z, 4, 0.12, 1.5, 0xc49268)
    for (let u = -4; u <= 4; u++) {
      const colour = u % 2 ? 0xffedd1 : awning
      prop(x + u * 0.5, 2.48, z, 0.5, 0.16, 2.28, colour)
      prop(x + u * 0.5, 2.32, z + 1.1, 0.5, 0.26, 0.07, colour)
      for (let j = 0; j < 3; j++) {
        const c = [0xc73e31, 0xfaba50, 0x93b63a][Math.floor((u + 4) / 3)]
        if (markets % 3 === 0) {
          prop(
            x + u * 0.39,
            1.21 + j * 0.102,
            z + 0.18,
            0.32,
            0.09,
            0.42,
            [0x304468, 0xeab344, 0xf4e6cb][(u + 4 + j) % 3],
          )
        } else if (markets % 3 === 1) {
          prop(x + u * 0.39, 1.3, z, 0.27, 0.28, 0.31, 0xb26747)
          prop(x + u * 0.39, 1.51, z + 0.12 * j, 0.145, 0.2, 0.15, 0x437548, 1)
          prop(x + u * 0.39, 1.66, z + 0.12 * j, 0.109, 0.105, 0.12, c, 1)
        } else prop(x + u * 0.39, 1.23, z + 0.18 * j, 0.15, 0.135, 0.15, c, 1)
      }
    }
    for (const a of [-1, 1])
      prop(x + a * 1.86, 1.73, z, 0.07, 1.55, 0.07, 0x342a28)
    wall(x, 1.27, z, 4, 2.54, 1.6)
    route(x, z - 1.13, 0, 0, 'vendor')
    route(x, z + 1.27, 0, 0, 'buy')
  }
  for (const { x, z, w, d, park } of neighbourhoods) {
    const cx = x + w / 2,
      cz = z + d / 2,
      hasKiosk = !park && random() < 0.3
    // Independent routes, with pedestrian traffic on all four edges.
    for (const a of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const role = random()
        route(
          cx,
          z + (a === 1 ? d + 1.3 : -1.3) + 0.49 * (j - 1),
          w * 0.48,
          0,
          role < 0.18
            ? 'dog'
            : role < 0.33
              ? 'run'
              : role < 0.58
                ? 'bag'
                : 'walk',
          0.09,
          { detour: hasKiosk && a === 1 },
        )
      }
      for (let j = 0; j < 2; j++)
        route(
          x + (a === 1 ? w + 1.35 : -1.35) + j * 0.47,
          cz,
          0,
          d * 0.48,
          random() < 0.2 ? 'dog' : 'walk',
        )
    }
    if (park) {
      parks++
      for (const a of [-1, 1]) {
        for (let j = 0; j < 5; j++)
          tree(cx + (j - 2) * w * 0.19, cz + a * (d / 2 - 4))
        route(cx, cz + a * d * 0.27, w * 0.38, 0, 'run', 0.16)
        route(cx + a * w * 0.32, cz, 0, d * 0.29, 'dog', 0.16)
      }
      const offset = random() * 6
      for (const sign of [-1, 1])
        route(cx, cz, 0, 0, 'play', 0.16, { sign, offset })
      for (const a of [-1, 1]) {
        prop(cx + a * 8, 0.18, cz, 0.09, 0.025, 8, 0xf1eee0)
        prop(cx, 0.18, cz + a * 4, 16, 0.025, 0.09, 0xf1eee0)
      }
    } else {
      if (hasKiosk) kiosk(cx, z + d + 1)
      for (const a of [-1, 1]) {
        const lx = x + w * (a < 0 ? 0.14 : 0.86)
        prop(lx, 2.55, z - 2.26, 0.095, 5, 0.095, 0x303941)
        prop(lx, 5, z - 2.26, 0.5, 0.42, 0.5, 0xffdfa3, 2)
        if (random() < 0.46) tree(lx, z + d + 2.73)
      }
      // Visitors waiting and talking outside the building.
      if (random() < 0.55)
        for (const a of [-1, 1])
          route(cx + a * 0.68, z - 0.21, 0, 0, 'chat', 0.09, { sign: a })
    }
  }
  for (const side of [-1, 1]) {
    for (let x = -2260; x < 2260; x += 64) {
      const z = -400 + side * 143
      for (let j = 0; j < 7; j++)
        route(
          x,
          z + ((j % 3) - 1) * 0.54,
          29,
          0,
          ['dog', 'bag', 'walk', 'run', 'walk', 'walk', 'run'][j],
          0.063,
        )
      if (bridges.every((b) => Math.abs(x - b) > 25))
        route(x, z - side * 1.13, 0, 0, 'photo', 0.063, { sign: side })
    }
    for (const x of bridges) {
      // Tower Bridge narrows under the arches.
      const edge = x === 1190 ? 4.55 : x === 0 ? 10 : 8.4
      for (let j = 0; j < 22; j++)
        route(
          x + side * (edge + ((j % 3) - 1) * 0.55),
          -400,
          0,
          136,
          j % 6 === 1 ? 'run' : j % 5 === 0 ? 'bag' : 'walk',
          0.015,
        )
    }
    for (let j = 0; j < 24; j++)
      route(
        side * (j % 2 ? 6 : 6.95),
        0,
        0,
        227,
        j % 5 === 1 ? 'run' : 'bag',
        0.03,
      )
    for (const z of [-158, -37, 79, 188]) {
      const sx = z === -37 || z === 188 ? 1 : -1
      route(sx * 5.63, z + side * 2.1, 0, 0, 'wait', 0.03, { sign: sx })
    }
    for (let j = 0; j < 14; j++)
      route(
        -99 + side * (40 + (j % 2)),
        -100,
        0,
        30,
        j % 4 === 0 ? 'dog' : 'walk',
        0.17,
      )
  }
  const dummy = new T.Object3D()
  const meshes = [
    new T.BoxGeometry(),
    new T.IcosahedronGeometry(1, 0),
    new T.BoxGeometry(),
  ].map((geo, i) => {
    const mesh = new T.InstancedMesh(
      geo,
      i === 2 ? new T.MeshBasicMaterial() : new T.MeshLambertMaterial(),
      12000,
    )
    mesh.frustumCulled = false
    mesh.receiveShadow = true
    mesh.count = 0
    world.add(mesh)
    return mesh
  })
  let previous = null,
    near = []
  function nearby(p) {
    const a = Math.floor(p.x / 100),
      b = Math.floor(p.z / 100),
      id = a * 1000 + b
    if (previous === id) return near
    previous = id
    near = []
    meshes.forEach((m) => (m.count = 0))
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        const hub = hubs.get((a + i) * 1000 + b + j)
        if (!hub) continue
        if (Math.abs(i) <= 2 && Math.abs(j) <= 2) near.push(...hub.routes)
        for (const [x, y, z, w, h, d, c, k] of hub.props) {
          const m = meshes[k]
          dummy.position.set(x, y, z)
          dummy.scale.set(w, h, d)
          dummy.updateMatrix()
          m.setMatrixAt(m.count, dummy.matrix)
          m.setColorAt(m.count++, new T.Color(c))
        }
      }
    for (const m of meshes)
      if (m.count) {
        m.instanceMatrix.needsUpdate = true
        m.instanceColor.needsUpdate = true
      }
    return near
  }
  return { nearby, total, parks, markets, meshes }
}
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
    data.data.set([tone, tone + 3, tone + 7, 255], i)
  }
  g.putImageData(data, 0, 0)
  const tex = new T.CanvasTexture(surface)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.colorSpace = T.SRGBColorSpace
  return tex
}
function addTraffic() {
  const meshList = [],
    obj = new T.Object3D(),
    color = new T.Color()
  const colours = [
    0x151a24, 0xa8b4bd, 0x475666, 0x121921, 0x174869, 0x9e3535, 0xe6dfd8,
    0x354139,
  ]
  function batch(geometry, material, capacity) {
    const m = new T.InstancedMesh(geometry, material, capacity)
    m.frustumCulled = false
    m.receiveShadow = true
    m.count = 0
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    meshList.push(m)
    world.add(m)
    return m
  }
  const paint = new T.MeshStandardMaterial({ roughness: 0.47, metalness: 0.17 })
  const body = batch(new T.BoxGeometry(), paint, 4900)
  const wheels = batch(
    new T.CylinderGeometry(0.33, 0.33, 0.21, 12),
    paint,
    1500,
  )
  const lights = batch(new T.BoxGeometry(), new T.MeshBasicMaterial(), 1600)
  const markings = batch(new T.BoxGeometry(), new T.MeshLambertMaterial(), 2200)
  function part(mesh, x, y, z, w, h, d, c, rotation = 0, angle = 0) {
    obj.position.set(x, y, z)
    obj.rotation.set(0, rotation, angle, 'YXZ')
    obj.scale.set(w, h, d)
    obj.updateMatrix()
    mesh.setMatrixAt(mesh.count, obj.matrix)
    mesh.setColorAt(mesh.count++, color.setHex(c))
  }
  function car(x, z, dir, across, id, dist) {
    const taxi = id % 4 === 0,
      colour = taxi ? 0x11171c : colours[id % 8]
    const roof = taxi ? 1.83 : 1.5
    const yaw = across ? (dir * Math.PI) / 2 : dir === 1 ? 0 : Math.PI
    function piece(a, y, b, w, h, d, c, m = body, r = 0) {
      part(
        m,
        x + dir * (across ? b : a),
        y,
        z + dir * (across ? -a : b),
        w,
        h,
        d,
        c,
        yaw,
        r,
      )
    }
    piece(0, 0.63, 0, 1.87, 0.67, 4.48, colour)
    piece(0, 1.17, -0.14, 1.68, roof - 0.94, taxi ? 3.31 : 2.68, 0x304350)
    piece(0, roof, -0.14, 1.71, 0.12, taxi ? 3.35 : 2.68, colour)
    if (taxi) piece(0, 2, 0.97, 0.62, 0.22, 0.25, 0xffb438, lights)
    if (dist > 145) return
    piece(0, 0.5, 2.25, 0.91, 0.23, 0.045, 0x171c23)
    piece(0, 0.5, -2.25, 0.53, 0.16, 0.045, 0xf8c342)
    piece(0, 0.37, 0, 1.91, 0.105, 4.55, 0x34383a)
    for (const a of [-1, 1]) {
      piece(a * 0.68, 0.76, 2.24, 0.4, 0.16, 0.06, 0xffefbd, lights)
      piece(a * 0.7, 0.79, -2.24, 0.39, 0.2, 0.06, 0xf63127, lights)
      piece(a * 0.85, 1.25, -0.21, 0.055, roof - 0.93, 0.12, colour)
      piece(a * 0.98, 1.1, 0.96, 0.23, 0.12, 0.15, colour)
      for (const b of [-1, 1]) {
        piece(a * 0.88, 0.34, b * 1.43, 1, 1, 1, 0x131518, wheels, Math.PI / 2)
        piece(
          a * 0.99,
          0.34,
          b * 1.43,
          0.58,
          0.08,
          0.58,
          0xacb2b8,
          wheels,
          Math.PI / 2,
        )
      }
    }
  }
  const lanes = []
  for (const z of avenues)
    lanes.push({ across: true, centre: z, start: -2430, end: 2430 })
  for (const x of bridges)
    lanes.push({ across: false, centre: x, start: -544, end: -256 })
  return (t, p) => {
    meshList.forEach((m) => (m.count = 0))
    lanes.forEach(({ across, centre, start, end }, i) => {
      const side = across ? p.z : p.x,
        along = across ? p.x : p.z
      if (
        Math.abs(centre - side) > 310 ||
        along < start - 310 ||
        along > end + 310
      )
        return
      if (across) {
        for (
          let u = Math.max(start, Math.floor((along - 310) / 7) * 7);
          u < Math.min(end, along + 310);
          u += 7
        )
          part(markings, u, -0.012, centre, 3, 0.01, 0.13, 0xeeeecc)
        for (let a of [-1, 1])
          part(
            markings,
            0,
            -0.012,
            centre + a * 3.52,
            4860,
            0.01,
            0.085,
            0xe7be50,
          )
      }
      const length = end - start,
        count = Math.floor(length / (across ? 57 : 42)),
        step = length / count
      for (const dir of [-1, 1]) {
        const velocity = 6.5 + ((i + dir + 8) % 5) * 0.82
        const offset = (t * velocity + 73 * i + dir * 18 + length) % length
        for (let j = 0; j < count; j++) {
          const f = (offset + j * step + 6 * Math.sin(j * 13 + i)) % length
          const u = dir === 1 ? start + f : end - f
          const dist = Math.hypot(u - along, centre - side, p.y)
          if (dist > 310) continue
          car(
            across ? u : centre + dir * 1.86,
            across ? centre - dir * 1.86 : u,
            dir,
            across,
            j + 3 * i + 4,
            dist,
          )
        }
      }
    })
    meshList.forEach((m) => {
      if (m.count) {
        m.instanceMatrix.needsUpdate = true
        m.instanceColor.needsUpdate = true
      }
    })
  }
}
