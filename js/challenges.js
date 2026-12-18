// Routes share a fixed simulation clock. Resetting returns to the last
// checkpoint without rewinding the timer. A new route starts a fresh run.
const courses = [
  {
    name: 'Thames Run',
    start: [0, 2, 69],
    type: 'City circuit',
    description: 'Thread two shops, then climb past Big Ben towards the Eye.',
    gates: [
      [0, 2, 48, 'High Street'],
      [18, 2, 48, 'Through the shop'],
      [34, 2, 48, 'East exit'],
      [34, 2, 16, 'Market Lane'],
      [18, 2, 16, 'Return arcade'],
      [0, 2, 16, 'West exit'],
      [0, 9, -105, 'High Street north'],
      [0, 18, -235, 'Clock tower'],
      [0, 32, -405, 'Thames crossing'],
      [125, 78, -500, 'Wheel approach'],
    ],
  },
  {
    name: 'Market Express',
    start: [0, 2, 26],
    type: 'Indoor precision',
    description:
      'Deliver a parcel across three shopping arcades at shelf height.',
    gates: [
      [0, 2, 0, 'Parcel pickup'],
      [-18, 2, 0, 'West arcade'],
      [-34, 2, 0, 'Service lane'],
      [-34, 1.5, -32, 'Loading bay'],
      [-18, 2, -32, 'Through the aisles'],
      [0, 2, -32, 'Cross the street'],
      [18, 2, -32, 'East arcade'],
      [34, 2, -32, 'Drop off'],
    ],
  },
  {
    name: 'Tower Sprint',
    start: [1190, 9, -282],
    type: 'Bridge navigation',
    description: 'Duck through both bridge arches and bank out over the water.',
    gates: [
      [1190, 7, -329, 'South approach'],
      [1190, 6, -360, 'First arch'],
      [1190, 11, -400, 'Between the towers'],
      [1190, 7, -440, 'Second arch'],
      [1190, 8, -492, 'Exit span'],
      [1140, 14, -505, 'Turn west'],
      [1040, 4, -486, 'River finish'],
    ],
  },
  {
    name: 'Low Tide',
    start: [-428, 6, -400],
    type: 'Low altitude',
    description:
      'Follow the river east. Stay below 12 m to keep your progress.',
    ceiling: 12,
    gates: [
      [-352, 4, -389, 'West reach'],
      [-220, 5, -416, 'Parliament bend'],
      [-82, 4, -398, 'Big Ben'],
      [0, 7, -390, 'Over the bridge'],
      [105, 5, -444, 'South Bank'],
      [225, 3, -455, 'The final glide'],
    ],
  },
]
const logbook = (() => {
  const data = readSave('skylark.log')
  const valid = (x) => x && typeof x === 'object' && !Array.isArray(x)
  const best = valid(data?.best) ? data.best : {}
  const found = Array.isArray(data?.found)
    ? data.found.filter((id) => locations[id])
    : []
  const legacy = Number(readSave('skylarkRiverBest'))
  if (legacy > 0 && !best['0-Standard']) best['0-Standard'] = legacy
  const photos = subjects
    .map((s) => s.name)
    .filter((name) => Array.isArray(data?.photos) && data.photos.includes(name))
  const tokens = tokenSites
    .map((_, id) => id)
    .filter((id) => Array.isArray(data?.tokens) && data.tokens.includes(id))
  return { best, found, photos, tokens }
})()
const gateSizes = { Relaxed: 1.85, Standard: 1.32, Expert: 0.78 }
const bestKey = (id, difficulty) => id + '-' + difficulty
function bestFor(id, difficulty) {
  const value = logbook.best[bestKey(id, difficulty)]
  return Number.isFinite(value) && value > 0 ? value : Infinity
}
function recordRun() {
  const best = Math.min(time, bestFor(courseId, runDifficulty))
  logbook.best[bestKey(courseId, runDifficulty)] = best
  writeSave('skylark.log', logbook)
  if (!courseId && runDifficulty === 'Standard')
    writeSave('skylarkRiverBest', best)
  started = false
  pause()
  el('result').textContent =
    'Course complete!  ' +
    time.toFixed(2) +
    ' s   •   Best ' +
    best.toFixed(2) +
    ' s'
  idx = 0
  respawn()
}
function checkCourse() {
  const limit = courses[courseId].ceiling
  if (limit && p.y > limit) {
    respawn()
    notifyPilot('Above 12 m  ·  Returned to the previous gate')
    return
  }
  if (p.distanceToSquared(route[idx].p) < gateSizes[runDifficulty] ** 2) {
    if (++idx === route.length) recordRun()
  }
}
function discover() {
  for (const site of locations) {
    if (
      logbook.found.includes(site.id) ||
      Math.hypot(p.x - site.tx, p.z - site.tz) > 85 ||
      Math.abs(p.y - site.ty) > 120
    )
      continue
    logbook.found.push(site.id)
    writeSave('skylark.log', logbook)
    notifyPilot(
      logbook.found.length === 5
        ? 'Orchid paint unlocked'
        : site.name + '  ·  Discovered',
    )
  }
}
