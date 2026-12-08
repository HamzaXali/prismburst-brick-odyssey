/* Pixel Tunnel: level-1 pocket, one-cell dig, immortal ring, pickups, save keys. */
'use strict';
const fs = require('fs');
const path = require('path');
const levels = require('../js/pixel-tunnel/levels.js');
const store = require('../js/pixel-tunnel/storage.js');
const game = require('../js/pixel-tunnel/game.js');
const physics = require('../js/pixel-tunnel/physics.js');
const sync = require('../js/save-sync.js');
const cfg = require('../js/pixel-tunnel/config.js');

const CELL = cfg.CELL;
const COLS = cfg.CONFIG.COLS;
const results = [];
function record(name, pass, detail) {
  results.push({ name, pass: !!pass });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail && !pass ? ' — ' + detail : ''));
}

const level = levels.buildLevel(1);
const grid = level.grid;
function at(c, r) { return grid[r * COLS + c]; }

record('at least 50 styles exist and style 1 is the olive pocket',
  levels.count() >= 50 && level.id === 1 && level.field === '#5D6018' && level.wall === '#7B7B7B' && level.grid.length === 2500);
record('field is olive inside the ring', at(25, 10) === CELL.OLIVE && at(25, 25) === CELL.OLIVE);
record('outer ring is gray', at(0, 10) === CELL.GRAY && at(49, 10) === CELL.GRAY && at(25, 0) === CELL.GRAY && at(25, 49) === CELL.GRAY);
record('top cap is gray', [12, 13, 14, 15, 16].every(c => at(c, 39) === CELL.GRAY));
record('left wall, divider, and right wall match the pocket',
  at(12, 44) === CELL.GRAY && at(14, 44) === CELL.GRAY && at(16, 39) === CELL.GRAY && at(16, 48) === CELL.GRAY);
record('passages and the join are open',
  at(13, 40) === CELL.OPEN && at(14, 40) === CELL.OPEN && at(15, 40) === CELL.OPEN &&
  at(13, 46) === CELL.OPEN && at(15, 46) === CELL.OPEN);
record('entrance is only column 13 on the bottom row',
  at(13, 49) === CELL.OPEN && at(12, 49) === CELL.GRAY && at(14, 49) === CELL.GRAY && at(15, 49) === CELL.GRAY);
record('three yellow cells and one red target',
  at(16, 43) === CELL.YELLOW && at(16, 44) === CELL.YELLOW && at(16, 45) === CELL.YELLOW && at(17, 44) === CELL.RED);

function shapeKey(g) {
  const marks = [];
  for (let r = 1; r < 49; r++) for (let c = 1; c < 49; c++) {
    const t = g[r * COLS + c];
    if (t === CELL.OLIVE) continue;
    marks.push([c, r, t]);
  }
  let minC = 99, minR = 99;
  marks.forEach(m => { if (m[0] < minC) minC = m[0]; if (m[1] < minR) minR = m[1]; });
  return marks.map(m => (m[0] - minC) + ',' + (m[1] - minR) + ':' + m[2]).join('|');
}
function canReachField(g) {
  const seen = new Uint8Array(g.length);
  const q = [];
  for (let c = 1; c < 49; c++) {
    const i = 49 * COLS + c;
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
      if (rr < 0 || cc < 0 || rr >= 50 || cc >= 50) continue;
      const j = rr * COLS + cc;
      if (!seen[j] && g[j] === CELL.OPEN) { seen[j] = 1; q.push(j); }
    }
  }
  for (let qi = 0; qi < q.length; qi++) {
    const i = q[qi];
    const r = (i / COLS) | 0;
    const c = i % COLS;
    for (let d = 0; d < 4; d++) {
      const rr = r + dirs[d][1];
      const cc = c + dirs[d][0];
      if (rr <= 0 || cc <= 0 || rr >= 49 || cc >= 49) continue;
      const t = g[rr * COLS + cc];
      if (t === CELL.OLIVE || t === CELL.YELLOW || t === CELL.RED) return true;
    }
  }
  return false;
}
const built = [];
for (let id = 1; id <= levels.count(); id++) built.push(levels.buildLevel(id));
const shapeSeen = {};
const colorSeen = {};
let shapeDup = '';
let colorDup = '';
let unsolved = '';
let grayBroke = '';
built.forEach(L => {
  const key = shapeKey(L.grid);
  if (shapeSeen[key]) shapeDup += L.id + '=' + shapeSeen[key] + ' ';
  else shapeSeen[key] = L.id;
  if (colorSeen[L.field]) colorDup += L.id + ' ';
  else colorSeen[L.field] = L.id;
  if (!canReachField(L.grid)) unsolved += L.id + ' ';
  for (let i = 0; i < L.grid.length; i++) {
    if (L.grid[i] === CELL.GRAY && levels.canBreak(L.grid, i)) grayBroke += L.id + ' ';
  }
});
record('every style is a distinct solvable layout with its own field color',
  !shapeDup && !colorDup && !unsolved && built.length >= 50, (shapeDup || colorDup || unsolved || 'count ' + built.length));
