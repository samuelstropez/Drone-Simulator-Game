// Normally render straight to the canvas. The optional film pass uses a
// single resizable colour buffer, even when all three effects are enabled.
function createDisplay() {
  const max = renderer.capabilities.maxTextureSize
  const size = new T.Vector2()
  const smear = new T.Vector2()
  const pass = new T.Scene()
  const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const material = new T.ShaderMaterial({
    uniforms: {
      source: { value: null },
      pixel: { value: new T.Vector2() },
      motion: { value: smear },
      glow: { value: false },
      grade: { value: false },
    },
    vertexShader: `
      varying vec2 coord;
      void main() { coord=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D source;
      uniform vec2 motion,pixel;
      uniform bool glow,grade;
      vec3 bright(vec2 p) {
        vec3 c=texture2D(source,p).rgb;
        return c*smoothstep(.6,.97,max(c.b,max(c.r,c.g)));
      }
      void main() {
        vec3 c=texture2D(source,coord).rgb;
        if(dot(motion,motion)>.0000001){
          vec2 v=motion*smoothstep(.04,.58,length(coord-.5));
          c=(c*2.+texture2D(source,coord+v).rgb+texture2D(source,coord-v).rgb+
             texture2D(source,coord+v*.48).rgb+texture2D(source,coord-v*.48).rgb)/6.;
        }
        if(glow){
          vec3 b=vec3(0.);
          for(int i=0;i<8;i++){
            float a=float(i)*2.4;
            b+=bright(coord+vec2(cos(a),sin(a))*pixel*(2.+float(i)));
          }
          c+=b*.022;
        }
        if(grade) c=clamp((c-.18)*1.08+.18+vec3(.003,.006,.013)-c*vec3(0.,.018,.048),0.,1.);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    depthTest: false,
    depthWrite: false,
  })
  pass.add(new T.Mesh(new T.PlaneGeometry(2, 2), material))
  let target,
    lastYaw = 0,
    lastPitch = 0
  const nativeAA = renderer.getContext().getContextAttributes().antialias
  function resize() {
    const fit = Math.min(
      3840 / innerWidth,
      2160 / innerHeight,
      max / Math.max(innerWidth, innerHeight),
    )
    const scale =
      settings.scale === 4
        ? fit
        : Math.min(fit, settings.scale * Math.min(devicePixelRatio, 2))
    renderer.setSize(innerWidth * scale, innerHeight * scale, false)
    renderer.getDrawingBufferSize(size)
    cam.aspect = innerWidth / innerHeight
    cam.updateProjectionMatrix()
    material.uniforms.pixel.value.set(1 / size.x, 1 / size.y)
    const post =
      settings.bloom ||
      settings.grade ||
      settings.motion ||
      nativeAA !== settings.aa
    const samples =
      settings.aa && renderer.capabilities.isWebGL2
        ? Math.min(4, renderer.capabilities.maxSamples)
        : 0
    if (target && (!post || samples !== target.samples)) {
      target.dispose()
      target = null
      material.uniforms.source.value = null
    }
    if (post) {
      if (!target)
        target = new T.WebGLRenderTarget(size.x, size.y, {
          samples,
          colorSpace: T.SRGBColorSpace,
        })
      target.setSize(size.x, size.y)
      material.uniforms.source.value = target.texture
    }
  }
  function apply() {
    resize()
    visibility.setDistance(settings.range)
    const shadows = renderer.shadowMap,
      shadow = sunlight.shadow
    const resolution = Math.min(max, settings.shadow || 512)
    if (resolution !== shadow.mapSize.x || !settings.shadow) {
      shadow.map?.dispose()
      shadow.map = null
      shadow.mapSize.set(resolution, resolution)
    }
    shadows.enabled = !!settings.shadow
    shadows.needsUpdate = true
    const anisotropy = Math.min(
      renderer.capabilities.getMaxAnisotropy(),
      settings.texture,
    )
    world.traverse((o) => {
      const tex = o.material?.map
      if (tex && tex.anisotropy !== anisotropy) {
        tex.anisotropy = anisotropy
        tex.needsUpdate = true
      }
    })
    dirty = true
  }
  function render(dt) {
    if (target) renderer.setRenderTarget(target)
    renderer.render(world, cam)
    if (target) {
      renderer.setRenderTarget(null)
      material.uniforms.glow.value = settings.bloom
      material.uniforms.grade.value = settings.grade
      smear
        .set(yaw - lastYaw, lastPitch - pitch)
        .multiplyScalar(running && settings.motion && dt ? 0.0018 / dt : 0)
        .clampLength(0, 0.009)
      renderer.render(pass, lens)
    }
    lastYaw = yaw
    lastPitch = pitch
  }
  return { render, apply, resize, size }
}
