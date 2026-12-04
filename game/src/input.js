// Keyboard + mouse, reduced to a small control object the world steps with.
// The game reads axes() and scanning()/firing() every frame; one-shot actions
// (confirm, pause, dock, shop keys) are consumed by takeActions().

export const ACTION = {
  CONFIRM: 1,
  PAUSE: 2,
  DOCK: 4,
  MUTE: 8,
  SHOP1: 16,
  SHOP2: 32,
  SHOP3: 64,
  SHOP4: 128,
  SHOP5: 256,
  SHOP6: 512,
};

const KEY_ACTIONS = {
  Space: ACTION.CONFIRM,
  Enter: ACTION.CONFIRM,
  KeyP: ACTION.PAUSE,
  Escape: ACTION.PAUSE,
  KeyE: ACTION.DOCK,
  KeyM: ACTION.MUTE,
  Digit1: ACTION.SHOP1,
  Digit2: ACTION.SHOP2,
  Digit3: ACTION.SHOP3,
  Digit4: ACTION.SHOP4,
  Digit5: ACTION.SHOP5,
  Digit6: ACTION.SHOP6,
};

const THRUST_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const held = new Set();
  const queued = [];
  const mouse = { x: 0, y: 0, down: false, moved: false };

  function onKeyDown(e) {
    if (THRUST_KEYS[e.code] || KEY_ACTIONS[e.code]) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    const act = KEY_ACTIONS[e.code];
    if (act !== undefined) queued.push(act);
  }

  function onKeyUp(e) {
    held.delete(e.code);
  }

  function onBlur() {
    held.clear();
    mouse.down = false;
  }

  function onPointerMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    mouse.moved = true;
  }

  function onPointerDown(e) {
    onPointerMove(e);
    mouse.down = true;
    queued.push(ACTION.CONFIRM);
  }

  function onPointerUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  return {
    // Normalised thrust vector from the held movement keys.
    axes() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const t = THRUST_KEYS[code];
        if (t) {
          x += t[0];
          y += t[1];
        }
      }
      if (x !== 0 && y !== 0) {
        const inv = 1 / Math.hypot(x, y);
        x *= inv;
        y *= inv;
      }
      return { x, y };
    },
    scanning() {
      return held.has('Space');
    },
    firing() {
      return mouse.down;
    },
    mouse() {
      return { x: mouse.x, y: mouse.y, moved: mouse.moved };
    },
    // One-shot actions since the last call, as a bitmask.
    takeActions() {
      let bits = 0;
      while (queued.length > 0) bits |= queued.shift();
      return bits;
    },
  };
}
