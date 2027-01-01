// LESSON 11: Never miss an event (interrupts)
// Plug in: Touch Sensor -> RIGHT port.
// The loop is busy most of the time. Tap quickly and compare the counts.

const int TOUCH = D0;

volatile int caught = 0;      // volatile: "this can change behind your back"
int noticed = 0;

void onTouch() {              // the chip runs this the instant D0 rises
  caught = caught + 1;        // keep it tiny: no Serial, no delay, no drawing
}

void setup() {
  Serial.begin(115200);
  pinMode(TOUCH, INPUT);
  attachInterrupt(digitalPinToInterrupt(TOUCH), onTouch, RISING);
}

void loop() {
  if (digitalRead(TOUCH) == HIGH) noticed++;    // only looks once a second

  noInterrupts();             // pause interrupts while copying the number
  int safeCopy = caught;
  interrupts();

  Serial.print("Loop noticed: ");
  Serial.print(noticed);
  Serial.print("   Interrupt caught: ");
  Serial.println(safeCopy);

  delay(1000);                // pretend we are busy with slow work
}
