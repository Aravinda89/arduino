// UNO 3, FUN PROJECT: Clap twice for light
// Board: Arduino Uno. Module: Sound Sensor.
// Wires: yellow -> A0, red -> 5V, black -> GND (white is not used)

const int SOUND = A0;
float quiet = 20;             // learns the normal noise in your room
unsigned long lastClap = 0;
bool justSwitched = false;
bool lampOn = false;

int loudness() {              // how far the sound swings in 10 ms
  int low = 1023, high = 0;
  unsigned long start = millis();
  while (millis() - start < 10) {
    int s = analogRead(SOUND);
    if (s < low)  low = s;
    if (s > high) high = s;
  }
  return high - low;
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  int loud = loudness();
  unsigned long gap = millis() - lastClap;
  bool isClap = loud > quiet * 3 + 60 && gap > 150;   // skip the echo
  quiet += (loud - quiet) * 0.01;                     // follow the room slowly

  if (isClap) {
    lastClap = millis();
    if (gap < 700 && !justSwitched) {                 // second clap in time
      lampOn = !lampOn;
      digitalWrite(LED_BUILTIN, lampOn ? HIGH : LOW);
      justSwitched = true;
    } else {
      justSwitched = false;                           // this was a first clap
    }
    Serial.print("clap ");
    Serial.println(loud);
  }
}
