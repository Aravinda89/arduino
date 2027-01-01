// FUN PROJECT 6: Magic answer ball (ask a question, then shake)
// Plug in: nothing. Needs the LIS3DHTR library from lesson 15.

#include <Wire.h>
#include "LIS3DHTR.h"
#include "TFT_eSPI.h"

TFT_eSPI tft;
LIS3DHTR<TwoWire> motion;

const char* ANSWERS[] = {           // make these your own
  "Yes!", "No way", "Ask again", "For sure", "Not today",
  "Looks good", "Hmm... no", "Try it!", "Maybe", "Ask a friend"
};
const int COUNT = sizeof(ANSWERS) / sizeof(ANSWERS[0]);

float shakeStrength() {             // total push in any direction, in g
  float x = motion.getAccelerationX();
  float y = motion.getAccelerationY();
  float z = motion.getAccelerationZ();
  return sqrt(x * x + y * y + z * z);      // Pythagoras in 3D
}

void showMessage(const char* text, uint16_t colour) {
  tft.fillScreen(TFT_BLACK);
  tft.fillTriangle(160, 10, 15, 230, 305, 230, colour);
  tft.setTextSize(2);
  tft.drawString(text, 160 - strlen(text) * 6, 160);   // 12 px per letter
}

void setup() {
  motion.begin(Wire1);
  motion.setOutputDataRate(LIS3DHTR_DATARATE_100HZ);
  motion.setFullScaleRange(LIS3DHTR_RANGE_4G);
  tft.begin();
  tft.setRotation(3);
  tft.setTextColor(TFT_WHITE);
  showMessage("Ask, then shake", TFT_NAVY);
}

void loop() {
  if (shakeStrength() > 2.0) {      // standing still is about 1.0
    randomSeed(micros());
    for (int i = 0; i < 12; i++) {
      tone(WIO_BUZZER, random(300, 1200), 40);
      delay(60);
    }
    showMessage(ANSWERS[random(COUNT)], TFT_BLUE);
    delay(1000);
  }
  delay(10);
}
