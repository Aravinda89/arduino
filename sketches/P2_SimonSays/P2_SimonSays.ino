// FUN PROJECT 2: Simon says (memory game)
// Plug in: nothing. Watch the pattern, then repeat it on the 5-way switch.

#include "TFT_eSPI.h"
TFT_eSPI tft;

struct Pad { int pin; int x, y; uint16_t colour; int pitch; };
const Pad PADS[4] = {
  {WIO_5S_UP,    120, 10,  TFT_RED,    330},
  {WIO_5S_RIGHT, 220, 85,  TFT_BLUE,   392},
  {WIO_5S_DOWN,  120, 160, TFT_GREEN,  494},
  {WIO_5S_LEFT,  20,  85,  TFT_YELLOW, 587}
};
int pattern[50];
int length = 0;

void drawPad(int i, bool lit) {
  const Pad& p = PADS[i];
  tft.fillRoundRect(p.x, p.y, 80, 70, 10, lit ? TFT_WHITE : p.colour);
}

void flash(int i, int ms) {
  drawPad(i, true);
  tone(WIO_BUZZER, PADS[i].pitch, ms);
  delay(ms);
  drawPad(i, false);
  delay(80);
}

int waitForPad() {                  // returns which direction was pushed
  while (true) {
    for (int i = 0; i < 4; i++) {
      if (digitalRead(PADS[i].pin) == LOW) {
        flash(i, 200);
        while (digitalRead(PADS[i].pin) == LOW) {}   // wait for let-go
        delay(20);
        return i;
      }
    }
  }
}

void showScore() {
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextSize(3);
  tft.drawString(String(length) + " ", 145, 108);
}

void setup() {
  for (const Pad& p : PADS) pinMode(p.pin, INPUT_PULLUP);
  tft.begin();
  tft.setRotation(3);
  tft.fillScreen(TFT_BLACK);
  for (int i = 0; i < 4; i++) drawPad(i, false);
  waitForPad();                     // push any direction to start
  randomSeed(micros());
}

void loop() {
  delay(600);
  if (length < 50) pattern[length++] = random(4);    // one step longer
  showScore();
  for (int i = 0; i < length; i++) flash(pattern[i], 350);

  for (int i = 0; i < length; i++) {
    if (waitForPad() != pattern[i]) {                // wrong!
      tone(WIO_BUZZER, 110, 900);
      delay(1500);
      length = 0;
      return;
    }
  }
}
