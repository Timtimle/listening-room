// Listens to how the music moves: bass, middle and treble as numbers from 0 to 1.
// It reads a copy of the sound (captureStream), so what you hear is never touched.
(function (root) {
  function pulse() {
    const out = { bass: 0, mid: 0, high: 0, live: false };
    const bands = [[2, 7], [12, 58], [92, 230]], name = ['bass', 'mid', 'high'];
    let ctx = null, node = null, source = null, stream = null, video = null, bytes = null, average = [], peak = [], silent = 0, resting = true;

    function drop() {
      if (source) source.disconnect();
      if (stream) for (const t of stream.getTracks()) t.stop();
      source = stream = null;
      out.live = false;
    }

    return {
      out,
      // Call for every new song; the old copy of the sound ends with the old video
      attach(v) {
        drop();
        video = v;
        average = [0, 0, 0]; peak = [60, 60, 60]; silent = 0;
        if (!v || !v.captureStream) return;
        try {
          stream = v.captureStream();
          for (const t of stream.getVideoTracks()) { stream.removeTrack(t); t.stop(); }
          const [sound] = stream.getAudioTracks();
          if (!sound) { stream.addEventListener('addtrack', () => video === v && setTimeout(() => this.attach(v), 0), { once: true }); return; }
          sound.addEventListener('ended', () => { if (video === v) setTimeout(() => video === v && !v.ended && this.attach(v), 400); }, { once: true });
          // Big buffers and a low rate: enough for rhythm, almost nothing for the processor
          ctx = ctx || new AudioContext({ latencyHint: 'playback', sampleRate: 22050 });
          node = node || new AnalyserNode(ctx, { fftSize: 1024, smoothingTimeConstant: 0.55 });
          bytes = bytes || new Uint8Array(node.frequencyBinCount);
          source = ctx.createMediaStreamSource(new MediaStream([sound]));
          source.connect(node);
          out.live = true;
          if (!resting) ctx.resume().catch(() => {});
        } catch { drop(); }
      },
      rest(yes) {
        if (yes === resting) return;
        resting = yes;
        if (ctx) (yes ? ctx.suspend() : ctx.resume()).catch(() => {});
      },
      // Quick to rise, slow to fall, measured against the song's own loudness
      read() {
        const on = out.live && !resting && ctx.state === 'running';
        if (on) {
          node.getByteFrequencyData(bytes);
          if (!bytes[4] && !bytes[30]) { if (++silent > 150) out.live = false; } else silent = 0;
        }
        bands.forEach(([a, b], i) => {
          let level = 0;
          if (on) {
            let sum = 0;
            for (let k = a; k <= b; k++) sum += bytes[k];
            const v = sum / (b - a + 1);
            average[i] += (v - average[i]) * 0.02;
            peak[i] = Math.max(v, peak[i] - 0.12, average[i] + 14);
            const floor = average[i] * 0.86;
            level = Math.min(1, Math.max(0, (v - floor) / (peak[i] - floor)));
          }
          const now = out[name[i]];
          out[name[i]] = now + (level - now) * (level > now ? 0.42 : 0.11);
        });
        return out;
      },
      close() { drop(); video = null; this.rest(true); }
    };
  }
  root.GocNhac = Object.assign(root.GocNhac || {}, { pulse });
})(self);
