// Shot staging: fly the real game with the autopilot, on a seeded world,
// until a scene is ready — then the renderer paints it. Same seed, same
// frame, every time. No cheats: every step goes through world.step.

import { STEP } from './config.js';
import { autopilotCtl, idleCtl } from './autopilot.js';

export const SCREEN = { TITLE: 0, PLAY: 1, PAUSED: 2, DOCKED: 3, OVER: 4, WIN: 5 };

function stepFor(world, ctl, seconds) {
  const n = Math.ceil(seconds / STEP);
  for (let i = 0; i < n; i++) world.step(STEP, ctl);
}

// Fly toward a point until close, or the time budget runs out.
function flyTo(world, x, y, arrive, seconds) {
  const state = world.state;
  const budget = Math.ceil(seconds / STEP);
  for (let i = 0; i < budget; i++) {
    const ctl = autopilotCtl(state, { x, y, arrive, scan: null });
    world.step(STEP, ctl);
    if (Math.hypot(state.ship.x - x, state.ship.y - y) <= arrive) break;
    if (state.won || state.lost) break;
  }
}

// Fly to a site and scan it until done (or the budget runs out).
// Hold outside the body: arrive is measured from the surface, not the centre.
function flyToScan(world, target, maxSeconds) {
  const state = world.state;
  const budget = Math.ceil(maxSeconds / STEP);
  for (let i = 0; i < budget; i++) {
    const ctl = autopilotCtl(state, { x: target.x, y: target.y, arrive: target.radius + 130, scan: target });
    world.step(STEP, ctl);
    if (target.scanned || state.won || state.lost) break;
  }
}

function findPlanet(world, id) {
  return world.state.planets.find((p) => p.id === id);
}

function findSite(world, id) {
  return world.state.sites.find((t) => t.id === id);
}

// Stage one named shot. Returns { screen, best } for the renderer.
export function stageShot(name, world) {
  const state = world.state;
  world.reset();

  if (name === 'title') {
    // Let the world breathe for five seconds, then show the title over it.
    stepFor(world, idleCtl(), 5);
    return { screen: SCREEN.TITLE, best: 0 };
  }

  if (name === 'explore') {
    // Survey Verdant, then hold near the ringed giant Halcyon, framed so
    // the planet sits centre-right instead of half out of the bottom edge.
    flyToScan(world, findPlanet(world, 'verdant'), 40);
    const h = findPlanet(world, 'halcyon');
    flyTo(world, h.x - 240, h.y - 60, 60, 14);
    return { screen: SCREEN.PLAY, best: 0 };
  }

  if (name === 'scan') {
    // Survey Verdant, then stop mid-scan of The Signal at ~60%.
    flyToScan(world, findPlanet(world, 'verdant'), 40);
    const sig = findSite(world, 'signal');
    const budget = Math.ceil(120 / STEP);
    for (let i = 0; i < budget; i++) {
      const ctl = autopilotCtl(state, { x: sig.x, y: sig.y, arrive: sig.radius + 130, scan: sig });
      world.step(STEP, ctl);
      if (sig.progress >= 0.6 || sig.scanned || state.won || state.lost) break;
    }
    return { screen: SCREEN.PLAY, best: 0 };
  }

  if (name === 'complete') {
    // Sweep the three anomaly sites first (they don't trigger the win, so
    // they have to come before the last planet), then the greedy planet
    // tour. Dock for fuel and repairs whenever the ship is running low.
    // The win screen then reads 6/6 planets, 3/3 anomalies, pirates down.
    const dockIfLow = () => {
      if ((state.ship.fuel < 25 || state.ship.hull < 40) && !state.docked) {
        flyTo(world, state.station.x, state.station.y + 90, 80, 60);
        const ctl = { ax: 0, ay: 0, firing: false, aimX: 0, aimY: 0, scanning: false, dockPressed: true };
        world.step(STEP, ctl);
        if (state.docked) {
          world.refuel();
          world.repair();
          world.sellData();
          world.step(STEP, { ...ctl, dockPressed: true });
        }
      }
    };
    for (const site of state.sites) {
      if (state.won || state.lost) break;
      dockIfLow();
      if (!site.scanned) flyToScan(world, site, 120);
    }
    // Hunt the pirate drones before the last planet falls: fly at each
    // living one and let the autopilot's guns do the work, with a
    // per-pirate time cap so a wily drone can't stall the staging run.
    for (const pirate of state.pirates) {
      if (state.won || state.lost) break;
      dockIfLow();
      const cap = Math.ceil(40 / STEP);
      for (let i = 0; i < cap; i++) {
        if (state.won || state.lost || !pirate.alive) break;
        dockIfLow();
        const ctl = autopilotCtl(state, { x: pirate.x, y: pirate.y, arrive: 200, scan: null });
        world.step(STEP, ctl);
      }
    }
    const deadline = Math.ceil(600 / STEP);
    for (let i = 0; i < deadline; i++) {
      if (state.won || state.lost) break;
      dockIfLow();
      const next = state.planets
        .filter((p) => !p.scanned)
        .sort((a, b) => Math.hypot(a.x - state.ship.x, a.y - state.ship.y) - Math.hypot(b.x - state.ship.x, b.y - state.ship.y))[0];
      if (!next) break;
      const ctl = autopilotCtl(state, { x: next.x, y: next.y, arrive: next.radius + 130, scan: next });
      world.step(STEP, ctl);
    }
    if (state.won) return { screen: SCREEN.WIN, best: Math.round(state.surveySeconds) };
    if (state.lost) return { screen: SCREEN.OVER, best: 0 };
    return { screen: SCREEN.PLAY, best: 0 };
  }

  if (name === 'dock') {
    // Test scene only (not a submitted shot): fly in, dock, shop, leave.
    flyTo(world, state.station.x, state.station.y + 90, 80, 60);
    world.step(STEP, { ax: 0, ay: 0, firing: false, aimX: 0, aimY: 0, scanning: false, dockPressed: true });
    if (state.docked) {
      const m1 = world.refuel();
      const m2 = world.repair();
      const m3 = world.sellData();
      const m4 = world.buyUpgrade('scanner');
      const msg = [m1, m2, m3, m4].find((m) => m.includes('installed') || m.includes('Refuelled') || m.includes('Sold')) ?? m1;
      world.setMessage(msg, 4);
    }
    return { screen: SCREEN.DOCKED, best: 0 };
  }

  return { screen: SCREEN.PLAY, best: 0 };
}
