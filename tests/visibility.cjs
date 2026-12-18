// A cropped texture must still match its shop after a turn and a distance change.
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const T = require('../vendor/three.min.js')
const scope = vm.createContext({T})
vm.runInContext(fs.readFileSync('visibility.js', 'utf8'), scope)
const scene = new T.Scene()
const cam = new T.PerspectiveCamera(60, 1, 0.1, 5000)
const geo = new T.BoxGeometry()
const mesh = new T.InstancedMesh(geo, new T.MeshBasicMaterial(), 200)
const data = new T.InstancedBufferAttribute(new Float32Array(200 * 4), 4)
geo.setAttribute('facadeRect', data)
scene.add(mesh)
for (let i=0; i<200; i++) {
  const z = (i%2 ? 1 : -1) * (30 + i)
  mesh.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,z))
  data.setXYZW(i, z, i, 0, 1)
}
const index = scope.prepareVisibility(scene, cam)
for (const angle of [0, Math.PI, 0]) {
  cam.rotation.y = angle
  index.refresh(false)
  assert(mesh.count > 0 && mesh.count < 101)
  for (let i=0; i<mesh.count; i++) {
    const z = mesh.instanceMatrix.array[16*i + 14]
    assert.equal(data.getX(i), z)
    assert(z*Math.cos(angle)<0)
  }
}
const high = mesh.count
index.setDistance(80)
index.refresh(false)
assert(mesh.count > 0 && mesh.count < high)
console.log('Visibility and atlas alignment passed')
