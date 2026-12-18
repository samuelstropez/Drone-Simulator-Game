// Every subsystem reads the same bounded preferences. Storage is optional
// because private windows and file: URLs can disable it.
function readSave(key) {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}
function writeSave(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
const presets = {
  Low: [0.65, 800, 0, 1, 0, 0.35, 0.35, 0, false, false],
  Medium: [0.85, 1600, 1024, 4, 0, 0.65, 0.65, 1, true, false],
  High: [1, 3200, 2048, 8, 1, 1, 1, 1, true, false],
  Ultra: [1.5, 4000, 4096, 16, 2, 1, 1, 2, true, true],
  Cinematic: [4, 4600, 4096, 16, 2, 1, 1, 2, true, true],
}
const graphicsKeys = [
  'scale',
  'range',
  'shadow',
  'texture',
  'reflections',
  'crowds',
  'traffic',
  'weatherQuality',
  'aa',
  'bloom',
]
function presetValues(name) {
  return Object.fromEntries(
    graphicsKeys.map((key, i) => [key, presets[name][i]]),
  )
}
const weatherNames = {
  clear: 'Clear',
  clouds: 'Partly cloudy',
  overcast: 'Overcast',
  rain: 'Light rain',
  downpour: 'Heavy rain',
  fog: 'Fog',
  mist: 'Mist',
  wind: 'Windy',
  storm: 'Thunderstorm',
}
const defaults = {
  ...presetValues('High'),
  quality: 'High',
  cap: 0,
  motion: false,
  grade: false,
  flight: 'arcade',
  sensitivity: 1,
  invert: false,
  firstPerson: false,
  capture: true,
  volume: 0.55,
  motors: 0.45,
  ambience: 0.8,
  livery: 'signal',
  cycle: false,
  hour: 17.5,
  conditions: 'clouds',
  hud: true,
  counter: false,
  difficulty: 'Standard',
}
function preferences(saved) {
  const result = { ...defaults }
  const choices = {
    quality: [...Object.keys(presets), 'Custom'],
    flight: ['arcade', 'simulation'],
    livery: ['signal', 'arctic', 'orchid'],
    conditions: Object.keys(weatherNames),
    difficulty: ['Relaxed', 'Standard', 'Expert'],
    cap: [0, 30, 60, 90, 120, 144],
    scale: [0.5, 0.65, 0.85, 1, 1.25, 1.5, 4],
    range: [800, 1600, 2400, 3200, 4000, 4600],
    shadow: [0, 512, 1024, 2048, 4096],
    texture: [1, 2, 4, 8, 16],
    reflections: [0, 1, 2],
    weatherQuality: [0, 1, 2],
  }
  for (const [key, fallback] of Object.entries(defaults)) {
    const val = saved?.[key]
    if (typeof val !== typeof fallback) continue
    if (choices[key] && !choices[key].includes(val)) continue
    if (typeof val === 'number' && !choices[key]) {
      const [min, max] =
        key === 'hour' ? [0, 24] : key === 'sensitivity' ? [0.3, 2] : [0, 1]
      if (!(val >= min && val <= max)) continue
    }
    result[key] = val
  }
  return result
}
const settings = preferences(readSave('skylark.options'))
function saveSettings() {
  writeSave('skylark.options', settings)
}
