// One world unit represents one metre. Index collision bounds by 32 m cells.
const cells = new Map(),
  footprints = []
function wall(x, y, z, w, h, d) {
  const a = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2]
  if (w > 3 && d > 3) footprints.push(a)
  for (
    let i = Math.floor((a[0] - 0.39) / 32);
    i <= Math.floor((a[1] + 0.39) / 32);
    i++
  )
    for (
      let j = Math.floor((a[4] - 0.39) / 32);
      j <= Math.floor((a[5] + 0.39) / 32);
      j++
    ) {
      const id = i * 1000 + j
      if (!cells.has(id)) cells.set(id, [])
      cells.get(id).push(a)
    }
}
function blocked({ x, y, z }) {
  if (Math.abs(x) > 2300 || Math.abs(z) > 2300 || y < 0.38 || y > 700)
    return true
  for (const a of cells.get(Math.floor(x / 32) * 1000 + Math.floor(z / 32)) ||
    [])
    if (
      x > a[0] - 0.38 &&
      x < a[1] + 0.38 &&
      y > a[2] - 0.28 &&
      y < a[3] + 0.28 &&
      z > a[4] - 0.38 &&
      z < a[5] + 0.38
    )
      return true
  return false
}
