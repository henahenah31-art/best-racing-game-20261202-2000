# Sunset GP — a 3-lap circuit racer

![Sunset GP](screenshots/1-start.jpg)

A complete, original top-down racing game that plays offline in a desktop browser
from its own static files. Built for the make.fun bounty
[best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000).

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). No network request, no build step.

- **↑** accelerate, **↓** brake / reverse, **← →** steer
- **Space** start, **P** pause, **M** mute, **R** restart
- Mouse click also starts the race

## The race

Four cars on the grid of the Sunset Circuit — a closed loop with a long start
straight, a fast right-hander, a tight chicane and a hairpin. Three laps; the
first car over the line wins. The HUD shows the lap counter, your position out
of 4, a speed readout in km/h, current/last/best lap times, and a minimap of the
whole circuit. Going off the asphalt onto the grass costs grip and speed; the
kerbs mark the corners. Three AI rivals (VEX, NOVA, ORIN) race their own lines,
brake for corners, and fight for position — collisions slow both cars down.

Engine sound is synthesized with WebAudio (no audio files). Your best lap is
kept in the browser between visits.

## Files

- `game/index.html` + `game/src/` — the game (canvas 2D, ES modules, no library)
- `main.ts` — the make.fun entry program (Node 22): copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json`
- `screenshots/` — 4 real renders of the game's own code, staged with
  `?shot=start|play|corner|finish`
- `vendor/makefun-game.ts` — the make.fun library, copied from the kit unchanged

## License

MIT — see [LICENSE](LICENSE).
