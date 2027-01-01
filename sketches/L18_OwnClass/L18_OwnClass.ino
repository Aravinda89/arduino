// LESSON 18: Build your own tool (a class in its own file)
// Plug in: nothing. Look at the second tab, PressButton.h.
// Three buttons, each with short and long presses, in a few clear lines.

#include "PressButton.h"

PressButton buttonA(WIO_KEY_A);
PressButton buttonB(WIO_KEY_B);
PressButton buttonC(WIO_KEY_C);

void report(const char* name, Press press) {
  if (press == Press::Short) { Serial.print(name); Serial.println(": short"); }
  if (press == Press::Long)  { Serial.print(name); Serial.println(": LONG"); }
}

void setup() {
  Serial.begin(115200);
  buttonA.begin();
  buttonB.begin();
  buttonC.begin();
}

void loop() {
  report("A", buttonA.update());
  report("B", buttonB.update());
  report("C", buttonC.update());
}
