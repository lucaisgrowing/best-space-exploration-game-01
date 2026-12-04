// Boot and the game loop. Three modes, picked by the query string:
//   ?shot=name&seed=N   stage one screenshot scene and paint it
//   ?selftest=1&seed=N  run every shot headlessly and report JSON
//   (no query)          play the game
//
// The loop is fixed-step (1/60 s) with an accumulator, so the simulation
// runs the same however fast the display is.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { ACTION, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { SCREEN, stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : (Math.random() * 1e9) | 0;

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

let screen = SCREEN.TITLE;
let best = 0;
try {
  best = Number.parseInt(localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
} catch {
  best = 0;
}

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

function startGame() {
  world.reset();
  screen = SCREEN.PLAY;
  setStatus('Survey the Kepler Verge — scan all six worlds.');
}

function onWin() {
  screen = SCREEN.WIN;
  const secs = Math.round(world.state.surveySeconds);
  if (best === 0 || secs < best) {
    best = secs;
    try {
      localStorage.setItem(BEST_KEY, String(best));
    } catch {
      // Private mode: the best time just does not persist.
    }
  }
  audio.win();
  setStatus('Sector survey complete.');
}

function onLose() {
  screen = SCREEN.OVER;
  setStatus('The Kestrel was lost.');
}

// --- screenshot mode ---------------------------------------------------------
function runShot(name) {
  const staged = stageShot(name, world);
  screen = staged.screen;
  best = staged.best;
  setStatus('ASTRAEUS — Deep Sector Survey');
  // Two paints: the second settles anything the first frame scheduled.
  renderer.draw(world.state, screen, best);
  requestAnimationFrame(() => {
    renderer.draw(world.state, screen, best);
    window.__shotReady = true;
  });
}

// --- self-test mode ------------------------------------------------------------
function runSelftest() {
  const results = {};
  for (const name of ['title', 'explore', 'scan', 'complete']) {
    const t0 = performance.now();
    const w = createWorld(createRandom(1));
    const staged = stageShot(name, w);
    const s = w.state;
    results[name] = {
      screen: staged.screen,
      elapsed: Math.round(s.elapsed * 10) / 10,
      scannedPlanets: s.scannedPlanets,
      scannedSites: s.scannedSites,
      kills: s.kills,
      credits: s.resources.credits,
      hull: Math.round(s.ship.hull),
      fuel: Math.round(s.ship.fuel),
      won: s.won,
      lost: s.lost,
      logEntries: s.log.length,
      stageMs: Math.round(performance.now() - t0),
    };
  }
  // Determinism: stage 'complete' twice from seed 1 and compare.
  const a = createWorld(createRandom(1));
  stageShot('complete', a);
  const b = createWorld(createRandom(1));
  stageShot('complete', b);
  results.deterministic =
    a.state.scannedPlanets === b.state.scannedPlanets &&
    Math.abs(a.state.elapsed - b.state.elapsed) < 0.001 &&
    Math.abs(a.state.ship.x - b.state.ship.x) < 0.001 &&
    Math.abs(a.state.ship.y - b.state.ship.y) < 0.001;
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = JSON.stringify(results, null, 2);
  document.body.appendChild(pre);
  window.__shotReady = true;
}

// --- the playable game ----------------------------------------------------------
function runGame() {
  let last = performance.now();
  let acc = 0;
  const MAX_FRAME = 0.25;

  function frame(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    acc += dt;

    const axes = input.axes();
    const mouse = input.mouse();
    const actions = input.takeActions();

    if (actions & ACTION.MUTE) audio.toggleMute();
    if (actions & ACTION.CONFIRM) audio.unlock();

    // Global keys that work on any screen.
    if (actions & ACTION.PAUSE && (screen === SCREEN.PLAY || screen === SCREEN.PAUSED)) {
      screen = screen === SCREEN.PLAY ? SCREEN.PAUSED : SCREEN.PLAY;
    }
    if (screen === SCREEN.TITLE && (actions & ACTION.CONFIRM || input.scanning())) {
      startGame();
    } else if ((screen === SCREEN.OVER || screen === SCREEN.WIN) && (actions & ACTION.CONFIRM || input.scanning())) {
      startGame();
    }

    while (acc >= STEP) {
      acc -= STEP;
      if (screen !== SCREEN.PLAY && screen !== SCREEN.DOCKED) continue;
      const state = world.state;
      // Aim: mouse position in world coordinates.
      const aimX = state.camera.x - 640 + mouse.x;
      const aimY = state.camera.y - 360 + mouse.y;
      let dockPressed = false;
      if (actions & ACTION.DOCK && state.nearStation) dockPressed = true;
      const ctl = {
        ax: axes.x,
        ay: axes.y,
        firing: input.firing(),
        aimX,
        aimY,
        scanning: input.scanning(),
        dockPressed,
      };
      const events = world.step(STEP, ctl);
      if (events & 128) audio.laser();
      if (events & 1) audio.hit();
      if (events & 2) audio.pickup();
      if (events & 4) audio.scanDone();
      if (events & 32) audio.dock();
      if (events & 64) audio.explosion();
      if (events & 16) onWin();
      if (events & 8) onLose();
      // Shop keys, only while docked.
      if (world.state.docked) {
        const shop = [
          [ACTION.SHOP1, () => world.refuel()],
          [ACTION.SHOP2, () => world.repair()],
          [ACTION.SHOP3, () => world.sellData()],
          [ACTION.SHOP4, () => world.buyUpgrade('tank')],
          [ACTION.SHOP5, () => world.buyUpgrade('scanner')],
          [ACTION.SHOP6, () => world.buyUpgrade('shield')],
        ];
        for (const [bit, fn] of shop) {
          if (actions & bit) {
            const msg = fn();
            world.setMessage(msg, 3);
            if (msg.includes('installed') || msg.includes('Sold') || msg.includes('Refuelled') || msg.includes('restored')) audio.buy();
          }
        }
      }
      // Scan tick sound while a scan is running.
      if (world.state.scanTarget && world.state.scanTarget.progress > 0 && world.state.scanTarget.progress < 1 && ((world.state.elapsed * 10) | 0) % 6 === 0) {
        audio.scanTick();
      }
    }

    renderer.draw(world.state, screen, best);
    requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN.PLAY) screen = SCREEN.PAUSED;
  });

  setStatus('Press Space or click to launch.');
  requestAnimationFrame(frame);
}

const shot = params.get('shot');
if (params.get('selftest') === '1') {
  runSelftest();
} else if (shot) {
  runShot(shot);
} else {
  runGame();
}
