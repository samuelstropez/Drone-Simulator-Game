function clockText(value) {
  const minutes = Math.floor(value * 60) % 1440
  return (
    String(Math.floor(minutes / 60)).padStart(2, '0') +
    ':' +
    String(minutes % 60).padStart(2, '0')
  )
}
function createMenus() {
  const fields = el('fields'),
    panel = el('panel'),
    home = el('home'),
    primary = el('primary')
  const tabs = {
    settings: 'Flight',
    graphics: 'Graphics',
    world: 'World',
    audio: 'Audio',
  }
  const titles = {
    challenges: 'Challenges',
    controls: 'Controls',
    credits: 'Credits',
  }
  let active, chosen
  function options(items) {
    return items.map((v) => [v, String(v)])
  }
  function row(title, key, values) {
    const label = document.createElement('label')
    const name = document.createElement('span')
    name.textContent = title
    label.append(name)
    const range = values?.min !== undefined
    const control = document.createElement(
      !values || range ? 'input' : 'select',
    )
    const output = document.createElement('output')
    control.id = key
    if (range) {
      Object.assign(control, {
        type: 'range',
        min: values.min,
        max: values.max,
        step: values.step,
      })
      control.value = settings[key]
    } else if (!values) {
      control.type = 'checkbox'
      control.checked = settings[key]
    } else {
      for (const [value, text, locked] of values) {
        const option = new Option(text, value)
        option.disabled = !!locked
        control.add(option)
      }
      control.value = settings[key]
    }
    label.append(control)
    const showValue = () => {
      output.value =
        key === 'hour'
          ? clockText(+control.value)
          : Math.round(+control.value * 100) + '%'
    }
    if (range) {
      label.append(output)
      showValue()
    }
    fields.append(label)
    function change() {
      const value =
        control.type === 'checkbox'
          ? control.checked
          : typeof defaults[key] === 'number'
            ? +control.value
            : control.value
      settings[key] = value
      if (range) showValue()
      if (key === 'hour') weather.setHour(value)
      if (key === 'conditions') weather.setWeather(value)
      if (key === 'quality' && value !== 'Custom') {
        Object.assign(settings, presetValues(value))
        settings.motion = settings.grade = false
        display.apply()
        open('graphics')
      }
      if (graphicsKeys.includes(key) || key === 'motion' || key === 'grade') {
        settings.quality = 'Custom'
        el('quality').value = 'Custom'
        if (
          !['crowds', 'traffic', 'reflections', 'weatherQuality'].includes(key)
        )
          display.apply()
      }
      dirty = true
      saveSettings()
    }
    if (range) control.oninput = change
    else control.onchange = change
  }
  function action(label, handler, main = false) {
    const button = document.createElement('button')
    button.className = 'action' + (main ? ' main' : '')
    button.textContent = label
    button.onclick = handler
    fields.append(button)
    return button
  }
  function text(message) {
    const description = document.createElement('p')
    description.textContent = message
    fields.append(description)
  }
  const percent = { min: 0, max: 1, step: 0.05 }
  function open(tab) {
    active = tab
    panel.hidden = false
    home.hidden = true
    el('tabs').replaceChildren()
    fields.replaceChildren()
    el('light').hidden = tab !== 'world'
    el('panelTitle').textContent = titles[tab] || 'Settings'
    if (tabs[tab])
      for (const [id, title] of Object.entries(tabs)) {
        const button = document.createElement('button')
        button.className = id === tab ? 'current' : ''
        button.textContent = title
        button.dataset.tab = id
        button.onclick = () => {
          open(id)
          panel.scrollTop = 0
        }
        el('tabs').append(button)
      }
    if (tab === 'settings') {
      row('Flight model', 'flight', [
        ['arcade', 'Arcade'],
        ['simulation', 'Simulation'],
      ])
      row('First-person view', 'firstPerson')
      row('Capture mouse on click', 'capture')
      row('Mouse sensitivity', 'sensitivity', { min: 0.3, max: 2, step: 0.05 })
      row('Invert vertical aim', 'invert')
      row('Show HUD', 'hud')
      row('Show frame rate', 'counter')
      row('Drone paint', 'livery', [
        ['signal', 'Signal orange'],
        ['arctic', 'Arctic blue', !Object.keys(logbook.best).length],
        ['orchid', 'Orchid', logbook.found.length < 5],
      ])
      text(
        'Finish a course to unlock Arctic blue. Discover five locations to unlock Orchid. Simulation adds wind drift, inertia and slower braking.',
      )
    } else if (tab === 'world') {
      settings.hour = weather.hour
      settings.conditions = weather.conditions
      row('Time of day', 'hour', { min: 0, max: 23.99, step: 0.01 })
      row('Day and night cycle', 'cycle')
      row('Weather', 'conditions', Object.entries(weatherNames))
      text(
        'With the cycle enabled, one minute of flight advances the clock by one hour.',
      )
    } else if (tab === 'audio') {
      row('Master volume', 'volume', percent)
      row('Drone motors', 'motors', percent)
      row('City and weather', 'ambience', percent)
      text(
        'The soundscape starts when you fly. Headphones make it easier to hear traffic and people around you.',
      )
    } else if (tab === 'graphics') {
      row('Preset', 'quality', options([...Object.keys(presets), 'Custom']))
      row('Resolution', 'scale', [
        [0.5, '50%'],
        [0.65, '65%'],
        [0.85, '85%'],
        [1, 'Native'],
        [1.25, '125%'],
        [1.5, '150%'],
        [4, 'Fit 4K'],
      ])
      row(
        'View distance',
        'range',
        [800, 1600, 2400, 3200, 4000, 4600].map((m) => [m, m + ' m']),
      )
      row(
        'Texture filtering',
        'texture',
        [1, 2, 4, 8, 16].map((n) => [n, n + '×']),
      )
      row('Shadow map', 'shadow', [
        [0, 'Off'],
        ...options([512, 1024, 2048, 4096]),
      ])
      row('Thames reflections', 'reflections', [
        [0, 'Approximate'],
        [1, 'Standard'],
        [2, 'High'],
      ])
      row('Weather detail', 'weatherQuality', [
        [0, 'Low'],
        [1, 'Medium'],
        [2, 'High'],
      ])
      row('Pedestrian density', 'crowds', percent)
      row('Traffic density', 'traffic', percent)
      row('Frame limit', 'cap', [
        [0, 'Display'],
        ...options([30, 60, 90, 120, 144]),
      ])
      row('Anti-aliasing', 'aa')
      row('Bloom', 'bloom')
      row('Motion blur', 'motion')
      row('Colour grading', 'grade')
      action('Run benchmark', beginBenchmark, true).id = 'runBenchmark'
      text(
        'A 15-second flight over the Thames after warm-up. The frame cap and browser refresh rate affect the result.',
      )
      if (benchResult) text(benchResult)
    } else if (tab === 'challenges') {
      row('Gate size', 'difficulty', options(['Relaxed', 'Standard', 'Expert']))
      el('difficulty').addEventListener('change', () => open('challenges'))
      for (const [id, course] of courses.entries()) {
        const button = document.createElement('button')
        button.className = 'course'
        button.id = id ? 'course' + id : 'go'
        const best = bestFor(id, settings.difficulty)
        button.innerHTML =
          '<strong>' +
          course.name +
          '</strong><small>' +
          (isFinite(best)
            ? 'Best ' + best.toFixed(2) + ' s'
            : course.gates.length + ' gates') +
          '</small><span>' +
          course.description +
          '</span>'
        button.onclick = () => start(true, id)
        fields.append(button)
      }
      text(
        'Photographer  ·  ' +
          logbook.photos.length +
          ' / ' +
          subjects.length +
          '. In free flight, frame a landmark and press P to download a PNG. Try V for an unobstructed view.',
      )
      text(
        subjects
          .map((s) => (logbook.photos.includes(s.name) ? '✓ ' : '') + s.name)
          .join('  ·  '),
      )
      const hint = tokenSites.find((site, id) => !logbook.tokens.includes(id))
      text(
        'Sky tokens  ·  ' +
          logbook.tokens.length +
          ' / ' +
          tokenSites.length +
          '. ' +
          (hint
            ? 'Look for a gold diamond. ' + hint[0] + '.'
            : 'All collected.'),
      )
      text(
        'Explorer  ·  ' +
          logbook.found.length +
          ' / ' +
          locations.length +
          ' locations. Fly close to a landmark in free flight to discover it.',
      )
      text(
        'Pilot  ·  ' +
          courses.filter((_, id) =>
            Object.keys(logbook.best).some((key) => key.startsWith(id + '-')),
          ).length +
          ' / ' +
          courses.length +
          ' routes completed.',
      )
    } else if (tab === 'controls') {
      for (const [label, shortcut] of [
        ['Fly along aim / reverse', 'W / S'],
        ['Strafe', 'A / D'],
        ['Ascend / descend', '↑ / ↓'],
        ['Turn', '← / →'],
        ['Boost', 'Shift'],
        ['Level', 'Space'],
        ['Aim', 'Drag mouse'],
        ['Capture cursor', 'Click'],
        ['Zoom chase view', 'Scroll'],
        ['Change camera', 'V'],
        ['Toggle HUD', 'H'],
        ['Day / night', 'N'],
        ['Save photo in free flight', 'P'],
        ['Flight map', 'M'],
        ['Landmark jumps in free flight', '0 – 9'],
        ['Aerial view', 'F'],
        ['Reset', 'R'],
        ['Pause / resume', 'Esc'],
      ]) {
        const line = document.createElement('div')
        line.className = 'row'
        line.innerHTML = label + '<kbd>' + shortcut + '</kbd>'
        fields.append(line)
      }
    } else {
      text(
        'SKYLARK is an original London drone simulator. Its landmarks, vehicles, people and soundscape are generated locally.',
      )
      text(
        'London is compressed and reimagined for flight. This map is for gameplay only.',
      )
      text(
        'Built with Three.js r160 under the MIT licence. Manrope, Barlow Condensed and IBM Plex Mono are included under the SIL Open Font License. See the repository for full credits.',
      )
    }
  }
  function highlight(button) {
    if (chosen) chosen.classList.remove('selected')
    chosen = button
    chosen.classList.add('selected')
  }
  function refresh() {
    el('forecast').textContent = weatherNames[weather.conditions]
    el('clock').textContent = clockText(weather.hour)
    el('viewName').textContent = scenes[viewIndex].name
  }
  function back() {
    panel.hidden = true
    home.hidden = false
    active = null
    el('resume').hidden = !started
    el('title').textContent = started ? 'PAUSED' : 'SKYLARK'
    el('scenes').hidden = started
    el('free').innerHTML =
      '<svg><use href="#i-flight"/></svg>' +
      (started ? 'New free flight' : 'Free flight')
    highlight(el(started ? 'resume' : 'free'))
    refresh()
  }
  function keydown(e) {
    if (active) {
      if (e.code === 'Escape') back()
      return
    }
    if (e.code === 'Escape' && started) resume()
    if (e.code === 'KeyM') navigation.open()
    if (e.code === 'KeyN') {
      toggleNight()
      refresh()
    }
    if (e.code === 'Enter' && document.activeElement.tagName !== 'BUTTON')
      chosen.click()
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      e.preventDefault()
      const list = [...primary.querySelectorAll('button:not([hidden])')]
      highlight(
        list[
          (list.indexOf(chosen) +
            (e.code === 'ArrowUp' ? -1 : 1) +
            list.length) %
            list.length
        ],
      )
      chosen.focus()
    }
  }
  for (const button of primary.children) {
    button.onmouseenter = () => highlight(button)
    button.onfocus = () => highlight(button)
  }
  for (const b of document.querySelectorAll('[data-panel]'))
    b.onclick = () => {
      open(b.dataset.panel)
      panel.scrollTop = 0
    }
  el('light').onclick = () => {
    toggleNight()
    open('world')
  }
  el('prev').onclick = () => rotateScene(-1)
  el('next').onclick = () => rotateScene(1)
  el('here').onclick = () => launchAt(scenes[viewIndex])
  el('free').onclick = () => start(false)
  el('resume').onclick = resume
  el('back').onclick = back
  back()
  return { open, back, refresh, keydown }
}
