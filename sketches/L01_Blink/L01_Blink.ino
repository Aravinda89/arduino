// LESSON 1: Blink and talk
// Plug in: nothing. Uses the blue LED next to the USB port.

const int PAUSE_MS = 500;     // change this, upload, watch what happens
int blinks = 0;

void setup() {                // runs once, at power-on
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);       // open the text link to your PC
}

void loop() {                 // runs forever
  digitalWrite(LED_BUILTIN, HIGH);
  delay(PAUSE_MS);
  digitalWrite(LED_BUILTIN, LOW);
  delay(PAUSE_MS);

  blinks = blinks + 1;
  Serial.print("Blinks so far: ");
  Serial.println(blinks);     // Tools > Serial Monitor, 115200 baud
}
