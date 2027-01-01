// Runs every course sketch in the simulator and checks what it does.
// Run:  node course/test.mjs
import { readFileSync, existsSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const here = fileURLToPath(new URL('.', import.meta.url));
const code = ['sim-engine.js', 'sim-board.js', 'sketches.js', 'drills.js'].filter(f => existsSync(here + f)).map(f => readFileSync(here + f, 'utf8').replace(/^if \(typeof module.*$/m, '')).join('\n');
runInThisContext(code + '\n;Object.assign(globalThis, { SimEngine, SimBoard, SKETCHES, DRILLS, PRACTICE });');

// The checks are shared out over six workers, so they finish sooner.
const PARTS = 6; let turn = 0;
const mine = () => turn++ % PARTS === workerData;
let passed = 0; const failed = [];
const check = (name, ok, detail) => { if (ok) passed++; else failed.push(`${name}: ${detail ?? 'wrong result'}`); };
const key = (k, v) => i => { i.keys[k] = v; };
const press = (k, at, ms = 100) => [[at, key(k, true)], [at + ms, key(k, false)]];
const push = (at, ms = 100) => [[at, i => { i.press = true; }], [at + ms, i => { i.press = false; }]];

// name: [options, script, milliseconds, what must be true]
const on = (right, left) => ({ right, left });
const edges = (m, pin) => m.dev.log.filter(l => l.pin === pin);
const last = (m, re) => [...m.dev.texts].reverse().find(t => re.test(t)) || '';
const T = {
  L01_Blink: [{}, [], 3600, m => /Blinks so far: 3\r?\n$/.test(m.dev.serial) && edges(m, 13).length === 8],
  L02_Buttons: [{}, [...press('A', 300, 900), ...press('A', 1500)], 2000, m => m.dev.serial === 'Presses: 1\nPresses: 2\n'],
  L03_Screen: [{}, [], 3500, m => m.dev.texts.includes('Hello, Wio!') && m.dev.texts.includes('On for 3 s  ')],
  L04_Sound: [{}, press('A', 200), 7000, m => m.dev.tones.length === 15 && m.dev.tones[0].hz === 330 && m.dev.tones.at(-1).hz === 294],
  L05_LedButton: [on('ledbutton'), [...push(200), ...push(600), ...push(900)], 1200, m => edges(m, 0).map(e => e.v).join() === '1,0,1'],
  L06_Knob: [on('knob'), [[500, i => { i.slide = 100; }]], 1000, m => m.dev.texts.includes('raw 2048    ') && last(m, /raw/) === 'raw 4095    ' && last(m, /V/) === '3.30 V  '],
  L07_Fade: [on('led'), [[100, key('up', true)], [700, key('up', false)]], 1000, m => +m.dev.serial.trim().split('\n').at(-1) > 50 && m.dev.pins[0] > 0.2],
  L08_Distance: [on('sonar'), [[800, i => { i.cm = 12; }]], 1600, m => m.dev.texts.some(t => /^(39|40) cm/.test(t)) && /^1[12] cm/.test(last(m, /cm/))],
  L09_Climate: [on('dht'), [[2500, i => { i.celsius = 30; }]], 5000, m => m.dev.texts.includes('21.0 C    ') && m.dev.texts.includes('45 %    ') && m.dev.texts.includes('30.0 C    ')],
  L10_ManyThings: [{}, [...press('A', 400), ...press('A', 900)], 3100, m => edges(m, 13).length === 12 && last(m, /Presses/) === 'Presses 2' && last(m, /Up/) === 'Up 3 s  '],
  L11_Interrupt: [on('touch'), [100, 300, 500, 700, 900].flatMap(t => push(t, 60)), 2100, m => /Loop noticed: 0 {3}Interrupt caught: 5\n$/.test(m.dev.serial)],
  L12_StateMachine: [{}, press('A', 500), 8000, m => m.dev.texts.filter(t => /WA/.test(t)).join() === 'WAIT,WAIT,WALK'],
  L13_I2CScanner: [on('none', 'lcd'), [], 500, m => m.dev.texts.includes('0x3e  16x2 LCD') && !m.dev.texts.includes('nobody answered')],
  L14_TwoModules: [on('dht', 'lcd'), [], 1000, m => m.dev.lcd.rows[0].trim() === 'Temp 21 C' && m.dev.lcd.rows[1].trim() === 'Humidity 45 %'],
  L15_Motion: [{}, [[300, i => { i.tiltX = 0.3; }]], 600, m => m.loops > 10],
  L16_Sprites: [{}, [[200, i => { i.sound = 60; }]], 600, m => m.loops > 5],
  L17_Filter: [{}, press('A', 300), 1000, m => last(m, /strength/) === 'strength 0.03'],
  L18_OwnClass: [{}, [...press('A', 200), ...press('B', 600, 900), ...press('C', 1800)], 2200, m => m.dev.serial === 'A: short\nB: LONG\nC: short\n'],
  L19_DataLogger: [{}, [], 16000, m => m.dev.files['log.csv'] === 'seconds,light\n5,614\n10,614\n15,614\n'],
  P1_ReactionDuel: [{}, [...press('press', 300), ...press('C', 7000)], 7600, m => m.dev.texts.includes('GO!') && m.dev.texts.includes('P1 wins!') && last(m, /P1:/) === 'P1: 1    P2: 0'],
  P2_SimonSays: [{}, press('up', 200), 2500, m => m.dev.texts.includes('1 ') && m.dev.tones.length >= 2],
  P3_AirTheremin: [on('sonar'), [[400, i => { i.cm = 7; }], [800, i => { i.cm = 120; }]], 1200, m => m.dev.tones.some(t => t.hz === 262) && !m.dev.sounding()],
  P4_PlantBuddy: [on('moisture'), [[800, i => { i.slide = 55; }]], 1800, m => m.dev.texts.includes('Water 27%   ') && last(m, /Water/) === 'Water 100%   '],
  P5_CookieGuard: [on('pir'), [...press('A', 200), ...push(11000), ...press('up', 12000), ...press('up', 12300), ...press('left', 12600), ...press('right', 12900)], 13500, m => ['Off', 'Leave now!', 'Guarding', 'COOKIE THIEF!', 'Off'].join() === m.dev.texts.join() && !m.dev.sounding()],
  P6_MagicBall: [{}, [[300, i => { i.shake = true; }], [500, i => { i.shake = false; }]], 2500, m => m.dev.texts.length === 2 && m.dev.tones.length === 12],
  P7_Snake: [{}, [[500, key('down', true)], [700, key('down', false)]], 4500, m => m.dev.texts.includes('Game over! Press the stick')],
  P8_PartyLight: [on('stick'), [[300, i => { i.sound = 70; }]], 900, m => m.dev.leds.length === 10 && m.dev.leds.filter(l => l[0]).length >= 8],
  C1_DeskStation: [on('dht'), [...press('right', 500), ...press('A', 900, 800)], 24000, m => last(m, /^(Climate|Light|Level)$/) === 'Light' && last(m, /REC|card/) === 'REC' && m.dev.files['desk.csv'].split('\n').length === 3],
  'C1_DeskStation first screen': [on('dht'), press('right', 3500), 4200, m => m.dev.texts.includes('Climate') && m.dev.texts.includes('21.0 C') && m.dev.texts.includes('45 %') && last(m, /^(Climate|Light)$/) === 'Light'],
  U1_HelloUno: [on('ledbutton'), [...push(200), ...push(600)], 1000, m => m.dev.serial === 'Presses: 1\nPresses: 2\n' && edges(m, 3).length === 2],
  U2_Joystick: [{ right: 'joystick', wires: { y: 14, w: 15 } }, [[500, i => { i.jx = 1; }], [900, i => { i.jx = 0; }], ...push(1300)], 1700, m => /512\t512\tmiddle/.test(m.dev.serial) && /x up/.test(m.dev.serial) && /1023\t512\tPRESSED/.test(m.dev.serial)],
  U3_ClapSwitch: [{ right: 'sound', wires: { y: 14 } }, [...push(1000, 60), ...push(1400, 60)], 2200, m => m.dev.pins[13] === 1 && (m.dev.serial.match(/clap/g) || []).length === 2],
  U4_RealClock: [{ right: 'rtc', wires: { y: 19, w: 18 } }, [], 2500, m => /^20\d\d-\d\d-\d\d  \d\d:\d\d:\d\d\r?\n/.test(m.dev.serial) && !/^2000/.test(m.dev.serial)]
};

function work() {
for (const name of new Set([...Object.keys(SKETCHES), ...Object.keys(T)])) {
  if (!mine()) continue;
  const sketch = name.split(' ')[0], files = SKETCHES[sketch], main = sketch + '.ino', board = name[0] === 'U' ? 'uno' : 'wio', t = T[name];
  try {
    const m = SimBoard.rehearse(files, main, board, t ? t[0] : {}, t ? t[1] : [], t ? t[2] : 100);
    if (m.error) check(name, false, `line ${m.error.line}: ${m.error.message}`);
    else check(name, t && t[3](m), t ? JSON.stringify({ serial: m.dev.serial.slice(-120), texts: m.dev.texts.slice(-6), tones: m.dev.tones.length, lcd: m.dev.lcd.rows, files: m.dev.files, loops: m.loops }) : 'ran, but it should say that it needs the real board');
  } catch (e) {
    if (!t) check(name, /real/.test(e.message), e.message); else check(name, false, e.constructor.name === 'SketchError' ? `${e.file} line ${e.line}: ${e.message}` : e.stack.split('\n').slice(0, 3).join(' '));
  }
}
// Challenges: the starter must fail, the solution must pass.
for (const d of DRILLS) {
  if (!mine()) continue;
  const start = PRACTICE.check(d, d.start), good = PRACTICE.check(d, d.solution);
  check(`${d.id} starter`, !start.ok && !start.error, start.error ? `line ${start.error.line}: ${start.error.message}` : 'the unfinished code already passes');
  check(`${d.id} solution`, good.ok, good.error ? `line ${good.error.line}: ${good.error.message}` : good.results.filter(r => !r.ok).map(r => r.say).join(' | '));
}
}
if (isMainThread) {
  const started = performance.now();
  const all = await Promise.all(Array.from({ length: PARTS }, (_, i) => new Promise((done, bad) => new Worker(new URL(import.meta.url), { workerData: i }).on('message', done).on('error', bad))));
  const bad = all.flatMap(r => r.failed), good = all.reduce((n, r) => n + r.passed, 0);
  console.log(`${good} passed, ${bad.length} failed, ${((performance.now() - started) / 1000).toFixed(1)} s`);
  for (const f of bad) console.log('  ' + f);
  process.exitCode = bad.length ? 1 : 0;
} else { work(); parentPort.postMessage({ passed, failed }); }
