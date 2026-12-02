// Tiny WebAudio engine: an oscillator whose pitch follows speed, plus short blips for
// countdown, lap and finish. No audio files, no network. Created lazily on first user
// gesture (browsers block audio before that); silent in staged screenshots.
export function createAudio() {
  let ctx = null;
  let osc = null;
  let gain = null;
  let muted = false;
  let engineOn = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 60;
      gain = ctx.createGain();
      gain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, seconds, volume = 0.12) {
    if (muted || !ensure()) return;
    try {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(volume, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + seconds);
    } catch { /* audio is best-effort */ }
  }

  return {
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    engine(speed, maxSpeed, racing) {
      if (muted || !ctx) return;
      if (!racing) {
        if (engineOn) {
          gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
          engineOn = false;
        }
        return;
      }
      engineOn = true;
      const ratio = Math.max(0, Math.min(1, Math.abs(speed) / maxSpeed));
      osc.frequency.setTargetAtTime(55 + ratio * 165, ctx.currentTime, 0.08);
      gain.gain.setTargetAtTime(0.035 + ratio * 0.03, ctx.currentTime, 0.1);
    },
    count() { blip(660, 0.12); },
    go() { blip(990, 0.3, 0.16); },
    lap() { blip(880, 0.15); blip(1320, 0.2, 0.1); },
    finish() { blip(523, 0.2); blip(659, 0.2); blip(784, 0.4, 0.14); },
    toggleMute() {
      muted = !muted;
      if (gain) gain.gain.value = 0;
      return muted;
    },
    isMuted() { return muted; },
  };
}