record('gray walls cannot break on any style', !grayBroke, grayBroke.slice(0, 80));

record('GRAY_BREAKABLE is false', cfg.CONFIG.GRAY_BREAKABLE === false);
record('ring, pocket, divider, and the bottom wall cannot break',
  !levels.canBreak(grid, 0 * COLS + 25) &&
  !levels.canBreak(grid, 10 * COLS + 0) &&
  !levels.canBreak(grid, 10 * COLS + 49) &&
  !levels.canBreak(grid, 49 * COLS + 0) &&
  !levels.canBreak(grid, 49 * COLS + 20) &&
  !levels.canBreak(grid, 44 * COLS + 12) &&
  !levels.canBreak(grid, 44 * COLS + 14) &&
  !levels.canBreak(grid, 39 * COLS + 13));

const L = cfg.layout();
function gapRatio(box) {
  return (box.paddleTop - box.blackTop) / (box.canvasH - box.fieldY);
}
const aspects = [[9, 16], [9, 19.5], [9, 21]];
const aspectGaps = aspects.map(function (pair) {
  return gapRatio(cfg.layoutForAspect(pair[0], pair[1]));
});
record('the empty gap is 20-25% of the playfield on 9:16, 9:19.5 and 9:21',
  aspectGaps.every(function (r) { return r >= 0.20 && r <= 0.25; }) &&
  gapRatio(L) >= 0.20 && gapRatio(L) <= 0.25 &&
  L.barrierX <= L.fieldX - L.cell &&
  L.barrierX + L.barrierW >= L.fieldX + L.fieldW + L.cell &&
  cfg.CONFIG.BALL_SPEED_CELLS === 37.3 &&
  cfg.CONFIG.PICKUP_FALL_CELLS === 7.5 &&
  cfg.CONFIG.MAX_BALLS >= 1000,
  aspectGaps.map(function (r) { return r.toFixed(3); }).join(','));

function countOpen(g) {
  let n = 0;
  for (let i = 0; i < g.length; i++) if (g[i] === CELL.OPEN) n++;
  return n;
}

function aim(match, c, r, vx, vy) {
  const b = match.state.balls;
  for (let i = 0; i < b.alive.length; i++) b.alive[i] = 0;
  match.state.live = 0;
  const i = physics.allocBall(match.state);
  physics.placeBall(
    match.state,
    i,
    L.fieldX + (c + 0.5) * 8,
    L.fieldY + (r + 0.5) * 8,
    vx,
    vy
  );
  return i;
}

const sampleIds = [1, 2, 8, 19, 33, 51].filter(id => id <= levels.count());
let sampleHeld = true;
sampleIds.forEach(id => {
  const sampled = levels.buildLevel(id);
  let grayIndex = -1;
  for (let i = 0; i < sampled.grid.length; i++) if (sampled.grid[i] === CELL.GRAY) { grayIndex = i; break; }
  const match = game.createMatch(sampled);
  match.state.grid.fill(CELL.OPEN);
  match.state.grid[grayIndex] = CELL.GRAY;
  const gc = grayIndex % COLS;
  const gr = (grayIndex / COLS) | 0;
  aim(match, gc, Math.min(48, gr + 1), 0, -400);
  for (let s = 0; s < 12; s++) match.step(1 / 60);
  if (match.state.grid[grayIndex] !== CELL.GRAY) sampleHeld = false;
});
record('a shot into a gray cell stays put on sampled styles', sampleHeld);

