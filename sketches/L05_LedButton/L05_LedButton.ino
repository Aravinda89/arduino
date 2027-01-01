// LESSON 5: Your first module (one input and one output)
// Plug in: Red LED Button -> RIGHT port.
// One Grove cable carries two signals: yellow wire = D0, white wire = D1.

const int LED    = D0;        // yellow wire: the light
const int BUTTON = D1;        // white wire: the switch

bool lightOn = false;
bool wasDown = false;

void setup() {
  pinMode(LED, OUTPUT);
  pinMode(BUTTON, INPUT);     // the module has its own pull-up resistor
}

void loop() {
  bool isDown = (digitalRead(BUTTON) == LOW);
  if (isDown && !wasDown) {
    lightOn = !lightOn;       // flip: on becomes off, off becomes on
    digitalWrite(LED, lightOn ? HIGH : LOW);
  }
  wasDown = isDown;
  delay(20);
}
