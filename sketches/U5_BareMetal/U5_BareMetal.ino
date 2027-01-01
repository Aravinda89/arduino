// UNO 5: Bare metal (talk straight to the chip)
// Board: Arduino Uno R3. Plug in: nothing.
// digitalWrite() is a helper. Underneath, every pin is one bit in the chip.

volatile unsigned int ticks = 0;

ISR(TIMER1_COMPA_vect) {      // the chip calls this twice a second, by itself
  PINB = _BV(PB5);            // writing a 1 here flips pin 13
  ticks++;
}

void startTimer() {
  noInterrupts();
  TCCR1A = 0;
  TCCR1B = _BV(WGM12) | _BV(CS12);   // count up, restart at OCR1A, clock / 256
  OCR1A = 31249;                     // 16,000,000 / 256 / 2 = 31,250 steps
  TCNT1 = 0;
  TIMSK1 = _BV(OCIE1A);              // "call the ISR when you get there"
  interrupts();
}

void race() {                        // the same job, two ways
  unsigned long start = micros();
  for (int i = 0; i < 1000; i++) { digitalWrite(12, HIGH); digitalWrite(12, LOW); }
  unsigned long slow = micros() - start;

  start = micros();
  for (int i = 0; i < 1000; i++) { PORTB |= _BV(PB4); PORTB &= ~_BV(PB4); }
  unsigned long fast = micros() - start;

  Serial.print("digitalWrite: ");
  Serial.print(slow);
  Serial.print(" us   direct: ");
  Serial.print(fast);
  Serial.println(" us");
}

void setup() {
  Serial.begin(115200);
  DDRB |= _BV(PB5) | _BV(PB4);       // pins 13 and 12 are outputs
  race();
  startTimer();
}

void loop() {                        // the LED blinks without any help from here
  noInterrupts();
  unsigned int copy = ticks;
  interrupts();
  Serial.println(copy);
  delay(3000);
}
