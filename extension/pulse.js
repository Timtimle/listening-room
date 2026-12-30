// Hears how the music moves. Works on a copy of the sound (captureStream): what you hear is
// never touched, and nothing is recorded, kept or sent.
(function (root) {
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  // Follows a value: fast on the way up, slow on the way down, the same at any frame rate
  const ease = (now, goal, dt, up, down) => goal + (now - goal) * Math.exp(-dt / (goal > now ? up : down));

  const HZ = 22050 / 1024;               // width of one frequency bin
  const bin = (hz) => Math.round(hz / HZ);
  const BANDS = { sub: [25, 65], bass: [65, 160], mid: [180, 2000], treble: [2200, 8000] };
  const FEEL = { sub: [0.03, 0.26], bass: [0.03, 0.24], mid: [0.06, 0.32], treble: [0.03, 0.2] };
  const RAYS = 48;                       // bands of the drawn spectrum, 55 Hz to 9 kHz
  const EDGES = Array.from({ length: RAYS + 1 }, (_, i) => 55 * (9000 / 55) ** (i / RAYS) / HZ);

  // Loudness of a stretch of the spectrum, summed as power: one clear note weighs what it should
  const POWER = Float64Array.from({ length: 256 }, (_, b) => 10 ** (((b / 255) * 80 - 90) / 10));
  const strength = (b, from, to) => { let s = 0; for (let i = from; i <= to; i++) s += POWER[b[i]]; return clamp(((10 * Math.log10(s / (to - from + 1)) + 90) / 80) * 255, 0, 255); };

  // Finds sudden rises: a jump well above what this passage has been doing lately
  function onset(rest, least) {
    const past = new Float32Array(44);
    let at = 0, since = 9;
    return (rise, dt) => {
      since += dt;
      let mean = 0, spread = 0;
      for (const v of past) mean += v;
      mean /= past.length;
      for (const v of past) spread += Math.abs(v - mean);
      spread /= past.length;
      past[at] = rise; at = (at + 1) % past.length;
      if (rise < mean + 1.8 * spread + least || since < rest) return 0;
      since = 0;
      return clamp((rise - mean) / (3.4 * spread + 3 * least), 0.3, 1);
    };
  }

  // Pure arithmetic, no browser needed: spectrum in (bytes, 90 to 10 dB below full), feelings out
  function follower() {
    const out = { sub: 0, bass: 0, mid: 0, treble: 0, loud: 0, presence: 0, kick: 0, hit: 0, beat: 0, bpm: 0, sure: 0, rays: new Float32Array(RAYS) };
    const range = {}, before = new Uint8Array(512), own = new Float32Array(RAYS), curve = new Float32Array(180);
    for (const k of [...Object.keys(BANDS), 'loud', 'rays']) range[k] = { lo: 60, hi: 120 };
    const kicks = onset(0.2, 5), hits = onset(0.12, 4);
    let first = true, open = false, held = 0, spot = 0, wait = 0, sinceBeat = 9, pace = 1 / 30;

    // Automatic sensitivity: each band is measured against its own recent quiet and loud
    const place = (k, v, dt) => {
      const r = range[k];
      r.hi = Math.max(v, r.hi - 3.2 * dt);
      r.lo = Math.min(v, r.lo + 2.2 * dt);
      const span = Math.max(38, r.hi - r.lo);
      return clamp((v - (r.hi - span)) / span, 0, 1);
    };
    const mean = (b, from, to) => { let s = 0; for (let i = from; i <= to; i++) s += b[i]; return s / (to - from + 1); };

    // How regular are the onsets? Compares the curve with itself, shifted by every plausible beat length
    function tempo() {
      const n = curve.length, get = (i) => curve[(spot + i) % n];
      let avg = 0;
      for (const v of curve) avg += v;
      avg /= n;
      const like = (lag) => { let s = 0; for (let i = lag; i < n; i++) s += (get(i) - avg) * (get(i - lag) - avg); return s / (n - lag); };
      const whole = like(0), from = Math.round(0.34 / pace), to = Math.min(n >> 1, Math.round(1 / pace));
      let best = 0, lag = 0;
      for (let l = from; l <= to; l++) { const v = like(l) + 0.5 * like(Math.min(n - 1, l * 2)); if (v > best) { best = v; lag = l; } }
      out.sure = whole > 0 ? clamp(best / (1.5 * whole), 0, 1) : 0;
      if (!lag) return;
      const a = like(lag - 1), b = like(lag), c = like(lag + 1), bend = a - 2 * b + c;
      out.bpm = Math.round(60 / ((lag + (bend < 0 ? (0.5 * (a - c)) / bend : 0)) * pace));
    }

    return {
      out,
      step(b, rms, dt) {
        dt = clamp(dt, 0.004, 0.2);
        pace += (dt - pace) * 0.05;
        // Silence closes the gate, so hiss is never blown up into movement
        if (rms > 0.0012) { open = true; held = 0; } else if (rms < 0.0006 && (held += dt) > 0.15) open = false;
        out.presence = ease(out.presence, open ? 1 : 0, dt, 0.4, 0.9);
        if (out.presence < 0.002) out.presence = 0;

        for (const [k, [from, to]] of Object.entries(BANDS)) {
          const level = place(k, strength(b, bin(from), bin(to)), dt) ** 1.35 * out.presence;
          out[k] = ease(out[k], level, dt, ...FEEL[k]);
        }
        out.loud = ease(out.loud, place('loud', clamp(255 + 3.19 * (20 * Math.log10(rms + 1e-6) + 6), 0, 255), dt) * out.presence, dt, 0.12, 0.7);

        // Rises since the last look: low end for kicks, everything above for notes
        let low = 0, high = 0;
        if (!first) {
          for (let i = 1; i <= 7; i++) low += Math.max(0, b[i] - before[i]);
          // Per musical band, squared: a single soft note counts as much as a wide crash
          for (let i = 10; i < RAYS; i++) {
            const from = Math.round(EDGES[i]), to = Math.max(from, Math.round(EDGES[i + 1]) - 1);
            high += Math.max(0, mean(b, from, to) - mean(before, from, to)) ** 2;
          }
        }
        first = false;
        before.set(b.subarray(0, 512));
        low /= 7; high = Math.sqrt(high / (RAYS - 10));
        out.kick = kicks(low, dt) * out.presence;
        out.hit = hits(high, dt) * out.presence;

        curve[spot] = low * 0.6 + high;
        spot = (spot + 1) % curve.length;
        if ((wait += dt) > 0.6) { wait = 0; tempo(); }
        // A beat is an onset that is really in the music, but not faster than its pulse
        sinceBeat += dt;
        const strike = Math.max(out.kick, out.hit * 0.8), gap = out.sure > 0.3 && out.bpm ? 0.62 * (60 / out.bpm) : 0.42;
        out.beat = strike && sinceBeat > gap ? strike : 0;
        if (out.beat) sinceBeat = 0;

        const top = range.rays;
        let peak = 0;
        const raw = [];
        for (let i = 0; i < RAYS; i++) {
          const from = EDGES[i], to = Math.max(from + 0.01, EDGES[i + 1]);
          // Narrow bands sit between two bins; high ones are lifted, as music falls off up there
          const v = to - from < 1 ? b[Math.floor(from)] * (1 - (from % 1)) + b[Math.floor(from) + 1] * (from % 1) : mean(b, Math.round(from), Math.max(Math.round(from), Math.round(to) - 1));
          raw.push(v + i * 1.35 * Math.min(1, v / 45));
          peak = Math.max(peak, raw[i]);
        }
        top.hi = Math.max(peak, top.hi - 5 * dt);
        for (let i = 0; i < RAYS; i++) {
          // Judged half against the loudest band, half against itself: high notes get to show too
          own[i] = Math.max(raw[i], own[i] - 5 * dt);
          const roof = Math.max(top.hi - 74, 0.4 * top.hi + 0.6 * own[i]);
          raw[i] = clamp((raw[i] - (roof - 84)) / 84, 0, 1) ** 1.8;
        }
        for (let i = 0; i < RAYS; i++) {
          // Neighbours lean on each other, which draws a line instead of a comb
          const v = Math.max(raw[i] * 0.86, 0.25 * (raw[i - 1] ?? raw[i]) + 0.5 * raw[i] + 0.25 * (raw[i + 1] ?? raw[i])) * out.presence;
          out.rays[i] = ease(out.rays[i], v, dt, 0.028, 0.19);
        }
        return out;
      },
      // No sound to follow: let everything sink back
      rest(dt) {
        for (const k of ['sub', 'bass', 'mid', 'treble', 'loud', 'presence']) out[k] = out[k] < 0.002 ? 0 : ease(out[k], 0, dt, 0.1, 0.45);
        for (let i = 0; i < RAYS; i++) out.rays[i] = out.rays[i] < 0.002 ? 0 : ease(out.rays[i], 0, dt, 0.1, 0.4);
        out.kick = out.hit = out.beat = 0;
        first = true;
        return out;
      }
    };
  }

  function pulse() {
    let ctx = null, node = null, source = null, stream = null, video = null, bytes = null, wave = null, ears = follower(), silent = 0, resting = true, live = false;

    function drop() {
      if (source) source.disconnect();
      if (stream) for (const t of stream.getTracks()) t.stop();
      source = stream = null;
      live = false;
    }
    const me = {
      get out() { return ears.out; },
      get live() { return live; },
      // Call for every new song; the old copy of the sound ends with the old video
      attach(v) {
        drop();
        video = v;
        ears = follower(); silent = 0;
        if (!v || !v.captureStream) return;
        try {
          stream = v.captureStream();
          for (const t of stream.getVideoTracks()) { stream.removeTrack(t); t.stop(); }
          const [sound] = stream.getAudioTracks();
          if (!sound) { stream.addEventListener('addtrack', () => video === v && setTimeout(() => video === v && me.attach(v), 0), { once: true }); return; }
          sound.addEventListener('ended', () => { if (video === v) setTimeout(() => video === v && !v.ended && me.attach(v), 400); }, { once: true });
          // Half the usual rate is plenty for rhythm and halves the work
          ctx = ctx || new AudioContext({ latencyHint: 'balanced', sampleRate: 22050 });
          node = node || new AnalyserNode(ctx, { fftSize: 1024, smoothingTimeConstant: 0, minDecibels: -90, maxDecibels: -10 });
          bytes = bytes || new Uint8Array(node.frequencyBinCount);
          wave = wave || new Float32Array(node.fftSize);
          source = ctx.createMediaStreamSource(new MediaStream([sound]));
          source.connect(node);
          live = true;
          if (!resting) ctx.resume().catch(() => {});
        } catch { drop(); }
      },
      rest(yes) {
        if (yes === resting) return;
        resting = yes;
        if (ctx) (yes ? ctx.suspend() : ctx.resume()).catch(() => {});
      },
      read(dt) {
        if (!source || resting || ctx.state !== 'running') return ears.rest(dt);
        node.getByteFrequencyData(bytes);
        node.getFloatTimeDomainData(wave);
        let sum = 0;
        for (let i = 0; i < wave.length; i += 2) sum += wave[i] * wave[i];
        const rms = Math.sqrt(sum / (wave.length / 2));
        // Five seconds of nothing at all: say so, but keep listening in case it is a long pause
        silent = rms ? 0 : silent + dt;
        live = silent <= 5;
        return ears.step(bytes, rms, dt);
      },
      close() { drop(); video = null; me.rest(true); }
    };
    return me;
  }

  root.GocNhac = Object.assign(root.GocNhac || {}, { pulse, follower });
  if (typeof module !== 'undefined') module.exports = root.GocNhac;
})(typeof self !== 'undefined' ? self : globalThis);
