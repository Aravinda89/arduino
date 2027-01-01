// LESSON 13: Who is on the bus? (I2C)
// Plug in: 16x2 LCD or 3-Axis Accelerometer -> LEFT port.
// With a Branch Cable you can plug in two at once.

#include <Wire.h>
#include "TFT_eSPI.h"
TFT_eSPI tft;

const char* nameOf(int address) {
  switch (address) {
    case 0x3E: return "16x2 LCD";
    case 0x4C: return "Accelerometer";
    case 0x68: return "RTC clock";
    default:   return "unknown";
  }
}

void setup() {
  Wire.begin();               // Wire = left Grove port
  tft.begin();
  tft.setRotation(3);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextSize(2);
}

void loop() {
  tft.fillScreen(TFT_BLACK);
  tft.drawString("I2C devices found:", 10, 10);

  int y = 45;
  for (int address = 1; address < 127; address++) {
    Wire.beginTransmission(address);        // "Is anyone at this address?"
    if (Wire.endTransmission() == 0) {      // 0 means "Yes, I'm here"
      tft.drawString("0x" + String(address, HEX) + "  " + nameOf(address), 10, y);
      y += 28;
    }
  }
  if (y == 45) tft.drawString("nobody answered", 10, y);
  delay(3000);
}
