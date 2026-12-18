// Procedural soundscape. The graph is built once, on a player gesture. All
// looping sources share the same context, so pausing freezes their playheads.
function createAudio() {
  let context, mix, playing = false, unavailable = false
  const Audio = window.AudioContext || window.webkitAudioContext
  function start() {
    if (!Audio || unavailable) return
    try {
      if (!context) {
        context = new Audio({ latencyHint: 'interactive' })
        mix = buildSoundscape(context)
      }
      playing = true
      context.resume().catch(() => { playing = false })
      mix(0, true)
    } catch (error) {
      // Keep flight available on browsers without a working audio device.
      unavailable = true
      context?.close().catch(() => {})
      console.warn('Audio unavailable', error)
    }
  }
  return {
    start,
    pause() {
      playing = false
      if (context && !unavailable) context.suspend().catch(() => {})
    },
    update(dt) {
      if (playing && context.state === 'running') mix(dt, false)
    },
    get state() {
      return !Audio || unavailable ? 'unavailable' : context?.state || 'idle'
    },
  }
}

function buildSoundscape(ac) {
  function gain(output, level = 0) {
    const node = ac.createGain()
    node.gain.value = level
    node.connect(output)
    return node
  }
  function filter(output, type, hz, q = 0.7) {
    const node = ac.createBiquadFilter()
    node.type = type
    node.frequency.value = hz
    node.Q.value = q
    node.connect(output)
    return node
  }
  function pan(output, position = 0) {
    const node = ac.createStereoPanner()
    node.pan.value = position
    node.connect(output)
    return node
  }
  function glide(param, value, duration = 0.08) {
    param.setTargetAtTime(value, ac.currentTime, duration)
  }
  const limiter = ac.createDynamicsCompressor()
  limiter.threshold.value = -10
  limiter.ratio.value = 6
  limiter.connect(ac.destination)
  const master = gain(limiter)
  const motors = gain(master)
  const ambience = gain(master)
  const street = filter(ambience, 'lowpass', 15000)
  const outside = gain(street)
  // Early reflections from the side walls while flying inside the terraces.
  const reflections = gain(master)
  const delay = ac.createDelay(0.1)
  delay.delayTime.value = 0.047
  motors.connect(delay)
  delay.connect(filter(reflections, 'lowpass', 1850))

  // Fixed memory for the wind, tyres, river and rain. Offset loop starts
  // prevent cancellation when two filtered layers overlap.
  const noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate)
  const pcm = noise.getChannelData(0)
  for (let i = 0; i < pcm.length; i++) pcm[i] = Math.random() * 2 - 1
  function hiss(output, frequency, q = 0.65) {
    const level = gain(output)
    const tone = filter(level, 'bandpass', frequency, q)
    const source = ac.createBufferSource()
    source.buffer = noise
    source.loop = true
    source.connect(tone)
    source.start(0, Math.random() * noise.duration)
    return { level: level.gain, hz: tone.frequency }
  }
  function voice(output, harmonics, volume) {
    const source = ac.createOscillator()
    const wave = ac.createPeriodicWave(
      new Float32Array(harmonics.length), Float32Array.from(harmonics),
    )
    source.setPeriodicWave(wave)
    source.connect(gain(output, volume))
    source.start()
    return source.frequency
  }
  // Two-blade pass tones dominate the fundamental. Small opposing pitch
  // differences between rotors produce the beating of a hovering quad.
  const rotors = [-0.42, 0.42, 0.29, -0.29].map((side) =>
    voice(pan(motors, side), [0, 0.22, 1, 0.08, 0.3, 0, 0.11, 0, 0.06], 0.042),
  )
  const wash = hiss(motors, 630)
  const wind = hiss(outside, 230)
  const rain = hiss(outside, 3700)
  const river = hiss(outside, 980)
  const city = hiss(outside, 320, 0.48)
  const room = hiss(ambience, 530, 0.39)
  const roadPan = pan(outside)
  const tyres = hiss(roadPan, 1590)
  const engine = gain(roadPan)
  const engineHz = voice(engine, [0, 0.6, 1, 0.23, 0.21, 0.12], 1)
  const ferryPan = pan(outside)
  const ferry = gain(ferryPan)
  voice(ferry, [0, 1, 0.74, 0.4, 0.1, 0.18], 1)
    .setValueAtTime(48, ac.currentTime)

  // Short notes and noise bursts have finite lifetimes. No timers, audio
  // downloads or per-frame source allocations are needed for the steady mix.
  function strike(output, t, duration, hz, volume, endHz = hz, noisy = false) {
    const envelope = gain(output)
    const source = noisy ? ac.createBufferSource() : ac.createOscillator()
    if (noisy) {
      source.buffer = noise
      source.connect(filter(envelope, 'lowpass', hz))
    } else {
      source.frequency.setValueAtTime(hz, t)
      source.frequency.exponentialRampToValueAtTime(endHz, t + duration)
      source.connect(envelope)
    }
    const attack = t + Math.min(0.035, duration / 8)
    envelope.gain.setValueAtTime(0, t)
    envelope.gain.linearRampToValueAtTime(volume, attack)
    envelope.gain.exponentialRampToValueAtTime(0.00001, t + duration)
    source.start(t)
    source.stop(t + duration + 0.01)
  }
  function bell(output, t, hz, volume) {
    for (const [partial, weight, decay] of [
      [0.5, 0.36, 3.4], [1, 1, 3], [1.19, 0.32, 2.2], [2.04, 0.52, 1.7],
      [3.03, 0.18, 1.1], [4.12, 0.13, 0.6],
    ]) strike(output, t, decay, hz * partial, volume * weight)
  }
  function distance(x, y, z) {
    return Math.hypot(x - p.x, y - p.y, z - p.z)
  }
  function bearing({ x, z }) {
    // The listener looks down -Z at heading zero. Retain some centre energy
    // for sources very close to, directly above, or below the player.
    const dx = x - p.x, dz = z - p.z
    return (Math.cos(yaw) * dx + Math.sin(yaw) * dz) / Math.max(3, Math.hypot(dx, dz))
  }
  function attenuation(metres, radius) {
    return 1 / (1 + (metres / radius) ** 2)
  }
  let nextBird = 0, nextStep = 0, nextVoice = 0, thunderAfter = 0
  let lastQuarter, elapsed = 0
  return function mix(dt, resume) {
    elapsed += dt
    if (!resume && elapsed < 1 / 30) return
    elapsed = 0
    const now = ac.currentTime
    const speed = v.length()
    const rpm = updateDrone.rpm || 5100
    const load = updateDrone.load || 0
    const ground = attenuation(p.y, 38)
    const indoor = Math.abs(p.x) >= 9 && Math.abs(p.x) <= 28 &&
      Math.abs(p.z) < 200 && p.y < 4.16
    const wet = weather.rain
    glide(master.gain, settings.volume, 0.025)
    glide(motors.gain, settings.motors * (0.72 + load * 0.5))
    glide(ambience.gain, settings.ambience)
    glide(reflections.gain, indoor ? 0.4 : 0)
    glide(room.level, indoor ? 0.067 : 0)
    glide(street.frequency, indoor ? 540 : 15000)
    glide(outside.gain, indoor ? 0.32 : 1)
    for (let i = 0; i < rotors.length; i++) {
      const beat = 0.995 + i * 0.0037 + 0.001 * Math.sin(i + time * 4)
      glide(rotors[i], (rpm * beat) / 60, 0.036)
    }
    glide(wash.level, 0.072 + load * 0.1)
    glide(wash.hz, 410 + rpm / 18)
    const airspeed = Math.min(1, (speed + weather.wind.length() + p.y * 0.035) / 50)
    glide(wind.level, 0.025 + 0.26 * airspeed)
    glide(wind.hz, 220 + 450 * airspeed)
    glide(rain.level, 0.105 * wet)
    const bank = Math.max(0, Math.abs(p.z + 400) - 140)
    const overWater = attenuation(Math.hypot(bank, p.y + 6.5), 47)
    glide(river.level, (0.076 + 0.017 * Math.sin(time * 1.28)) * overWater)
    glide(city.level, 0.043 * ground * settings.traffic * (1 - 0.74 * overWater))

    const vehicle = updateTraffic.nearest
    const road = vehicle ? attenuation(distance(vehicle.x, 1, vehicle.z), 15) : 0
    if (vehicle) {
      glide(roadPan.pan, bearing(vehicle))
      glide(engineHz, (vehicle.bus ? 53 : 75) + vehicle.speed * 3.8)
    }
    glide(engine.gain, (vehicle?.bus ? 0.065 : 0.034) * road)
    glide(tyres.level, (0.064 + wet * 0.062) * road * Math.min(1, (vehicle?.speed || 0) / 7))
    const boat = updateRiver.nearest
    if (boat) glide(ferryPan.pan, bearing(boat))
    glide(ferry.gain, boat ? 0.07 * attenuation(distance(boat.x, -5, boat.z), 53) : 0)

    const person = crowdInfo?.nearest
    if (person) {
      const near = attenuation(distance(person.x, 1.5, person.z), 6)
      const output = indoor ? ambience : outside
      if (person.moving && now >= nextStep) {
        strike(pan(output, bearing(person)), now, 0.16, 670, near * 0.24, 670, true)
        nextStep = now + 0.41 + Math.random() * 0.12
      }
      if ((person.chat || crowdInfo.near > 3) && now >= nextVoice) {
        // A quiet, indistinct voiced murmur rather than intelligible speech.
        const speaker = pan(output, bearing(person))
        const base = 103 + Math.random() * 85
        for (let i = 0; i < 4; i++) {
          const hz = base * (1 + Math.random() * 0.32)
          for (let h = 1; h <= 4; h++)
            strike(speaker, now + i * 0.15, 0.29, hz * h, 0.012 * near / h, hz * h * 0.89)
        }
        nextVoice = now + 1.2 + Math.random() * 2.6
      }
    }
    if (now >= nextBird && weather.hour >= 5 && weather.hour < 20 && wet < 0.4 && ground > 0.18) {
      const perch = pan(outside, Math.random() * 1.6 - 0.8)
      const hz = 1750 + Math.random() * 1200
      strike(perch, now, 0.21, hz, ground * 0.018, hz * 1.46)
      strike(perch, now + 0.17, 0.22, hz * 1.3, ground * 0.013, hz * 0.84)
      nextBird = now + 4 + Math.random() * 11
    }
    if (weather.flash > 0.05 && now >= thunderAfter) {
      const cloud = pan(outside, Math.random() - 0.5)
      strike(cloud, now + 0.51, 1.4, 320, 0.64, 320, true)
      strike(cloud, now + 0.72, 3.9, 143, 1.4, 143, true)
      thunderAfter = now + 4
    }
    // Only chime when crossing a quarter, not on entry or large time jumps.
    const quarter = Math.floor(weather.hour * 4)
    const tower = attenuation(distance(-55, 69, -230), 335)
    if (!resume && quarter === (lastQuarter + 1) % 96 && tower > 0.05) {
      const bells = pan(outside, bearing({ x: -55, z: -230 }))
      const notes = [[329, 261, 293, 196], [329, 293, 261, 196],
        [261, 329, 293, 196], [196, 293, 329, 261]]
      notes[quarter % 4].forEach((hz, i) => bell(bells, now + i * 0.69, hz, tower * 0.045))
      if (!(quarter % 4)) bell(bells, now + 3.48, 164.8, tower * 0.086)
    }
    lastQuarter = quarter
  }
}
