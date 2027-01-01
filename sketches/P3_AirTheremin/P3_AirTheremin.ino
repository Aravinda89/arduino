// FUN PROJECT 3: Air theremin (play music without touching anything)
// Plug in: Ultrasonic Ranger -> RIGHT port. Move your hand 5 to 50 cm away.

#include "TFT_eSPI.h"
TFT_eSPI tft;
const int SONAR = D0;

// A five-note scale, played twice. Any order sounds good.
const int NOTES[] = {262, 294, 330, 392, 440, 523, 587, 659, 784, 880};
const uint16_t COLOURS[] = {TFT_RED, TFT_ORANGE, TFT_YELLOW, TFT_GREEN, TFT_CYAN,
                            TFT_BLUE, TFT_PURPLE, TFT_MAGENTA, TFT_PINK, TFT_WHITE};
int playing = -1;

bool waitFor(int level, unsigned long timeout) {
  unsigned long start = micros();
  while (digitalRead(SONAR) != level) {
    if (micros() - start > timeout) return false;
  }
  return true;
}

int readCm() {                      // the same function as lesson 8
  pinMode(SONAR, OUTPUT);
  digitalWrite(SONAR, LOW);
  delayMicroseconds(2);
  digitalWrite(SONAR, HIGH);
  delayMicroseconds(10);
  digitalWrite(SONAR, LOW);
  pinMode(SONAR, INPUT);
  if (!waitFor(HIGH, 5000)) return -1;
  unsigned long start = micros();
  if (!waitFor(LOW, 25000)) return -1;
  return (micros() - start) / 58;
}

void setup() {
  pinMode(WIO_BUZZER, OUTPUT);
  tft.begin();
  tft.setRotation(3);
  tft.fillScreen(TFT_BLACK);
}

void loop() {
  int cm = readCm();
  int note = (cm < 5 || cm >= 55) ? -1 : (cm - 5) / 5;   // 5 cm per note

  if (note != playing) {            // only act when something changes
    playing = note;
    if (note < 0) {
      noTone(WIO_BUZZER);
      tft.fillScreen(TFT_BLACK);
    } else {
      tone(WIO_BUZZER, NOTES[note]);
      tft.fillScreen(COLOURS[note]);
    }
  }
  delay(40);
}
