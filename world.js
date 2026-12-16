// A camera-centred sky dome. Bake the noise once so the cloud cost stays
// bounded at high display resolutions, even when looking straight up.
function addSky() {
  const haze = new T.Color(0xd8dee0)
  world.background = haze
  world.fog = new T.FogExp2(haze, 0.00087)
  const key = new T.DirectionalLight(0xffe3bd, 2.84)
  key.position.set(-121, 184, -232).setLength(485)
  const direction = key.position.clone().normalize()
  key.castShadow = true
  Object.assign(key.shadow.camera, {
    left: -136,
    right: 136,
    top: 144,
    bottom: -144,
    near: 8,
    far: 730,
  })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.normalBias = 0.043
  key.shadow.bias = -0.000083
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  world.add(key, new T.HemisphereLight(0xd5e9ff, 0xc5b6ae, 1.77))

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
    horizon: { value: world.fog.color },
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
        vec2 uv=d.xz*vec2(.163,.22)/(h+.046)+vec2(drift,.64);
        float body=cloud(uv);
        float cover=smoothstep(.51,.655,body);
        float relief=clamp(.54+(body-cloud(uv+sunDirection.xz*.015))*4.7,0.,1.);
        vec3 radiance;
        if(night>.5){
          // Low cloud picks up reflected sodium light from the city below.
          vec3 sky=mix(vec3(.033,.048,.102),vec3(.002,.005,.021),smoothstep(.0,.68,h));
          vec3 underlit=mix(vec3(.106,.067,.081),vec3(.014,.018,.039),smoothstep(.0,.85,h));
          float halo=1./(1.+(1.-mu)*165.);
          float lunarDisc=smoothstep(.999926,.999966,mu);
          vec3 moon=vec3(.72,.82,1.);
          radiance=mix(sky,underlit*(.53+relief*.9),cover*.83);
          radiance+=moon*(.11*halo+.43*halo*halo+1.7*lunarDisc)*(1.-cover*.88);
          radiance+=vec3(.053,.019,.006)*exp(-h*8.)*(.62+.38*d.x);
        }else{
        vec3 daylight=mix(vec3(.34,.58,.84),vec3(.059,.226,.51),pow(h,.56));
        vec3 light=vec3(1.,.775,.52);
        daylight+=light*(.125*pow(mu,5.)+.29*pow(mu,46.)+.43*pow(mu,380.));
        daylight+=vec3(2.4,1.9,1.4)*smoothstep(.99992,.99998,mu);
        vec3 cloudColor=mix(vec3(.39,.474,.594),vec3(1.,.98,.916),relief);
        cloudColor+=light*pow(mu,9.)*(.15+.3*(1.-cover));
        radiance=mix(daylight,cloudColor,cover*.93);
        }
        // The same haze as the distant buildings continues below the horizon.
        gl_FragColor=vec4(mix(horizon,radiance,1.-exp(-h*8.8)),1.);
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
  // The mirror is projected in world space. Re-use the last capture between
  // updates so slight movements of the drone do not drag the reflections.
  const reflectedCamera = new T.PerspectiveCamera()
  const capture = new T.WebGLRenderTarget(640, 360, { depthBuffer: true })
  const reflectVP = { value: new T.Matrix4() },
    reflectionMix = { value: 0 }
  const forward = new T.Vector3(),
    clip = new T.Vector4(),
    corner = new T.Vector4()
  const plane = new T.Plane(),
    upward = new T.Vector3(0, 1, 0)
  const lastView = new T.Quaternion(),
    lastPoint = new T.Vector3()
  let lastTime = -1000,
    lastNight = -1,
    lastZoom = -1
  function captureRiver(r, scene, camera) {
    if (camera === reflectedCamera || !camera.isPerspectiveCamera) return
    const level = Number(
      typeof qualityBox === 'undefined' ? 1 : qualityBox.value,
    )
    const source = camera.position
    const range = Math.hypot(
      Math.max(0, Math.abs(source.z + 400) - 140),
      source.y + 6.5,
    )
    reflectionMix.value =
      level < 1 ? 0 : 1 - T.MathUtils.smoothstep(range, 200, 360)
    if (!reflectionMix.value) return
    const size = level >= 2 ? 960 : 576
    const age = clock.value - lastTime
    if (
      capture.width === size &&
      age >= 0 &&
      age < 0.115 &&
      night.value === lastNight &&
      lastZoom === camera.projectionMatrix.elements[0] &&
      lastPoint.distanceToSquared(source) < 16 &&
      lastView.angleTo(camera.quaternion) < 0.15
    )
      return
    capture.setSize(size, Math.round((size * 9) / 16))
    lastNight = night.value
    lastTime = clock.value
    lastZoom = camera.projectionMatrix.elements[0]
    lastPoint.copy(source)
    lastView.copy(camera.quaternion)
    const mirror = reflectedCamera
    mirror.position.copy(source)
    mirror.position.y = -13 - source.y
    camera.getWorldDirection(forward)
    forward.y *= -1
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    mirror.up.y *= -1
    mirror.lookAt(forward.add(mirror.position))
    mirror.updateMatrixWorld()
    const mat = mirror.projectionMatrix.copy(camera.projectionMatrix),
      e = mat.elements
    // A slightly wider capture allows for ripples along the screen edges.
    e[0] *= 0.87
    e[5] *= 0.87
    reflectVP.value.multiplyMatrices(mat, mirror.matrixWorldInverse)
    // Oblique near clipping removes foundations below the waterline.
    plane.set(upward, 6.52).applyMatrix4(mirror.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    corner.set(
      (Math.sign(clip.x) + e[8]) / e[0],
      (Math.sign(clip.y) + e[9]) / e[5],
      -1,
      (1 + e[10]) / e[14],
    )
    clip.multiplyScalar(2 / clip.dot(corner))
    e[2] = clip.x
    e[6] = clip.y
    e[10] = clip.z + 1
    e[14] = clip.w
    mirror.projectionMatrixInverse.copy(mat).invert()
    const prior = r.getRenderTarget(),
      shadow = r.shadowMap.autoUpdate
    water.visible = false
    try {
      r.shadowMap.autoUpdate = false
      r.setRenderTarget(capture)
      r.clear()
      r.render(scene, mirror)
    } finally {
      r.setRenderTarget(prior)
      r.shadowMap.autoUpdate = shadow
      water.visible = true
    }
  }
  const water = new T.Mesh(
    new T.PlaneGeometry(5400, 280),
    new T.ShaderMaterial({
      uniforms: {
        clock,
        night,
        reflectVP,
        reflectionMix,
        captureTex: { value: capture.texture },
      },
      vertexShader: `varying vec3 point; varying vec4 reflected; uniform mat4 reflectVP;
    void main(){point=(modelMatrix*vec4(position,1.)).xyz;reflected=reflectVP*vec4(point,1.); gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);}`,
      fragmentShader: `uniform float clock,night,reflectionMix; uniform sampler2D captureTex; varying vec3 point; varying vec4 reflected; uniform mat4 reflectVP;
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
      if(reflectionMix>0. && reflected.w>0.001){
        vec2 uv=.5+.5*reflected.xy/reflected.w;
        vec2 edge=min(uv,1.-uv);
        float valid=smoothstep(.002,.055,min(edge.x,edge.y));
        float scale=clamp(150./length(cameraPosition-point),.28,1.35);
        vec2 offset=vec2(grad.x*.052,grad.y*.137)*scale;
        vec3 mirror=texture2D(captureTex,uv+offset).rgb;
        mirror+=texture2D(captureTex,uv+offset*.79+vec2(.0006,.0017)).rgb;
        mirror+=texture2D(captureTex,uv+offset*1.18-vec2(.0007,.0016)).rgb;
        mirror/=3.;
        // Suspended sediment gives shallow water its green-grey tint.
        float sheen=.18+.58*pow(1.-clamp(dot(n,v),0.,1.),2.);
        vec3 river=mix(vec3(.036,.078,.067),vec3(.002,.005,.014),night);
        vec3 surface=mix(river,mirror*vec3(.88,.98,1.),sheen);
        surface+=vec3(3.5,2.9,1.98)*(shimmer+glow*.35)*(1.-night);
        surface*=.58+.42*smoothstep(0.,5.,shore);
        surface*=.47+.53*smoothstep(9.,14.,min(abs(point.x),abs(point.x-1190.)));
        col=mix(col,surface,valid*reflectionMix*mix(.92,.72,night));
      }
      gl_FragColor=vec4(mix(col,mix(vec3(.687,.73,.745),vec3(.04,.026,.07),night),1.-exp(-.000000757*dot(cameraPosition-point,cameraPosition-point))),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  )
  water.rotation.x = -Math.PI / 2
  water.position.set(0, -6.5, -400)
  water.name = 'Tidal Thames'
  water.onBeforeRender = captureRiver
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
          const pane = g.createLinearGradient(x + 3, y + 3, x + 32, y + 100)
          pane.addColorStop(0, '#c8e4ff3d')
          pane.addColorStop(0.48, '#c1e0f20a')
          pane.addColorStop(1, '#13233752')
          g.fillStyle = pane
          g.fillRect(x + 3, y + 4, 59, 96)
          for (let k = 0; k < 4; k++)
            rect(x + 4, y + 107 + 4 * k, 56, 1, '#203748')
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
          for (let k = 0; k < 9; k++)
            rect(x + 30 + 8 * k, y + 15, 7, 7, '#a78972')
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
    // Reuse the original shoppers, with one path per high-street shop.
    people.forEach((person, i) => {
      if (i >= 16 && (i < 32 || i >= 56)) pose(person, i)
    })
    const local = []
    for (const route of districtLife.nearby(p)) {
      const { x, z, dx, dz, job, offset, pace } = route
      if (Math.abs(x - p.x) > 160 + dx || Math.abs(z - p.z) > 160 + dz) continue
      const length = route.length / 2,
        running = job === 'run'
      const speed = route.speed
      const duration = (2 * length) / speed
      const lap = duration + route.pause
      const phase = (t + offset) % (lap * 2),
        sign = phase < lap ? 1 : -1
      const u = phase % lap
      const progress = length ? sign * (2 * Math.min(1, u / duration) - 1) : 0
      let X = x + dx * progress,
        Z = z + dz * progress
      if (route.bridge === 1190) {
        const arch = Math.abs(Math.abs(Z + 400) - 40)
        X -= route.sign * 1.64 * (1 - T.MathUtils.smoothstep(arch, 8, 18))
      }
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
        if (job === 'clerk') {
          heading = 0
          shop = true
        }
        if (job === 'sit') {
          heading = (-route.sign * Math.PI) / 2
          shop = true
          base -= 0.31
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
      if (dist > 45 ** 2) {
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
      put(
        shadow,
        0,
        job === 'sit' ? 0.33 : 0.012,
        0,
        0.26,
        0.008,
        0.405,
        0x08090b,
      )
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
            job === 'sit'
              ? 0.49
              : moving *
                  (u < 0.5
                    ? 0.365 - u * 1.46
                    : -0.365 + 0.73 * (2 * u - 1) ** 2 * (5 - 4 * u)) +
                (side === 1 ? 0.48 * kick : 0)
        const ay =
            job === 'sit'
              ? 0.39
              : 0.082 + 0.137 * swing * moving + (side === 1 ? 0.22 * kick : 0),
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
// All points in one draw call. The opaque lanterns already exist in the scene.
// Keep depth testing so light cannot leak through a neighbouring building.
function addNightLights() {
  const accents = new T.Group()
  accents.name = 'London after dark'
  world.add(accents)
  const positions = [],
    colours = [],
    flares = []
  const tint = new T.Color()
  function glow(x, y, z, color, span, strength = 1) {
    positions.push(x, y, z)
    tint.setHex(color)
    colours.push(tint.r, tint.g, tint.b)
    flares.push(span, strength)
  }

  for (const radius of [60, 63]) {
    const ring = new T.Mesh(
      new T.TorusGeometry(radius, 0.31, 6, 160),
      new T.MeshBasicMaterial({ color: 0xf19bff }),
    )
    ring.position.set(130, 70, -572.6)
    accents.add(ring)
  }
  for (let i = 0; i < 192; i++) {
    const a = (i * Math.PI) / 96
    glow(
      130 + 63 * Math.cos(a),
      70 + 63 * Math.sin(a),
      -572,
      0xe158ff,
      14,
      0.57,
    )
  }

  // Match the actual lamp pitches and the openings in the embankment railings.
  const crossings = [-1850, -1100, -510, 0, 550, 1190, 1980]
  for (let x = -2300; x < 2300; x += 20)
    for (const z of [-258.8, -541.2]) {
      if (crossings.every((i) => Math.abs(x - i) >= 16))
        glow(x, 5, z, 0xffbd6b, 12, 1.22)
    }
  for (const s of [-1, 1]) {
    for (let z = -270; z >= -540; z -= 20) {
      glow(s * 11.6, 4.88, z, 0xffcb82, 12)
      glow(1190 + s * 8.96, 5.55, z, 0xffdd9f, 12)
      for (const offset of [-0.71, 0.71]) {
        glow(s * 11.6, 4.4, z + offset, 0xffcb82, 4, 0.73)
        glow(1190 + s * 8.96, 5.04, z + offset, 0xffdd9f, 4, 0.73)
      }
    }
    for (let z = -247; z < 246; z += 24) {
      if (Math.abs(z - 48) < 3 || Math.abs(z - 16) < 3) continue
      glow(s * 3.76, 5.883, z, 0xffdfaf, 6.8, 1.07)
    }
    for (const z of [13.5, 45.5]) glow(s * 5.15, 2.86, z, 0xffaf17, 2.3, 0.66)
  }
  // Neighbourhood lamps follow the generated streets instead of a world grid.
  for (const { x, z, w, park } of neighbourhoods) {
    if (park) continue
    for (const part of [0.14, 0.86])
      glow(x + w * part, 5, z - 2.26, 0xffcb82, 9, 0.74)
  }
  const points = new T.BufferGeometry()
  points.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  points.setAttribute('tint', new T.Float32BufferAttribute(colours, 3))
  points.setAttribute('flare', new T.Float32BufferAttribute(flares, 2))
  const haloMaterial = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { viewport: { value: renderer.domElement.height } },
    vertexShader: `
      attribute vec3 tint;
      attribute vec2 flare;
      uniform float viewport;
      varying vec3 glow;
      void main(){
        vec4 view=modelViewMatrix*vec4(position,1.);
        float distanceToLamp=max(-view.z,.1);
        // Bring the luminous surface to the front face of its glass cover.
        view.xyz*=1.-min(.4/distanceToLamp,.19);
        gl_Position=projectionMatrix*view;
        float size=flare.x*viewport*.5*projectionMatrix[1][1]/distanceToLamp;
        gl_PointSize=clamp(size,3.,115.);
        glow=tint*flare.y*smoothstep(.4,5.,size)*(1.-smoothstep(620.,1430.,distanceToLamp));
      }`,
    fragmentShader: `
      varying vec3 glow;
      void main(){
        vec2 uv=gl_PointCoord*2.-1.;
        float r2=dot(uv,uv);
        float halo=.28*exp(-4.8*r2)+.37*exp(-22.*r2)+1.14*exp(-188.*r2);
        gl_FragColor=vec4(glow*halo,1.);
      }`,
  })
  const bulbs = new T.Points(points, haloMaterial)
  bulbs.onBeforeRender = () => {
    haloMaterial.uniforms.viewport.value = renderer.domElement.height
  }
  accents.add(bulbs)

  // The material patch uses existing facade UVs, so the light mask follows
  // each actual pane and never appears on a flat roof, car or lamp post.
  const seen = new Set()
  world.traverse((o) => {
    const m = o.material
    if (
      !m ||
      seen.has(m) ||
      !(
        m.isMeshStandardMaterial ||
        m.isMeshLambertMaterial ||
        m.isMeshPhongMaterial
      )
    )
      return
    if (!o.isMesh || m.transparent) return
    seen.add(m)
    const compile = m.onBeforeCompile,
      cache = m.customProgramCacheKey()
    const width = m.map?.image?.width,
      height = m.map?.image?.height
    const isLandmark = m.isMeshPhongMaterial && m.vertexColors && !!m.map
    const glass = cache === 'sl-glass' || isLandmark
    const rooms = glass || cache === 'sl-brick'
    const terrace = width === 1024 && height === 256
    const fascia = width === 768 && height === 96
    const mode = rooms
      ? isLandmark
        ? 'spire'
        : glass
          ? 'office'
          : 'brick'
      : terrace
        ? 'terrace'
        : fascia
          ? 'shop'
          : 'street'
    m.customProgramCacheKey = () => cache + '-london-' + mode
    m.onBeforeCompile = function (shader, r) {
      compile.call(m, shader, r)
      shader.uniforms.slNight = night
      shader.vertexShader =
        'varying vec3 districtPos;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        #include <project_vertex>
        vec4 slPosition=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          slPosition=instanceMatrix*slPosition;
        #endif
        districtPos=(modelMatrix*slPosition).xyz;`,
        )
      shader.fragmentShader =
        `
        varying vec3 districtPos;
        uniform float slNight;
        float roomHash(vec3 p){
          vec3 h=fract(p*vec3(.1031,.1030,.0973));
          h+=dot(h,h.yzx+33.33);
          return fract((h.x+h.y)*h.z);
        }
      ` +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        vec3 q=districtPos;
        float x=abs(q.x);
        ${rooms || terrace ? windowLight(mode) : streetLight(fascia)}
        #include <opaque_fragment>`,
        )
    }
  })

  // Edge filtering fades fine divisions at distance. Contiguous suites share
  // a colour temperature, while individual offices can have different blinds.
  function windowLight(mode) {
    const glass = mode === 'office' || mode === 'spire'
    const shop = mode === 'terrace'
    return `
      vec2 cells=${shop ? 'vec2((vMapUv.x*1024.-24.)/200.,vMapUv.y)' : glass ? 'vMapUv*vec2(8.,4.)' : 'vMapUv*4.'};
      vec2 local=fract(cells);
      vec2 blur=clamp(fwidth(cells)*.5,vec2(.003),vec2(.49));
      vec2 bounds=${shop ? 'vec2(.292,.316)' : glass ? 'vec2(.445,.364)' : 'vec2(.227,.298)'};
      vec2 centre=${shop ? 'vec2(.5,.522)' : glass ? 'vec2(.5,.59)' : 'vec2(.5,.466)'};
      vec2 mask=1.-smoothstep(bounds-blur,bounds+blur,abs(local-centre));
      float pane=mask.x*mask.y*${shop || mode === 'spire' ? '1.' : '(1.-slFace.x)'};
      ${
        shop || mode === 'brick'
          ? `
      float frame=max(diffuseColor.r,diffuseColor.g);
      pane*=1.-smoothstep(.34,.62,frame);`
          : ''
      }
      if(slNight>.5){
        vec3 room=vec3(floor(cells),floor((q.x+q.z)*.015));
        float level=roomHash(vec3(floor(cells.x*.25),room.y,room.z));
        float light=roomHash(room);
        float brightness=smoothstep(.48,.56,light+level*.17)*(.13+level*.31);
        float blinds=smoothstep(.06,.77,local.y);
        vec3 glow=mix(vec3(1.,.54,.22),vec3(.69,.85,1.),smoothstep(.69,.83,level));
        float farBlur=smoothstep(.4,1.8,max(blur.x,blur.y)*2.);
        outgoingLight+=glow*mix(brightness,.138,farBlur)*(.47+.53*blinds)*pane;
      }else{
        // Sky reflection varies with both the elevation and viewing angle.
        vec3 reflected=reflect(-normalize(vViewPosition),normal);
        float elevation=inverseTransformDirection(reflected,viewMatrix).y;
        float fresnel=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
        outgoingLight+=vec3(.36,.58,.83)*pane*(.08+.23*fresnel*fresnel)*smoothstep(-.15,.33,elevation);
      }
    `
  }

  function streetLight(fascia) {
    return `
      if(slNight>.5){
        if(x<29.&&abs(q.z)<259.&&q.y<10.){
          // Analytic light pools let the pavement, people and moving traffic
          // share illumination without adding a point light for every lamp.
          float dz=mod(q.z+247.+12.,24.)-12.;
          vec2 delta=vec2(x-3.76,dz);
          float pool=1./(1.+dot(delta,delta)*.052);
          pool*=1.-smoothstep(5.9,8.,q.y);
          float indoor=smoothstep(7.6,10.,x)*(1.-smoothstep(27.3,29.,x))*(1.-smoothstep(3.9,4.6,q.y))*(1.-smoothstep(198.,201.,abs(q.z)));
          outgoingLight+=diffuseColor.rgb*(vec3(.75,.57,.36)*pool+vec3(.95,.65,.38)*indoor);
          ${fascia ? 'outgoingLight+=diffuseColor.rgb*vec3(.84,.71,.51);' : ''}
        }
        if(q.x< -42.&&q.x> -342.&&q.z< -151.&&q.z> -260.&&q.y>1.){
          float rack=.5+.5*cos(q.x*.58);
          float flood=(.43+.86*rack*rack)*(.55+.45*smoothstep(0.,7.,q.y));
          outgoingLight+=diffuseColor.rgb*vec3(1.48,.82,.29)*flood;
        }
        if(q.x>60.&&q.x<200.&&q.z< -567.&&q.z> -605.&&q.y>5.)
          outgoingLight+=diffuseColor.rgb*vec3(.66,.075,1.15);
        if(abs(q.x-1190.)<24.&&q.z< -260.&&q.z> -540.&&q.y>1.){
          float flood=.5+.5*cos((q.z+400.)*.58);
          outgoingLight+=diffuseColor.rgb*vec3(.48,.62,.97)*(.38+.72*flood);
        }
        if(q.y<6.&&q.y>-.4&&q.z< -250.&&q.z> -550.){
          vec2 offset=vec2(mod(q.x+10.,20.)-10.,abs(q.z+400.)-141.2);
          float spill=1./(1.+dot(offset,offset)*.12);
          if(abs(q.z+400.)<140.){
            vec2 bridge=vec2(min(abs(x-11.6),abs(abs(q.x-1190.)-8.96)),mod(q.z,20.)-10.);
            spill=max(spill,1./(1.+dot(bridge,bridge)*.07));
          }
          outgoingLight+=diffuseColor.rgb*vec3(.88,.5,.22)*spill;
        }
      }
    `
  }

  const hemi = world.children.find((o) => o.isHemisphereLight)
  const day = hemi.color.clone(),
    ground = hemi.groundColor.clone(),
    sun = sunlight.color.clone()
  const skyPower = hemi.intensity,
    keyPower = sunlight.intensity
  return function setNight(enabled) {
    night.value = enabled ? 1 : 0
    accents.visible = enabled
    sunlight.intensity = enabled ? 0.49 : keyPower
    hemi.intensity = enabled ? 0.86 : skyPower
    if (enabled) {
      sunlight.color.setHex(0xbbd7ff)
      hemi.color.setHex(0x9eb5e9)
      hemi.groundColor.setHex(0x806574)
    } else {
      sunlight.color.copy(sun)
      hemi.color.copy(day)
      hemi.groundColor.copy(ground)
    }
    world.fog.color.setHex(enabled ? 0x392e51 : 0xd8dee0)
    world.background.copy(world.fog.color)
    el('light').textContent = enabled ? 'N · Daylight' : 'N · Night'
  }
}
// City parcels supply their real pavement limits. Only nearby routes need posing.
const neighbourhoods = [],
  bridges = [-1850, -1100, -510, 0, 550, 1190, 1980]
