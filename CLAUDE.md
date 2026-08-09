# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Vanilla-JS Tetris. No dependencies, no build step, no `package.json`. Three files: `index.html` (DOM/canvas structure), `style.css` (dark retro theme), `game.js` (all game logic, ~300 lines).

## Running / testing

No build/lint/test tooling exists. To run the game, serve or open `index.html` directly:

```bash
open index.html              # macOS, just open the file
python3 -m http.server 8000  # or serve locally, then visit localhost:8000
```

There is no test suite. Verify changes by opening the page and playing.

## Architecture (game.js)

Single global-state module, no classes/modules — all state lives in top-level `let` variables (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`, etc.), mutated directly by functions.

- **Board**: `ROWS × COLS` matrix, each cell is `0` (empty) or a color index `1–7` identifying the piece type.
- **Pieces**: `PIECES` holds the 7 tetromino shapes as square matrices; `COLORS` maps piece index to color. Rotation (`rotateCW`) transposes + reverses rows — there's no separate rotation-state table.
- **Collision** (`collide`): checks board bounds and occupied cells for a given shape/offset.
- **Wall kicks** (`tryRotate`): after rotating, tries offsets `[0, -1, 1, -2, 2]` and takes the first that doesn't collide.
- **Locking** (`lockPiece` → `merge` + `clearLines` + `spawn`): merges the current piece into `board`, clears full rows (scans bottom-up, splices, unshifts empty row), then spawns the next piece.
- **Game loop** (`loop`, driven by `requestAnimationFrame`): accumulates elapsed time in `dropAccum`; once it exceeds `dropInterval`, drops the piece one row or locks it, then redraws.
- **Scoring/leveling**: `LINE_SCORES = [0, 100, 300, 500, 800]` × `level`; hard drop = 2 pts/cell, soft drop = 1 pt/row. Level = `floor(lines / 10) + 1`; `dropInterval = max(100, 1000 - (level-1)*90)`.
- **Ghost piece** (`ghostY`): projects the current piece straight down to its landing row, drawn at `globalAlpha = 0.2` in `draw()`.
- **Input**: a single `keydown` listener switches on `e.code` (arrows, `Space`, `KeyX`, `KeyP`) and calls the relevant action, then `updateHUD()`.
- **Rendering**: two canvases — `#board` (main play field) and `#next-canvas` (next-piece preview), drawn by `draw()`/`drawNext()` via `drawBlock()`.

Tunable constants at the top of `game.js`: `COLS`, `ROWS`, `BLOCK` (px size — must match the `#board` canvas `width`/`height` in `index.html` if changed), `LINE_SCORES`, initial `dropInterval`.
