// The chunky two-part click of an old Macintosh mouse: a "clack" on press and
// a lighter "tick" on release. Synthesised with Web Audio, so there's no
// sound file to load. Import this module once per page.

let audio = null;
let noise = null;

function setup() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return false;
  audio = new Ctx();
  // 50 ms of white noise, reused for every click
  noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.05), audio.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return true;
}

// One click: a very short filtered noise burst (the switch snapping) plus a
// quick low thump (the plastic shell).
function click({ tone, thump, level, length }) {
  if (!audio && !setup()) return;
  if (audio.state === 'suspended') audio.resume();
  const now = audio.currentTime;

  const snap = audio.createBufferSource();
  snap.buffer = noise;
  const band = audio.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = tone;
  band.Q.value = 1.4;
  const snapGain = audio.createGain();
  snapGain.gain.setValueAtTime(level, now);
  snapGain.gain.exponentialRampToValueAtTime(0.001, now + length);
  snap.connect(band).connect(snapGain).connect(audio.destination);
  snap.start(now);
  snap.stop(now + length + 0.01);

  const body = audio.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(thump, now);
  body.frequency.exponentialRampToValueAtTime(thump * 0.5, now + length * 2);
  const bodyGain = audio.createGain();
  bodyGain.gain.setValueAtTime(level * 0.6, now);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, now + length * 2);
  body.connect(bodyGain).connect(audio.destination);
  body.start(now);
  body.stop(now + length * 2 + 0.01);
}

// The drive spitting a disk out (a short motor whirr, then the clunk of the
// spring) or swallowing one (two clicks as it seats).
export function ejectSound(out) {
  if (!audio && !setup()) return;
  if (audio.state === 'suspended') audio.resume();
  const now = audio.currentTime;
  if (out) {
    const motor = audio.createOscillator();
    motor.type = 'sawtooth';
    motor.frequency.setValueAtTime(70, now);
    motor.frequency.linearRampToValueAtTime(130, now + 0.16);
    const low = audio.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 600;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    motor.connect(low).connect(gain).connect(audio.destination);
    motor.start(now);
    motor.stop(now + 0.22);
    setTimeout(() => click({ tone: 1300, thump: 110, level: 0.45, length: 0.04 }), 170);
  } else {
    setTimeout(() => click({ tone: 1800, thump: 140, level: 0.3, length: 0.025 }), 200);
    setTimeout(() => click({ tone: 1100, thump: 95, level: 0.4, length: 0.04 }), 330);
  }
}

const press   = () => click({ tone: 2400, thump: 170, level: 0.35, length: 0.022 });
const release = () => click({ tone: 3400, thump: 230, level: 0.2,  length: 0.014 });

window.addEventListener('pointerdown', (e) => { if (e.button === 0) press(); }, true);
window.addEventListener('pointerup',   (e) => { if (e.button === 0) release(); }, true);