const dig = game.createMatch(levels.buildLevel(1));
const digTarget = 20 * COLS + 25;
for (let rr = 19; rr <= 22; rr++) {
  for (let cc = 24; cc <= 26; cc++) {
    if (rr === 20 && cc === 25) continue;
    dig.state.grid[rr * COLS + cc] = CELL.OPEN;
  }
}
const openBefore = countOpen(dig.state.grid);
aim(dig, 25, 21, 0, -dig.state.speed);
let dug = false;
for (let s = 0; s < 8 && !dug; s++) {
  dig.step(1 / 60);
  dug = dig.state.grid[digTarget] === CELL.OPEN;
}
record('a hit digs exactly one olive cell and does not grow a gray edge',
  dug && dig.state.grid[digTarget] === CELL.OPEN &&
  countOpen(dig.state.grid) === openBefore + 1 &&
  dig.state.grid[digTarget - 1] !== CELL.GRAY &&
  dig.state.grid[digTarget + 1] !== CELL.GRAY);

const ring = game.createMatch(levels.buildLevel(1));
ring.state.grid[1 * COLS + 25] = CELL.OPEN;
aim(ring, 25, 1, 0, -ring.state.speed);
for (let s = 0; s < 12; s++) ring.step(1 / 60);
record('the top ring stays gray after a hit', ring.state.grid[25] === CELL.GRAY);

const side = game.createMatch(levels.buildLevel(1));
side.state.grid[10 * COLS + 1] = CELL.OPEN;
aim(side, 1, 10, -side.state.speed, 0);
for (let s = 0; s < 12; s++) side.step(1 / 60);
record('the left ring stays gray after a hit', side.state.grid[10 * COLS] === CELL.GRAY);

function shootLone(type, fromC, fromR, vx, vy) {
  const match = game.createMatch(levels.buildLevel(1));
  match.state.grid.fill(CELL.OPEN);
  const index = 20 * COLS + 20;
  match.state.grid[index] = type;
  match.state.destructible = 1;
  match.state.destroyed = 0;
  match.state.won = false;
  aim(match, fromC, fromR, vx, vy);
  for (let s = 0; s < 24; s++) match.step(1 / 60);
  return match.state.grid[index];
}
record('a shot into a lone gray wall leaves it unchanged',
  shootLone(CELL.GRAY, 20, 21, 0, -400) === CELL.GRAY);
record('a shot still breaks a lone olive, yellow, or red cell',
  shootLone(CELL.OLIVE, 20, 21, 0, -400) === CELL.OPEN &&
  shootLone(CELL.YELLOW, 20, 21, 0, -400) === CELL.OPEN &&
  shootLone(CELL.RED, 20, 21, 0, -400) === CELL.OPEN);

function holdGray(match, c, r, vx, vy) {
  const index = r * COLS + c;
  aim(match, c, r + (vy < 0 ? 1 : -1), vx, vy);
  for (let s = 0; s < 16; s++) match.step(1 / 60);
  return match.state.grid[index] === CELL.GRAY;
}
const pocket = game.createMatch(levels.buildLevel(1));
record('shots leave the ring, pocket wall, divider, and bottom wall unchanged',
  holdGray(pocket, 25, 0, 0, -pocket.state.speed) &&
  holdGray(game.createMatch(levels.buildLevel(1)), 12, 44, 0, -400) &&
  holdGray(game.createMatch(levels.buildLevel(1)), 14, 44, 0, -400) &&
  holdGray(game.createMatch(levels.buildLevel(1)), 20, 49, 0, 400));

const bottom = game.createMatch(levels.buildLevel(1));
bottom.state.grid[48 * COLS + 20] = CELL.OPEN;
aim(bottom, 20, 48, 0, bottom.state.speed);
for (let s = 0; s < 12; s++) bottom.step(1 / 60);
record('a bottom gray cell stays gray after a hit', bottom.state.grid[49 * COLS + 20] === CELL.GRAY);

const swarm = game.createMatch(levels.buildLevel(1), { demo: true });
const grayBefore = [];
for (let i = 0; i < swarm.state.grid.length; i++) {
  if (swarm.state.grid[i] === CELL.GRAY) grayBefore.push(i);
}
game.addBalls(swarm.state, 16);
for (let s = 0; s < 240; s++) swarm.step(1 / 60);
const grayOk = grayBefore.every(function (i) { return swarm.state.grid[i] === CELL.GRAY; });
record('a swarm leaves every gray wall and still digs olive',
  grayBefore.length > 0 && grayOk && swarm.state.destroyed > 0,
  'destroyed ' + swarm.state.destroyed + ' gray ' + grayBefore.length);

