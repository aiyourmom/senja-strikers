// Drawing the pitch: striped grass, white markings, penalty boxes,
// centre circle, corner arcs and the two goals with nets.
// Everything here is paint only; the rules live in match.js.

import { PITCH, GOAL_MOUTH_H, GOAL_DEPTH } from './config.js';

function goalMouthY() {
  return PITCH.y + PITCH.h / 2 - GOAL_MOUTH_H / 2;
}

export function drawPitch(ctx) {
  // Surround: dark green apron behind the stands and the pitch.
  ctx.fillStyle = '#0d5c2e';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

  // Mown stripes across the grass.
  const stripeCount = 14;
  for (let i = 0; i < stripeCount; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2fa055' : '#27924c';
    const sx = PITCH.x + (PITCH.w / stripeCount) * i;
    ctx.fillRect(sx, PITCH.y, PITCH.w / stripeCount + 1, PITCH.h);
  }

  // Pitch border.
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);

  // Halfway line and centre circle.
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  ctx.beginPath();
  ctx.moveTo(cx, PITCH.y);
  ctx.lineTo(cx, PITCH.y + PITCH.h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty boxes and six-yard boxes, both ends.
  const boxW = 150;
  const boxH = 300;
  const sixW = 62;
  const sixH = 180;
  const boxY = cy - boxH / 2;
  const sixY = cy - sixH / 2;
  for (const side of [0, 1]) {
    const bx = side === 0 ? PITCH.x : PITCH.x + PITCH.w - boxW;
    ctx.strokeRect(bx, boxY, boxW, boxH);
    const sx = side === 0 ? PITCH.x : PITCH.x + PITCH.w - sixW;
    ctx.strokeRect(sx, sixY, sixW, sixH);
    // Penalty spot and arc.
    const spotX = side === 0 ? PITCH.x + 108 : PITCH.x + PITCH.w - 108;
    ctx.beginPath();
    ctx.arc(spotX, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    if (side === 0) ctx.arc(PITCH.x + 108, cy, 92, -Math.PI / 3.2, Math.PI / 3.2);
    else ctx.arc(PITCH.x + PITCH.w - 108, cy, 92, Math.PI - Math.PI / 3.2, Math.PI + Math.PI / 3.2);
    ctx.stroke();
  }

  // Corner arcs.
  ctx.beginPath();
  ctx.arc(PITCH.x, PITCH.y, 18, 0, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w, PITCH.y, 18, Math.PI / 2, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x, PITCH.y + PITCH.h, 18, -Math.PI / 2, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.w, PITCH.y + PITCH.h, 18, Math.PI, Math.PI * 1.5);
  ctx.stroke();

  drawGoals(ctx);
}

// Both goals: white posts, a net drawn as a grid, and the mouth opening.
function drawGoals(ctx) {
  const top = goalMouthY();
  const bottom = top + GOAL_MOUTH_H;
  const cy = PITCH.y + PITCH.h / 2;

  for (const side of [0, 1]) {
    const outerX = side === 0 ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.w;
    const innerX = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
    // Net box.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    const nx = Math.min(outerX, innerX);
    ctx.fillRect(nx, top, GOAL_DEPTH, GOAL_MOUTH_H);
    // Net mesh.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let gx = nx + 6; gx < nx + GOAL_DEPTH; gx += 6) {
      ctx.beginPath();
      ctx.moveTo(gx, top);
      ctx.lineTo(gx, bottom);
      ctx.stroke();
    }
    for (let gy = top + 8; gy < bottom; gy += 9) {
      ctx.beginPath();
      ctx.moveTo(nx, gy);
      ctx.lineTo(nx + GOAL_DEPTH, gy);
      ctx.stroke();
    }
    // Posts and crossbar.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(innerX - 3, top - 3, 6, 8);
    ctx.fillRect(innerX - 3, bottom - 5, 6, 8);
    ctx.fillRect(Math.min(outerX, innerX), top - 3, GOAL_DEPTH, 5);
  }
  return cy;
}

export function goalMouth() {
  const cy = PITCH.y + PITCH.h / 2;
  return { top: cy - GOAL_MOUTH_H / 2, bottom: cy + GOAL_MOUTH_H / 2, cy };
}
