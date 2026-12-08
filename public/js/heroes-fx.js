/* SHADOWBOUND hero effects: unique light/heavy/special effects, hit/victory sparks and death effects per hero.
   Cosmetic only. Called automatically by heroes.js (load this file too). Coordinates: feet at 0,0; +x = facing.
   Effect reach matches the server hitboxes: light 110, heavy 150, special 300 wide x 120 tall (chest height). */
(function (root) {
  'use strict';
  const ACT = { light: [0.23, 0.51], heavy: [0.33, 0.49], special: [0.3, 0.5] }; // active window as fraction of the attack
  const cl = (k) => Math.min(Math.max(k, 0), 1);
  const rn = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; };

  function blob(c, x, y, r, hex, a) {
    if (a <= 0.01 || r <= 0) return;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(hex, a)); g.addColorStop(1, rgba(hex, 0));
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); c.restore();
  }
  function ln(c, x1, y1, x2, y2, w, col) {
    c.save(); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.shadowColor = col; c.shadowBlur = 10;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.restore();
  }
  function arc(c, x, y, r, s, e, w, col) {
    c.save(); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.shadowColor = col; c.shadowBlur = 10;
    c.beginPath(); c.arc(x, y, r, s, e); c.stroke(); c.restore();
  }
  function spike(c, x, h, w, fill, edge) {
    if (h < 1) return;
    c.beginPath(); c.moveTo(x - w / 2, 0); c.lineTo(x + w * 0.1, -h); c.lineTo(x + w / 2, 0); c.closePath();
    c.fillStyle = fill; c.fill(); c.strokeStyle = edge; c.lineWidth = 2; c.stroke();
  }
  function crescent(c, x, y, h, fill) {
    c.fillStyle = fill; c.beginPath(); c.moveTo(x, y - h); c.quadraticCurveTo(x + h * 0.8, y, x, y + h); c.quadraticCurveTo(x + h * 0.3, y, x, y - h); c.fill();
  }

  const LIGHT = {
    warden(c, k, a, t, ac) { const e = -1.1 + 1.9 * k, s = Math.max(-1.1, e - 1.0); arc(c, 30, -110, 80, s, e, 12 * (1 - k * 0.5), rgba(ac, a)); arc(c, 30, -110, 80, s, e, 3, 'rgba(255,255,255,' + a + ')'); },
    veil(c, k, a, t, ac) { [[10, -155, 105, 90], [10, -65, 105, -90]].forEach((q, i) => { const kk = cl(k * 2 - i * 0.8); if (kk > 0) ln(c, q[0], q[1], q[0] + q[2] * kk, q[1] + q[3] * kk, 7 * (1 - kk * 0.5), rgba(ac, a)); }); },
    ember(c, k, a, t, ac) { const x = 40 + 75 * k; blob(c, x, -120, 26 + 10 * k, ac, a); blob(c, x, -120, 12, '#fff1c8', a); for (let i = 0; i < 6; i++) blob(c, x - rn(i) * 40, -120 + (rn(i + 9) - 0.5) * 30, 6, ac, a * 0.8); },
    thorn(c, k, a, t, ac) { for (let i = 0; i < 3; i++) { const y = -122 + i * 10, x2 = 25 + 95 * cl(k * 1.4 - i * 0.1), g = c.createLinearGradient(25, y, x2 + 1, y); g.addColorStop(0, rgba(ac, 0)); g.addColorStop(1, rgba(ac, a)); c.strokeStyle = g; c.lineWidth = 4 - i; c.beginPath(); c.moveTo(25, y); c.lineTo(x2, y); c.stroke(); } blob(c, 25 + 95 * k, -112, 14, ac, a); },
    grim(c, k, a, t, ac) { const e = -1.2 + 2 * k, s = Math.max(-1.2, e - 1.1); arc(c, 30, -115, 80, s, e, 7, rgba(ac, a)); for (let i = 0; i < 3; i++) blob(c, 30 + Math.cos(e - i * 0.3) * 80, -115 + Math.sin(e - i * 0.3) * 80, 11 - i * 2, ac, a * 0.8); },
  };
  const HEAVY = {
    warden(c, k, a, t, ac) { c.save(); c.strokeStyle = rgba(ac, a); c.lineWidth = 5; c.beginPath(); c.ellipse(110, -4, 20 + 70 * k, 5 + 11 * k, 0, 0, 6.2832); c.stroke(); c.restore();
      [0, 1, 2].forEach((i) => ln(c, 70 + i * 8, -2, 130 + i * 20 + k * 20, -3 - i * 3, 3, 'rgba(220,230,255,' + a + ')'));
      for (let i = 0; i < 8; i++) { const q = rn(i); blob(c, 70 + q * 85, -6 - k * (20 + q * 50), 6, ac, a * 0.8); } },
    veil(c, k, a, t, ac) { for (let i = 0; i < 4; i++) { const kk = cl(k * 1.6 - i * 0.25); if (kk > 0) { const y = -165 + i * 28; ln(c, 15, y, 15 + 135 * kk, y + 30 - i * 8, 5, rgba(ac, a)); } } for (let i = 0; i < 5; i++) blob(c, 20 + i * 28, -20 - rn(i) * 20, 20, '#7a5aba', a * 0.5); },
    ember(c, k, a, t, ac) { const h = 170 * (0.3 + 0.7 * k); blob(c, 110, -6, 50, ac, a * 0.7); for (let i = 0; i < 7; i++) { const r = (34 - i * 3.5) * (0.9 + 0.1 * Math.sin(t * 20 + i)); blob(c, 110 + Math.sin(t * 14 + i) * 6, -(i * h) / 7 - r * 0.5, r, i < 3 ? '#ffd070' : ac, a); } },
    thorn(c, k, a, t, ac) { [40, 80, 115, 150].forEach((x, i) => spike(c, x, 90 * cl(k * 1.6 - i * 0.18), 22, '#2f5a3a', ac)); for (let i = 0; i < 5; i++) blob(c, 50 + rn(i) * 100, -20 - k * 60 * rn(i + 3), 5, '#a6ff7d', a); },
    grim(c, k, a, t, ac) { const e = -1.6 + 2.4 * k, s = Math.max(-1.6, e - 1.4); arc(c, 20, -110, 128, s, e, 10 * (1 - k * 0.4), rgba(ac, a)); for (let i = 0; i < 4; i++) { const q = e - i * 0.35; blob(c, 20 + Math.cos(q) * 128, -110 + Math.sin(q) * 128, 14 - i * 2, ac, a * 0.8); } },
  };
  const SPECIAL = {
    warden(c, k, a, t, ac) { const x = 50 + 230 * k; for (let j = 3; j >= 1; j--) crescent(c, x - j * 26, -120, 60, rgba(ac, a * (0.5 - j * 0.1))); crescent(c, x, -120, 54, 'rgba(235,245,255,' + a * 0.9 + ')'); blob(c, x, -120, 70, ac, a * 0.5); },
    veil(c, k, a, t, ac) { for (let i = 0; i < 7; i++) { const kk = cl(k * 1.8 - i * 0.15); if (kk > 0) { const x = 45 + i * 37, y = -180 + (i % 2) * 10; ln(c, x, y, x + 50 * kk, y + 110 * kk, 6, rgba(ac, a)); } } for (let i = 0; i < 7; i++) blob(c, 50 + i * 40, -15, 42, '#5a3a8a', a * 0.6); },
    ember(c, k, a, t, ac) { const x = 50 + 230 * k; for (let i = 0; i < 7; i++) blob(c, x - i * 22, -120 + Math.sin(t * 18 + i) * 10, 46 - i * 5, ac, a * (0.8 - i * 0.08)); blob(c, x, -120, 34, '#fff1c8', a); for (let i = 0; i < 10; i++) blob(c, x - rn(i + 3) * 140, -120 + (rn(i + 20) - 0.5) * 90 - k * 20, 6, '#ffd070', a); if (k > 0.9) blob(c, 290, -120, 700 * (k - 0.9), ac, a * 0.5); },
    thorn(c, k, a, t, ac) { for (let i = 0; i < 8; i++) spike(c, 55 + i * 32, (70 + (i % 3) * 18) * cl(k * 2.2 - i * 0.2), 24, '#2f5a3a', ac); for (let i = 0; i < 10; i++) { const q = rn(i + 4); blob(c, 60 + q * 230, -30 - k * 90 * q, 5, '#a6ff7d', a); } blob(c, 170, -6, 150, ac, a * 0.25); },
    grim(c, k, a, t, ac) { const x = 50 + 230 * k; for (let i = 0; i < 6; i++) blob(c, x - 30 - i * 24, -120 + Math.sin(t * 10 + i * 1.3) * 22, 18 - i * 2, ac, a * 0.7); blob(c, x, -120, 54, ac, a * 0.5);
      c.fillStyle = 'rgba(235,245,240,' + a + ')'; c.beginPath(); c.arc(x, -120, 26, 0, 6.2832); c.fill(); c.fillStyle = '#07100f'; c.beginPath(); c.arc(x - 8, -124, 6, 0, 6.2832); c.arc(x + 8, -124, 6, 0, 6.2832); c.fill(); c.fillRect(x - 8, -106, 16, 5); },
  };
  const DEATH = {
    warden(c, p, t, ac) { for (let i = 0; i < 8; i++) { const q = rn(i + 1), x = 20 + (q - 0.3) * 120 * p, y = Math.min(-130 + (-90 - rn(i + 5) * 60) * p + 260 * p * p, -3); c.fillStyle = '#8a97a8'; c.fillRect(x, y, 7, 5); }
      if (p > 0.45) { const g = cl((p - 0.45) / 0.2); ln(c, 52, -2, 52, -2 - 95 * g, 6, '#cfd8e3'); ln(c, 40, -30 * g - 2, 64, -30 * g - 2, 5, '#8a8f99'); } },
    veil(c, p, t, ac) { for (let i = 0; i < 16; i++) blob(c, (rn(i) - 0.5) * 70, -30 - p * 170 * (0.4 + rn(i + 7)), 16 + p * 28, '#7a5aba', (1 - p) * 0.55 * cl(p * 3));
      c.save(); c.scale(1, 0.2); blob(c, 0, -20, 60 + p * 50, '#6a4fd6', 0.7 * (1 - p * 0.5)); c.restore(); },
    ember(c, p, t, ac, P) { const a = cl(p * 4) * (1 - cl((p - 0.6) / 0.4) * 0.7); c.save(); c.rotate(-(P.rot || 0));
      [[0, -150], [10, -100], [-10, -60], [-20, -120], [18, -170]].forEach((q, i) => { const f = Math.sin(t * 16 + i * 2) * 6; blob(c, q[0], q[1] - f, 30 + f, ac, a); blob(c, q[0], q[1] - f - 8, 14, '#ffd070', a); }); c.restore();
      for (let i = 0; i < 12; i++) { c.fillStyle = 'rgba(110,104,100,' + 0.8 * (1 - p) + ')'; c.fillRect((rn(i + 2) - 0.5) * 80 + Math.sin(t * 3 + i) * 8, -40 - p * 200 * (0.4 + rn(i + 9)), 4, 4); } },
    thorn(c, p, t, ac) { for (let i = 0; i < 7; i++) spike(c, -60 + i * 20 + (rn(i) - 0.5) * 10, (30 + rn(i + 4) * 60) * cl(p * 1.6 - rn(i + 3) * 0.4), 11, '#2f5a3a', ac);
      for (let i = 0; i < 5; i++) { const g = cl(p * 1.4 - i * 0.08); c.strokeStyle = '#3f6b4a'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-50 + i * 25, 0); c.quadraticCurveTo(-50 + i * 25 + 20 * Math.sin(i), -60 * g, -30 + i * 25, -100 * g); c.stroke(); }
      for (let i = 0; i < 8; i++) blob(c, (rn(i + 11) - 0.5) * 120 + Math.sin(t * 2 + i) * 10, -170 + ((t * 0.6 + rn(i)) % 1) * 170 * cl(p * 2), 5, '#a6ff7d', 0.8 * (1 - p * 0.5)); },
    grim(c, p, t, ac) { for (let i = 0; i < 8; i++) blob(c, (rn(i) - 0.5) * 60 + Math.sin(t * 3 + i) * 8, -20 - p * (120 + rn(i + 5) * 80), 11, ac, (1 - p) * 0.8);
      c.save(); c.scale(1, 0.2); c.strokeStyle = rgba(ac, 0.7 * (1 - p)); c.lineWidth = 4; c.beginPath(); c.arc(0, -20, 30 + p * 90, 0, 6.2832); c.stroke(); c.restore(); },
  };

  function draw(c, id, st, p, t, ac, P) {
    p = p || 0; P = P || {};
    c.save();
    if (st === 'light' || st === 'heavy' || st === 'special') {
      const w = ACT[st], k = (p - w[0]) / (w[1] - w[0]);
      if (k >= 0 && k <= 1.6) { const a = k < 1 ? 1 : Math.max(0, 1 - (k - 1) / 0.6); const f = (st === 'light' ? LIGHT : st === 'heavy' ? HEAVY : SPECIAL)[id]; if (f) f(c, cl(k), a, t, ac); }
    } else if (st === 'hit') {
      const q = p || (t % 0.4) / 0.4;
      for (let i = 0; i < 8; i++) { const an = i * 0.785 + rn(i), len = 14 + 34 * q; ln(c, Math.cos(an) * 10, -150 + Math.sin(an) * 10, Math.cos(an) * len, -150 + Math.sin(an) * len, 3, 'rgba(255,255,255,' + (1 - q) + ')'); }
      blob(c, 0, -150, 36, ac, 0.5 * (1 - q));
    } else if (st === 'victory') {
      for (let i = 0; i < 12; i++) blob(c, (rn(i) - 0.5) * 110, -40 - ((t * 0.7 + rn(i + 3)) % 1) * 230, 6, ac, 0.9);
    } else if (st === 'defeat' && DEATH[id]) DEATH[id](c, cl(p), t, ac, P);
    c.restore();
  }
  const api = { draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HeroFx = api;
})(typeof window !== 'undefined' ? window : globalThis);
