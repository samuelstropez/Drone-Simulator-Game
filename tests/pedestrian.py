"""Exercise neighbourhood paths and animation state in an initialized game."""
from benchmark import launch, page_for, sync_playwright


def check_pedestrians(page):
    values = page.evaluate("""()=>{
      const previous = [weather.hour, weather.conditions, settings.crowds]
      const street = new V(0, 2, 48)
      const counts = {}
      try {
        settings.crowds = 1
        weather.setHour(12)
        weather.setWeather('clear')
        const crossings = districtLife.nearby(street).filter(r => r.job === 'cross')
        counts.crossings = crossings.length
        for (const route of crossings) {
          let last
          for (let k = 0; k <= 800; k++) {
            const t = k / 10, trip = crossingTrip(t, route)
            if (Math.abs(trip.X) < 5 && pedestrianSignal(t, route.z) < 0)
              throw Error('Crossed on red')
            if (last && Math.abs(last.X - trip.X) > 0.16)
              throw Error('Crossing position discontinuity')
            if (blocked({x: trip.X, y: 1, z: trip.Z}))
              throw Error('Blocked crossing path')
            last = trip
          }
        }
        // A visitor sidesteps an occupied spot and recentres on a clear path.
        const space = pedestrianSpace(), walker = {}
        if (!space.place({}, 6, 48, 0, 0.025, false, 0)
            || !space.place(walker, 6, 48, 0, 0.025, true, 0)
            || Math.abs(walker.x - 6) < 0.55)
          throw Error('No lateral separation on the pavement')
        space.clear()
        if (!space.place(walker, 6, 48, 0, 0.025, true, 1)
            || Math.abs(walker.x - 6) > 0.02)
          throw Error('Did not return to pavement path')
        if (space.place({}, 9, 53, 0, 0.025, false, 0))
          throw Error('Occupied a shop window')
        counts.plaza = updatePeople(15, new V(130, 2, -553)).near
        const dry = updatePeople(15, street)
        counts.dry = dry.count
        counts.onGreen = dry.crossing
        counts.onRed = updatePeople(30, street).crossing
        counts.reacting = updatePeople(32, new V(-53.1, 1.8, -131)).reacting
        weather.setHour(2)
        counts.night = updatePeople(15, street).count
        weather.setHour(12)
        weather.setWeather('downpour')
        const wet = updatePeople(15, street)
        counts.rain = wet.count
        counts.umbrellas = wet.umbrellas
        settings.crowds = 0
        counts.disabled = updatePeople(15, street).count
        return counts
      } finally {
        settings.crowds = previous[2]
        weather.setWeather(previous[1])
        weather.setHour(previous[0])
        updatePeople(time, p)
      }
    }""")
    assert values['crossings'] == 8 and values['plaza'] > 0, values
    assert values['onGreen'] > 0 and values['onRed'] == 0, values
    assert values['reacting'] > 0 and values['umbrellas'] > 0, values
    assert 0 < values['night'] < values['dry'] <= 220, values
    assert 0 < values['rain'] < values['dry'] and values['disabled'] == 0, values
    print('Pedestrian behaviour', values)


if __name__ == '__main__':
    with sync_playwright() as w:
        browser = launch(w)
        page, errors = page_for(browser)
        check_pedestrians(page)
        assert not errors, errors
        browser.close()
