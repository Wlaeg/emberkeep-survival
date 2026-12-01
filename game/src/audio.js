// Pure WebAudio procedural sound synthesizer (zero external audio assets).

export function createAudioEngine() {
  return {
    ctx: null,
    muted: false,
    noiseBuffer: null,
  };
}

export function unlockAudio(audio) {
  if (!audio) return;
  try {
    if (!audio.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      audio.ctx = new AudioCtx();
      const len = audio.ctx.sampleRate;
      const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      audio.noiseBuffer = buf;
    }
    if (audio.ctx.state === 'suspended') {
      audio.ctx.resume().catch(() => {});
    }
  } catch {
    // Ignore audio initialization failures in restricted environments
  }
}

export function toggleMute(audio) {
  if (!audio) return false;
  audio.muted = !audio.muted;
  return audio.muted;
}

function playTone(ctx, type, freqStart, freqEnd, duration, gainPeak, delay = 0) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playFilteredNoise(audio, filterType, freq, duration, gainPeak, delay = 0) {
  if (!audio.ctx || !audio.noiseBuffer) return;
  const now = audio.ctx.currentTime + delay;
  const src = audio.ctx.createBufferSource();
  src.buffer = audio.noiseBuffer;
  const filter = audio.ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, now);
  const gain = audio.ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(audio.ctx.destination);
  src.start(now);
  src.stop(now + duration + 0.02);
}

