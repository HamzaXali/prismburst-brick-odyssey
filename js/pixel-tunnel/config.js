/*
 * PRISMBURST — Pixel Tunnel config.
 * Values marked [?] in the video rebuild prompt live here and in
 * docs/pixel-tunnel/ASSUMPTIONS.md. Nothing in this file is a measured
 * fact unless the prompt marked it [C].
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.window === root) {
    root.PB = root.PB || {};
    root.PB.PTConfig = api;
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var CELL = {
    OPEN: 0,
    OLIVE: 1,
    YELLOW: 2,
    RED: 3,
    GRAY: 4
  };

  var CONFIG = {
    CELL: 8,
    COLS: 50,
    ROWS: 50,
    /* Canvas is 52 columns. Height is computed so the empty gap under the
     * bricks is about 22% of the playfield and the paddle sits just above
     * the bottom edge (the HUD is outside the canvas). */
    CANVAS_COLS: 52,
    FIELD_TOP: 1.5,
    MARGIN_COLS: 1,
    /* Empty distance from the brick field to the paddle, as a fraction of
     * the playfield (field top to the canvas bottom). */
    GAP_RATIO: 0.22,

    BALL_SPEED_CELLS: 37.3,
    BALL_DIAMETER_CELLS: 0.77,
    PADDLE_W_CELLS: 10,
    PADDLE_H_CELLS: 1,
    PADDLE_MAX_ANGLE: 60,

    PICKUP_FALL_CELLS: 7.5,
    PICKUP_DIAMETER_CELLS: 2.4,
    SAFETY_BAR_SEC: 3.8,
    SAFETY_H_CELLS: 0.5,
    PLUS_BALLS: 3,
    MULTIPLY: 3,
    MAX_BALLS: 1000,
    SUBSTEPS: 2,

    /* [?] Chance an ordinary olive cell drops a pickup. */
    DROP_CHANCE: 0.02,
    /* [?] +3 is the most common. The rest share the remainder. */
    DROP_WEIGHTS: { plus3: 0.5, safety: 0.2, times3: 0.2, heart: 0.1 },

    /* Ali: every gray wall is immortal. Not pocket+bottom. */
    GRAY_BREAKABLE: false,
    ROSE_BAR_MODE: 'ball-loss',
    /* [?] Hearts, and the rose bar, shrink when the last ball is lost. */
    LIVES: 5,
    /* [?] Clearing the destructible field always awards this many stars. */
    WIN_STARS: 3,
    /* [?] Score is not on screen in the prompt. */
    SCORE_CELL: 10,
    SCORE_TARGET: 100,

    ROSE_Y: 0.6,
    ROSE_H: 0.5,
    /* [?] Light gray under the rose bar. The video colour was not sampled. */
    PROGRESS_COLOR: '#C8C8C8',
    /* [?] 1px gap. No video file was attached, so this is a darker sample. */
    GAP_OLIVE: '#33350D',
    GAP_GRAY: '#4E4E4E',
    GAP_YELLOW: '#8A7610',
    GAP_RED: '#7A1014',
    STAR_COLOR: '#F0C84A',
    PANEL_COLOR: '#3A3A3A',
    CATCH_SEC: 0.18,

    COLORS: {
      field: '#5D6018',
      wall: '#7B7B7B',
      black: '#181818',
      frame: '#363636',
      paddle: '#F06366',
      rose: '#964B54',
      yellow: '#EACF18',
      red: '#E11E24',
      plus3: '#21C6DB',
      times3: '#B4D243',
      heart: '#F2A0B5',
      safetyOrb: '#EE9B45'
    }
  };

  function layout() {
    var cell = CONFIG.CELL;
    var fieldX = CONFIG.MARGIN_COLS * cell;
    var fieldY = CONFIG.FIELD_TOP * cell;
    var fieldW = CONFIG.COLS * cell;
    var fieldH = CONFIG.ROWS * cell;
    var blackTop = fieldY + fieldH;
    var paddleH = CONFIG.PADDLE_H_CELLS * cell;
    var safetyH = CONFIG.SAFETY_H_CELLS * cell;
    /* Paddle, a thin gap, the barrier, then a small pad at the canvas bottom. */
    var tail = paddleH + cell * 0.35 + safetyH + cell * 0.75;
    var gap = (CONFIG.GAP_RATIO / (1 - CONFIG.GAP_RATIO)) * (fieldH + tail);
    var paddleTop = blackTop + gap;
    var barrierTop = paddleTop + paddleH + cell * 0.35;
    var blackBottom = barrierTop + safetyH;
    var canvasW = CONFIG.CANVAS_COLS * cell;
    var canvasH = Math.ceil(blackBottom + cell * 0.75);
    return {
      cell: cell,
      fieldX: fieldX,
      fieldY: fieldY,
      fieldW: fieldW,
      fieldH: fieldH,
      blackTop: blackTop,
      blackBottom: blackBottom,
      canvasW: canvasW,
      canvasH: canvasH,
      paddleTop: paddleTop,
      paddleW: CONFIG.PADDLE_W_CELLS * cell,
      paddleH: paddleH,
      speed: CONFIG.BALL_SPEED_CELLS * cell,
      ballR: CONFIG.BALL_DIAMETER_CELLS * cell * 0.5,
      pickupR: CONFIG.PICKUP_DIAMETER_CELLS * cell * 0.5,
      roseY: CONFIG.ROSE_Y * cell,
      roseH: CONFIG.ROSE_H * cell,
      safetyH: safetyH,
      /* Full canvas width, which is one cell past each side wall. */
      barrierX: 0,
      barrierW: canvasW,
      barrierTop: barrierTop
    };
  }

  /* Fit the same vertical proportions into a viewport of the given aspect.
   * The gap fraction is a share of height, so it holds on tall phones. */
  function layoutForAspect(aspectW, aspectH) {
    var base = layout();
    var viewH = 1000;
    var viewW = viewH * aspectW / aspectH;
    var sy = viewH / base.canvasH;
    var sx = viewW / base.canvasW;
    return {
      cell: base.cell * sy,
      fieldX: base.fieldX * sx,
      fieldY: base.fieldY * sy,
      fieldW: base.fieldW * sx,
      fieldH: base.fieldH * sy,
      blackTop: base.blackTop * sy,
      blackBottom: base.blackBottom * sy,
      canvasW: viewW,
      canvasH: viewH,
      paddleTop: base.paddleTop * sy,
      paddleW: base.paddleW * sx,
      paddleH: base.paddleH * sy,
      speed: base.speed * sy,
      ballR: base.ballR * sy,
      pickupR: base.pickupR * sy,
      roseY: base.roseY * sy,
      roseH: base.roseH * sy,
      safetyH: base.safetyH * sy,
      barrierX: 0,
      barrierW: viewW,
      barrierTop: base.barrierTop * sy
    };
  }

  return {
    CELL: CELL,
    CONFIG: CONFIG,
    layout: layout,
    layoutForAspect: layoutForAspect
  };
});
