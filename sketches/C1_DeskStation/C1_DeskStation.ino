// CAPSTONE: Desk station (starter version)
// Plug in: Temperature & Humidity Sensor (DHT11) -> RIGHT port.
// 5-way left/right changes the screen. Hold button A to start/stop logging.
// This works as it is. Your job is to grow it: see the capstone checklist.

#include <Wire.h>
#include <Seeed_FS.h>
#include "SD/Seeed_SD.h"
#include "DHT.h"
#include "LIS3DHTR.h"
#include "TFT_eSPI.h"
#include "PressButton.h"            // your tool from lesson 18

TFT_eSPI tft;
TFT_eSprite canvas = TFT_eSprite(&tft);
DHT climate(D0, DHT11);
LIS3DHTR<TwoWire> motion;
PressButton goLeft(WIO_5S_LEFT), goRight(WIO_5S_RIGHT), logKey(WIO_KEY_A);

struct Every {
  unsigned long gap, last;
  bool ready() {
    if (millis() - last < gap) return false;
    last = millis();
    return true;
  }
};
Every climateTimer = {3000, 0}, drawTimer = {50, 0}, logTimer = {10000, 0};

// --- The data: read in one place, used by every screen ---
struct Readings { float celsius = NAN, humidity = NAN, light = 0; } now;
bool hasCard = false, logging = false;

// --- The screens: to add one, write a function and add it to SCREENS ---
void big(const String& text, int y, uint16_t colour) {
  canvas.setTextColor(colour);
  canvas.setTextSize(5);
  canvas.drawString(text, 20, y);
}

void drawClimate() {
  big(isnan(now.celsius) ? String("-- C") : String(now.celsius, 1) + " C", 70, TFT_ORANGE);
  big(isnan(now.humidity) ? String("-- %") : String(now.humidity, 0) + " %", 140, TFT_CYAN);
}

void drawLight() {
  big(String(now.light, 0), 70, TFT_YELLOW);
  canvas.fillRect(20, 140, map((int)now.light, 0, 1023, 0, 280), 40, TFT_YELLOW);
}

void drawLevel() {
  int x = constrain(160 + (int)(motion.getAccelerationY() * 150), 20, 300);
  int y = constrain(130 + (int)(motion.getAccelerationX() * 100), 50, 210);
  canvas.drawCircle(160, 130, 22, TFT_WHITE);
  canvas.fillCircle(x, y, 14, TFT_GREEN);
}

struct Screen { const char* title; void (*draw)(); };
const Screen SCREENS[] = {
  {"Climate", drawClimate}, {"Light", drawLight}, {"Level", drawLevel}
};
const int SCREEN_COUNT = sizeof(SCREENS) / sizeof(SCREENS[0]);
int current = 0;

void saveRow() {
  File file = SD.open("desk.csv", FILE_APPEND);
  if (!file) { logging = false; return; }
  file.print(millis() / 1000);   file.print(",");
  file.print(now.celsius);       file.print(",");
  file.print(now.humidity);      file.print(",");
  file.println(now.light);
  file.close();
}

void setup() {
  pinMode(WIO_LIGHT, INPUT);
  goLeft.begin();
  goRight.begin();
  logKey.begin();
  climate.begin();
  motion.begin(Wire1);
  motion.setOutputDataRate(LIS3DHTR_DATARATE_100HZ);
  motion.setFullScaleRange(LIS3DHTR_RANGE_2G);
  hasCard = SD.begin(SDCARD_SS_PIN, SDCARD_SPI, 4000000UL);
  tft.begin();
  tft.setRotation(3);
  canvas.setColorDepth(8);
  canvas.createSprite(320, 240);
}

void loop() {
  // 1. Listen to the person
  if (goRight.update() == Press::Short) current = (current + 1) % SCREEN_COUNT;
  if (goLeft.update() == Press::Short) current = (current + SCREEN_COUNT - 1) % SCREEN_COUNT;
  if (logKey.update() == Press::Long && hasCard) logging = !logging;

  // 2. Read the sensors
  now.light += (analogRead(WIO_LIGHT) - now.light) * 0.05;     // lesson 17
  if (climateTimer.ready()) {
    now.celsius = climate.readTemperature();
    now.humidity = climate.readHumidity();
  }

  // 3. Save
  if (logging && logTimer.ready()) saveRow();

  // 4. Draw
  if (drawTimer.ready()) {
    canvas.fillSprite(TFT_BLACK);
    canvas.setTextColor(TFT_WHITE);
    canvas.setTextSize(2);
    canvas.drawString(SCREENS[current].title, 20, 12);
    canvas.drawString(logging ? "REC" : (hasCard ? "card" : "no card"), 220, 12);
    SCREENS[current].draw();
    canvas.pushSprite(0, 0);
  }
}
