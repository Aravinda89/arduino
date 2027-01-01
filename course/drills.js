// The practice challenges. Each one has unfinished code, a solution, and tests
// that run your code on the virtual board and look at what it does.
// after = the lesson to do first, tests = [what must be true, how to check it].

const PRACTICE = (() => {
  const FILE = 'practice.ino';
  const key = (k, at, ms = 100) => [[at, i => { i.keys[k] = true; }], [at + ms, i => { i.keys[k] = false; }]];
  const touch = (at, ms = 60) => [[at, i => { i.press = true; }], [at + ms, i => { i.press = false; }]];
  const set = (at, name, v) => [[at, i => { i[name] = v; }]];
  // What the board did during a test, in an easy shape to check.
  function trial(d, src, steps, ms) {
    const m = SimBoard.rehearse({ [FILE]: src }, FILE, d.board || 'wio', { right: d.right, left: d.left, wires: d.wires, step: 1, limit: 10000 }, steps, ms);
    if (m.error) throw m.error;
    const lines = m.dev.serial.split('\n').map(s => s.trim()).filter(Boolean);
    return {
      lines, last: lines.at(-1) || '', numbers: lines.map(l => l.match(/-?\d+/)?.[0]).filter(Boolean).map(Number), files: m.dev.files,
      tones: m.dev.tones.map(t => ({ ...t, t: (t.t - m.t0) / 1000 })), sounding: m.dev.sounding(),
      led: m.dev.log.filter(l => l.pin === 13).map(l => ({ t: (l.t - m.t0) / 1000, on: l.v > 0 })), lit: (m.dev.pins[13] || 0) > 0
    };
  }
  const near = (a, b, by) => Math.abs(a - b) <= by;

  // Runs one test, or all of them. Gives { ok, results: [{ say, ok }], error }
  const one = (d, src, [say, test]) => ({ say, ok: !!test((steps, ms) => trial(d, src, steps, ms)) });
  function check(d, src) {
    const results = [];
    try { for (const t of d.tests) results.push(one(d, src, t)); }
    catch (e) { if (!(e instanceof SketchError)) throw e; return { ok: false, results: [], error: e }; }
    return { ok: results.every(r => r.ok), results };
  }
  return { FILE, key, touch, set, near, one, check };
})();

