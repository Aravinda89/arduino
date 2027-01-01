// LESSON 10: Do three things at once (no long delay!)
// Plug in: nothing.

#include "TFT_eSPI.h"
TFT_eSPI tft;

// A kitchen timer: ready() says "yes" once every `gap` milliseconds.
struct Every {
  unsigned long gap;
  unsigned long last;
  bool ready() {
    if (millis() - last < gap) return false;
    last = millis();
    return true;
  }
};

Every blinkTimer  = {250, 0};
Every screenTimer = {1000, 0};

bool ledOn = false;
bool wasDown = false;
int presses = 0;

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
  pinMode(WIO_KEY_A, INPUT_PULLUP);
  tft.begin();
  tft.setRotation(3);
  tft.fillScreen(TFT_BLACK);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextSize(3);
}

void loop() {                 // loops thousands of times a second
  if (blinkTimer.ready()) {                       // job 1: blink
    ledOn = !ledOn;
    digitalWrite(LED_BUILTIN, ledOn);
  }

  if (screenTimer.ready()) {                      // job 2: clock
    tft.drawString("Up " + String(millis() / 1000) + " s  ", 40, 70);
  }

  bool isDown = (digitalRead(WIO_KEY_A) == LOW);  // job 3: instant button
  if (isDown != wasDown) {
    if (isDown) {
      presses++;
      tft.drawString("Presses " + String(presses), 40, 130);
      tone(WIO_BUZZER, 880, 40);
    }
    wasDown = isDown;
    delay(15);                // tiny debounce, too short to notice
  }
}
