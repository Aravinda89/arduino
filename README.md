# Arduino mastery: Wio Terminal, Uno and Grove kit

**[Open the course](https://aravinda89.github.io/arduino/course/)** and start at "Set up once".

No internet? Download the repo and open `course/index.html` in your browser.

**No board with you?** The course has a [simulator](https://aravinda89.github.io/arduino/course/#practice): a virtual Wio Terminal and Uno that run the sketches in your browser. It also has 13 practice challenges that check your code. Lessons 20 to 22 (Wi-Fi) and Uno 5 need the real board.

| Folder | What's inside |
| --- | --- |
| `sketches/L01` to `L22` | The main lessons, for the Wio Terminal |
| `sketches/U1` to `U5` | The Uno side trip, after level 3 |
| `sketches/P1` to `P8` | Fun projects |
| `sketches/C1_DeskStation` | The capstone: a working starter for you to grow |
| `course/` | The course page |

Each sketch says at the top which board to use, what to plug in and which library to install.

## Wi-Fi password

Lessons 20 to 22 read your Wi-Fi details from a file called `arduino_secrets.h` in the sketch folder. Git ignores that file, so it is never uploaded. On a fresh copy, create it yourself:

```cpp
#define WIFI_NAME     "your-wifi-name"
#define WIFI_PASSWORD "your-wifi-password"
```

## Changing a sketch

To show your changed sketch on the page, run `node course/build.mjs`.

## Changing the simulator

`course/sim-engine.js` reads and runs the code, `course/sim-board.js` is the virtual hardware, and `course/drills.js` holds the challenges. After a change, run `node course/test.mjs`. It runs every sketch and challenge and checks what they do.
