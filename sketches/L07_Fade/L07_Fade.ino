// LESSON 7: Dim an LED (PWM)
// Plug in: Red, Green or Blue LED -> RIGHT port.
// Push the 5-way switch up and down to change brightness.

const int LED = D0;
int level = 20;               // 0 to 100 percent

void setup() {
  Serial.begin(115200);
  pinMode(LED, OUTPUT);
  pinMode(WIO_5S_UP, INPUT_PULLUP);
  pinMode(WIO_5S_DOWN, INPUT_PULLUP);
}

void loop() {
  if (digitalRead(WIO_5S_UP) == LOW)   level++;
  if (digitalRead(WIO_5S_DOWN) == LOW) level--;
  level = constrain(level, 0, 100);

  // Eyes notice small changes in dim light more than in bright light.
  // Squaring the level makes the steps LOOK even.
  int duty = (long)level * level * 255 / 10000;
  analogWrite(LED, duty);     // 0 = always off, 255 = always on

  Serial.println(duty);       // try Tools > Serial Plotter
  delay(20);
}
