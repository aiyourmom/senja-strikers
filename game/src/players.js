// The two teams: formations, movement, pressing AI, keepers and drawing.
// Home is Senja FC (blue, attacks right); away is Ember Rovers (red,
// attacks left). Five a side including the keeper, so the pitch reads.

import { PITCH, PLAYER_R, BALL_R, SPEED, TEAMS } from './config.js';
import { ballSpeed } from './ball.js';

// Formation spots as fractions of the pitch, from the team's own goal.
// [role, x fraction, y fraction]
const FORMATION = [
  ['GK', 0.03, 0.5],
  ['DF', 0.26, 0.22],
  ['DF', 0.26, 0.78],
  ['MF', 0.48, 0.5],
  ['FW', 0.68, 0.5],
];

function makePlayer(team, role, fx, fy, num, attacksRight) {
  const x = attacksRight
    ? PITCH.x + PITCH.w * fx
    : PITCH.x + PITCH.w * (1 - fx);
  return {
    team,
    role,
    num,
    x,
    y: PITCH.y + PITCH.h * fy,
    vx: 0,
    vy: 0,
    faceX: attacksRight ? 1 : -1,
    faceY: 0,
    home: team === 'home',
    speed: role === 'GK' ? SPEED.keeper : SPEED.ai,
    stealCooldown: 0,
    diving: 0,
    homeX: x,
    homeY: PITCH.y + PITCH.h * fy,
  };
}

export function createTeams() {
  const home = FORMATION.map(([role, fx, fy], i) => makePlayer('home', role, fx, fy, i + 1, true));
  const away = FORMATION.map(([role, fx, fy], i) => makePlayer('away', role, fx, fy, i + 1, false));
  return { home, away };
}

export function resetPositions(teams, ball, kickoffTeam) {
  const all = [...teams.home, ...teams.away];
  for (const p of all) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.faceX = p.home ? 1 : -1;
    p.faceY = 0;
    p.stealCooldown = 0;
    p.diving = 0;
  }
  // Kick-off: the taker's forward stands just behind the ball.
  const takers = kickoffTeam === 'home' ? teams.home : teams.away;
  const fw = takers.find((p) => p.role === 'FW');
  const mf = takers.find((p) => p.role === 'MF');
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  fw.x = cx - (kickoffTeam === 'home' ? 26 : -26);
  fw.y = cy;
  mf.x = cx - (kickoffTeam === 'home' ? 70 : -70);
  mf.y = cy + 40;
  ball.x = cx;
  ball.y = cy;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = fw;
  ball.passTarget = null;
  ball.shotBy = null;
  ball.trail = [];
}

function clampToPitch(p, margin) {
  const m = margin || 0;
  p.x = Math.max(PITCH.x + m, Math.min(PITCH.x + PITCH.w - m, p.x));
  p.y = Math.max(PITCH.y + m, Math.min(PITCH.y + PITCH.h - m, p.y));
}

function moveToward(p, tx, ty, speed, dt) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) {
    p.vx = 0;
    p.vy = 0;
    return;
  }
  const step = Math.min(d, speed * dt);
  p.x += (dx / d) * step;
  p.y += (dy / d) * step;
  p.vx = (dx / d) * speed;
  p.vy = (dy / d) * speed;
  p.faceX = dx / d;
  p.faceY = dy / d;
}

