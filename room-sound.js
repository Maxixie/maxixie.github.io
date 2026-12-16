'use strict';
// One mono buffer per effect, synthesized on first use. No network or audio input.
function tableSound() {
  const rate = 32000;
  const duration = {deal:.34, flop:.42, fold:.27, chip:.21, check:.28, turn:.38, join:.36, win:.78};
  const clips = new Map(), active = new Set();
  let ctx, muted = false, generation = 0, waking;

  // Call synchronously from a tap, including the first tap after an interruption.
  function unlock() {
    if (muted) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      const fresh = !ctx || ctx.state === 'closed';
      if (fresh) {
        ctx = new Audio();
        clips.clear();
        active.clear();
      }
      if (!fresh && ctx.state === 'running') return;
      if (ctx.state !== 'running') waking = ctx.resume()?.catch(() => {});
      // Start a silent frame inside the gesture for older mobile Safari.
      const frame = ctx.createBufferSource();
      frame.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      frame.connect(ctx.destination);
      frame.onended = () => frame.disconnect();
      frame.start();
    } catch { /* Audio availability should never block starting a hand. */ }
  }

  function render(kind) {
    const buffer = ctx.createBuffer(1, Math.ceil(duration[kind] * rate), rate);
    const samples = buffer.getChannelData(0), tau = Math.PI * 2;
    // Damped body resonance. Slight downward pitch on impact softens the transient.
    function ring(at, hz, length, level, rise = .001, bend = .035) {
      let phase = 0;
      const first = Math.round(at*rate), step = tau*hz/rate;
      for (let n = 0; n < length*rate && first+n < samples.length; n++) {
        const t = n/rate;
        phase += step * (1 + bend*Math.exp(-t*95));
        samples[first+n] += level*Math.min(1, t/rise)*Math.exp(-6*t/length)*Math.sin(phase);
      }
    }
    // A swept band of friction noise, with a soft attack and a fading tail.
    function rub(at, length, from, to, level, attack = .12) {
      let low = 0, band = 0;
      const first = Math.round(at*rate), count = Math.ceil(length*rate);
      const f = hz => 2*Math.sin(Math.PI*hz/rate);
      const a = f(from), delta = f(to)-a;
      for (let n = 0; n < count && first+n < samples.length; n++) {
        const u = n/count, k = a + delta*u;
        low += k*band;
        band += k*(2*Math.random()-1-low-.74*band);
        samples[first+n] += level*band*Math.min(1,u/attack)*(1-u)*(1-u);
      }
    }
    function paper(at, speed, level) {
      rub(at, .135*speed, 1350, 3600, .66*level, .27);
      rub(at+.036*speed, .082*speed, 2850, 950, .7*level, .17);
      rub(at+.082*speed, .058*speed, 1100, 520, .93*level, .045);
      ring(at+.083*speed, 245/speed, .075, .26*level);
    }
    function clink(at, scale, level) {
      rub(at, .026, 3400, 1700, .57*level, .035);
      ring(at, 935*scale, .037, .51*level);
      ring(at, 2140*scale, .061, .31*level);
      ring(at, 3390*scale, .024, .17*level);
      ring(at, 385*scale, .039, .23*level);
    }
    function knock(at, scale, level) {
      rub(at, .032, 1300, 560, .41*level, .03);
      ring(at, 178*scale, .111, .55*level, .001, .14);
      ring(at, 414*scale, .067, .41*level);
      ring(at, 790*scale, .022, .14*level);
    }
    function mallet(at, hz, level, length) {
      ring(at, hz, length, .61*level, .008, .003);
      ring(at, hz*2.013, length*.54, .12*level, .006, .002);
      ring(at, hz*3.92, length*.2, .043*level, .003, 0);
      rub(at, .026, 880, 480, .14*level);
    }
    switch (kind) {
      case 'deal': paper(0, .95, .88); paper(.133, 1.06, 1); break;
      case 'flop': paper(0, .84, .83); paper(.095, .92, .91); paper(.19, .98, 1); break;
      case 'fold': rub(0, .245, 1590, 450, .86, .16); rub(.04, .156, 2620, 880, .36); break;
      case 'chip': clink(0, 1, 1); clink(.032, 1.13, .66); clink(.087, .86, .47); break;
      case 'check': knock(0, 1, 1); knock(.109, 1.07, .78); break;
      case 'turn': mallet(0, 523.25, .75, .23); mallet(.105, 784, .94, .26); break;
      case 'join': mallet(0, 392, .7, .29); mallet(.051, 493.88, .61, .28); break;
      case 'win':
        mallet(0, 293.66, .82, .5);
        mallet(.083, 440, .66, .5);
        mallet(.161, 587.33, .71, .54);
        mallet(.236, 739.99, .56, .53);
        break;
    }
    // Reserve headroom for several overlapping events, especially on a fast table.
    for (let i=0; i<samples.length; i++) samples[i] = .21*Math.tanh(samples[i]);
    return buffer;
  }

  function mute(disabled) {
    muted = !!disabled;
    if (!muted) return;
    generation++;
    for (const voice of active) {
      try { voice.stop(); } catch {}
      voice.disconnect();
    }
    active.clear();
  }

  function play(kind) {
    if (muted || !ctx || document.hidden || !Object.hasOwn(duration, kind)) return;
    if (ctx.state !== 'running') {
      // A tap may request an effect in the same frame as the initial resume().
      const stamp = Date.now(), ticket = generation;
      waking?.then(() => {
        if (ctx.state === 'running' && ticket === generation && Date.now()-stamp < 180) play(kind);
      });
      return;
    }
    try {
      if (!clips.has(kind)) clips.set(kind, render(kind));
      const voice = ctx.createBufferSource();
      voice.buffer = clips.get(kind);
      if (!['turn','join','win'].includes(kind)) voice.playbackRate.value = .965 + Math.random()*.07;
      voice.connect(ctx.destination);
      voice.onended = () => { active.delete(voice); voice.disconnect(); };
      if (active.size >= 4) {
        const oldest = active.values().next().value;
        oldest.stop();
        active.delete(oldest);
      }
      voice.start();
      active.add(voice);
    } catch { /* Continue without sound if the OS interrupts the output. */ }
  }
  return {unlock, play, mute};
}
