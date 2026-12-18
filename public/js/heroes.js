/* SHADOWBOUND hero renderer: 5 original heroes drawn procedurally (no image files).
   Usage: Heroes.draw(ctx, 'warden', { x, y, facing: 1|-1, state, t, p, ring })
   x,y = feet position. t = seconds (loops). p = 0..1 progress for light/heavy/special/defeat.
   States: idle walk jump crouch block hit light heavy special victory defeat.
   Drawing is cosmetic only; the server stays authoritative for all gameplay. */
(function (root) {
  'use strict';
  const IDS = ['warden', 'veil', 'ember', 'thorn', 'grim'];
  const H = {
    warden: { name: 'Warden', sp: 'Citadel Wave', body: '#5d7691', dark: '#2b3a4e', accent: '#8fc4ff', skin: '#cdb9a0', head: 'helm', weapon: 'sword', off: 0.8, pauldron: true },
    veil: { name: 'Veil', sp: 'Umbral Barrage', body: '#4a3a6b', dark: '#1d1630', accent: '#b78cff', skin: '#cbb8c9', head: 'hood', weapon: 'dagger', off: 0.2, cloak: '#2a1f45', twin: true },
    ember: { name: 'Ember', sp: 'Inferno', body: '#8a4630', dark: '#2e150f', accent: '#ff9a3c', skin: '#d8b494', head: 'hat', weapon: 'staff', off: 1.5, cloak: '#4a2016' },
    thorn: { name: 'Thorn', sp: 'Thornstorm', body: '#3f6b4a', dark: '#16291b', accent: '#7dffa0', skin: '#b9a07a', head: 'horns', weapon: 'spear', off: -0.1 },
    grim: { name: 'Grim', sp: 'Soul Harvest', body: '#3c4a52', dark: '#12181c', accent: '#6ff2e0', skin: '#e8e6dc', head: 'skull', weapon: 'scythe', off: 1.3, cloak: '#1c262b' },
  };
  const OUT = '#05060a', T1 = 56, T2 = 56, A1 = 36, A2 = 36, TORSO = 66, HR = 21;
  const lerp = (a, b, k) => a + (b - a) * k;
  const cl = (k) => Math.min(Math.max(k, 0), 1);
  const ease = (k) => { k = cl(k); return k * k * (3 - 2 * k); };

  // Angles are radians from "straight down"; positive swings toward the facing direction.
  function pose(state, t, p, id, ph) {
    const P = { fa: [0.5 + Math.sin(t * 2.6 + 0.5) * 0.05, 1.3], ba: [0.2 - Math.sin(t * 2.6) * 0.05, 1.1], fl: [0.18, -0.25], bl: [-0.22, -0.2], lean: Math.sin(t * 1.3) * 1.5, tilt: 0, bob: Math.sin(t * 2.6) * 1.5, free: false, rot: 0, wr: 0, aura: 0, shield: false };
    if (state === 'walk') {
      const ph0 = ph === undefined ? t * 10 : ph, w = Math.sin(ph0);
      P.fl = [0.75 * w, -0.3 - 0.5 * Math.max(0, -w)]; P.bl = [-0.75 * w, -0.3 - 0.5 * Math.max(0, w)];
      P.fa = [0.5 - 0.4 * w, 1.3]; P.ba = [0.2 + 0.4 * w, 1.1]; P.lean = 6 + 1.5 * Math.cos(2 * ph0); P.bob = -(1 - Math.cos(2 * ph0)) * 2.2; P.tilt = 0.05 * w;
    } else if (state === 'jump') {
      P.free = true; P.fl = [0.9, -1.3]; P.bl = [0.1, -1.1]; P.fa = [2.4, 0.5]; P.ba = [2.0, 0.6]; P.bob = 0;
    } else if (state === 'crouch') {
      P.fl = [1.05, -2.1]; P.bl = [0.55, -1.9]; P.fa = [0.9, 1.5]; P.ba = [0.6, 1.4]; P.lean = 14;
    } else if (state === 'block') {
      P.fa = [1.3, 2.0]; P.ba = [1.1, 2.1]; P.fl = [0.5, -0.7]; P.bl = [-0.4, -0.5]; P.lean = -4; P.shield = true;
    } else if (state === 'hit') {
      P.fa = [-0.5, 0.3]; P.ba = [-0.8, 0.4]; P.fl = [0.5, -0.5]; P.bl = [-0.5, -0.2]; P.lean = -16; P.tilt = -0.3;
    } else if (state === 'light') {
      const s = Math.sin(cl(p) * Math.PI);
      P.fa = [lerp(0.5, 1.75, s), lerp(1.3, 0.1, s)]; P.ba = [0.3, 1.2]; P.fl = [0.5, -0.5]; P.bl = [-0.5, -0.3]; P.lean = 10 * s; P.wr = -1.4 * s;
    } else if (state === 'heavy') {
      const up = p < 0.4;
      const a = up ? lerp(0.5, 2.9, ease(p / 0.4)) : lerp(2.9, 1.2, ease((p - 0.4) / 0.25));
      P.fa = [a, 0.3]; P.ba = [a - 0.3, 0.4]; P.fl = [0.9, -0.6]; P.bl = [-0.7, -0.3]; P.lean = up ? -6 : 18;
      P.wr = up ? 0.3 : lerp(0.3, -2.1, ease((p - 0.4) / 0.25));
    } else if (state === 'special') {
      const charge = p < 0.5;
      P.fa = charge ? [2.8, 0.2] : [1.6, 0.1]; P.ba = charge ? [2.6, 0.3] : [1.5, 0.2];
      P.fl = [0.7, -0.5]; P.bl = [-0.7, -0.4]; P.lean = charge ? -6 : 14; P.aura = 1; P.wr = charge ? 0.2 : -0.9;
    } else if (state === 'victory') {
      P.fa = [2.7, 0.3]; P.ba = [2.4, 0.3]; P.bob = -Math.abs(Math.sin(t * 5)) * 14; P.fl = [0.3, -0.2]; P.bl = [-0.3, -0.2];
    } else if (state === 'defeat') {
      P.rot = ease(p) * 1.4; P.fa = [0.3, 0.5]; P.ba = [-0.2, 0.5]; P.fl = [0.3, -0.3]; P.bl = [-0.1, -0.2]; P.bob = 0; P.tilt = -0.2;
    }
    P.freeK = P.free ? 1 : 0;
    tweak(P, id, state, p);
    return P;
  }

  // Hero-specific special poses and unique death animations.
  function tweak(P, id, st, p) {
    if (st === 'defeat') {
      const k = ease(p), kn = ease(p / 0.45);
      if (id === 'warden') { P.fl = [lerp(0.18, 1.2, kn), lerp(-0.25, -2.2, kn)]; P.bl = [lerp(-0.22, 0.4, kn), lerp(-0.2, -1.9, kn)]; P.lean = 18 * kn; P.tilt = 0.35 * kn; P.fa = [0.6, 0.9]; P.ba = [0.3, 0.9]; P.wr = -1.3 * kn; P.rot = -1.45 * ease((p - 0.45) / 0.55); }
      else if (id === 'veil') { P.fl = [0.8, -1.5]; P.bl = [0.3, -1.3]; P.lean = 12 * kn; P.rot = 0; P.alpha = 1 - ease((p - 0.3) / 0.5); }
      else if (id === 'ember') { P.rot = 1.4 * ease(p / 0.6); P.alpha = 1 - 0.45 * k; }
      else if (id === 'thorn') { P.fl = [lerp(0.18, 1.1, kn), lerp(-0.25, -2.0, kn)]; P.bl = [0.3, -1.6 * kn]; P.fa = [1.2, 0.3]; P.rot = 1.1 * ease((p - 0.35) / 0.65); P.sink = 18 * k; }
      else if (id === 'grim') { P.rot = 1.45 * ease(p / 0.35); P.alpha = 1 - 0.4 * k; P.wr = 1.5 * k; }
      return;
    }
    if (st !== 'special') return;
    const ch = p < 0.3;
    if (id === 'warden') { P.fa = ch ? [2.9, 0.2] : [1.7, 0.1]; P.ba = P.fa.slice(); P.lean = ch ? -8 : 16; P.wr = ch ? 0.3 : -1.9; }
    else if (id === 'veil') { P.lean = 28; P.fl = [1.0, -0.4]; P.bl = [-1.0, -0.2]; P.fa = [-0.9, 0.3]; P.ba = [-1.1, 0.3]; P.wr = 0; }
    else if (id === 'ember') { P.fa = ch ? [2.9, 0.1] : [1.5, 0.1]; P.ba = P.fa.slice(); P.bob = ch ? -10 * (p / 0.3) : 0; }
    else if (id === 'thorn') { P.fl = [0.9, -1.5]; P.bl = [-0.5, -1.0]; P.lean = 22; P.fa = ch ? [2.6, 0.2] : [1.0, 0.3]; P.wr = ch ? 0.4 : -1.3; }
    else if (id === 'grim') { P.fa = [2.0, 0.2]; P.ba = [1.8, 0.3]; P.wr = Math.max(0, p - 0.15) * 22; P.lean = 8; }
  }

  // Smooth motion: give each fighter its own persistent `anim` object ({}) and pass it every frame.
  // Joint angles follow the target pose through damped springs (soft starts, slight follow-through, no snapping).
  // Optional per-frame hints: o.speed = signed forward speed in units/s (walk cadence, cloak drag).
  const NUM = ['lean', 'tilt', 'bob', 'rot', 'wr', 'aura', 'sink', 'freeK'], ARR = ['fa', 'ba', 'fl', 'bl'];
  const TIP = { sword: 92, dagger: 32, staff: 80, spear: 128, scythe: 100 };
  function tick(an, t, st) {
    const dt = an.t === undefined ? 0 : Math.min(Math.max(t - an.t, 0), 0.05); an.t = t;
    if (an.pst === 'jump' && st !== 'jump') an.land = 1;
    an.pst = st; an.land = (an.land || 0) * Math.exp(-dt * 12); return dt;
  }
  function spr(an, key, target, w, z, dt) {
    const c = an.c || (an.c = {}), v = an.v || (an.v = {});
    if (c[key] === undefined) { c[key] = target; v[key] = 0; return target; }
    let x = c[key], q = v[key]; const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) { q += (w * w * (target - x) - 2 * z * w * q) * h; x += q * h; }
    c[key] = x; v[key] = q; return x;
  }
  function smooth(an, T, st, dt) {
    const fast = /^(light|heavy|special|hit)$/.test(st), w = fast ? 34 : 17, z = fast ? 0.85 : 0.7, R = Object.assign({}, T);
    ARR.forEach((a) => { R[a] = T[a].map((val, i) => spr(an, a + i, val, w, z, dt)); });
    NUM.forEach((n) => { R[n] = spr(an, n, T[n] || 0, w, z, dt); });
    return R;
  }
  function trail(c, an, d, fa, P, t, st) {
    const tr = an.tr || (an.tr = []), w = fa[4] + d.off + P.wr, L = TIP[d.weapon] || 80;
    if (/^(light|heavy|special)$/.test(st)) tr.push([fa[2] + Math.sin(w) * L, fa[3] + Math.cos(w) * L, t]);
    while (tr.length && t - tr[0][2] > 0.14) tr.shift();
    c.save(); c.strokeStyle = d.accent; c.lineCap = 'round';
    for (let i = 1; i < tr.length; i++) { const a = Math.max(0, 1 - (t - tr[i][2]) / 0.14); c.globalAlpha = a * 0.6; c.lineWidth = 2 + 8 * a; c.beginPath(); c.moveTo(tr[i - 1][0], tr[i - 1][1]); c.lineTo(tr[i][0], tr[i][1]); c.stroke(); }
    c.restore();
  }

  const lim = (x, y, a1, a2, l1, l2) => {
    const kx = x + l1 * Math.sin(a1), ky = y + l1 * Math.cos(a1), b = a1 + a2;
    return [kx, ky, kx + l2 * Math.sin(b), ky + l2 * Math.cos(b), b];
  };
  const seg = (c, x1, y1, x2, y2, x3, y3, w, col) => {
    c.lineCap = 'round'; c.lineJoin = 'round';
    [[OUT, w + 5], [col, w]].forEach(([s, lw]) => {
      c.strokeStyle = s; c.lineWidth = lw; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); if (x3 !== undefined) c.lineTo(x3, y3); c.stroke();
    });
  };
  const poly = (c, pts, fill, stroke) => {
    c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath();
    c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2; c.stroke(); }
  };
  const dot = (c, x, y, r, fill, glow) => {
    c.save(); if (glow) { c.shadowColor = glow; c.shadowBlur = 12; }
    c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); c.restore();
  };

  function weapon(c, d, kind, hx, hy, w, t) {
    const dx = Math.sin(w), dy = Math.cos(w), nx = Math.cos(w), ny = -Math.sin(w);
    const Q = (s, o) => [hx + dx * s + nx * o, hy + dy * s + ny * o];
    if (kind === 'sword') {
      seg(c, ...Q(-14, 0), ...Q(8, 0), undefined, undefined, 6, '#4a3a2a');
      seg(c, ...Q(8, -12), ...Q(8, 12), undefined, undefined, 5, '#8a8f99');
      poly(c, [Q(8, -4), Q(80, -3), Q(92, 0), Q(80, 3), Q(8, 4)], '#cfd8e3', OUT);
      c.strokeStyle = d.accent; c.lineWidth = 1.5; c.beginPath(); c.moveTo(...Q(14, 0)); c.lineTo(...Q(80, 0)); c.stroke();
    } else if (kind === 'dagger') {
      poly(c, [Q(0, -3), Q(32, 0), Q(0, 3)], '#d5cfe8', OUT);
      seg(c, ...Q(-2, -7), ...Q(-2, 7), undefined, undefined, 4, '#6b5a8a');
    } else if (kind === 'staff') {
      seg(c, ...Q(-45, 0), ...Q(70, 0), undefined, undefined, 5, '#5a3a24');
      const o = Q(80, 0); dot(c, o[0], o[1], 10 + Math.sin(t * 12) * 1.5, d.accent, d.accent);
      dot(c, o[0] + nx * 2, o[1] + ny * 2 - 4, 4, '#fff1c8');
    } else if (kind === 'spear') {
      seg(c, ...Q(-40, 0), ...Q(95, 0), undefined, undefined, 5, '#6b5334');
      poly(c, [Q(95, -7), Q(128, 0), Q(95, 7)], '#dfe9e2', OUT);
      seg(c, ...Q(86, -8), ...Q(86, 8), undefined, undefined, 3, d.accent);
    } else if (kind === 'scythe') {
      seg(c, ...Q(-35, 0), ...Q(86, 0), undefined, undefined, 5, '#3a3128');
      c.beginPath(); c.moveTo(...Q(84, 0)); c.quadraticCurveTo(...Q(120, 12), ...Q(92, 54)); c.quadraticCurveTo(...Q(106, 18), ...Q(82, 7)); c.closePath();
      c.fillStyle = '#d8f4ef'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2; c.stroke();
    }
  }

  function head(c, d, x, y, t, sway) {
    const k = d.head;
    if (k === 'hood' || k === 'skull') {
      poly(c, [[x - 22, y - 8], [x - 4, y - HR - 14], [x + 16, y - 10], [x + 8, y + HR]], d.cloak || d.dark, OUT);
      dot(c, x, y, HR + 3, d.cloak || d.dark);
    }
    if (k === 'hood') {
      c.fillStyle = '#07050d'; c.beginPath(); c.ellipse(x + 6, y + 1, 11, 13, 0, 0, 6.2832); c.fill();
      dot(c, x + 7, y - 1, 2.4, d.accent, d.accent); dot(c, x + 14, y - 1, 2.4, d.accent, d.accent);
    } else if (k === 'skull') {
      dot(c, x + 3, y + 1, 16, d.skin);
      dot(c, x + 1, y - 2, 4.5, '#0a0f12'); dot(c, x + 11, y - 2, 4.5, '#0a0f12');
      dot(c, x + 2, y - 2, 1.8, d.accent, d.accent); dot(c, x + 12, y - 2, 1.8, d.accent, d.accent);
      c.strokeStyle = '#0a0f12'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 1, y + 10); c.lineTo(x + 9, y + 10); c.stroke();
    } else if (k === 'helm') {
      dot(c, x, y, HR, d.skin);
      c.fillStyle = d.body; c.strokeStyle = OUT; c.lineWidth = 2; c.beginPath(); c.arc(x, y, HR + 2, Math.PI, 0); c.lineTo(x + HR + 2, y + 8); c.lineTo(x - HR - 2, y + 8); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = OUT; c.fillRect(x - 3, y - 3, 18, 5);
      dot(c, x + 12, y - 0.5, 1.6, d.accent, d.accent);
      c.strokeStyle = d.accent; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 4, y - HR - 1); c.quadraticCurveTo(x - 20, y - HR - 14, x - 32 - sway, y - HR + 6); c.stroke();
    } else if (k === 'hat') {
      dot(c, x, y, HR, d.skin);
      poly(c, [[x - 16, y - 12], [x - 2 + sway * 0.5, y - 66], [x + 16, y - 12]], d.body, OUT);
      c.fillStyle = d.dark; c.strokeStyle = OUT; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y - 12, 30, 7, 0, 0, 6.2832); c.fill(); c.stroke();
      c.strokeStyle = d.accent; c.lineWidth = 3; c.beginPath(); c.moveTo(x - 13, y - 20); c.lineTo(x + 13, y - 20); c.stroke();
      dot(c, x + 8, y + 1, 2, '#2a1a10');
    } else if (k === 'horns') {
      dot(c, x, y, HR, d.skin);
      poly(c, [[x - 12, y - 16], [x - 22, y - 44], [x - 2, y - 19]], '#d9d0b8', OUT);
      poly(c, [[x + 2, y - 19], [x + 16, y - 46], [x + 16, y - 12]], '#d9d0b8', OUT);
      c.strokeStyle = d.body; c.lineWidth = 6; c.beginPath(); c.moveTo(x - 20, y - 8); c.lineTo(x + 20, y - 8); c.stroke();
      c.strokeStyle = d.accent; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 20, y - 8); c.quadraticCurveTo(x - 32, y - 4, x - 38 - sway, y + 6); c.stroke();
      dot(c, x + 8, y + 1, 2.2, '#1a2a1d');
    }
  }

  function draw(c, id, o) {
    const d = H[id] || H.warden, st = o.state || 'idle', t = o.t || 0, p = o.p || 0;
    const an = o.anim, dt = an ? tick(an, t, st) : 0, face = o.facing < 0 ? -1 : 1;
    let ph; if (an) { an.ph = (an.ph || 0) + dt * 10 * (st === 'walk' ? Math.min(Math.max(Math.abs(o.speed === undefined ? 320 : o.speed) / 320, 0.35), 1.4) : 0); ph = an.ph; }
    const P = an ? smooth(an, pose(st, t, p, id, ph), st, dt) : pose(st, t, p, id), spd = o.speed || 0;
    const sway = Math.sin(t * 3) * 4 - Math.max(-14, Math.min(14, spd * 0.03)) - (an && an.v ? (an.v.lean || 0) * 0.2 : 0);
    if (id === 'grim' && st === 'defeat' && !o.ghost) draw(c, id, { x: o.x + Math.sin(t * 3) * 8, y: o.y - p * 170, facing: o.facing, state: 'idle', t, p: 0, ghost: true, alpha: 0.35 * (1 - p), fx: false });
    c.save(); if (o.alpha !== undefined) c.globalAlpha = o.alpha;
    const fs = an ? spr(an, 'face', face, 30, 1, dt) : face, sq = an ? 1 - 0.1 * (an.land || 0) : 1;
    c.translate(o.x, o.y); c.scale(fs, 1);
    if (o.ring) { c.strokeStyle = o.ring; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, 46, 9, 0, 0, 6.2832); c.stroke(); }
    c.scale(1 + (1 - sq) * 0.6, sq);
    c.save(); if (P.sink) c.translate(0, P.sink);
    if (P.rot) c.rotate(-P.rot);
    if (P.alpha !== undefined) c.globalAlpha = (o.alpha === undefined ? 1 : o.alpha) * Math.max(0, P.alpha);
    const ext = (a) => T1 * Math.cos(a[0]) + T2 * Math.cos(a[0] + a[1]);
    const hy = lerp(-Math.max(ext(P.fl), ext(P.bl)), -112, P.freeK === undefined ? (P.free ? 1 : 0) : P.freeK) + P.bob, hx = P.lean * 0.4;
    const sx = hx + P.lean, sy = hy - TORSO, headX = sx + 3 + P.tilt * 8, headY = sy - HR - 6;
    const bl = lim(hx, hy, P.bl[0], P.bl[1], T1, T2), fl = lim(hx, hy, P.fl[0], P.fl[1], T1, T2);
    const ba = lim(sx, sy, P.ba[0], P.ba[1], A1, A2), fa = lim(sx, sy, P.fa[0], P.fa[1], A1, A2);
    if (P.aura) {
      const g = c.createRadialGradient(hx, hy - 30, 10, hx, hy - 30, 130); g.addColorStop(0, d.accent + '66'); g.addColorStop(1, d.accent + '00');
      c.fillStyle = g; c.beginPath(); c.arc(hx, hy - 30, 130, 0, 6.2832); c.fill();
    }
    if (d.cloak) poly(c, [[sx - 6, sy + 2], [sx + 4, sy + 6], [hx - 30 - sway - (st === 'walk' ? 10 : 0), hy + 74], [hx - 12, hy + 80], [hx - 8, hy + 8]], d.cloak, OUT);
    seg(c, hx, hy, bl[0], bl[1], bl[2], bl[3], 16, d.dark); dot(c, bl[2], bl[3], 8, OUT);
    seg(c, sx, sy, ba[0], ba[1], ba[2], ba[3], 12, d.dark);
    if (d.twin) weapon(c, d, d.weapon, ba[2], ba[3], ba[4] + d.off + 0.4 + P.wr, t);
    seg(c, hx, hy, sx, sy, undefined, undefined, 28, d.body);
    c.strokeStyle = d.dark; c.lineWidth = 6; c.beginPath(); c.moveTo(hx - 13, hy - 6); c.lineTo(hx + 13, hy - 6); c.stroke();
    if (d.pauldron) dot(c, sx, sy + 2, 14, d.body);
    head(c, d, headX, headY, t, sway);
    seg(c, hx, hy, fl[0], fl[1], fl[2], fl[3], 16, d.body); dot(c, fl[2], fl[3], 8, OUT);
    seg(c, sx, sy, fa[0], fa[1], fa[2], fa[3], 12, d.body);
    if (an) trail(c, an, d, fa, P, t, st);
    weapon(c, d, d.weapon, fa[2], fa[3], fa[4] + d.off + P.wr, t);
    dot(c, fa[2], fa[3], 5, d.skin);
    if (P.shield) {
      c.strokeStyle = d.accent + 'bb'; c.lineWidth = 6; c.shadowColor = d.accent; c.shadowBlur = 14;
      c.beginPath(); c.arc(sx + 20, hy - 40, 78, -1.0, 1.0); c.stroke();
    }
    c.restore();
    if (root.HeroFx && o.fx !== false) root.HeroFx.draw(c, id, st, p, t, d.accent, P);
    c.restore();
  }

  const api = { ids: IDS, info: (id) => ({ id, name: (H[id] || H.warden).name, special: (H[id] || H.warden).sp, accent: (H[id] || H.warden).accent }), draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Heroes = api;
})(typeof window !== 'undefined' ? window : globalThis);