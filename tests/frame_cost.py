"""Measure synchronised frame cost on the same host, one revision at a time.

Run from a checkout root. To measure an older CDN build, supply THREE_JS.
These deliberately serialised draws are for local comparisons only.
"""
import json
from benchmark import launch, page_for, sync_playwright

with sync_playwright() as w:
    browser = launch(w)
    page, errors = page_for(browser)
    page.set_viewport_size(dict(width=640, height=360))
    result = page.evaluate("""()=>{
        visit(2)
        setNight(true)
        const gl=renderer.getContext()
        const sample=new Uint8Array(4)
        const samples=[]
        for(let i=0;i<8;i++) {
            time=15+i/60
            const before=performance.now()
            draw()
            gl.readPixels(320,180,1,1,gl.RGBA,gl.UNSIGNED_BYTE,sample)
            if (i>=2) samples.push(performance.now()-before)
        }
        const debug=gl.getExtension('WEBGL_debug_renderer_info')
        return {size:[gl.drawingBufferWidth,gl.drawingBufferHeight],
            renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):'masked',
            samples,averageMs:samples.reduce((a,b)=>a+b,0)/samples.length}
    }""")
    assert not errors,errors
    print(json.dumps(result))
    browser.close()
