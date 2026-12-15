# Test me

One hall chooses a material (full screen, no room), the other puts it in the room. Roles swap every turn.

This is for testing from the code. Running the Agora app instead (made with the
[installer](../installer/README.md))? Then you don't need a terminal: open the app and follow
its "Read me first". The game itself plays the same, so everything from "Both screens wait…" on
still applies.

First time: `npm install` (never done that before? See [the prerequisites](../PREREQUISITES.md)).

## One computer (split screen)

`npm run dev` → open the link → **One computer** → **Open both windows**.

## Two computers

`npm run dev` on the first computer → open `http://localhost:5173` → **Two computers** → **Open player A**.
Open the link the launcher shows on the second computer.

Both screens wait until both players stand in front of them (close, facing the screen, still for a
moment). The other screen pulses to call its player over. Testing alone? Press **P** in a window to
pretend someone is there.

No second person? Stand at one screen and wait 15 s: the computer joins as the other hall. Close the
other window mid-game and the computer takes over; open it again and that person takes over back.

Hands: hold up one hand, pinch to press a button or pick a part, pinch and move to rotate, make a fist
and move to move the house, bring your hand closer or further to zoom. On one computer only the
focused window follows your hand.

Browser says "not private"? Click through it (needed for the camera).
"Can't reach the server"? Same Wi-Fi? Otherwise use a phone hotspot.

## See the end of a game without playing one

`/?player=A&preview=finished` (add your host in front): a house that is full but for one part, with
a material on its way. The computer places it after a few seconds, then you see the last reveal
(10 s), the finished house (10 s), the house going down and the next one coming up. Nothing is
saved to the database from this.
