/* Every Pixel Tunnel style: barrier edges, multi-ball walls, gap, solvable. */
'use strict';
const fs = require('fs');
const path = require('path');
const levels = require('../js/pixel-tunnel/levels.js');
const game = require('../js/pixel-tunnel/game.js');
const physics = require('../js/pixel-tunnel/physics.js');
const cfg = require('../js/pixel-tunnel/config.js');

const CELL = cfg.CELL;
const COLS = cfg.CONFIG.COLS;
const ROWS = cfg.CONFIG.ROWS;
const rows = [];

function gapRatio(box) {
  return (box.paddleTop - box.blackTop) / (box.canvasH - box.fieldY);
}

const aspects = [[9, 16], [9, 19.5], [9, 21]];
const aspectRatios = aspects.map(function (pair) {
  return gapRatio(cfg.layoutForAspect(pair[0], pair[1]));
});
const gapOk = aspectRatios.every(function (r) { return r >= 0.20 && r <= 0.25; });

function clearBalls(state) {
  const b = state.balls;
  for (let i = 0; i < b.alive.length; i++) {
    if (b.alive[i]) physics.killBall(state, i);
  }
}

function barrierAt(level, x, speed) {
  const match = game.createMatch(level);
  clearBalls(match.state);
  match.state.safety = 30;
  const bar = match.state.L.barrierTop;
  const i = physics.allocBall(match.state);
  physics.placeBall(match.state, i, x, bar - match.state.ballR - 4, 0, speed);
  let bounced = false;
  for (let s = 0; s < 20; s++) {
    physics.stepBalls(match.state, 1 / 60);
    if (!match.state.balls.alive[i]) return false;
    if (match.state.balls.y[i] > bar) return false;
    if (match.state.balls.vy[i] < 0) bounced = true;
  }
  return bounced;
}

function checkBarrier(level) {
  const L = cfg.layout();
  const xs = [
    L.fieldX + L.cell + L.ballR,
    L.fieldX + L.fieldW / 2,
    L.fieldX + L.fieldW - L.cell - L.ballR
  ];
  const speeds = [L.speed, L.speed * 8];
  for (let a = 0; a < xs.length; a++) {
    for (let b = 0; b < speeds.length; b++) {
      if (!barrierAt(level, xs[a], speeds[b])) return false;
    }
  }
  return true;
}

function reachable(level) {
  const g = level.grid;
  const seen = new Uint8Array(g.length);
  const q = [];
  for (let c = 1; c < COLS - 1; c++) {
    const i = (ROWS - 1) * COLS + c;
    if (g[i] === CELL.OPEN) { seen[i] = 1; q.push(i); }
  }
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let qi = 0; qi < q.length; qi++) {
    const i = q[qi];
    const r = (i / COLS) | 0;
    const c = i % COLS;
    for (let d = 0; d < 4; d++) {
      const rr = r + dirs[d][1];
      const cc = c + dirs[d][0];
      if (rr < 0 || cc < 0 || rr >= ROWS || cc >= COLS) continue;
      const j = rr * COLS + cc;
      if (seen[j]) continue;
      const t = g[j];
      if (t === CELL.OPEN || t === CELL.OLIVE || t === CELL.YELLOW || t === CELL.RED) {
        seen[j] = 1;
        q.push(j);
      }
    }
  }
  for (let i = 0; i < g.length; i++) {
    const t = g[i];
    if ((t === CELL.OLIVE || t === CELL.YELLOW || t === CELL.RED) && !seen[i]) return false;
  }
  return true;
}

function ledgeSpan(grid, c, r) {
  let c0 = c;
  let c1 = c;
  while (c0 > 0 && grid[r * COLS + (c0 - 1)] === CELL.GRAY) c0--;
  while (c1 < COLS - 1 && grid[r * COLS + (c1 + 1)] === CELL.GRAY) c1++;
  return { c0: c0, c1: c1 };
}

