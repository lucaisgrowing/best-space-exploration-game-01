// All drawing: the world, the HUD and the six screens. Canvas backing store
// is fixed at 1280×720; CSS scales it to the page. Everything is procedural
// — gradients, polygons and arcs — no image assets.

import { FIELD, FONT, PALETTE, SCAN, VIEW } from './config.js';
import { SCREEN } from './shots.js';

const TAU = Math.PI * 2;

function mod(n, m) {
  return ((n % m) + m) % m;
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, bg = 'rgba(255,255,255,0.12)') {
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2);
    ctx.fill();
  }
}

const KIND_COLORS = { he3: '#22d3ee', ti: '#fb923c', xeno: '#e879f9' };

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const ctx = canvas.getContext('2d');

  // Pre-rendered nebula sprites: one soft radial blob per tint.
  const nebulaSprites = PALETTE.nebula.map((color) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 0.3;
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    return c;
  });

  // --- world ---------------------------------------------------------------
  function drawStars(state, cam) {
    for (const st of state.stars) {
      let sx = mod(st.x - cam.x * st.factor, FIELD.width);
      let sy = mod(st.y - cam.y * st.factor, FIELD.height);
      if (sx > VIEW.width + 40) sx -= FIELD.width;
      if (sy > VIEW.height + 40) sy -= FIELD.height;
      if (sx < -40 || sx > VIEW.width + 40 || sy < -40 || sy > VIEW.height + 40) continue;
      const tw = 0.55 + 0.45 * Math.sin(state.elapsed * 1.7 + st.tw);
      ctx.globalAlpha = tw * (0.55 + st.layer * 0.2);
      ctx.fillStyle = st.color ?? (st.layer === 2 ? '#e8f1ff' : '#aebfe0');
      ctx.beginPath();
      ctx.arc(sx, sy, st.r, 0, TAU);
      ctx.fill();
      // The brightest stars get a cross sparkle so the field has points of
      // light the eye can anchor on, not just flat dots.
      if (st.r > 2.1) {
        ctx.globalAlpha = tw * 0.5;
        ctx.strokeStyle = st.color ?? '#e8f1ff';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx - st.r * 2.2, sy);
        ctx.lineTo(sx + st.r * 2.2, sy);
        ctx.moveTo(sx, sy - st.r * 2.2);
        ctx.lineTo(sx, sy + st.r * 2.2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawNebulae(state, cam) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const n of state.nebulae) {
      const sx = n.x - cam.x * 0.6;
      const sy = n.y - cam.y * 0.6;
      if (sx < -n.r || sx > VIEW.width + n.r || sy < -n.r || sy > VIEW.height + n.r) continue;
      ctx.drawImage(nebulaSprites[n.color], sx - n.r, sy - n.r, n.r * 2, n.r * 2);
    }
    ctx.restore();
  }

  function drawPlanet(state, p, hideLabels) {
    const x = p.x;
    const y = p.y;
    const r = p.radius;
    // Back half of the ring, behind the body.
    if (p.ring) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.35);
      ctx.strokeStyle = 'rgba(196, 181, 253, 0.55)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.65, r * 0.42, 0, Math.PI, TAU);
      ctx.stroke();
      ctx.restore();
    }
    // Body: light from the upper left.
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, p.light);
    g.addColorStop(0.45, p.base);
    g.addColorStop(1, p.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    // Atmosphere glow.
    ctx.save();
    ctx.strokeStyle = p.light;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, r + 2, 0, TAU);
    ctx.stroke();
    ctx.restore();
    // Bands and craters, clipped to the disc.
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = p.band;
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(x - r, y + i * r * 0.34 - r * 0.09, r * 2, r * 0.18);
    }
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = p.dark;
    for (const c of p.craters) {
      ctx.beginPath();
      ctx.arc(x + Math.cos(c.a) * c.d, y + Math.sin(c.a) * c.d, c.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    // Front half of the ring, in front of the body.
    if (p.ring) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.35);
      ctx.strokeStyle = 'rgba(221, 214, 254, 0.8)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.65, r * 0.42, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    }
    // Name label + scan state.
    if (!hideLabels) {
      ctx.font = `600 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = p.scanned ? PALETTE.green : PALETTE.text;
      ctx.fillText(p.scanned ? `✓ ${p.name}` : p.name, x, y - r - 10);
    }
    // Scan progress arc.
    if (p.progress > 0 && p.progress < 1) {
      ctx.strokeStyle = PALETTE.green;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, r + 8, -Math.PI / 2, -Math.PI / 2 + TAU * p.progress);
      ctx.stroke();
    }
  }

  function drawSite(state, t, hideLabels) {
    const x = t.x;
    const y = t.y;
    if (t.kind === 'derelict') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.5);
      ctx.fillStyle = '#64748b';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-34, -10);
      ctx.lineTo(10, -14);
      ctx.lineTo(34, 0);
      ctx.lineTo(10, 14);
      ctx.lineTo(-34, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(-22 + i * 14, -3, 6, 6);
      }
      ctx.restore();
    } else if (t.kind === 'signal') {
      const pulse = (state.elapsed % 2) / 2;
      for (let i = 0; i < 3; i++) {
        const rr = 14 + i * 14 + pulse * 14;
        ctx.strokeStyle = `rgba(74, 222, 128, ${0.7 - i * 0.2 - pulse * 0.3})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, rr, 0, TAU);
        ctx.stroke();
      }
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, TAU);
      ctx.fill();
    } else {
      // Crystal field: five cyan diamonds.
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU;
        const cx = x + Math.cos(a) * 22;
        const cy = y + Math.sin(a) * 16;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        ctx.fillStyle = i % 2 ? '#22d3ee' : '#67e8f9';
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(7, 0);
        ctx.lineTo(0, 12);
        ctx.lineTo(-7, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    if (!hideLabels) {
      ctx.font = `600 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = t.scanned ? PALETTE.green : '#a5f3fc';
      ctx.fillText(t.scanned ? `✓ ${t.name}` : t.name, x, y - t.radius - 12);
    }
    if (t.progress > 0 && t.progress < 1) {
      ctx.strokeStyle = PALETTE.green;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, t.radius + 8, -Math.PI / 2, -Math.PI / 2 + TAU * t.progress);
      ctx.stroke();
    }
  }

  function drawStation(state, hideLabels, screen) {
    const st = state.station;
    const x = st.x;
    const y = st.y;
    const rot = state.elapsed * 0.15;
    // Rotating ring with two bright arcs.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.5)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, st.radius, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, 0, st.radius, 0, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, st.radius, Math.PI, Math.PI + 0.9);
    ctx.stroke();
    ctx.restore();
    // Core + spokes.
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, TAU);
    ctx.fill();
    // Blinking beacon.
    if (Math.sin(state.elapsed * 3) > 0) {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(x + st.radius, y - st.radius * 0.7, 4, 0, TAU);
      ctx.fill();
    }
    if (!hideLabels) {
      ctx.font = `600 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(st.name, x, y - st.radius - 12);
    }
    // The dock prompt only makes sense while actually flying: on the title
    // screen it used to print over the ship parked at the station.
    if (state.nearStation && !state.docked && screen === SCREEN.PLAY) {
      ctx.font = `600 14px ${FONT}`;
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText('Press E to dock', x, y + st.radius + 26);
    }
  }

  function drawAsteroid(a) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rot);
    ctx.beginPath();
    a.verts.forEach((v, i) => {
      const px = Math.cos(v.a) * v.r * a.radius;
      const py = Math.sin(v.a) * v.r * a.radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    // Lit from the upper left so rocks read as solid bodies, not flat
    // grey cut-outs; two craters break the silhouette up.
    const g = ctx.createRadialGradient(-a.radius * 0.35, -a.radius * 0.35, a.radius * 0.1, 0, 0, a.radius * 1.15);
    g.addColorStop(0, '#7c8aa0');
    g.addColorStop(0.55, '#475569');
    g.addColorStop(1, '#1e293b');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#8fa3c0';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    const c1 = a.verts[2] ?? a.verts[0];
    const c2 = a.verts[6] ?? a.verts[0];
    ctx.beginPath();
    ctx.arc(Math.cos(c1.a) * c1.r * a.radius * 0.45, Math.sin(c1.a) * c1.r * a.radius * 0.45, a.radius * 0.2, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(Math.cos(c2.a) * c2.r * a.radius * 0.4, Math.sin(c2.a) * c2.r * a.radius * 0.4, a.radius * 0.14, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawPickup(pk) {
    if (pk.taken) return;
    const bobY = Math.sin(pk.bob) * 3;
    ctx.save();
    ctx.translate(pk.x, pk.y + bobY);
    ctx.rotate(pk.bob * 0.5);
    ctx.fillStyle = KIND_COLORS[pk.kind];
    ctx.shadowColor = KIND_COLORS[pk.kind];
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(7, 0);
    ctx.lineTo(0, 9);
    ctx.lineTo(-7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawPirate(p) {
    if (!p.alive) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-5, 0);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fecaca';
    ctx.beginPath();
    ctx.arc(2, 0, 3, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Hull bar.
    const w = 26;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(p.x - w / 2, p.y - 24, w, 4);
    ctx.fillStyle = p.hull > 10 ? PALETTE.green : PALETTE.red;
    ctx.fillRect(p.x - w / 2, p.y - 24, (w * p.hull) / 20, 4);
  }

  function drawShip(state) {
    const ship = state.ship;
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);
    // The Kestrel was a speck at play scale; 1.35x plus a cyan glow makes
    // it the thing the eye finds first in every frame.
    ctx.scale(1.35, 1.35);
    // Engine flame, flickering.
    if (ship.thrusting) {
      const fl = 16 + Math.sin(state.elapsed * 40) * 5;
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(-12, -5);
      ctx.lineTo(-12 - fl, 0);
      ctx.lineTo(-12, 5);
      ctx.closePath();
      ctx.fill();
    }
    // Hull dart.
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, -11);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, 11);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Cockpit.
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(5, 0, 3.5, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Invulnerability shimmer.
    if (ship.invulnerable > 0) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(state.elapsed * 18);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ship.x, ship.y, 22, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawWorld(state, screen, camOverride) {
    const cam = camOverride ?? state.camera;
    // On the end screens the checklist carries the names, and on the dock
    // screen the shop panel does — hide the world labels so they cannot
    // collide with either.
    const hideLabels = screen === SCREEN.WIN || screen === SCREEN.OVER || screen === SCREEN.DOCKED;
    // Space gradient.
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    g.addColorStop(0, PALETTE.spaceTop);
    g.addColorStop(1, PALETTE.spaceBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    drawStars(state, cam);
    drawNebulae(state, cam);
    // Everything below is in field coordinates.
    ctx.save();
    ctx.translate(VIEW.width / 2 - cam.x, VIEW.height / 2 - cam.y);
    for (const p of state.planets) drawPlanet(state, p, hideLabels);
    for (const t of state.sites) drawSite(state, t, hideLabels);
    drawStation(state, hideLabels, screen);
    for (const a of state.asteroids) drawAsteroid(a);
    for (const pk of state.pickups) drawPickup(pk);
    for (const p of state.pirates) drawPirate(p);
    // Bullets: glowing dots.
    for (const b of state.bullets) {
      ctx.fillStyle = b.hostile ? '#fb7185' : '#fef08a';
      ctx.shadowColor = b.hostile ? '#fb7185' : '#fef08a';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3.5, 0, TAU);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    // Particles.
    for (const pt of state.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Scan ring around the active target.
    if (state.scanTarget && screen === SCREEN.PLAY) {
      const t = state.scanTarget;
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.8)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.radius + SCAN.ringRadius, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    drawShip(state);
    ctx.restore();
  }


  // --- HUD -------------------------------------------------------------------
  function drawTopBar(state) {
    panel(ctx, 10, 10, VIEW.width - 20, 44);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('ASTRAEUS', 24, 33);
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('KESTREL', 118, 34);

    // Resources, centred.
    const r = state.resources;
    const resText = `CR ${r.credits}    He-3 ${r.he3}    Ti ${r.ti}    Xeno ${r.xeno}    Data ${r.data}`;
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    const rw = ctx.measureText(resText).width;
    ctx.fillText(resText, (VIEW.width - rw) / 2, 33);

    // Fuel + hull bars, right, with the clock.
    const bx = VIEW.width - 330;
    ctx.font = `600 11px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('FUEL', bx, 25);
    bar(ctx, bx + 36, 18, 90, 12, state.ship.fuel / (100 + (state.upgrades.tank ? 60 : 0)), PALETTE.accent);
    ctx.fillText('HULL', bx, 45);
    bar(ctx, bx + 36, 38, 90, 12, state.ship.hull / 100, state.ship.hull > 35 ? PALETTE.green : PALETTE.red);
    ctx.font = `700 15px ${FONT}`;
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(`T+${fmtTime(state.elapsed)}`, VIEW.width - 96, 33);
    ctx.textBaseline = 'alphabetic';
  }

  function drawManifest(state) {
    panel(ctx, 12, 64, 208, 208);
    ctx.textAlign = 'left';
    ctx.font = `700 12px ${FONT}`;
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText('SURVEY MANIFEST', 24, 86);
    ctx.font = `13px ${FONT}`;
    state.planets.forEach((p, i) => {
      const y = 108 + i * 20;
      ctx.fillStyle = p.scanned ? PALETTE.green : PALETTE.muted;
      ctx.fillText(p.scanned ? '✓' : '○', 24, y);
      ctx.fillStyle = p.scanned ? PALETTE.text : PALETTE.muted;
      ctx.fillText(p.name, 44, y);
    });
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Anomalies  ${state.scannedSites}/3`, 24, 238);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(`Survey  ${state.scannedPlanets}/6`, 24, 258);
  }

  function drawLog(state) {
    const w = 288;
    const x = VIEW.width - w - 12;
    panel(ctx, x, 64, w, 196);
    ctx.textAlign = 'left';
    ctx.font = `700 12px ${FONT}`;
    ctx.fillStyle = PALETTE.accent;
    ctx.fillText('DISCOVERY LOG', x + 12, 86);
    const entries = state.log.slice(-5);
    let y = 104;
    ctx.font = `13px ${FONT}`;
    for (const e of entries) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `600 11px ${FONT}`;
      ctx.fillText(`T+${fmtTime(e.t)}`, x + 12, y);
      ctx.font = `13px ${FONT}`;
      ctx.fillStyle = PALETTE.text;
      const lines = wrapText(ctx, e.text, w - 24).slice(0, 2);
      lines.forEach((ln, i) => ctx.fillText(ln, x + 12, y + 15 + i * 15));
      y += 15 + lines.length * 15 + 8;
      if (y > 64 + 196 - 20) break;
    }
  }

  function drawMinimap(state) {
    const w = 190;
    const h = 140;
    const x = VIEW.width - w - 12;
    const y = VIEW.height - h - 12;
    panel(ctx, x, y, w, h);
    const sx = w / FIELD.width;
    const sy = h / FIELD.height;
    const px = (wx) => x + wx * sx;
    const py = (wy) => y + wy * sy;
    // Station square.
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(px(state.station.x) - 3, py(state.station.y) - 3, 6, 6);
    // Planets: green when surveyed.
    for (const p of state.planets) {
      ctx.fillStyle = p.scanned ? PALETTE.green : '#e8f1ff';
      ctx.beginPath();
      ctx.arc(px(p.x), py(p.y), p.scanned ? 3 : 2.5, 0, TAU);
      ctx.fill();
    }
    // Anomaly sites.
    ctx.fillStyle = '#22d3ee';
    for (const t of state.sites) {
      if (!t.scanned) {
        ctx.beginPath();
        ctx.arc(px(t.x), py(t.y), 2, 0, TAU);
        ctx.fill();
      }
    }
    // Pirates.
    ctx.fillStyle = PALETTE.red;
    for (const p of state.pirates) {
      if (p.alive) {
        ctx.beginPath();
        ctx.arc(px(p.x), py(p.y), 2, 0, TAU);
        ctx.fill();
      }
    }
    // Viewport rectangle.
    ctx.strokeStyle = 'rgba(232, 241, 255, 0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px(state.camera.x - VIEW.width / 2), py(state.camera.y - VIEW.height / 2), VIEW.width * sx, VIEW.height * sy);
    // The ship.
    ctx.fillStyle = '#ffffff';
    ctx.save();
    ctx.translate(px(state.ship.x), py(state.ship.y));
    ctx.rotate(state.ship.angle);
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawHints() {
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(232, 241, 255, 0.65)';
    ctx.fillText('WASD / Arrows — thrust      SPACE — scan      Click — fire      E — dock      P — pause      M — mute', VIEW.width / 2, VIEW.height - 18);
  }

  function drawScanPrompt(state) {
    if (state.docked) return;
    const t = state.scanTarget;
    if (!t) return;
    const pct = Math.floor(t.progress * 100);
    ctx.textAlign = 'center';
    if (t.progress > 0 && t.progress < 1) {
      ctx.font = `700 17px ${FONT}`;
      ctx.fillStyle = PALETTE.green;
      ctx.fillText(`SCANNING ${t.name} — ${pct}%`, VIEW.width / 2, 96);
      bar(ctx, VIEW.width / 2 - 110, 108, 220, 8, t.progress, PALETTE.green);
    } else if (t.progress === 0) {
      ctx.font = `600 15px ${FONT}`;
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(`Hold SPACE to scan ${t.name}`, VIEW.width / 2, 96);
    }
  }

  function drawMessage(state) {
    if (!state.message || state.messageTimer <= 0) return;
    ctx.font = `600 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(state.message, VIEW.width / 2, 76);
  }

  function dim(alpha) {
    ctx.fillStyle = `rgba(3, 5, 12, ${alpha})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function statsLine(state) {
    return `Surveyed ${state.scannedPlanets}/6 planets · ${state.scannedSites}/3 anomalies · ${state.kills} pirates down · ${fmtTime(state.elapsed)}`;
  }

  // --- screens -----------------------------------------------------------------
  function drawTitle(state, best) {
    dim(0.45);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 76px ${FONT}`;
    ctx.fillText('ASTRAEUS', VIEW.width / 2, 210);
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText('D E E P   S E C T O R   S U R V E Y', VIEW.width / 2, 248);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('Pilot the survey vessel Kestrel across the Kepler Verge.', VIEW.width / 2, 300);
    ctx.fillText('Scan six worlds, dodge the rocks, outgun the pirates — and come home.', VIEW.width / 2, 326);
    const blink = Math.sin(state.elapsed * 4) > -0.2;
    if (blink) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `700 19px ${FONT}`;
      ctx.fillText('PRESS SPACE OR CLICK TO LAUNCH', VIEW.width / 2, 392);
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `14px ${FONT}`;
    ctx.fillText('WASD thrust · SPACE scan · Click fire · E dock · P pause', VIEW.width / 2, 440);
    if (best > 0) {
      ctx.fillStyle = PALETTE.green;
      ctx.font = `600 15px ${FONT}`;
      ctx.fillText(`Best survey: ${fmtTime(best)}`, VIEW.width / 2, 472);
    }
    ctx.fillStyle = 'rgba(143, 163, 192, 0.8)';
    ctx.font = `12px ${FONT}`;
    ctx.fillText('Meridian Station · Kepler Verge · Survey Division', VIEW.width / 2, VIEW.height - 24);
  }

  function drawPaused() {
    dim(0.6);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('Press P or Esc to resume', VIEW.width / 2, VIEW.height / 2 + 28);
  }

  function drawDocked(state) {
    dim(0.45);
    const w = 540;
    const h = 420;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    panel(ctx, x, y, w, h);
    ctx.textAlign = 'left';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('MERIDIAN STATION', x + 28, y + 42);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    const r = state.resources;
    ctx.fillText(`Credits ${r.credits} CR    Fuel ${Math.floor(state.ship.fuel)}/${100 + (state.upgrades.tank ? 60 : 0)}    Hull ${Math.floor(state.ship.hull)}    Data ${r.data}`, x + 28, y + 68);
    const rows = [
      { key: '1', name: 'Refuel', desc: 'Fill the tanks', price: `${Math.ceil((100 + (state.upgrades.tank ? 60 : 0)) - state.ship.fuel)} CR`, done: state.ship.fuel >= 100 + (state.upgrades.tank ? 60 : 0) },
      { key: '2', name: 'Repair hull', desc: 'Restore integrity', price: `${Math.ceil(100 - state.ship.hull) * 2} CR`, done: state.ship.hull >= 100 },
      { key: '3', name: 'Sell survey data', desc: `40 CR per unit`, price: `${r.data * 40} CR`, done: r.data <= 0 },
      { key: '4', name: 'Extended Tanks', desc: '+60 max fuel', price: '120 CR', done: state.upgrades.tank },
      { key: '5', name: 'Rapid Scanner', desc: 'Scans 40% faster', price: '150 CR', done: state.upgrades.scanner },
      { key: '6', name: 'Ablative Shield', desc: 'Hull damage −40%', price: '180 CR', done: state.upgrades.shield },
    ];
    rows.forEach((row, i) => {
      const ry = y + 104 + i * 44;
      ctx.fillStyle = row.done ? 'rgba(74, 222, 128, 0.12)' : 'rgba(125, 211, 252, 0.07)';
      ctx.beginPath();
      ctx.roundRect(x + 20, ry, w - 40, 36, 6);
      ctx.fill();
      ctx.fillStyle = PALETTE.accent;
      ctx.font = `700 13px ${FONT}`;
      ctx.fillText(`[${row.key}]`, x + 32, ry + 23);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 15px ${FONT}`;
      ctx.fillText(row.name, x + 66, ry + 23);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `13px ${FONT}`;
      ctx.fillText(row.desc, x + 220, ry + 23);
      ctx.textAlign = 'right';
      ctx.fillStyle = row.done ? PALETTE.green : PALETTE.gold;
      ctx.font = `600 14px ${FONT}`;
      ctx.fillText(row.done ? 'DONE' : row.price, x + w - 32, ry + 23);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `600 14px ${FONT}`;
    ctx.fillText(state.message || 'Press E to undock · 1–6 to buy', VIEW.width / 2, y + h - 22);
  }

  function drawOver(state) {
    dim(0.82);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.red;
    ctx.font = `800 52px ${FONT}`;
    ctx.fillText('MISSION LOST', VIEW.width / 2, 300);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `18px ${FONT}`;
    ctx.fillText(state.loseReason || 'The Kestrel did not come home.', VIEW.width / 2, 344);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText(statsLine(state), VIEW.width / 2, 380);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText('PRESS SPACE TO FLY AGAIN', VIEW.width / 2, 440);
  }

  function drawWin(state, best) {
    dim(0.82);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.green;
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText('SECTOR SURVEY COMPLETE', VIEW.width / 2, 150);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `16px ${FONT}`;
    ctx.fillText(statsLine(state), VIEW.width / 2, 188);
    if (best > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `600 15px ${FONT}`;
      ctx.fillText(`Best survey: ${fmtTime(best)}`, VIEW.width / 2, 216);
    }
    // All six discoveries, as a checklist.
    ctx.textAlign = 'left';
    const x = VIEW.width / 2 - 330;
    state.planets.forEach((p, i) => {
      const y = 262 + i * 34;
      ctx.fillStyle = PALETTE.green;
      ctx.font = `700 15px ${FONT}`;
      ctx.fillText('✓', x, y);
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 15px ${FONT}`;
      ctx.fillText(p.name, x + 24, y);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `14px ${FONT}`;
      ctx.fillText(p.blurb, x + 150, y);
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText('PRESS SPACE TO FLY AGAIN', VIEW.width / 2, 500);
  }

  // --- the frame -----------------------------------------------------------------
  function draw(state, screen, best) {
    // Title screen: shift the camera so the ship and station sit bottom-left,
    // clear of the big title text.
    const cam = screen === SCREEN.TITLE
      ? { x: state.camera.x + 420, y: state.camera.y - 140 }
      : state.camera;
    drawWorld(state, screen, cam);
    if (screen === SCREEN.TITLE) {
      drawTitle(state, best);
      return;
    }
    // On the end screens the panel carries the story: the HUD (manifest,
    // log, minimap) used to show through the dim and collide with it.
    if (screen === SCREEN.WIN || screen === SCREEN.OVER) {
      if (screen === SCREEN.OVER) drawOver(state);
      else drawWin(state, best);
      return;
    }
    drawTopBar(state);
    drawManifest(state);
    drawLog(state);
    drawMinimap(state);
    if (screen === SCREEN.PLAY) {
      drawHints();
      drawScanPrompt(state);
      drawMessage(state);
    } else if (screen === SCREEN.PAUSED) {
      drawPaused();
    } else if (screen === SCREEN.DOCKED) {
      drawDocked(state);
    }
  }

  return { draw };
}