const yellow = game.createMatch(levels.buildLevel(1));
yellow.state.grid[42 * COLS + 16] = CELL.OPEN;
aim(yellow, 16, 42, 0, yellow.state.speed);
let saw = false;
for (let s = 0; s < 20 && !saw; s++) {
  yellow.step(1 / 60);
  saw = yellow.state.grid[43 * COLS + 16] === CELL.OPEN;
}
const kinds = yellow.state.pickups.filter(p => p.on).map(p => p.kind);
record('breaking the top yellow cell drops the orange safety pickup',
  saw && kinds.indexOf('safety') >= 0, kinds.join(','));

const cyan = game.createMatch(levels.buildLevel(1));
physics.destroyCell(cyan.state, 44 * COLS + 16);
record('the middle yellow cell drops a cyan +3 pickup',
  cyan.state.grid[44 * COLS + 16] === CELL.OPEN &&
  cyan.state.pickups.some(p => p.on && p.kind === 'plus3'));

const beforeBalls = cyan.state.live;
game.applyPickup(cyan.state, 'plus3');
record('catching cyan adds 3 balls', cyan.state.live === beforeBalls + 3);
game.applyPickup(cyan.state, 'safety');
record('catching orange starts the safety bar', Math.abs(cyan.state.safety - cfg.CONFIG.SAFETY_BAR_SEC) < 0.001);
const beforeMul = cyan.state.live;
game.applyPickup(cyan.state, 'times3');
record('lime multiplies the balls by 3', cyan.state.live === beforeMul * 3);
cyan.state.lives = 2;
game.applyPickup(cyan.state, 'heart');
record('pink adds a life', cyan.state.lives === 3);

const fin = game.createMatch(levels.buildLevel(1));
for (let i = 0; i < fin.state.grid.length; i++) {
  if (levels.canBreak(fin.state.grid, i)) physics.destroyCell(fin.state, i);
}
const grayHeld = [];
for (let i = 0; i < fin.state.grid.length; i++) {
  if (levels.buildLevel(1).grid[i] === CELL.GRAY && fin.state.grid[i] !== CELL.GRAY) grayHeld.push(i);
}
record('clearing every destructible cell wins with 3 stars and leaves every gray wall',
  fin.state.won === true && fin.state.stars === 3 && grayHeld.length === 0, 'opened ' + grayHeld.length);

const crowd = game.createMatch(levels.buildLevel(1));
while (crowd.state.live < 700) game.addBalls(crowd.state, 3);
const spawned = crowd.state.live;
crowd.state.safety = 5;
const t0 = Date.now();
for (let s = 0; s < 60; s++) crowd.step(1 / 60);
record('700 balls step for one second without dropping',
  crowd.state.live === spawned && spawned >= 700 && Date.now() - t0 < 2000,
  'live ' + crowd.state.live + ' ms ' + (Date.now() - t0));

const mem = new Map();
global.localStorage = {
  getItem: function (k) { return mem.has(k) ? mem.get(k) : null; },
  setItem: function (k, v) { mem.set(k, String(v)); },
  removeItem: function (k) { mem.delete(k); }
};
const classic = { v: 1, coins: 42, unlocked: [1, 0, 0, 0, 0], levels: { '0-0': { best: 9, stars: 2 } }, pixelTunnel: { v: 1, unlocked: 3, current: 2, levels: { '1': { best: 10, stars: 1, cleared: true } }, settings: { findEntrance: false, sound: true } } };
mem.set('prismburst.save.v1', JSON.stringify(classic));
mem.set('prismburst.pixel-tunnel.v1', JSON.stringify({ v: 1, unlocked: 2, current: 2, levels: { '2': { best: 50, stars: 3, cleared: true } }, settings: { findEntrance: true, sound: true } }));
const loaded = store.load();
record('load merges dedicated key and classic mirror by max progress',
  loaded.unlocked === 3 && loaded.levels['1'].best === 10 && loaded.levels['2'].stars === 3);
