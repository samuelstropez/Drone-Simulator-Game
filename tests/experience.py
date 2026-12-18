"""Exercise real UI transitions and race physics while controlling the game clock."""
from benchmark import launch, page_for, sync_playwright

with sync_playwright() as w:
    browser=launch(w)
    page, errors=page_for(browser)
    page.evaluate("el('loading').hidden=true")
    def click(selector):
        page.locator(selector).dispatch_event('click')
    def select(selector,value):
        page.locator(selector).evaluate("""(e,v)=>{e.value=v;e.dispatchEvent(new Event('change'))}""",value)

    click('[data-panel=settings]')
    select('#flight','simulation')
    click('#invert')
    click('[data-tab=graphics]')
    for name in ['Medium','Low','High','Ultra','Cinematic','High']:
        select('#quality',name)
        assert page.evaluate('name=>graphicsKeys.every(k=>settings[k]===presetValues(name)[k])',name)
    select('#scale','0.5')
    assert page.evaluate('settings.quality==="Custom" && display.size.x===480')
    click('[data-tab=world]')
    select('#conditions','storm')
    assert page.evaluate("weather.rain===1")
    click('#cycle')
    click('#back')
    click('#free')
    page.keyboard.press('v')
    page.keyboard.press('h')
    assert page.evaluate('running && !settings.hud && settings.firstPerson')
    page.keyboard.press('m')
    assert page.evaluate('!running && navigation.active')
    click('#plus')
    assert page.evaluate("""()=>{
      const a=navigation.unproject(...navigation.project(458,-1204))
      return Math.abs(a.x-458)+Math.abs(a.z+1204)<1e-6
    }""")
    page.mouse.click(550,320)
    assert page.evaluate('!!navigation.waypoint')
    click('#clearPin')
    assert page.evaluate('!navigation.waypoint')
    page.keyboard.press('m')
    assert page.evaluate('running')
    print('Menus, presets, map and camera passed',flush=True)
    assert page.evaluate("""()=>locations.every(s=>{
      visit(s.id);chase();return !blocked(p)&&!blocked(cam.position)
    })""")
    page.evaluate("""()=>{Object.assign(settings,defaults);saveSettings();pause();menus.open("challenges")}""")
    for i in range(4):
        click('#course'+str(i) if i else '#go')
        result=page.evaluate("""()=>{
          keys.add("KeyW")
          const passed=[]
          for(let k=0;k<24000&&running;k++){
            const d=route[idx].p.clone().sub(p)
            yaw=Math.atan2(d.x,-d.z)
            pitch=Math.atan2(d.y,Math.hypot(d.x,d.z))
            const old=idx
            step(1/120)
            if(old!==idx)passed.push(old+1)
          }
          return {passed,finished: !started && isFinite(bestFor(courseId,runDifficulty)),
            position:p.toArray(),count:route.length}
        }""")
        print(i,result,flush=True)
        assert result['passed']==list(range(1,result['count']+1)) and result['finished']
        if i<3: click('[data-panel=challenges]')
    page.evaluate("""()=>{settings.sensitivity=.65;saveSettings()}""")
    page.reload()
    assert page.evaluate('settings.sensitivity===.65 && Object.keys(logbook.best).length===4')
    assert not errors,errors
    print('All views, routes, best times and preference persistence passed.')
    browser.close()
