# Vote with your phone

**The question:** can visitors use their own phone as a controller?

The screen asks a question with two answers and shows a QR code. Scan it and your phone gets two
big buttons, A and B, a bit like Kahoot. The screen counts the votes live and shows the result.

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```bash
npm install
npm run dev
```

Open the **Network** address it prints. The phone has to be on the same Wi-Fi. Keys: `space`
lock / next · `r` restart · `q` hide the QR code · `f` fullscreen. The questions are in
`src/questions.js`.

**Ended up in:** the QR code on the [archive](../../archive/README.md), to open the site on your
phone.
