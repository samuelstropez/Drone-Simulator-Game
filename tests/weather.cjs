// Exercise the real weather, sky and lighting controllers without a GPU.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const T = require('../vendor/three.min.js')
const settings = { cycle: false, weatherQuality: 1 }
const world = new T.Scene()
const lightButton = {}
const engine = ['sky', 'lighting', 'weather'].map((name) =>
  fs.readFileSync(path.join(__dirname, '../js/engine', name + '.js'), 'utf8')
).join('\n')
const { weather, setNight, atmosphere, night, sunlight } = vm.runInNewContext(
  engine + `
    const night = { value: 0 }
    addSky()
    const sunlight = world.children.find((o) => o.isDirectionalLight)
    const sunOffset = sunlight.position.clone()
    const setNight = addNightLights()
    const weather = createWeather()
    ;({ weather, setNight, atmosphere, night, sunlight })
  `,
  {
    T, world, settings,
    el: () => lightButton,
    renderer: { shadowMap: {}, domElement: { height: 720 } },
    neighbourhoods: [],
  },
)

const rain = world.getObjectByName('Wind-driven rain')
const initialObjects = world.children.length
const light = world.getObjectByName('London after dark')
weather.setHour(12)
assert.equal(night.value, 0)
assert.equal(light.visible, false)
const noon = sunlight.intensity
weather.setHour(18.8)
assert.ok(atmosphere.darkness.value > 0 && atmosphere.darkness.value < 1)
assert.ok(sunlight.intensity < noon)
setNight(true)
assert.equal(weather.hour, 22)
assert.equal(night.value, 1)
assert.equal(light.visible, true)
setNight(false)
assert.equal(weather.hour, 12)
weather.setHour(23.5)
weather.update(60, 60)
assert.equal(weather.hour, 23.5)
settings.cycle = true
weather.update(60, 120)
assert.equal(weather.hour, 0.5)
settings.cycle = false

const profiles = {}
for (const name of ['clear','clouds','overcast','rain','downpour','mist','fog','wind','storm']) {
  weather.setWeather(name)
  assert.equal(weather.conditions, name)
  assert.equal(rain.visible, weather.rain > 0)
  assert.equal(atmosphere.rain.value, weather.rain)
  assert.equal(world.fog.density, atmosphere.hazeDensity.value)
  profiles[name] = {
    rain: weather.rain, wind: weather.wind.length(), density: world.fog.density,
  }
}
assert.ok(profiles.rain.rain < profiles.downpour.rain)
assert.ok(profiles.wind.wind > profiles.clouds.wind)
assert.ok(profiles.mist.density < profiles.fog.density)
assert.ok(profiles.clear.density < profiles.mist.density)
const position = new T.Vector3(90, 102, 10)
weather.update(2, 122, position)
assert.ok(weather.flash > 0.9)
assert.ok(rain.position.equals(position))
weather.update(2, 124)
assert.ok(weather.flash < 0.01)
const amounts = [0,1,2].map((quality) => {
  settings.weatherQuality = quality
  weather.update(0, 124)
  return rain.geometry.drawRange.count
})
assert.ok(amounts[0] < amounts[1] && amounts[1] < amounts[2])
assert.ok(amounts[2] <= rain.geometry.attributes.position.count)

for (let i = 0; i < 1440; i++) {
  weather.setHour(i / 60)
  weather.setWeather(i % 2 ? 'clear' : 'rain')
  assert.ok(Math.abs(atmosphere.sunDirection.value.length() - 1) < 1e-6)
  assert.ok(Number.isFinite(sunlight.intensity))
  assert.ok(sunlight.intensity >= 0)
  assert.ok(world.background.equals(world.fog.color))
}
assert.equal(world.children.length, initialObjects)
console.log('9 weather profiles, rain capacity, storm, cycle and 1,440 lighting changes passed.')
