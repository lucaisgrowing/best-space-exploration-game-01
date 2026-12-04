// Fixed content of the Kepler Verge: the station, six survey planets and
// three bonus anomalies. Positions are hand-placed so no two targets crowd
// each other and the station sits near the middle of the map.

export const STATION = {
  name: 'Meridian Station',
  x: 2400,
  y: 1800,
  radius: 64,
  dockRange: 150, // dock when the ship is within radius + this
};

// Each planet: id, display name, kind, position, size, colours, scan time,
// whether it wears a ring, one evocative line for the log, and what a full
// scan yields (helium-3, titanium, xenocrystal, survey data).
export const PLANETS = [
  {
    id: 'aurelia', name: 'Aurelia Prime', kind: 'ocean',
    x: 1150, y: 950, radius: 96, scanSeconds: 3.2, ring: false,
    base: '#0e7490', light: '#22d3ee', dark: '#164e63', band: '#155e75',
    blurb: 'A world of shallow teal seas under a thin, bright sky.',
    yield: { he3: 6, ti: 2, xeno: 0, data: 2 },
  },
  {
    id: 'ferros', name: 'Ferros', kind: 'desert',
    x: 3650, y: 800, radius: 82, scanSeconds: 3.0, ring: false,
    base: '#b45309', light: '#f59e0b', dark: '#7c2d12', band: '#92400e',
    blurb: 'Rust dunes roll to the horizon, old riverbeds etched in dark stone.',
    yield: { he3: 1, ti: 7, xeno: 0, data: 2 },
  },
  {
    id: 'halcyon', name: 'Halcyon', kind: 'gas giant',
    x: 3900, y: 2650, radius: 132, scanSeconds: 3.6, ring: true,
    base: '#6d28d9', light: '#a78bfa', dark: '#3b0764', band: '#7e22ce',
    blurb: 'A violet giant wearing a thin bright ring, storms turning slowly below.',
    yield: { he3: 8, ti: 1, xeno: 1, data: 3 },
  },
  {
    id: 'glaciem', name: 'Glaciem', kind: 'ice',
    x: 900, y: 2700, radius: 88, scanSeconds: 3.4, ring: false,
    base: '#7dd3fc', light: '#e0f2fe', dark: '#0c4a6e', band: '#bae6fd',
    blurb: 'Pale blue ice plains, cracked in long straight lines like cut glass.',
    yield: { he3: 2, ti: 3, xeno: 2, data: 2 },
  },
  {
    id: 'pyra', name: 'Pyra', kind: 'lava',
    x: 2350, y: 420, radius: 74, scanSeconds: 3.0, ring: false,
    base: '#dc2626', light: '#fca5a5', dark: '#450a0a', band: '#f97316',
    blurb: 'Lava rivers glow between black basalt ridges; the night side burns.',
    yield: { he3: 0, ti: 4, xeno: 5, data: 3 },
  },
  {
    id: 'verdant', name: 'Verdant', kind: 'jungle',
    x: 3300, y: 1750, radius: 90, scanSeconds: 3.4, ring: false,
    base: '#15803d', light: '#86efac', dark: '#052e16', band: '#22c55e',
    blurb: 'One unbroken green canopy, rivers of light threading through it.',
    yield: { he3: 2, ti: 2, xeno: 3, data: 3 },
  },
];

// Bonus anomalies: worth scanning for the extra data, not needed to win.
export const SITES = [
  {
    id: 'ark', name: 'Derelict Ark', kind: 'derelict',
    x: 1750, y: 2250, radius: 40, scanSeconds: 2.6,
    blurb: 'A dead colony ship, its running lights still blinking on a slow loop.',
    yield: { he3: 0, ti: 3, xeno: 1, data: 3 },
  },
  {
    id: 'signal', name: 'The Signal', kind: 'signal',
    x: 2900, y: 3050, radius: 36, scanSeconds: 2.6,
    blurb: 'A beacon repeating a prime-number pattern. No one answers it.',
    yield: { he3: 1, ti: 0, xeno: 2, data: 4 },
  },
  {
    id: 'crystals', name: 'Crystal Field', kind: 'crystals',
    x: 700, y: 1650, radius: 44, scanSeconds: 2.6,
    blurb: 'A field of cyan crystals, each one humming at a different pitch.',
    yield: { he3: 0, ti: 1, xeno: 6, data: 2 },
  },
];

export const RESOURCE_LABELS = {
  credits: 'CR',
  he3: 'He-3',
  ti: 'Ti',
  xeno: 'Xeno',
  data: 'Data',
};

// Discovery-log phrasing. Every entry is stamped T+MM:SS by the world.
export const LOG_TEMPLATES = {
  launch: () => 'Kestrel away from Meridian. Six worlds to survey.',
  scan: (name, blurb) => `Surveyed ${name} — ${blurb}`,
  pickup: (kind) => {
    const label = { he3: 'Helium-3', ti: 'Titanium', xeno: 'Xenocrystal' }[kind] ?? kind;
    return `Recovered ${label} from the drift.`;
  },
  pirate: () => 'Pirate drone destroyed. Salvage secured.',
  dock: () => 'Docked at Meridian Station. Airlock open.',
  undock: () => 'Undocked. Back into the Verge.',
  upgrade: (name) => `Installed: ${name}.`,
  hit: () => 'Hull breach! Plating took a hit.',
  win: () => 'Survey complete. All six worlds logged.',
  lose: (reason) => `Kestrel lost — ${reason}`,
};
