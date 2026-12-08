/*
 * PRISMBURST — Pixel Tunnel physics.
 * Fixed 60 fps steps, two sub-steps, no ball–ball collisions.
 * Balls live in Float32Array columns. A hit destroys one cell and reflects.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.window === root) {
    root.PB = root.PB || {};
    root.PB.PTPhysics = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var cfgApi = null;
  var levelsApi = null;
  if (typeof require === 'function') {
    try { cfgApi = require('./config.js'); } catch (e) { cfgApi = null; }
    try { levelsApi = require('./levels.js'); } catch (e2) { levelsApi = null; }
  }
  if (!cfgApi && typeof window !== 'undefined' && window.PB) cfgApi = window.PB.PTConfig;
  if (!levelsApi && typeof window !== 'undefined' && window.PB) levelsApi = window.PB.PTLevels;
  var CELL = cfgApi.CELL;
  var CONFIG = cfgApi.CONFIG;
  var canBreak = levelsApi.canBreak;
  var COLS = CONFIG.COLS;
  var ROWS = CONFIG.ROWS;

  function cw(L) { return L.cellW || L.cell; }
  function ch(L) { return L.cellH || L.cell; }

  function steer(vx, vy) {
    var min = (CONFIG.MIN_ANGLE_DEG || 15) * Math.PI / 180;
    var sp = Math.sqrt(vx * vx + vy * vy);
    if (sp < 1e-6) return { vx: Math.cos(min), vy: Math.sin(min) };
    var ang = Math.atan2(Math.abs(vy), Math.abs(vx));
    if (ang < min) ang = min;
    else if (ang > Math.PI / 2 - min) ang = Math.PI / 2 - min;
    var sx = vx < 0 ? -1 : 1;
    var sy = vy < 0 ? -1 : 1;
    return { vx: Math.cos(ang) * sx * sp, vy: Math.sin(ang) * sy * sp };
  }

  function createBalls(max) {
    return {
      x: new Float32Array(max),
      y: new Float32Array(max),
      vx: new Float32Array(max),
      vy: new Float32Array(max),
      py: new Float32Array(max),
      alive: new Uint8Array(max),
      stamp: new Uint16Array(max)
    };
  }

  function allocBall(state) {
    if (state.live >= CONFIG.MAX_BALLS) return -1;
    var alive = state.balls.alive;
    var i;
    for (i = 0; i < CONFIG.MAX_BALLS; i++) {
      if (alive[i]) continue;
      alive[i] = 1;
      state.live++;
      return i;
    }
    return -1;
  }

  function killBall(state, i) {
    if (!state.balls.alive[i]) return;
    state.balls.alive[i] = 0;
    state.live--;
  }

  function placeBall(state, i, x, y, vx, vy) {
    var b = state.balls;
    b.x[i] = x;
    b.y[i] = y;
    b.vx[i] = vx;
    b.vy[i] = vy;
    b.py[i] = y;
  }

  function overlapsKind(state, x, y, kind) {
    var L = state.L;
    var rad = state.ballR;
    var w = cw(L);
    var h = ch(L);
    var c0 = Math.floor((x - rad - L.fieldX) / w);
    var c1 = Math.floor((x + rad - L.fieldX) / w);
    var r0 = Math.floor((y - rad - L.fieldY) / h);
    var r1 = Math.floor((y + rad - L.fieldY) / h);
    if (c0 < 0) c0 = 0;
    if (r0 < 0) r0 = 0;
    if (c1 >= COLS) c1 = COLS - 1;
    if (r1 >= ROWS) r1 = ROWS - 1;
    if (c1 < c0 || r1 < r0) return false;
    var r, c, type;
    for (r = r0; r <= r1; r++) {
      for (c = c0; c <= c1; c++) {
        type = state.grid[r * COLS + c];
        if (kind != null && type !== kind) continue;
        if (type === CELL.OPEN) continue;
        if (circleHitsCell(x, y, rad, c, r, L)) return true;
      }
    }
    return false;
  }

  function overlapsSolid(state, x, y) {
    return overlapsKind(state, x, y, null);
  }

  function overlapsGray(state, x, y) {
    return overlapsKind(state, x, y, CELL.GRAY);
  }

  /* Push a spawn point out of any solid cell. Upward first, so a ball that
   * starts in a floor ledge is placed above that ledge. */
  function nudgeFree(state, x, y) {
    if (!overlapsGray(state, x, y)) return { x: x, y: y };
    var step = Math.min(cw(state.L), ch(state.L)) * 0.12;
    var ring, d, nx, ny;
    var dirs = [
      [0, -1], [-1, -1], [1, -1], [-1, 0], [1, 0],
      [0, -2], [-2, -1], [2, -1], [-1, -2], [1, -2]
    ];
    for (ring = 1; ring <= 18; ring++) {
      for (d = 0; d < dirs.length; d++) {
        nx = x + dirs[d][0] * step * ring;
        ny = y + dirs[d][1] * step * ring;
        if (ny < state.ballR) continue;
        if (!overlapsGray(state, nx, ny)) return { x: nx, y: ny };
      }
    }
    return { x: x, y: y };
  }

  function spawnBall(state, x, y, vx, vy) {
    var i = allocBall(state);
    if (i < 0) return -1;
    var p = nudgeFree(state, x, y);
    var aimed = steer(vx, vy);
    placeBall(state, i, p.x, p.y, aimed.vx, aimed.vy);
    return i;
  }

  function weightedDrop() {
    var w = CONFIG.DROP_WEIGHTS;
    var x = Math.random();
    var a = w.plus3;
    var b = a + w.safety;
    var c = b + w.times3;
    if (x < a) return 'plus3';
    if (x < b) return 'safety';
    if (x < c) return 'times3';
    return 'heart';
  }

  function spawnPickup(state, kind, x, y) {
    var list = state.pickups;
    var i;
    for (i = 0; i < list.length; i++) {
      if (list[i].on) continue;
      var p = list[i];
      p.on = 1;
      p.kind = kind;
      p.x = x;
      p.y = y;
      p.caught = 0;
      p.scale = 1;
      return true;
    }
    return false;
  }

  function destroyCell(state, index) {
    var type = state.grid[index];
    if (!canBreak(state.grid, index)) return false;
    state.grid[index] = CELL.OPEN;
    if (state.dirtyN < state.dirty.length) state.dirty[state.dirtyN++] = index;
    else state.fullPaint = true;
    state.destroyed++;
    state.hit = 1;
    if (type === CELL.YELLOW || type === CELL.RED) state.score += CONFIG.SCORE_TARGET;
    else state.score += CONFIG.SCORE_CELL;
    var c = index % COLS;
    var r = (index / COLS) | 0;
    var L = state.L;
    var x = L.fieldX + (c + 0.5) * cw(L);
    var y = L.fieldY + (r + 0.5) * ch(L);
    var kind = state.drops && state.drops[index];
    if (kind) spawnPickup(state, kind, x, y);
    else if (Math.random() < CONFIG.DROP_CHANCE) spawnPickup(state, weightedDrop(), x, y);
    if (!state.won && state.destroyed >= state.destructible) {
      state.won = true;
      state.stars = CONFIG.WIN_STARS;
    }
    return true;
  }

  function circleHitsCell(nx, ny, rad, c, r, L) {
    var w = cw(L);
    var h = ch(L);
    var x0 = L.fieldX + c * w;
    var y0 = L.fieldY + r * h;
    var nearestX = nx < x0 ? x0 : (nx > x0 + w ? x0 + w : nx);
    var nearestY = ny < y0 ? y0 : (ny > y0 + h ? y0 + h : ny);
    var dx = nx - nearestX;
    var dy = ny - nearestY;
    return dx * dx + dy * dy <= rad * rad;
  }

  function firstSolid(state, nx, ny, vx, vy) {
    var L = state.L;
    var rad = state.ballR;
    var w = cw(L);
    var h = ch(L);
    var c0 = Math.floor((nx - rad - L.fieldX) / w);
    var c1 = Math.floor((nx + rad - L.fieldX) / w);
    var r0 = Math.floor((ny - rad - L.fieldY) / h);
    var r1 = Math.floor((ny + rad - L.fieldY) / h);
    if (c0 < 0) c0 = 0;
    if (r0 < 0) r0 = 0;
    if (c1 >= COLS) c1 = COLS - 1;
    if (r1 >= ROWS) r1 = ROWS - 1;
    if (c1 < c0 || r1 < r0) return -1;
    var best = -1;
    var bestDot = -1e9;
    var sp = Math.sqrt(vx * vx + vy * vy) || 1;
    var r, c, index, type, cx, cy, dot;
    for (r = r0; r <= r1; r++) {
      for (c = c0; c <= c1; c++) {
        index = r * COLS + c;
        type = state.grid[index];
        if (type === CELL.OPEN) continue;
        if (!circleHitsCell(nx, ny, rad, c, r, L)) continue;
        cx = L.fieldX + (c + 0.5) * w - nx;
        cy = L.fieldY + (r + 0.5) * h - ny;
        dot = (cx * vx + cy * vy) / sp;
        var inside = nx >= L.fieldX + c * w && nx <= L.fieldX + (c + 1) * w && ny >= L.fieldY + r * h && ny <= L.fieldY + (r + 1) * h;
        if (dot < 0 && !inside) continue;
        if (dot > bestDot) {
          bestDot = dot;
          best = index;
        }
      }
    }
    return best;
  }

  /* Sample the segment so a fast ball cannot jump through a gray ledge. */
  function sweepGrayFloor(state, x, y, nx, ny, vy) {
    var L = state.L;
    var rad = state.ballR;
    var cellH = ch(L);
    var prevBottom = y + rad;
    var nextBottom = ny + rad;
    if (nextBottom <= prevBottom + 0.01) return null;
    var steps = Math.ceil((nextBottom - prevBottom) / (cellH * 0.5));
    if (steps < 1) steps = 1;
    if (steps > 16) steps = 16;
    var bestTop = 1e9;
    var s, t, sx, bottom, c0, c1, c, r, top, index;
    for (s = 1; s <= steps; s++) {
      t = s / steps;
      sx = x + (nx - x) * t;
      bottom = prevBottom + (nextBottom - prevBottom) * t;
      c0 = Math.floor((sx - L.fieldX) / cw(L));
      c1 = c0;
      r = Math.floor((bottom - 0.01 - L.fieldY) / cellH);
      if (r < 0 || r >= ROWS) continue;
      if (c0 < 0) c0 = 0;
      if (c1 >= COLS) c1 = COLS - 1;
      for (c = c0; c <= c1; c++) {
        index = r * COLS + c;
        if (state.grid[index] !== CELL.GRAY) continue;
        top = L.fieldY + r * cellH;
        if (prevBottom <= top + 0.75 && nextBottom > top && top < bestTop) bestTop = top;
      }
    }
    if (bestTop === 1e9) return null;
    return { nx: x, ny: bestTop - rad - 0.35, vy: -Math.abs(vy) };
  }

  function substepBall(state, i, dt) {
    var b = state.balls;
    var L = state.L;
    var x = b.x[i];
    var y = b.y[i];
    var vx = b.vx[i];
    var vy = b.vy[i];
    b.py[i] = y;
    var nx = x + vx * dt;
    var ny = y + vy * dt;
    var rad = state.ballR;
    var left = L.fieldX + rad;
    var right = L.fieldX + L.fieldW - rad;
    if (nx < left) { nx = left; vx = Math.abs(vx); }
    else if (nx > right) { nx = right; vx = -Math.abs(vx); }
    if (ny < rad) { ny = rad; vy = Math.abs(vy); }
    var hit = firstSolid(state, nx, ny, vx, vy);
    if (hit >= 0) {
      var broke = destroyCell(state, hit);
      var c = hit % COLS;
      var r = (hit / COLS) | 0;
      var cx = L.fieldX + (c + 0.5) * L.cell;
      var cy = L.fieldY + (r + 0.5) * L.cell;
      var half = L.cell * 0.5;
      var gap = rad + 0.35;
      if (!broke) {
        var x0 = L.fieldX + c * cw(L);
        var y0 = L.fieldY + r * ch(L);
        var penL = (nx + rad) - x0;
        var penR = (x0 + cw(L)) - (nx - rad);
        var penT = (ny + rad) - y0;
        var penB = (y0 + ch(L)) - (ny - rad);
        var side = 'l';
        var pen = penL;
        if (penR < pen) { pen = penR; side = 'r'; }
        if (penT < pen) { pen = penT; side = 't'; }
        if (penB < pen) { side = 'b'; }
        if (side === 'l') { nx = x0 - gap; vx = -Math.abs(vx); }
        else if (side === 'r') { nx = x0 + cw(L) + gap; vx = Math.abs(vx); }
        else if (side === 't') { ny = y0 - gap; vy = -Math.abs(vy); }
        else { ny = y0 + ch(L) + gap; vy = Math.abs(vy); }
      } else {
        var glance = state.speed * 0.22;
        if (Math.abs(nx - cx) > Math.abs(ny - cy)) {
          vx = -vx;
          vy += ((ny - cy) / half) * glance;
        } else {
          vy = -vy;
          vx += ((nx - cx) / half) * glance;
        }
        nx = x;
        ny = y;
      }
    }
    if (nx < left) { nx = left; vx = Math.abs(vx); }
    else if (nx > right) { nx = right; vx = -Math.abs(vx); }
    var floor = sweepGrayFloor(state, x, y, nx, ny, vy);
    if (floor) {
      nx = floor.nx;
      ny = floor.ny;
      vy = floor.vy;
    }
    var gc = Math.floor((nx - L.fieldX) / cw(L));
    var gr = Math.floor((ny - L.fieldY) / ch(L));
    if (gr >= 0 && gr < ROWS && gc >= 0 && gc < COLS && state.grid[gr * COLS + gc] === CELL.GRAY) {
      var freed = nudgeFree(state, nx, ny);
      nx = freed.x;
      ny = freed.y;
    }
    var barX0 = L.barrierX != null ? L.barrierX : 0;
    var barX1 = barX0 + (L.barrierW != null ? L.barrierW : L.canvasW);
    var barTop = L.barrierTop != null ? L.barrierTop : (L.blackBottom - L.safetyH);
    var barLimit = barTop - rad;
    var crossedBar = (y <= barLimit && ny >= barLimit) || ny > barLimit;
    var onBar = nx + rad >= barX0 && nx - rad <= barX1;
    if (state.safety > 0 && onBar && crossedBar) {
      ny = barLimit;
      vy = -Math.abs(vy);
    } else if ((state.safety <= 0 && ny > barLimit) || ny > L.canvasH) {
      killBall(state, i);
      return;
    }
    var aimed = steer(vx, vy);
    var sp = Math.sqrt(aimed.vx * aimed.vx + aimed.vy * aimed.vy) || 1;
    var keep = state.speed;
    b.vx[i] = aimed.vx / sp * keep;
    b.vy[i] = aimed.vy / sp * keep;
    b.x[i] = nx;
    b.y[i] = ny;
  }

  function bouncePaddle(state, i) {
    var b = state.balls;
    if (!b.alive[i] || b.vy[i] <= 0) return;
    var top = state.paddleTop;
    var prev = b.py[i];
    var y = b.y[i];
    var rad = state.ballR;
    if (prev > top) return;
    if (y < top - rad) return;
    var half = state.paddleW / 2;
    if (Math.abs(b.x[i] - state.paddleX) > half + rad) return;
    var offset = (b.x[i] - state.paddleX) / half;
    if (offset < -1) offset = -1;
    else if (offset > 1) offset = 1;
    var max = CONFIG.PADDLE_MAX_ANGLE * Math.PI / 180;
    var ang = -Math.PI / 2 + offset * max;
    var aimed = steer(Math.cos(ang) * state.speed, Math.sin(ang) * state.speed);
    var asp = Math.sqrt(aimed.vx * aimed.vx + aimed.vy * aimed.vy) || 1;
    b.vx[i] = aimed.vx / asp * state.speed;
    b.vy[i] = aimed.vy / asp * state.speed;
    b.y[i] = top - rad - 0.25;
  }

  function stepBalls(state, dt) {
    var n = CONFIG.SUBSTEPS;
    var sub = dt / n;
    var s, i;
    var alive = state.balls.alive;
    for (s = 0; s < n; s++) {
      for (i = 0; i < CONFIG.MAX_BALLS; i++) {
        if (!alive[i]) continue;
        substepBall(state, i, sub);
        if (alive[i]) bouncePaddle(state, i);
      }
    }
  }

  return {
    createBalls: createBalls,
    allocBall: allocBall,
    killBall: killBall,
    placeBall: placeBall,
    overlapsSolid: overlapsSolid,
    overlapsGray: overlapsGray,
    nudgeFree: nudgeFree,
    spawnBall: spawnBall,
    destroyCell: destroyCell,
    stepBalls: stepBalls,
    spawnPickup: spawnPickup,
    weightedDrop: weightedDrop,
    steer: steer
  };
});
