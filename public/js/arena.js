/* SHADOWBOUND arena: procedural dark fantasy map (ruined citadel under a violet moon).
   Usage each frame, in logical 1600x900 coordinates:
     Arena.draw(ctx, { w:1600, h:900, groundY, platforms:[{x,y,w}], t })   // before fighters
     Arena.vignette(ctx, { w:1600, h:900 })                                  // after fighters
   groundY = y of the ground top. platforms: x = left edge, y = top surface, w = width. Cosmetic only. */
(function (root) {
  'use strict';
  const rn = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const glow = (c, x, y, r, rgb, a) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
  };

  function paintStatic(c, o) {
    const W = o.w, H = o.h, G = o.groundY;
    let g = c.createLinearGradient(0, 0, 0, G);
    g.addColorStop(0, '#04050b'); g.addColorStop(0.55, '#12102a'); g.addColorStop(1, '#2a1a3d');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 80; i++) { c.fillStyle = 'rgba(220,225,255,' + (0.2 + 0.5 * rn(i + 1)) + ')'; c.fillRect(rn(i) * W, rn(i + 99) * G * 0.55, 2, 2); }
    glow(c, 1180, 170, 240, '150,140,255', 0.35);
    c.fillStyle = '#d9d6f2'; c.beginPath(); c.arc(1180, 170, 46, 0, 6.2832); c.fill();
    c.fillStyle = 'rgba(120,115,160,0.35)'; [[1166, 160, 9], [1194, 182, 7], [1190, 152, 5]].forEach((k) => { c.beginPath(); c.arc(k[0], k[1], k[2], 0, 6.2832); c.fill(); });
    c.fillStyle = '#0c0f22'; c.beginPath(); c.moveTo(0, G);
    for (let x = 0; x <= W; x += 20) c.lineTo(x, G - 170 - 90 * Math.abs(Math.sin(x * 0.004)) - 40 * Math.sin(x * 0.011));
    c.lineTo(W, G); c.closePath(); c.fill();
    [180, 300, 520, 1060, 1190, 1380].forEach((x, i) => {
      const h = 200 + rn(i + 5) * 150, w = 70 + rn(i + 9) * 30; c.fillStyle = '#080a16'; c.fillRect(x, G - h, w, h);
      for (let k = 0; k < 4; k++) c.fillRect(x + k * (w / 4), G - h - 14, w / 6, 14);
      c.fillStyle = 'rgba(255,150,60,0.55)'; c.fillRect(x + w * 0.4, G - h * 0.6, 7, 14);
    });
    c.fillStyle = '#080a16'; c.fillRect(740, G - 260, 26, 260); c.fillRect(834, G - 260, 26, 260);
    c.beginPath(); c.arc(800, G - 260, 60, Math.PI, 0); c.lineTo(860, G - 260); c.arc(800, G - 260, 34, 0, Math.PI, true); c.closePath(); c.fill();
    g = c.createLinearGradient(0, G, 0, H); g.addColorStop(0, '#1c1b30'); g.addColorStop(1, '#090a14');
    c.fillStyle = g; c.fillRect(0, G, W, H - G);
    c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 2;
    for (let x = 0; x < W + 160; x += 160) { c.beginPath(); c.moveTo(x, G); c.lineTo(x - 24, H); c.stroke(); }
    c.beginPath(); c.moveTo(0, G + 70); c.lineTo(W, G + 70); c.stroke();
    for (let i = 0; i < 7; i++) { let x = rn(i + 40) * W, y = G + 6; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (rn(i * 7 + k) - 0.3) * 26; y += 10 + rn(i + k) * 14; c.lineTo(x, y); } c.stroke(); }
    c.save(); c.shadowColor = '#8f7bff'; c.shadowBlur = 16; c.fillStyle = '#8f7bff'; c.fillRect(0, G, W, 3); c.restore();
    (o.platforms || []).forEach((p) => {
      c.strokeStyle = 'rgba(70,75,100,0.6)'; c.lineWidth = 3;
      [30, p.w - 30].forEach((d) => { c.beginPath(); c.moveTo(p.x + d, p.y); c.lineTo(p.x + d, 0); c.stroke(); });
      glow(c, p.x + p.w / 2, p.y + 40, p.w * 0.6, '0,0,0', 0.35);
      const pg = c.createLinearGradient(0, p.y, 0, p.y + 24); pg.addColorStop(0, '#343a56'); pg.addColorStop(1, '#171a2a');
      c.fillStyle = pg; c.fillRect(p.x, p.y, p.w, 24);
      c.save(); c.shadowColor = '#8f7bff'; c.shadowBlur = 12; c.fillStyle = '#8f7bff'; c.fillRect(p.x, p.y, p.w, 3); c.restore();
      c.fillStyle = 'rgba(143,123,255,0.55)'; for (let x = p.x + 24; x < p.x + p.w - 12; x += 36) c.fillRect(x, p.y + 11, 8, 3);
    });
  }

  function paintDynamic(c, o) {
    const W = o.w, G = o.groundY, t = o.t || 0;
    for (let l = 0; l < 3; l++) for (let i = 0; i < 6; i++) glow(c, ((i * 330 + t * (10 + l * 6)) % (W + 500)) - 250, G - 50 - l * 40, 260, '120,110,200', 0.07);
    [60, W - 60].forEach((x, i) => {
      c.fillStyle = '#1a1620'; c.fillRect(x - 5, G - 120, 10, 120);
      const f = Math.sin(t * 17 + i * 2) * 5;
      glow(c, x, G - 130, 70 + f, '255,170,70', 0.8); glow(c, x, G - 130, 22, '255,240,200', 0.9);
      glow(c, x, G - 100, 340, '255,150,60', 0.1 + Math.sin(t * 11 + i) * 0.03);
    });
    for (let i = 0; i < 26; i++) {
      const q = rn(i), x = (q * W + Math.sin(t * 0.8 + i) * 30 + W) % W, y = G - ((t * 20 * (0.5 + rn(i + 3)) + q * G) % G);
      glow(c, x, y, 7, '255,150,60', 0.6 * (y / G));
    }
  }

  let cache = null, key = '';
  function draw(c, o) {
    if (typeof document !== 'undefined') {
      const k = o.w + 'x' + o.h + ':' + o.groundY + ':' + JSON.stringify(o.platforms || []);
      if (key !== k) { cache = document.createElement('canvas'); cache.width = o.w; cache.height = o.h; paintStatic(cache.getContext('2d'), o); key = k; }
      c.drawImage(cache, 0, 0);
    } else paintStatic(c, o);
    paintDynamic(c, o);
  }
  function vignette(c, o) {
    const g = c.createRadialGradient(o.w / 2, o.h / 2, o.h * 0.45, o.w / 2, o.h / 2, o.w * 0.65);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)'); c.fillStyle = g; c.fillRect(0, 0, o.w, o.h);
  }
  const api = { draw, vignette };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Arena = api;
})(typeof window !== 'undefined' ? window : globalThis);
