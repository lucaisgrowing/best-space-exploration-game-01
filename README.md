[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/lucaisgrowing/best-space-exploration-game-01/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/lucaisgrowing/best-space-exploration-game-01/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

# ASTRAEUS: Deep Sector Survey

A top-down 2D space exploration game for the [make.fun bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200) "Build the best space exploration game". Pilot a survey ship across a 4800×3600 sector: scan 6 planets and 3 anomalies, harvest He-3, titanium and xeno samples, fight off 4 pirate drones, and dock at Meridian Station to refuel, repair, sell survey data and buy upgrades. Scan all 6 planets to win.

Vanilla JavaScript + canvas + WebAudio, no libraries, no network requests. Deterministic seeded simulation (mulberry32, seed 1) — the same seed always plays the same sector.

## Play

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts --port 8902
```

then open http://127.0.0.1:8902

Controls: WASD or arrow keys to fly, Space to confirm, E to dock at the station.

## Verify

The hand-in program rebuilds the judge dossier from `game/` and `screenshots/`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