export function playSound(audio, effectName) {
  if (!audio || audio.muted || !audio.ctx || audio.ctx.state !== 'running') return;
  const ctx = audio.ctx;

  switch (effectName) {
    case 'chop':
      playTone(ctx, 'triangle', 165, 68, 0.11, 0.14);
      playFilteredNoise(audio, 'lowpass', 620, 0.09, 0.11);
      break;
    case 'mine':
      playTone(ctx, 'square', 680, 310, 0.08, 0.08);
      playTone(ctx, 'triangle', 1120, 880, 0.06, 0.05);
      break;
    case 'berry':
      playFilteredNoise(audio, 'bandpass', 1800, 0.08, 0.09);
      playTone(ctx, 'sine', 420, 560, 0.07, 0.06);
      break;
    case 'pickup':
      playTone(ctx, 'sine', 540, 740, 0.07, 0.08);
      playTone(ctx, 'sine', 760, 980, 0.08, 0.07, 0.045);
      break;
    case 'eat':
      playTone(ctx, 'triangle', 320, 480, 0.12, 0.08);
      playTone(ctx, 'sine', 520, 660, 0.10, 0.06, 0.08);
      break;
    case 'stoke':
      playFilteredNoise(audio, 'bandpass', 520, 0.28, 0.15);
      playTone(ctx, 'sawtooth', 140, 240, 0.18, 0.06);
      break;
    case 'craft':
      playTone(ctx, 'triangle', 360, 520, 0.09, 0.09);
      playTone(ctx, 'triangle', 540, 720, 0.11, 0.09, 0.07);
      break;
    case 'build':
      playTone(ctx, 'square', 190, 95, 0.12, 0.10);
      playFilteredNoise(audio, 'lowpass', 740, 0.12, 0.12);
      break;
    case 'upgrade':
      playTone(ctx, 'triangle', 330, 440, 0.14, 0.10);
      playTone(ctx, 'triangle', 440, 660, 0.16, 0.10, 0.09);
      playTone(ctx, 'sine', 660, 880, 0.22, 0.10, 0.18);
      break;
    case 'torchSwing':
      playFilteredNoise(audio, 'bandpass', 950, 0.22, 0.16);
      playTone(ctx, 'sawtooth', 240, 120, 0.18, 0.07);
      break;
    case 'wolfGrowl':
      playTone(ctx, 'sawtooth', 110, 74, 0.26, 0.09);
      break;
    case 'wolfRepel':
      playTone(ctx, 'sawtooth', 420, 180, 0.22, 0.11);
      playFilteredNoise(audio, 'highpass', 1400, 0.15, 0.09);
      break;
    case 'spikeHit':
      playTone(ctx, 'square', 280, 90, 0.10, 0.10);
      playFilteredNoise(audio, 'bandpass', 1200, 0.08, 0.10);
      break;
    case 'hurt':
      playTone(ctx, 'sawtooth', 180, 62, 0.20, 0.15);
      playFilteredNoise(audio, 'lowpass', 420, 0.18, 0.14);
      break;
    case 'dawn':
      playTone(ctx, 'sine', 392, 392, 0.25, 0.09);
      playTone(ctx, 'sine', 494, 494, 0.28, 0.08, 0.12);
      playTone(ctx, 'sine', 587, 587, 0.36, 0.09, 0.24);
      break;
    case 'gameover':
      playTone(ctx, 'sawtooth', 220, 110, 0.30, 0.12);
      playTone(ctx, 'sawtooth', 165, 72, 0.48, 0.12, 0.22);
      break;
    case 'drink':
      playTone(ctx, 'sine', 340, 620, 0.10, 0.08);
      playTone(ctx, 'sine', 480, 820, 0.11, 0.08, 0.07);
      break;
    case 'trapSnap':
      playTone(ctx, 'square', 520, 140, 0.09, 0.14);
      playFilteredNoise(audio, 'highpass', 1900, 0.08, 0.12);
      break;
    case 'batScreech':
      playTone(ctx, 'triangle', 1240, 760, 0.12, 0.08);
      playTone(ctx, 'sine', 1520, 980, 0.10, 0.06, 0.04);
      break;
    case 'stalkerGroan':
      playTone(ctx, 'sawtooth', 84, 58, 0.34, 0.12);
      playTone(ctx, 'triangle', 122, 92, 0.28, 0.07, 0.05);
      break;
    case 'resist':
      playTone(ctx, 'square', 220, 160, 0.08, 0.09);
      break;
    case 'armorEquip':
      playTone(ctx, 'triangle', 260, 390, 0.12, 0.10);
      playTone(ctx, 'sine', 520, 780, 0.16, 0.09, 0.08);
      break;
    case 'duskHorn':
      playTone(ctx, 'sawtooth', 146, 138, 0.42, 0.09);
      playTone(ctx, 'triangle', 220, 196, 0.46, 0.07, 0.08);
      break;
    case 'killHeavy':
      playTone(ctx, 'sawtooth', 160, 52, 0.22, 0.15);
      playFilteredNoise(audio, 'lowpass', 580, 0.18, 0.14);
      break;
    case 'ironMine':
      playTone(ctx, 'triangle', 980, 1420, 0.08, 0.09);
      playTone(ctx, 'square', 620, 440, 0.06, 0.05, 0.02);
      break;
    case 'bandage':
      playFilteredNoise(audio, 'bandpass', 1400, 0.12, 0.07);
      playTone(ctx, 'sine', 440, 660, 0.16, 0.08, 0.04);
      break;
    case 'spit':
      playFilteredNoise(audio, 'bandpass', 1600, 0.14, 0.12);
      playTone(ctx, 'sawtooth', 380, 160, 0.12, 0.07);
      break;
    case 'bossRoar':
      playTone(ctx, 'sawtooth', 92, 46, 0.55, 0.16);
      playFilteredNoise(audio, 'lowpass', 360, 0.45, 0.14);
      break;
    case 'beaconLit':
      playTone(ctx, 'sine', 440, 880, 0.28, 0.12);
      playTone(ctx, 'triangle', 660, 1320, 0.35, 0.10, 0.10);
      break;
    case 'victory':
      playTone(ctx, 'triangle', 392, 392, 0.16, 0.11, 0);
      playTone(ctx, 'triangle', 494, 494, 0.16, 0.11, 0.12);
      playTone(ctx, 'triangle', 587, 587, 0.18, 0.11, 0.24);
      playTone(ctx, 'sine', 784, 784, 0.42, 0.13, 0.36);
      break;
    case 'crowScreech':
      playTone(ctx, 'sawtooth', 1420, 920, 0.14, 0.08);
      playTone(ctx, 'triangle', 1680, 1100, 0.10, 0.06, 0.05);
      break;
    case 'wispHum':
      playTone(ctx, 'sine', 620, 480, 0.22, 0.07);
      playTone(ctx, 'triangle', 930, 740, 0.18, 0.04, 0.04);
      break;
    case 'tradeCoin':
      playTone(ctx, 'sine', 988, 1318, 0.08, 0.09);
      playTone(ctx, 'sine', 1318, 1760, 0.12, 0.09, 0.06);
      break;
    case 'salveHeal':
      playTone(ctx, 'sine', 523, 784, 0.18, 0.09);
      playTone(ctx, 'triangle', 659, 988, 0.20, 0.08, 0.08);
      break;
    case 'fenceHit':
      playTone(ctx, 'square', 145, 75, 0.08, 0.09);
      playFilteredNoise(ctx, 'lowpass', 500, 0.07, 0.09);
      break;
    default:
      break;
  }
}
