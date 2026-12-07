// The design notes for ASTRAEUS, kept as a module so the dossier
// carries the pitch alongside the code. Not imported at runtime.

export const DESIGN_NOTES = `ASTRAEUS — Deep Sector Survey: design notes

A complete top-down 2D space-exploration game in vanilla JavaScript and
canvas. No libraries, no image or audio assets, no network requests: every
pixel is procedural (gradients, polygons, arcs), every sound is WebAudio.

THE FANTASY
You are the pilot of the survey vessel Kestrel, working out of Meridian
Station in the Kepler Verge. Six uncharted worlds need a full survey, and
the sector is not empty: pirate drones hunt the shipping lanes, rocks drift
across every route, and three anomalies — a derelict colony ship, a beacon
repeating primes, a humming crystal field — are worth a detour for the data
they hold.

THE LOOP
Fly (WASD / arrows, mouse aims the blaster) -> hold SPACE near a world to
scan it -> collect the helium-3, titanium and xenocrystal it yields -> dodge
rocks and outgun the four pirate drones -> dock at Meridian Station (E) to
refuel, repair, sell survey data and buy upgrades -> scan all six worlds to
win. A run takes about a minute once you know the sector; the clock is the
score, and your best survey time persists.

SYSTEMS
- Surveying. Six planets with distinct identities (ocean, desert, gas
  giant with a ring, ice, lava, jungle), each with its own scan time,
  yield and one evocative line in the discovery log. Three bonus anomalies
  pay extra data but are not needed to win.
- Combat. Four pirate drones with hull, aggro range and return fire;
  destroying one pays 25 CR salvage. The blaster leads its target.
- Economy. Credits buy fuel (1 CR/unit), hull repair (2 CR/point) and
  three station upgrades: Extended Tanks (+60 max fuel), Rapid Scanner
  (scans 40% faster), Ablative Shield (hull damage -40%). Survey data
  sells at 40 CR a unit — data is the real money-maker.
- Hazards. 46 drifting asteroids with real collision and knockback,
  fuel that drains under thrust (solar panels trickle it back), and a hull
  that does not forgive a second hit in quick succession.
- Presentation. A 4800x3600 sector with parallax starfields, nebulae,
  a live survey manifest, a discovery log that narrates the run, and a
  minimap with a viewport rectangle. Title, pause, dock/shop, win and
  loss screens are all in-game.

DETERMINISM
The whole simulation is a pure function of its seed (mulberry32, seed 1):
fixed-step 1/60 s updates, no Math.random, no clocks. The same seed
stages the same frame every time, which is how the four screenshots in
this entry were produced — and why a run can be replayed exactly.
`;
