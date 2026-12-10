# Block Journey

A tropical adventure block puzzle: drag colorful blocks onto an 8×8 board, clear rows and columns, and use bombs, rockets, and stones. Blocks don't rotate.

Clear · Relax · Level Up

## Play

- Drag a piece from **Next Blocks** onto the board
- Fill a full row or column to clear it
- Specials: **arrow** (row/column), **bomb** (3×3), **stone** (takes a hit)
- Boosters: Hammer, Shuffle, Bomb, Freeze
- Sound effects and music can be toggled separately in the top bar or Settings
- **Island Visitors** occasionally hop in (Milo, Luna, Kai, Nia, Pip) to move, enchant, build, rearrange, or recolor a block — then leave. Summon them from Settings in dev builds (`npm run dev`).

## Run locally

```bash
npm install
npm run dev
```

Game-logic tests: `npm run test:game`

Open the printed local URL, then play.

## Stack

React, TypeScript, Vite, Tailwind, Zustand
