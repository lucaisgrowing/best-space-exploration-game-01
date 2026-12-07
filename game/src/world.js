// The simulation: pure state + step. No browser APIs, no clocks, no
// Math.random — the whole game is a deterministic function of its seed, so
// the autopilot can stage the exact same frame every time.

import { ASTEROID, ECONOMY, FIELD, PICKUP, PIRATE, SCAN, SHIP, VIEW } from './config.js';
import { LOG_TEMPLATES, PLANETS, SITES, STATION } from './data.js';
import { int, range } from './random.js';

// Bitmask step() returns so the shell knows what to announce and play.
export const EVENT = {
  HIT: 1, // the ship took damage
  PICKUP: 2, // a resource pickup was collected
  SCAN: 4, // a planet or site finished scanning
  OVER: 8, // the run ended in a loss
  WIN: 16, // the survey is complete
  DOCK: 32, // docked or undocked
  PIRATE_DOWN: 64, // a pirate drone was destroyed
  SHOT: 128, // the player fired the blaster
};

const TAU = Math.PI * 2;
const MAX_PARTICLES = 320;
const MAX_LOG = 40;

function d2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(rnd) {
  // --- fixed scenery, seeded once ---------------------------------------
  const stars = [];
  const layerFactor = [0.22, 0.45, 0.75];
  // 960 stars over the field: at any camera position ~60 are visible, so
  // the void reads as deep space instead of an empty black sheet. A few
  // warm gold and cyan stars keep the field from looking monochrome.
  const starColors = ['#aebfe0', '#aebfe0', '#aebfe0', '#e8f1ff', '#e8f1ff', '#fcd34d', '#67e8f9', '#fca5a5'];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < 320; i++) {
      stars.push({
        x: rnd() * FIELD.width,
        y: rnd() * FIELD.height,
        r: 0.6 + rnd() * 1.8,
        tw: rnd() * TAU,
        layer,
        factor: layerFactor[layer],
        color: starColors[Math.floor(rnd() * starColors.length)],
      });
    }
  }
  const nebulae = [];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: 400 + rnd() * (FIELD.width - 800),
      y: 300 + rnd() * (FIELD.height - 600),
      r: 600 + rnd() * 500,
      color: i % 4,
    });
  }

  // --- mutable state ------------------------------------------------------
  const s = {
    ship: { x: 0, y: 0, vx: 0, vy: 0, angle: -Math.PI / 2, hull: SHIP.hull, fuel: SHIP.fuel, invulnerable: 0, fireCooldown: 0, thrusting: false },
    camera: { x: FIELD.width / 2, y: FIELD.height / 2 },
    resources: { credits: 60, he3: 0, ti: 0, xeno: 0, data: 0 },
    upgrades: { tank: false, scanner: false, shield: false },
    station: { ...STATION },
    planets: PLANETS.map((p) => ({ ...p, yield: { ...p.yield }, scanned: false, progress: 0, craters: makeCraters(rnd, p.radius) })),
    sites: SITES.map((t) => ({ ...t, yield: { ...t.yield }, scanned: false, progress: 0 })),
    asteroids: [],
    pirates: [],
    pickups: [],
    bullets: [],
    particles: [],
    log: [],
    stars,
    nebulae,
    elapsed: 0,
    kills: 0,
    scannedPlanets: 0,
    scannedSites: 0,
    docked: false,
    won: false,
    lost: false,
    loseReason: '',
    surveySeconds: 0,
    message: '',
    messageTimer: 0,
    scanTarget: null,
    nearStation: false,
    lastHitSource: '',
  };

  function makeCraters(r, radius) {
    const out = [];
    const n = int(r, 6, 9);
    for (let i = 0; i < n; i++) {
      out.push({
        a: r() * TAU,
        d: r() * radius * 0.72,
        r: radius * (0.07 + r() * 0.13),
      });
    }
    return out;
  }

  function scatter(minStationDist) {
    // A random point in the field, kept away from Meridian Station.
    for (let tries = 0; tries < 40; tries++) {
      const x = 120 + rnd() * (FIELD.width - 240);
      const y = 120 + rnd() * (FIELD.height - 240);
      if (d2(x, y, STATION.x, STATION.y) > minStationDist * minStationDist) return { x, y };
    }
    return { x: FIELD.width / 2, y: 200 };
  }

  function addLog(text) {
    s.log.push({ t: s.elapsed, text });
    if (s.log.length > MAX_LOG) s.log.splice(0, s.log.length - MAX_LOG);
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = rnd() * TAU;
      const v = speed * (0.3 + rnd() * 0.7);
      s.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.4 + rnd() * 0.5,
        maxLife: 0.9,
        color,
        size: 1.5 + rnd() * 2.5,
      });
    }
    if (s.particles.length > MAX_PARTICLES) {
      s.particles.splice(0, s.particles.length - MAX_PARTICLES);
    }
  }

  function reset() {
    s.ship.x = STATION.x;
    s.ship.y = STATION.y + 90;
    s.ship.vx = 0;
    s.ship.vy = 0;
    s.ship.angle = -Math.PI / 2;
    s.ship.hull = SHIP.hull;
    s.ship.fuel = SHIP.fuel;
    s.ship.invulnerable = 0;
    s.ship.fireCooldown = 0;
    s.ship.thrusting = false;
    s.camera.x = s.ship.x;
    s.camera.y = s.ship.y;
    s.resources = { credits: 60, he3: 0, ti: 0, xeno: 0, data: 0 };
    s.upgrades = { tank: false, scanner: false, shield: false };
    s.planets.forEach((p) => { p.scanned = false; p.progress = 0; });
    s.sites.forEach((t) => { t.scanned = false; t.progress = 0; });
    s.asteroids = [];
    for (let i = 0; i < ASTEROID.count; i++) {
      const p = scatter(300);
      const radius = range(rnd, ASTEROID.minRadius, ASTEROID.maxRadius);
      const a = rnd() * TAU;
      const sp = range(rnd, ASTEROID.minSpeed, ASTEROID.maxSpeed);
      const verts = [];
      for (let v = 0; v < 9; v++) {
        verts.push({ a: (v / 9) * TAU + range(rnd, -0.2, 0.2), r: 0.72 + rnd() * 0.42 });
      }
      s.asteroids.push({
        x: p.x, y: p.y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        radius, rot: rnd() * TAU, spin: range(rnd, -0.4, 0.4), verts,
      });
    }
    s.pirates = [];
    for (let i = 0; i < PIRATE.count; i++) {
      const p = scatter(1000);
      s.pirates.push({
        x: p.x, y: p.y, vx: 0, vy: 0,
        hull: PIRATE.hull, fireCooldown: 1 + rnd() * 1.5,
        alive: true, angle: rnd() * TAU, wobble: rnd() * TAU,
      });
    }
    s.pickups = [];
    for (let i = 0; i < PICKUP.count; i++) {
      const p = scatter(220);
      s.pickups.push({
        x: p.x, y: p.y,
        kind: PICKUP.kinds[i % PICKUP.kinds.length],
        taken: false, bob: rnd() * TAU,
      });
    }
    s.bullets = [];
    s.particles = [];
    s.log = [];
    s.elapsed = 0;
    s.kills = 0;
    s.scannedPlanets = 0;
    s.scannedSites = 0;
    s.docked = false;
    s.won = false;
    s.lost = false;
    s.loseReason = '';
    s.surveySeconds = 0;
    s.message = '';
    s.messageTimer = 0;
    s.scanTarget = null;
    s.nearStation = false;
    s.lastHitSource = '';
    addLog(LOG_TEMPLATES.launch());
  }

  // --- helpers the shell and the renderer use ---------------------------
  function maxFuel() {
    return SHIP.fuel + (s.upgrades.tank ? 60 : 0);
  }

  function scanRate() {
    return s.upgrades.scanner ? 1.4 : 1;
  }

  function nearestScannable() {
    let best = null;
    let bestD = Infinity;
    const consider = (t) => {
      if (t.scanned) return;
      const surf = Math.sqrt(d2(s.ship.x, s.ship.y, t.x, t.y)) - t.radius;
      if (surf <= SHIP.scanRange && surf < bestD) {
        bestD = surf;
        best = t;
      }
    };
    s.planets.forEach(consider);
    s.sites.forEach(consider);
    return best;
  }

  function setMessage(text, seconds) {
    s.message = text;
    s.messageTimer = seconds;
  }

  function damageShip(amount, source) {
    if (s.ship.invulnerable > 0 || s.won || s.lost) return 0;
    const final = s.upgrades.shield ? amount * 0.6 : amount;
    s.ship.hull -= final;
    s.ship.invulnerable = SHIP.invulnerable;
    s.lastHitSource = source;
    addLog(LOG_TEMPLATES.hit());
    burst(s.ship.x, s.ship.y, '#f87171', 14, 160);
    if (s.ship.hull <= 0) {
      s.ship.hull = 0;
      s.lost = true;
      s.loseReason = source === 'pirate' ? 'Pirate fire tore the Kestrel apart.' : 'An asteroid shattered the hull.';
      s.surveySeconds = s.elapsed;
      addLog(LOG_TEMPLATES.lose(s.loseReason));
    }
    return EVENT.HIT;
  }

  // --- the shop (only while docked) --------------------------------------
  function refuel() {
    if (!s.docked) return 'Dock at Meridian Station first.';
    const need = Math.ceil(maxFuel() - s.ship.fuel);
    if (need <= 0) return 'Tanks already full.';
    const cost = need * ECONOMY.refuel;
    if (s.resources.credits < cost) return `Need ${cost} CR to refuel — not enough credits.`;
    s.resources.credits -= cost;
    s.ship.fuel = maxFuel();
    return `Refuelled ${need} units for ${cost} CR.`;
  }

  function repair() {
    if (!s.docked) return 'Dock at Meridian Station first.';
    const need = Math.ceil(SHIP.hull - s.ship.hull);
    if (need <= 0) return 'Hull already at full integrity.';
    const cost = need * ECONOMY.repair;
    if (s.resources.credits < cost) return `Need ${cost} CR for repairs — not enough credits.`;
    s.resources.credits -= cost;
    s.ship.hull = SHIP.hull;
    return `Hull restored for ${cost} CR.`;
  }

  function sellData() {
    if (!s.docked) return 'Dock at Meridian Station first.';
    if (s.resources.data <= 0) return 'No survey data to sell yet.';
    const earned = s.resources.data * ECONOMY.dataValue;
    s.resources.credits += earned;
    const sold = s.resources.data;
    s.resources.data = 0;
    return `Sold ${sold} survey data for ${earned} CR.`;
  }

  function buyUpgrade(id) {
    if (!s.docked) return 'Dock at Meridian Station first.';
    const up = ECONOMY.upgrades[id];
    if (!up) return 'No such upgrade.';
    if (s.upgrades[id]) return `${up.name} is already installed.`;
    if (s.resources.credits < up.cost) return `Need ${up.cost} CR for ${up.name}.`;
    s.resources.credits -= up.cost;
    s.upgrades[id] = true;
    if (id === 'tank') s.ship.fuel = maxFuel();
    addLog(LOG_TEMPLATES.upgrade(up.name));
    return `${up.name} installed — ${up.desc}.`;
  }

  // --- one fixed step ------------------------------------------------------
  function step(dt, ctl) {
    let events = 0;
    if (s.won || s.lost) return events;
    s.elapsed += dt;
    if (s.messageTimer > 0) {
      s.messageTimer -= dt;
      if (s.messageTimer <= 0) s.message = '';
    }
    if (s.ship.invulnerable > 0) s.ship.invulnerable -= dt;
    if (s.ship.fireCooldown > 0) s.ship.fireCooldown -= dt;

    const ship = s.ship;
    const near = Math.sqrt(d2(ship.x, ship.y, STATION.x, STATION.y)) <= STATION.radius + STATION.dockRange;
    s.nearStation = near;

    if (ctl.dockPressed && near) {
      s.docked = !s.docked;
      events |= EVENT.DOCK;
      if (s.docked) addLog(LOG_TEMPLATES.dock());
      else addLog(LOG_TEMPLATES.undock());
    }

    if (s.docked) {
      ship.vx = 0;
      ship.vy = 0;
      ship.x = STATION.x;
      ship.y = STATION.y + 90;
      s.scanTarget = null;
      updateCamera(dt);
      decayParticles(dt);
      return events;
    }

    // --- thrust and fuel ---------------------------------------------------
    const wantThrust = (ctl.ax !== 0 || ctl.ay !== 0) && ship.fuel > 0;
    ship.thrusting = wantThrust;
    if (wantThrust) {
      const len = Math.hypot(ctl.ax, ctl.ay) || 1;
      ship.vx += (ctl.ax / len) * SHIP.thrust * dt;
      ship.vy += (ctl.ay / len) * SHIP.thrust * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelDrain * dt);
      if (s.particles.length < MAX_PARTICLES && ((s.elapsed * 60) | 0) % 2 === 0) {
        const bx = ship.x - Math.cos(ship.angle) * 16;
        const by = ship.y - Math.sin(ship.angle) * 16;
        s.particles.push({ x: bx, y: by, vx: -Math.cos(ship.angle) * 90 + range(rnd, -20, 20), vy: -Math.sin(ship.angle) * 90 + range(rnd, -20, 20), life: 0.25, maxLife: 0.25, color: '#fb923c', size: 2 });
      }
    }
    ship.fuel = Math.min(maxFuel(), ship.fuel + SHIP.solarTrickle * dt);

    // Damping keeps velocity bounded and the ship feeling weighty.
    const retain = Math.pow(SHIP.damping, dt);
    ship.vx *= retain;
    ship.vy *= retain;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x = clamp(ship.x + ship.vx * dt, SHIP.radius, FIELD.width - SHIP.radius);
    ship.y = clamp(ship.y + ship.vy * dt, SHIP.radius, FIELD.height - SHIP.radius);
    if (ctl.aimX !== undefined && ctl.aimY !== undefined) {
      const dx = ctl.aimX - ship.x;
      const dy = ctl.aimY - ship.y;
      if (dx * dx + dy * dy > 400) ship.angle = Math.atan2(dy, dx);
    }

    // --- blaster ------------------------------------------------------------
    if (ctl.firing && ship.fireCooldown <= 0) {
      ship.fireCooldown = SHIP.fireCooldown;
      s.bullets.push({
        x: ship.x + Math.cos(ship.angle) * 18,
        y: ship.y + Math.sin(ship.angle) * 18,
        vx: Math.cos(ship.angle) * SHIP.bulletSpeed,
        vy: Math.sin(ship.angle) * SHIP.bulletSpeed,
        life: SHIP.bulletRange / SHIP.bulletSpeed,
        damage: SHIP.bulletDamage,
        hostile: false,
      });
      events |= EVENT.SHOT;
    }

    // --- scanning ------------------------------------------------------------
    const target = nearestScannable();
    s.scanTarget = target; // the renderer shows the prompt for this target
    if (ctl.scanning && target) {
      target.progress += (dt * scanRate()) / target.scanSeconds;
      if (target.progress >= 1) {
        target.progress = 1;
        target.scanned = true;
        const y = target.yield;
        s.resources.he3 += y.he3;
        s.resources.ti += y.ti;
        s.resources.xeno += y.xeno;
        s.resources.data += y.data;
        addLog(LOG_TEMPLATES.scan(target.name, target.blurb));
        burst(target.x, target.y, '#4ade80', 22, 200);
        events |= EVENT.SCAN;
        if (s.planets.includes(target)) s.scannedPlanets++;
        else s.scannedSites++;
        if (s.scannedPlanets >= 6) {
          s.won = true;
          s.surveySeconds = s.elapsed;
          addLog(LOG_TEMPLATES.win());
          events |= EVENT.WIN;
        }
      }
    }

    // --- asteroids ------------------------------------------------------------
    for (const a of s.asteroids) {
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      a.rot += a.spin * dt;
      if (a.x < a.radius) { a.x = a.radius; a.vx = Math.abs(a.vx); }
      if (a.x > FIELD.width - a.radius) { a.x = FIELD.width - a.radius; a.vx = -Math.abs(a.vx); }
      if (a.y < a.radius) { a.y = a.radius; a.vy = Math.abs(a.vy); }
      if (a.y > FIELD.height - a.radius) { a.y = FIELD.height - a.radius; a.vy = -Math.abs(a.vy); }
      const rr = a.radius + SHIP.radius;
      if (d2(ship.x, ship.y, a.x, a.y) < rr * rr) {
        const hit = damageShip(ASTEROID.damage, 'asteroid');
        events |= hit;
        // Knock the ship clear and bounce the rock away.
        const dx = ship.x - a.x;
        const dy = ship.y - a.y;
        const dl = Math.hypot(dx, dy) || 1;
        ship.vx += (dx / dl) * 260;
        ship.vy += (dy / dl) * 260;
        a.vx = -(dx / dl) * Math.abs(a.vx + 20);
        a.vy = -(dy / dl) * Math.abs(a.vy + 20);
        if (s.lost) events |= EVENT.OVER;
      }
    }
    if (s.lost) return events | EVENT.OVER;

    // --- pirates ---------------------------------------------------------------
    for (const p of s.pirates) {
      if (!p.alive) continue;
      p.wobble += dt * 2;
      const dx = ship.x - p.x;
      const dy = ship.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < PIRATE.aggroRange) {
        const wob = Math.sin(p.wobble) * 0.5;
        const nx = dx / dist;
        const ny = dy / dist;
        p.vx += (nx - ny * wob) * 520 * dt;
        p.vy += (ny + nx * wob) * 520 * dt;
        const ps = Math.hypot(p.vx, p.vy);
        if (ps > PIRATE.speed) {
          p.vx = (p.vx / ps) * PIRATE.speed;
          p.vy = (p.vy / ps) * PIRATE.speed;
        }
        p.angle = Math.atan2(dy, dx);
        if (p.fireCooldown > 0) p.fireCooldown -= dt;
        if (dist < PIRATE.fireRange && p.fireCooldown <= 0) {
          p.fireCooldown = PIRATE.fireCooldown;
          s.bullets.push({
            x: p.x + nx * 16, y: p.y + ny * 16,
            vx: nx * PIRATE.bulletSpeed, vy: ny * PIRATE.bulletSpeed,
            life: 700 / PIRATE.bulletSpeed,
            damage: PIRATE.bulletDamage,
            hostile: true,
          });
        }
      } else {
        p.vx *= Math.pow(0.5, dt);
        p.vy *= Math.pow(0.5, dt);
        if (p.fireCooldown > 0) p.fireCooldown -= dt;
      }
      p.x = clamp(p.x + p.vx * dt, PIRATE.radius, FIELD.width - PIRATE.radius);
      p.y = clamp(p.y + p.vy * dt, PIRATE.radius, FIELD.height - PIRATE.radius);
    }

    // --- bullets ---------------------------------------------------------------
    for (let i = s.bullets.length - 1; i >= 0; i--) {
      const b = s.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      let dead = b.life <= 0 || b.x < 0 || b.x > FIELD.width || b.y < 0 || b.y > FIELD.height;
      if (!dead && !b.hostile) {
        for (const p of s.pirates) {
          if (!p.alive) continue;
          const rr = PIRATE.radius + 4;
          if (d2(b.x, b.y, p.x, p.y) < rr * rr) {
            p.hull -= b.damage;
            burst(b.x, b.y, '#fbbf24', 8, 120);
            dead = true;
            if (p.hull <= 0) {
              p.alive = false;
              s.kills++;
              s.resources.credits += PIRATE.salvageCredits;
              addLog(LOG_TEMPLATES.pirate());
              burst(p.x, p.y, '#f87171', 26, 240);
              events |= EVENT.PIRATE_DOWN;
            }
            break;
          }
        }
        if (!dead) {
          for (const a of s.asteroids) {
            if (d2(b.x, b.y, a.x, a.y) < a.radius * a.radius) {
              burst(b.x, b.y, '#94a3b8', 5, 80);
              dead = true;
              break;
            }
          }
        }
      } else if (!dead && b.hostile) {
        const rr = SHIP.radius + 3;
        if (d2(b.x, b.y, ship.x, ship.y) < rr * rr) {
          const hit = damageShip(b.damage, 'pirate');
          events |= hit;
          dead = true;
          if (s.lost) events |= EVENT.OVER;
        }
      }
      if (dead) s.bullets.splice(i, 1);
    }
    if (s.lost) return events | EVENT.OVER;

    // --- pickups: drift toward the ship, then collect ---------------------------
    for (const pk of s.pickups) {
      if (pk.taken) continue;
      pk.bob += dt * 2;
      const dx = ship.x - pk.x;
      const dy = ship.y - pk.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < 160) {
        pk.x += (dx / dist) * 240 * dt;
        pk.y += (dy / dist) * 240 * dt;
      }
      if (dist < 30) {
        pk.taken = true;
        s.resources[pk.kind] += 2;
        addLog(LOG_TEMPLATES.pickup(pk.kind));
        burst(pk.x, pk.y, '#7dd3fc', 10, 120);
        events |= EVENT.PICKUP;
      }
    }

    updateCamera(dt);
    decayParticles(dt);
    return events;
  }

  function updateCamera(dt) {
    const f = 1 - Math.exp(-5 * dt);
    s.camera.x += (s.ship.x - s.camera.x) * f;
    s.camera.y += (s.ship.y - s.camera.y) * f;
    s.camera.x = clamp(s.camera.x, VIEW.width / 2, FIELD.width - VIEW.width / 2);
    s.camera.y = clamp(s.camera.y, VIEW.height / 2, FIELD.height - VIEW.height / 2);
  }

  function decayParticles(dt) {
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const p = s.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.4, dt);
      p.vy *= Math.pow(0.4, dt);
      if (p.life <= 0) s.particles.splice(i, 1);
    }
  }

  reset();

  return {
    state: s,
    reset,
    step,
    refuel,
    repair,
    sellData,
    buyUpgrade,
    nearestScannable,
    maxFuel,
    scanRate,
    setMessage,
  };
}
