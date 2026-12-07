// Match rules: kick-off, the clock, goals, full time and restarts.
// Also the player's own actions: passing to a team-mate, shooting with
// a rising ball, and sprinting on a stamina budget.

import {
  PITCH,
  PLAYER_R,
  SPEED,
  STAMINA,
  MATCH_SECONDS,
  GOAL_BANNER_SECONDS,
  CROSSBAR_Z,
} from './config.js';
import { createBall, resetBall, kickBall } from './ball.js';
import { createTeams, resetPositions, pickActivePlayer, updateOpponents, updateTeammates, claimLooseBall } from './players.js';
import { goalMouth } from './pitch.js';
import { updateBall } from './ball.js';

export function createMatch() {
  const match = {
    mode: 'title', // title | playing | goal | fulltime
    scoreHome: 0,
    scoreAway: 0,
    clock: MATCH_SECONDS, // seconds left, counts down only while playing
    goalTimer: 0,
    goalScorer: null, // 'home' | 'away' | null
    kickoffTeam: 'home',
    winner: null, // 'home' | 'away' | 'draw'
    stamina: STAMINA.max,
    charge: 0, // 0..1 while a shot is being charged
    charging: false,
    shake: 0,
    excitement: 0, // crowd excitement, 0..1
    time: 0, // animation clock, always advances
    frozen: false, // screenshot setups freeze the match for a still frame
    ball: createBall(),
    teams: createTeams(),
    active: null,
  };
  match.active = pickActivePlayer(match.teams, match.ball);
  return match;
}

export function startMatch(match) {
  match.mode = 'playing';
  match.scoreHome = 0;
  match.scoreAway = 0;
  match.clock = MATCH_SECONDS;
  match.goalTimer = 0;
  match.goalScorer = null;
  match.winner = null;
  match.stamina = STAMINA.max;
  match.charge = 0;
  match.charging = false;
  match.kickoffTeam = 'home';
  match.excitement = 0;
  resetPositions(match.teams, match.ball, 'home');
  match.active = pickActivePlayer(match.teams, match.ball);
}

function doKickoff(match, team) {
  match.kickoffTeam = team;
  resetPositions(match.teams, match.ball, team);
  match.active = pickActivePlayer(match.teams, match.ball);
  match.mode = 'playing';
}

function goalScored(match, side) {
  if (side === 'home') match.scoreHome += 1;
  else match.scoreAway += 1;
  match.goalScorer = side;
  match.mode = 'goal';
  match.goalTimer = GOAL_BANNER_SECONDS;
  match.excitement = 1;
  match.shake = 14;
  match.charge = 0;
  match.charging = false;
}

function fullTime(match) {
  match.mode = 'fulltime';
  match.clock = 0;
  match.winner =
    match.scoreHome > match.scoreAway ? 'home' : match.scoreAway > match.scoreHome ? 'away' : 'draw';
  match.excitement = match.winner === 'draw' ? 0.3 : 0.7;
}

