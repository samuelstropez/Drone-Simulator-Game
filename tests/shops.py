"""Check the complete retail strip against the actual flight collision grid."""
from benchmark import launch, page_for, sync_playwright

with sync_playwright() as w:
    browser = launch(w)
    page, errors = page_for(browser)
    checks = page.evaluate("""() => {
      let aisles = 0, blockedChecks = 0
      for (const side of [-1,1]) {
        for (let row = -12; row <= 12; row++) {
          const z = row * 16
          const solid = (x,y,dz) => blocked(new V(side*x, y, z+dz))
          for (let x=8; x<=29; x+=.25) {
            for (const dz of [-1,0,1])
              if (solid(x,2,dz)) throw Error('Obstructed aisle at '+[side*x,z+dz])
          }
          aisles++
          for (const target of [
            [9,2,-5], [28,2,5], [18.5,1.55,-4], // Glass and till
            [17,0.7,4], [14.5,3.5,4], [14,1,7.1], // Counter or table, pendant, shelves
            [18,4.3,0], [18,1,7.9], // Ceiling and wall
          ]) {
            if (!solid(...target)) throw Error('Missing collision '+[side,row,...target])
            blockedChecks++
          }
        }
      }
      // Keep the climb line through both timed-course shops navigable.
      for (const z of [16,48])
        for (let x=0; x<=34; x+=.1)
          if (blocked(new V(x,2,z))) throw Error('Blocked course '+[x,z])
      return [aisles, blockedChecks]
    }""")
    assert checks == [50, 400], checks
    # A single kilometre-scale terrain triangle used to occlude the wooden
    # floor on this turn. Sample the actual opaque pixels below the drone.
    page.set_viewport_size(dict(width=512, height=288))
    pixels = page.evaluate("""()=>{
      start(false)
      weather.setHour(12)
      time=14.7
      const gl=renderer.getContext()
      const result=[]
      for (const [x,y,angle] of [[14,1.9,1.13],[13.5,1.8,2.07]]) {
        p.set(x,y,16);yaw=angle;pitch=-.09
        draw()
        const rgba=new Uint8Array(4)
        gl.readPixels(256,20,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba)
        result.push([...rgba])
      }
      return result
    }""")
    assert all(r>b+20 for r,g,b,a in pixels),pixels
    print("Floor survived both camera angles",pixels)
    assert not errors, errors
    print('50 shop aisles, 400 fixture and shell collisions and both course crossings passed.')
    browser.close()
