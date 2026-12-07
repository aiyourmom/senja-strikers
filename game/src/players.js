// The two teams: formations, movement, pressing AI, keepers and drawing.
// Home is Senja FC (blue, attacks right); away is Ember Rovers (red,
// attacks left). Five a side including the keeper, so the pitch reads.

import { PITCH, PLAYER_R, BALL_R, SPEED, TEAMS } from './config.js';
import { ballSpeed, kickBall } from './ball.js';
import { goalMouth } from './pitch.js';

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
    pressTime: 0, // how long this player has stayed on the carrier's heels
    holdTime: 0, // how long this carrier has been pressed by an opponent
    aiTimer: 0, // decision pause for the away carrier's shoot/pass calls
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
    p.pressTime = 0;
    p.holdTime = 0;
    p.aiTimer = 0;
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
  // Opponents start outside the centre circle, like a real kick-off: the
  // midfielders' home spots sit 26 px from the spot, close enough to
  // tackle the taker on the first frame.
  const nonTakers = kickoffTeam === 'home' ? teams.away : teams.home;
  const dir = kickoffTeam === 'home' ? 1 : -1;
  for (const p of nonTakers) {
    if (Math.hypot(p.x - cx, p.y - cy) < 110) {
      p.x = cx + dir * 130;
    }
  }
  // A second of grace for the taker to play the ball.
  ball.stealShield = 1;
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
    if (p.aiTimer > 0) p.aiTimer -= dt;
    if (p.diving > 0) p.diving -= dt;
    // The press-sustain timer only runs while this player carries the ball.
    if (ball.owner !== p) p.holdTime = 0;
    if (p.role === 'GK') {
      // A keeper who claims a loose ball plays it out at once: a keeper
      // can never be controlled, so holding it would stall the match.
      if (ball.owner === p) passToBestMate(p, teams, ball, 'away');
      else updateKeeper(p, ball, false, dt);
      continue;
    }
    if (ball.passTarget === p) {
      // The intended receiver runs to meet the pass, instead of holding
      // a formation spot while the ball flies past them.
      moveToward(p, ball.x, ball.y, SPEED.ai, dt);
    } else if (carrierHome === true) {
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
    } else if (carrier && !carrier.home && carrier === p) {
      // Away carry the ball and this player has it: shoot, pass or
      // dribble, so possession never stalls with the ball at their feet.
      updateAwayCarrier(p, teams, ball, dt);
    } else if (!carrier && !ball.shotBy && !ball.passTarget) {
      // Loose ball: the nearest outfield player goes and gets it.
      const mates = teams.away.filter((q) => q.role !== 'GK');
      const sorted = [...mates].sort(
        (a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y),
      );
      if (sorted[0] === p) {
        moveToward(p, ball.x, ball.y, SPEED.ai * 1.05, dt);
      } else {
        moveToward(p, p.homeX + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.45, p.homeY + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.2, SPEED.ai * 0.75, dt);
      }
    } else {
      // Away have the ball: push up in support, staying goal-side.
      moveToward(p, p.homeX + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.45, p.homeY + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.2, SPEED.ai * 0.75, dt);
    }
    clampToPitch(p, PLAYER_R);
    // A press that stays on the carrier wins the ball back.
    trySteal(p, ball, dt);
  }
}

// Distance from a player to the nearest opponent.
function nearestOpponent(p, opponents) {
  let best = Infinity;
  for (const q of opponents) {
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < best) best = d;
  }
  return best;
}

