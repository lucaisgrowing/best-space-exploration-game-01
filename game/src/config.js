// ASTRAEUS — Deep Sector Survey. Tuning numbers and palette.
// Every value here is a design decision: change one and the whole game
// re-balances around it, so keep this file the single source of truth.

export const FIELD = { width: 4800, height: 3600 };
export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;

// The survey vessel Kestrel.
export const SHIP = {
  radius: 14,
  thrust: 620, // acceleration while a thrust key is held
  maxSpeed: 420,
  damping: 0.55, // fraction of velocity kept after one second of no thrust
  hull: 100,
  fuel: 100,
  fuelDrain: 2.6, // per second while thrusting
  solarTrickle: 0.9, // per second, always on (the panels never sleep)
  scanRange: 190, // how close a site must be to start scanning it
  fireCooldown: 0.16,
  bulletSpeed: 780,
  bulletDamage: 10,
  bulletRange: 620,
  invulnerable: 1.2, // seconds of grace after taking a hit
};

// Surveying: hold still near a site and let the ring close.
export const SCAN = {
  baseSeconds: 3.2, // per site; the Rapid Scanner upgrade divides by 1.4
  ringRadius: 54,
};

// Pirate drones: they want your cargo and your hull.
export const PIRATE = {
  count: 4,
  radius: 13,
  hull: 20,
  speed: 250,
  aggroRange: 640, // they start hunting inside this
  fireRange: 460,
  fireCooldown: 2.1,
  bulletSpeed: 420,
  bulletDamage: 8,
  salvageCredits: 25, // what a kill is worth
};

// The field itself: drifting rock and loose cargo.
export const ASTEROID = { count: 46, minRadius: 12, maxRadius: 42, minSpeed: 8, maxSpeed: 34, damage: 9 };
export const PICKUP = { count: 14, radius: 10, kinds: ['he3', 'ti', 'xeno'] };

// Meridian Station's price list. Data is the real money-maker.
export const ECONOMY = {
  dataValue: 40, // credits per unit of survey data sold
  refuel: 1, // credits per unit of fuel
  repair: 2, // credits per point of hull
  upgrades: {
    tank: { name: 'Extended Tanks', cost: 120, desc: '+60 max fuel' },
    scanner: { name: 'Rapid Scanner', cost: 150, desc: 'Scans 40% faster' },
    shield: { name: 'Ablative Shield', cost: 180, desc: 'Hull damage −40%' },
  },
};

// The look: deep indigo space, cold cyan UI, warm gold for anything valuable.
export const PALETTE = {
  spaceTop: '#05070f',
  spaceBottom: '#0a1024',
  nebula: ['#7c3aed', '#db2777', '#0891b2', '#4f46e5'],
  panel: 'rgba(8, 14, 28, 0.78)',
  panelBorder: 'rgba(125, 211, 252, 0.35)',
  text: '#e8f1ff',
  muted: '#8fa3c0',
  accent: '#7dd3fc',
  gold: '#fbbf24',
  green: '#4ade80',
  red: '#f87171',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const BEST_KEY = 'astraeus.best.seconds';
