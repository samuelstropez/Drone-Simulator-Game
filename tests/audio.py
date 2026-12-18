"""Exercise the actual Web Audio graph without requiring a WebGL renderer."""
from pathlib import Path

from benchmark import launch, sync_playwright

with sync_playwright() as w:
    browser = launch(w)
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.set_content('<button>Start</button>')
    page.add_script_tag(path=str(Path('js/engine/audio.js').resolve()))
    page.evaluate("""() => {
      window.p = { x: 4, y: 2, z: 16 }
      window.v = { length: () => 6 }
      window.yaw = 0
      window.time = 12
      window.weather = { hour: 17.75, rain: 0, flash: 0, wind: v }
      window.updateDrone = { rpm: 5100, load: 0.2 }
      window.updateTraffic = { nearest: { x: 0, z: 19, speed: 7, bus: true } }
      window.updateRiver = { nearest: { x: 25, z: -373 } }
      window.crowdInfo = { near: 5, nearest: { x: 5, z: 16, moving: true, chat: true } }
      window.settings = { volume: 0.8, motors: 1, ambience: 0.8, traffic: 1 }
      const createLimiter = AudioContext.prototype.createDynamicsCompressor
      window.graphs = 0
      AudioContext.prototype.createDynamicsCompressor = function () {
        const limiter = createLimiter.call(this)
        window.analyser = this.createAnalyser()
        limiter.connect(analyser)
        graphs++
        return limiter
      }
      window.peak = () => {
        const data = new Float32Array(analyser.fftSize)
        analyser.getFloatTimeDomainData(data)
        return Math.max(...data.map(Math.abs))
      }
      window.sound = createAudio()
      document.querySelector('button').onclick = () => sound.start()
    }""")
    assert page.evaluate('sound.state === "idle" && graphs === 0')
    page.click('button')
    page.wait_for_function('sound.state === "running" && peak() > 0.001')
    page.evaluate("""() => {
      p.x = 16
      weather.hour = 18
      weather.rain = 1
      weather.flash = 1
      updateDrone.rpm = 6100
      sound.update(0.1)
      p.z = -399
      crowdInfo = updateTraffic.nearest = updateRiver.nearest = null
      sound.update(0.1)
      settings.volume = 0
      sound.update(0.1)
    }""")
    page.wait_for_function('peak() < 0.00001')
    page.evaluate('sound.pause()')
    page.wait_for_function('sound.state === "suspended"')
    page.evaluate('settings.volume = 0.5')
    page.click('button')
    page.wait_for_function('sound.state === "running" && peak() > 0.001')
    assert page.evaluate('graphs === 1')
    assert not errors, errors
    print('Audio graph started on demand, produced samples, muted, suspended and resumed.')
    browser.close()