function pickSpawns(level) {
  const g = level.grid;
  const picks = [];
  for (let r = 1; r < ROWS; r++) {
    for (let c = 1; c < COLS - 1; c++) {
      if (g[r * COLS + c] !== CELL.GRAY) continue;
      const above = g[(r - 1) * COLS + c];
      if (above !== CELL.OPEN && above !== CELL.OLIVE && above !== CELL.YELLOW && above !== CELL.RED) continue;
      picks.push({ c: c, r: r, kind: above === CELL.OPEN ? 'tunnel' : 'brick' });
    }
  }
  if (!picks.length) return picks;
  const want = [];
  const step = Math.max(1, Math.floor(picks.length / 8));
  for (let i = 0; i < picks.length && want.length < 8; i += step) want.push(picks[i]);
  const bricks = picks.filter(function (p) { return p.kind === 'brick'; });
  for (let i = 0; i < bricks.length && i < 4; i++) {
    if (want.indexOf(bricks[i]) < 0) want.push(bricks[i]);
  }
  return want;
}

function centerInGray(state, i) {
  const L = state.L;
  const bx = state.balls.x[i];
  const by = state.balls.y[i];
  if (bx < L.fieldX || by < L.fieldY || bx >= L.fieldX + L.fieldW || by >= L.fieldY + L.fieldH) return false;
  const c = Math.floor((bx - L.fieldX) / L.cell);
  const r = Math.floor((by - L.fieldY) / L.cell);
  if (r < 0 || c < 0 || r >= ROWS || c >= COLS) return false;
  return state.grid[r * COLS + c] === CELL.GRAY;
}

function checkSpawns(level) {
  const picks = pickSpawns(level);
  if (!picks.length) return true;
  const match = game.createMatch(level);
  clearBalls(match.state);
  match.state.destructible = 1e9;
  const L = match.state.L;
  const tracked = [];
  for (let p = 0; p < picks.length; p++) {
    const spot = picks[p];
    const span = ledgeSpan(level.grid, spot.c, spot.r);
    const x = L.fieldX + (spot.c + 0.5) * L.cell;
    const y = L.fieldY + (spot.r - 0.5) * L.cell;
    const before = match.state.live;
    game.spawnCluster(match.state, x, y, 3);
    game.spawnCluster(match.state, L.fieldX + spot.c * L.cell, L.fieldY + (spot.r + 0.5) * L.cell, 1);
    const b = match.state.balls;
    for (let i = 0; i < b.alive.length; i++) {
      if (!b.alive[i]) continue;
      if (tracked.some(function (t) { return t.i === i; })) continue;
      tracked.push({
        i: i,
        y0: b.y[i],
        prevY: b.y[i],
        top: L.fieldY + spot.r * L.cell,
        x0: L.fieldX + span.c0 * L.cell,
        x1: L.fieldX + (span.c1 + 1) * L.cell
      });
    }
    if (match.state.live === before) return false;
  }
  for (let n = 0; n < tracked.length; n++) {
    const t = tracked[n];
    if (centerInGray(match.state, t.i)) return false;
  }
  for (let s = 0; s < 300; s++) {
    physics.stepBalls(match.state, 1 / 60);
    for (let n = 0; n < tracked.length; n++) {
      const t = tracked[n];
      if (!match.state.balls.alive[t.i]) continue;
      const bx = match.state.balls.x[t.i];
      const by = match.state.balls.y[t.i];
      if (centerInGray(match.state, t.i)) return false;
      if (t.prevY <= t.top && by > t.top + L.cell * 0.2 && bx >= t.x0 && bx <= t.x1) return false;
      t.prevY = by;
    }
  }
  return true;
}

const classic = fs.readFileSync(path.join(__dirname, '../game.js'), 'utf8');
const classicShares = classic.includes('barrierTop') || classic.includes('spawnCluster') || classic.includes('PTPhysics');
console.log('Classic levels sharing the barrier or multi-ball code: ' + (classicShares ? 'YES' : '0'));

