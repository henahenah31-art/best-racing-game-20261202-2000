// Sunset GP — a 3-lap top-down circuit racer. Fixed-step loop, screens owned by the
// world; ?shot=start|play|corner|finish stages a deterministic scene for screenshots.
import { FIELD, STEP, BEST_KEY, CAR } from './config.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_MUTE, ACTION_RESTART } from './input.js';
import { World, SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_PAUSE, SCREEN_FINISH, EVENT_FINISH, EVENT_LAP } from './world.js';
import { render } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const audio = createAudio();
const world = new World();
window.__game = { world, state: world };

function resize() {
  const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
  canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
  canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  const staged = stageShot(shot, world);
  world.screen = staged.screen;
  render(ctx, world);
  window.__shotReady = true;
} else {
  let last = performance.now();
  let acc = 0;
  let lastCount = -1;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25;
    acc += dt;
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) audio.toggleMute();
    if (actions & ACTION_RESTART) {
      world.reset();
      audio.engine(0, CAR.maxSpeed, false);
    }
    if (world.screen === SCREEN_TITLE) {
      if (actions & ACTION_CONFIRM) {
        audio.unlock();
        world.startRace();
        audio.count();
        lastCount = world.countdown;
      }
    } else if (world.screen === SCREEN_COUNTDOWN) {
      if (world.countdown !== lastCount) {
        lastCount = world.countdown;
        if (world.countdown > 0) audio.count();
      }
    } else if (world.screen === SCREEN_PLAY || world.screen === SCREEN_PAUSE) {
      if (actions & ACTION_PAUSE) {
        world.screen = world.screen === SCREEN_PAUSE ? SCREEN_PLAY : SCREEN_PAUSE;
      }
      if (actions & ACTION_CONFIRM && world.screen === SCREEN_PLAY && world.paused) {
        world.screen = SCREEN_PLAY;
      }
    } else if (world.screen === SCREEN_FINISH) {
      if (actions & ACTION_CONFIRM) {
        world.reset();
      }
    }
    let events = 0;
    while (acc >= STEP) {
      acc -= STEP;
      if (world.screen === SCREEN_COUNTDOWN || world.screen === SCREEN_PLAY) {
        events |= world.step(STEP, input.throttle(), input.steer(), false);
        if (world.screen === SCREEN_PLAY && world.countdown === 0) {
          // first racing frame after the lights
        }
      }
    }
    if (events & EVENT_LAP) audio.lap();
    if (events & EVENT_FINISH) {
      audio.finish();
      try {
        const best = world.player.bestLap;
        if (best !== null) {
          const prev = Number(localStorage.getItem(BEST_KEY));
          if (!prev || best < prev) localStorage.setItem(BEST_KEY, String(best));
        }
      } catch { /* storage is best-effort */ }
    }
    audio.engine(world.player.speed, CAR.maxSpeed, world.screen === SCREEN_PLAY);
    render(ctx, world);
  }
  requestAnimationFrame(frame);
}
