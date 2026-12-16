"""Headless browser regression checks. Run from the repository root."""
from benchmark import launch, page_for, sync_playwright

with sync_playwright() as w:
    browser=launch(w)
    page, errors=page_for(browser)
    page.evaluate('draw()')
    page.locator('#free').dispatch_event('click')
    page.mouse.move(450,300)
    page.mouse.down()
    page.mouse.move(450,185)
    page.keyboard.down('w')
    height=page.evaluate('()=>{for(let i=0;i<60;i++)step(1/120);return p.y}')
    assert height>2
    page.mouse.move(450,410)
    assert page.evaluate('()=>{for(let i=0;i<60;i++)step(1/120);return p.y}') < height
    page.mouse.up()
    page.keyboard.press('Space')
    assert page.evaluate('pitch===0')
    page.keyboard.press('Escape')
    assert page.evaluate('!running && !keys.size')
    page.keyboard.press('Escape')
    assert page.evaluate('running && !keys.size')
    for code in '1234':
        page.keyboard.press(code)
        assert page.evaluate('()=>{draw();return !blocked(p)&&cam.position.distanceTo(p)>.38}')
    page.keyboard.press('n')
    assert page.evaluate('night.value===0')
    page.keyboard.press('r')
    assert page.evaluate('p.y===2&&p.z===69')
    assert page.evaluate('blocked(new V(0,.1,0)) && blocked(new V(2301,10,0))')
    counts=page.evaluate("""()=>{
      let count=0
      const jobs=new Set()
      for(let x=-2100;x<=2100;x+=300)for(let z=-2100;z<=2100;z+=300){
        const pos=new V(x,2,z),near=districtLife.nearby(pos)
        for(const r of near)jobs.add(r.job)
        updatePeople(count*.43,pos);updateTraffic(count*.43,pos)
        for(const m of world.children)if(m.isInstancedMesh&&m.count>m.instanceMatrix.count)
          throw Error('Instance overflow at '+x+','+z)
        count++
      }
      return [count,Array.from(jobs)]
    }""")
    assert counts[0]==225 and {'play','dog','buy','walk'}.issubset(counts[1])
    print('Crowd and traffic capacity checks',counts)
    run=page.evaluate("""()=>{
      start(true);keys.add('KeyW')
      const passed=[]
      for(let j=0;j<20000&&running;j++){
        const d=route[idx].p.clone().sub(p)
        yaw=Math.atan2(d.x,-d.z);pitch=Math.atan2(d.y,Math.hypot(d.x,d.z))
        const prior=idx;step(1/120)
        if(prior!==idx) passed.push(prior+1)
      }
      return [passed,el('result').textContent]
    }""")
    assert run[0]==list(range(1,11)) and 'Course complete' in run[1],run
    print(run)
    assert not errors, errors
    browser.close()
