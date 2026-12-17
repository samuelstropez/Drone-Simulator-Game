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
