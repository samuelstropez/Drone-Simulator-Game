// Spatial index for the large, static instanced meshes. Geometry and materials
// stay shared so a visible batch still costs one draw call per render pass.
function prepareVisibility(scene, camera, sun) {
  const cameraVolume = new T.Frustum()
  const shadowVolume = new T.Frustum()
  const projection = new T.Matrix4()
  const local = new T.Matrix4()
  const box = new T.Box3()
  let range = 3200
  const batches = []
  const streams = []
  const previous = new T.Vector3(Infinity, 0, 0)
  const orientation = new T.Quaternion()
  let aspect = 0,
    shadowPass = false
  const counters = { total: 0, submitted: 0, updates: 0 }

  scene.updateMatrixWorld(true)
  for (const mesh of scene.children) {
    if (!mesh.isInstancedMesh) continue
    if (
      !mesh.frustumCulled ||
      mesh.instanceMatrix.usage === T.DynamicDrawUsage
    ) {
      streams.push(mesh)
      continue
    }
    if (
      (mesh.count < 180 && !mesh.userData.maxDistance) ||
      mesh.count !== mesh.instanceMatrix.count ||
      mesh.material.transparent ||
      mesh.morphTexture
    )
      continue
    // Atlas rectangles and any other per-instance channels must travel
    // with their transform. Only one-to-one attributes may be repacked.
    const custom = Object.values(mesh.geometry.attributes).filter(
      a => a.isInstancedBufferAttribute,
    )
    if (custom.some(a => a.meshPerAttribute !== 1 || a.count !== mesh.count))
      continue
    // Static meshes keep their original bounding sphere for Three's own
    // frustum test, even when a previous frame submitted zero instances.
    mesh.computeBoundingSphere()
    mesh.geometry.computeBoundingBox()
    const cells = new Map()
    const n = mesh.count
    for (let i = 0; i < n; i++) {
      mesh.getMatrixAt(i, local)
      local.premultiply(mesh.matrixWorld)
      box.copy(mesh.geometry.boundingBox).applyMatrix4(local)
      const e = local.elements
      // Bin small fittings separately from large silhouettes so we can
      // discard distant sub-pixel detail without losing an entire block.
      const extent = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z)
      const detail = extent < 1.2 ? 0 : extent < 6 ? 1 : 2
      const stride = [24, 56, 100][detail]
      const key = 3 * (Math.floor(e[12] / stride) * 10000 + Math.floor(e[14] / stride)) + detail
      if (!cells.has(key))
        cells.set(key, { bounds: new T.Box3(), ids: [], active: false, detail })
      const group = cells.get(key)
      group.bounds.union(box)
      group.ids.push(i)
    }
    if (cells.size < 2 && !mesh.userData.maxDistance) continue
    const groups = [...cells.values()]
    const attributes = [mesh.instanceMatrix, mesh.instanceColor, ...custom].filter(Boolean)
    const packed = attributes.map((attribute) => {
      const src = attribute.array,
        stride = attribute.itemSize
      const ordered = new src.constructor(src.length)
      let cursor = 0
      for (const group of groups) {
        group.first = cursor
        for (const id of group.ids) {
          for (let k = 0; k < stride; k++)
            ordered[cursor * stride + k] = src[id * stride + k]
          cursor++
        }
      }
      attribute.setUsage(T.DynamicDrawUsage)
      return { attribute, ordered, stride }
    })
    for (const group of groups) {
      group.length = group.ids.length
      delete group.ids
      group.sphere = group.bounds.getBoundingSphere(new T.Sphere())
      group.sphere.radius += 4
      group.range = Math.min(
        mesh.userData.maxDistance ?? Infinity,
        [190, 690, Infinity][group.detail],
      )
    }
    batches.push({ mesh, groups, packed, initial: true })
    counters.total += n
  }

  function updateRange(attr, count) {
    if (!attr || !count) return
    attr.clearUpdateRanges()
    attr.addUpdateRange(0, count * attr.itemSize)
  }

  function refresh(updateShadows) {
    // The animated pools often use only a fraction of their allocated capacity.
    for (const mesh of streams) {
      updateRange(mesh.instanceMatrix, mesh.count)
      updateRange(mesh.instanceColor, mesh.count)
    }
    if (
      !updateShadows &&
      !shadowPass &&
      camera.aspect === aspect &&
      previous.distanceToSquared(camera.position) < 4 &&
      Math.abs(orientation.dot(camera.quaternion)) > 0.999965
    )
      return
    shadowPass = updateShadows
    aspect = camera.aspect
    previous.copy(camera.position)
    orientation.copy(camera.quaternion)
    camera.updateMatrixWorld()
    cameraVolume.setFromProjectionMatrix(
      projection.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    )
    // Retain offscreen casters when the shadow map is going to be regenerated.
    if (updateShadows) {
      sun.updateMatrixWorld()
      sun.target.updateMatrixWorld()
      sun.shadow.updateMatrices(sun)
      const sc = sun.shadow.camera
      shadowVolume.setFromProjectionMatrix(
        projection.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse),
      )
    }
    counters.submitted = 0
    for (const batch of batches) {
      const { mesh, groups, packed } = batch
      let changed = batch.initial
      for (const group of groups) {
        const { sphere } = group
        // Leave a conservative margin for small camera turns between refreshes.
        const distance = sphere.center.distanceTo(camera.position)
        const radius = sphere.radius + distance * 0.023
        let keep = distance - sphere.radius < Math.min(range, group.range)
        if (keep)
          for (const plane of cameraVolume.planes) {
            if (plane.distanceToPoint(sphere.center) < -radius) {
              keep = false
              break
            }
          }
        if (!keep && updateShadows && mesh.castShadow)
          keep = shadowVolume.intersectsBox(group.bounds)
        if (group.active !== keep) {
          group.active = keep
          changed = true
        }
      }
      if (changed) {
        batch.initial = false
        let count = 0
        for (const group of groups)
          if (group.active) {
            for (const { attribute, ordered, stride } of packed) {
              attribute.array.set(
                ordered.subarray(
                  group.first * stride,
                  (group.first + group.length) * stride,
                ),
                count * stride,
              )
            }
            count += group.length
          }
        mesh.count = count
        for (const { attribute } of packed) {
          updateRange(attribute, count)
          if (count) attribute.needsUpdate = true
        }
        counters.updates++
      }
      counters.submitted += mesh.count
    }
  }
  function setDistance(metres) {
    range = metres
    aspect = 0
  }
  return { refresh, counters, setDistance }
}

// r160 uploads visible instances before it advances its frame ID. Shadow
// casters uploaded afterwards share a cache key with the next camera pass.
// Reserve a fresh ID after a shadow update so changed instance counts cannot
// be drawn with the previous frame's transforms. Keep game FPS independent.
function prepareFrame(renderer, visibility) {
  if (visibility.refreshAfterShadows) renderer.info.render.frame++
  const shadows = renderer.shadowMap.enabled && renderer.shadowMap.needsUpdate
  visibility.refresh(shadows)
  visibility.refreshAfterShadows = shadows
}
