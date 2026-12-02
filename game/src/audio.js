// Sound, synthesized live with WebAudio — no audio files, no network.
// One job: engine hum, countdown beeps, skid hiss and a finish fanfare.
// Everything is guarded: the game plays fine with sound off or unavailable.

/** A fresh sound engine. Call unlock() from the first key or click. */
export function makeAudio() {
  return { ctx: null, engine: null, engineGain: null, skid: null, skidGain: null, muted: false, unlocked: false };
}

/** Create the audio context on a user gesture (browsers require one). */
export function unlockAudio(audio) {
  if (audio.unlocked) return;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    audio.ctx = ctx;
    audio.unlocked = true;
    const engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 55;
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engine.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engine.start();
    audio.engine = engine;
    audio.engineGain = engineGain;
    const noise = makeNoiseBuffer(ctx);
    const skid = ctx.createBufferSource();
    skid.buffer = noise;
    skid.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1400;
    const skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skid.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(ctx.destination);
    skid.start();
    audio.skidGain = skidGain;
  } catch {
    audio.ctx = null;
    audio.unlocked = false;
  }
}

function makeNoiseBuffer(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** One short beep. `when` is seconds from now. */
export function beep(audio, freq, when, duration, volume) {
  if (!audio.ctx || audio.muted) return;
  try {
    const t = audio.ctx.currentTime + when;
    const osc = audio.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  } catch {
    // Sound never blocks the game.
  }
}

/** Countdown: three low beeps, then a high GO beep. */
export function countdownBeeps(audio) {
  beep(audio, 440, 0, 0.16, 0.25);
  beep(audio, 440, 1, 0.16, 0.25);
  beep(audio, 440, 2, 0.16, 0.25);
  beep(audio, 880, 3, 0.5, 0.3);
}

/** Finish fanfare: a short rising arpeggio. */
export function finishFanfare(audio) {
  const notes = [523, 659, 784, 1047];
  notes.forEach((freq, i) => beep(audio, freq, i * 0.14, 0.3, 0.25));
}

/** Engine pitch follows speed; skid hiss follows drifting. Call every frame. */
export function updateEngineSound(audio, speed, drifting, racing) {
  if (!audio.ctx || audio.muted) return;
  try {
    if (audio.ctx.state === 'suspended') void audio.ctx.resume();
    const target = racing ? 0.035 + Math.min(0.06, speed * 0.00008) : 0;
    audio.engineGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.08);
    audio.engine.frequency.setTargetAtTime(55 + speed * 0.32, audio.ctx.currentTime, 0.08);
    audio.skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, audio.ctx.currentTime, 0.05);
  } catch {
    // Sound never blocks the game.
  }
}

/** Toggle mute. Returns the new muted state. */
export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.engineGain) audio.engineGain.gain.value = 0;
  if (audio.skidGain) audio.skidGain.gain.value = 0;
  return audio.muted;
}
