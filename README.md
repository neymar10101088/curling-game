# Granite & Gold — Curling

An original, complete curling game that plays offline in a desktop browser
from static files. Built for the make.fun bounty
"Make the best curling game"
(https://make.fun/bounty/best-curling-game-20261228-2125).

## Play

Open `game/index.html` in Chrome, or run `node serve.ts` and visit
http://localhost:8080.

- **Drag back** from the stone to aim and set the weight; release to deliver.
  A dotted line previews the curling path and the resting spot.
- **Q / E** set in-turn / out-turn curl before delivery.
- While your stone runs, **hold the mouse button or Space to sweep** —
  sweeping reduces friction and straightens the curl, leaving a brush trail
  on the ice. The rival skip sweeps too.
- Real curling structure: alternating stones, hog-line and back-line rules,
  the **hammer** (last stone) passes to the team that did not score, blank
  ends keep the hammer, closest stone scores and every stone nearer than the
  opponent's best counts. Tied matches go to an extra end.
- Choose 2/4/6/8 ends, 4/6/8 stones per end, and three rival skips.
  The AI skip evaluates draws, guards and takeouts by simulating candidate
  shots with the same physics before choosing.
- **Three modes**: Championship match, Quick duel, and **Shot Challenge** —
  eight hand-set puzzles (draw, corner guard, takeout, freeze, split the
  house, around the guard, double clear, trophy stone) scored with stars.
- **Call your shot** (keys 1–4: Draw / Guard / Takeout / Freeze): a target
  marker shows the called spot and every stone is graded — Perfect, Great,
  In Play, Off Target — with streaks, a live crowd meter and commentary.
- **The ice changes every end** (championship, fast/keen, heavy, swingy):
  friction and curl character shift, and the AI reads the same ice you do.
- Arena presentation: tiered crowd that reacts to big shots, floodlights,
  curler figures at the hack and house, and a persistent record of your
  best challenge stars and match wins.

Stone collisions, curl that grows as the stone slows, synthesised ice/clack/
sweep audio, particles, a whole-sheet minimap and an end-by-end scoreboard
are all included. No network requests, no libraries, no assets.

## Package

`main.ts` (Node 22) copies `game/` and `screenshots/` to the output directory
and writes `dossier.json` with the vendored make.fun library:

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

## License

MIT — see LICENSE.

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/neymar10101088/curling-game/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/neymar10101088/curling-game/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
