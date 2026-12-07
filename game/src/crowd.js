// The crowd in the stands around the pitch.
// Each spectator is a coloured dot with a home seat; when their team
// scores they jump and wave, and when the other team scores they sink.
// Drawn before the players, so the pitch stays the star of the picture.

import { CANVAS_W, CANVAS_H, PITCH } from './config.js';

const CROWD_COLOURS = ['#ffd23e', '#ffffff', '#7ec8ff', '#ff9d7a', '#b8ff9d', '#ffb3e6', '#ffe9a8'];

export function createCrowd() {
  const crowd = { fans: [] };
  let seed = 20261207;
  function rand() {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  }

  // Four stands: top, bottom, left and right of the pitch.
  const stands = [
    { x0: 8, y0: 70, x1: CANVAS_W - 8, y1: 94, step: 13 }, // top
    { x0: 8, y0: 698, x1: CANVAS_W - 8, y1: 714, step: 13 }, // bottom
    { x0: 8, y0: 100, x1: 52, y1: CANVAS_H - 8, step: 13 }, // left
    { x0: CANVAS_W - 52, y0: 100, x1: CANVAS_W - 8, y1: CANVAS_H - 8, step: 13 }, // right
  ];
  for (const stand of stands) {
    for (let y = stand.y0 + 4; y <= stand.y1; y += 9) {
      for (let x = stand.x0 + 4; x <= stand.x1; x += stand.step) {
        crowd.fans.push({
          x: x + (rand() - 0.5) * 5,
          y: y + (rand() - 0.5) * 3,
          r: 2.6 + rand() * 1.6,
          colour: CROWD_COLOURS[Math.floor(rand() * CROWD_COLOURS.length)],
          phase: rand() * Math.PI * 2,
          speed: 2 + rand() * 3,
          // Which end they cheer for: fans near the left half back Senja.
          side: x < CANVAS_W / 2 ? 'home' : 'away',
        });
      }
    }
  }
  return crowd;
}

// excitement: 0 = calm, 1 = roaring after a goal. side: which team scored.
export function drawCrowd(ctx, crowd, time, excitement, side) {
  for (const fan of crowd.fans) {
    let lift = Math.sin(time * fan.speed + fan.phase) * 0.8;
    let colour = fan.colour;
    if (excitement > 0) {
      if (fan.side === side) {
        // Scoring team's fans jump high and wave bright colours.
        lift = -Math.abs(Math.sin(time * 14 + fan.phase)) * 9 * excitement;
        colour = fan.colour === '#ffffff' ? '#ffd23e' : fan.colour;
      } else {
        lift = 1.5;
      }
    }
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(fan.x, fan.y + lift, fan.r, 0, Math.PI * 2);
    ctx.fill();
  }
}
