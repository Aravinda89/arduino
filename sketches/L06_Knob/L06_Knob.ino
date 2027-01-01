// LESSON 6: Read a knob (analog input)
// Plug in: Rotary Angle Sensor -> RIGHT port.

#include "TFT_eSPI.h"
TFT_eSPI tft;
const int KNOB = A0;          // same yellow wire as D0, read as a voltage

int readAverage(int pin) {    // 16 quick readings, averaged = steadier
  long sum = 0;
  for (int i = 0; i < 16; i++) sum += analogRead(pin);
  return sum / 16;
}

void setup() {
  analogReadResolution(12);   // readings go from 0 to 4095
  tft.begin();
  tft.setRotation(3);
  tft.fillScreen(TFT_BLACK);
  tft.drawRect(20, 100, 280, 40, TFT_WHITE);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextSize(2);
}

void loop() {
  int raw = readAverage(KNOB);
  float volts = raw * 3.3 / 4095;
  int bar = map(raw, 0, 4095, 0, 276);   // stretch one range onto another

  tft.fillRect(22, 102, bar, 36, TFT_YELLOW);
  tft.fillRect(22 + bar, 102, 276 - bar, 36, TFT_BLACK);
  tft.drawString("raw " + String(raw) + "    ", 20, 40);
  tft.drawString(String(volts, 2) + " V  ", 200, 40);
  delay(30);
}
