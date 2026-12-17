// Every subsystem reads the same bounded preferences. Treat local browser
// storage as optional because private windows and file: URLs can disable it.
function readSave(key) {
  try { return JSON.parse(localStorage.getItem(key)) } catch { return null }
}
function writeSave(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch { return false }
}
const defaults = {
  flight: 'arcade', sensitivity: 1, invert: false, firstPerson: false,
  volume: .55, motors: .45, ambience: .8, livery: 'signal',
  crowds: 1, traffic: 1, reflections: 1, weatherQuality: 1, cycle: false,
}
const settings = { ...defaults }
const saved = readSave('skylark.options')
for (const [keyName, value] of Object.entries(defaults)) {
  if (typeof saved?.[keyName] === typeof value)
    settings[keyName] = saved[keyName]
}
function saveSettings() {
  writeSave('skylark.options', settings)
}
