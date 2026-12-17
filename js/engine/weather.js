// Values are artistic weather profiles for the district, not live forecasts.
// The wind vector is shared with the flight model and the precipitation shader.
function createWeather() {
  //                       sky cover, fog density, rain, wind (m/s)
  const profiles = {
    clear:    [0.02, 0.00066, 0,    0.7],
    clouds:   [0.4,  0.00087, 0,    1.8],
    overcast: [0.93, 0.00145, 0,    3.3],
    rain:     [0.85, 0.00215, 0.38, 4.2],
    downpour: [0.98, 0.00435, 0.92, 6.3],
    fog:      [0.87, 0.013,   0,    0.3],
    mist:     [0.63, 0.00375, 0,    0.9],
    wind:     [0.54, 0.00103, 0,    9.4],
    storm:    [1,    0.0051,  1,   11.2],
  }
  const hemi = world.children.find((o) => o.isHemisphereLight)
  const light = atmosphere
  const direction = light.sunDirection.value
  const smooth = T.MathUtils.smoothstep
  const precipitation = addPrecipitation()
  const palette = {}
  const rgb = (hex) => (palette[hex] ??= new T.Color(hex))
  const state = {
    hour: 17.5,
    conditions: 'clouds',
    rain: 0,
    wind: light.wind.value,
    flash: 0,
    setWeather,
    setHour,
    update,
  }
  let elapsed = 0
  let stormTime = 0
  let gustSpeed = 0

  function setWeather(name) {
    if (!Object.hasOwn(profiles, name)) return
    if (state.conditions !== name) stormTime = 0
    state.conditions = name
    const [cover, density, rain, speed] = profiles[name]
    light.cover.value = cover
    light.hazeDensity.value = world.fog.density = density
    light.rain.value = state.rain = rain
    gustSpeed = speed
    light.revision++
    update(0, elapsed)
  }

  function setHour(hour) {
    if (!Number.isFinite(hour)) return
    state.hour = ((hour % 24) + 24) % 24
    light.revision++
    update(0, elapsed)
  }

  function update(dt, seconds, position) {
    if (settings.cycle) state.hour = (state.hour + dt / 60) % 24
    elapsed = light.seconds.value = seconds
    light.hour = state.hour
    const angle = (state.hour - 12) * Math.PI / 12
    const elevation = 0.78 * Math.cos(angle) + 0.129
    const darkness = 1 - smooth(elevation, -0.208, 0.115)
    const daylight = smooth(elevation, -0.07, 0.3)
    const amber = (1 - smooth(elevation, 0.06, 0.52)) *
      smooth(elevation, -0.185, 0.035)
    const cover = light.cover.value
    const overcast = smooth(cover, 0.28, 1)
    const cloudShadow = 1 - overcast * 0.9
    const warmth = amber * (1 - overcast)
    const wet = state.rain
    const gust = 1 + 0.14 * Math.sin(seconds * 1.54) + 0.17 * Math.sin(seconds * 0.39)
    const velocity = gustSpeed * gust
    state.wind.set(velocity * 0.85, 0, velocity * (0.44 + 0.15 * Math.sin(seconds * 0.61)))
    light.drift.value += dt * (0.00039 + velocity * 0.00016)
    light.driftRain.value.addScaledVector(state.wind, dt * 0.44)
    light.warmth.value = warmth
    light.solar.value = daylight
    if (state.conditions === 'storm') stormTime += dt
    // One soft flash per storm interval. No rapid strobe.
    const strike = ((stormTime + 13) % 17) - 15
    state.flash = light.flash.value = state.conditions === 'storm'
      ? Math.exp(-Math.abs(strike) * 8) : 0

    // The sun and moon follow opposite arcs. Turn the light while it is
    // faintest, then use the moon as the shadow caster through the night.
    const moon = elevation < -0.07
    const azimuth = angle + (moon ? Math.PI : 0)
    direction.set(-Math.sin(azimuth), 0, -0.32 - Math.cos(azimuth) * 0.67)
    direction.normalize()
    const altitude = Math.max(0.068, moon ? -elevation : elevation)
    direction.multiplyScalar(Math.sqrt(1 - altitude * altitude))
    direction.y = altitude
    // Keep the cached shadow map until the angle changes about half a degree.
    if (sunOffset.distanceToSquared(directionScaled.copy(direction).multiplyScalar(485)) > 16) {
      sunOffset.copy(directionScaled)
      sunlight.position.copy(sunOffset).add(sunlight.target.position)
      renderer.shadowMap.needsUpdate = true
    }
    setNight(darkness >= 0.5, darkness)
    sunlight.color.copy(rgb(0xffe9ce)).lerp(rgb(0xffa36b), amber)
      .lerp(rgb(0xa4caff), darkness).lerp(rgb(0xc0d6ed), overcast)
    sunlight.intensity = cloudShadow * (
      2.83 * smooth(elevation, -0.06, 0.18) +
      0.52 * (1 - smooth(elevation, -0.26, -0.075))
    )
    hemi.color.copy(rgb(0xd6eaff)).lerp(rgb(0xbbd9ff), warmth)
      .lerp(rgb(0xc5d2e2), overcast).lerp(rgb(0xa7bced), darkness)
    hemi.groundColor.copy(rgb(0xcbbfb3)).lerp(rgb(0xffae84), warmth)
      .lerp(rgb(0xa0a4b1), overcast).lerp(rgb(0x806574), darkness)
    hemi.intensity = 0.88 + 0.91 * daylight + 0.32 * overcast * daylight
      - 0.27 * wet + 1.32 * state.flash

    world.fog.color.copy(rgb(0xd7e2ed)).lerp(rgb(0xffc49a), warmth)
      .lerp(rgb(0x394a72), darkness).lerp(rgb(0x312d49), smooth(darkness, 0.96, 1))
    world.fog.color.lerp(cloudColour
      .copy(rgb(0xbac4cf)).lerp(rgb(0x79879b), wet).lerp(rgb(0x302f41), darkness), overcast)
    world.fog.color.lerp(rgb(0xa5c9ff), state.flash * 0.35)
    world.background.copy(world.fog.color)
    precipitation.visible = wet > 0
    if (wet > 0) {
      const amount = [1050, 2650, 5100][settings.weatherQuality] ?? 2650
      precipitation.geometry.setDrawRange(0, 2 * Math.round(amount * wet))
      if (position) precipitation.position.copy(position)
    }
  }
  const cloudColour = new T.Color()
  const directionScaled = new T.Vector3()
  setNight.syncClock = setHour
  setWeather(state.conditions)
  return state
}

