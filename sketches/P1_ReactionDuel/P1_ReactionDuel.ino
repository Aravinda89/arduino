// FUN PROJECT 1: Reaction duel (2 players)
// Plug in: nothing. Player 1 = button C, player 2 = button A.
// When the screen turns green, hit your button first. Too early = you lose!

#include "TFT_eSPI.h"
TFT_eSPI tft;
int score1 = 0, score2 = 0;

bool down(int pin) { return digitalRead(pin) == LOW; }

void show(uint16_t colour, const String& text) {
  tft.fillScreen(colour);
  tft.setTextSize(3);
  tft.drawString(text, 20, 100);
  tft.setTextSize(2);
  tft.drawString("P1: " + String(score1) + "    P2: " + String(score2), 20, 205);
}

void wins(int player, const String& why) {
  if (player == 1) score1++; else score2++;
  show(TFT_BLUE, "P" + String(player) + " wins!");
  tft.drawString(why, 20, 145);
  tone(WIO_BUZZER, 1200, 300);
  delay(2500);
}

void setup() {
  pinMode(WIO_KEY_A, INPUT_PULLUP);
  pinMode(WIO_KEY_C, INPUT_PULLUP);
  pinMode(WIO_5S_PRESS, INPUT_PULLUP);
  tft.begin();
  tft.setRotation(3);
  tft.setTextColor(TFT_WHITE);
  show(TFT_BLACK, "Press the stick");
  while (!down(WIO_5S_PRESS)) {}
  randomSeed(micros());             // your timing makes the game unpredictable
}

void loop() {
  show(TFT_MAROON, "Wait for it...");
  unsigned long goAt = millis() + random(2000, 6000);
  while (millis() < goAt) {
    if (down(WIO_KEY_C)) { wins(2, "P1 was too early"); return; }
    if (down(WIO_KEY_A)) { wins(1, "P2 was too early"); return; }
  }

  show(TFT_DARKGREEN, "GO!");
  unsigned long start = millis();
  while (true) {
    bool p1 = down(WIO_KEY_C), p2 = down(WIO_KEY_A);
    if (p1 || p2) {
      int winner = (p1 && p2) ? random(1, 3) : (p1 ? 1 : 2);
      wins(winner, String(millis() - start) + " ms");
      return;
    }
  }
}
