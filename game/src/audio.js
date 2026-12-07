// All sound in Senja Strikers, made with the WebAudio oscillator and a
// generated noise buffer. No audio files, no network: every sound is
// synthesised in this file.

export function createSound() {
  const sound = {
    ctx: null,
    enabled: true,
  };

  sound.unlock = function unlock() {
    if (!sound.ctx) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        sound.ctx = new AudioContext();
      } catch (err) {
        sound.ctx = null;
      }
    }
    if (sound.ctx && sound.ctx.state === 'suspended') sound.ctx.resume();
  };

  function tone(freqStart, freqEnd, seconds, type, gainValue, when) {
    if (!sound.ctx || !sound.enabled) return;
    const t0 = sound.ctx.currentTime + (when || 0);
    const osc = sound.ctx.createOscillator();
    const gain = sound.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqStart, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + seconds);
    gain.gain.setValueAtTime(gainValue || 0.12, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain);
    gain.connect(sound.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noiseBurst(seconds, gainValue, when) {
    if (!sound.ctx || !sound.enabled) return;
    const t0 = sound.ctx.currentTime + (when || 0);
    const length = Math.floor(sound.ctx.sampleRate * seconds);
    const buffer = sound.ctx.createBuffer(1, length, sound.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const source = sound.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = sound.ctx.createGain();
    gain.gain.setValueAtTime(gainValue || 0.15, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    const filter = sound.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(sound.ctx.destination);
    source.start(t0);
  }

  // A soft thump when a foot meets the ball.
  sound.kick = function kick(hard) {
    tone(hard ? 150 : 190, 55, 0.09, 'triangle', hard ? 0.22 : 0.14);
    noiseBurst(0.05, 0.08);
  };

  // The referee's whistle: two short blasts for full time, one long for a goal.
  sound.whistle = function whistle(blasts) {
    const count = blasts || 1;
    for (let i = 0; i < count; i += 1) {
      tone(2350, 2250, 0.28, 'square', 0.05, i * 0.36);
    }
  };

  // Crowd roar when the ball crosses the line: noise swell plus a rising cheer.
  sound.cheer = function cheer() {
    noiseBurst(1.4, 0.22);
    tone(520, 780, 0.5, 'sawtooth', 0.04, 0.05);
    tone(660, 990, 0.5, 'sawtooth', 0.04, 0.15);
  };

  // A short click for menus and kick-off.
  sound.click = function click() {
    tone(880, 880, 0.06, 'sine', 0.08);
  };

  return sound;
}
