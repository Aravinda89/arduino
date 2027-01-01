// UNO 2: A 5-volt sensor (the joystick)
// Board: Arduino Uno. Module: Thumb Joystick.
// Wires: yellow -> A0, white -> A1, red -> 5V, black -> GND

const int X_PIN = A0;
const int Y_PIN = A1;
int centreX, centreY;         // measured at the start, because no two are alike

const char* direction(int x, int y) {
  const int DEAD_ZONE = 60;   // ignore tiny wobbles around the middle
  if (x > 1000) return "PRESSED";         // pressing pushes X to the top
  int dx = x - centreX, dy = y - centreY;
  if (abs(dx) < DEAD_ZONE && abs(dy) < DEAD_ZONE) return "middle";
  if (abs(dx) > abs(dy)) return dx > 0 ? "x up" : "x down";
  return dy > 0 ? "y up" : "y down";
}

void setup() {
  Serial.begin(115200);
  delay(200);
  centreX = analogRead(X_PIN);            // don't touch the stick at power-on
  centreY = analogRead(Y_PIN);
}

void loop() {
  int x = analogRead(X_PIN);              // 0 to 1023 on the Uno
  int y = analogRead(Y_PIN);
  Serial.print(x);
  Serial.print("\t");
  Serial.print(y);
  Serial.print("\t");
  Serial.println(direction(x, y));
  delay(100);
}