const DRILLS = (() => {
  const { key, touch, set, near } = PRACTICE;
  return [
  { id: 'x1', after: 'l1', t: 'Heartbeat',
    task: 'Make the blue LED beat like a heart: on for 100 ms, off for 100 ms, on for 100 ms, then off for 700 ms. Repeat forever.',
    hint: 'One beat is four lines: HIGH, delay, LOW, delay. You need two beats, and the second pause is longer.',
    start: `void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);
}
`,
    solution: `void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
}

void beat(int pauseMs) {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(100);
  digitalWrite(LED_BUILTIN, LOW);
  delay(pauseMs);
}

void loop() {
  beat(100);
  beat(700);
}
`,
    tests: [
      ['Two blinks every second', run => { const n = run([], 5000).led.filter(l => l.on).length; return n >= 9 && n <= 11; }],
      ['Each blink lasts 100 ms', run => { const l = run([], 3000).led, on = l.slice(0, -1).map((e, i) => e.on && l[i + 1].t - e.t).filter(Boolean); return on.length > 3 && on.every(x => near(x, 100, 15)); }],
      ['The pauses are 100 ms, then 700 ms', run => { const l = run([], 4000).led, off = l.slice(0, -1).map((e, i) => !e.on && l[i + 1].t - e.t).filter(Boolean); return off.length > 3 && off.every((x, i) => near(x, off[0] < 400 === (i % 2 === 0) ? 100 : 700, 20)); }]
    ] },

  { id: 'x2', after: 'l2', t: 'Find the bug: too many presses',
    task: 'This counter should add one for each press of button A. It adds dozens. Find the one missing line.',
    hint: 'The code asks “was it down last time?”, but nothing ever changes the answer.',
    start: `int presses = 0;
bool wasDown = false;

void setup() {
  Serial.begin(115200);
  pinMode(WIO_KEY_A, INPUT_PULLUP);
}

void loop() {
  bool isDown = digitalRead(WIO_KEY_A) == LOW;
  if (isDown && !wasDown) {
    presses++;
    Serial.println(presses);
  }
  delay(20);
}
`,
    solution: `int presses = 0;
bool wasDown = false;

void setup() {
  Serial.begin(115200);
  pinMode(WIO_KEY_A, INPUT_PULLUP);
}

void loop() {
  bool isDown = digitalRead(WIO_KEY_A) == LOW;
  if (isDown && !wasDown) {
    presses++;
    Serial.println(presses);
  }
  wasDown = isDown;
  delay(20);
}
`,
    tests: [
      ['Three presses count as 3', run => run([...key('A', 300), ...key('A', 700), ...key('A', 1100)], 1500).numbers.at(-1) === 3],
      ['One long press counts as 1', run => run(key('A', 300, 1500), 2200).numbers.at(-1) === 1],
      ['No press counts nothing', run => !run([], 800).numbers.some(n => n > 0)]
    ] },

  { id: 'x3', after: 'l4', t: 'Doorbell',
    task: 'When button A is pressed, play “ding dong” once: 660 Hz for 300 ms, then 520 Hz for 500 ms. Holding the button must not ring it again.',
    hint: 'tone(WIO_BUZZER, 660, 300) doesn’t wait. Put a delay(300) after it before the next note.',
    start: `bool wasDown = false;

void setup() {
  pinMode(WIO_KEY_A, INPUT_PULLUP);
  pinMode(WIO_BUZZER, OUTPUT);
}

void loop() {
  bool isDown = digitalRead(WIO_KEY_A) == LOW;
  // Your code here

  wasDown = isDown;
  delay(20);
}
`,
    solution: `bool wasDown = false;

void setup() {
  pinMode(WIO_KEY_A, INPUT_PULLUP);
  pinMode(WIO_BUZZER, OUTPUT);
}

void loop() {
  bool isDown = digitalRead(WIO_KEY_A) == LOW;
  if (isDown && !wasDown) {
    tone(WIO_BUZZER, 660, 300);
    delay(300);
    tone(WIO_BUZZER, 520, 500);
    delay(500);
  }
  wasDown = isDown;
  delay(20);
}
`,
    tests: [
      ['Silent until you press', run => { const t = run(key('A', 800), 2500).tones; return t.length > 0 && t[0].t >= 800; }],
      ['660 Hz first, then 520 Hz', run => run(key('A', 300), 2000).tones.map(t => t.hz).join() === '660,520'],
      ['The second note starts 300 ms after the first', run => { const t = run(key('A', 300), 2000).tones; return t.length === 2 && near(t[1].t - t[0].t, 300, 40); }],
      ['The bell stops by itself', run => { const r = run(key('A', 300), 2000); return r.tones.length > 0 && !r.sounding; }],
      ['Holding the button rings it once', run => { const t = run(key('A', 300, 3000), 3800).tones; return t.length > 0 && t.filter(x => x.hz === t[0].hz).length === 1; }]
    ] },

  { id: 'x4', after: 'l6', t: 'Find the bug: knob in percent', right: 'knob',
    task: 'Print the knob as 0 to 100, one number per line. At the moment it goes far past 100.',
    hint: 'How big does analogRead() get on the Wio Terminal after analogReadResolution(12)?',
    start: `const int KNOB = A0;

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
}

void loop() {
  int raw = analogRead(KNOB);
  int percent = map(raw, 0, 1023, 0, 100);
  Serial.println(percent);
  delay(100);
}
`,
    solution: `const int KNOB = A0;

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
}

void loop() {
  int raw = analogRead(KNOB);
  int percent = map(raw, 0, 4095, 0, 100);
  Serial.println(percent);
  delay(100);
}
`,
    tests: [
      ['Turned all the way down: 0', run => run(set(0, 'slide', 0), 500).numbers.at(-1) === 0],
      ['In the middle: about 50', run => near(run(set(0, 'slide', 50), 500).numbers.at(-1), 50, 1)],
      ['Turned all the way up: 100', run => run(set(0, 'slide', 100), 500).numbers.at(-1) === 100]
    ] },

  { id: 'x5', after: 'l8', t: 'Parking sensor', right: 'sonar',
    task: 'Make the buzzer warn you. Farther than 30 cm: silent. From 10 to 30 cm: separate beeps. Closer than 10 cm: one steady tone.',
    hint: 'For a beep, use tone(WIO_BUZZER, 880, 60) and then a delay longer than 60 ms. For a steady tone leave out the last number, and use noTone(WIO_BUZZER) to stop it.',
    start: `const int SONAR = D0;

bool waitFor(int level, unsigned long timeout) {
  unsigned long start = micros();
  while (digitalRead(SONAR) != level) {
    if (micros() - start > timeout) return false;
  }
  return true;
}

int readCm() {                    // gives -1 when there is no echo
  pinMode(SONAR, OUTPUT);
  digitalWrite(SONAR, LOW);
  delayMicroseconds(2);
  digitalWrite(SONAR, HIGH);
  delayMicroseconds(10);
  digitalWrite(SONAR, LOW);
  pinMode(SONAR, INPUT);
  if (!waitFor(HIGH, 5000)) return -1;
  unsigned long start = micros();
  if (!waitFor(LOW, 25000)) return -1;
  return (micros() - start) / 58;
}

void setup() {
  pinMode(WIO_BUZZER, OUTPUT);
}

void loop() {
  int cm = readCm();
  // Your code here

  delay(100);
}
`,
    get solution() { return this.start.replace('  // Your code here\n', `  if (cm < 0 || cm > 30) {
    noTone(WIO_BUZZER);
  } else if (cm < 10) {
    tone(WIO_BUZZER, 880);
  } else {
    tone(WIO_BUZZER, 880, 60);
    delay(150);
  }
`); },
    tests: [
      ['60 cm: silent', run => run(set(0, 'cm', 60), 1500).tones.length === 0],
      ['20 cm: separate beeps', run => { const t = run(set(0, 'cm', 20), 2000).tones; return t.length >= 3 && t.every(x => x.ms > 0); }],
      ['6 cm: one steady tone', run => { const r = run(set(0, 'cm', 6), 1500); return r.sounding > 0 && r.tones.length <= 2; }],
      ['Goes quiet again when you back away', run => { const r = run([...set(0, 'cm', 6), ...set(1000, 'cm', 60)], 2000); return r.tones.length > 0 && !r.sounding; }]
    ] },

  { id: 'x6', after: 'l9', t: 'A heat alarm that doesn’t flicker', right: 'dht',
    task: 'Turn the blue LED on above 28 °C. Turn it off only when it drops below 26 °C. Between the two, leave the LED as it is.',
    hint: 'You need two separate ifs and no else. The gap between 26 and 28 is what stops the flicker.',
    start: `#include "DHT.h"
DHT sensor(D0, DHT11);

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  sensor.begin();
}

void loop() {
  float celsius = sensor.readTemperature();
  if (!isnan(celsius)) {
    // Your code here

  }
  delay(500);
}
`,
    get solution() { return this.start.replace('    // Your code here\n\n', `    if (celsius > 28) digitalWrite(LED_BUILTIN, HIGH);
    if (celsius < 26) digitalWrite(LED_BUILTIN, LOW);
`); },
    tests: [
      ['21 °C: off', run => { const a = run(set(0, 'celsius', 21), 1500), b = run(set(0, 'celsius', 30), 1500); return !a.lit && b.lit; }],
      ['Warms up to 30 °C: on', run => run(set(1000, 'celsius', 30), 2500).lit],
      ['Cools to 27 °C: still on', run => run([...set(0, 'celsius', 30), ...set(1500, 'celsius', 27)], 3500).lit],
      ['Cools to 25 °C: off', run => { const r = run([...set(0, 'celsius', 30), ...set(1500, 'celsius', 25)], 3500); return r.led.some(l => l.on) && !r.lit; }],
      ['Warms from 21 to 27 °C: still off', run => { const r = run([...set(0, 'celsius', 21), ...set(1500, 'celsius', 27), ...set(3000, 'celsius', 30)], 4500); return r.lit && r.led.filter(l => l.on).every(l => l.t >= 3000); }]
    ] },

  { id: 'x7', after: 'l10', t: 'Two jobs without delay',
    task: 'The LED blinks, but short presses of button A get lost, because delay() is sleeping. Keep the LED changing every 500 ms and count every press. Print the count after each press.',
    hint: 'Remember when the LED last changed. If millis() - lastChange is 500 or more, flip it. Then the loop never has to wait.',
    start: `int presses = 0;
bool wasDown = false;

void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(WIO_KEY_A, INPUT_PULLUP);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);

  bool isDown = digitalRead(WIO_KEY_A) == LOW;
  if (isDown && !wasDown) {
    presses++;
    Serial.println(presses);
  }
  wasDown = isDown;
}
`,
    solution: `int presses = 0;
bool wasDown = false;
bool ledOn = false;
unsigned long lastChange = 0;

void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(WIO_KEY_A, INPUT_PULLUP);
}

void loop() {
  if (millis() - lastChange >= 500) {
    lastChange = millis();
    ledOn = !ledOn;
    digitalWrite(LED_BUILTIN, ledOn);
  }

  bool isDown = digitalRead(WIO_KEY_A) == LOW;
  if (isDown && !wasDown) {
    presses++;
    Serial.println(presses);
    delay(10);                    // let the button settle
  }
  wasDown = isDown;
}
`,
    tests: [
      ['Four quick presses count as 4', run => run([300, 650, 1150, 1700].flatMap(t => key('A', t, 80)), 2300).numbers.at(-1) === 4],
      ['The LED changes every 500 ms', run => { const l = run([], 4200).led; return l.length >= 7 && l.slice(1).every((e, i) => near(e.t - l[i].t, 500, 25)); }],
      ['Presses don’t upset the blinking', run => { const l = run([300, 650, 1150, 1700].flatMap(t => key('A', t, 80)), 4200).led; return l.length >= 7 && l.slice(1).every((e, i) => near(e.t - l[i].t, 500, 40)); }]
    ] },

  { id: 'x8', after: 'l11', t: 'Catch every touch', right: 'touch',
    task: 'This loop is busy for a second at a time, and the delay must stay. Use an interrupt so that no touch is missed.',
    hint: 'You need a volatile counter, a tiny function that adds one, and attachInterrupt(digitalPinToInterrupt(TOUCH), yourFunction, RISING) in setup().',
    start: `const int TOUCH = D0;
int touches = 0;

void setup() {
  Serial.begin(115200);
  pinMode(TOUCH, INPUT);
}

void loop() {
  if (digitalRead(TOUCH) == HIGH) touches++;
  Serial.println(touches);
  delay(1000);                    // busy with slow work: leave this in
}
`,
    solution: `const int TOUCH = D0;
volatile int touches = 0;

void onTouch() {
  touches = touches + 1;
}

void setup() {
  Serial.begin(115200);
  pinMode(TOUCH, INPUT);
  attachInterrupt(digitalPinToInterrupt(TOUCH), onTouch, RISING);
}

void loop() {
  Serial.println(touches);
  delay(1000);                    // busy with slow work: leave this in
}
`,
    tests: [
      ['Five quick touches count as 5', run => run([150, 300, 450, 600, 750].flatMap(t => touch(t)), 2200).numbers.at(-1) === 5],
      ['One long touch counts as 1', run => run(touch(200, 2500), 4200).numbers.at(-1) === 1],
      ['It still prints once a second', run => near(run([], 5500).lines.length, 6, 1)]
    ] },

  { id: 'x9', after: 'l12', t: 'Traffic light',
    task: 'Print GREEN, then YELLOW after 3 seconds, then RED after 1 more second, then GREEN again after 3 more. Print each word once. Pressing A during GREEN goes to YELLOW straight away.',
    hint: 'Use an enum with three states and one enter() function that prints the word and remembers millis(). In loop(), a switch decides when to move on.',
    start: `enum State { GREEN, YELLOW, RED };
State state = GREEN;
unsigned long enteredAt = 0;

void enter(State next) {
  state = next;
  enteredAt = millis();
  // Print the word here
}

void setup() {
  Serial.begin(115200);
  pinMode(WIO_KEY_A, INPUT_PULLUP);
  enter(GREEN);
}

void loop() {
  unsigned long inState = millis() - enteredAt;
  // When should it move on?
}
`,
    solution: `enum State { GREEN, YELLOW, RED };
State state = GREEN;
unsigned long enteredAt = 0;

void enter(State next) {
  state = next;
  enteredAt = millis();
  if (state == GREEN) Serial.println("GREEN");
  if (state == YELLOW) Serial.println("YELLOW");
  if (state == RED) Serial.println("RED");
}

void setup() {
  Serial.begin(115200);
  pinMode(WIO_KEY_A, INPUT_PULLUP);
  enter(GREEN);
}

void loop() {
  unsigned long inState = millis() - enteredAt;
  bool pressed = digitalRead(WIO_KEY_A) == LOW;

  switch (state) {
    case GREEN:
      if (pressed || inState >= 3000) enter(YELLOW);
      break;
    case YELLOW:
      if (inState >= 1000) enter(RED);
      break;
    case RED:
      if (inState >= 3000) enter(GREEN);
      break;
  }
}
`,
    tests: [
      ['GREEN for the first 3 seconds', run => run([], 2900).lines.join() === 'GREEN'],
      ['Then YELLOW', run => run([], 3500).lines.join() === 'GREEN,YELLOW'],
      ['RED 1 second later', run => run([], 4500).lines.join() === 'GREEN,YELLOW,RED'],
      ['Back to GREEN after 3 more seconds', run => run([], 7500).lines.join() === 'GREEN,YELLOW,RED,GREEN'],
      ['Pressing A cuts GREEN short', run => run(key('A', 500), 1200).lines.join() === 'GREEN,YELLOW'],
      ['Pressing A during RED changes nothing', run => run(key('A', 5000), 6500).lines.join() === 'GREEN,YELLOW,RED']
    ] },

  { id: 'x10', after: 'u1', board: 'uno', t: 'Find the bug: wrong after 32 seconds',
    task: 'This Uno sketch prints the seconds since it started. After 32 seconds the numbers turn negative. Fix it by changing one word into two.',
    hint: 'An int on the Uno stops at 32767. What type does millis() give you?',
    start: `void setup() {
  Serial.begin(9600);
}

void loop() {
  int now = millis();
  Serial.println(now / 1000);
  delay(1000);
}
`,
    solution: `void setup() {
  Serial.begin(9600);
}

void loop() {
  unsigned long now = millis();
  Serial.println(now / 1000);
  delay(1000);
}
`,
    tests: [
      ['Counts up in the first 10 seconds', run => near(run([], 10500).numbers.at(-1), 10, 1)],
      ['Still right after 40 seconds', run => near(run([], 40500).numbers.at(-1), 40, 1)],
      ['Still right after 100 seconds', run => near(run([], 100500).numbers.at(-1), 100, 1)]
    ] },

  { id: 'x11', after: 'u2', board: 'uno', right: 'joystick', wires: { y: 14, w: 15 }, t: 'Joystick words',
    task: 'X is on A0 and Y is on A1. Both read about 512 in the middle. Print HIGH X above 700, LOW X below 300, HIGH Y and LOW Y in the same way, and MIDDLE when it is at rest.',
    hint: 'Use if, else if, and a last else for MIDDLE.',
    start: `void setup() {
  Serial.begin(9600);
}

void loop() {
  int x = analogRead(A0);
  int y = analogRead(A1);
  // Your code here

  delay(100);
}
`,
    get solution() { return this.start.replace('  // Your code here\n', `  if (x > 700) Serial.println("HIGH X");
  else if (x < 300) Serial.println("LOW X");
  else if (y > 700) Serial.println("HIGH Y");
  else if (y < 300) Serial.println("LOW Y");
  else Serial.println("MIDDLE");
`); },
    tests: [
      ['At rest: MIDDLE', run => run([], 500).last === 'MIDDLE'],
      ['X pushed up: HIGH X', run => run(set(200, 'jx', 1), 700).last === 'HIGH X'],
      ['X pushed down: LOW X', run => run(set(200, 'jx', -1), 700).last === 'LOW X'],
      ['Y pushed up: HIGH Y', run => run(set(200, 'jy', 1), 700).last === 'HIGH Y'],
      ['Y pushed down: LOW Y', run => run(set(200, 'jy', -1), 700).last === 'LOW Y']
    ] },

  { id: 'x12', after: 'l19', t: 'Save only what changed',
    task: 'This logger fills the card with the same number. Save a line to light.csv only when the light has moved by more than 50 since the last saved line. Always save the first reading.',
    hint: 'Keep the last saved value in a variable that lives outside loop(). Start it far away, such as -1000, so the first reading is always saved.',
    start: `#include <Seeed_FS.h>
#include "SD/Seeed_SD.h"

void save(int value) {
  File file = SD.open("light.csv", FILE_APPEND);
  file.println(value);
  file.close();
}

void setup() {
  pinMode(WIO_LIGHT, INPUT);
  SD.begin(SDCARD_SS_PIN, SDCARD_SPI, 4000000UL);
}

void loop() {
  int light = analogRead(WIO_LIGHT);
  save(light);
  delay(200);
}
`,
    get solution() { return this.start.replace('void setup()', 'int lastSaved = -1000;\n\nvoid setup()').replace('  save(light);\n', `  if (abs(light - lastSaved) > 50) {
    save(light);
    lastSaved = light;
  }
`); },
    tests: [
      ['Steady light: one line only', run => saved(run(set(0, 'light', 50), 3000)).length === 1],
      ['A small change is ignored', run => saved(run([...set(0, 'light', 50), ...set(1000, 'light', 53)], 2500)).length === 1],
      ['A big change adds a line', run => { const s = saved(run([...set(0, 'light', 50), ...set(1000, 'light', 80)], 2500)); return s.length === 2 && s[1] > s[0] + 200; }],
      ['Slow drift is noticed in the end', run => { const n = saved(run([0, 3, 6, 9, 12].flatMap((x, i) => set(i * 600, 'light', 50 + x)), 3600)).length; return n === 2 || n === 3; }]
    ] },

  { id: 'x13', after: 'l12', t: 'Combination lock, from an empty sketch',
    task: 'The secret is up, up, left, right on the 5-way switch. After four moves print OPEN if they were right, or WRONG if not, and start again. Write it all yourself.',
    hint: 'Put the secret pins in a list and count how far you are. Remember each move, or keep a bool that turns false at the first mistake. Only judge after the fourth move.',
    start: `void setup() {

}

void loop() {

}
`,
    solution: `const int KEYS[] = {WIO_5S_UP, WIO_5S_DOWN, WIO_5S_LEFT, WIO_5S_RIGHT};
const int SECRET[] = {WIO_5S_UP, WIO_5S_UP, WIO_5S_LEFT, WIO_5S_RIGHT};
bool wasDown[4];
int moves = 0;
bool allRight = true;

void onMove(int pin) {
  if (pin != SECRET[moves]) allRight = false;
  moves++;
  if (moves == 4) {
    Serial.println(allRight ? "OPEN" : "WRONG");
    moves = 0;
    allRight = true;
  }
}

void setup() {
  Serial.begin(115200);
  for (int pin : KEYS) pinMode(pin, INPUT_PULLUP);
}

void loop() {
  for (int i = 0; i < 4; i++) {
    bool isDown = digitalRead(KEYS[i]) == LOW;
    if (isDown && !wasDown[i]) onMove(KEYS[i]);
    wasDown[i] = isDown;
  }
  delay(20);
}
`,
    tests: [
      ['The right moves: OPEN', run => answers(run(moves('up', 'up', 'left', 'right'), 2400)) === 'OPEN'],
      ['Wrong moves: WRONG', run => answers(run(moves('up', 'down', 'left', 'right'), 2400)) === 'WRONG'],
      ['Three moves: no answer yet', run => answers(run(moves('up', 'up', 'left'), 2400)) === '' && answers(run(moves('up', 'up', 'left', 'right'), 2400)) !== ''],
      ['Works again after a wrong try', run => answers(run(moves('down', 'up', 'left', 'right', 'up', 'up', 'left', 'right'), 4400)) === 'WRONG,OPEN']
    ] }
  ];
  function saved(r) { return (r.files['light.csv'] || '').split('\n').filter(Boolean).map(Number); }
  function moves(...names) { return names.flatMap((n, i) => key(n, 300 + i * 450, 150)); }
  function answers(r) { return r.lines.filter(l => /^(OPEN|WRONG)$/.test(l)).join(); }
})();
