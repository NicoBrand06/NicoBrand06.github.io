// Pocket Arcade hub: read-only stats from the games' saves, code-drawn previews, pixel sky.
// This file NEVER writes to localStorage. Add ?demo=1 to the URL to see sample stats (kept in memory only).
'use strict';
(() => {
  const root = document.documentElement;
  const DEMO = new URLSearchParams(location.search).has('demo');
  const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const FPS = 12;                                  // previews and sky tick at a steady retro frame rate
  let P = 4;                                       // CSS px per game pixel; set in css/style.css (--p)
  const readP = () => { P = parseInt(getComputedStyle(root).getPropertyValue('--p'), 10) || 4; };

  // ================================================================ SAVES (read only)
  const DEMO_SAVES = {
    'paperplane.save': { v: 2, best: 1873, coins: 640, stars: 9, runs: 42, lvl: 7 },
    'arcade_pockettour': { stats: { rounds: 12, holes: 36, longestDrive: 268, bestToPar: -1 } },
    'arcade_pocketdrive': { stats: { runs: 9, topMph: 164 }, best: { drift: { lot: 18420 }, highway: { dist: 3120 } } },
    'arcade_wallet': { version: 1, coins: 1240 },
  };
  function readSave(key) {
    try {
      let o;
      if (DEMO) o = DEMO_SAVES[key];
      else { const raw = localStorage.getItem(key); if (!raw) return null; o = JSON.parse(raw); }
      return o && typeof o === 'object' && !Array.isArray(o) ? o : null;
    } catch (e) { return null; }
  }
  const num = v => (typeof v === 'number' && isFinite(v)) ? v : null;
  const fmt = v => Math.floor(v).toLocaleString('en-US');
  const toPar = v => { v = Math.round(v); return v === 0 ? 'E' : v > 0 ? '+' + v : String(v); };

  // Paper Plane: js/save.js in ~/Desktop/paper-plane (best = metres, coins, lvl, runs)
  function paperPlaneStats() {
    const s = readSave('paperplane.save'); if (!s) return null;
    const best = num(s.best), runs = num(s.runs), coins = num(s.coins), lvl = num(s.lvl);
    if (!(best > 0) && !(runs > 0)) return null;   // the game writes a fresh save on first open
    const rows = [];
    if (best !== null) rows.push(['Best', fmt(best) + ' m']);
    if (coins !== null) rows.push(['Coins', fmt(coins)]);
    if (lvl !== null) rows.push(['Level', fmt(lvl)]);
    return rows.length ? rows : null;
  }
  // Pocket Tour: defaults() in ~/Desktop/pocket-golf/game.js (stats.rounds, bestToPar, longestDrive)
  function pocketTourStats() {
    const s = readSave('arcade_pockettour'); const st = s && s.stats;
    if (!st || typeof st !== 'object') return null;
    const rounds = num(st.rounds), holes = num(st.holes), best = num(st.bestToPar), drive = num(st.longestDrive);
    if (!(rounds > 0) && !(holes > 0)) return null;
    const rows = [];
    if (best !== null) rows.push(['Best round', toPar(best)]);
    if (rounds > 0) rows.push(['Rounds', fmt(rounds)]);
    else if (holes > 0) rows.push(['Holes played', fmt(holes)]);   // started but never finished a round
    if (drive > 0) rows.push(['Long drive', fmt(drive) + ' y']);
    return rows.length ? rows : null;
  }
  // Pocket Drive: defaults() in ~/Desktop/pocket-drive/game.js (stats.runs, stats.topMph, best.drift{map}, best.highway.dist m)
  function pocketDriveStats() {
    const s = readSave('arcade_pocketdrive'); const st = s && s.stats, b = s && s.best;
    if (!st || typeof st !== 'object' || !(num(st.runs) > 0)) return null;
    const rows = [];
    const drifts = b && b.drift && typeof b.drift === 'object' ? Object.values(b.drift).map(num).filter(v => v > 0) : [];
    if (drifts.length) rows.push(['Best drift', fmt(Math.max(...drifts))]);
    const km = b && b.highway && num(b.highway.dist);
    if (km > 0) rows.push(['Highway', (km / 1000).toFixed(2) + ' km']);
    const top = num(st.topMph);
    if (top > 0) rows.push(['Top speed', fmt(top) + ' mph']);
    if (!rows.length) rows.push(['Runs', fmt(st.runs)]);
    return rows;
  }
  function walletCoins() {
    const w = readSave('arcade_wallet'); const c = w && num(w.coins);
    return c !== null && c >= 0 ? c : null;
  }
  function showStats(el, rows) {
    if (!el) return;
    if (!rows) {                                    // no save, or nothing played yet
      const p = document.createElement('p'); p.className = 'empty'; p.textContent = 'Not played yet';
      el.replaceChildren(p); return;
    }
    const dl = document.createElement('dl');
    for (const [k, v] of rows) {
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      dl.append(dt, dd);
    }
    el.replaceChildren(dl);
  }
  const safely = f => { try { return f(); } catch (e) { return null; } };
  // Re-read every save. Runs on first load AND whenever the hub is shown again (Back button, tab switch),
  // because the browser can restore this page from its cache without re-running the script.
  function refreshStats() {
    safely(() => showStats(document.querySelector('[data-stats="paperplane"]'), safely(paperPlaneStats)));
    safely(() => showStats(document.querySelector('[data-stats="pockettour"]'), safely(pocketTourStats)));
    safely(() => showStats(document.querySelector('[data-stats="pocketdrive"]'), safely(pocketDriveStats)));
    safely(() => {
      const c = walletCoins();
      document.getElementById('wallet').hidden = c === null;
      if (c !== null) document.getElementById('walletCoins').textContent = fmt(c);
    });
  }
  refreshStats();
  addEventListener('pageshow', refreshStats);       // includes e.persisted === true (restored after Back)
  addEventListener('focus', refreshStats);
  addEventListener('storage', refreshStats);        // a game open in another tab saved
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshStats(); });

  // ================================================================ PIXEL HELPERS (whole pixels only)
  const rect = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, w | 0, h | 0); };
  function disc(g, cx, cy, r, c) {
    g.fillStyle = c;
    for (let dy = -r; dy <= r; dy++) { const h = Math.round(Math.sqrt(r * r - dy * dy)); g.fillRect((cx - h) | 0, (cy + dy) | 0, h * 2 + 1, 1); }
  }
  // horizontal colour bands with a one-row checker dither at each seam
  function bands(g, W, H, list) {
    for (let i = 0; i < list.length; i++) {
      const y0 = list[i][0], y1 = i + 1 < list.length ? list[i + 1][0] : H;
      rect(g, 0, y0, W, y1 - y0, list[i][1]);
      if (i > 0) { g.fillStyle = list[i - 1][1]; for (let x = y0 & 1; x < W; x += 2) g.fillRect(x, y0, 1, 1); }
    }
  }
  // sprite from strings; '.' is empty. outline: 1px colour drawn around it first
  function sprite(g, rows, x, y, pal, outline) {
    x |= 0; y |= 0;
    if (outline) {
      g.fillStyle = outline;
      for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) if (rows[r][c] !== '.')
        { g.fillRect(x + c - 1, y + r, 1, 1); g.fillRect(x + c + 1, y + r, 1, 1); g.fillRect(x + c, y + r - 1, 1, 1); g.fillRect(x + c, y + r + 1, 1, 1); }
    }
    for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) {
      const k = rows[r][c]; if (k === '.') continue; g.fillStyle = pal[k]; g.fillRect(x + c, y + r, 1, 1);
    }
  }
  function line(g, x0, y0, x1, y1, c) {
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0; g.fillStyle = c;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let e = dx + dy;
    for (;;) { g.fillRect(x0, y0, 1, 1); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  const wrap = (v, m) => ((v % m) + m) % m;
  const W = 80, H = 48;                            // every preview is 80 x 48 game pixels

  // ================================================================ PREVIEW: PAPER PLANE
  const PLANE = [
    'c..........',
    'cc.........',
    'ccc........',
    'ccccc......',
    'cccccccc...',
    'vvvvvvvvvvv',
    '.vvvvvv....',
    '...vv......'];
  const BIRD = [['k...k', '.kkk.', '..k..'], ['..k..', '.kkk.', 'k...k']];
  function scenePlane(g, t) {
    bands(g, W, H, [[0, '#2e1a4f'], [12, '#4a2a6b'], [22, '#74306f'], [29, '#d9577a'], [34, '#f7b267']]);
    disc(g, 58, 37, 7, '#ffd581');
    for (let x = 0; x < W; x++) {                     // far hills, then near hills, scrolling at two speeds
      const a = x + t * 5, b = x + t * 14;
      const hf = 35 + Math.round(3 * Math.sin(a / 9) + 2 * Math.sin(a / 4.3));
      const hn = 41 + Math.round(2 * Math.sin(b / 7) + 2 * Math.sin(b / 3.1));
      rect(g, x, hf, 1, H - hf, '#74306f');
      rect(g, x, hn, 1, H - hn, '#1d1236');
      rect(g, x, hn, 1, 1, '#4a2a6b');
    }
    for (let i = 0; i < 4; i++) {                     // coins drift past
      const x = 88 - wrap(t * 20 + i * 27, 108), y = 8 + (i * 7) % 22 + Math.round(Math.sin(t * 2 + i) * 1.5);
      const thin = Math.floor(t * 6 + i) % 4 === 2;
      rect(g, thin ? x + 1 : x, y, thin ? 1 : 3, 3, '#ffd581');
      if (!thin) rect(g, x, y, 1, 1, '#fff3dc');
    }
    const bx = 92 - wrap(t * 26, 130), by = 16 + Math.round(Math.sin(t * 1.7) * 6);
    sprite(g, BIRD[Math.floor(t * 6) % 2], bx, by, { k: '#120b22' });
    const bob = tt => Math.round(Math.sin(tt * 2.2) * 3);
    for (let i = 1; i <= 5; i++) {                    // dotted trail that follows the bob
      const x = 20 - i * 3; rect(g, x, 23 + bob(t - i * 0.12), 1, 1, '#f2849a');
    }
    sprite(g, PLANE, 20, 18 + bob(t), { c: '#fff3dc', v: '#a68ad6' }, '#120b22');
  }

  // ================================================================ PREVIEW: POCKET TOUR
  function sceneGolf(g, t) {
    const GY = 36;
    bands(g, W, H, [[0, '#2a4a9a'], [8, '#3a6cc4'], [17, '#5b94de'], [24, '#8cc0ef']]);
    for (let i = 0; i < 3; i++) {                     // clouds
      const x = wrap(t * 2 + i * 31, 104) - 18, y = 4 + i * 5;
      rect(g, x, y + 1, 12, 2, '#ffffff'); rect(g, x + 3, y, 5, 1, '#ffffff'); rect(g, x + 1, y + 3, 10, 1, '#d6e8fb');
    }
    rect(g, 0, 28, W, 4, '#2f7fb5');                  // sea with moving glints
    for (let i = 0; i < 5; i++) rect(g, wrap(i * 17 + Math.floor(t * 3) * 2, W), 29 + (i % 2) * 2, 2, 1, '#9fd3f0');
    for (let x = 0; x < 34; x++) {                    // headland
      const h = 25 + Math.round(Math.pow(x / 34, 1.6) * 7 + Math.sin(x / 3) * 0.6);
      rect(g, x, h, 1, 32 - h, '#3c7a54');
    }
    rect(g, 0, 32, W, 4, '#3f8f45');                  // far rough
    rect(g, 0, GY, W, H - GY, '#2f7a3a');             // rough
    for (let y = GY; y < H; y += 2) rect(g, 0, y, W, 1, (y >> 1) % 2 ? '#4ea84a' : '#47a044'); // mowing stripes
    rect(g, 0, GY, W, 1, '#6cc35f');
    rect(g, 58, GY, 20, 2, '#7ccf6a');                // green
    rect(g, 45, GY, 9, 2, '#e8d39a'); rect(g, 46, GY + 2, 7, 1, '#c9b277'); // bunker
    rect(g, 70, GY, 2, 1, '#120b22');                 // cup
    const wave = Math.floor(t * 5) % 2;               // flag
    rect(g, 70, GY - 11, 1, 11, '#fff3dc');
    rect(g, 71, GY - 11, 5, 2, '#d9577a'); rect(g, 71, GY - 9, wave ? 4 : 3, 1, '#d9577a');

    // one shot every 5 seconds: address, swing, flight, bounce, roll, hold
    const ph = t % 5, gx = 6;
    let club;
    if (ph < 0.35) club = [gx + 4, GY - 1];
    else if (ph < 0.65) club = [gx - 2, GY - 9];
    else if (ph < 0.75) club = [gx + 4, GY - 1];
    else club = [gx + 6, GY - 9];
    line(g, gx + 2, GY - 4, club[0], club[1], '#c7c2d6');
    sprite(g, ['.ww.', '.ss.', 'rrrr', '.rr.', '.rr.', '.nn.', '.n.n', '.n.n'], gx, GY - 8,
      { w: '#fff3dc', s: '#f2b48a', r: '#d9577a', n: '#1d1236' });

    const tee = [10, GY - 1], land = 62;
    let bx = tee[0], by = tee[1], u = 0;
    if (ph >= 0.7 && ph < 2.6) { u = (ph - 0.7) / 1.9; bx = tee[0] + u * (land - tee[0]); by = tee[1] - Math.sin(u * Math.PI) * 27; }
    else if (ph >= 2.6 && ph < 3.1) { const v = (ph - 2.6) / 0.5; bx = land + v * 4; by = tee[1] - Math.sin(v * Math.PI) * 3; u = 1; }
    else if (ph >= 3.1 && ph < 3.7) { const v = (ph - 3.1) / 0.6; bx = land + 4 + (1 - (1 - v) * (1 - v)) * 3; u = 1; }
    else if (ph >= 3.7) { bx = land + 7; u = 1; }
    if (ph >= 0.7 && ph < 3.4) {                       // dotted trail of the flight
      for (let s = 0; s < u; s += 0.05) {
        const tx = tee[0] + s * (land - tee[0]), ty = tee[1] - Math.sin(s * Math.PI) * 27;
        if (Math.round(s * 20) % 2 === 0) rect(g, tx, ty, 1, 1, '#d6e8fb');
      }
    }
    if (by < GY - 2) rect(g, bx, GY, 2, 1, '#24502a');  // shadow on the ground
    rect(g, bx, by - 1, 2, 2, '#ffffff');
  }

  // ================================================================ PREVIEW: POCKET DRIVE
  // top-down lot at dusk: a car drifts a loop around two cones, leaving tire marks and smoke
  const CAR = ['.kwwk.', 'krrrrk', 'krrrrk', 'kgggg.', 'kggggk', 'krrrrk', 'krrrrk', 'krrrrk', 'kttttk'];   // 6 x 9, nose up
  function carAt(g, cx, cy, th) {                     // inverse-mapped rotation: every screen pixel samples the sprite
    const pal = { k: '#120b22', w: '#fff3dc', r: '#f7b267', g: '#2e1a4f', t: '#d9577a' };
    const c = Math.cos(th), s = Math.sin(th);
    cx = Math.round(cx); cy = Math.round(cy);
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      const sx = Math.round(dx * c + dy * s + 2.5), sy = Math.round(-dx * s + dy * c + 4);
      const row = CAR[sy]; const k = row && row[sx];
      if (!k || k === '.') continue;
      g.fillStyle = pal[k]; g.fillRect(cx + dx, cy + dy, 1, 1);
    }
  }
  const loopPos = u => [40 + Math.sin(u * 2) * 22, 26 + Math.sin(u) * 12];   // figure-eight
  function sceneDrive(g, t) {
    rect(g, 0, 0, W, H, '#3b3550');                   // asphalt
    for (let i = 0; i < 40; i++) rect(g, (i * 37) % W, (i * 23) % H, 1, 1, i % 3 ? '#433c5a' : '#332d46');
    rect(g, 0, 2, W, 1, '#fff3dc');                    // parking lines
    for (let x = 4; x < W; x += 9) rect(g, x, 2, 1, 5, '#fff3dc');
    rect(g, 0, 44, W, 1, '#ffd581');
    for (const [x, y] of [[18, 26], [62, 26]]) { rect(g, x - 1, y - 1, 3, 2, '#f7b267'); rect(g, x, y - 2, 1, 1, '#fff3dc'); }
    const u = t * 1.1;
    for (let k = 40; k > 0; k--) {                    // fading tire marks along the path
      const [x, y] = loopPos(u - k * 0.04);
      if (k % 2) rect(g, x, y, 1, 1, k > 26 ? '#363049' : '#251f36');
    }
    for (let k = 16; k > 4; k -= 3) {                 // smoke puffs behind
      const [x, y] = loopPos(u - k * 0.05), r = 1 + (k >> 3);
      g.fillStyle = k > 8 ? '#6b6585' : '#9d97b5';
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++)
        if (dx * dx + dy * dy <= r * r && ((dx + dy + k) & 1)) g.fillRect(Math.round(x + dx), Math.round(y + dy), 1, 1);
    }
    const [x, y] = loopPos(u), [x2, y2] = loopPos(u + 0.02);
    const head = Math.atan2(y2 - y, x2 - x);
    const slide = Math.sign(Math.cos(u)) * 0.55;       // nose points into the turn
    carAt(g, x, y, Math.round((head + Math.PI / 2 + slide) / (Math.PI / 8)) * (Math.PI / 8));
  }

  const SCENES = { plane: scenePlane, golf: sceneGolf, drive: sceneDrive };
  const screens = [...document.querySelectorAll('canvas.screen')].map(c => {
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    return { c, g, draw: SCENES[c.dataset.scene], on: true };
  }).filter(s => s.draw);
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      const s = screens.find(q => q.c === e.target); if (s) s.on = e.isIntersecting;
    }));
    screens.forEach(s => io.observe(s.c));
  }

  // ================================================================ BACKGROUND: dusk sky, stars, clouds
  const sky = document.getElementById('sky'), sg = sky.getContext('2d');
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const SKY = [[0x12, 0x0b, 0x22], [0x1d, 0x12, 0x36], [0x2e, 0x1a, 0x4f], [0x4a, 0x2a, 0x6b]];
  let bw = 0, bh = 0, base = null, stars = [], clouds = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  function cloudSprite(w) {
    const c = document.createElement('canvas'), h = Math.ceil(w * 0.45);
    c.width = w; c.height = h; const g = c.getContext('2d');
    const puffs = 3 + Math.floor(w / 14);
    for (let i = 0; i < puffs; i++) {
      const r = Math.round(h * (0.25 + rnd() * 0.25)), x = Math.round(r + (w - 2 * r) * i / (puffs - 1 || 1));
      disc(g, x, h - r - 1, r, '#d9577a');          // sunset-lit top edge
    }
    g.globalCompositeOperation = 'source-atop';
    rect(g, 0, 2, w, h, '#74306f');                   // body under a 2px lit rim
    rect(g, 0, h - 3, w, 3, '#4a2a6b');               // shaded base
    return c;
  }
  function buildSky() {
    readP();
    const nw = Math.ceil(innerWidth / P), nh = Math.ceil(Math.max(innerHeight, screen.height || 0) / P);
    if (nw === bw && nh <= bh) return;
    bw = nw; bh = nh; seed = 7;
    sky.width = bw; sky.height = bh; sky.style.width = bw * P + 'px'; sky.style.height = bh * P + 'px';
    base = document.createElement('canvas'); base.width = bw; base.height = bh;
    const bg = base.getContext('2d'), img = bg.createImageData(bw, bh), d = new Uint32Array(img.data.buffer);
    const pack = c => (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
    const cols = SKY.map(pack);
    for (let y = 0; y < bh; y++) {                    // ordered-dither gradient, ink at top to purple at the bottom
      const f = y / (bh - 1) * (cols.length - 1), i = Math.min(cols.length - 2, Math.floor(f)), fr = f - i;
      for (let x = 0; x < bw; x++) d[y * bw + x] = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 < fr ? cols[i + 1] : cols[i];
    }
    bg.putImageData(img, 0, 0);
    stars = [];
    const n = Math.round(bw * bh / 70);
    for (let i = 0; i < n; i++) {
      const s = { x: Math.floor(rnd() * bw), y: Math.floor(Math.pow(rnd(), 1.6) * bh * 0.85), ph: rnd() * 6.28, sp: 0.6 + rnd() * 2, big: rnd() < 0.06 };
      if (rnd() < 0.7) rect(bg, s.x, s.y, 1, 1, '#4a2a6b'); else stars.push(s);   // most stars are fixed and dim
    }
    // low hills along the bottom edge of the screen
    const vh = Math.ceil(innerHeight / P);
    for (let x = 0; x < bw; x++) {
      const h = Math.round(vh - 10 - 4 * Math.sin(x / 23) - 3 * Math.sin(x / 9 + 1));
      rect(bg, x, h, 1, bh - h, '#120b22'); rect(bg, x, h, 1, 1, '#2e1a4f');
    }
    clouds = [];
    const nc = Math.max(3, Math.round(bw / 70));
    for (let i = 0; i < nc; i++) {
      const w = 28 + Math.floor(rnd() * 34);
      clouds.push({ img: cloudSprite(w), x: rnd() * (bw + w), y: Math.round(vh * (0.3 + rnd() * 0.5)), sp: 0.8 + rnd() * 1.6 });
    }
  }
  function drawSky(t) {
    if (!base) return;
    sg.drawImage(base, 0, 0);
    for (const s of stars) {
      const b = Math.sin(t * s.sp + s.ph);
      if (b < -0.2) continue;
      rect(sg, s.x, s.y, 1, 1, b > 0.6 ? '#fff3dc' : '#a68ad6');
      if (s.big && b > 0.85) { rect(sg, s.x - 1, s.y, 3, 1, '#fff3dc'); rect(sg, s.x, s.y - 1, 1, 3, '#fff3dc'); }
    }
    for (const c of clouds) {
      const span = bw + c.img.width;
      sg.drawImage(c.img, Math.floor(wrap(c.x + t * c.sp, span) - c.img.width), c.y);
    }
  }

  // ================================================================ LOOP
  let raf = 0, last = -1;
  function drawAll(t) { drawSky(t); for (const s of screens) if (s.on) s.draw(s.g, t); }
  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (now - last < 1000 / FPS - 2) return;
    last = now; drawAll(now / 1000);
  }
  function start() {
    cancelAnimationFrame(raf);
    if (reduceMQ.matches) drawAll(1.2);             // one still frame, no motion
    else raf = requestAnimationFrame(tick);
  }
  let rt = 0;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { buildSky(); if (reduceMQ.matches) drawAll(1.2); }, 120); });
  if (reduceMQ.addEventListener) reduceMQ.addEventListener('change', start);
  buildSky();
  start();
})();
