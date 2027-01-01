// LESSON 9: Use a library (temperature and humidity)
// Plug in: Temperature & Humidity Sensor (DHT11) -> RIGHT port.
// Install: "DHT sensor library" by Adafruit (say yes to its dependencies).

#include "TFT_eSPI.h"
#include "DHT.h"

TFT_eSPI tft;
DHT sensor(D0, DHT11);        // someone else solved the hard timing for us

void setup() {
  sensor.begin();
  tft.begin();
  tft.setRotation(3);
  tft.fillScreen(TFT_BLACK);
  tft.setTextSize(4);
}

void loop() {
  float celsius  = sensor.readTemperature();
  float humidity = sensor.readHumidity();

  if (isnan(celsius) || isnan(humidity)) {   // ALWAYS check for bad readings
    tft.setTextColor(TFT_RED, TFT_BLACK);
    tft.drawString("No sensor?", 20, 70);
  } else {
    tft.setTextColor(TFT_ORANGE, TFT_BLACK);
    tft.drawString(String(celsius, 1) + " C    ", 20, 70);
    tft.setTextColor(TFT_CYAN, TFT_BLACK);
    tft.drawString(String(humidity, 0) + " %    ", 20, 130);
  }
  delay(2000);                // the DHT11 needs time between readings
}