function clockText(match) {
  const s = Math.max(0, Math.ceil(match.clock));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Aim: toward the mouse when it was moved recently, else the direction
// the controlled player is facing (or moving).
function aimDirection(match, input) {
  const carrier = match.ball.owner;
  const from = carrier || match.active;
  if (!from) return { x: 1, y: 0 };
  const mouseFresh = input.mouseMovedAt > 0 && performance.now() - input.mouseMovedAt < 4000;
  if (mouseFresh) {
    const dx = input.mouse.x - from.x;
    const dy = input.mouse.y - from.y;
    if (Math.hypot(dx, dy) > 24) {
      const len = Math.hypot(dx, dy);
      return { x: dx / len, y: dy / len };
    }
  }
  const dir = input.moveDir();
  if (dir) return dir;
  return { x: from.faceX, y: from.faceY };
}

// Pass to the team-mate best aligned with the aim: the ball travels to
// them, so a pass shapes a move instead of chasing the ball.
function doPass(match, input) {
  const carrier = match.ball.owner;
  if (!carrier || !carrier.home) return false;
  const aim = aimDirection(match, input);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of match.teams.home) {
    if (mate === carrier || mate.role === 'GK') continue;
    const dx = mate.x - carrier.x;
    const dy = mate.y - carrier.y;
    const d = Math.hypot(dx, dy);
    if (d < 1) continue;
    const align = (dx * aim.x + dy * aim.y) / d;
    const score = align * 2 - d / 900;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return false;
  // Lead the receiver a touch, so the pass arrives where they run to.
  // The lead is short: the receiver turns to meet the ball once the
  // pass is away, so a long lead overshoots and the ball flies past them.
  const lead = 0.12;
  const tx = best.x + best.vx * lead;
  const ty = best.y + best.vy * lead;
  const dx = tx - match.ball.x;
  const dy = ty - match.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  // kickBall clears passTarget, so the target must be set AFTER the kick:
  // otherwise the trap in updateBall never sees it and the pass is loose.
  kickBall(match.ball, dx / d, dy / d, SPEED.pass, 0, null);
  match.ball.passTarget = best;
  return true;
}

// Shoot toward the goal the team attacks (or the mouse, when it points
// near a goal): the ball rises, so a hard shot visibly lifts off the grass.
function doShoot(match, input, power) {
  const carrier = match.ball.owner;
  if (!carrier || !carrier.home) return false;
  const mouth = goalMouth();
  // Aim past the goal line, into the net. The carrier can dribble right
  // up to the line with the ball 22 px ahead of them, so aiming at the
  // line itself would put the target BEHIND the ball and the shot would
  // fly backwards into our own goal. The target is always ahead of the
  // ball, whatever the mouse says.
  let tx = PITCH.x + PITCH.w + 30;
  let ty = mouth.cy;
  // mouseMovedAt starts at 0 (never moved): a phantom aim from the
  // canvas centre would send passes and shots the wrong way.
  const mouseFresh = input.mouseMovedAt > 0 && performance.now() - input.mouseMovedAt < 4000;
  if (mouseFresh) {
    // If the mouse points at the attacking third, aim at the mouse.
    if (input.mouse.x > PITCH.x + PITCH.w * 0.62) {
      tx = input.mouse.x;
      ty = Math.max(mouth.top + 12, Math.min(mouth.bottom - 12, input.mouse.y));
    }
  }
  tx = Math.max(tx, match.ball.x + 40);
  const dx = tx - match.ball.x;
  const dy = ty - match.ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = SPEED.shotBase + SPEED.shotCharge * power;
  const height = 110 + 190 * power;
  kickBall(match.ball, dx / d, dy / d, speed, height, 'home');
  return true;
}

export function updateMatch(match, input, sound, dt) {
  match.time += dt;
  if (match.shake > 0) match.shake = Math.max(0, match.shake - dt * 26);
  if (match.excitement > 0 && match.mode !== 'goal' && match.mode !== 'fulltime') {
    match.excitement = Math.max(0, match.excitement - dt * 0.25);
  }

  if (match.mode === 'title') {
    if (input.wasPressed('start')) {
      sound.unlock();
      sound.click();
      startMatch(match);
    }
    return;
  }

  if (match.mode === 'fulltime') {
    if (input.wasPressed('restart')) {
      sound.unlock();
      sound.click();
      startMatch(match);
    }
    return;
  }

  if (match.mode === 'goal') {
    match.goalTimer -= dt;
    if (match.goalTimer <= 0) {
      match.excitement = 0;
      doKickoff(match, match.goalScorer === 'home' ? 'away' : 'home');
    }
    return;
  }

  // Playing.
  match.clock -= dt;
  if (match.clock <= 0) {
    match.clock = 0;
    sound.whistle(2);
    fullTime(match);
    return;
  }

  // Who has the ball, and who do we control?
  match.active = pickActivePlayer(match.teams, match.ball);
  const active = match.active;
  const carrier = match.ball.owner;

  // Move the controlled player.
  const dir = input.moveDir();
  const sprinting = input.isDown('sprint') && dir && match.stamina > 1;
  if (active) {
    const speed = sprinting ? SPEED.sprint : SPEED.walk;
    if (dir) {
      active.x += dir.x * speed * dt;
      active.y += dir.y * speed * dt;
      active.faceX = dir.x;
      active.faceY = dir.y;
      active.vx = dir.x * speed;
      active.vy = dir.y * speed;
    } else {
      active.vx = 0;
      active.vy = 0;
    }
    const m = PLAYER_R;
    active.x = Math.max(PITCH.x + m, Math.min(PITCH.x + PITCH.w - m, active.x));
    active.y = Math.max(PITCH.y + m, Math.min(PITCH.y + PITCH.h - m, active.y));
  }

  // Stamina: sprint drains, ordinary play refills.
  if (sprinting) match.stamina = Math.max(0, match.stamina - STAMINA.drain * dt);
  else match.stamina = Math.min(STAMINA.max, match.stamina + STAMINA.refill * dt);

  // Pass on Space, or a quick click toward a team-mate.
  if (input.wasPressed('pass')) {
    if (doPass(match, input)) sound.kick(false);
  }

  // Shoot: hold K (or the mouse) to charge, release to strike.
  const shootHeld = input.isDown('shoot') || input.shotCharging;
  if (carrier && carrier.home && shootHeld && !match.charging) {
    match.charging = true;
    match.charge = 0;
  }
  if (match.charging) {
    if (shootHeld) {
      match.charge = Math.min(1, match.charge + dt * 1.4);
    } else {
      if (doShoot(match, input, match.charge)) sound.kick(true);
      match.charging = false;
      match.charge = 0;
    }
  }
  // A quick mouse click (under 0.22 s) is a pass, not a shot.
  if (input.quickClick) {
    if (doPass(match, input)) sound.kick(false);
  }

  updateOpponents(match.teams, match.ball, dt);
  updateTeammates(match.teams, match.ball, active, dt);
  updateBall(match.ball, dt);
  claimLooseBall(match.teams, match.ball, dt);

  // A ball crossing a goal line inside the mouth counts, whoever holds
  // it: a carrier can dribble the ball over the line, so the check must
  // not require the ball to be loose.
  const ball = match.ball;
  const mouth = goalMouth();
  if (ball.z < CROSSBAR_Z) {
    if (ball.x <= PITCH.x - 2 && ball.y > mouth.top && ball.y < mouth.bottom) {
      sound.whistle(1);
      sound.cheer();
      goalScored(match, 'away');
      return;
    }
    if (ball.x >= PITCH.x + PITCH.w + 2 && ball.y > mouth.top && ball.y < mouth.bottom) {
      sound.whistle(1);
      sound.cheer();
      goalScored(match, 'home');
      return;
    }
  }
}

export function scoreLine(match) {
  return { home: match.scoreHome, away: match.scoreAway, clock: clockText(match) };
}
