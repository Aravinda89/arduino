// UNO 1: Hello, Uno
// Board: Arduino Uno. Module: Red LED Button, on a jumper-to-Grove cable.
// Wires: yellow -> 3, white -> 2, red -> 5V, black -> GND

const int LED    = 3;         // yellow wire
const int BUTTON = 2;         // white wire

bool lightOn = false;
bool wasDown = false;
int presses = 0;

void setup() {
  Serial.begin(115200);       // no screen here, so Serial is your window
  pinMode(LED, OUTPUT);
  pinMode(BUTTON, INPUT);
}

void loop() {
  bool isDown = (digitalRead(BUTTON) == LOW);
  if (isDown && !wasDown) {
    lightOn = !lightOn;
    digitalWrite(LED, lightOn ? HIGH : LOW);
    presses++;
    Serial.print("Presses: ");
    Serial.println(presses);
  }
  wasDown = isDown;
  delay(20);
}
