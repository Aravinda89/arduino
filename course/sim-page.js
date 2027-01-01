// The simulator page: the code editor, the virtual board you can touch, and
// the check button for the practice challenges.

const SimPage = (() => {
  const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const M = SimBoard.MODULES, CODE = 'wio-course-code-v1';
  const RIGHT = ['none', 'led', 'ledbutton', 'button', 'touch', 'pir', 'knob', 'moisture', 'sonar', 'dht', 'stick'], LEFT = ['none', 'lcd', 'accel'];
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'press', a: 'A', b: 'B', c: 'C' };
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(CODE)) || {}; } catch { /* private window */ }
  const keep = () => { try { localStorage.setItem(CODE, JSON.stringify(saved)); } catch { /* full or blocked */ } };

  let root, cfg, files, file, before, inputs, machine, raf = 0, last = 0, target = 0, card, job = 0, quiet = false, shownSerial;
  const $ = s => root.querySelector(s);

  // ---------- Sound ----------
  let audio, osc, gain, pitch = 0;
  function sound(hz) {
    if (quiet || document.hidden) hz = 0;
    if (hz === pitch || !audio) return; pitch = hz;
    if (hz) osc.frequency.setValueAtTime(Math.min(hz, 12000), audio.currentTime);
    gain.gain.setValueAtTime(hz ? 0.04 : 0, audio.currentTime);
  }
  function wakeAudio() {
    if (!audio) try { audio = new AudioContext(); osc = audio.createOscillator(); gain = audio.createGain(); osc.type = 'square'; gain.gain.value = 0; osc.connect(gain).connect(audio.destination); osc.start(); } catch { audio = null; }
    audio?.resume?.();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) sound(0); });

  // ---------- The board ----------
  const slider = (name, label, min, max, unit, step = 1) => `<label class="ctl"><span>${label}</span><input type="range" data-in="${name}" min="${min}" max="${max}" step="${step}" value="${inputs[name]}" data-unit="${unit}"><output>${inputs[name]}${unit}</output></label>`;
  const hold = (name, label) => `<button class="hold" data-hold="${name}">${esc(label)}</button>`;
  function controls(m) {
    const k = m.kind, lamp = '<i class="lamp" data-lamp></i>';
    return k === 'press' ? hold('press', m.label) : k === 'ledbutton' ? lamp + hold('press', m.label) : k === 'led' ? lamp
      : k === 'slide' ? slider('slide', m.label, 0, 100, ' %') : k === 'sonar' ? slider('cm', 'Distance', 3, 200, ' cm')
      : k === 'dht' ? slider('celsius', 'Temperature', 0, 50, ' °C') + slider('humidity', 'Humidity', 20, 90, ' %')
      : k === 'joystick' ? slider('jx', 'X', -1, 1, '', 0.05) + slider('jy', 'Y', -1, 1, '', 0.05) + hold('press', m.label)
      : k === 'stick' ? `<div class="leds">${'<i></i>'.repeat(10)}</div>` : k === 'lcd' ? '<pre class="lcd16" aria-label="LCD text"></pre>' : '';
  }
  function port(side, title, list) {
    const now = cfg[side], m = M[now]; if (!cfg.free && now === 'none') return '';
    return `<div class="mod"><div class="modhead"><span>${title}</span>${cfg.free && cfg.board === 'wio' ? `<select data-port="${side}" aria-label="${title}">${list.map(x => `<option value="${x}" ${x === now ? 'selected' : ''}>${esc(M[x].n)}</option>`).join('')}</select>` : `<b>${esc(m.n)}</b>`}</div>${now === 'none' ? '' : controls(m)}</div>`;
  }
  function drawBench() {
    const src = Object.values(files).join('\n'), wio = cfg.board === 'wio', built = [];
    if (/WIO_LIGHT/.test(src)) built.push(slider('light', 'Light', 0, 100, ' %'));
    if (/WIO_MIC/.test(src)) built.push(slider('sound', 'Noise', 0, 100, ' %'));
    if (/LIS3DHTR/.test(src)) built.push(slider('tiltY', 'Tilt sideways', -0.9, 0.9, '', 0.05), slider('tiltX', 'Tilt forward', -0.9, 0.9, '', 0.05), hold('shake', 'Shake'));
    const five = [['up', '▲'], ['left', '◀'], ['press', '●'], ['right', '▶'], ['down', '▼']].map(([k, s]) => `<button data-key="${k}" class="k-${k}" aria-label="5-way switch ${k}">${s}</button>`).join('');
    $('.bench').innerHTML = (wio
      ? `<div class="wio" tabindex="0" aria-label="Wio Terminal. Keys: arrows, Enter, A, B and C."><div class="tops">${['C', 'B', 'A'].map(k => `<button data-key="${k}" aria-label="Button ${k}">${k}</button>`).join('')}</div>
         <div class="face"><canvas width="640" height="480" role="img" aria-label="The screen"></canvas><div class="five">${five}</div></div>
         <div class="foot"><span><i class="lamp blue" data-led></i> Blue LED</span><span class="buzz">Buzzer: silent</span></div></div>
         <div class="mods">${port('left', 'Left port', LEFT)}${port('right', 'Right port', RIGHT)}</div>`
      : `<div class="uno" tabindex="0" aria-label="Arduino Uno">${cfg.drawing}<div class="foot"><span><i class="lamp amber" data-led></i> LED on pin 13</span><span class="buzz"></span></div></div>${cfg.right === 'none' ? '' : `<div class="mods">${port('right', 'Module')}</div>`}`)
      + (built.length ? `<div class="mod"><div class="modhead"><span>Built into your Wio Terminal</span></div>${built.join('')}</div>` : '')
      + `<div class="file serial"><header><span>Serial Monitor</span><button data-do="clear">Clear</button></header><pre tabindex="0" aria-label="Serial Monitor"></pre><form><input aria-label="Text to send" placeholder="Send text to the board" autocomplete="off"><button>Send</button></form></div>
         <div class="file cardbox" hidden><header><span>microSD card</span></header><pre tabindex="0"></pre></div>`;
    shownSerial = null;
    const c = $('canvas'); if (c) { const g = c.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); }
  }
  const makeCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; c.getContext('2d').scale(2, 2); return c; };

  function show() {                                     // copies the state of the board to the page
    const d = machine?.dev; if (!d) return;
    const led = d.pins[13] || 0, mod = d.pins[d.wires.y] || 0, hz = d.sounding();
    $('[data-led]').style.setProperty('--on', led); $('[data-lamp]')?.style.setProperty('--on', Math.sqrt(mod));
    sound(hz); const b = $('.buzz'), say = hz ? `Buzzer: ${Math.round(hz)} Hz` : cfg.board === 'wio' ? 'Buzzer: silent' : ''; if (b.textContent !== say) b.textContent = say;
    const lcd = $('.lcd16'), rows = d.lcd.rows.join('\n'); if (lcd && lcd.textContent !== rows) lcd.textContent = rows;
    $('.leds')?.querySelectorAll('i').forEach((el, i) => { const [c, br] = d.leds[i] || [0, 0]; el.style.background = c ? `#${c.toString(16).padStart(6, '0')}` : ''; el.style.opacity = c ? 0.45 + 0.55 * br / 255 : ''; });
    if (d.serial !== shownSerial) { const p = $('.serial pre'), low = p.scrollHeight - p.scrollTop - p.clientHeight < 30; shownSerial = d.serial; p.textContent = d.serial.slice(-6000); if (low) p.scrollTop = p.scrollHeight; }
    const names = Object.keys(d.files), box = $('.cardbox'); box.hidden = !names.length;
    if (names.length) { const t = names.map(n => `${n}\n${d.files[n].slice(-1500)}`).join('\n'), p = box.querySelector('pre'); if (p.textContent !== t) p.textContent = t; }
    if (d.tones.length > 500) d.tones.length = 0;
  }

  // ---------- Running ----------
  function say(text, kind = '') { const s = $('.say'); s.textContent = text; s.className = 'say ' + kind; }
  function mark(line, name) {                           // points at the line with the mistake
    const pad = $('.pad'); pad.classList.toggle('err', !!line); if (!line) return;
    if (name && name !== file && files[name] != null) { file = name; drawCode(); }
    pad.style.setProperty('--l', line); const ed = $('.ed'), y = (line - 1) * parseFloat(getComputedStyle($('textarea')).lineHeight); if (y < ed.scrollTop || y > ed.scrollTop + ed.clientHeight - 60) ed.scrollTop = Math.max(0, y - 80);
  }
  const problem = e => { say((e.line ? `Line ${e.line}${Object.keys(files).length > 1 ? ' of ' + e.file : ''}: ` : '') + e.message, 'bad'); mark(e.line, e.file); };
  function stop(text) {
    cancelAnimationFrame(raf); machine = null; sound(0); if (!root) return;
    const b = $('[data-do=run]'); if (b) b.textContent = 'Run'; if (text !== undefined) say(text);
  }
  function run() {
    stop(); mark(0); drawBench(); wakeAudio();
    const c = $('canvas'), ctx = c?.getContext('2d'); if (ctx) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 320, 240); }
    try { machine = SimBoard.start(files, cfg.main, cfg.board, { left: cfg.left, right: cfg.right, wires: cfg.wires, ctx, makeCanvas, inputs }); }
    catch (e) { if (!(e instanceof SketchError)) throw e; return problem(e); }
    machine.dev.seed = Date.now() | 1; machine.dev.files = card; target = 0; last = performance.now();
    $('[data-do=run]').textContent = 'Stop'; say('Running', 'good'); $('.wio,.uno').focus({ preventScroll: true });
    raf = requestAnimationFrame(frame);
  }
  function frame(t) {
    if (!machine) return;
    target += Math.max(0, Math.min(250, t - last)) * 1000; last = t;
    if (!machine.run(target, performance.now() + 13)) target = machine.now;      // a slow computer: run slower, don't freeze
    show(); if (machine.error) { const e = machine.error; stop(); return problem(e); }
    raf = requestAnimationFrame(frame);
  }
  const change = go => { if (machine) machine.dev.change(go); else go(inputs); };

  // ---------- The editor ----------
  function drawCode() {
    const names = Object.keys(files), src = files[file];
    $('.tabs').innerHTML = names.length > 1 ? names.map(n => `<button data-file="${esc(n)}" aria-pressed="${n === file}">${esc(n)}</button>`).join('') : `<span>${esc(file)}</span>`;
    $('textarea').value = src; paint();
  }
  function paint() {
    const src = files[file]; $('.pad code').innerHTML = cfg.colour(src) + '\n';
    $('.nums').textContent = src.split('\n').map((_, i) => i + 1).join('\n');
  }
  let timer = 0;
  function edited() {
    files[file] = $('textarea').value; paint(); mark(0); before = null; resetLabel();
    clearTimeout(timer); const id = cfg.id, now = { ...files }; timer = setTimeout(() => { saved[id] = now; keep(); }, 400);
  }
  const resetLabel = () => { $('[data-do=reset]').textContent = before ? 'Put my code back' : 'Start again'; };
  function reset() {
    clearTimeout(timer); const mine = files;
    if (before) { files = before; before = null; saved[cfg.id] = { ...files }; } else { before = mine; files = { ...cfg.files }; delete saved[cfg.id]; }
    keep(); if (!(file in files)) file = cfg.main; stop(before ? 'Back to the first version of the code.' : 'Your code is back.'); mark(0); drawCode(); resetLabel(); const r = $('.results'); if (r) r.innerHTML = '';
  }

  // ---------- Checking a challenge ----------
  async function check() {
    stop(); mark(0); const d = cfg.drill, mine = ++job, src = files[file], out = $('.results'), b = $('[data-do=check]');
    say('Checking your code…'); out.innerHTML = ''; b.disabled = true; let good = 0;
    try {
      for (const t of d.tests) {
        await new Promise(r => setTimeout(r, 20)); if (mine !== job) return;
        const r = PRACTICE.one(d, src, t); good += r.ok;
        out.insertAdjacentHTML('beforeend', `<li class="${r.ok ? 'yes' : 'no'}"><b>${r.ok ? '✓' : '✗'}</b><span>${esc(r.say)}</span><em>${r.ok ? 'Works' : 'Not yet'}</em></li>`);
      }
      if (good === d.tests.length) { say('Solved! Now press Copy and try it on your real board.', 'good'); cfg.solved(); $('.next').hidden = false; }
      else say(`${good} of ${d.tests.length} work. Press Run and try it by hand to see what happens.`, 'bad');
    } catch (e) { if (!(e instanceof SketchError)) throw e; problem(e); } finally { if (mine === job) b.disabled = false; }
  }

  // ---------- Opening and closing ----------
  // config: { id, title, over, intro, main, files, board, left, right, wires, drawing, free, drill, solved, colour, links }
  function open(el, config) {
    close(); root = el; cfg = { left: 'none', right: 'none', ...config }; file = cfg.main; before = null; card = {}; job++;
    files = { ...cfg.files, ...(saved[cfg.id] || {}) }; inputs = SimBoard.inputs(cfg.right); const d = cfg.drill;
    root.innerHTML = `<section class="band blue"><div class="in"><p>${esc(cfg.over)}</p><h1>${esc(cfg.title)}</h1><p>${cfg.intro}</p></div></section>
    <section class="band"><div class="in"><div class="bar2"><button class="btn" data-do="run">Run</button>${d ? '<button data-do="check">Check my code</button>' : ''}<button data-do="sound" aria-pressed="${!quiet}">Sound ${quiet ? 'off' : 'on'}</button><p class="say" role="status">${d ? 'Write your code, run it, then check it.' : 'Press Run to start the board.'}</p></div>
     <div class="sim ${d ? 'drill' : ''}"><div class="bench"></div><div class="side">
      ${d ? '<ul class="results" aria-label="Test results"></ul>' + `<p class="next" hidden>${cfg.links.next}</p>` : ''}
      <div class="file"><header><div class="tabs"></div><div><button data-do="reset">Start again</button><button data-do="copy">Copy</button></div></header><div class="ed"><pre class="nums" aria-hidden="true"></pre><div class="pad"><pre aria-hidden="true"><code></code></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off" aria-label="Your code"></textarea></div></div></div>
      ${d ? `<div><details><summary>Give me a hint</summary><p>${esc(d.hint)}</p></details><details><summary>Show one solution</summary><div class="file" style="margin-top:8px"><pre tabindex="0"><code>${cfg.colour(d.solution)}</code></pre></div></details></div>` : ''}
      <p class="dim">${cfg.links.after}</p></div></div></div></section>`;
    drawBench(); drawCode();
  }
  function close() { job++; stop(); if (root) root.innerHTML = ''; root = null; }

  function events(el) {
    const held = new Map();
    const since = new WeakMap(), ends = new WeakMap();
    const press = (b, on) => {                          // a quick tap still lasts 80 ms, so the sketch can see it
      clearTimeout(ends.get(b)); if (on) since.set(b, performance.now());
      const go = () => { b.classList.toggle('down', on); const { key, hold } = b.dataset; change(i => { if (key) i.keys[key] = on; else i[hold] = on; }); };
      const left = on ? 0 : 80 - (performance.now() - since.get(b)); if (left > 0) ends.set(b, setTimeout(go, left)); else go();
    };
    el.addEventListener('pointerdown', e => { const b = e.target.closest('[data-key],[data-hold]'); if (!b || e.button) return; held.set(e.pointerId, b); try { b.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ } press(b, true); });
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, e => {
      const b = held.get(e.pointerId); if (b) { held.delete(e.pointerId); press(b, false); }
      const j = e.target.dataset?.in; if (j === 'jx' || j === 'jy') { e.target.value = 0; slide(e.target); }        // a joystick springs back
    });
    el.addEventListener('contextmenu', e => { if (e.target.closest('[data-key],[data-hold]')) e.preventDefault(); });
    const typing = (e, on) => {
      const b = e.target.closest('[data-key],[data-hold]'); if (b && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); if (!e.repeat) press(b, on); return; }
      if (!e.target.closest('.wio') || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key], t = k && el.querySelector(`[data-key="${k}"]`); if (t) { e.preventDefault(); if (!e.repeat) press(t, on); }
    };
    el.addEventListener('keydown', e => {
      if (e.target.matches('textarea') && e.key === 'Enter' && !e.isComposing) { const t = e.target, line = t.value.slice(0, t.selectionStart).split('\n').pop(), pad = line.match(/^\s*/)[0] + (/\{\s*$/.test(line) ? '  ' : ''); if (pad) { e.preventDefault(); document.execCommand('insertText', false, '\n' + pad); } return; }
      typing(e, true);
    });
    el.addEventListener('keyup', e => typing(e, false));
    const slide = t => { const v = +t.value; t.nextElementSibling.textContent = v + t.dataset.unit; change(i => { i[t.dataset.in] = v; }); };
    el.addEventListener('input', e => { if (e.target.matches('textarea')) edited(); else if (e.target.dataset.in) slide(e.target); });
    el.addEventListener('change', e => { const p = e.target.dataset.port; if (!p) return; cfg[p] = e.target.value; if (p === 'right') inputs = { ...SimBoard.inputs(cfg.right), light: inputs.light, sound: inputs.sound }; if (machine) run(); else drawBench(); el.querySelector(`[data-port=${p}]`).focus({ preventScroll: true }); });
    el.addEventListener('submit', e => { e.preventDefault(); const i = e.target.querySelector('input'); if (!machine) return say('Press Run first, then send text.'); machine.dev.typed += i.value + '\n'; i.value = ''; });
    el.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (!e.detail && (b.dataset.key || b.dataset.hold)) { press(b, true); press(b, false); }        // pressed by a screen reader
      if (b.dataset.file) { file = b.dataset.file; mark(0); drawCode(); }
      switch (b.dataset.do) {
        case 'run': if (machine) stop('Stopped'); else run(); break;
        case 'check': check(); break; case 'reset': reset(); break; case 'copy': cfg.copy(files[file], b); break;
        case 'clear': if (machine) machine.dev.serial = ''; else $('.serial pre').textContent = ''; break;
        case 'sound': quiet = !quiet; b.textContent = quiet ? 'Sound off' : 'Sound on'; b.setAttribute('aria-pressed', !quiet); break;
      }
    });
  }
  return { open, close, events };
})();
