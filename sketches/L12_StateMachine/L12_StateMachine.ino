// LESSON 12: State machines (a pedestrian crossing)
// Plug in: nothing. Press button A to ask to cross.

#include "TFT_eSPI.h"
TFT_eSPI tft;

enum State { CARS_GO, CARS_SLOW, PEOPLE_WALK };   // the ONLY possible states
State state = CARS_GO;
unsigned long enteredAt = 0;
bool wantsToCross = false;

void lamp(int y, uint16_t colour, bool on) {
  tft.fillCircle(80, y, 30, on ? colour : TFT_DARKGREY);
}

void enter(State next) {      // the one place where the state changes
  state = next;
  enteredAt = millis();
  lamp(45,  TFT_RED,    state == PEOPLE_WALK);
  lamp(120, TFT_YELLOW, state == CARS_SLOW);
  lamp(195, TFT_GREEN,  state == CARS_GO);
  tft.drawString(state == PEOPLE_WALK ? "WALK" : "WAIT", 170, 105);
}

void setup() {
  pinMode(WIO_KEY_A, INPUT_PULLUP);
  tft.begin();
  tft.setRotation(3);
  tft.fillScreen(TFT_BLACK);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextSize(4);
  enter(CARS_GO);
}

void loop() {
  unsigned long inState = millis() - enteredAt;
  if (digitalRead(WIO_KEY_A) == LOW) wantsToCross = true;

  switch (state) {
    case CARS_GO:             // cars always get at least 3 seconds
      if (wantsToCross && inState > 3000) enter(CARS_SLOW);
      break;
    case CARS_SLOW:
      if (inState > 1500) enter(PEOPLE_WALK);
      break;
    case PEOPLE_WALK:
      if (inState > 4000) { wantsToCross = false; enter(CARS_GO); }
      break;
  }
}
