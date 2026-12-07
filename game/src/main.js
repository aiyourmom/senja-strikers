// Senja Strikers: boot and game loop.
// Wires the modules together: input, match rules, pitch, players, ball,
// crowd and screens. One frame: read input, update the match (unless a
// screenshot setup froze it), draw everything, clear the frame's presses.

import { CANVAS_W, CANVAS_H } from './config.js';
import { createInput } from './input.js';
import { createSound } from './audio.js';
import { createCrowd, drawCrowd } from './crowd.js';
import { drawPitch } from './pitch.js';
import { drawBall } from './ball.js';
import { drawPlayers } from './players.js';
import { createMatch, updateMatch } from './match.js';
import { drawHUD, drawTitleScreen, drawGoalBanner, drawFullTimeScreen } from './ui.js';
import { applyShotParam } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');

const input = createInput(canvas);
const sound = createSound();
const crowd = createCrowd();
const match = createMatch();
const isShot = applyShotParam(match);

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (!match.frozen) {
    updateMatch(match, input, sound, dt);
  } else {
    // A frozen screenshot frame still lets the crowd breathe.
    match.time += dt * 0.2;
  }
  input.endFrame();

  render();
  requestAnimationFrame(frame);
}

function render() {
  ctx.save();
  if (match.shake > 0) {
    const s = match.shake;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }

  drawPitch(ctx);
  drawCrowd(ctx, crowd, match.time, match.excitement, match.goalScorer || 'home');
  drawPlayers(ctx, match.teams, match.active, match.ball);
  drawBall(ctx, match.ball);
  drawHUD(ctx, match);

  if (match.mode === 'title') drawTitleScreen(ctx, match);
  else if (match.mode === 'goal') drawGoalBanner(ctx, match);
  else if (match.mode === 'fulltime') drawFullTimeScreen(ctx, match);

  ctx.restore();
}

// Expose the match for play-testing from the browser console.
window.senjaStrikers = { match, input, isShot };

requestAnimationFrame(frame);
