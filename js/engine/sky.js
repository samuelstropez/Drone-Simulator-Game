// These uniforms are initialised with the sky and shared by the weather,
// facade, water and particle shaders so their responses stay in sync.
let atmosphere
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

  atmosphere = {
    hour: 17.5,
    revision: 0,
    cover: { value: 0.4 },
    darkness: { value: 0 },
    rain: { value: 0 },
    wind: { value: new T.Vector3() },
    driftRain: { value: new T.Vector3() },
    warmth: { value: 0 },
    flash: { value: 0 },
    solar: { value: 1 },
    seconds: { value: 0 },
    hazeDensity: { value: world.fog.density },
    sunDirection: { value: direction },
    drift: { value: 0 },
    cloudField: { value: clouds },
    horizon: { value: world.fog.color },
  }
  const material = new T.ShaderMaterial({
    uniforms: {
      cover: atmosphere.cover,
      darkness: atmosphere.darkness,
      sunDirection: atmosphere.sunDirection,
      drift: atmosphere.drift,
      cloudField: atmosphere.cloudField,
      horizon: atmosphere.horizon,
      flash: atmosphere.flash,
      solar: atmosphere.solar,
      warmth: atmosphere.warmth,
      hazeDensity: atmosphere.hazeDensity,
    },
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
      uniform float drift,darkness,warmth,cover,flash,solar,hazeDensity;
      float cloud(vec2 uv){
        float broad=texture2D(cloudField,uv).r;
        float detail=texture2D(cloudField,uv*3.72+vec2(.1,drift)).r;
        return broad*.77+detail*.23;
      }
      void main(){
        vec3 d=normalize(ray);
        float h=max(d.y,0.);
        float mu=clamp(dot(d,sunDirection),0.,1.);
        // Perspective cloud sheet. Sample a second height and a point along
        // the light direction to suggest thickness without a ray march.
        vec2 uv=d.xz*vec2(.163,.22)/(h+.046)+vec2(drift,.64+drift*.43);
        float body=cloud(uv);
        float edge=.65-.32*cover;
        float opacity=smoothstep(edge-.064,edge+.1,body);
        float storm=smoothstep(.51,.98,cover);
        float relief=clamp(.54+(body-cloud(uv+sunDirection.xz*.016))*5.4,0.,1.);
        float rim=(1.-opacity)*opacity*4.;
        float halo=1./(1.+(1.-mu)*11.);
        vec3 glow=mix(vec3(1.,.8,.58),vec3(1.,.34,.105),warmth);
        vec3 daylight=mix(vec3(.34,.58,.84),vec3(.059,.226,.51),pow(h,.56));
        vec3 evening=mix(vec3(.99,.34,.17),vec3(.029,.09,.24),pow(h,.33));
        daylight=mix(daylight,evening,warmth);
        daylight*=.7+.3*solar;
        daylight+=glow*halo*(.39+.67*warmth);
        daylight+=glow*(.48*pow(mu,90.)+2.2*pow(mu,970.));
        daylight+=vec3(2.6,2.,1.6)*smoothstep(.999901,.99994,mu);
        vec3 cloudColor=mix(vec3(.33,.395,.48),vec3(1.,.974,.916),relief);
        cloudColor*=mix(vec3(1.),vec3(.96,.55,.46),warmth);
        cloudColor+=glow*halo*(.28+.82*rim);
        cloudColor=mix(cloudColor,vec3(.14,.17,.225)+relief*.2,storm);
        vec3 day=mix(daylight,cloudColor,opacity*.96);
        day=mix(day,cloudColor,storm*.64);

        // Low cloud picks up sodium light from the city below.
        vec3 sky=mix(vec3(.033,.048,.102),vec3(.002,.005,.021),smoothstep(.0,.68,h));
        vec3 underlit=mix(vec3(.106,.067,.081),vec3(.014,.018,.039),smoothstep(.0,.85,h));
        float moonHalo=1./(1.+(1.-mu)*165.);
        float lunarDisc=smoothstep(.999926,.999966,mu);
        vec3 dark=mix(sky,underlit*(.53+relief*.9),opacity*.83);
        dark+=vec3(.72,.82,1.)*(.11*moonHalo+.43*moonHalo*moonHalo+1.7*lunarDisc)*(1.-opacity*.93);
        dark+=vec3(.053,.019,.006)*exp(-h*8.)*(.62+.38*d.x);
        vec3 radiance=mix(day,dark,darkness)+vec3(.35,.42,.62)*opacity*flash;
        // Match the edge of the sky to the fog colour seen on buildings.
        float visibility=1.-smoothstep(.0011,.014,hazeDensity)*.93;
        gl_FragColor=vec4(mix(horizon,radiance,(1.-exp(-h*8.8))*visibility),1.);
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
  }
}
