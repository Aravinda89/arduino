// LESSON 3: Draw on the screen
// Plug in: nothing. The screen is 320 wide and 240 tall. (0,0) is top left.

#include "TFT_eSPI.h"         // comes with the Wio Terminal board package
TFT_eSPI tft;

int seconds = 0;

void setup() {
  tft.begin();
  tft.setRotation(3);         // landscape
  tft.fillScreen(TFT_NAVY);

  tft.fillRoundRect(20, 20, 280, 70, 10, TFT_YELLOW);
  tft.setTextColor(TFT_BLACK);
  tft.setTextSize(3);
  tft.drawString("Hello, Wio!", 50, 43);

  tft.fillCircle(60, 170, 30, TFT_RED);
  tft.drawLine(110, 200, 300, 140, TFT_GREEN);
}

void loop() {
  // Two colours = text + background, so old digits get painted over.
  tft.setTextColor(TFT_WHITE, TFT_NAVY);
  tft.setTextSize(2);
  tft.drawString("On for " + String(seconds) + " s  ", 110, 105);
  seconds++;
  delay(1000);
}
