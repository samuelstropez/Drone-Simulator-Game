"""Collect five world tokens, verify three photo angles and export a real PNG."""
from benchmark import launch, page_for, sync_playwright

with sync_playwright() as w:
    browser=launch(w)
    page,errors=page_for(browser)
    page.evaluate("el('here').click()")
    assert page.evaluate('p.x===365 && weather.hour===17.5 && running')
    page.evaluate("pause();menus.open('settings');el('counter').click();resume();updateHud()")
    assert page.evaluate("el('fpsReadout').textContent.includes('FPS')")
    token_count=page.evaluate("""()=>{
      for (const [name,x,y,z] of tokenSites) {
        p.set(x,y,z)
        if (blocked(p)) throw Error('Inaccessible token at '+name)
        updateTokens()
      }
      return logbook.tokens.length
    }""")
    assert token_count==5
    names=page.evaluate("""()=>[1,2,4].map(id=>{
      visit(id);chase();cam.updateMatrixWorld()
      return framedSubject()
    })""")
    print('Landmarks recognised',names,flush=True)
    assert names==['Elizabeth Tower','Tower Bridge','London Eye'], names
    page.evaluate("""()=>{
        Object.assign(settings,presetValues('Low'))
        display.apply()
    }""")
    page.keyboard.press('p')
    with page.expect_download(timeout=120000) as event:
        page.evaluate('draw()')
    path=event.value.path()
    assert path.read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
    assert page.evaluate("logbook.photos.includes('London Eye')")
    page.reload()
    assert page.evaluate("logbook.tokens.length===5 && logbook.photos.length===1")
    assert not errors, errors
    print('Tokens, position launch, FPS, PNG capture and local save passed.')
    browser.close()
