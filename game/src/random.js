// Deterministic randomness: mulberry32. The whole game is a pure function of
// the seed, so a screenshot staged from seed 1 looks the same every run.

export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Uniform float in [min, max).
export function range(rnd, min, max) {
  return min + rnd() * (max - min);
}

// One element of an array, uniformly.
export function pick(rnd, arr) {
  return arr[Math.floor(rnd() * arr.length)];
}

// Integer in [min, max] inclusive.
export function int(rnd, min, max) {
  return min + Math.floor(rnd() * (max - min + 1));
}
