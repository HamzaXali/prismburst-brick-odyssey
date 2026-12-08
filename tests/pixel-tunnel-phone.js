/* Drive the real Pixel Tunnel page at phone sizes. Not part of npm validate. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const root = path.join(__dirname, '..');
const outDir = '/opt/cursor/artifacts/pixel-tunnel-phone';
fs.mkdirSync(outDir, { recursive: true });

const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml'
};

function startServer() {
  return new Promise(function (resolve) {
    const server = http.createServer(function (req, res) {
      const url = decodeURIComponent(req.url.split('?')[0]);
      const file = path.join(root, url === '/' ? 'index.html' : url);
      if (!file.startsWith(root)) { res.writeHead(403); res.end(); return; }
      fs.readFile(file, function (err, data) {
        if (err) { res.writeHead(404); res.end('missing'); return; }
        res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', function () { resolve(server); });
  });
}

async function shot(page, name) {
  const file = path.join(outDir, name + '.png');
  await page.screenshot({ path: file });
  return file;
}

async function play(page, width, height) {
  await page.setViewport({ width: width, height: height, deviceScaleFactor: 3 });
  await page.goto('http://127.0.0.1:' + page._port + '/index.html', { waitUntil: 'load' });
  await page.waitForFunction(function () { return window.PB && window.PB.PixelTunnel && window.PB.PTPhysics; });
  const metrics = await page.evaluate(function () {
    window.PB.BUILD.buildLabel = 'PT Test preview';
    window.PB.PixelTunnel.startLevel(1);
    window.PB.PixelTunnel.setDemo(true);
    const st = window.PB.PixelTunnel.debugState();
    st.safety = 3.8;
    window.PB.PTView.draw(st);
    const canvas = document.getElementById('pt-canvas');
    const stage = document.querySelector('.pt-stage');
    const box = canvas.getBoundingClientRect();
    return {
      barrierW: st.L.barrierW,
      canvasW: st.L.canvasW,
      backing: canvas.width,
      cssWidth: box.width,
      stageWidth: stage.getBoundingClientRect().width,
      balls: st.live,
      lives: st.lives
    };
  });
  await shot(page, 'barrier-' + width + 'x' + height);
  const wall = await page.evaluate(function () {
    const st = window.PB.PixelTunnel.debugState();
    const L = st.L;
    const physics = window.PB.PTPhysics;
    for (let i = 0; i < st.balls.alive.length; i++) if (st.balls.alive[i]) physics.killBall(st, i);
    const i = physics.allocBall(st);
    physics.placeBall(st, i, L.fieldX + 13.2 * L.cellW, L.fieldY + 44 * L.cellH, L.speed * 0.2, L.speed);
    st.safety = 3.8;
    window.PB.PTView.draw(st);
    return { x: st.balls.x[i], y: st.balls.y[i] };
  });
  await shot(page, 'left-wall-' + width + 'x' + height);
  const multi = await page.evaluate(function () {
    const st = window.PB.PixelTunnel.debugState();
    const before = st.live;
    window.PB.PTGame.applyPickup(st, 'plus3');
    window.PB.PTView.draw(st);
    return { before: before, after: st.live };
  });
  await page.waitForFunction(function (n) {
    return document.getElementById('pt-balls').textContent.indexOf(String(n)) === 0;
  }, {}, multi.after);
  multi.hud = await page.$eval('#pt-balls', function (el) { return el.textContent; });
  await shot(page, 'multiball-' + width + 'x' + height);
  const runtime = await page.evaluate(function () {
    const api = window.PB.PixelTunnel;
    const st = api.debugState();
    st.safety = 3.8;
    api.setDemo(true);
    let inside = 0;
    let passed = 0;
    let badAngle = 0;
    let seen = 0;
    const L = st.L;
    for (let n = 0; n < 8; n++) {
      api.fastForward(0.5);
      const b = st.balls;
      for (let i = 0; i < b.alive.length; i++) {
        if (!b.alive[i]) continue;
        seen++;
        const c = Math.floor((b.x[i] - L.fieldX) / L.cellW);
        const r = Math.floor((b.y[i] - L.fieldY) / L.cellH);
        if (r >= 0 && r < 50 && c >= 0 && c < 50 && st.grid[r * 50 + c] !== 0) inside++;
        if (st.safety > 0 && b.y[i] > L.barrierTop) passed++;
        const deg = Math.atan2(Math.abs(b.vy[i]), Math.abs(b.vx[i])) * 180 / Math.PI;
        if (deg < 14 || deg > 76) badAngle++;
      }
    }
    window.PB.PTView.draw(st);
    return {
      inside: inside,
      passed: passed,
      badAngle: badAngle,
      seen: seen,
      hud: document.getElementById('pt-balls').textContent,
      lives: document.getElementById('pt-lives').textContent,
      safety: st.safety,
      live: st.live
    };
  });
  await shot(page, 'demo-' + width + 'x' + height);
  const extra = await page.evaluate(function () {
    const others = [12, 23];
    const rows = [];
    for (let k = 0; k < others.length; k++) {
      window.PB.PixelTunnel.startLevel(others[k]);
      const s2 = window.PB.PixelTunnel.debugState();
      s2.safety = 3.8;
      window.PB.PixelTunnel.setDemo(true);
      window.PB.PixelTunnel.fastForward(1);
      let bad = 0;
      const L2 = s2.L;
      const b2 = s2.balls;
      for (let i = 0; i < b2.alive.length; i++) {
        if (!b2.alive[i]) continue;
        const c = Math.floor((b2.x[i] - L2.fieldX) / L2.cellW);
        const r = Math.floor((b2.y[i] - L2.fieldY) / L2.cellH);
        if (r >= 0 && r < 50 && c >= 0 && c < 50 && s2.grid[r * 50 + c] === 4) bad++;
        if (s2.safety > 0 && b2.y[i] > L2.barrierTop) bad++;
      }
      rows.push({ id: others[k], barrier: L2.barrierW === L2.canvasW, bad: bad, live: s2.live });
    }
    return rows;
  });
  runtime.extra = extra;
  return { metrics: metrics, wall: wall, multi: multi, runtime: runtime };
}

async function main() {
  const server = await startServer();
  const port = server.address().port;
  const browser = await puppeteer.launch({
    executablePath: '/usr/local/bin/google-chrome',
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  });
  const sizes = [[1080, 2340], [1440, 3120]];
  const results = [];
  let failed = false;
  for (let i = 0; i < sizes.length; i++) {
    const page = await browser.newPage();
    page._port = port;
    const recPath = path.join(outDir, 'play-' + sizes[i][0] + 'x' + sizes[i][1] + '.webm');
    let recorder = null;
    if (typeof page.screencast === 'function') {
      recorder = await page.screencast({ path: recPath });
    }
    const result = await play(page, sizes[i][0], sizes[i][1]);
    if (recorder) await recorder.stop();
    results.push({ size: sizes[i], result: result, video: recorder ? recPath : '' });
    const m = result.metrics;
    const extraOk = result.runtime.extra.every(function (row) { return row.barrier && row.bad === 0; });
    const ok = m.barrierW === m.canvasW && m.backing === m.canvasW && Math.abs(m.cssWidth - m.stageWidth) < 2
      && result.multi.after === result.multi.before + 3
      && result.multi.hud.indexOf(String(result.multi.after)) === 0
      && result.runtime.inside === 0 && result.runtime.passed === 0 && result.runtime.badAngle === 0
      && result.runtime.seen > 0 && extraOk;
    if (!ok) failed = true;
    console.log(JSON.stringify({ size: sizes[i], ok: ok, metrics: m, multi: result.multi, runtime: result.runtime }));
    await page.close();
  }
  await browser.close();
  server.close();
  if (failed) process.exit(1);
}

main().catch(function (err) {
  console.error(err);
  process.exit(1);
});
