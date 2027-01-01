// LESSON 2: Buttons that count properly
// Plug in: nothing. Uses the buttons on the top edge.

int presses = 0;
bool wasDown = false;         // what the button was doing last time round

void setup() {
  Serial.begin(115200);
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(WIO_KEY_A, INPUT_PULLUP);   // reads HIGH until pressed
}

void loop() {
  bool isDown = (digitalRead(WIO_KEY_A) == LOW);   // pressed = LOW

  if (isDown && !wasDown) {   // it JUST went down: count once
    presses++;
    Serial.print("Presses: ");
    Serial.println(presses);
  }

  digitalWrite(LED_BUILTIN, isDown ? HIGH : LOW);
  wasDown = isDown;
  delay(20);                  // ignore the metal contacts bouncing
}
