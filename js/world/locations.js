// Camera then target, in the game's compressed coordinate system. The first
// four shortcuts retain the original framing and the Eye's night jump.
const locations = [
  ['High Street', 0, 2, 69, 0, 2, 48],
  ['Westminster', 66, 70, -369, -159, 31, -220],
  ['Tower Bridge', 1010, 56, -406, 1190, 24, -400],
  ['Westminster Abbey', -91, 53, -85, -230, 20, -100],
  ['London Eye', 54, 48, -422, 130, 64, -575],
  ['Canary Wharf', 1510, 153, -405, 1700, 119, -105],
  ["St Paul’s Cathedral", 572, 73, -308, 687, 49, -183],
  ['Tower of London', 1130, 67, -316, 1040, 18, -160],
  ['Trafalgar Square', -281, 49, 25, -239, 17, 129],
  ['Tate Modern', 817, 55, -435, 678, 31, -629],
  ['Millennium Bridge', 763, 30, -340, 683, 4, -405],
  ['Battersea Power Station', -1365, 74, -440, -1500, 47, -637],
  ['Buckingham Palace', -658, 52, 20, -798, 14, 112],
  ['The Shard', 295, 229, -389, 320, 152, -660],
  ['The Gherkin', 275, 111, -361, 312, 90, -180],
].map(([name, x, y, z, tx, ty, tz], id) => ({
  id, name, x, y, z, tx, ty, tz,
  yaw: Math.atan2(tx - x, z - tz),
  pitch: Math.atan2(ty - y, Math.hypot(tx - x, tz - z)),
}))
