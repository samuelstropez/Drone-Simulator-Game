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
