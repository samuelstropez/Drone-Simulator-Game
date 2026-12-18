// Load the real Three.js meshes without a WebGL context. No canvas pixels are
// needed to validate the deterministic parcel layout and physical dimensions.
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const T = require('../vendor/three.min.js')
const world = new T.Scene()
const neighbourhoods = []
const avenues = []
const footprints = []
const solids = []
function wall(x, y, z, w, h, d) {
  const bounds = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2]
  assert(bounds.every(Number.isFinite) && Math.min(w, h, d) > 0)
  solids.push(bounds)
  if (w > 3 && d > 3) footprints.push(bounds)
}
const document = {
  createElement: () => ({
    getContext: () => ({
      fillRect() {},
      createLinearGradient: () => ({ addColorStop() {} }),
    }),
  }),
}
const scope = vm.createContext({
  T,
  world,
  neighbourhoods,
  avenues,
  wall,
  footprints,
  document,
})
for (const name of ['city', 'districts', 'locations']) {
  vm.runInContext(fs.readFileSync('js/world/' + name + '.js', 'utf8'), scope)
}
const [sites, jumps] = vm.runInContext(
  'addCity(); addDistricts(); [districtSites,locations]',
  scope,
)
assert(neighbourhoods.length > 1500)
for (const [name, [left, right, back, front]] of Object.entries(sites)) {
  for (const { x, z, w, d } of neighbourhoods)
    assert(
      x + w <= left - 5 || x >= right + 5 || z + d <= back - 5 || z >= front + 5,
      name + ' encroachment',
    )
  for (const z of avenues) assert(z + 5 < back || z - 5 > front, name + ' crosses a traffic lane')
}
function hits(x, y, z) {
  return solids.some(
    ([a, b, c, d, e, f]) =>
      x > a - 0.28 && x < b + 0.28 && y > c - 0.28 && y < d + 0.28 && z > e - 0.28 && z < f + 0.28,
  )
}
for (const { name, x, y, z } of jumps) assert(!hits(x, y, z), name + ' camera obstructed')
assert(hits(1700, 233, -105) && !hits(1700, 238, -105), 'Canada Square pyramid')
assert(hits(687, 110, -183), 'Cathedral cross')
assert(hits(683, -0.1, -400) && !hits(683, 2, -400), 'Millennium deck')
for (const mesh of world.children) {
  const values = mesh.isInstancedMesh
    ? mesh.instanceMatrix.array
    : mesh.geometry.attributes.position.array
  assert(values.every(Number.isFinite), mesh.name)
}
console.log(
  neighbourhoods.length +
    ' lots clear of ' +
    Object.keys(sites).length +
    ' reserved sites, ' +
    jumps.length +
    ' jump positions checked',
)
