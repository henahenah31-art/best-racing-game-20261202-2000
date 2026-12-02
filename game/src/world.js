// The race world: a closed-loop circuit built from a Catmull-Rom spline, four cars
// (one player, three AI rivals), lap counting from progress along the centreline, and
// the race state machine (title -> countdown -> racing -> finished).
import { CAR, CONTROL, RACE, STEP, TRACK } from './config.js';
import { mulberry32 } from './random.js';

export const EVENT_FINISH = 1;
export const EVENT_LAP = 2;
export const EVENT_OFFTRACK = 4;

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_FINISH = 'finish';

/** Catmull-Rom sample of the closed control loop; returns N points with tangents. */
export function buildTrack(control, samplesPerSeg = 40) {
  const n = control.length;
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = control[(i - 1 + n) % n];
    const p1 = control[i];
    const p2 = control[(i + 1) % n];
    const p3 = control[(i + 2) % n];
    for (let j = 0; j < samplesPerSeg; j += 1) {
      const t = j / samplesPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      pts.push({ x, y });
    }
  }
  // Cumulative length and heading per sample.
  let total = 0;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    a.s = total;
    a.heading = Math.atan2(b.y - a.y, b.x - a.x);
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  // Curvature per sample (for kerbs and the AI's corner speed): angle change over neighbours.
  for (let i = 0; i < pts.length; i += 1) {
    const prev = pts[(i - 6 + pts.length) % pts.length];
    const next = pts[(i + 6) % pts.length];
    let d = next.heading - prev.heading;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    pts[i].curve = Math.abs(d);
  }
  return { points: pts, length: total };
}

