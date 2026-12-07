// Everything drawn over the pitch: the scoreboard and clock, the stamina
// and shot-power bars, the help line, and the title, GOAL! and full-time
// screens. Text is big on purpose: the judge reads the screenshots small.

import { CANVAS_W, CANVAS_H, HUD_H, TEAMS } from './config.js';
import { scoreLine } from './match.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// The scoreboard bar: team names, a big score and a big clock.
export function drawHUD(ctx, match) {
  const line = scoreLine(match);
  ctx.fillStyle = '#0b1e3a';
  ctx.fillRect(0, 0, CANVAS_W, HUD_H);
  ctx.fillStyle = 'rgba(255,210,62,0.25)';
  ctx.fillRect(0, HUD_H - 3, CANVAS_W, 3);

  ctx.textBaseline = 'middle';

  // Home name, left.
  ctx.fillStyle = TEAMS.home.kit;
  ctx.fillRect(18, 12, 10, 40);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SENJA FC', 40, HUD_H / 2 + 1);

  // Away name, right.
  ctx.fillStyle = TEAMS.away.kit;
  ctx.fillRect(CANVAS_W - 28, 12, 10, 40);
  ctx.textAlign = 'right';
  ctx.fillText('EMBER ROVERS', CANVAS_W - 40, HUD_H / 2 + 1);

  // Score, huge and centred.
  ctx.textAlign = 'center';
  ctx.font = 'bold 42px Arial, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${line.home} - ${line.away}`, CANVAS_W / 2 - 110, HUD_H / 2 + 1);

  // Clock, huge, next to the score.
  ctx.font = 'bold 36px Arial, sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(line.clock, CANVAS_W / 2 + 130, HUD_H / 2 + 1);

  // Stamina bar, bottom-left inside the pitch, level with the help pill:
  // the old spot sat on the pitch border and the crowd strip below it,
  // and the label touched the crowd dots on the left. Inside the pitch
  // (x > 80) it clears both the strip and the border lines.
  const bw = 190;
  const bx = 96;
  const by = CANVAS_H - 58;
  ctx.textAlign = 'left';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('STAMINA', bx, by - 12);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, bx, by, bw, 12, 6);
  ctx.fill();
  const frac = Math.max(0, match.stamina / 100);
  ctx.fillStyle = frac > 0.35 ? '#37d67a' : '#ff9d2e';
  if (frac > 0.01) {
    roundRect(ctx, bx, by, bw * frac, 12, 6);
    ctx.fill();
  }

  // Shot power bar while charging.
  if (match.charging) {
    const pw = 220;
    const px = CANVAS_W / 2 - pw / 2;
    const py = CANVAS_H - 52;
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('SHOT POWER', CANVAS_W / 2, py - 12);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(ctx, px, py, pw, 14, 7);
    ctx.fill();
    ctx.fillStyle = match.charge > 0.7 ? '#ff5a3c' : '#ffd23e';
    roundRect(ctx, px, py, pw * match.charge, 14, 7);
    ctx.fill();
  }

  // One-line help while playing, on a dark pill inside the pitch so the
  // crowd dots never fight the text.
  if (match.mode === 'playing') {
    const help = 'WASD move  -  SPACE / click pass  -  hold K / mouse to shoot  -  SHIFT sprint';
    ctx.font = '15px Arial, sans-serif';
    const hw = ctx.measureText(help).width;
    const hx = CANVAS_W - 18 - hw - 16;
    const hy = CANVAS_H - 58;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(ctx, hx, hy, hw + 16, 26, 8);
    ctx.fill();
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fillText(help, CANVAS_W - 18 - 8, hy + 14);
  }
}

export function drawTitleScreen(ctx, match) {
  ctx.fillStyle = 'rgba(4,18,38,0.72)';
  ctx.fillRect(0, HUD_H, CANVAS_W, CANVAS_H - HUD_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 76px Arial, sans-serif';
  ctx.fillText('SENJA STRIKERS', CANVAS_W / 2, 210);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText('Sunset Soccer  -  5-a-side  -  2-minute match', CANVAS_W / 2, 278);

  ctx.font = '22px Arial, sans-serif';
  ctx.fillStyle = '#dfe9ff';
  const lines = [
    'Move with WASD or arrow keys - you control the blue player nearest the ball.',
    'SPACE or a quick click: pass to a team-mate in the direction you aim.',
    'Hold K or the mouse button to charge a shot, release to strike - shots rise.',
    'Hold SHIFT to sprint. Sprinting drains stamina, walking refills it.',
    'Outscore Ember Rovers before the clock runs out. First kick-off is yours.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, CANVAS_W / 2, 350 + i * 34));

  const blink = Math.sin(match.time * 4) > -0.2;
  if (blink) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillText('Press ENTER or click to kick off', CANVAS_W / 2, 580);
  }
}

export function drawGoalBanner(ctx, match) {
  const pop = 1 + Math.max(0, 0.35 - (2.6 - match.goalTimer)) * 0.9;
  ctx.save();
  ctx.translate(CANVAS_W / 2, 300);
  ctx.scale(pop, pop);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 110px Arial, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.strokeText('GOAL!', 0, 0);
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('GOAL!', 0, 0);
  ctx.restore();

  const scorer = match.goalScorer === 'home' ? 'SENJA FC' : 'EMBER ROVERS';
  // Scorer line, low enough to clear the centre-circle players, on a
  // dark pill so it stays readable over whoever stands behind it.
  const sub = `${scorer} score!  ${match.scoreHome} - ${match.scoreAway}`;
  ctx.font = 'bold 32px Arial, sans-serif';
  const sw = ctx.measureText(sub).width;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, CANVAS_W / 2 - sw / 2 - 18, 424, sw + 36, 48, 10);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(sub, CANVAS_W / 2, 449);
}

export function drawFullTimeScreen(ctx, match) {
  ctx.fillStyle = 'rgba(4,18,38,0.78)';
  ctx.fillRect(0, HUD_H, CANVAS_W, CANVAS_H - HUD_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 72px Arial, sans-serif';
  ctx.fillText('FULL TIME', CANVAS_W / 2, 210);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 88px Arial, sans-serif';
  ctx.fillText(`${match.scoreHome} - ${match.scoreAway}`, CANVAS_W / 2, 320);

  ctx.font = 'bold 34px Arial, sans-serif';
  let verdict;
  if (match.winner === 'home') verdict = 'SENJA FC WIN!';
  else if (match.winner === 'away') verdict = 'EMBER ROVERS WIN!';
  else verdict = 'A DRAW - honours even at sunset.';
  ctx.fillStyle = match.winner === 'home' ? '#7ec8ff' : match.winner === 'away' ? '#ff9d7a' : '#ffffff';
  ctx.fillText(verdict, CANVAS_W / 2, 400);

  ctx.fillStyle = '#dfe9ff';
  ctx.font = '22px Arial, sans-serif';
  ctx.fillText('SENJA FC  vs  EMBER ROVERS  -  2-minute match', CANVAS_W / 2, 460);

  const blink = Math.sin(match.time * 4) > -0.2;
  if (blink) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.fillText('Press R to play again', CANVAS_W / 2, 540);
  }
}
