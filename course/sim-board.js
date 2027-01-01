// The virtual boards: pins, screen, sound, sensors and Grove modules.
// The page (or a test) changes the inputs with dev.change(...), and reads the
// outputs: dev.serial, dev.pins, dev.tone, dev.lcd, dev.leds, dev.files.

const SimBoard = (() => {
  const { text, show, wrap } = SimEngine;
  const rgb = c => { c = Math.trunc(c) & 0xffff; return `rgb(${Math.round((c >> 11) * 255 / 31)},${Math.round(((c >> 5) & 63) * 255 / 63)},${Math.round((c & 31) * 255 / 31)})`; };

  // ---------- Modules ----------
  // y = yellow wire, w = white wire. in(dev, wire) is what the module sends: 0 to 1.
  const held = (n, label, more) => ({ n, kind: 'press', label, in: (d, w) => (w === 'y' && d.in.press ? 1 : 0), ...more });
  const slide = (n, label, start = 50) => ({ n, kind: 'slide', label, start, in: (d, w) => (w === 'y' ? d.in.slide / 100 : 0) });
  const MODULES = {
    none: { n: 'Nothing', in: () => 0 },
    led: { n: 'LED', kind: 'led', in: () => 0 },
    ledbutton: { n: 'Red LED Button', kind: 'ledbutton', label: 'Press', in: (d, w) => (w === 'w' && !d.in.press ? 1 : 0) },
    button: held('Button', 'Press'), touch: held('Touch Sensor', 'Touch'), pir: held('Mini PIR Motion Sensor', 'Move past it'),
    knob: slide('Rotary Angle Sensor', 'Knob'), moisture: slide('Moisture Sensor', 'Water in the soil', 20),
    sonar: { n: 'Ultrasonic Ranger', kind: 'sonar', label: 'Distance', in: (d, w) => (w === 'y' ? d.echo() : 0) },
    dht: { n: 'Temp & Humidity (DHT11)', kind: 'dht', in: () => 1 },
    stick: { n: 'RGB LED Stick', kind: 'stick', in: () => 0 },
    joystick: { n: 'Thumb Joystick', kind: 'joystick', label: 'Press', in: (d, w) => (w === 'y' ? (d.in.press ? 1 : 0.5 + d.in.jx * 0.29) : 0.5 + d.in.jy * 0.29) },
    sound: { n: 'Sound Sensor', kind: 'press', label: 'Clap', in: (d, w) => (w !== 'y' ? 0 : 0.3 + (d.in.press ? 0.28 : 0.006) * Math.sin(d.machine.now / 300)) },
    rtc: { n: 'RTC clock', kind: 'rtc', i2c: 0x68, in: () => 1 },
    lcd: { n: '16x2 LCD', kind: 'lcd', i2c: 0x3e, in: () => 1 },
    accel: { n: '3-Axis Accelerometer', kind: 'none', i2c: 0x4c, in: () => 1 }
  };

  const inputs = right => ({ press: false, slide: MODULES[right].start ?? 50, cm: 40, celsius: 21, humidity: 45, light: 60, sound: 5, tiltX: 0, tiltY: 0, shake: false, jx: 0, jy: 0, keys: {} });

  // ---------- The device ----------
  class Device {
    constructor(boardName, { left = 'none', right = 'none', wires, makeCanvas, ctx, inputs: given } = {}) {
      this.name = boardName; this.board = BOARDS[boardName]; this.left = left; this.right = right;
      this.wires = wires || (boardName === 'uno' ? { y: 3, w: 2 } : { y: 0, w: 1 });
      this.in = given || inputs(right);
      this.pins = {}; this.modes = {}; this.irqs = {}; this.log = []; this.serial = ''; this.typed = ''; this.tone = null; this.tones = [];
      this.lcd = { rows: [' '.repeat(16), ' '.repeat(16)], x: 0, y: 0 }; this.leds = []; this.files = {}; this.texts = []; this.clock = null;
      this.bits = 10; this.seed = 1; this.trigger = -1e9; this.trigUp = false;
      this.makeCanvas = makeCanvas || (() => ({ getContext: () => NOTHING })); this.ctx = ctx || NOTHING;
      this.backlight = true;
    }
    wire(pin) { return pin === this.wires.y ? 'y' : pin === this.wires.w ? 'w' : null; }
    echo() {                                         // the ultrasonic sensor answers on its own wire
      const t = this.machine.now - this.trigger; return t >= 300 && t < 300 + this.in.cm * 58 ? 1 : 0;
    }
    read(pin) {                                      // 0 to 1, whatever is connected
      if (this.name === 'wio') {
        const key = KEYS[pin]; if (key) return this.in.keys[key] ? 0 : 1;
        if (pin === 27) return this.in.light / 100;
        if (pin === 39) return 0.5 + (this.in.sound / 100) * 0.45 * Math.sin(this.machine.now / 160) + (this.random() - 0.5) * 0.004;
      }
      const w = this.wire(pin); if (w && this.modes[pin] !== 1) return MODULES[this.right].in(this, w);
      return this.pins[pin] ?? (this.modes[pin] === 2 ? 1 : 0);
    }
    digital(pin) { return this.read(pin) >= 0.5 ? 1 : 0; }
    write(pin, duty) {
      const was = this.pins[pin] || 0; this.pins[pin] = duty;
      if (was !== duty && this.log.length < 20000) this.log.push({ t: this.machine.now, pin, v: duty });
      if (this.right === 'sonar' && pin === this.wires.y && was && !duty) this.trigger = this.machine.now;
    }
    change(go) {                                     // an input moves: wake any interrupt that is waiting for it
      const before = Object.keys(this.irqs).map(p => this.digital(+p)); go(this.in);
      Object.entries(this.irqs).forEach(([p, { fn, mode }], i) => {
        const a = before[i], b = this.digital(+p); if (a === b) return;
        if (mode === 1 || (mode === 3 && b) || (mode === 2 && !b)) this.machine.interrupt(fn);
      });
    }
    random() { let x = this.seed | 0 || 88675123; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.seed = x; return (x >>> 0) / 4294967296; }
    print(s) { this.serial += s; if (this.serial.length > 20000) this.serial = this.serial.slice(-15000); }
    sounding() { const t = this.tone; return t && (t.until === null || this.machine.now < t.until) ? t.hz : 0; }
    accel() {
      const k = this.in.shake ? 2.4 * (Math.floor(this.machine.now / 40000) % 2 ? 1 : -1) : 0, x = this.in.tiltX, y = this.in.tiltY;
      return [x + k, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))];
    }
  }
  const NOTHING = { fillRect() {}, fillText() {}, drawImage() {}, save() {}, restore() {} };
  const KEYS = { 28: 'A', 29: 'B', 30: 'C', 31: 'up', 32: 'left', 33: 'right', 34: 'down', 35: 'press' };

  // ---------- The screen ----------
  class Gfx {
    constructor(dev, ctx, w, h) { Object.assign(this, { dev, ctx, w, h, x: 0, y: 0, size: 1, fg: 0xffff, bg: null }); }
    rect(x, y, w, h, c) { if (w > 0 && h > 0) { this.ctx.fillStyle = rgb(c); this.ctx.fillRect(Math.trunc(x), Math.trunc(y), Math.trunc(w), Math.trunc(h)); } }
    disc(x, y, r, c) { for (let d = -r; d <= r; d++) { const a = Math.floor(Math.sqrt(r * r - d * d + r * 0.8)); this.rect(x - a, y + d, 2 * a + 1, 1, c); } }
    ring(x, y, r, c) { let a = r, b = 0, e = 1 - r; while (a >= b) { for (const [p, q] of [[a, b], [b, a]]) for (const i of [-1, 1]) for (const j of [-1, 1]) this.rect(x + p * i, y + q * j, 1, 1, c); b++; if (e < 0) e += 2 * b + 1; else { a--; e += 2 * (b - a) + 1; } } }
    line(x0, y0, x1, y1, c) {
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy, n = 0;
      if (!dx || !dy) return this.rect(Math.min(x0, x1), Math.min(y0, y1), dx + 1, -dy + 1, c);
      while (n++ < 2000) { this.rect(x0, y0, 1, 1, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
    }
    triangle(p, c) {
      const q = [[p[0], p[1]], [p[2], p[3]], [p[4], p[5]]].sort((a, b) => a[1] - b[1]), at = (a, b, y) => (b[1] === a[1] ? a[0] : a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]));
      for (let y = q[0][1]; y <= q[2][1]; y++) { const a = at(q[0], q[2], y), b = y < q[1][1] ? at(q[0], q[1], y) : at(q[1], q[2], y); this.rect(Math.min(a, b), y, Math.abs(a - b) + 1, 1, c); }
    }
    round(x, y, w, h, r, c) { this.rect(x, y + r, w, h - 2 * r, c); for (let d = 0; d < r; d++) { const a = Math.floor(Math.sqrt(r * r - (r - d) * (r - d))); this.rect(x + r - a, y + d, w - 2 * (r - a), 1, c); this.rect(x + r - a, y + h - 1 - d, w - 2 * (r - a), 1, c); } }
    write(s, x, y) {
      const k = this.size, c = this.ctx; if (this.bg !== null) this.rect(x, y, s.length * 6 * k, 8 * k, this.bg);
      c.fillStyle = rgb(this.fg); c.font = `600 ${8.4 * k}px "JetBrains Mono",ui-monospace,monospace`; c.textBaseline = 'top';
      for (let i = 0; i < s.length; i++) if (s[i] !== ' ') c.fillText(s[i], x + i * 6 * k, y - k * 0.3, 6 * k);
      const t = this.dev.texts; t.push(s); if (t.length > 200) t.shift();
    }
    type(s) { for (const part of s.split(/(\n)/)) { if (part === '\n') { this.x = 0; this.y += 8 * this.size; continue; } let r = part; while (r) { const room = Math.max(1, Math.floor((this.w - this.x) / (6 * this.size))), now = r.slice(0, room); this.write(now, this.x, this.y); this.x += now.length * 6 * this.size; r = r.slice(room); if (r) { this.x = 0; this.y += 8 * this.size; } } } }
  }
  const px = (v, n) => { v.now += Math.abs(n) * 0.3; };     // drawing takes real time on the real screen
  const printing = go => ({
    print: ['void', (v, o, a, t) => go(o, show(a[0], t[0], a[1]), v), 2],
    println: ['void', (v, o, a, t) => go(o, (a.length ? show(a[0], t[0], a[1]) : '') + '\n', v), 2],
    write: ['int', (v, o, a) => { go(o, typeof a[0] === 'number' ? String.fromCharCode(a[0]) : text(a[0]), v); return 1; }, 2]
  });
  const drawing = {
    begin: ['void', () => {}], init: ['void', () => {}], setRotation: ['void', () => {}], setTextFont: ['void', () => {}],
    fillScreen: ['void', (v, g, a) => { px(v, g.w * g.h); g.rect(0, 0, g.w, g.h, a[0]); }], fillRect: ['void', (v, g, a) => { px(v, a[2] * a[3]); g.rect(...a); }],
    drawRect: ['void', (v, g, [x, y, w, h, c]) => { px(v, w + h); g.rect(x, y, w, 1, c); g.rect(x, y + h - 1, w, 1, c); g.rect(x, y, 1, h, c); g.rect(x + w - 1, y, 1, h, c); }],
    fillRoundRect: ['void', (v, g, a) => { px(v, a[2] * a[3]); g.round(...a); }], drawRoundRect: ['void', (v, g, [x, y, w, h, , c]) => { g.rect(x, y, w, 1, c); g.rect(x, y + h - 1, w, 1, c); g.rect(x, y, 1, h, c); g.rect(x + w - 1, y, 1, h, c); }],
    fillCircle: ['void', (v, g, a) => { px(v, 3 * a[2] * a[2]); g.disc(...a); }], drawCircle: ['void', (v, g, a) => { px(v, 7 * a[2]); g.ring(...a); }],
    drawLine: ['void', (v, g, a) => { px(v, 20); g.line(...a); }], drawPixel: ['void', (v, g, [x, y, c]) => { px(v, 5); g.rect(x, y, 1, 1, c); }],
    drawFastHLine: ['void', (v, g, [x, y, w, c]) => g.rect(x, y, w, 1, c)], drawFastVLine: ['void', (v, g, [x, y, h, c]) => g.rect(x, y, 1, h, c)],
    fillTriangle: ['void', (v, g, a) => { px(v, 5000); g.triangle(a, a[6]); }], drawTriangle: ['void', (v, g, a) => { g.line(a[0], a[1], a[2], a[3], a[6]); g.line(a[2], a[3], a[4], a[5], a[6]); g.line(a[4], a[5], a[0], a[1], a[6]); }],
    setTextColor: ['void', (v, g, a) => { g.fg = a[0]; g.bg = a.length > 1 ? a[1] : null; }], setTextSize: ['void', (v, g, a) => { g.size = Math.max(1, a[0]); }],
    setCursor: ['void', (v, g, a) => { g.x = a[0]; g.y = a[1]; }], width: ['int', (v, g) => g.w], height: ['int', (v, g) => g.h],
    drawString: ['int', (v, g, a, t) => { const s = show(a[0], t[0]); px(v, s.length * 48 * g.size * g.size); g.write(s, a[1], a[2]); return s.length * 6 * g.size; }],
    drawNumber: ['int', (v, g, a) => { g.write(String(a[0]), a[1], a[2]); return 0; }], textWidth: ['int', (v, g, a) => text(a[0]).length * 6 * g.size],
    color565: ['u16', (v, g, [r, gr, b]) => ((r & 248) << 8) | ((gr & 252) << 3) | (b >> 3)], ...printing((g, s) => g.type(s))
  };

  // ---------- Libraries ----------
  const nan = NaN, hue = (h, s = 255, x = 255) => { const f = (n, k = (n + (h % 65536) / 10922.7) % 6) => Math.round(x * (1 - (s / 255) * Math.max(0, Math.min(k, 4 - k, 1)))); return (f(5) << 16) | (f(3) << 8) | f(1); };
  const now2 = d => new Date(d.clock === null ? Date.UTC(2000, 0, 1) + d.machine.now / 1000 : d.clock + (d.machine.now - d.clockAt) / 1000);
  const classes = {
    SerialPort: { methods: {
      begin: ['void', () => {}], ...printing((o, s, v) => v.dev.print(s)), available: ['int', v => v.dev.typed.length], flush: ['void', () => {}], setTimeout: ['void', () => {}],
      read: ['int', v => { const d = v.dev; if (!d.typed) return -1; const c = d.typed.charCodeAt(0); d.typed = d.typed.slice(1); return c; }], peek: ['int', v => (v.dev.typed ? v.dev.typed.charCodeAt(0) : -1)],
      readString: ['String', v => { const s = v.dev.typed; v.dev.typed = ''; return s; }],
      readStringUntil: ['String', (v, o, a) => { const d = v.dev, i = d.typed.indexOf(String.fromCharCode(a[0])), s = i < 0 ? d.typed : d.typed.slice(0, i); d.typed = i < 0 ? '' : d.typed.slice(i + 1); return s; }],
      parseInt: ['long', v => { const m = v.dev.typed.match(/-?\d+/); v.dev.typed = m ? v.dev.typed.slice(m.index + m[0].length) : ''; return m ? +m[0] : 0; }]
    } },
    TwoWire: { methods: {
      begin: ['void', () => {}], beginTransmission: ['void', (v, o, a) => { o.to = a[0]; }], write: ['int', () => 1],
      endTransmission: ['int', (v, o) => (o.inside ? (o.to === 0x18 ? 0 : 2) : [v.dev.left, v.dev.right].some(m => MODULES[m].i2c === o.to) ? 0 : 2), 100]
    } },
    TFT_eSPI: { make: d => new Gfx(d, d.ctx, 320, 240), methods: drawing },
    TFT_eSprite: { make: d => new Gfx(d, NOTHING, 0, 0), methods: { ...drawing, setColorDepth: ['void', () => {}], deleteSprite: ['void', () => {}],
      createSprite: ['int', (v, g, [w, h]) => { if (w * h > 160000) v.stop('This sprite is too big for the memory.'); g.canvas = v.dev.makeCanvas(w, h); g.ctx = g.canvas.getContext('2d'); g.w = w; g.h = h; return 1; }],
      fillSprite: ['void', (v, g, a) => g.rect(0, 0, g.w, g.h, a[0]), 2000], pushSprite: ['void', (v, g, a) => { px(v, g.w * g.h); if (g.canvas) v.dev.ctx.drawImage(g.canvas, a[0], a[1], g.w, g.h); }] } },
    DHT: { make: (d, a) => ({ pin: a[0] }), methods: {
      begin: ['void', () => {}], readTemperature: ['float', (v, o, a) => (v.dev.right === 'dht' && o.pin === v.dev.wires.y ? (a[0] ? v.dev.in.celsius * 1.8 + 32 : v.dev.in.celsius) : nan), 20000],
      readHumidity: ['float', (v, o) => (v.dev.right === 'dht' && o.pin === v.dev.wires.y ? v.dev.in.humidity : nan), 500] } },
    LIS3DHTR: { make: () => ({}), methods: {
      begin: ['void', () => {}], setOutputDataRate: ['void', () => {}], setFullScaleRange: ['void', () => {}], isConnection: ['bool', () => 1],
      ...Object.fromEntries(['X', 'Y', 'Z'].map((n, i) => ['getAcceleration' + n, ['float', v => v.dev.accel()[i], 200]])) } },
    rgb_lcd: { make: () => ({}), methods: {
      begin: ['void', () => {}], clear: ['void', v => { const l = v.dev.lcd; l.rows = [' '.repeat(16), ' '.repeat(16)]; l.x = l.y = 0; }, 2000], setCursor: ['void', (v, o, a) => { v.dev.lcd.x = a[0]; v.dev.lcd.y = a[1]; }], setRGB: ['void', () => {}], home: ['void', v => { v.dev.lcd.x = v.dev.lcd.y = 0; }],
      ...printing((o, s, v) => { const l = v.dev.lcd; if (v.dev.left !== 'lcd' && v.dev.right !== 'lcd') return; for (const c of s) { if (c === '\n') continue; if (l.x < 16 && l.rows[l.y] !== undefined) l.rows[l.y] = l.rows[l.y].slice(0, l.x) + c + l.rows[l.y].slice(l.x + 1); l.x++; } }) } },
    Adafruit_NeoPixel: { make: (d, a) => ({ n: a[0], pin: a[1], px: Array(Math.max(0, a[0])).fill(0), bright: 255 }), methods: {
      begin: ['void', () => {}], show: ['void', (v, o) => { if (v.dev.right === 'stick' && o.pin === v.dev.wires.y) v.dev.leds = o.px.map(c => [c, o.bright]); }, 400], clear: ['void', (v, o) => o.px.fill(0)], numPixels: ['int', (v, o) => o.n],
      setBrightness: ['void', (v, o, a) => { o.bright = a[0]; }], setPixelColor: ['void', (v, o, a) => { if (a[0] >= 0 && a[0] < o.n) o.px[a[0]] = a.length > 2 ? (a[1] << 16) | (a[2] << 8) | a[3] : a[1]; }],
      fill: ['void', (v, o, a) => o.px.fill(a[0] || 0)], Color: ['ulong', (v, o, a) => ((a[0] << 16) | (a[1] << 8) | a[2]) >>> 0], ColorHSV: ['ulong', (v, o, a) => hue(wrap(a[0], { int: true, bits: 16, uns: true }), a[1], a[2])], gamma32: ['ulong', (v, o, a) => a[0]] } },
    SDCard: { methods: {
      begin: ['bool', () => 1, 5000], exists: ['bool', (v, o, a) => (v.dev.files[text(a[0]).replace(/^\//, '')] !== undefined ? 1 : 0)], remove: ['bool', (v, o, a) => { delete v.dev.files[text(a[0]).replace(/^\//, '')]; return 1; }],
      open: ['File', (v, o, a) => { const n = text(a[0]).replace(/^\//, ''), m = a[1] ?? 0; if (!m && v.dev.files[n] === undefined) return null; if (m === 1) v.dev.files[n] = ''; else v.dev.files[n] ??= ''; return { n, at: 0 }; }, 3000] } },
    File: { methods: { ...printing((o, s, v) => { v.dev.files[o.n] += s; }), close: ['void', () => {}, 3000], available: ['int', (v, o) => v.dev.files[o.n].length - o.at], read: ['int', (v, o) => (o.at < v.dev.files[o.n].length ? v.dev.files[o.n].charCodeAt(o.at++) : -1)], size: ['ulong', (v, o) => v.dev.files[o.n].length],
      readStringUntil: ['String', (v, o, a) => { const s = v.dev.files[o.n], i = s.indexOf(String.fromCharCode(a[0]), o.at), e = i < 0 ? s.length : i, r = s.slice(o.at, e); o.at = e + 1; return r; }] } },
    DS1307: { make: () => ({ year: 0, month: 1, dayOfMonth: 1, dayOfWeek: 1, hour: 0, minute: 0, second: 0 }), fields: { year: 'int', month: 'int', dayOfMonth: 'int', dayOfWeek: 'int', hour: 'int', minute: 'int', second: 'int' }, methods: {
      begin: ['void', () => {}], fillByYMD: ['void', (v, o, a) => { o.year = a[0] - 2000; o.month = a[1]; o.dayOfMonth = a[2]; }], fillByHMS: ['void', (v, o, a) => { o.hour = a[0]; o.minute = a[1]; o.second = a[2]; }], fillDayOfWeek: ['void', (v, o, a) => { o.dayOfWeek = a[0]; }],
      setTime: ['void', (v, o) => { v.dev.clock = Date.UTC(2000 + o.year, o.month - 1, o.dayOfMonth, o.hour, o.minute, o.second); v.dev.clockAt = v.now; }, 1000],
      getTime: ['void', (v, o) => { if (v.dev.right !== 'rtc' && v.dev.left !== 'rtc') return; const d = now2(v.dev); Object.assign(o, { year: d.getUTCFullYear() - 2000, month: d.getUTCMonth() + 1, dayOfMonth: d.getUTCDate(), hour: d.getUTCHours(), minute: d.getUTCMinutes(), second: d.getUTCSeconds() }); }, 1000] } }
  };

  const stringMethods = {
    length: ['int', (v, s) => s.length], c_str: ['cstr', (v, s) => s], toInt: ['long', (v, s) => parseInt(s, 10) || 0], toFloat: ['float', (v, s) => parseFloat(s) || 0],
    charAt: ['char', (v, s, a) => s.charCodeAt(a[0]) || 0], indexOf: ['int', (v, s, a, t) => s.indexOf(show(a[0], t[0]), a[1] || 0)], substring: ['String', (v, s, a) => s.substring(a[0], a[1] ?? s.length)],
    startsWith: ['bool', (v, s, a) => +s.startsWith(text(a[0]))], endsWith: ['bool', (v, s, a) => +s.endsWith(text(a[0]))], equals: ['bool', (v, s, a) => +(s === text(a[0]))], equalsIgnoreCase: ['bool', (v, s, a) => +(s.toLowerCase() === text(a[0]).toLowerCase())],
    trim: ['void', (v, s) => s.trim(), 0, 'changes'], toUpperCase: ['void', (v, s) => s.toUpperCase(), 0, 'changes'], toLowerCase: ['void', (v, s) => s.toLowerCase(), 0, 'changes'], concat: ['void', (v, s, a, t) => s + show(a[0], t[0]), 0, 'changes'],
    replace: ['void', (v, s, a) => s.split(text(a[0])).join(text(a[1])), 0, 'changes'], remove: ['void', (v, s, a) => s.slice(0, a[0]) + (a[1] === undefined ? '' : s.slice(a[0] + a[1])), 0, 'changes']
  };

  // ---------- Functions every sketch can use: [gives back, what it does, microseconds, values needed] ----------
  function format(f, a, t) {
    let i = 0;
    return f.replace(/%([-0]*)(\d*)(?:\.(\d+))?(l*)([diuxXcsf%])/g, (m, flag, w, prec, l, k) => {
      if (k === '%') return '%';
      const x = a[i], ty = t[i++]; if (x === undefined) return m;
      let s = k === 's' ? text(x) : k === 'c' ? String.fromCharCode(x) : k === 'f' ? Number(x).toFixed(prec ?? 6) : k === 'x' ? (x >>> 0).toString(16) : k === 'X' ? (x >>> 0).toString(16).toUpperCase() : String(ty?.int ? x : Math.trunc(x));
      if (k === 's' && prec !== undefined) s = s.slice(0, +prec);
      if (s.length < w) s = flag.includes('-') ? s.padEnd(w) : flag.includes('0') ? (s[0] === '-' ? '-' + s.slice(1).padStart(w - 1, '0') : s.padStart(w, '0')) : s.padStart(w);
      return s;
    });
  }
  const fill = (v, to, s, size) => { const n = Math.min(s.length, size - 1); if (size > to.length) v.stop(`The text needs ${size} places, but this list has ${to.length}.`); for (let i = 0; i < n; i++) to[i] = s.charCodeAt(i); to[n] = 0; return s.length; };
  const same = (t, T, arith) => t.reduce((a, b) => arith(a, b)), dbl = f => ['double', (v, a) => f(...a), 1, 1];
  const analogPin = (v, p) => (v.dev.name === 'uno' && p < 6 ? p + 14 : p);
  const functions = {
    pinMode: ['void', (v, [p, m]) => { v.dev.modes[p] = m; if (m === 1) v.dev.pins[p] ??= 0; else if (v.dev.wire(p)) delete v.dev.pins[p]; }, 1, 2],
    digitalWrite: ['void', (v, [p, x]) => { if (v.dev.modes[p] !== 1) return; v.dev.write(p, x ? 1 : 0); }, 1, 2], digitalRead: ['int', (v, [p]) => v.dev.digital(p), 1, 1],
    analogWrite: ['void', (v, [p, x]) => { v.dev.modes[p] = 1; v.dev.write(p, Math.max(0, Math.min(255, x)) / 255); }, 3, 2],
    analogRead: ['int', (v, [p]) => { p = analogPin(v, p); const was = v.dev.modes[p]; if (was === 1) v.dev.modes[p] = 0; const x = v.dev.read(p); v.dev.modes[p] = was; const top = 2 ** v.dev.bits - 1; return Math.max(0, Math.min(top, Math.round(x * top))); }, 15, 1],
    analogReadResolution: ['void', (v, [b]) => { v.dev.bits = b; }, 0, 1],
    delay: ['void', (v, [ms]) => { v.wake = v.now + (ms >>> 0) * 1000; }, 0, 1], delayMicroseconds: ['void', (v, [us]) => { v.wake = v.now + us; }, 0, 1],
    millis: ['ulong', v => Math.floor(v.now / 1000) % 4294967296, 0], micros: ['ulong', v => Math.floor(v.now) % 4294967296, 0],
    tone: ['void', (v, [p, hz, ms]) => { const d = v.dev; if (!d.tone || d.tone.hz !== hz || !d.sounding()) d.tones.push({ t: v.now, hz, ms: ms || 0 }); d.tone = { pin: p, hz, until: ms ? v.now + ms * 1000 : null }; }, 2, 2], noTone: ['void', v => { v.dev.tone = null; }, 1],
    attachInterrupt: ['void', (v, [p, fn, mode]) => { v.dev.irqs[p] = { fn, mode }; }, 1, 3], detachInterrupt: ['void', (v, [p]) => { delete v.dev.irqs[p]; }, 1, 1], digitalPinToInterrupt: ['int', (v, [p]) => p, 0, 1],
    noInterrupts: ['void', v => { v.masked = true; }], interrupts: ['void', v => { v.masked = false; }],
    random: ['long', (v, a) => { const lo = a.length > 1 ? a[0] : 0, hi = a.length > 1 ? a[1] : a[0]; return hi <= lo ? lo : lo + Math.floor(v.dev.random() * (hi - lo)); }, 1, 1], randomSeed: ['void', (v, [s]) => { v.dev.seed = Math.imul(s | 1, 2654435761) | 1; }, 0, 1],
    map: ['long', (v, a) => { const [x, a0, a1, b0, b1] = a.map(Math.trunc); return a1 === a0 ? v.stop('map() can’t work when both ends of the first range are the same.') : Math.trunc((x - a0) * (b1 - b0) / (a1 - a0)) + b0; }, 1, 5],
    constrain: [same, (v, [x, a, b]) => (x < a ? a : x > b ? b : x), 0, 3], min: [same, (v, [a, b]) => Math.min(a, b), 0, 2], max: [same, (v, [a, b]) => Math.max(a, b), 0, 2], abs: [t => t[0], (v, [a]) => Math.abs(a), 0, 1], sq: [t => t[0], (v, [a]) => a * a, 0, 1],
    sqrt: dbl(Math.sqrt), sin: dbl(Math.sin), cos: dbl(Math.cos), tan: dbl(Math.tan), atan: dbl(Math.atan), atan2: dbl(Math.atan2), asin: dbl(Math.asin), acos: dbl(Math.acos), pow: dbl(Math.pow), exp: dbl(Math.exp), log: dbl(Math.log), fabs: dbl(Math.abs), floor: dbl(Math.floor), ceil: dbl(Math.ceil), fmod: dbl((a, b) => a % b),
    round: ['long', (v, [a]) => (a < 0 ? -Math.round(-a) : Math.round(a)), 0, 1], isnan: ['bool', (v, [a]) => +(a !== a), 0, 1],
    strlen: ['ulong', (v, [s]) => text(s).length, 1, 1], strcmp: ['int', (v, [a, b]) => { a = text(a); b = text(b); return a === b ? 0 : a < b ? -1 : 1; }, 1, 2], strstr: ['cstr', (v, [a, b]) => { a = text(a); const i = a.indexOf(text(b)); return i < 0 ? null : a.slice(i); }, 1, 2], atoi: ['int', (v, [s]) => parseInt(text(s), 10) || 0, 1, 1],
    snprintf: ['int', (v, a, t) => fill(v, a[0], format(text(a[2]), a.slice(3), t.slice(3)), a[1]), 20, 3], sprintf: ['int', (v, a, t) => { const s = format(text(a[1]), a.slice(2), t.slice(2)); if (s.length >= a[0].length) v.stop(`This text needs ${s.length + 1} places, but the list has ${a[0].length}.`); return fill(v, a[0], s, a[0].length); }, 20, 2],
    bitRead: ['int', (v, [x, b]) => (x >>> b) & 1, 0, 2], bit: ['ulong', (v, [b]) => 2 ** b, 0, 1], isDigit: ['bool', (v, [c]) => +(c > 47 && c < 58), 0, 1], F: ['cstr', (v, [s]) => s, 0, 1], yield: ['void', () => {}]
  };

  // ---------- The two boards ----------
  const ints = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, ['int', v]]));
  const stamp = new Date(), two = n => String(n).padStart(2, '0');
  const common = {
    ...ints({ HIGH: 1, LOW: 0, INPUT: 0, OUTPUT: 1, INPUT_PULLUP: 2, CHANGE: 1, FALLING: 2, RISING: 3, DEC: 10, HEX: 16, OCT: 8, BIN: 2, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6, SUN: 7, DHT11: 11, DHT22: 22, LED_BUILTIN: 13 }),
    true: ['bool', 1], false: ['bool', 0], PI: ['double', Math.PI], NAN: ['float', NaN], Serial: ['SerialPort', {}], Wire: ['TwoWire', {}],
    __DATE__: ['cstr', `${stamp.toLocaleString('en-US', { month: 'short' })} ${String(stamp.getDate()).padStart(2)} ${stamp.getFullYear()}`], __TIME__: ['cstr', `${two(stamp.getHours())}:${two(stamp.getMinutes())}:${two(stamp.getSeconds())}`]
  };
  const COLOURS = { BLACK: 0, NAVY: 0xf, DARKGREEN: 0x3e0, DARKCYAN: 0x3ef, MAROON: 0x7800, PURPLE: 0x780f, OLIVE: 0x7be0, LIGHTGREY: 0xc618, DARKGREY: 0x7bef, BLUE: 0x1f, GREEN: 0x7e0, CYAN: 0x7ff, RED: 0xf800, MAGENTA: 0xf81f, YELLOW: 0xffe0, WHITE: 0xffff, ORANGE: 0xfda0, GREENYELLOW: 0xb7e0, PINK: 0xfc9f };
  const online = 'This needs real Wi-Fi, so it only works on your real Wio Terminal.';
  const libraries = (list, missing) => h => {
    if (/^(Arduino|math|stdio|stdlib|string)\.h$/.test(h)) return [];
    if (list[h]) return list[h]; if (/wifi|ArduinoJson|PubSub|HTTP/i.test(h)) return online;
    return missing(h) || `The simulator doesn’t have ${h}. Check the spelling.`;
  };
  const shared = { 'DHT.h': ['DHT'], 'Wire.h': ['TwoWire'], 'rgb_lcd.h': ['rgb_lcd'], 'Adafruit_NeoPixel.h': ['Adafruit_NeoPixel'], 'DS1307.h': ['DS1307'] };
  const BOARDS = {
    wio: { intBits: 32, step: 0.25, classes, functions, stringMethods,
      headers: libraries({ ...shared, 'TFT_eSPI.h': ['TFT_eSPI', 'TFT_eSprite'], 'LIS3DHTR.h': ['LIS3DHTR', 'TwoWire'], 'Seeed_FS.h': ['File'], 'SD/Seeed_SD.h': ['File'] }, () => null),
      constants: { ...common, Wire1: ['TwoWire', { inside: true }], SD: ['SDCard', {}],
        ...ints({ ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8].flatMap(i => [['D' + i, i], ['A' + i, i]])), WIO_KEY_A: 28, WIO_KEY_B: 29, WIO_KEY_C: 30, BUTTON_1: 28, BUTTON_2: 29, BUTTON_3: 30, WIO_5S_UP: 31, WIO_5S_LEFT: 32, WIO_5S_RIGHT: 33, WIO_5S_DOWN: 34, WIO_5S_PRESS: 35, WIO_BUZZER: 12, WIO_LIGHT: 27, WIO_MIC: 39, WIO_IR: 14, LCD_BACKLIGHT: 72, SDCARD_SS_PIN: 64, SDCARD_SPI: 2, FILE_READ: 0, FILE_WRITE: 1, FILE_APPEND: 2, LIS3DHTR_DATARATE_25HZ: 3, LIS3DHTR_DATARATE_50HZ: 4, LIS3DHTR_DATARATE_100HZ: 5, LIS3DHTR_RANGE_2G: 0, LIS3DHTR_RANGE_4G: 1, LIS3DHTR_RANGE_8G: 2, NEO_GRB: 82, NEO_RGB: 6, NEO_KHZ800: 0, TFT_HEIGHT: 320, TFT_WIDTH: 240 }),
        ...Object.fromEntries(Object.entries(COLOURS).map(([k, v]) => ['TFT_' + k, ['u16', v]])) } },
    uno: { intBits: 16, step: 0.5, classes, functions, stringMethods,
      headers: libraries(shared, h => (/TFT|LIS3DH|Seeed/.test(h) ? 'The Uno has no screen, motion sensor or card slot. Choose the Wio Terminal for this sketch.' : null)),
      constants: { ...common, ...ints({ A0: 14, A1: 15, A2: 16, A3: 17, A4: 18, A5: 19, SDA: 18, SCL: 19, NEO_GRB: 82, NEO_KHZ800: 0 }) } }
  };

  // Compiles the files and returns a machine that is ready to run.
  function start(files, mainFile, boardName, options = {}) {
    const dev = new Device(boardName, options), program = SimEngine.compile(files, mainFile, BOARDS[boardName]);
    return new SimEngine.Machine(program, dev, options);
  }
  // Runs quickly with no screen. script = [[milliseconds, inputs => { ... }], ...]
  function rehearse(files, mainFile, boardName, options, script, ms) {
    const m = start(files, mainFile, boardName, options), t0 = m.now, limit = performance.now() + (options.limit || 20000);
    for (const [at, go] of [...(script || []), [ms, null]].sort((a, b) => a[0] - b[0])) {
      if (!m.run(t0 + at * 1000, limit)) m.error = new SketchError('This took too long to check.', 0, mainFile);
      if (m.error) break; if (go) m.dev.change(go);
    }
    m.ms = (m.now - t0) / 1000; m.t0 = t0; return m;
  }
  return { start, rehearse, inputs, MODULES };
})();
if (typeof module !== 'undefined') module.exports = { SimBoard };
