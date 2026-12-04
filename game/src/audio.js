// All sound is synthesized with WebAudio: short oscillator tones with
// exponential decay, plus filtered noise for impacts. No audio files, and
// nothing unlocks the context until the first user gesture (shot mode never
// unlocks it, so headless screenshots stay silent).

export function createAudio() {
  let ctx = null;
  let master = null;
  let padNodes = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone({ freq = 440, to = null, dur = 0.15, type = 'sine', gain = 0.2, when = 0 }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise({ dur = 0.2, gain = 0.25, freq = 1200, q = 0.8 }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t0);
  }

  function startPad() {
    if (!ctx || padNodes || muted) return;
    const freqs = [55, 82.5, 110.3];
    const gains = freqs.map(() => {
      const g = ctx.createGain();
      g.gain.value = 0.05;
      g.connect(master);
      return g;
    });
    const oscs = freqs.map((f, i) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.detune.value = (i - 1) * 4;
      o.connect(gains[i]);
      o.start();
      return o;
    });
    padNodes = { oscs, gains };
  }

  return {
    unlock() {
      if (ensure()) {
        if (ctx.state === 'suspended') void ctx.resume();
        startPad();
      }
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.35;
      return muted;
    },
    isMuted() {
      return muted;
    },
    laser() {
      tone({ freq: 880, to: 220, dur: 0.12, type: 'square', gain: 0.12 });
    },
    pirateLaser() {
      tone({ freq: 320, to: 140, dur: 0.16, type: 'sawtooth', gain: 0.08 });
    },
    hit() {
      noise({ dur: 0.18, gain: 0.3, freq: 900 });
      tone({ freq: 140, to: 60, dur: 0.2, type: 'triangle', gain: 0.25 });
    },
    explosion() {
      noise({ dur: 0.5, gain: 0.4, freq: 500, q: 0.5 });
      tone({ freq: 90, to: 30, dur: 0.45, type: 'sine', gain: 0.35 });
    },
    pickup() {
      tone({ freq: 660, dur: 0.09, type: 'sine', gain: 0.15 });
      tone({ freq: 990, dur: 0.12, type: 'sine', gain: 0.15, when: 0.07 });
    },
    scanTick() {
      tone({ freq: 1200, dur: 0.05, type: 'sine', gain: 0.06 });
    },
    scanDone() {
      tone({ freq: 523, dur: 0.12, type: 'sine', gain: 0.18 });
      tone({ freq: 784, dur: 0.18, type: 'sine', gain: 0.18, when: 0.1 });
      tone({ freq: 1046, dur: 0.24, type: 'sine', gain: 0.15, when: 0.2 });
    },
    dock() {
      tone({ freq: 392, dur: 0.12, type: 'triangle', gain: 0.18 });
      tone({ freq: 587, dur: 0.2, type: 'triangle', gain: 0.18, when: 0.1 });
    },
    buy() {
      tone({ freq: 880, dur: 0.08, type: 'square', gain: 0.1 });
      tone({ freq: 1174, dur: 0.14, type: 'square', gain: 0.1, when: 0.07 });
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, dur: 0.3, type: 'sine', gain: 0.18, when: i * 0.14 }));
    },
  };
}