// One moving field, wrapped in world coordinates around the camera. The GPU
// moves all drops from static seed positions without any per-frame uploads.
function addPrecipitation() {
  const geometry = new T.BufferGeometry()
  const data = new Float32Array(5100 * 6)
  let seed = 84911
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < data.length; i += 6)
    for (let k = 0; k < 3; k++) data[i + k] = data[i + k + 3] = next()
  geometry.setAttribute('position', new T.BufferAttribute(data, 3))
  const ends = Uint8Array.from({ length: data.length / 3 }, (_, i) => i % 2)
  geometry.setAttribute('tail', new T.BufferAttribute(ends, 1))
  const rain = new T.LineSegments(geometry, new T.ShaderMaterial({
    uniforms: {
      seconds: atmosphere.seconds,
      driftRain: atmosphere.driftRain,
      wind: atmosphere.wind,
      darkness: atmosphere.darkness,
      flash: atmosphere.flash,
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float tail;
      uniform vec3 driftRain, wind;
      uniform float seconds;
      varying float alpha;
      void main() {
        vec3 extent = vec3(29., 22., 29.);
        float speed = 10. + 7.*position.z;
        vec3 base = position*extent + driftRain;
        base.y -= seconds*speed;
        vec3 centre = modelMatrix[3].xyz;
        vec3 delta = mod(base-centre+.5*extent,extent)-.5*extent;
        vec3 worldDrop = centre + delta;
        worldDrop += tail * .019 * vec3(wind.x*.44, -speed, wind.z*.44);
        float d = length(delta);
        alpha = (.12+.21*tail)*smoothstep(.4,3.,d)*(1.-smoothstep(6.,11.,d));
        // Keep rain out of the high street shops and below ground.
        vec2 a = abs(worldDrop.xz);
        if ((worldDrop.y < 4.6 && a.x>9. && a.x<28. && a.y<200.)
            || (worldDrop.y<0. && abs(worldDrop.z+400.)>140.)) alpha=0.;
        gl_Position = projectionMatrix * viewMatrix * vec4(worldDrop, 1.);
      }`,
    fragmentShader: `
      uniform float darkness,flash;
      varying float alpha;
      void main() {
        gl_FragColor=vec4(vec3(.78,.87,.95)*(1.-.33*darkness+.4*flash),alpha);
      }`,
  }))
  rain.name = 'Wind-driven rain'
  rain.frustumCulled = false
  rain.renderOrder = 10
  world.add(rain)
  return rain
}
