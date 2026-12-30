// The drawn effects: a spectrum around the picture, motes in the air, and the spring behind the heartbeat.
(function (root) {
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const css = (c, a) => `rgba(${c.map((v) => Math.round(v * 255)).join()},${a.toFixed(3)})`;
  // A cover colour, lifted until it reads as light
  const lift = (c, white = 0.42) => { const top = Math.max(...c, 0.05); return mix(c.map((v) => v / top), [1, 1, 1], white); };

  // Mass on a spring: a kick gives it speed, it swings past and settles
  function spring(hz = 2.5, damping = 0.4) {
    const w = 2 * Math.PI * hz;
    let x = 0, v = 0;
    return {
      kick(s) { v = Math.min(30, v + s * 25); },
      step(dt) {
        for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) { const h = Math.min(left, 0.008); v += (-w * w * x - 2 * damping * w * v) * h; x += v * h; }
        if (Math.abs(x) < 0.001 && Math.abs(v) < 0.01) x = v = 0;
        return clamp(x, -0.4, 1.3);
      }
    };
  }

  // Spectrum rays standing on the edge of the cover, or on the progress line
  function rays(canvas) {
    const x = canvas.getContext('2d');
    // Low notes at the top centre, running down both sides to the high ones below
    const at = (r, k) => { const f = k * (r.length - 1), i = Math.floor(f); return r[i] + ((r[i + 1] ?? r[i]) - r[i]) * (f - i); };
    const fit = (w, h, d) => { const W = Math.round(w * d), H = Math.round(h * d); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, h); };
    return {
      // box: cover size and corner, u: layout unit, pad: free space around the cover
      ring(level, { w, h, corner, u, pad, d }, colours, power) {
        fit(w + pad * 2, h + pad * 2, d);
        const half = w + h - 4 * corner + Math.PI * corner, n = Math.round(half / (u * 0.8)), gap = u * 0.75;
        x.lineCap = 'round';
        x.lineWidth = Math.max(1.6, u * 0.17);
        for (let i = 0; i <= n; i++) {
          let s = (i / n) * half, px, py, nx, ny;
          const a = w / 2 - corner, arc = (Math.PI / 2) * corner, b = h - 2 * corner;
          if (s <= a) [px, py, nx, ny] = [w / 2 + s, h, 0, 1];
          else if ((s -= a) <= arc) { const t = s / corner; [nx, ny] = [Math.sin(t), Math.cos(t)]; px = w - corner + nx * corner; py = h - corner + ny * corner; }
          else if ((s -= arc) <= b) [px, py, nx, ny] = [w, h - corner - s, 1, 0];
          else if ((s -= b) <= arc) { const t = s / corner; [nx, ny] = [Math.cos(t), -Math.sin(t)]; px = w - corner + nx * corner; py = corner + ny * corner; }
          else { s -= arc; [px, py, nx, ny] = [w - corner - s, 0, 0, -1]; }
          const v = at(level, i / n), long = Math.min(pad - gap - 2, u * (0.02 + 3.5 * v * power) * (1 - 0.62 * Math.max(0, -ny)));
          x.strokeStyle = css(mix(colours[0], colours[1], i / n), 0.2 + 0.72 * v);
          for (const side of i === 0 || i === n ? [1] : [1, -1]) {
            const cx = side > 0 ? px : w - px, dx = nx * side;
            x.beginPath();
            x.moveTo(pad + cx + dx * gap, pad + h - py - ny * gap);
            x.lineTo(pad + cx + dx * (gap + long), pad + h - py - ny * (gap + long));
            x.stroke();
          }
        }
      },
      line(level, { w, h, u, d }, colours, power) {
        fit(w, h, d);
        const step = u * 0.46, n = Math.floor(w / step / 2);
        x.lineCap = 'round';
        x.lineWidth = Math.max(1.4, u * 0.15);
        for (let i = 0; i <= n; i++) {
          const k = i / n, v = at(level, k * 0.94), long = Math.min(h - x.lineWidth, u * (0.02 + 3 * v * power)) * (1 - 0.35 * k), y = h - x.lineWidth / 2;
          x.strokeStyle = css(mix(colours[0], colours[1], k), (0.14 + 0.7 * v) * (1 - k ** 4));
          for (const side of i ? [1, -1] : [1]) { const px = w / 2 + side * i * step; x.beginPath(); x.moveTo(px, y); x.lineTo(px, y - long); x.stroke(); }
        }
      },
      clear() { if (canvas.width > 1) canvas.width = canvas.height = 1; }
    };
  }

  // Dust in the light. Each kind listens to one part of the music.
  function motes(canvas) {
    const x = canvas.getContext('2d');
    const KINDS = [['treble', 46, 0.13, 0.3, 1], ['mid', 24, 0.34, 0.8, 0.72], ['bass', 9, 2, 4.8, 0.2]];
    let all = null, dots = [], tint = '';
    const make = () => KINDS.flatMap(([band, count, small, large, alpha], kind) => Array.from({ length: count }, () => ({
      band, kind, alpha, x: Math.random(), y: Math.random(), z: 0.35 + 0.65 * Math.random(), r: small + (large - small) * Math.random(), turn: Math.random() * 6.3, vx: 0, vy: 0
    })));
    const paint = (colours) => {
      if (tint === String(colours)) return;
      tint = String(colours);
      dots = [mix(colours[1], [1, 1, 1], 0.5), mix(colours[0], [1, 1, 1], 0.2), colours[0]].map((c, i) => {
        const s = document.createElement('canvas'), g = s.getContext('2d');
        s.width = s.height = 64;
        const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        for (const [at, a] of i === 2 ? [[0, 0.8], [0.55, 0.62], [0.85, 0.2], [1, 0]] : [[0, 1], [0.25, 0.8], [0.55, 0.22], [1, 0]]) f.addColorStop(at, css(c, a));
        g.fillStyle = f;
        g.fillRect(0, 0, 64, 64);
        return s;
      });
    };
    return {
      draw(dt, now, ear, { w, h, u, centre, quiet }, colours, power) {
        all = all || make();
        paint(colours);
        const d = 0.6, W = Math.round(w * d), H = Math.round(h * d);
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        x.clearRect(0, 0, W, H);
        const push = Math.max(ear.hit * 0.7, ear.kick) * power, air = 0.5 + 1.5 * ear.loud, drag = Math.exp(-1.7 * dt);
        for (const p of all) {
          if (push) {
            const dx = (p.x - centre[0]) * (w / h), dy = p.y - centre[1], far = Math.hypot(dx, dy) + 0.16;
            p.vx += (dx / far) * push * 0.085 * p.z / (far + 0.35); p.vy += (dy / far) * push * 0.085 * p.z / (far + 0.35);
          }
          p.vx *= drag; p.vy *= drag;
          p.turn += dt * (0.35 + 0.5 * p.z);
          p.x += dt * (p.vx * (h / w) + 0.006 * Math.sin(p.turn) * air * p.z);
          p.y += dt * (p.vy + 0.013 * p.z * air + 0.004 * Math.cos(p.turn * 0.8));
          if (p.y > 1.08) { p.y = -0.08; p.x = Math.random(); } else if (p.y < -0.1) p.y = 1.06;
          if (p.x > 1.08) p.x = -0.06; else if (p.x < -0.08) p.x = 1.06;
          const live = ear[p.band], r = p.r * u * p.z * (1 + 0.35 * live * power) * d;
          // Fainter where the words are
          x.globalAlpha = clamp(p.alpha * (0.36 + (0.6 + 0.5 * power) * live) * (0.5 + 0.5 * p.z) * (p.kind ? 1 : 0.7 + 0.3 * Math.sin(p.turn * 5)) * (p.x > quiet ? 0.55 : 1) * (0.35 + 0.65 * ear.presence), 0, 1);
          x.drawImage(dots[p.kind], p.x * W - r, p.y * H - r, r * 2, r * 2);
        }
        x.globalAlpha = 1;
      },
      clear() { if (canvas.width > 1) canvas.width = canvas.height = 1; }
    };
  }

  root.GocNhac = Object.assign(root.GocNhac || {}, { spring, rays, motes, lift });
})(self);
