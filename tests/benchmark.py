"""Measure submitted geometry at fixed views. FPS depends on the host GPU."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
import atexit

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

def serve(directory):
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(directory)))
    Thread(target=server.serve_forever, daemon=True).start()
    atexit.register(server.shutdown)
    return 'http://127.0.0.1:%d/' % server.server_port

def launch(w):
    options = {}
    if os.getenv('CHROME_BIN'):
        options['executable_path'] = os.environ['CHROME_BIN']
    if os.getenv('SOFTWARE_GL'):
        options['args'] = ['--enable-unsafe-swiftshader']
    return w.chromium.launch(**options)

def page_for(browser):
    page = browser.new_page(viewport=dict(width=960, height=540))
    errors = []
    page.on('pageerror', lambda err: errors.append(str(err)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.add_init_script('window.requestAnimationFrame=()=>0')
    if os.getenv('THREE_JS'):
        page.route('**/three.min.js',lambda r:r.fulfill(path=os.environ['THREE_JS']))
    page.goto(serve(Path.cwd()), timeout=60000)
    assert not errors, errors
    return page, errors

def benchmark(page):
    measurements = {}
    for name,setup in [
        ('street','start(false)'),
        ('palace','visit(1)'),
        ('bridge','visit(2)'),
        ('abbey','visit(3)'),
        ('eye','visit(4)'),
        ('aerial','start(false);p.set(-170,390,180);pitch=-.58;yaw=.48'),
        ('shop','start(false);p.set(16,1.9,48);yaw=Math.PI/2'),
        ('outskirts','start(false);p.set(1010,68,952);pitch=-.31;yaw=1.9')
    ]:
        measurements[name]=page.evaluate('''()=>{'''+setup+''';
            setNight(true); time=15; draw();draw()
            return {calls:renderer.info.render.calls, triangles:renderer.info.render.triangles}
        }''')
        if os.getenv('CAPTURE_DIR'):
            page.screenshot(path=str(Path(os.environ['CAPTURE_DIR'])/(name+'.jpg')))
        print(name,measurements[name],flush=True)
    return measurements

if __name__=='__main__':
    with sync_playwright() as w:
        browser=launch(w)
        page, errors=page_for(browser)
        measurements=benchmark(page)
        assert not errors, errors
        print(json.dumps(measurements))
        browser.close()
