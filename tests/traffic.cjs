// Run with node tests/traffic.cjs. Exercise the rendered game's controller
// directly, with no browser, GPU or external dependencies.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const script = fs.readFileSync(
  path.join(__dirname, '../js/ai/traffic.js'),
  'utf8',
)
const { pedestrianSignal, trafficDemand, createHighStreetTraffic } =
  vm.runInThisContext(`(() => {
    ${script}
    return { pedestrianSignal, trafficDemand, createHighStreetTraffic }
  })()`)
for (const z of [16, 48]) {
  assert.equal(pedestrianSignal(9.99, z), -1)
  assert.equal(pedestrianSignal(10, z), 0)
  assert.equal(pedestrianSignal(59, z), 9)
  assert.equal(pedestrianSignal(60, z), -1)
}
assert.equal(pedestrianSignal(12, 20), -1)
assert.ok(trafficDemand(8, 1) > trafficDemand(12, 1))
assert.ok(trafficDemand(17.5, 1) > trafficDemand(2, 1))

let peak = 0,
  busStops = 0,
  redQueues = 0,
  passages = 0
const visited = new Set()
for (const [density, rain] of [
  [1, 0],
  [1, 1],
  [0.65, 0.4],
  [0.35, 1],
]) {
  const simulate = createHighStreetTraffic()
  const previous = new WeakMap()
  for (let frame = 0; frame < 2400; frame++) {
    const t = frame / 10
    for (const lane of simulate(t, 17.5, density, rain)) {
      let rear = Infinity
      for (const car of lane.cars) {
        const front = car.s + car.half
        assert.ok(rear - front >= 1.899, 'Insufficient gap')
        rear = car.s - car.half
        assert.ok(car.speed >= 0 && car.speed < 8.95, 'Exceeded 20 mph')
        peak = Math.max(peak, car.speed)
        const before = previous.get(car)
        if (before) {
          assert.ok(car.s >= before.s, 'Reversed in lane')
          assert.ok(car.speed - before.speed <= 0.236, 'Acceleration spike')
          assert.ok(before.speed - car.speed <= 0.361, 'Braking spike')
        }
        if (car.dwell > 0) {
          assert.ok(car.bus && car.braking)
          assert.ok(Math.abs(car.s - lane.stops[car.stop]) < 0.01)
          visited.add(Math.round(lane.dir * (car.s + 4.52)))
          if (!before?.dwell) busStops++
        }
        for (const line of lane.lines) {
          if (pedestrianSignal(t, line * lane.dir) >= 0) {
            assert.ok(
              rear > line + 1.6 || front < line - 1.6,
              'Crossing blocked',
            )
            if (Math.abs(front + 3.6 - line) < 0.01 && car.braking) redQueues++
          }
          const red = t % 40 > 5.1 && t % 40 < 22
          if (before && red && before.s + car.half <= line - 3.6 + 1e-6) {
            assert.ok(front <= line - 3.6 + 1e-6, 'Ran a red light')
          }
          if (before && before.s <= line && car.s > line) passages++
        }
        previous.set(car, { s: car.s, speed: car.speed, dwell: car.dwell })
      }
    }
  }
  assert.ok(simulate(0, 8, 0, 0).every((lane) => lane.cars.length === 0))
  assert.ok(simulate(15, 8, 1, 0).every((lane) => lane.cars.length > 0))
}
assert.deepEqual(visited, new Set([-158, -37, 79, 188]))
assert.ok(redQueues > 0 && passages > 0)
console.log('High Street checks passed', { busStops, passages, peakMps: peak })
