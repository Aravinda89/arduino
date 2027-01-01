// LESSON 19: Save data to a microSD card
// Plug in: a microSD card, 16 GB or smaller, formatted FAT32.
// Install: "Seeed Arduino FS" and "Seeed Arduino SFUD".
// Open log.csv in Excel afterwards and make a chart.

#include <Seeed_FS.h>
#include "SD/Seeed_SD.h"
#include "TFT_eSPI.h"
TFT_eSPI tft;

const unsigned long GAP_MS = 5000;
unsigned long lastSave = 0;
int rows = 0;

void stopWith(const char* message) {
  tft.fillScreen(TFT_RED);
  tft.drawString(message, 20, 100);
  while (true) delay(1000);               // nothing more we can do
}

void setup() {
  pinMode(WIO_LIGHT, INPUT);
  tft.begin();
  tft.setRotation(3);
  tft.fillScreen(TFT_BLACK);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextSize(2);

  if (!SD.begin(SDCARD_SS_PIN, SDCARD_SPI, 4000000UL)) stopWith("No SD card");
  if (!SD.exists("log.csv")) {
    File file = SD.open("log.csv", FILE_WRITE);
    file.println("seconds,light");        // column titles, only once
    file.close();
  }
}

void loop() {
  if (millis() - lastSave < GAP_MS) return;
  lastSave = millis();

  File file = SD.open("log.csv", FILE_APPEND);
  if (!file) stopWith("Can't write");
  file.print(millis() / 1000);
  file.print(",");
  file.println(analogRead(WIO_LIGHT));
  file.close();                           // closing makes sure it is saved

  rows++;
  tft.drawString("Rows saved: " + String(rows), 20, 100);
}
