// Senja Strikers: shared constants for the whole game.
// One place for pitch geometry, team colours, timings and caps, so every
// other file reads the same numbers and nothing is hard-coded twice.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// HUD bar across the top of the canvas.
export const HUD_H = 64;

// The pitch itself, inside the stands.
export const PITCH = { x: 80, y: 100, w: 1120, h: 590 };
export const GOAL_MOUTH_H = 150;
export const GOAL_DEPTH = 26;
export const CROSSBAR_Z = 60;

// A full match lasts two minutes of play.
export const MATCH_SECONDS = 120;
// How long the GOAL! banner stays up before the next kick-off.
export const GOAL_BANNER_SECONDS = 2.6;

export const TEAMS = {
  home: {
    name: 'SENJA FC',
    short: 'SENJA',
    kit: '#2f7fe0',
    kitDark: '#1d4f9e',
    trim: '#ffd23e',
    attacksRight: true,
  },
  away: {
    name: 'EMBER ROVERS',
    short: 'EMBER',
    kit: '#e04a3a',
    kitDark: '#9e2b20',
    trim: '#ffffff',
    attacksRight: false,
  },
};

export const PLAYER_R = 15;
export const BALL_R = 9;

// Speeds are pixels per second.
export const SPEED = {
  walk: 235,
  sprint: 330,
  ai: 215,
  keeper: 250,
  pass: 560,
  shotBase: 720,
  shotCharge: 420,
};

// Stamina: sprint drains it, walking and standing refill it.
export const STAMINA = { max: 100, drain: 34, refill: 20 };

// Ball physics.
export const BALL = {
  friction: 0.55, // velocity kept per second while rolling
  bounce: 0.55, // wall bounce kept
  gravity: 700, // pulls a rising ball back down
  groundBounce: 0.35,
  maxSpeed: 1250,
};
