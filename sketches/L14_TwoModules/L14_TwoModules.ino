// LESSON 14: Two modules, one job
// Plug in: 16x2 LCD -> LEFT port, DHT11 -> RIGHT port.
// Install: "Grove - LCD RGB Backlight" by Seeed Studio.

#include <Wire.h>
#include "rgb_lcd.h"
#include "DHT.h"

rgb_lcd lcd;
DHT sensor(D0, DHT11);

void setup() {
  sensor.begin();
  lcd.begin(16, 2);           // 16 letters wide, 2 lines
  lcd.print("Starting...");
}

void loop() {
  float celsius  = sensor.readTemperature();
  float humidity = sensor.readHumidity();

  lcd.setCursor(0, 0);        // column 0, line 0
  if (isnan(celsius) || isnan(humidity)) {
    lcd.print("Check sensor    ");
  } else {
    char line[17];            // 16 letters + the hidden end mark
    snprintf(line, sizeof(line), "Temp %d C          ", (int)round(celsius));
    lcd.print(line);
    snprintf(line, sizeof(line), "Humidity %d %%      ", (int)round(humidity));
    lcd.setCursor(0, 1);
    lcd.print(line);
  }
  delay(2000);
}
