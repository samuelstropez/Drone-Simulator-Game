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
