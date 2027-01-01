// FUN PROJECT 8: Party light (dances to music)
// Plug in: RGB LED Stick -> RIGHT port. Play some music nearby.
// Install: "Adafruit NeoPixel".

#include <Adafruit_NeoPixel.h>

const int LEDS = 10;
Adafruit_NeoPixel stick(LEDS, D0, NEO_GRB + NEO_KHZ800);

float loudest = 50;                 // learns how loud your room gets
float shown = 0;
uint16_t hue = 0;

int readLoudness() {                // how far the sound wave swings in 30 ms
  int low = 4095, high = 0;
  unsigned long start = millis();
  while (millis() - start < 30) {
    int s = analogRead(WIO_MIC);
    if (s < low)  low = s;
    if (s > high) high = s;
  }
  return high - low;
}

void setup() {
  pinMode(WIO_MIC, INPUT);
  analogReadResolution(12);
  stick.begin();
  stick.setBrightness(40);          // keep it low: saves power and your eyes
  stick.show();
}

void loop() {
  float sound = readLoudness();
  loudest = max(loudest * 0.995f, max(sound, 50.0f));  // forgets slowly
  float target = sound / loudest * LEDS;

  if (target > shown) shown = target;                  // jump up at once
  else shown += (target - shown) * 0.2;                // drift down gently

  for (int i = 0; i < LEDS; i++) {
    uint32_t colour = stick.gamma32(stick.ColorHSV(hue + i * 3000));
    stick.setPixelColor(i, i < (int)round(shown) ? colour : 0);
  }
  stick.show();
  hue += 200;                       // slide along the rainbow
}
