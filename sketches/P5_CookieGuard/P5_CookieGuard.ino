// FUN PROJECT 5: Cookie jar guard (a real alarm)
// Plug in: Mini PIR Motion Sensor -> RIGHT port.
// Press A to arm. You get 10 seconds to leave. Stop it with the secret code
// on the 5-way switch: up, up, left, right.

#include "TFT_eSPI.h"
TFT_eSPI tft;
const int SENSOR = D0;

enum State { OFF, LEAVING, GUARDING, ALARM };
State state = OFF;
unsigned long enteredAt = 0;

const int PAD[4]  = {WIO_5S_UP, WIO_5S_DOWN, WIO_5S_LEFT, WIO_5S_RIGHT};
const int CODE[4] = {0, 0, 2, 3};   // positions in PAD: up, up, left, right
int correct = 0;                    // how much of the code is right so far
int heldPad = -1;

void enter(State next) {
  const char* NAMES[]    = {"Off", "Leave now!", "Guarding", "COOKIE THIEF!"};
  const uint16_t BACK[]  = {TFT_NAVY, TFT_ORANGE, TFT_DARKGREEN, TFT_RED};
  state = next;
  enteredAt = millis();
  correct = 0;
  noTone(WIO_BUZZER);
  tft.fillScreen(BACK[state]);
  tft.drawString(NAMES[state], 40, 105);
}

bool codeEntered() {                // true at the moment the code is complete
  int now = -1;
  for (int i = 0; i < 4; i++) if (digitalRead(PAD[i]) == LOW) now = i;
  if (now == heldPad) return false; // nothing new
  heldPad = now;
  delay(15);
  if (now == -1) return false;      // that was a let-go
  if (now == CODE[correct]) correct++;
  else correct = (now == CODE[0]) ? 1 : 0;
  return correct == 4;
}

void setup() {
  pinMode(SENSOR, INPUT);
  pinMode(WIO_KEY_A, INPUT_PULLUP);
  for (int pin : PAD) pinMode(pin, INPUT_PULLUP);
  tft.begin();
  tft.setRotation(3);
  tft.setTextColor(TFT_WHITE);
  tft.setTextSize(3);
  enter(OFF);
}

void loop() {
  unsigned long inState = millis() - enteredAt;
  if (state != OFF && codeEntered()) { enter(OFF); return; }

  switch (state) {
    case OFF:
      if (digitalRead(WIO_KEY_A) == LOW) enter(LEAVING);
      break;
    case LEAVING:
      if (inState > 10000) enter(GUARDING);
      break;
    case GUARDING:
      if (digitalRead(SENSOR) == HIGH) enter(ALARM);
      break;
    case ALARM:                     // two-tone siren without any delay()
      tone(WIO_BUZZER, (inState / 300) % 2 ? 1500 : 900);
      break;
  }
}
