// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A 3-lap race, 4 cars on the grid. */
export const RACE = { laps: 3, cars: 4, countdown: 3 };

export const CAR = {
  length: 46,
  width: 24,
  accel: 420,
  brake: 620,
  reverseAccel: 220,
  maxSpeed: 560,
  maxReverse: 140,
  drag: 0.35,
  grassDrag: 1.6,
  grip: 3.0,
  grassGrip: 1.1,
  offTrackSlow: 0.55,
};

/** Track half-width in world units (asphalt is 2*HALF wide). */
export const TRACK = { halfWidth: 58, kerb: 10 };

/**
 * The circuit, as control points of a closed Catmull-Rom loop (world units, y down).
 * A long start straight, a fast right-hander, a tight chicane, a hairpin, then a
 * sweeping left back onto the straight. Start/finish sits on the straight at point 0.
 */
export const CONTROL = [
  [-900, 300], [-500, 300], [0, 300], [500, 300], [900, 300],
  [1150, 150], [1200, -200], [1050, -450], [750, -350], [600, -650],
  [200, -700], [-200, -650], [-600, -700], [-950, -500], [-1150, -150],
  [-1100, 150],
];

export const PALETTE = {
  grass: '#3d8b40',
  grassDark: '#357a38',
  grassLight: '#46a04a',
  sand: '#c9b078',
  asphalt: '#3a3d42',
  asphaltEdge: '#2c2e33',
  kerbRed: '#d43d2a',
  kerbWhite: '#f2ede4',
  line: '#f5f2e8',
  wall: '#e8e4da',
  text: '#f4f6f8',
  muted: '#b9c0c8',
  panel: 'rgba(12, 16, 22, 0.72)',
  panelBorder: 'rgba(255,255,255,0.16)',
  player: '#ffcf3d',
  rivals: ['#e5484d', '#3d9bff', '#9b5cff'],
  tyre: '#1c1e22',
  gold: '#ffd34d',
  red: '#ff5a4e',
  green: '#58d68d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-gp.best-lap';
