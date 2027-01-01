// FUN PROJECT 7: Snake
// Plug in: nothing. Steer with the 5-way switch.

#include "TFT_eSPI.h"
TFT_eSPI tft;

const int CELL = 10, COLS = 32, ROWS = 22, TOP = 20;   // the play field
struct Spot { int x, y; };

Spot body[COLS * ROWS];             // body[0] is the head
int length;
Spot food;
int dx, dy;                         // direction of travel
int nextDx, nextDy;
unsigned long lastStep = 0;

void drawCell(Spot s, uint16_t colour) {
  tft.fillRect(s.x * CELL, TOP + s.y * CELL, CELL - 1, CELL - 1, colour);
}

bool onSnake(Spot s) {
  for (int i = 0; i < length; i++) {
    if (body[i].x == s.x && body[i].y == s.y) return true;
  }
  return false;
}

void placeFood() {
  do { food = {(int)random(COLS), (int)random(ROWS)}; } while (onSnake(food));
  drawCell(food, TFT_RED);
}

void newGame() {
  tft.fillScreen(TFT_BLACK);
  tft.drawFastHLine(0, TOP - 2, 320, TFT_WHITE);
  length = 3;
  for (int i = 0; i < length; i++) body[i] = {10 - i, 10};
  dx = nextDx = 1;
  dy = nextDy = 0;
  randomSeed(micros());
  placeFood();
}

void steer(int pin, int x, int y) { // turning straight back is not allowed
  if (digitalRead(pin) == LOW && !(x == -dx && y == -dy)) {
    nextDx = x;
    nextDy = y;
  }
}

void gameOver() {
  tone(WIO_BUZZER, 150, 600);
  tft.drawString("Game over! Press the stick", 5, 2);
  while (digitalRead(WIO_5S_PRESS) == HIGH) {}
  newGame();
}

void setup() {
  const int PINS[] = {WIO_5S_UP, WIO_5S_DOWN, WIO_5S_LEFT, WIO_5S_RIGHT, WIO_5S_PRESS};
  for (int pin : PINS) pinMode(pin, INPUT_PULLUP);
  tft.begin();
  tft.setRotation(3);
  tft.setTextColor(TFT_WHITE, TFT_BLACK);
  tft.setTextSize(2);
  newGame();
}

void loop() {
  steer(WIO_5S_UP, 0, -1);
  steer(WIO_5S_DOWN, 0, 1);
  steer(WIO_5S_LEFT, -1, 0);
  steer(WIO_5S_RIGHT, 1, 0);

  unsigned long stepMs = max(60, 180 - length * 3);    // longer = faster
  if (millis() - lastStep < stepMs) return;
  lastStep = millis();

  dx = nextDx;
  dy = nextDy;
  Spot head = {body[0].x + dx, body[0].y + dy};
  if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS || onSnake(head)) {
    gameOver();
    return;
  }

  bool ate = (head.x == food.x && head.y == food.y);
  if (ate) length++;                                   // keep the tail this time
  else drawCell(body[length - 1], TFT_BLACK);          // rub out the tail
  for (int i = length - 1; i > 0; i--) body[i] = body[i - 1];
  body[0] = head;
  drawCell(head, TFT_GREEN);

  if (ate) {
    tone(WIO_BUZZER, 900, 50);
    placeFood();
    tft.drawString("Score " + String(length - 3), 5, 2);
  }
}
