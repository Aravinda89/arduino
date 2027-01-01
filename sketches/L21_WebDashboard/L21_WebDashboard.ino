// LESSON 21: Your own web page (see the sensors on your phone)
// Install: "Seeed Arduino rpcWiFi". Fill in the arduino_secrets.h tab.
// Your phone must be on the same Wi-Fi. Open the address on the screen.

#include "rpcWiFi.h"
#include "TFT_eSPI.h"
#include "arduino_secrets.h"

TFT_eSPI tft;
WiFiServer server(80);              // port 80 = where browsers knock

const char PAGE[] = R"HTML(<!DOCTYPE html>
<meta name="viewport" content="width=device-width">
<title>My Wio</title>
<style>body{font:28px sans-serif;text-align:center;padding:2em}
b{font-size:3em;display:block}button{font-size:1em;padding:.6em 1.2em}</style>
Light <b id="light">...</b>
<button onclick="fetch('/beep')">Beep</button>
<script>
setInterval(async () => {
  const reply = await fetch('/data');
  light.textContent = (await reply.json()).light;
}, 1000);
</script>)HTML";

void answer(WiFiClient& client, const char* type, const String& body) {
  client.println("HTTP/1.1 200 OK");
  client.print("Content-Type: ");
  client.println(type);
  client.print("Content-Length: ");
  client.println(body.length());
  client.println("Connection: close");
  client.println();                 // empty line = end of the headers
  client.print(body);
}

void setup() {
  pinMode(WIO_LIGHT, INPUT);
  pinMode(WIO_BUZZER, OUTPUT);
  tft.begin();
  tft.setRotation(3);
  tft.fillScreen(TFT_BLACK);
  tft.setTextSize(2);
  tft.print("Joining Wi-Fi");

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) { delay(500); tft.print("."); }

  server.begin();
  tft.fillScreen(TFT_BLACK);
  tft.drawString("Open on your phone:", 20, 80);
  tft.drawString("http://" + WiFi.localIP().toString(), 20, 115);
}

void loop() {
  WiFiClient client = server.available();
  if (!client) return;

  client.setTimeout(1000);
  String request = client.readStringUntil('\n');      // "GET /data HTTP/1.1"
  while (client.connected()) {                        // skip the other headers
    String header = client.readStringUntil('\n');
    if (header.length() <= 1) break;
  }

  if (request.startsWith("GET /data")) {
    answer(client, "application/json",
           "{\"light\":" + String(analogRead(WIO_LIGHT)) + "}");
  } else if (request.startsWith("GET /beep")) {
    tone(WIO_BUZZER, 1000, 200);
    answer(client, "text/plain", "beep");
  } else {
    answer(client, "text/html", PAGE);
  }
  delay(10);
  client.stop();
}
