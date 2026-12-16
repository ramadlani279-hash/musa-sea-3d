/**
 * Synthesizes an original, license-free atmospheric Web Audio soundscape:
 * warm harmonic drone, desert/ocean wind, surf roar, water splash shimmer, and subtle footsteps.
 * @returns {{
 *   unlock: () => void,
 *   setVolume: (vol: number) => void,
 *   setMuted: (muted: boolean) => void,
 *   setPaused: (paused: boolean) => void,
 *   update: (storyTime: number, state: { partProgress: number, storm: number, crossing: boolean, chasing: boolean }) => void,
 *   dispose: () => void
 * }}
 */
export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let windGain = null;
  let surfGain = null;
  let surfFilter = null;
  let splashGain = null;
  let padGain = null;

  let volume = 0.65;
  let muted = false;
  let paused = false;
  let unlocked = false;
  let nextFootstepAt = 0;

  function initGraph() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0;
    masterGain.connect(ctx.destination);

    // 2-second reusable white/brownish noise buffer
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, length, sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = data[i];
      data[i] *= 2.8;
    }

    // Wind layer
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = noiseBuffer;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 420;
    windFilter.Q.value = 1.2;
    windGain = ctx.createGain();
    windGain.gain.value = 0.14;
    windSrc.connect(windFilter).connect(windGain).connect(masterGain);
    windSrc.start();

    // Surf / ocean roar layer
    const surfSrc = ctx.createBufferSource();
    surfSrc.buffer = noiseBuffer;
    surfSrc.loop = true;
    surfFilter = ctx.createBiquadFilter();
    surfFilter.type = 'lowpass';
    surfFilter.frequency.value = 210;
    surfGain = ctx.createGain();
    surfGain.gain.value = 0.22;
    surfSrc.connect(surfFilter).connect(surfGain).connect(masterGain);
    surfSrc.start();

    // Water spray / splash shimmer layer
    const splashSrc = ctx.createBufferSource();
    splashSrc.buffer = noiseBuffer;
    splashSrc.loop = true;
    const splashFilter = ctx.createBiquadFilter();
    splashFilter.type = 'highpass';
    splashFilter.frequency.value = 1900;
    splashGain = ctx.createGain();
    splashGain.gain.value = 0.0;
    splashSrc.connect(splashFilter).connect(splashGain).connect(masterGain);
    splashSrc.start();

    // Warm atmospheric instrumental drone (D2 + A2 + F3 gentle chord)
    padGain = ctx.createGain();
    padGain.gain.value = 0.08;
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 520;
    padGain.connect(padFilter).connect(masterGain);

    const freqs = [73.42, 110.0, 174.61];
    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.value = freqs[i];
      const oscGain = ctx.createGain();
      oscGain.gain.value = i === 0 ? 0.45 : 0.28;
      osc.connect(oscGain).connect(padGain);
      osc.start();
    }
  }

  function applyMasterGain() {
    if (!ctx || !masterGain) return;
    const target = muted || paused ? 0 : volume;
    masterGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  }

  function triggerFootstep(intensity) {
    if (!ctx || !masterGain || muted || paused) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.08);
    g.gain.setValueAtTime(0.05 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g).connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  return {
    unlock() {
      initGraph();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      unlocked = true;
      applyMasterGain();
    },
    setVolume(vol) {
      volume = Math.max(0, Math.min(1, vol));
      applyMasterGain();
    },
    setMuted(isMuted) {
      muted = Boolean(isMuted);
      applyMasterGain();
    },
    setPaused(isPaused) {
      paused = Boolean(isPaused);
      applyMasterGain();
    },
    update(storyTime, { partProgress = 0, storm = 0, crossing = false, chasing = false } = {}) {
      if (!unlocked || !ctx || paused || muted) return;
      const now = ctx.currentTime;

      surfGain.gain.setTargetAtTime(0.18 + storm * 0.34 + partProgress * 0.12, now, 0.15);
      surfFilter.frequency.setTargetAtTime(190 + storm * 340 + partProgress * 120, now, 0.15);
      splashGain.gain.setTargetAtTime(partProgress * 0.075 + storm * 0.11, now, 0.15);
      windGain.gain.setTargetAtTime(0.12 + storm * 0.14, now, 0.2);
      padGain.gain.setTargetAtTime(0.07 + partProgress * 0.035, now, 0.25);

      if ((crossing || chasing) && storyTime >= nextFootstepAt) {
        triggerFootstep(chasing ? 1.2 : 0.75);
        nextFootstepAt = storyTime + (chasing ? 0.26 : 0.38);
      }
      if (!crossing && !chasing && nextFootstepAt < storyTime) {
        nextFootstepAt = storyTime;
      }
    },
    dispose() {
      if (ctx) {
        ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}
