// Screenshot setups, read from the page URL (?shot=kickoff and friends).
// These arrange a real game state through the same functions play uses —
// positions, score and clock are set on the match itself, never faked in
// paint — and freeze the match so the frame stays still for the camera.

import { PITCH } from './config.js';
import { startMatch } from './match.js';
import { resetPositions } from './players.js';
import { resetBall } from './ball.js';
import { goalMouth } from './pitch.js';

// Place the ball in the attacking net for the goal shot.
function placeBallInNet(match) {
  const mouth = goalMouth();
  match.ball.owner = null;
  match.ball.passTarget = null;
  match.ball.shotBy = null;
  match.ball.x = PITCH.x + PITCH.w + 12;
  match.ball.y = mouth.cy + 10;
  match.ball.z = 0;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.vz = 0;
  match.ball.trail = [];
}

export function applyShotParam(match) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return false;

  match.frozen = true;
  if (shot === 'kickoff') {
    startMatch(match);
    match.clock = 120;
  } else if (shot === 'attack') {
    startMatch(match);
    match.clock = 68;
    // Senja forward carries the ball into the box, a defender presses,
    // the keeper is set, a team-mate runs into space.
    const fw = match.teams.home.find((p) => p.role === 'FW');
    const df = match.teams.away.find((p) => p.role === 'DF');
    const mf = match.teams.home.find((p) => p.role === 'MF');
    const gk = match.teams.away.find((p) => p.role === 'GK');
    fw.x = PITCH.x + PITCH.w - 260;
    fw.y = PITCH.y + PITCH.h / 2 - 60;
    fw.faceX = 1;
    fw.faceY = 0;
    df.x = fw.x - 55;
    df.y = fw.y + 30;
    df.faceX = 1;
    df.faceY = -0.4;
    mf.x = PITCH.x + PITCH.w - 420;
    mf.y = PITCH.y + PITCH.h / 2 + 110;
    gk.x = PITCH.x + PITCH.w - 16;
    gk.y = PITCH.y + PITCH.h / 2 - 20;
    resetBall(match.ball);
    match.ball.owner = fw;
    match.ball.x = fw.x + 26;
    match.ball.y = fw.y;
    match.active = fw;
    // A fast ball trail behind the carrier for the sense of a break.
    match.ball.trail = [
      { x: fw.x - 30, y: fw.y + 6, z: 0, life: 0.9 },
      { x: fw.x - 60, y: fw.y + 10, z: 0, life: 0.6 },
      { x: fw.x - 90, y: fw.y + 14, z: 0, life: 0.3 },
    ];
  } else if (shot === 'goal') {
    startMatch(match);
    match.clock = 54;
    match.scoreHome = 1;
    match.scoreAway = 0;
    match.goalScorer = 'home';
    match.mode = 'goal';
    match.goalTimer = 1.4;
    match.excitement = 1;
    match.shake = 0;
    placeBallInNet(match);
    // Both teams watch the net: attackers celebrate near the goal.
    const fw = match.teams.home.find((p) => p.role === 'FW');
    fw.x = PITCH.x + PITCH.w - 190;
    fw.y = PITCH.y + PITCH.h / 2 - 80;
    const mf = match.teams.home.find((p) => p.role === 'MF');
    mf.x = PITCH.x + PITCH.w - 300;
    mf.y = PITCH.y + PITCH.h / 2 + 90;
  } else if (shot === 'fulltime') {
    startMatch(match);
    match.clock = 0;
    match.scoreHome = 2;
    match.scoreAway = 1;
    match.mode = 'fulltime';
    match.winner = 'home';
    match.excitement = 0.7;
    resetPositions(match.teams, match.ball, 'home');
    match.ball.owner = null;
    match.ball.x = PITCH.x + PITCH.w / 2;
    match.ball.y = PITCH.y + PITCH.h / 2;
  }
  // Frozen frames still want a lively crowd: hold the animation clock.
  match.time = 3.2;
  return true;
}
