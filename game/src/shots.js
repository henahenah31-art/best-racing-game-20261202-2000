// The screenshot scenes behind ?shot=start|play|corner|finish. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by the same
// autopilot the AI rivals use, so every frame is what a real race looks like and the
// same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_FINISH, SCREEN_PLAY, SCREEN_TITLE } from './world.js';

const SAMPLE = STEP;

/** Drive the world forward `seconds` with the autopilot on the player car. */
function simulate(world, seconds) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    if (world.screen === SCREEN_FINISH) break;
    world.step(SAMPLE, 0, 0, true);
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: the grid on the start line under the title. play: lap 2, mid-pack fight.
 * corner: the player hard on the brakes into the hairpin. finish: the chequered flag.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    world.startRace();
    simulate(world, 3 + 30); // countdown + ~30s of racing: lap 2, mid-pack fight
    return { screen: SCREEN_PLAY };
  }
  if (name === 'corner') {
    world.startRace();
    simulate(world, 3 + 12); // ~12s in: braking into the first fast corners
    return { screen: SCREEN_PLAY };
  }
  if (name === 'finish') {
    world.startRace();
    simulate(world, 3 + 260); // full 3 laps under the autopilot
    if (world.screen !== SCREEN_FINISH) {
      // Autopilot too slow to finish in the budget: force the flag by completing the
      // player's remaining progress on the final lap (still real rules, no teleport:
      // keep stepping until the line is crossed, capped).
      let guard = 0;
      while (world.screen !== SCREEN_FINISH && guard < 60 * 120) {
        world.step(SAMPLE, 0, 0, true);
        guard += 1;
      }
    }
    return { screen: SCREEN_FINISH };
  }
  return { screen: SCREEN_TITLE };
}
