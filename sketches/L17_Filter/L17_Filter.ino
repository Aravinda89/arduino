// LESSON 17: Clean up a noisy signal (filtering)
// Plug in: nothing. Uses the light sensor on the back.
// White = raw reading. Yellow = filtered. Button A changes the strength.

#include "TFT_eSPI.h"
TFT_eSPI tft;
TFT_eSprite canvas = TFT_eSprite(&tft);

const float STRENGTH[] = {1.0, 0.3, 0.1, 0.03};   // smaller = smoother + slower
int choice = 2;
float smooth = 0;
int rawLine[320], smoothLine[320];
bool wasDown = false;

int toY(int reading) { return map(reading, 0, 1023, 239, 30); }

void setup() {
  pinMode(WIO_LIGHT, INPUT);
  pinMode(WIO_KEY_A, INPUT_PULLUP);
  analogReadResolution(10);
  tft.begin();
  tft.setRotation(3);
  canvas.setColorDepth(8);
  canvas.createSprite(320, 240);
  smooth = analogRead(WIO_LIGHT);
}

void loop() {
  bool isDown = (digitalRead(WIO_KEY_A) == LOW);
  if (isDown && !wasDown) choice = (choice + 1) % 4;
  wasDown = isDown;

  int raw = analogRead(WIO_LIGHT);
  smooth += (raw - smooth) * STRENGTH[choice];    // step part of the way there

  for (int i = 0; i < 319; i++) {                 // scroll both lines left
    rawLine[i] = rawLine[i + 1];
    smoothLine[i] = smoothLine[i + 1];
  }
  rawLine[319] = raw;
  smoothLine[319] = smooth;

  canvas.fillSprite(TFT_BLACK);
  for (int x = 1; x < 320; x++) {
    canvas.drawLine(x - 1, toY(rawLine[x - 1]), x, toY(rawLine[x]), TFT_WHITE);
    canvas.drawLine(x - 1, toY(smoothLine[x - 1]), x, toY(smoothLine[x]), TFT_YELLOW);
  }
  canvas.setTextColor(TFT_YELLOW);
  canvas.setTextSize(2);
  canvas.drawString("strength " + String(STRENGTH[choice], 2), 8, 6);
  canvas.pushSprite(0, 0);
  delay(10);
}
