// LESSON 22: Ask another computer (live weather)
// Install: "Seeed Arduino rpcWiFi" and "ArduinoJson".
// Fill in arduino_secrets.h. Open-Meteo is free and needs no key.

#include "rpcWiFi.h"
#include <ArduinoJson.h>
#include "TFT_eSPI.h"
#include "arduino_secrets.h"

const char* LATITUDE  = "51.48";    // change these two to your town
const char* LONGITUDE = "0.00";
const char* HOST = "api.open-meteo.com";

TFT_eSPI tft;

bool getWeather(float& celsius, float& wind) {
  WiFiClient client;
  if (!client.connect(HOST, 80)) return false;

  client.print(String("GET /v1/forecast?latitude=") + LATITUDE +
               "&longitude=" + LONGITUDE +
               "&current=temperature_2m,wind_speed_10m HTTP/1.0\r\n" +
               "Host: " + HOST + "\r\n\r\n");

  client.setTimeout(5000);
  char emptyLine[] = "\r\n\r\n";
  if (!client.find(emptyLine)) return false;          // skip the headers

  JsonDocument doc;
  if (deserializeJson(doc, client)) return false;     // non-zero = an error
  celsius = doc["current"]["temperature_2m"];
  wind    = doc["current"]["wind_speed_10m"];
  return true;
}

void setup() {
  tft.begin();
  tft.setRotation(3);
  tft.fillScreen(TFT_BLACK);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextSize(2);
  tft.print("Joining Wi-Fi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) { delay(500); tft.print("."); }
}

void loop() {
  float celsius, wind;
  tft.fillScreen(TFT_BLACK);
  tft.setTextSize(4);
  if (getWeather(celsius, wind)) {
    tft.drawString(String(celsius, 1) + " C", 20, 70);
    tft.drawString(String(wind, 0) + " km/h", 20, 130);
    delay(15UL * 60 * 1000);        // be polite: ask every 15 minutes
  } else {
    tft.drawString("No answer", 20, 100);
    delay(10000);
  }
}
