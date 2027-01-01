// LESSON 4: Play a tune (arrays and functions)
// Plug in: nothing. Press button A to play "Ode to Joy".

struct Note { int pitch; int beats; };    // pitch in Hz, 0 = silence

const Note TUNE[] = {
  {330, 2}, {330, 2}, {349, 2}, {392, 2}, {392, 2}, {349, 2}, {330, 2}, {294, 2},
  {262, 2}, {262, 2}, {294, 2}, {330, 2}, {330, 3}, {294, 1}, {294, 4}
};
const int NOTE_COUNT = sizeof(TUNE) / sizeof(TUNE[0]);
const int BEAT_MS = 180;

void playNote(Note n) {
  int ms = n.beats * BEAT_MS;
  if (n.pitch > 0) tone(WIO_BUZZER, n.pitch, ms * 9 / 10);  // small gap after
  delay(ms);
}

void playTune() {
  for (int i = 0; i < NOTE_COUNT; i++) playNote(TUNE[i]);
}

void setup() {
  pinMode(WIO_BUZZER, OUTPUT);
  pinMode(WIO_KEY_A, INPUT_PULLUP);
}

void loop() {
  if (digitalRead(WIO_KEY_A) == LOW) playTune();
}
