// LESSON 8: Measure distance with sound
// Plug in: Ultrasonic Ranger -> RIGHT port.

#include "TFT_eSPI.h"
TFT_eSPI tft;
const int SONAR = D0;

// Wait until the pin reads `level`. Gives up after `timeout` microseconds.
bool waitFor(int level, unsigned long timeout) {
  unsigned long start = micros();
  while (digitalRead(SONAR) != level) {
    if (micros() - start > timeout) return false;
  }
  return true;
}

int readCm() {
  pinMode(SONAR, OUTPUT);             // 1. send a short "ping!"
  digitalWrite(SONAR, LOW);
  delayMicroseconds(2);
  digitalWrite(SONAR, HIGH);
  delayMicroseconds(10);
  digitalWrite(SONAR, LOW);

  pinMode(SONAR, INPUT);              // 2. listen on the same wire
  if (!waitFor(HIGH, 5000)) return -1;
  unsigned long start = micros();
  if (!waitFor(LOW, 25000)) return -1;
  return (micros() - start) / 58;     // 3. 58 us = 1 cm there and back
}

void setup() {
  tft.begin();
  tft.setRotation(3);
  tft.fillScreen(TFT_BLACK);
  tft.setTextSize(6);
}

void loop() {
  int cm = readCm();
  uint16_t colour = (cm >= 0 && cm < 20) ? TFT_RED : TFT_GREEN;
  tft.setTextColor(colour, TFT_BLACK);
  tft.drawString(cm < 0 ? String("--     ") : String(cm) + " cm   ", 40, 95);
  delay(100);
}
