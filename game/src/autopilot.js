// Autopilot: flies the ship like a careful pilot — toward a goal, around
// rocks, scanning when close, shooting pirates that get near. Used to stage
// the screenshots and the self-test; the real game never calls it.

import { ASTEROID, PIRATE, SHIP } from './config.js';

// Goal: { x, y, arrive, scan } — arrive is how close is close enough,
// scan is a planet/site to hold still and survey (or null).
export function autopilotCtl(state, goal) {
  const ship = state.ship;
  const dx = goal.x - ship.x;
  const dy = goal.y - ship.y;
  const dist = Math.hypot(dx, dy) || 1;

  // Desired velocity: fast when far, gentle when nearly there, zero inside
  // the arrival radius.
  const wantSpeed = dist <= (goal.arrive ?? 60)
    ? 0
    : Math.min(360, Math.max(70, dist * 0.9));
  let wx = (dx / dist) * wantSpeed;
  let wy = (dy / dist) * wantSpeed;

  // Steer around nearby rocks: push away from each one inside radius + 130.
  for (const a of state.asteroids) {
    const ax = ship.x - a.x;
    const ay = ship.y - a.y;
    const ad = Math.hypot(ax, ay) || 1;
    const clearance = a.radius + 130;
    if (ad < clearance) {
      const push = 320 * (1 - ad / clearance);
      wx += (ax / ad) * push;
      wy += (ay / ad) * push;
    }
  }

  // Thrust is the velocity error, scaled to the ship's acceleration.
  let ax = (wx - ship.vx) / SHIP.thrust;
  let ay = (wy - ship.vy) / SHIP.thrust;
  ax = Math.max(-1, Math.min(1, ax));
  ay = Math.max(-1, Math.min(1, ay));
  if (Math.abs(ax) < 0.05) ax = 0;
  if (Math.abs(ay) < 0.05) ay = 0;

  // Scan when the goal site's surface is close.
  let scanning = false;
  let scanTarget = null;
  if (goal.scan) {
    const sd = Math.hypot(goal.scan.x - ship.x, goal.scan.y - ship.y) - goal.scan.radius;
    if (sd < 170) {
      scanning = true;
      scanTarget = goal.scan;
    }
  }

  // Shoot the nearest live pirate inside 540, leading it by its velocity.
  let firing = false;
  let aimX = ship.x + Math.cos(ship.angle) * 100;
  let aimY = ship.y + Math.sin(ship.angle) * 100;
  let nearest = null;
  let nearestD = 540;
  for (const p of state.pirates) {
    if (!p.alive) continue;
    const d = Math.hypot(p.x - ship.x, p.y - ship.y);
    if (d < nearestD) {
      nearestD = d;
      nearest = p;
    }
  }
  if (nearest) {
    const lead = nearestD / SHIP.bulletSpeed;
    aimX = nearest.x + nearest.vx * lead;
    aimY = nearest.y + nearest.vy * lead;
    firing = true;
  }

  return { ax, ay, firing, aimX, aimY, scanning, dockPressed: false, scanTarget };
}

// A control that does nothing — the ship drifts where the last thrust left it.
export function idleCtl() {
  return { ax: 0, ay: 0, firing: false, aimX: 0, aimY: 0, scanning: false, dockPressed: false };
}
