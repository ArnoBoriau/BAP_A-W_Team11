# Proof of concept v2: Room, together

The screens are no longer the same. One player is the **giver** and only picks a material; the
other is the **placer**, who sees the house and decides where it goes. Then the roles swap.

What's new compared to [v1](../proof-of-concept/README.md):

- a whole house instead of one room: five rooms in an L-shape, plus the outside
- the house starts as a line drawing and gets filled in room by room
- glass that goes through a wall instead of covering one side of it

## Run

New to Node.js, npm or the terminal? Read [the prerequisites](../../PREREQUISITES.md) first.

```bash
npm install
npm run dev
```

Open the link it prints, choose **This Mac** and click **Open both windows**. Press **P** in a
window to pretend someone is standing in front of it. For two MacBooks, the checklist and what to
do when something goes wrong, see [TESTME.md](TESTME.md).

Next: [v3](../proof-of-concept-v3/README.md).