// The best team-mate to pass to: furthest upfield with the most space
// around them. `teamKey` is 'home' (attacks right) or 'away' (left).
function bestPassTarget(p, teams, teamKey) {
  const mates = teams[teamKey].filter((q) => q.role !== 'GK' && q !== p);
  const opponents = teamKey === 'home' ? teams.away : teams.home;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of mates) {
    const forward = teamKey === 'home' ? mate.x - p.x : p.x - mate.x;
    const space = nearestOpponent(mate, opponents);
    const score = forward * 1.2 + space * 0.8;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

// Kick the ball to a team-mate and mark them as the pass target, so the
// trap in updateBall catches it. kickBall clears passTarget, so the
// target is set after the kick.
function passToBestMate(p, teams, ball, teamKey) {
  const mate = bestPassTarget(p, teams, teamKey);
  if (!mate) return false;
  const dx = mate.x - ball.x;
  const dy = mate.y - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  kickBall(ball, dx / d, dy / d, SPEED.pass, 0, null);
  ball.passTarget = mate;
  return true;
}

// The away carrier's decisions: shoot in range, pass when pressed,
// otherwise dribble at Senja's goal. Any of the three releases the ball
// within seconds, so an Ember spell with the ball can never stall.
function updateAwayCarrier(p, teams, ball, dt) {
  const mouth = goalMouth();
  const goalX = PITCH.x + 6;
  const goalY = mouth.cy;
  const distGoal = Math.hypot(p.x - goalX, p.y - goalY);
  if (distGoal < 280 && p.aiTimer <= 0) {
    const tx = goalX - 24;
    const ty = Math.max(mouth.top + 14, Math.min(mouth.bottom - 14, goalY + (p.y - goalY) * 0.15));
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    kickBall(ball, dx / d, dy / d, SPEED.shotBase + SPEED.shotCharge * 0.7, 150, 'away');
    p.aiTimer = 2;
    return;
  }
  // Pressed: hold the ball while the press closes in, then pass. The
  // delay is what lets a sprinting chaser actually make the tackle: an
  // instant pass would move the ball before any tackle can land, and the
  // chase would never end in a steal.
  if (nearestOpponent(p, teams.home) < 80) {
    p.holdTime += dt;
    if (p.holdTime >= 0.8 && p.aiTimer <= 0) {
      if (passToBestMate(p, teams, ball, 'away')) {
        p.aiTimer = 1.5;
        p.holdTime = 0;
        return;
      }
    }
  } else {
    p.holdTime = 0;
  }
  // Dribble at the goal, drifting toward the mouth line.
  moveToward(p, goalX + 60, p.y + (goalY - p.y) * 0.35, SPEED.ai * 0.95, dt);
}

// Home outfield players without the ball find space: they drift toward
// open grass ahead of the ball when Senja have it, and track back to
// goal-side spots when Ember have it.
export function updateTeammates(teams, ball, active, dt) {
  const carrier = ball.owner;
  for (const p of teams.home) {
    if (p.stealCooldown > 0) p.stealCooldown -= dt;
    if (p.role === 'GK') {
      // A keeper who claims a loose ball plays it out at once: the
      // keeper can never be controlled, so holding it would stall play.
      if (ball.owner === p) passToBestMate(p, teams, ball, 'home');
      else updateKeeper(p, ball, true, dt);
      continue;
    }
    // Home win the ball back the same way away do: body contact with
    // the carrier, on the same cooldown, so a chase can end in a tackle.
    // The controlled player is included: this runs before the skip.
    trySteal(p, ball, dt);
    // A team-mate the pass is meant for runs to meet it, instead of
    // drifting to a formation spot while the ball flies past.
    if (ball.passTarget === p && p !== active) {
      moveToward(p, ball.x, ball.y, SPEED.ai, dt);
      clampToPitch(p, PLAYER_R);
      continue;
    }
    if (p === active) continue;
    if (carrier && carrier.home) {
      const ahead = carrier.faceX > 0 ? 1 : -1;
      const tx = p.homeX + ahead * 90 + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.3;
      const ty = p.homeY + (ball.y - (PITCH.y + PITCH.h / 2)) * 0.25;
      moveToward(p, tx, ty, SPEED.ai * 0.72, dt);
    } else if (!carrier && !ball.passTarget && !ball.shotBy) {
      // Loose ball: the nearest team-mate (other than the controlled
      // player) goes and gets it, so a missed pass never strands the ball.
      const mates = teams.home.filter((q) => q.role !== 'GK' && q !== active);
      const sorted = [...mates].sort(
        (a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y),
      );
      if (sorted[0] === p) {
        moveToward(p, ball.x, ball.y, SPEED.ai, dt);
      } else {
        moveToward(p, p.homeX + (ball.x - (PITCH.x + PITCH.w / 2)) * 0.2, p.homeY, SPEED.ai * 0.7, dt);
      }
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

// A defender who stays on the ball carrier's heels wins it: same rule
// for both teams, on the same cooldown. Reach is measured to the
// carrier's body, not to the ball riding ahead of them, so a chase from
// behind can actually make the tackle. The tackle needs a third of a
// second of sustained contact: a brush while sprinting past must not
// take the ball, and a carrier who stops to shoot still gets a quick
// shot away. Half a second-plus: a sprinting chaser needs that long to
// close from press range and land the tackle, so the wind-up must be
// longer than a quick shot charge but shorter than a full one. A short
// shield after the tackle stops possession ping-ponging between two
// players in one scrum.
function trySteal(p, ball, dt) {
  const carrier = ball.owner;
  if (!carrier || carrier.home === p.home) {
    p.pressTime = 0;
    return;
  }
  if (ball.shotBy || ball.stealShield > 0 || p.stealCooldown > 0) {
    p.pressTime = 0;
    return;
  }
  if (Math.hypot(p.x - carrier.x, p.y - carrier.y) >= PLAYER_R * 2 + 4) {
    p.pressTime = 0;
    return;
  }
  p.pressTime += dt;
  if (p.pressTime >= 0.55) {
    p.pressTime = 0;
    stealBall(p, ball);
  }
}

function stealBall(defender, ball) {
  const carrier = ball.owner;
  if (!carrier) return;
  // The tackle wins the ball outright: knocking it loose beside the
  // carrier would let the carrier reclaim it in the same frame, which
  // is why the old steal never changed possession.
  ball.owner = defender;
  ball.passTarget = null;
  ball.shotBy = null;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.stealShield = 0.8;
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
