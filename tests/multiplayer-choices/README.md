# Multiplayer choices

**The question:** can a whole group answer a question just by where they stand?

The screen asks a question with two answers. Everyone in front of it votes by walking to a side:
left is A, right is B. Up to 6 people are tracked at once (ml5 MoveNet). Only their skeletons are
drawn, never the camera image. The answer locks when everyone has picked a side and stood still,
then the result shows and the next question comes.

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```bash
npm install --ignore-scripts   # this one needs --ignore-scripts
npm run dev
```

Add `?sim=3` for three fake people, to test without a group. Keys: `space` lock / next ·
`r` restart · `v` show the camera · `f` fullscreen. The questions are in `src/questions.js`.

**Ended up in:** an idea we didn't take further. The game became one person per screen.
