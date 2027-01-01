// LESSON 20: Get online (an internet clock)
// First: update the Wi-Fi chip, see the setup notes in the course.
// Install: "Seeed Arduino rpcWiFi" (say yes to its dependencies).
// Then type your Wi-Fi details in the arduino_secrets.h tab.

#include "rpcWiFi.h"
#include <WiFiUdp.h>
#include "TFT_eSPI.h"
#include "arduino_secrets.h"

const float UTC_OFFSET_HOURS = 0;   // your time zone: 5.5, -5, 1 ...

TFT_eSPI tft;
WiFiUDP udp;
unsigned long utcAtSync = 0;        // seconds since 1 January 1970
unsigned long syncedAt = 0;

void connectWifi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    tft.print(".");
  }
}

bool askTheTime() {                 // NTP: a 48-byte question and answer
  byte packet[48] = {0};
  packet[0] = 0b11100011;           // "hello, I'm a client"
  udp.begin(2390);
  udp.beginPacket("pool.ntp.org", 123);
  udp.write(packet, 48);
  udp.endPacket();

  for (int tries = 0; tries < 30; tries++) {
    delay(100);
    if (udp.parsePacket() >= 48) {
      udp.read(packet, 48);
      unsigned long since1900 = (unsigned long)packet[40] << 24 |
                                (unsigned long)packet[41] << 16 |
                                (unsigned long)packet[42] << 8 | packet[43];
      utcAtSync = since1900 - 2208988800UL;   // 1900 -> 1970
      syncedAt = millis();
      return true;
    }
  }
  return false;
}

void setup() {
  tft.begin();
  tft.setRotation(3);
  tft.fillScreen(TFT_BLACK);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextSize(2);
  tft.print("Joining Wi-Fi");
  connectWifi();
  while (!askTheTime()) tft.print("?");
  tft.fillScreen(TFT_BLACK);
  tft.setTextSize(6);
}

void loop() {
  unsigned long now = utcAtSync + (millis() - syncedAt) / 1000
                      + (long)(UTC_OFFSET_HOURS * 3600);
  char text[9];
  snprintf(text, sizeof(text), "%02lu:%02lu:%02lu",
           now / 3600 % 24, now / 60 % 60, now % 60);
  tft.drawString(text, 16, 95);
  delay(200);
}
