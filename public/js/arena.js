/* SHADOWBOUND arena: five procedural dark fantasy themes (citadel, forge, graveyard, thornwood, abyss).
   Each frame, in logical 1600x900 coordinates:
     Arena.draw(ctx, { w:1600, h:900, groundY, platforms, theme, t })   // before fighters
     Arena.vignette(ctx, { w:1600, h:900 })                              // after fighters
   Take groundY and platforms from maps.js (Maps.get(id)); theme = map.theme. Cosmetic only. */
(function (root) {
  'use strict';
  const rn = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const glow = (c, x, y, r, rgb, a) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
  };
  const TH = {
    citadel: { sky: ['#04050b', '#12102a', '#2a1a3d'], far: 'citadel', sil: '#0c0f22', sil2: '#080a16', ground: ['#1c1b30', '#090a14'], edge: '#8f7bff', fog: '120,110,200', ember: '255,150,60', torch: '255,170,70', body: ['#343a56', '#171a2a'], hang: 'chain', orb: [1180, 170, 46, '#d9d6f2', '150,140,255'], stars: 80, pc: 26 },
    forge: { sky: ['#120405', '#3a0f0a', '#8a2a10'], far: 'volcano', sil: '#1a0806', sil2: '#0c0403', ground: ['#2a1512', '#0d0605'], edge: '#ff6a2a', fog: '255,90,40', ember: '255,110,40', torch: '255,120,40', body: ['#3a2420', '#1a0e0c'], hang: 'chain', stars: 0, pc: 50 },
    graveyard: { sky: ['#03080a', '#0b1f24', '#173a3c'], far: 'graves', sil: '#08161a', sil2: '#050e11', ground: ['#16262a', '#070d0f'], edge: '#6ff2e0', fog: '110,220,210', ember: '111,242,224', torch: '111,242,224', body: ['#2a3a3e', '#12191c'], hang: 'none', orb: [400, 150, 40, '#dffaf4', '110,230,215'], stars: 50, pc: 30 },
    thornwood: { sky: ['#030a06', '#0c2415', '#1d4a2a'], far: 'trunks', sil: '#06150c', sil2: '#030c07', ground: ['#1a2a16', '#070d06'], edge: '#7dffa0', fog: '120,220,140', ember: '200,255,120', torch: '200,255,120', body: ['#4a3722', '#21170d'], hang: 'vine', stars: 0, pc: 36 },
    abyss: { sky: ['#02010a', '#140a35', '#2d1060'], far: 'islands', sil: '#0a0620', sil2: '#06031a', ground: ['#1a1038', '#05030f'], edge: '#d08cff', fog: '200,120,255', ember: '230,150,255', torch: null, body: ['#3a2a6a', '#150d30'], hang: 'none', stars: 140, pc: 30, nebula: true },
  };

  function far(c, k, W, G, T) {
    c.fillStyle = T.sil;
    if (k === 'citadel') {
      c.beginPath(); c.moveTo(0, G); for (let x = 0; x <= W; x += 20) c.lineTo(x, G - 170 - 90 * Math.abs(Math.sin(x * 0.004)) - 40 * Math.sin(x * 0.011)); c.lineTo(W, G); c.closePath(); c.fill();
      [180, 300, 520, 1060, 1190, 1380].forEach((x, i) => { const h = 200 + rn(i + 5) * 150, w = 70 + rn(i + 9) * 30; c.fillStyle = T.sil2; c.fillRect(x, G - h, w, h); for (let q = 0; q < 4; q++) c.fillRect(x + q * (w / 4), G - h - 14, w / 6, 14); c.fillStyle = 'rgba(255,150,60,0.55)'; c.fillRect(x + w * 0.4, G - h * 0.6, 7, 14); });
      c.fillStyle = T.sil2; c.fillRect(740, G - 260, 26, 260); c.fillRect(834, G - 260, 26, 260); c.beginPath(); c.arc(800, G - 260, 60, Math.PI, 0); c.lineTo(860, G - 260); c.arc(800, G - 260, 34, 0, Math.PI, true); c.closePath(); c.fill();
    } else if (k === 'volcano') {
      [[330, 380, 520], [1260, 430, 560], [800, 250, 420]].forEach((v, i) => { c.fillStyle = i === 2 ? T.sil2 : T.sil; c.beginPath(); c.moveTo(v[0] - v[2] / 2, G); c.lineTo(v[0] - 40, G - v[1]); c.lineTo(v[0] + 40, G - v[1]); c.lineTo(v[0] + v[2] / 2, G); c.closePath(); c.fill(); glow(c, v[0], G - v[1], 120, '255,90,30', 0.5); c.strokeStyle = 'rgba(255,110,40,0.8)'; c.lineWidth = 3; for (let q = 0; q < 3; q++) { c.beginPath(); c.moveTo(v[0] - 20 + q * 20, G - v[1] + 10); c.lineTo(v[0] - 60 + q * 60 + (rn(q + i) - 0.5) * 40, G - 40); c.stroke(); } });
      glow(c, 800, G, 700, '255,70,20', 0.35);
    } else if (k === 'graves') {
      for (let i = 0; i < 14; i++) { const x = 40 + i * 118 + rn(i) * 30, h = 50 + rn(i + 3) * 50; c.fillStyle = i % 2 ? T.sil2 : T.sil; c.fillRect(x, G - h, 36, h); c.beginPath(); c.arc(x + 18, G - h, 18, Math.PI, 0); c.fill(); }
      [250, 900, 1420].forEach((x, i) => { c.strokeStyle = T.sil2; c.lineWidth = 16; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, G); c.quadraticCurveTo(x + 30, G - 120, x - 10, G - 220 - i * 20); c.stroke(); c.lineWidth = 8; [[-1, 0], [1, 0.5]].forEach((s) => { c.beginPath(); c.moveTo(x + 8, G - 150); c.lineTo(x + 8 + s[0] * 70, G - 210 - s[1] * 30); c.stroke(); }); });
    } else if (k === 'trunks') {
      for (let i = 0; i < 8; i++) { const x = 60 + i * 215 + (rn(i) - 0.5) * 40, w = 70 + rn(i + 2) * 50; c.fillStyle = i % 2 ? T.sil2 : T.sil; c.fillRect(x, 0, w, G); c.beginPath(); c.moveTo(x - 30, G); c.quadraticCurveTo(x + 6, G - 60, x + 6, G - 120); c.lineTo(x + w - 6, G - 120); c.quadraticCurveTo(x + w - 6, G - 60, x + w + 30, G); c.closePath(); c.fill(); }
      [200, 700, 1250].forEach((x) => { const g = c.createLinearGradient(0, 0, 0, G); g.addColorStop(0, 'rgba(180,255,160,0.16)'); g.addColorStop(1, 'rgba(180,255,160,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 90, 0); c.lineTo(x + 40, G); c.lineTo(x - 130, G); c.closePath(); c.fill(); });
    } else if (k === 'islands') {
      [[200, 300, 150], [620, 220, 110], [1000, 330, 170], [1400, 250, 120]].forEach((v, i) => { c.fillStyle = i % 2 ? T.sil2 : T.sil; c.beginPath(); c.moveTo(v[0] - v[2], v[1]); c.lineTo(v[0] + v[2], v[1]); c.lineTo(v[0] + v[2] * 0.3, v[1] + v[2] * 1.2); c.lineTo(v[0], v[1] + v[2] * 0.7); c.lineTo(v[0] - v[2] * 0.5, v[1] + v[2] * 1.1); c.closePath(); c.fill(); glow(c, v[0], v[1] + v[2], v[2], '200,120,255', 0.08); });
      c.fillStyle = T.sil2; c.beginPath(); c.moveTo(780, G - 40); c.lineTo(800, G - 420); c.lineTo(820, G - 40); c.closePath(); c.fill();
    }
  }

  function paintStatic(c, o) {
    const W = o.w, H = o.h, G = o.groundY, T = TH[o.theme] || TH.citadel;
    let g = c.createLinearGradient(0, 0, 0, G); g.addColorStop(0, T.sky[0]); g.addColorStop(0.55, T.sky[1]); g.addColorStop(1, T.sky[2]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (T.nebula) { glow(c, 400, 250, 420, '150,60,255', 0.25); glow(c, 1200, 380, 460, '255,80,200', 0.18); }
    for (let i = 0; i < T.stars; i++) { c.fillStyle = 'rgba(220,225,255,' + (0.2 + 0.5 * rn(i + 1)) + ')'; c.fillRect(rn(i) * W, rn(i + 99) * G * 0.6, 2, 2); }
    if (T.orb) { const b = T.orb; glow(c, b[0], b[1], b[2] * 5, b[4], 0.35); c.fillStyle = b[3]; c.beginPath(); c.arc(b[0], b[1], b[2], 0, 6.2832); c.fill(); c.fillStyle = 'rgba(120,115,160,0.3)'; c.beginPath(); c.arc(b[0] - 14, b[1] - 8, b[2] * 0.2, 0, 6.2832); c.arc(b[0] + 14, b[1] + 12, b[2] * 0.15, 0, 6.2832); c.fill(); }
    far(c, T.far, W, G, T);
    g = c.createLinearGradient(0, G, 0, H); g.addColorStop(0, T.ground[0]); g.addColorStop(1, T.ground[1]); c.fillStyle = g; c.fillRect(0, G, W, H - G);
    c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 2;
    for (let x = 0; x < W + 160; x += 160) { c.beginPath(); c.moveTo(x, G); c.lineTo(x - 24, H); c.stroke(); }
    c.beginPath(); c.moveTo(0, G + 70); c.lineTo(W, G + 70); c.stroke();
    for (let i = 0; i < 7; i++) { let x = rn(i + 40) * W, y = G + 6; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (rn(i * 7 + k) - 0.3) * 26; y += 10 + rn(i + k) * 14; c.lineTo(x, y); } c.stroke(); }
    if (o.theme === 'forge') { c.strokeStyle = 'rgba(255,110,40,0.7)'; c.lineWidth = 3; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(rn(i + 60) * W, G + 10); c.lineTo(rn(i + 60) * W + 40, G + 60 + rn(i) * 40); c.stroke(); } }
    c.save(); c.shadowColor = T.edge; c.shadowBlur = 16; c.fillStyle = T.edge; c.fillRect(0, G, W, 3); c.restore();
    (o.platforms || []).forEach((p) => {
      c.strokeStyle = 'rgba(70,75,100,0.6)'; c.lineWidth = 3;
      if (T.hang === 'chain') [30, p.w - 30].forEach((d) => { c.beginPath(); c.moveTo(p.x + d, p.y); c.lineTo(p.x + d, 0); c.stroke(); });
      else if (T.hang === 'vine') { c.strokeStyle = 'rgba(60,110,60,0.8)'; [20, p.w - 20].forEach((d, i) => { c.beginPath(); c.moveTo(p.x + d, p.y); c.quadraticCurveTo(p.x + d + (i ? 24 : -24), p.y / 2, p.x + d, 0); c.stroke(); }); }
      glow(c, p.x + p.w / 2, p.y + 40, p.w * 0.6, '0,0,0', 0.35);
      const pg = c.createLinearGradient(0, p.y, 0, p.y + 24); pg.addColorStop(0, T.body[0]); pg.addColorStop(1, T.body[1]); c.fillStyle = pg;
      if (o.theme === 'abyss') { c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + p.w, p.y); c.lineTo(p.x + p.w * 0.8, p.y + 34); c.lineTo(p.x + p.w / 2, p.y + 52); c.lineTo(p.x + p.w * 0.2, p.y + 30); c.closePath(); c.fill(); } else c.fillRect(p.x, p.y, p.w, 24);
      c.save(); c.shadowColor = T.edge; c.shadowBlur = 12; c.fillStyle = T.edge; c.fillRect(p.x, p.y, p.w, 3); c.restore();
      c.save(); c.fillStyle = T.edge; c.globalAlpha = 0.5; for (let x = p.x + 24; x < p.x + p.w - 12; x += 36) c.fillRect(x, p.y + 11, 8, 3); c.restore();
    });
  }

  function paintDynamic(c, o) {
    const W = o.w, G = o.groundY, t = o.t || 0, T = TH[o.theme] || TH.citadel;
    for (let l = 0; l < 3; l++) for (let i = 0; i < 6; i++) glow(c, ((i * 330 + t * (10 + l * 6)) % (W + 500)) - 250, G - 50 - l * 40, 260, T.fog, 0.07);
    if (T.torch) [60, W - 60].forEach((x, i) => {
      c.fillStyle = '#1a1620'; c.fillRect(x - 5, G - 120, 10, 120);
      const f = Math.sin(t * 17 + i * 2) * 5;
      glow(c, x, G - 130, 70 + f, T.torch, 0.8); glow(c, x, G - 130, 22, '255,240,200', 0.9); glow(c, x, G - 100, 340, T.torch, 0.1 + Math.sin(t * 11 + i) * 0.03);
    });
    for (let i = 0; i < T.pc; i++) {
      const q = rn(i), x = (q * W + Math.sin(t * 0.8 + i) * 30 + W) % W, y = G - ((t * 20 * (0.5 + rn(i + 3)) + q * G) % G);
      glow(c, x, y, 7, T.ember, 0.6 * (y / G));
    }
  }

  let cache = null, key = '';
  function draw(c, o) {
    if (typeof document !== 'undefined') {
      const k = o.w + 'x' + o.h + ':' + o.groundY + ':' + o.theme + ':' + JSON.stringify(o.platforms || []);
      if (key !== k) { cache = document.createElement('canvas'); cache.width = o.w; cache.height = o.h; paintStatic(cache.getContext('2d'), o); key = k; }
      c.drawImage(cache, 0, 0);
    } else paintStatic(c, o);
    paintDynamic(c, o);
  }
  function vignette(c, o) {
    const g = c.createRadialGradient(o.w / 2, o.h / 2, o.h * 0.45, o.w / 2, o.h / 2, o.w * 0.65);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)'); c.fillStyle = g; c.fillRect(0, 0, o.w, o.h);
  }
  const api = { draw, vignette, themes: Object.keys(TH) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Arena = api;
})(typeof window !== 'undefined' ? window : globalThis);