/** Nearest centreline sample to (x, y); searches near `hint` first, then the whole loop. */
export function nearestSample(track, x, y, hint = 0) {
  const pts = track.points;
  const n = pts.length;
  let best = hint;
  let bestD = Infinity;
  const span = 24;
  for (let k = -span; k <= span; k += 1) {
    const i = (hint + k + n) % n;
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (bestD > 120 * 120) {
    for (let i = 0; i < n; i += 1) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function makeCar(x, y, heading, color, name, isPlayer) {
  return {
    x, y, heading, speed: 0, color, name, isPlayer,
    sample: 0, offTrack: false, lap: 1, lapStart: 0, lapTime: 0,
    lastLap: null, bestLap: null, totalTime: 0, finished: false,
    finishTime: null, progress: 0, raceProgress: 0, spin: 0, dust: 0,
  };
}

export class World {
  constructor(seed = 20261202) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.track = buildTrack(CONTROL);
    this.time = 0;
    this.screen = SCREEN_TITLE;
    this.countdown = RACE.countdown;
    this.countdownT = 0;
    this.message = '';
    this.messageT = 0;
    this.paused = false;
    this.cars = [];
    this.particles = [];
    this.raceOver = false;
    this.results = null;
    this.bestLapEver = null;
    this.reset();
  }

  reset() {
    this.time = 0;
    this.screen = SCREEN_TITLE;
    this.countdown = RACE.countdown;
    this.countdownT = 0;
    this.message = '';
    this.messageT = 0;
    this.paused = false;
    this.raceOver = false;
    this.results = null;
    this.particles = [];
    this.bestLapEver = null;
    const names = ['YOU', 'VEX', 'NOVA', 'ORIN'];
    const colors = ['#ffcf3d', '#e5484d', '#3d9bff', '#9b5cff'];
    this.cars = [];
    // Grid: two rows of two, just behind the start/finish line (sample 0 = CONTROL[0]).
    const start = this.track.points[0];
    const dir = start.heading;
    const nx = -Math.sin(dir);
    const ny = Math.cos(dir);
    const spots = [
      { back: 40, side: -30 }, { back: 40, side: 30 },
      { back: 100, side: -30 }, { back: 100, side: 30 },
    ];
    for (let i = 0; i < RACE.cars; i += 1) {
      const s = spots[i];
      const x = start.x - Math.cos(dir) * s.back + nx * s.side;
      const y = start.y - Math.sin(dir) * s.back + ny * s.side;
      const car = makeCar(x, y, dir, colors[i], names[i], i === 0);
      car.sample = 0;
      this.cars.push(car);
    }
    this.player = this.cars[0];
  }

  startRace() {
    this.screen = SCREEN_COUNTDOWN;
    this.countdown = RACE.countdown;
    this.countdownT = 0;
    for (const car of this.cars) {
      car.speed = 0;
      car.lap = 1;
      car.lapTime = 0;
      car.lapStart = 0;
      car.totalTime = 0;
      car.finished = false;
      car.finishTime = null;
      car.raceProgress = 0;
      car.progress = 0;
    }
    this.time = 0;
    this.showMessage('GET READY', 1.2);
  }

  showMessage(text, seconds) {
    this.message = text;
    this.messageT = seconds;
  }

  /** One fixed step. throttle -1..1, steer -1..1, autopilot drives the player when set. */
  step(dt, throttle, steer, autopilot = false) {
    let events = 0;
    if (this.screen === SCREEN_COUNTDOWN) {
      this.countdownT += dt;
      const left = RACE.countdown - Math.floor(this.countdownT);
      this.countdown = Math.max(0, left);
      if (this.countdownT >= RACE.countdown) {
        this.screen = SCREEN_PLAY;
        this.showMessage('GO!', 0.9);
      }
      return events;
    }
    if (this.screen !== SCREEN_PLAY) return events;
    this.time += dt;
    if (this.messageT > 0) this.messageT -= dt;

    const player = this.player;
    if (autopilot) {
      const drive = this.autopilotDrive(player);
      throttle = drive.throttle;
      steer = drive.steer;
    }
    this.driveCar(player, throttle, steer, dt);
    for (let i = 1; i < this.cars.length; i += 1) {
      const ai = this.cars[i];
      if (ai.finished) {
        this.driveCar(ai, 0.35, 0, dt);
      } else {
        const drive = this.autopilotDrive(ai);
        this.driveCar(ai, drive.throttle, drive.steer, dt);
      }
    }
    this.collideCars(dt);
    for (const car of this.cars) this.updateProgress(car, dt);
    // Any car that completes the race distance is done, even if the player is not.
    for (const car of this.cars) {
      if (!car.finished && car.lap > RACE.laps) {
        car.finished = true;
        car.finishTime = car.totalTime;
      }
    }

    // Lap / finish bookkeeping for the player.
    if (player.finished && this.screen === SCREEN_PLAY) {
      this.raceOver = true;
      this.screen = SCREEN_FINISH;
      this.results = this.buildResults();
      events |= EVENT_FINISH;
      this.showMessage('FINISH!', 2);
    } else if (!player.finished && player.justLapped) {
      events |= EVENT_LAP;
    }
    if (player.offTrack) events |= EVENT_OFFTRACK;
    this.updateParticles(dt);
    return events;
  }

  /** Simple arcade car: speed along the heading, steering scaled by speed. */
  driveCar(car, throttle, steer, dt) {
    const near = nearestSample(this.track, car.x, car.y, car.sample);
    car.sample = near.index;
    const onTrack = near.dist <= TRACK.halfWidth;
    car.offTrack = !onTrack;
    const grip = onTrack ? CAR.grip : CAR.grassGrip;
    const maxSpeed = onTrack ? CAR.maxSpeed : CAR.maxSpeed * CAR.offTrackSlow;
    if (throttle > 0) car.speed += CAR.accel * throttle * dt * (onTrack ? 1 : 0.6);
    else if (throttle < 0) {
      if (car.speed > 20) car.speed -= CAR.brake * dt;
      else car.speed -= CAR.reverseAccel * dt;
    }
    // Drag + rolling resistance.
    const drag = onTrack ? CAR.drag : CAR.grassDrag;
    car.speed -= car.speed * drag * dt;
    if (car.speed > maxSpeed) car.speed = maxSpeed;
    if (car.speed < -CAR.maxReverse) car.speed = -CAR.maxReverse;
    if (Math.abs(car.speed) < 4 && throttle === 0) car.speed = 0;
    // Steering: sharper at low speed, gentler flat-out; none when standing still.
    const steerAuthority = Math.min(1, Math.abs(car.speed) / 140);
    const rate = grip * steerAuthority * (car.speed >= 0 ? 1 : -1);
    car.heading += steer * rate * dt;
    car.x += Math.cos(car.heading) * car.speed * dt;
    car.y += Math.sin(car.heading) * car.speed * dt;
    // Soft wall far off the track: push back toward the centreline.
    const far = nearestSample(this.track, car.x, car.y, car.sample);
    if (far.dist > TRACK.halfWidth + 110) {
      const p = this.track.points[far.index];
      const dx = p.x - car.x;
      const dy = p.y - car.y;
      const d = Math.hypot(dx, dy) || 1;
      car.x += (dx / d) * (far.dist - (TRACK.halfWidth + 110));
      car.y += (dy / d) * (far.dist - (TRACK.halfWidth + 110));
      car.speed *= 0.6;
    }
    if (car.offTrack && Math.abs(car.speed) > 120 && this.rng() < 0.5) {
      this.particles.push({
        x: car.x - Math.cos(car.heading) * 20 + (this.rng() - 0.5) * 18,
        y: car.y - Math.sin(car.heading) * 20 + (this.rng() - 0.5) * 18,
        vx: (this.rng() - 0.5) * 30, vy: (this.rng() - 0.5) * 30,
        life: 0.6, max: 0.6, size: 5 + this.rng() * 6, color: '#c9b078',
      });
    }
  }

  collideCars(dt) {
    for (let i = 0; i < this.cars.length; i += 1) {
      for (let j = i + 1; j < this.cars.length; j += 1) {
        const a = this.cars[i];
        const b = this.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 34;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
          const avg = (a.speed + b.speed) / 2;
          a.speed = avg * 0.92;
          b.speed = avg * 0.92;
        }
      }
    }
  }

  updateProgress(car, dt) {
    const pts = this.track.points;
    const n = pts.length;
    const prev = car.sample;
    const near = nearestSample(this.track, car.x, car.y, car.sample);
    car.sample = near.index;
    let delta = near.index - prev;
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    // Ignore wild jumps (teleports): only small steps count as progress.
    if (Math.abs(delta) <= 4) {
      car.progress += delta;
      if (car.progress >= n) {
        car.progress -= n;
        car.justLapped = true;
        car.lap += 1;
        car.lastLap = car.lapTime;
        if (car.bestLap === null || car.lapTime < car.bestLap) car.bestLap = car.lapTime;
        car.lapTime = 0;
      } else if (car.progress < 0) {
        car.progress += n;
        car.lap = Math.max(1, car.lap - 1);
        car.justLapped = false;
      } else {
        car.justLapped = false;
      }
    } else {
      car.justLapped = false;
    }
    car.raceProgress = (car.lap - 1) * this.track.length + (car.progress / n) * this.track.length;
    if (!car.finished) {
      car.lapTime += dt;
      car.totalTime += dt;
    }
  }

  /** AI + staged-shot driver: steer at a lookahead point, brake for tight corners. */
  autopilotDrive(car) {
    const pts = this.track.points;
    const n = pts.length;
    // Short lookahead so the car follows the bend instead of cutting its chord; when
    // off the asphalt, aim at a near point on the centreline to rejoin quickly.
    const ahead = car.offTrack ? 8 : Math.floor(14 + Math.abs(car.speed) * 0.02);
    const target = pts[(car.sample + ahead) % n];
    // Per-car racing line offset so rivals do not stack on one line.
    const idx = this.cars.indexOf(car);
    const offsets = [0, -22, 18, -8];
    const off = car.offTrack ? 0 : (offsets[idx] || 0);
    const tx = target.x - Math.sin(target.heading) * off;
    const ty = target.y + Math.cos(target.heading) * off;
    const want = Math.atan2(ty - car.y, tx - car.x);
    const diff = angleDiff(want, car.heading);
    const steer = Math.max(-1, Math.min(1, diff * 2.6));
    // Corner speed: look at curvature ahead and slow down for it.
    let curveAhead = 0;
    for (let k = 0; k < 20; k += 1) curveAhead = Math.max(curveAhead, pts[(car.sample + k) % n].curve);
    const targetSpeed = curveAhead > 0.55 ? 260 : curveAhead > 0.3 ? 390 : CAR.maxSpeed;
    const throttle = car.offTrack
      ? (car.speed < 300 ? 0.7 : 0)
      : (car.speed < targetSpeed ? 1 : car.speed > targetSpeed + 40 ? -0.6 : 0.2);
    return { throttle, steer };
  }

  positionOf(car) {
    let pos = 1;
    for (const other of this.cars) {
      if (other === car) continue;
      if (other.finished && !car.finished) pos += 1;
      else if (!other.finished && !car.finished && other.raceProgress > car.raceProgress) pos += 1;
      else if (other.finished && car.finished && other.finishTime < car.finishTime) pos += 1;
    }
    return pos;
  }

  buildResults() {
    const rows = this.cars
      .map((c) => ({
        name: c.name,
        color: c.color,
        time: c.finished ? c.finishTime : c.totalTime,
        progress: c.raceProgress,
        lap: c.lap,
        finished: c.finished,
        bestLap: c.bestLap,
        isPlayer: c.isPlayer,
      }))
      .sort((a, b) => {
        if (a.finished !== b.finished) return a.finished ? -1 : 1;
        if (a.finished && b.finished) return a.time - b.time;
        return b.progress - a.progress;
      });
    return rows;
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  /** Decorative world: trees, grandstand blocks and tyre stacks, seeded once. */
  decorations() {
    if (this._deco) return this._deco;
    const rng = mulberry32(this.seed + 77);
    const trees = [];
    const stacks = [];
    for (let i = 0; i < 260; i += 1) {
      const x = -1500 + rng() * 3100;
      const y = -1000 + rng() * 2100;
      const near = nearestSample(this.track, x, y, 0);
      if (near.dist > TRACK.halfWidth + 130 && near.dist < 700) {
        trees.push({ x, y, r: 12 + rng() * 14 });
      }
    }
    for (let i = 0; i < this.track.points.length; i += 22) {
      const p = this.track.points[i];
      if (p.curve > 0.45) {
        const nx = -Math.sin(p.heading);
        const ny = Math.cos(p.heading);
        const side = rng() > 0.5 ? 1 : -1;
        stacks.push({ x: p.x + nx * side * (TRACK.halfWidth + 26), y: p.y + ny * side * (TRACK.halfWidth + 26) });
      }
    }
    this._deco = { trees, stacks };
    return this._deco;
  }
}

export { STEP };