const saved = store.save(loaded);
const after = JSON.parse(mem.get('prismburst.save.v1'));
record('mirror keeps classic coins and levels', after.coins === 42 && after.levels['0-0'].stars === 2 && after.pixelTunnel.unlocked === saved.unlocked);
record('dedicated key is prismburst.pixel-tunnel.v1', mem.get(store.KEY) && store.CLASSIC_KEY === 'prismburst.save.v1');
const src = fs.readFileSync(path.join(__dirname, '../js/pixel-tunnel/storage.js'), 'utf8');
record('tunnel storage never removes the classic save', !/removeItem\(\s*['"]prismburst\.save\.v1['"]\s*\)/.test(src) && !src.includes('localStorage.clear'));

const merged = sync.mergeProgress(
  { v: 1, coins: 1, unlocked: [1, 0, 0, 0, 0], levels: {}, owned: { ball: ['classic'], paddle: ['classic'] }, equipped: { ball: 'classic', paddle: 'classic' }, settings: { sound: true, vibration: true, shake: true }, daily: { last: null, streak: 0 }, missions: { date: null, list: [] }, stats: { bricks: 0, played: 0, cleared: 0 }, last: null, pixelTunnel: { unlocked: 4, current: 4, levels: { '3': { best: 80, stars: 2, cleared: true } }, settings: { sound: true, findEntrance: false } } },
  { v: 1, coins: 9, unlocked: [1, 0, 0, 0, 0], levels: {}, owned: { ball: ['classic'], paddle: ['classic'] }, equipped: { ball: 'classic', paddle: 'classic' }, settings: { sound: true, vibration: true, shake: true }, daily: { last: null, streak: 0 }, missions: { date: null, list: [] }, stats: { bricks: 0, played: 0, cleared: 0 }, last: null, pixelTunnel: { unlocked: 2, current: 1, levels: { '3': { best: 20, stars: 1, cleared: false } }, settings: { sound: true, findEntrance: false } } },
  '2026-01-01T00:00:00.000Z',
  '2026-06-01T00:00:00.000Z'
);
record('cloud merge keeps the better tunnel score and classic coins',
  merged.save.pixelTunnel.unlocked === 4 && merged.save.pixelTunnel.levels['3'].best === 80 && merged.save.pixelTunnel.levels['3'].cleared === true && merged.save.coins === 9);

const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
record('version stays 1.6.0 / versionCode 11', pkg.version === '1.6.0' && pkg.androidVersionCode === 11);
const unlock = store.record(store.defaults(), 1, 20, 3, true);
record('clearing style 1 unlocks style 2 and keeps later styles locked',
  unlock.unlocked === 2 && unlock.levels['1'].cleared === true && unlock.levels['3'] == null);

function dropOntoBarrier(styleId) {
  const match = game.createMatch(levels.buildLevel(styleId), { demo: false });
  match.state.safety = cfg.CONFIG.SAFETY_BAR_SEC;
  const bar = match.state.L.blackBottom - match.state.L.safetyH;
  const b = match.state.balls;
  physics.placeBall(match.state, 0, match.state.L.fieldX + 80, bar - match.state.ballR - 2, 0, match.state.speed);
  let minVy = 0;
  let escaped = false;
  for (let s = 0; s < 40; s++) {
    match.step(1 / 60);
    if (!b.alive[0]) return { alive: false, y: b.y[0], safety: match.state.safety };
    if (b.vy[0] < minVy) minVy = b.vy[0];
    if (b.y[0] > bar) escaped = true;
  }
  return { alive: true, escaped: escaped, bounced: minVy < 0, safetyLeft: match.state.safety, y: b.y[0] };
}
function droppedWithoutBarrier(styleId) {
  const match = game.createMatch(levels.buildLevel(styleId), { demo: false });
  const bar = match.state.L.blackBottom - match.state.L.safetyH;
  physics.placeBall(match.state, 0, match.state.L.fieldX + 80, bar - match.state.ballR - 2, 0, match.state.speed);
  for (let s = 0; s < 40; s++) match.step(1 / 60);
  return match.state.lives < 5;
}
const barrier = dropOntoBarrier(1);
record('the safety bar bounces a falling ball and stays up while the timer runs',
  barrier.alive && barrier.bounced && !barrier.escaped && barrier.safetyLeft > 2,
  JSON.stringify(barrier));
const barrier2 = dropOntoBarrier(12);
record('the safety bar works the same on another style',
  barrier2.alive && barrier2.bounced && !barrier2.escaped && barrier2.safetyLeft > 2,
  JSON.stringify(barrier2));
record('with the safety bar off, that same drop is lost',
  droppedWithoutBarrier(1) && droppedWithoutBarrier(12));

const fresh = game.createMatch(levels.buildLevel(1));
record('a restarted style begins with the safety bar off', fresh.state.safety === 0);
fresh.state.safety = 3;
for (let s = 0; s < 30; s++) fresh.step(1 / 60);
record('hits do not spend the safety bar early', fresh.state.safety > 2);

const wall = game.createMatch(levels.buildLevel(1));
wall.state.grid.fill(CELL.OPEN);
const wallIndex = 20 * COLS + 20;
wall.state.grid[wallIndex] = CELL.GRAY;
const cellTop = wall.state.L.fieldY + 20 * 8;
aim(wall, 20, 19, 0, wall.state.speed);
let crossed = false;
for (let s = 0; s < 30; s++) {
  wall.step(1 / 60);
  if (wall.state.balls.y[0] > cellTop + 8) crossed = true;
}
record('a ball that hits a gray wall bounces back and does not pass through',
  wall.state.grid[wallIndex] === CELL.GRAY && !crossed && wall.state.balls.y[0] < cellTop,
  'y ' + wall.state.balls.y[0] + ' top ' + cellTop);

function clearBalls(state) {
  const b = state.balls;
  for (let i = 0; i < b.alive.length; i++) {
    if (b.alive[i]) physics.killBall(state, i);
  }
}
function dropAt(x, speed) {
  const match = game.createMatch(levels.buildLevel(1));
  clearBalls(match.state);
  match.state.safety = 8;
  const bar = match.state.L.barrierTop;
  const i = physics.spawnBall(match.state, x, bar - match.state.ballR - 3, 0, speed);
  let escaped = false;
  let bounced = false;
  for (let s = 0; s < 24; s++) {
    physics.stepBalls(match.state, 1 / 60);
    if (!match.state.balls.alive[i]) return { alive: false, escaped: true, bounced: false };
    if (match.state.balls.vy[i] < 0) bounced = true;
    if (match.state.balls.y[i] > bar) escaped = true;
  }
  return { alive: true, escaped: escaped, bounced: bounced, y: match.state.balls.y[i] };
}
const leftX = L.fieldX + L.cell + L.ballR;
const rightX = L.fieldX + L.fieldW - L.cell - L.ballR;
const midX = L.fieldX + L.fieldW / 2;
const edgeDrops = [leftX, midX, rightX].map(function (x) {
  return { slow: dropAt(x, L.speed), fast: dropAt(x, L.speed * 8) };
});
record('the barrier blocks the leftmost, center, and rightmost inner balls, including fast ones',
  edgeDrops.every(function (row) {
    return row.slow.alive && row.slow.bounced && !row.slow.escaped && row.fast.alive && row.fast.bounced && !row.fast.escaped;
  }),
  JSON.stringify(edgeDrops));

const ledge = game.createMatch(levels.buildLevel(1));
clearBalls(ledge.state);
ledge.state.destructible = 1e9;
const capTop = ledge.state.L.fieldY + 39 * 8;
game.spawnCluster(ledge.state, ledge.state.L.fieldX + 13.5 * 8, ledge.state.L.fieldY + 38.5 * 8, 3);
game.spawnCluster(ledge.state, ledge.state.L.fieldX + 13.5 * 8, ledge.state.L.fieldY + 39.5 * 8, 3);
let insideWall = false;
let fellThrough = false;
const born = [];
const prevY = [];
function centerGray(state, i) {
  const bx = state.balls.x[i];
  const by = state.balls.y[i];
  const L = state.L;
  if (bx < L.fieldX || by < L.fieldY || bx >= L.fieldX + L.fieldW || by >= L.fieldY + L.fieldH) return false;
  const c = Math.floor((bx - L.fieldX) / L.cell);
  const r = Math.floor((by - L.fieldY) / L.cell);
  if (r < 0 || c < 0 || r >= 50 || c >= 50) return false;
  return state.grid[r * 50 + c] === CELL.GRAY;
}
for (let i = 0; i < ledge.state.balls.alive.length; i++) {
  if (!ledge.state.balls.alive[i]) continue;
  born.push(i);
  prevY.push(ledge.state.balls.y[i]);
  if (centerGray(ledge.state, i) || ledge.state.balls.y[i] > capTop) insideWall = true;
}
for (let s = 0; s < 180 && !insideWall && !fellThrough; s++) {
  physics.stepBalls(ledge.state, 1 / 60);
  for (let n = 0; n < born.length; n++) {
    const i = born[n];
    if (!ledge.state.balls.alive[i]) continue;
    const bx = ledge.state.balls.x[i];
    const by = ledge.state.balls.y[i];
    if (centerGray(ledge.state, i)) insideWall = true;
    const overCap = bx >= ledge.state.L.fieldX + 12 * 8 && bx <= ledge.state.L.fieldX + 17 * 8;
    if (prevY[n] <= capTop && by > capTop + 2 && overCap) fellThrough = true;
    prevY[n] = by;
  }
}
record('spawned multi-balls leave a gray ledge and never sit inside a wall',
  born.length >= 6 && !insideWall && !fellThrough && ledge.state.grid[39 * COLS + 13] === CELL.GRAY,
  'born ' + born.length + ' inside ' + insideWall + ' through ' + fellThrough);

const settled = store.save(store.load());
const snapTunnel = mem.get('prismburst.pixel-tunnel.v1');
const snapClassic = mem.get('prismburst.save.v1');
global.PRISMBURST_TEST_UNLOCK_ALL = true;
const viewed = store.forPlay(settled);
store.save(store.load());
global.PRISMBURST_TEST_UNLOCK_ALL = false;
const viewedOff = store.forPlay(store.load());
record('the test unlock is read-time only and the release path leaves it off',
  viewed.unlocked === 51 && viewedOff.unlocked === settled.unlocked && settled.unlocked < 51 &&
  mem.get('prismburst.pixel-tunnel.v1') === snapTunnel &&
  mem.get('prismburst.save.v1') === snapClassic &&
  !fs.readFileSync(path.join(__dirname, '../js/build-flags.js'), 'utf8').includes('testUnlockAll: true') &&
  !fs.readFileSync(path.join(__dirname, '../.github/workflows/android-release.yml'), 'utf8').includes('--test-unlock-all'));

const timed = game.createMatch(levels.buildLevel(1));
timed.state.safety = 10;
game.applyPickup(timed.state, 'safety');
const safetyReset = Math.abs(timed.state.safety - cfg.CONFIG.SAFETY_BAR_SEC) < 0.001;
timed.state.lives = 3;
const livesBeforeHeart = timed.state.lives;
game.applyPickup(timed.state, 'heart');
const heartAddsLife = timed.state.lives === Math.min(timed.state.maxLives, livesBeforeHeart + 1);
const heartSkipsBar = Math.abs(timed.state.safety - cfg.CONFIG.SAFETY_BAR_SEC) < 0.001;
game.spendSafety(timed.state, 3.8);
record('a safety pickup resets the bar to 3.8s and a heart adds a life only',
  safetyReset && heartAddsLife && heartSkipsBar && timed.state.safety === 0);
const beforePlus = timed.state.live;
game.applyPickup(timed.state, 'plus3');
record('a +3 pickup adds exactly 3 balls', timed.state.live === beforePlus + 3);

const life = game.createMatch(levels.buildLevel(1));
clearBalls(life.state);
physics.placeBall(life.state, physics.allocBall(life.state), life.state.L.fieldX + 40, life.state.L.barrierTop + 20, 0, 50);
life.step(1 / 60);
record('losing the last ball costs one heart and serves the next',
  life.state.lives === cfg.CONFIG.LIVES - 1 && life.state.live === 1);

const aimed = physics.steer(0, 200);
const ang = Math.atan2(Math.abs(aimed.vy), Math.abs(aimed.vx)) * 180 / Math.PI;
record('velocity stays at least 15 degrees off both axes', ang >= 14.9 && ang <= 75.1, ang.toFixed(2));

const phone = cfg.layoutForView(1080, 2340);
const phoneDpr = cfg.layoutForView(1080 * 3, 2340 * 3);
record('a tall phone layout gives the barrier the real stage width',
  phone.barrierX === 0 && phone.barrierW === phone.canvasW && phone.canvasW === 1080 &&
  phoneDpr.barrierW === phoneDpr.canvasW && phoneDpr.canvasW === 3240 &&
  (phone.paddleTop - phone.blackTop) / (phone.canvasH - phone.fieldY) >= 0.20 &&
  (phone.paddleTop - phone.blackTop) / (phone.canvasH - phone.fieldY) <= 0.25);

const passed = results.filter(r => r.pass).length;
console.log('\n' + passed + '/' + results.length + ' passed');
if (passed !== results.length) process.exit(1);
