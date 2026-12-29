// The welcome sound, made on the spot: a struck bowl and a warm chord that opens with the eye, then three bells for the three petals.
const SOUND_KEY = 'finance-app-sound';
const soundOn = () => readNote(SOUND_KEY) !== 'off';
const SA = 146.83; // the low D everything is tuned to

// A struck bowl: its higher parts are softer and die sooner.
function bell(ctx, out, hz, at, loud, long) {
  [
    [1, 1, 1],
    [2.003, 0.32, 0.7],
    [2.76, 0.2, 0.42],
    [5.4, 0.07, 0.2],
  ].forEach(([times, part, last]) => {
    const tone = ctx.createOscillator(),
      level = ctx.createGain();
    tone.frequency.value = hz * times;
    level.gain.setValueAtTime(0.0001, at);
    level.gain.exponentialRampToValueAtTime(loud * part, at + 0.012);
    level.gain.exponentialRampToValueAtTime(0.0001, at + long * last);
    tone.connect(level).connect(out);
    tone.start(at);
    tone.stop(at + long * last + 0.05);
  });
}
// Two slightly different strings for each note, so the chord moves a little.
function swell(ctx, out, notes, at, up, down, loud) {
  const level = ctx.createGain(),
    veil = ctx.createBiquadFilter();
  veil.type = 'lowpass';
  veil.frequency.setValueAtTime(260, at);
  veil.frequency.exponentialRampToValueAtTime(2400, at + up);
  veil.frequency.exponentialRampToValueAtTime(420, at + up + down);
  level.gain.setValueAtTime(0, at);
  level.gain.linearRampToValueAtTime(loud, at + up);
  level.gain.setTargetAtTime(0, at + up, down / 6);
  notes.forEach(hz =>
    [-4, 4].forEach(off => {
      const tone = ctx.createOscillator();
      tone.type = 'triangle';
      tone.frequency.value = hz;
      tone.detune.value = off;
      tone.connect(veil);
      tone.start(at);
      tone.stop(at + up + down + 0.05);
    }),
  );
  veil.connect(level).connect(out);
}
// The room it sounds in: noise that fades away.
function room(ctx, long) {
  const echo = ctx.createConvolver(),
    air = ctx.createBuffer(2, ctx.sampleRate * long, ctx.sampleRate);
  for (let side = 0; side < 2; side++) {
    const wave = air.getChannelData(side);
    for (let i = 0; i < wave.length; i++) wave[i] = (Math.random() * 2 - 1) * (1 - i / wave.length) ** 3.2;
  }
  echo.buffer = air;
  return echo;
}
// `full` is the first welcome and follows its pictures; the short one is for coming back.
function play(ctx, full) {
  const all = ctx.createGain(),
    wet = ctx.createGain(),
    guard = ctx.createDynamicsCompressor(),
    t = ctx.currentTime + 0.03;
  all.gain.value = 0.5;
  wet.gain.value = 0.32;
  all.connect(guard);
  all
    .connect(room(ctx, full ? 2.6 : 1.6))
    .connect(wet)
    .connect(guard);
  guard.connect(ctx.destination);
  if (full) {
    swell(ctx, all, [SA, SA * 1.5, SA * 2, SA * 2.5], t + 0.25, 1.2, 4.8, 0.15);
    bell(ctx, all, SA, t + 1.12, 0.34, 3.6);
    [
      [4, 1.3],
      [6, 1.42],
      [8, 1.56],
      [5, 1.98],
      [8, 2.26],
    ].forEach(([times, at], i) => bell(ctx, all, SA * times, t + at, [0.15, 0.13, 0.12, 0.08, 0.09][i], 2.2));
  } else {
    swell(ctx, all, [SA * 2, SA * 3], t, 0.2, 1.6, 0.06);
    [
      [4, 0],
      [6, 0.09],
      [8, 0.19],
    ].forEach(([times, at]) => bell(ctx, all, SA * times, t + at, 0.13, 1.3));
  }
  return all;
}
// Gives back a way to fade it out. A browser that allows no sound before the first tap stays silent instead of playing it late.
function chime(full = false) {
  if (!soundOn() || !globalThis.AudioContext) return () => {};
  const ctx = new AudioContext(),
    all = play(ctx, full),
    end = () => {
      if (ctx.state !== 'closed') ctx.close();
    };
  setTimeout(() => {
    if (ctx.state !== 'running') end();
  }, 200);
  setTimeout(end, full ? 7500 : 3500);
  return () => {
    if (ctx.state === 'running') {
      all.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
      setTimeout(end, 900);
    }
  };
}
