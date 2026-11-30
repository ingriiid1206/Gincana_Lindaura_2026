const SOUND_STORAGE_KEY = 'gincana_sound';
let audioCtx = null;

function getCtx() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundEnabled() {
  try {
    return localStorage.getItem(SOUND_STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function toggleSound() {
  const next = !isSoundEnabled();
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, next ? 'on' : 'off');
  } catch {
    // ignore storage errors
  }
  return next;
}

function playTone(freq, startOffset, duration, type = 'sine', gainValue = 0.08) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playPointSound(points) {
  if (!isSoundEnabled()) return;
  if (points > 0) {
    playTone(523.25, 0, 0.14, 'triangle', 0.09);
    playTone(659.25, 0.08, 0.18, 'triangle', 0.09);
  } else if (points < 0) {
    playTone(260, 0, 0.15, 'sawtooth', 0.05);
    playTone(196, 0.12, 0.22, 'sawtooth', 0.05);
  } else {
    playTone(440, 0, 0.12, 'sine', 0.05);
  }
}

export function playFanfare() {
  if (!isSoundEnabled()) return;
  playTone(523.25, 0, 0.14, 'triangle', 0.09);
  playTone(659.25, 0.1, 0.14, 'triangle', 0.09);
  playTone(783.99, 0.2, 0.16, 'triangle', 0.09);
  playTone(1046.5, 0.3, 0.35, 'triangle', 0.11);
}
