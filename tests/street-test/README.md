# The street

**The question:** what can people see of their house after the event?

Every house built at the event in a row along a street. Walk down it, click a house to step
inside, and see what was chosen, room by room. Each house has its own link (`#/7`). The houses
are the house from [v2](../../demo/proof-of-concept-v2/README.md), saved as files in `homes/`.

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```bash
npm install
npm run seed      # makes 8 made-up houses to look at
npm run dev
```

Walk with ← →, scroll or swipe. Click a house (or Enter) to visit it, Esc to go back.

**Ended up in:** the [archive](../../archive/README.md), which does the same with the real houses
from agora, saved in Supabase.
