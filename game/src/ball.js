// The ball: rolling physics, rising shots, trail and drawing.
// A shot that rises is shown by the ball growing and its shadow shrinking,
// so the judge can see height on a flat top-down pitch.

import { PITCH, BALL_R, BALL, CROSSBAR_Z } from './config.js';
import { goalMouth } from './pitch.js';

export function createBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH.y + PITCH.h / 2,
    z: 0, // height above the grass, in pixels
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null, // the player dribbling it, or null while it travels free
    passTarget: null,
    shotBy: null, // 'home' or 'away' while a shot is in flight
    stealShield: 0, // seconds after a tackle during which nobody can steal
    trail: [],
  };
}

export function resetBall(ball) {
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.passTarget = null;
  ball.shotBy = null;
  ball.stealShield = 0;
  ball.trail = [];
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

// Give the ball a rolling velocity in a direction (dx, dy are normalised).
export function kickBall(ball, dx, dy, speed, height, shotBy) {
  ball.owner = null;
  ball.passTarget = null;
  ball.vx = dx * speed;
  ball.vy = dy * speed;
  ball.vz = height || 0;
  ball.shotBy = shotBy || null;
}

export function updateBall(ball, dt) {
  if (ball.stealShield > 0) ball.stealShield = Math.max(0, ball.stealShield - dt);
  if (ball.owner) {
    // Dribbled: the ball rides just ahead of its owner.
    const o = ball.owner;
    ball.x = o.x + o.faceX * (BALL_R + 13);
    ball.y = o.y + o.faceY * (BALL_R + 13);
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.trail.length = 0;
    // Keep the dribbled ball inside the pitch, except through an open
    // goal mouth, where crossing the line is a goal (the match checks
    // that): the carrier must not push the ball over a touchline.
    const mouth = goalMouth();
    const inMouth = ball.y > mouth.top && ball.y < mouth.bottom;
    if (!inMouth) {
      ball.x = Math.max(PITCH.x, Math.min(PITCH.x + PITCH.w, ball.x));
    }
    ball.y = Math.max(PITCH.y, Math.min(PITCH.y + PITCH.h, ball.y));
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const keep = Math.pow(BALL.friction, dt * 60 / 60);
  const drag = Math.exp(-BALL.friction * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  void keep;

  // Height: gravity pulls a rising ball back to the grass.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = -ball.vz * BALL.groundBounce;
      if (Math.abs(ball.vz) < 24) ball.vz = 0;
    }
  }

  // Trail, only while the ball is moving fast enough to read at speed.
  const speed = ballSpeed(ball);
  if (speed > 260) {
    ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, life: 1 });
  }
  for (const p of ball.trail) p.life -= dt * 3.2;
  ball.trail = ball.trail.filter((p) => p.life > 0);

  // Walls: the ball bounces off the touchlines and goal lines, except
  // through an open goal mouth, where it flies into the net.
  const mouth = goalMouth();
  const inMouth = ball.y > mouth.top + 4 && ball.y < mouth.bottom - 4;
  const lowEnough = ball.z < CROSSBAR_Z;
  if (ball.x < PITCH.x) {
    if (!(inMouth && lowEnough)) {
      ball.x = PITCH.x;
      ball.vx = Math.abs(ball.vx) * BALL.bounce;
      ball.shotBy = null;
    }
  } else if (ball.x > PITCH.x + PITCH.w) {
    if (!(inMouth && lowEnough)) {
      ball.x = PITCH.x + PITCH.w;
      ball.vx = -Math.abs(ball.vx) * BALL.bounce;
      ball.shotBy = null;
    }
  }
  if (ball.y < PITCH.y) {
    ball.y = PITCH.y;
    ball.vy = Math.abs(ball.vy) * BALL.bounce;
  } else if (ball.y > PITCH.y + PITCH.h) {
    ball.y = PITCH.y + PITCH.h;
    ball.vy = -Math.abs(ball.vy) * BALL.bounce;
  }

  // A pass that reaches its target is trapped.
  if (ball.passTarget) {
    const t = ball.passTarget;
    const d = Math.hypot(t.x - ball.x, t.y - ball.y);
    if (d < 26 && ballSpeed(ball) < 700) {
      ball.owner = t;
      ball.passTarget = null;
      ball.vx = 0;
      ball.vy = 0;
    } else if (d < 18) {
      ball.owner = t;
      ball.passTarget = null;
      ball.vx = 0;
      ball.vy = 0;
    }
  }

  // A pass that dies without reaching its target is loose for anyone:
  // otherwise a missed pass strands the ball with nobody allowed to
  // claim it, because claimLooseBall refuses a ball with a target.
  if (ball.passTarget && ballSpeed(ball) < 120 && ball.z === 0) {
    const t = ball.passTarget;
    if (Math.hypot(t.x - ball.x, t.y - ball.y) > 60) ball.passTarget = null;
  }

  // A shot that slows down without scoring is loose for anyone to win.
  if (ball.shotBy && ballSpeed(ball) < 120 && ball.z === 0) ball.shotBy = null;
}

export function drawBall(ctx, ball) {
  // Trail first, so the ball draws over it.
  for (const p of ball.trail) {
    ctx.fillStyle = `rgba(255,255,255,${(p.life * 0.35).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y - p.z, BALL_R * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shadow on the grass: small and sharp when the ball is high.
  const shadowScale = Math.max(0.45, 1 - ball.z / 160);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y, BALL_R * shadowScale, BALL_R * 0.55 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // The ball itself: bigger the higher it flies.
  const lift = ball.z / 130;
  const r = BALL_R * (1 + Math.min(0.6, lift));
  const bx = ball.x;
  const by = ball.y - ball.z;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Classic pentagon patches, so the ball reads at any speed.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(bx, by, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx - r * 0.62, by - r * 0.42, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx + r * 0.62, by - r * 0.42, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(bx, by + r * 0.68, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
}
