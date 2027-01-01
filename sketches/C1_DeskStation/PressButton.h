// A button that knows short presses from long ones. Reuse it anywhere.
#pragma once
#include <Arduino.h>

enum class Press { None, Short, Long };

class PressButton {
public:
  explicit PressButton(int pin) : pin(pin) {}

  void begin() { pinMode(pin, INPUT_PULLUP); }

  // Call this every time round loop().
  Press update() {
    bool isDown = (digitalRead(pin) == LOW);
    unsigned long now = millis();

    if (isDown != wasDown && now - changedAt > 20) {   // real change, no bounce
      unsigned long held = now - changedAt;
      wasDown = isDown;
      changedAt = now;
      if (!isDown && !longSent) return held > 0 ? Press::Short : Press::None;
      if (isDown) longSent = false;
    }
    if (wasDown && !longSent && now - changedAt > 600) {
      longSent = true;
      return Press::Long;
    }
    return Press::None;
  }

private:                      // nobody outside needs to know about these
  int pin;
  bool wasDown = false;
  bool longSent = false;
  unsigned long changedAt = 0;
};
