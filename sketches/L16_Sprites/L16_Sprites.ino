// LESSON 16: Smooth graphics (sprites), as a sound oscilloscope
// Plug in: nothing. Whistle at the microphone.

#include "TFT_eSPI.h"
TFT_eSPI tft;
TFT_eSprite canvas = TFT_eSprite(&tft);   // a hidden screen kept in memory

int samples[320];                         // one reading for every column

void setup() {
  pinMode(WIO_MIC, INPUT);
  analogReadResolution(12);
  tft.begin();
  tft.setRotation(3);
  canvas.setColorDepth(8);                // 8-bit colour: half the memory
  canvas.createSprite(320, 240);
}

void loop() {
  long sum = 0;
  for (int i = 0; i < 320; i++) {
    samples[i] = analogRead(WIO_MIC);
    sum += samples[i];
    delayMicroseconds(60);
  }
  int middle = sum / 320;                 // the level of silence

  canvas.fillSprite(TFT_BLACK);           // draw everything out of sight...
  canvas.drawFastHLine(0, 120, 320, TFT_DARKGREY);
  for (int x = 1; x < 320; x++) {
    int y0 = constrain(120 - (samples[x - 1] - middle) / 4, 0, 239);
    int y1 = constrain(120 - (samples[x] - middle) / 4, 0, 239);
    canvas.drawLine(x - 1, y0, x, y1, TFT_GREEN);
  }
  canvas.pushSprite(0, 0);                // ...then show it all in one go
}