// The controlled player is the home outfield player nearest the ball.
// Called every frame so control follows the play, not a fixed shirt.
export function pickActivePlayer(teams, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of teams.home) {
    if (p.role === 'GK') continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

// Opponent AI: the nearest outfield player presses the ball carrier, the
// next one cuts the passing lane, the rest hold their formation shape,
// shifted toward the ball. Keepers track the ball along their line and
// dive at a close shot.
export function updateOpponents(teams, ball, dt) {
  const carrier = ball.owner;
  const carrierHome = carrier ? carrier.home : null;

  for (const p of teams.away) {
    if (p.stealCooldown > 0) p.stealCooldown -= dt;
    if (p.diving > 0) p.diving -= dt;
    if (p.role === 'GK') {
      updateKeeper(p, ball, false, dt);
      continue;
    }
    const distToBall = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (carrierHome === true) {
      // Press: closest defender hunts the carrier, second cuts the lane.
      const mates = teams.away.filter((q) => q.role !== 'GK');
      const sorted = [...mates].sort(
        (a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y),
      );
      if (sorted[0] === p) {
        moveToward(p, ball.x, ball.y, SPEED.ai * 1.12, dt);
      } else if (sorted[1] === p) {
        const laneX = ball.x + (PITCH.x + PITCH.w / 2 - ball.x) * 0.35;
        moveToward(p, laneX, ball.y, SPEED.ai * 0.9, dt);
      } else {
        moveToward(p, p.homeX + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.25, p.homeY, SPEED.ai * 0.7, dt);
      }
    } else {
      // Away have the ball: push up in support, staying goal-side.
      moveToward(p, p.homeX + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.45, p.homeY + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.2, SPEED.ai * 0.75, dt);
    }
    clampToPitch(p, PLAYER_R);
    // A press that reaches the carrier wins the ball back.
    if (carrierHome === true && distToBall < PLAYER_R + 12 && p.stealCooldown <= 0 && !ball.shotBy) {
      stealBall(p, ball);
    }
  }
}

// Home outfield players without the ball find space: they drift toward
// open grass ahead of the ball when Senja have it, and track back to
// goal-side spots when Ember have it.
export function updateTeammates(teams, ball, active, dt) {
  const carrier = ball.owner;
  for (const p of teams.home) {
    if (p.role === 'GK') {
      updateKeeper(p, ball, true, dt);
      continue;
    }
    if (p === active) continue;
    if (carrier && carrier.home) {
      const ahead = carrier.faceX > 0 ? 1 : -1;
      const tx = p.homeX + ahead * 90 + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.3;
      const ty = p.homeY + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.25;
      moveToward(p, tx, ty, SPEED.ai * 0.72, dt);
    } else {
      moveToward(p, p.homeX + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.2, p.homeY, SPEED.ai * 0.7, dt);
    }
    clampToPitch(p, PLAYER_R);
  }
}

function updateKeeper(p, ball, isHome, dt) {
  const goalX = isHome ? PITCH.x + 14 : PITCH.x + PITCH.w - 14;
  const cy = PITCH.y + PITCH.h / 2;
  // Stay on the line, shading toward the ball's height on the pitch.
  const targetY = cy + (ball.y - cy) * 0.45;
  const ty = Math.max(cy - 95, Math.min(cy + 95, targetY));
  if (p.diving > 0) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    clampToPitch(p, PLAYER_R);
    return;
  }
  moveToward(p, goalX, ty, SPEED.keeper, dt);
  p.x = goalX;

  // Dive at a shot flying toward this goal from close range.
  if (ball.shotBy && !ball.owner) {
    const towardHome = ball.vx < -80;
    const towardAway = ball.vx > 80;
    const threatens = (isHome && towardHome) || (!isHome && towardAway);
    const close = Math.abs(ball.x - goalX) < 330;
    if (threatens && close && ball.z < 60) {
      const reach = Math.sign(ball.y - p.y) || 1;
      p.vx = (isHome ? -1 : 1) * 60;
      p.vy = reach * 320;
      p.diving = 0.55;
    }
  }
}

function stealBall(defender, ball) {
  const carrier = ball.owner;
  if (!carrier) return;
  ball.owner = null;
  ball.passTarget = null;
  ball.vx = (Math.random() - 0.5) * 160;
  ball.vy = (Math.random() - 0.5) * 160;
  ball.x = carrier.x + (defender.x - carrier.x) * 0.4;
  ball.y = carrier.y + (defender.y - carrier.y) * 0.4;
  defender.stealCooldown = 1.1;
}

// Anyone near a loose ball claims it.
export function claimLooseBall(teams, ball, dt) {
  if (ball.owner || ball.passTarget || ball.shotBy) return;
  if (ballSpeed(ball) > 240 || ball.z > 4) return;
  const all = [...teams.home, ...teams.away];
  for (const p of all) {
    if (Math.hypot(p.x - ball.x, p.y - ball.y) < PLAYER_R + BALL_R + 4) {
      ball.owner = p;
      ball.vx = 0;
      ball.vy = 0;
      return;
    }
  }
  void dt;
}

export function drawPlayers(ctx, teams, active, ball) {
  const all = [...teams.away, ...teams.home];
  for (const p of all) {
    drawPlayer(ctx, p, active, ball);
  }
}

function drawPlayer(ctx, p, active, ball) {
  const team = TEAMS[p.team];
  const isActive = p === active;
  const hasBall = ball.owner === p;

  // Ring under the controlled player, so the eye finds them at once.
  if (isActive) {
    ctx.strokeStyle = 'rgba(255,210,62,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 7, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + PLAYER_R * 0.8, PLAYER_R * 0.95, PLAYER_R * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  // Body: kit circle with trim ring and shirt number.
  const stretch = p.diving > 0 ? 1.35 : 1;
  ctx.fillStyle = team.kit;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, PLAYER_R * stretch, PLAYER_R, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.trim;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y + 0.5);

  // Facing tick and keeper gloves.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + p.faceX * (PLAYER_R + 5), p.y + p.faceY * (PLAYER_R + 5));
  ctx.stroke();
  if (p.role === 'GK') {
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(p.x - 6, p.y - 10, 3.5, 0, Math.PI * 2);
    ctx.arc(p.x + 6, p.y - 10, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  if (hasBall) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 3, 0, Math.PI * 2);
    ctx.stroke();
  }
}