console.log('style | name | barrier | spawns | gap | solvable');
let failed = 0;
for (let id = 1; id <= levels.count(); id++) {
  const level = levels.buildLevel(id);
  const a = checkBarrier(level);
  const b = checkSpawns(level);
  const c = gapOk;
  const d = reachable(level);
  const pass = a && b && c && d;
  if (!pass) failed++;
  rows.push({ id: id, name: level.name, a: a, b: b, c: c, d: d });
  console.log(
    String(id).padStart(2, ' ') + ' | ' + level.name.padEnd(10, ' ') +
    ' | ' + (a ? 'PASS' : 'FAIL') +
    ' | ' + (b ? 'PASS' : 'FAIL') +
    ' | ' + (c ? 'PASS' : 'FAIL') +
    ' | ' + (d ? 'PASS' : 'FAIL')
  );
}
console.log(rows.length + ' styles, ' + (rows.length - failed) + ' passed, gap ratios ' +
  aspectRatios.map(function (r) { return r.toFixed(3); }).join(', '));

const phones = [cfg.layoutForView(1080, 2340), cfg.layoutForView(1440, 3120), cfg.layoutForView(1080 * 3, 2340 * 3)];
let phoneFail = '';
phones.forEach(function (box, n) {
  const ratio = (box.paddleTop - box.blackTop) / (box.canvasH - box.fieldY);
  if (box.barrierX !== 0 || box.barrierW !== box.canvasW || ratio < 0.20 || ratio > 0.25) {
    phoneFail += 'layout' + n + ' ';
  }
});
[1, 12, 23, 51].forEach(function (id) {
  const level = levels.buildLevel(id);
  const match = game.createMatch(level, { layout: cfg.layoutForView(1080, 2340) });
  const st = match.state;
  const L = st.L;
  if (L.barrierW !== L.canvasW || L.canvasW !== 1080) phoneFail += 'width' + id + ' ';
  clearBalls(st);
  const xs = [L.fieldX + L.cellW + L.ballR, L.fieldX + L.fieldW / 2, L.fieldX + L.fieldW - L.cellW - L.ballR];
  xs.forEach(function (x) {
    const i = physics.allocBall(st);
    physics.placeBall(st, i, x, L.barrierTop - L.ballR - 4, 0, st.speed * 6);
    st.safety = 5;
    for (let s = 0; s < 12; s++) physics.stepBalls(st, 1 / 60);
    if (!st.balls.alive[i] || st.balls.y[i] > L.barrierTop) phoneFail += 'bar' + id + ' ';
    physics.killBall(st, i);
  });
  clearBalls(st);
  const wall = physics.allocBall(st);
  physics.placeBall(st, wall, L.fieldX + 0.5 * L.cellW, L.fieldY + 20 * L.cellH, 0, st.speed);
  for (let s = 0; s < 40; s++) {
    physics.stepBalls(st, 1 / 60);
    if (!st.balls.alive[wall]) break;
    const c = Math.floor((st.balls.x[wall] - L.fieldX) / L.cellW);
    const r = Math.floor((st.balls.y[wall] - L.fieldY) / L.cellH);
    if (r >= 0 && r < 50 && c >= 0 && c < 50 && st.grid[r * 50 + c] === CELL.GRAY) phoneFail += 'wall' + id + ' ';
    const deg = Math.atan2(Math.abs(st.balls.vy[wall]), Math.abs(st.balls.vx[wall])) * 180 / Math.PI;
    if (deg < 14 || deg > 76) phoneFail += 'ang' + id + ' ';
  }
});
if (phoneFail) console.log('PHONE FAIL ' + phoneFail);
console.log(phoneFail ? 'phone viewports failed' : 'phone viewports passed');
if (failed || phoneFail || classicShares || levels.count() < 51) process.exit(1);
