// LESSON 15: Feel movement (a bubble level)
// Plug in: nothing. The motion sensor is inside the Wio Terminal.
// Install: "Grove-3-Axis-Digital-Accelerometer-2g-to-16g-LIS3DHTR".

#include <Wire.h>
#include "LIS3DHTR.h"
#include "TFT_eSPI.h"

TFT_eSPI tft;
LIS3DHTR<TwoWire> motion;
int oldX = 160, oldY = 120;

void setup() {
  motion.begin(Wire1);        // Wire1 = the bus inside the case
  motion.setOutputDataRate(LIS3DHTR_DATARATE_100HZ);
  motion.setFullScaleRange(LIS3DHTR_RANGE_2G);
  tft.begin();
  tft.setRotation(3);
  tft.fillScreen(TFT_BLACK);
}

void loop() {
  // Lying still, gravity reads about 1.0 on the axis that points up or down.
  float tiltX = motion.getAccelerationX();
  float tiltY = motion.getAccelerationY();

  // If the bubble runs the wrong way, swap a + for a - (or swap X and Y).
  int x = constrain(160 + (int)(tiltY * 200), 15, 305);
  int y = constrain(120 + (int)(tiltX * 200), 15, 225);

  tft.fillCircle(oldX, oldY, 12, TFT_BLACK);      // rub out the old bubble
  bool level = abs(x - 160) < 6 && abs(y - 120) < 6;
  tft.drawCircle(160, 120, 20, TFT_WHITE);
  tft.fillCircle(x, y, 12, level ? TFT_GREEN : TFT_ORANGE);
  oldX = x;
  oldY = y;
  delay(20);
}
