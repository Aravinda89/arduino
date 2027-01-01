// FUN PROJECT 4: Plant buddy (a plant with a face)
// Plug in: Moisture Sensor -> RIGHT port, metal legs in the soil.
// Teach it: press C with the sensor in dry air, B with it in wet soil.

#include "TFT_eSPI.h"
TFT_eSPI tft;
const int SOIL = A0;

int dry = 300, wet = 2200;          // replaced when you press C and B
int mood = -1;                      // 0 thirsty, 1 fine, 2 happy

int readAverage(int pin) {
  long sum = 0;
  for (int i = 0; i < 32; i++) { sum += analogRead(pin); delay(1); }
  return sum / 32;
}

void drawFace(int newMood) {
  const uint16_t SKIN[] = {TFT_RED, TFT_YELLOW, TFT_GREEN};
  tft.fillScreen(TFT_BLACK);
  tft.fillCircle(160, 105, 85, SKIN[newMood]);
  tft.fillCircle(130, 85, 10, TFT_BLACK);
  tft.fillCircle(190, 85, 10, TFT_BLACK);
  int bend = (newMood - 1) * 20;    // -20 frown, 0 flat, 20 smile
  for (int x = -40; x <= 40; x++) {
    int y = 140 + bend - bend * x * x / 1600;        // a parabola
    tft.fillCircle(160 + x, y, 3, TFT_BLACK);
  }
}

void setup() {
  pinMode(WIO_KEY_B, INPUT_PULLUP);
  pinMode(WIO_KEY_C, INPUT_PULLUP);
  analogReadResolution(12);
  tft.begin();
  tft.setRotation(3);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextSize(2);
}

void loop() {
  int raw = readAverage(SOIL);
  if (digitalRead(WIO_KEY_C) == LOW) dry = raw;
  if (digitalRead(WIO_KEY_B) == LOW) wet = raw;
  if (wet == dry) wet = dry + 1;    // never divide by zero

  int percent = constrain(map(raw, dry, wet, 0, 100), 0, 100);
  int newMood = percent < 30 ? 0 : (percent < 60 ? 1 : 2);
  if (newMood != mood) {
    mood = newMood;
    drawFace(mood);
  }
  tft.drawString("Water " + String(percent) + "%   ", 95, 210);
  delay(300);
}
