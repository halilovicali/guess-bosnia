let audio;

export function unlockAudio() {
  if (audio?.state === 'running' || !window.AudioContext) return;
  audio ??= new window.AudioContext();
  audio.resume().catch(() => {});
}

export function playRevealSound() {
  if (audio?.state !== 'running') return;
  const start = audio.currentTime;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.type = 'sine';
  tone.frequency.setValueAtTime(660, start);
  tone.frequency.setValueAtTime(880, start + 0.045);
  volume.gain.setValueAtTime(0.001, start);
  volume.gain.exponentialRampToValueAtTime(0.1, start + 0.018);
  volume.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
  tone.connect(volume);
  volume.connect(audio.destination);
  tone.start(start);
  tone.stop(start + 0.19);
}

export function playClockTick() {
  if (audio?.state !== 'running') return;
  const start = audio.currentTime;
  const tick = audio.createOscillator();
  const volume = audio.createGain();
  tick.type = 'triangle';
  tick.frequency.setValueAtTime(950, start);
  tick.frequency.exponentialRampToValueAtTime(420, start + 0.028);
  volume.gain.setValueAtTime(0.13, start);
  volume.gain.exponentialRampToValueAtTime(0.001, start + 0.045);
  tick.connect(volume);
  volume.connect(audio.destination);
  tick.start(start);
  tick.stop(start + 0.05);
}

