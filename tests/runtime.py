"""Real requestAnimationFrame loop, live preset swaps and a timed flyover."""
import json
from pathlib import Path
from benchmark import launch, serve, sync_playwright

with sync_playwright() as w:
    browser=launch(w)
    page=browser.new_page(viewport=dict(width=640,height=360))
    errors=[]
    page.on('pageerror',lambda exc: errors.append(str(exc)))
    page.on('console',lambda msg: errors.append(msg.text) if msg.type=='error' else None)
    page.add_init_script("""localStorage.setItem('skylark.options',JSON.stringify({
      scale:.65,range:800,shadow:0,texture:1,traffic:.35,crowds:.35,reflections:0,
      weatherQuality:0,quality:'Low',aa:false,cap:60
    }))""")
    page.set_default_timeout(120000)
    page.goto(serve(Path.cwd()))
    page.wait_for_function("el('loading').hidden")
    assert not errors,errors
    page.locator('#free').dispatch_event('click')
    page.keyboard.down('w')
    page.wait_for_function('p.z < 68')
    page.keyboard.up('w')
    page.keyboard.press('Escape')
    assert page.evaluate('!running && started')
    print('Live start, takeoff and pause passed',flush=True)
    page.evaluate("""()=>{
      menus.open('graphics')
      for(let n=0;n<8;n++) {
        settings.motion=settings.grade=settings.bloom=!!(n%2)
        display.apply()
      }
      dirty=true
    }""")
    page.wait_for_function('!dirty')
    assert not errors,errors
    page.evaluate("""()=>{
      settings.motion=settings.grade=settings.bloom=false
      display.apply()
      beginBenchmark()
    }""")
    page.wait_for_function('!benchmark')
    result=page.evaluate("""()=>({
       message:benchResult, renderer:renderer.getContext().getParameter(
         renderer.getContext().getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL),
       restored:started && !running && p.z<68, memory:renderer.info.memory
    })""")
    print(json.dumps(result),flush=True)
    assert result['restored'] and 'FPS' in result['message'],result
    assert not errors,errors
    browser.close()
