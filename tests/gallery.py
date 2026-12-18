"""Capture real game frames at reproducible camera locations and times."""
from pathlib import Path
from benchmark import launch, page_for, sync_playwright
import os

views = {
    'menu': '',
    'westminster': 'visit(1);weather.setHour(17.6)',
    'street': 'start(false);weather.setHour(14);time=15',
    'bridge': 'visit(2);weather.setHour(16.5)',
    'eye': 'visit(4)',
    'canary-wharf': 'visit(5);weather.setHour(14.75)',
    'rain': """start(false);p.set(0,3,73);pitch=-.07;yaw=.035;
        weather.setWeather('downpour');weather.setHour(19.55);time=15""",
    'interior': """start(false);weather.setWeather('clear');weather.setHour(12);
        p.set(14,1.85,0);yaw=1.1;pitch=-.08;time=15""",
    'crowd': """start(false);p.set(125,1.77,-550);pitch=-.07;yaw=1.13;
        weather.setHour(12);time=16.3;settings.firstPerson=true""",
    'aerial': """start(false);settings.firstPerson=false;p.set(-170,390,180);
        pitch=-.64;yaw=.48;weather.setHour(15.5)""",
    'night': 'visit(1);weather.setHour(22)',
    'course': "start(true);weather.setHour(16)",
    'map': 'start(false);navigation.open()',
}
if __name__=='__main__':
    path=Path(os.getenv('CAPTURE_DIR','captures'))
    path.mkdir(exist_ok=True,parents=True)
    with sync_playwright() as w:
        browser=launch(w)
        page,errors=page_for(browser)
        page.set_viewport_size(dict(width=1280,height=720))
        page.evaluate('document.fonts.ready')
        for name,setup in views.items():
            if os.getenv('VIEWS') and name not in os.environ['VIEWS'].split(','):
                continue
            page.evaluate("""() => {
                settings.firstPerson=false
                weather.setWeather('clouds')
                """ + setup + """;
                draw()
                if(started && blocked(p)) throw Error('Camera inside geometry')
            }""")
            page.screenshot(path=str(path/(name+'.jpg')),quality=91,timeout=120000)
            assert not errors,errors
            print(name,flush=True)
        browser.close()