function buildNeighbourhoods() {
  let state = 741712
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647
  const hubs = new Map(),
    longRoutes = []
  function district(x, z) {
    const key = Math.floor(x / 100) * 1000 + Math.floor(z / 100)
    if (!hubs.has(key)) hubs.set(key, { routes: [], props: [] })
    return hubs.get(key)
  }
  function route(x, z, dx, dz, job, base = 0.09, options = {}) {
    const id = ++total
    const path = {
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
    }
    const length = 2 * Math.hypot(dx, dz)
    path.speed = path.pace * (job === 'run' ? 2.14 : 1)
    path.heading = Math.atan2(dx, dz)
    path.length = length
    path.pause =
      job === 'run'
        ? 0.75
        : job === 'dog'
          ? 3.6 + (id % 3)
          : 1.4 + (id % 5) * 0.74
    // Long bridge and shopping street routes also reach beyond the source cell.
    if (dx > 55 || dz > 55) longRoutes.push(path)
    else district(x, z).routes.push(path)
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
    const shift = random() * 19
    route(x, z - 1.17, 0, 0, 'vendor', 0.09, { offset: shift })
    route(x, z + 1.22, 0, 0, 'buy', 0.09, { offset: shift })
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
          z + (a === 1 ? d + 1.04 : -1.04) + 0.72 * (j - 1),
          w * 0.46,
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
          x + (a === 1 ? w + 1.05 : -1.05) + a * j * 0.77,
          cz,
          0,
          d * 0.46,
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
        wall(lx, 2.55, z - 2.26, 0.095, 5, 0.095)
        prop(lx, 5, z - 2.26, 0.5, 0.42, 0.5, 0xffdfa3, 2)
        if (random() < 0.46) tree(lx, z + d + 2.73)
      }
      // Visitors waiting and talking outside the building.
      if (random() < 0.55)
        for (const a of [-1, 1])
          route(cx + a * 0.75, z + 0.63, 0, 0, 'chat', 0.09, { sign: a })
    }
  }
  // Stop the promenade paths before the traffic on each crossing.
  for (const side of [-1, 1]) {
    const stops = [-2300, ...bridges, 2300]
    for (let k = 1; k < stops.length; k++) {
      const start = stops[k - 1] + 14,
        span = stops[k] - 14 - start
      const sections = Math.ceil(span / 68),
        width = span / sections
      for (let j = 0; j < sections; j++) {
        const x = start + width * (j + 0.5),
          z = -400 + side * 143
        for (let i = 0; i < 7; i++)
          route(
            x,
            z + ((i % 3) - 1) * 0.68,
            width / 2 - 1,
            0,
            ['dog', 'bag', 'walk', 'run', 'walk', 'walk', 'run'][i],
            0.063,
          )
        route(x, z - side * 1.04, 0, 0, 'photo', 0.063, { sign: side })
      }
    }
    for (const x of bridges) {
      // Sidewalks step up from the roadway. Only the centre arch fits on Tower Bridge.
      const edge = x === 1190 ? 6.16 : x === 0 ? 10.2 : 8.4
      const base = x === 1190 ? 0.165 : x === 0 ? 0.115 : 0.015
      for (let j = 0; j < 22; j++)
        route(
          x + side * (edge + ((j % 3) - 1) * 0.69),
          -400,
          0,
          136,
          j % 6 === 1 ? 'run' : j % 5 === 0 ? 'bag' : 'walk',
          base,
          { bridge: x, sign: side },
        )
    }
    for (let j = 0; j < 36; j++)
      route(
        side * (j % 2 ? 6.04 : 6.97),
        0,
        0,
        227,
        j % 5 === 1 ? 'run' : j % 3 ? 'walk' : 'bag',
        0.03,
      )
    for (const z of [-158, -37, 79, 188]) {
      const sx = z === -37 || z === 188 ? 1 : -1
      route(sx * 5.63, z + side * 2.1, 0, 0, 'wait', 0.03, { sign: sx })
    }
    // Promenade, bench readers, and two pairs practising passes in the square.
    for (let j = 0; j < 14; j++)
      route(
        -99 + side * (40 + (j % 2)),
        -100,
        0,
        30,
        j % 4 === 0 ? 'dog' : 'walk',
        0.13,
      )
    for (let j = 0; j < 5; j++)
      route(-99 + side * 45.91, -131 + j * 13.2, 0, 0, 'sit', 0.095, {
        sign: side,
      })
    for (let lane = 0; lane < 2; lane++)
      route(-99, -92 - 19 * lane, 0, 0, 'play', 0.13, {
        sign: side,
        offset: lane * 0.51,
      })
    for (let j = 0; j < 6; j++)
      route(side * 6.4, j * 52 - 129, 0, 17, 'dog', 0.025)
    for (let j = 0; j < 25; j++) {
      const row = 16 * (j - 12)
      if (j % 3 === 0) route(side * 18.5, row - 5.76, 0, 0, 'clerk', 0.055)
    }
  }
  const dummy = new T.Object3D(),
    colour = new T.Color()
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
    for (const r of longRoutes) {
      if (
        Math.abs(r.x - a * 100 - 50) <= 210 + r.dx &&
        Math.abs(r.z - b * 100 - 50) <= 210 + r.dz
      )
        near.push(r)
    }
    meshes.forEach((m) => (m.count = 0))
    for (let i = -3; i <= 3; i++)
      for (let j = -3; j <= 3; j++) {
        const hub = hubs.get((a + i) * 1000 + b + j)
        if (!hub) continue
        for (const r of hub.routes) {
          if (
            Math.abs(r.x - a * 100 - 50) <= 220 + r.dx &&
            Math.abs(r.z - b * 100 - 50) <= 220 + r.dz
          )
            near.push(r)
        }
        for (const [x, y, z, w, h, d, c, k] of hub.props) {
          const m = meshes[k]
          dummy.position.set(x, y, z)
          dummy.scale.set(w, h, d)
          dummy.updateMatrix()
          m.setMatrixAt(m.count, dummy.matrix)
          m.setColorAt(m.count++, colour.setHex(c))
        }
      }
    for (const m of meshes)
      if (m.count) {
        for (const attr of [m.instanceMatrix, m.instanceColor]) {
          attr.clearUpdateRanges()
          attr.addUpdateRange(0, attr.itemSize * m.count)
          attr.needsUpdate = true
        }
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
