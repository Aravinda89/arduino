// UNO 4: A clock that survives power-off
// Board: Arduino Uno. Module: RTC, with a CR1225 coin cell in it.
// Wires: yellow -> A5, white -> A4, red -> 5V, black -> GND
// Install: "Grove - RTC DS1307" by Seeed Studio.

#include <Wire.h>
#include "DS1307.h"

// 1. Upload once with true: the clock is set to your PC's time.
// 2. Change it to false and upload again, or every reset sets it back.
const bool SET_THE_CLOCK = true;

DS1307 rtc;

void setFromPC() {            // the compiler writes these in: "14:05:09" ...
  const char* MONTHS = "JanFebMarAprMayJunJulAugSepOctNovDec";
  char name[4] = {__DATE__[0], __DATE__[1], __DATE__[2], 0};
  int month = (strstr(MONTHS, name) - MONTHS) / 3 + 1;

  rtc.fillByYMD(atoi(__DATE__ + 7), month, atoi(__DATE__ + 4));
  rtc.fillByHMS(atoi(__TIME__), atoi(__TIME__ + 3), atoi(__TIME__ + 6));
  rtc.fillDayOfWeek(MON);     // not used here, but the chip wants a value
  rtc.setTime();
}

void setup() {
  Serial.begin(115200);
  rtc.begin();
  if (SET_THE_CLOCK) setFromPC();
}

void loop() {
  rtc.getTime();              // fills in rtc.hour, rtc.minute and so on
  char text[24];
  snprintf(text, sizeof(text), "%04d-%02d-%02d  %02d:%02d:%02d",
           rtc.year + 2000, rtc.month, rtc.dayOfMonth,
           rtc.hour, rtc.minute, rtc.second);
  Serial.println(text);
  delay(1000);
}
