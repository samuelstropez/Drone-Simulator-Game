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
    lastRevision = -1,
    lastZoom = -1
  function captureRiver(r, scene, camera) {
    if (camera === reflectedCamera || !camera.isPerspectiveCamera) return
    const level = settings.reflections
    const source = camera.position
    const range = Math.hypot(
      Math.max(0, Math.abs(source.z + 400) - 140),
      source.y + 6.5,
    )
    // Street-level buildings occlude the river well before the skyline
    // does. Fade out the second render earlier on low inland approaches.
    const reach = T.MathUtils.lerp(112, 360, T.MathUtils.smoothstep(source.y, 5, 65))
    reflectionMix.value =
      level < 1 ? 0 : 1 - T.MathUtils.smoothstep(range, reach * 0.56, reach)
    if (!reflectionMix.value) return
    const size = level >= 2 ? 960 : 576
    const age = clock.value - lastTime
    if (
      capture.width === size &&
      age >= 0 &&
      age < 0.115 &&
      atmosphere.revision === lastRevision &&
      lastZoom === camera.projectionMatrix.elements[0] &&
      lastPoint.distanceToSquared(source) < 16 &&
      lastView.angleTo(camera.quaternion) < 0.15
    )
      return
    capture.setSize(size, Math.round((size * 9) / 16))
    lastRevision = atmosphere.revision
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
        night: atmosphere.darkness,
        solar: atmosphere.solar,
        cover: atmosphere.cover,
        rain: atmosphere.rain,
        clockNoise: atmosphere.cloudField,
        horizon: atmosphere.horizon,
        hazeDensity: atmosphere.hazeDensity,
        sunDirection: atmosphere.sunDirection,
        wind: atmosphere.wind,
        warmth: atmosphere.warmth,
        reflectVP,
        reflectionMix,
        captureTex: { value: capture.texture },
      },
      vertexShader: `varying vec3 point; varying vec4 reflected; uniform mat4 reflectVP;
    void main(){point=(modelMatrix*vec4(position,1.)).xyz;reflected=reflectVP*vec4(point,1.); gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);}`,
      fragmentShader: `
    uniform float clock,night,reflectionMix,solar,rain,cover,hazeDensity,warmth;
    uniform sampler2D captureTex,clockNoise;
    uniform vec3 horizon,sunDirection,wind;
    varying vec3 point;
    varying vec4 reflected;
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
      grad*=.93+.045*length(wind);
      if(rain>.001) {
        vec2 drops=texture2D(clockNoise,point.xz*.27+vec2(.13,-.27)*clock).rr;
        drops.y=texture2D(clockNoise,point.zx*.63-vec2(.37,.19)*clock).r;
        grad+=rain*.32*(drops-.5);
      }
      vec3 n=normalize(vec3(grad.x,1.,grad.y));
      vec3 r=reflect(-v,n);
      float shadow=1.-smoothstep(.36,1.,cover)*.96;
      vec3 sky=mix(horizon,vec3(.13,.38,.65),smoothstep(-.12,.75,r.y)*shadow);
      vec3 solarTint=mix(vec3(1.,.88,.69),vec3(1.,.49,.2),warmth);
      float specular=max(0.,dot(r,sunDirection));
      float f=.075+.86*pow(1.-clamp(dot(n,v),0.,1.),3.);
      float shore=min(-point.z-260.,540.+point.z);
      float glow=pow(specular,150.)*shadow*solar;
      vec3 col=mix(vec3(.061,.113,.103)+.05*grad.y,sky,f)+glow*solarTint*1.8;
      // Choppy reflections of the two embankments and the bridge.
      vec2 bank=point.xz+grad*min(shore,50.)*2.;
      float quay=sin(floor(bank.x*.083)*73.84)*7.+14.;
      float stripe=smoothstep(.48,.5,fract(bank.x*.37));
      float reflection=(1.-smoothstep(quay*.7,quay+7.,shore+grad.x*17.))*f;
      col=mix(col,vec3(.086,.097,.098)+.045*stripe,reflection);
      float shimmer=pow(specular,670.)*shadow*solar;
      col+=solarTint*4.*shimmer;
      col*=.45+.55*smoothstep(0.,8.,shore);
      col*=.48+.52*smoothstep(11.,16.,min(abs(point.x),abs(point.x-1190.)));
      if(night>.001){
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
        col=mix(col,dark,night);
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
        surface+=solarTint*3.5*(shimmer+glow*.35)*(1.-night);
        surface*=.58+.42*smoothstep(0.,5.,shore);
        surface*=.47+.53*smoothstep(9.,14.,min(abs(point.x),abs(point.x-1190.)));
        col=mix(col,surface,valid*reflectionMix*mix(.92,.72,night));
      }
      vec3 distanceFog=(cameraPosition-point)*hazeDensity;
      gl_FragColor=vec4(mix(col,horizon,1.-exp(-dot(distanceFog,distanceFog))),1.);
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
  const shapes = [[], [], [], [], []],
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
  // Share all four dials. Repaint only the hands once a game minute.
  const face = document.createElement('canvas')
  face.width = face.height = canvas.width
  face.getContext('2d').drawImage(canvas, 0, 0)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  let lastMinute = -1
  function syncClock() {
    const minute = Math.floor(atmosphere.hour * 60)
    if (minute === lastMinute) return
    lastMinute = minute
    g.clearRect(-256, -256, 512, 512)
    g.drawImage(face, -256, -256)
    g.save()
    g.fillStyle = '#102c47'
    g.rotate(minute * Math.PI / 360)
    g.fillRect(-8, -122, 16, 151)
    g.rotate(minute * Math.PI * 11 / 360)
    g.fillRect(-5, -195, 10, 220)
    disc(15, '#102c47')
    g.restore()
    tex.needsUpdate = true
  }
  syncClock()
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
  wall(130, 70, -577, 5.6, 5.6, 20)
  for (const d of [-24, 24]) {
    rod(rim(0, 0, -9), new T.Vector3(130 + d, 0, -600), 1.55, ivory)
    // Short overlapping bounds follow the inclined support, leaving the
    // centre of the A-frame open for free flight.
    for (let j = 0; j < 35; j++) {
      const fraction = (j + 0.5) / 35
      wall(130 + d * fraction, 70 * (1 - fraction), -584 - 16 * fraction, 3.6, 2.35, 3.45)
    }
  }
  // The Eye forecourt occupies the reserved South Bank parcel. Keep two
  // walking paths clear at z=-553 and z=-562 for visitors and photographers.
  const slate = 0x44576a, paving = 0xc0b8aa, wood = 0xa8653c
  function solid(x, y, z, w, h, d, colour) {
    box(x, y, z, w, h, d, colour)
    wall(x, y, z, w, h, d)
  }
  box(130, 0.032, -579, 180, 0.112, 60, paving)
  for (let x = 42; x < 221; x += 6) box(x, 0.09, -579, 0.11, 0.01, 60, 0x868689)
  for (let z = -606; z <= -550; z += 6) box(130, 0.091, z, 180, 0.01, 0.11, 0x868689)
  for (const z of [-556, -569]) box(130, 0.092, z, 180, 0.01, 0.46, 0x727b7f)

  // Raised boarding platform with a flight of shallow steps, rails and
  // glazed shelter. The lowest capsule passes over the platform at y=5.
  solid(130, 1.41, -575, 30, 2.82, 9, slate)
  solid(130, 3.04, -575, 31, 0.44, 9.6, ivory)
  for (let j = 0; j < 14; j++)
    solid(130, 0.15 + j * 0.11, -565.47 - j * 0.35, 13, 0.3 + j * 0.22, 0.37, paving)
  for (const x of [116, 121, 139, 144]) {
    solid(x, 4.92, -570.63, 0.16, 3.34, 0.16, slate)
    solid(x, 4.92, -567.5, 0.16, 3.34, 0.16, slate)
    box(x, 6.53, -569.0, 0.21, 0.25, 4.1, ivory)
  }
  for (const x of [118.5, 141.5]) {
    solid(x, 6.68, -569.0, 7.6, 0.24, 4.85, 0x7aaabc)
    solid(x, 3.51, -569.0, 7.6, 0.3, 4.85, ivory)
  }
  for (const x of [123.6, 130, 136.4]) {
    rod(new T.Vector3(x, 1.25, -565.31), new T.Vector3(x, 4.35, -570.3), 0.054, slate)
    for (const i of [0, 4, 8, 12])
      box(x, 0.82 + i * 0.22, -565.47 - i * 0.35, 0.08, 1.06, 0.08, slate)
  }

  // Frame the wheel with lawns, plane trees, benches and two kiosks.
  function tree(x, z, n) {
    const h = 5.6 + Math.sin(n * 77) * 0.9
    solid(x, h * 0.5, z, 0.49, h, 0.49, 0x574639)
    for (let k = 0; k < 5; k++) {
      const a = k * 1.257 + n
      const r = 2.27 + Math.cos(n + k * 11) * 0.46
      place(3, x + Math.cos(a) * 1.53, h + Math.sin(a * 2) + 1.6,
        z + Math.sin(a) * 1.53, r, r * 1.31, r,
        [0x627b3d, 0x466433, 0x678341, 0x84964b, 0x537a43][k])
    }
  }
  for (const side of [-1, 1]) {
    const lawn = 130 + side * 52
    const cafe = 130 + side * 63
    box(lawn, 0.16, -574, 64, 0.14, 20, 0x618441)
    for (let j = -3; j <= 3; j++)
      box(lawn + j * 9, 0.23, -574, 4.4, 0.012, 20, 0x688944)
    for (const z of [-565, -581])
      for (let j = -2; j <= 2; j++) tree(lawn + j * 12, z, j + z)
    for (const z of [-558, -589]) {
      for (let j = -2; j <= 2; j++) {
        const x = lawn + j * 13
        solid(x, 0.56, z, 3.1, 0.14, 0.58, wood)
        box(x, 0.94, z - 0.28, 3.1, 0.47, 0.09, wood)
        for (const dx of [-1.18, 1.18]) box(x + dx, 0.36, z, 0.12, 0.53, 0.54, slate)
      }
    }
    const accent = side > 0 ? 0x2f786d : 0xaa3830
    solid(cafe, 2.48, -602, 23, 4.96, 11, 0x364957)
    solid(cafe, 5.26, -602, 25, 0.6, 12.5, ivory)
    solid(cafe, 3.6, -595, 23.5, 0.2, 3, accent)
    for (let j = -5; j <= 5; j++) {
      box(cafe + j * 2.05, 1.95, -596.4, 1.87, 2.88, 0.16, 0x8facb7)
      box(cafe + j * 2.05, 3.41, -593.54, 1.04, 0.43, 0.23, ivory)
    }
    for (const j of [-2, -1, 0, 1, 2]) {
      const x = 130 + side * (37 + j * 4.8)
      const z = -599 + Math.cos(j * 7) * 1.6
      place(4, x, 3.04, z, 2.02, 0.84, 2.02, j % 2 ? accent : ivory)
      wall(x, 2.88, z, 3.5, 0.62, 3.5)
      solid(x, 1.39, z, 0.093, 2.78, 0.093, wood)
      place(1, x, 0.93, z, 0.86, 0.12, 0.86, ivory)
      wall(x, 0.93, z, 1.64, 0.12, 1.64)
      for (const dz of [-1.1, 1.1]) solid(x, 0.35, z + dz, 0.7, 0.64, 0.58, wood)
    }
  }
  const geometries = [
    new T.BoxGeometry(),
    new T.CylinderGeometry(1, 1, 1, 8),
    new T.SphereGeometry(1, 16, 10),
    new T.IcosahedronGeometry(1, 0),
    new T.ConeGeometry(1, 1, 10),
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
  function updateRiver(t, position) {
    clock.value = t
    syncClock()
    let nearest = Infinity
    for (const { boat, sign, start } of ferries) {
      const u = start + sign * t * (sign > 0 ? 6.5 : 7.2)
      boat.position.x = ((((u + 2590) % 5180) + 5180) % 5180) - 2590
      boat.position.y = -6.5 + (0.045 + atmosphere.rain.value * 0.07) *
        Math.sin(t * 1.79 + start)
      const distance = boat.position.distanceToSquared(position)
      if (distance < nearest) {
        nearest = distance
        updateRiver.nearest.copy(boat.position)
      }
    }
  }
  updateRiver.nearest = new T.Vector3()
  return updateRiver
}
