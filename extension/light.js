// Background: the cover's own colours, moving like light through a dark room.
(function (root) {
  const FRAG = `precision highp float;
uniform sampler2D a, b; uniform float m, t, asp, dim, sway; uniform vec3 beat; uniform vec3 a1, a2, b1, b2; varying vec2 u;
vec2 fold(vec2 p) { return abs(mod(p + 1.0, 2.0) - 1.0); }
vec2 flow(vec2 p, float zoom, float s) {
  float r = length(p), w = 0.5 * sin(s * 0.09) + 0.85 * exp(-1.6 * r);
  p = mat2(cos(w), -sin(w), sin(w), cos(w)) * p;
  for (int i = 1; i < 5; i++) {
    float k = float(i);
    p.x += 0.29 / k * sin(k * 1.9 * p.y + s * (0.23 + 0.03 * k) + k * 1.7);
    p.y += 0.29 / k * cos(k * 1.6 * p.x + s * (0.19 + 0.04 * k) + k * 2.9);
  }
  return fold(p * zoom + 0.5);
}
float pool(vec2 p, vec2 c, float r) { vec2 d = (p - c) / r; return exp(-dot(d, d)); }
void main() {
  vec2 p = (u - 0.5) * vec2(asp, 1.0);
  // Two layers at different depths
  p *= 1.0 - 0.035 * beat.x;
  vec2 far = flow(p * 0.72 + 0.4, 0.42, t * 0.7 + 60.0), near = flow(p, 0.52, t);
  vec3 cf = mix(texture2D(a, far).rgb, texture2D(b, far).rgb, m), cn = mix(texture2D(a, near).rgb, texture2D(b, near).rgb, m);
  vec3 c = mix(cf * 0.86, cn, 0.6 + 0.16 * sin(t * 0.13 + p.x * 1.4));
  // Two slow pools of light in the cover's strongest colours
  vec3 l1 = mix(a1, b1, m), l2 = mix(a2, b2, m);
  float x = 0.5 * asp;
  c += l1 * (0.30 + 0.20 * beat.x) * pool(p, vec2(x * 0.75 * sin(t * 0.071 + 0.6), 0.36 * cos(t * 0.093)), 0.52);
  c += l2 * (0.24 + 0.16 * beat.y) * pool(p, vec2(x * 0.85 * cos(t * 0.058 + 2.2), 0.42 * sin(t * 0.081 + 1.1)), 0.46);
  c *= 1.0 - 0.34 * smoothstep(0.30, 1.05, length((u - 0.5) * vec2(1.15, 1.0)) * 1.35);
  // Three ribbons of light along the bottom, rocking with bass, middle and treble
  float h = 1.0 - u.y, on = max(beat.x, max(beat.y, beat.z));
  if (on > 0.004 && h < 0.5) {
    for (int i = 0; i < 3; i++) {
      float k = float(i), b = i == 0 ? beat.x : i == 1 ? beat.y : beat.z, a = 0.010 + (0.062 - 0.012 * k) * b;
      float y = 0.085 + 0.052 * k + a * sin(p.x * (2.3 + 1.1 * k) + sway * (1.0 + 0.23 * k) + k * 2.1) + 0.55 * a * sin(p.x * (4.7 - 0.9 * k) - sway * 0.7 + k);
      float d = h - y, edge = exp(-d * d / (d > 0.0 ? 0.00030 : 0.0016)), body = smoothstep(-0.16, 0.0, d) * step(d, 0.0);
      c += (i == 1 ? l2 : i == 0 ? l1 : mix(l1, l2, 0.5) + 0.05) * (0.42 * edge + 0.16 * body) * min(1.0, on * 1.6) * (0.55 + 0.6 * b);
    }
  }
  // Never brighter than white text can sit on
  float g = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c *= 0.40 / max(0.40, g + 0.35 * max(0.0, g - 0.3));
  gl_FragColor = vec4(c * dim, 1.0);
}`;

  // Darkens but keeps the hue, so a near-white area shows its real tint instead of grey
  function deepen(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, ch = hi - lo;
    let sat = ch < 0.012 ? 0 : ch / (1 - Math.abs(2 * l - 1) + 1e-4);
    sat = Math.min(0.76, Math.pow(Math.min(1, sat), 0.8));
    const hue = !ch ? 0 : hi === r ? ((g - b) / ch + 6) % 6 : hi === g ? (b - r) / ch + 2 : (r - g) / ch + 4;
    const L = 0.115 + 0.335 * l, C = (1 - Math.abs(2 * L - 1)) * sat, X = C * (1 - Math.abs((hue % 2) - 1)), m = L - C / 2;
    const t = [[C, X, 0], [X, C, 0], [0, C, X], [0, X, C], [X, 0, C], [C, 0, X]][Math.floor(hue) % 6];
    return [t[0] + m, t[1] + m, t[2] + m, hue, C];
  }

  // The two strongest hues that are clearly apart from each other
  function accents(px) {
    const bins = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
    for (const [r, g, b, hue, c] of px) { const n = bins[Math.floor(hue * 2) % 12], w = c * c; n[0] += r * w; n[1] += g * w; n[2] += b * w; n[3] += w; }
    const order = bins.map((n, i) => [n, i]).sort((x, y) => y[0][3] - x[0][3]);
    const [first, at] = order[0];
    const other = order.find(([n, i]) => { const d = Math.abs(i - at); return Math.min(d, 12 - d) >= 3 && n[3] > first[3] * 0.06; });
    const rgb = (n) => (n && n[3] > 0.001 ? [n[0] / n[3], n[1] / n[3], n[2] / n[3]] : [0.16, 0.16, 0.18]);
    return [rgb(first), rgb(other ? other[0] : first)];
  }

  function light(canvas) {
    let gl = null, at = {}, failed = false, now = null, old = null, mixFrom = 0, clock = Math.random() * 200, last = 0, pace = 0, dim = 1, sway = 0;

    function start() {
      const g = canvas.getContext('webgl', { antialias: false, powerPreference: 'low-power' });
      if (!g) return null;
      const p = g.createProgram();
      for (const [type, code] of [[g.VERTEX_SHADER, 'attribute vec2 p; varying vec2 u; void main() { u = p * vec2(0.5, -0.5) + 0.5; gl_Position = vec4(p, 0.0, 1.0); }'], [g.FRAGMENT_SHADER, FRAG]]) {
        const s = g.createShader(type);
        g.shaderSource(s, code); g.compileShader(s); g.attachShader(p, s);
      }
      g.bindAttribLocation(p, 0, 'p');
      g.linkProgram(p);
      if (!g.getProgramParameter(p, g.LINK_STATUS)) return null;
      g.useProgram(p);
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
      g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
      g.enableVertexAttribArray(0);
      g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      at = {};
      for (const k of ['a', 'b', 'm', 't', 'asp', 'dim', 'sway', 'beat', 'a1', 'a2', 'b1', 'b2']) at[k] = g.getUniformLocation(p, k);
      return g;
    }
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; failed = true; for (const s of [now, old]) if (s) s.tex = null; });
    canvas.addEventListener('webglcontextrestored', () => { failed = false; pace = 1; });

    const texture = (s) => {
      if (s.tex) return s.tex;
      s.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, s.tex);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s.c);
      return s.tex;
    };

    return {
      // Takes the colours of src, cropped to box
      set(src, box) {
        const N = 48, small = document.createElement('canvas'), c = document.createElement('canvas');
        small.width = small.height = N; c.width = c.height = 128;
        const q = small.getContext('2d', { willReadFrequently: true }), x = c.getContext('2d');
        let pair = [[0.16, 0.16, 0.18], [0.16, 0.16, 0.18]];
        try {
          q.filter = 'blur(1.5px)';
          q.drawImage(src, ...box, -2, -2, N + 4, N + 4);
          const img = q.getImageData(0, 0, N, N), d = img.data, px = [];
          for (let i = 0; i < d.length; i += 4) {
            const o = deepen(d[i], d[i + 1], d[i + 2]);
            px.push(o);
            d[i] = o[0] * 255; d[i + 1] = o[1] * 255; d[i + 2] = o[2] * 255; d[i + 3] = 255;
          }
          q.putImageData(img, 0, 0);
          pair = accents(px);
        } catch { q.filter = 'none'; q.fillStyle = 'rgba(0,0,0,.55)'; q.fillRect(0, 0, N, N); }
        x.filter = 'blur(7px)';
        x.imageSmoothingQuality = 'high';
        x.drawImage(small, -14, -14, 156, 156);
        if (old && old.tex && gl) gl.deleteTexture(old.tex);
        old = now;
        now = { c, pair, tex: null };
        mixFrom = performance.now();
        pace = Math.max(pace, 0.02);
        return { tint: pair[0], picture: c };
      },
      // Eases to a stop when paused, then stops drawing altogether
      draw(time, playing, still, level = 1, beat = null) {
        if (!now) return;
        const step = Math.min(90, time - last) / 1000;
        last = time;
        const goal = still ? 0 : playing ? 1 : 0;
        pace += (goal - pace) * Math.min(1, step * (goal ? 1.6 : 0.8));
        dim += (level - dim) * Math.min(1, step * 2.6);
        const mixing = !!old || Math.abs(level - dim) > 0.004, resized = canvas.clientWidth && canvas.dataset.shape !== `${innerWidth}x${innerHeight}`;
        if (pace < 0.012 && !mixing && !resized && now.tex) return;
        const [b, m, h] = beat && !still ? [beat.bass, beat.mid, beat.high] : [0, 0, 0];
        clock += step * pace * (1 + 0.8 * m);
        sway += step * pace * (0.9 + 2.2 * m + 1.2 * b);
        if (!gl && !failed) { gl = start(); failed = !gl; }
        if (!gl) { canvas.style.background = `center / cover url(${now.url || (now.url = now.c.toDataURL())})`; return; }
        const W = 320, H = Math.max(1, Math.round((320 * innerHeight) / innerWidth));
        if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
        canvas.dataset.shape = `${innerWidth}x${innerHeight}`;
        gl.viewport(0, 0, W, H);
        const k = old ? Math.min(1, (time - mixFrom) / 1700) : 1, from = old || now;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texture(from));
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texture(now));
        gl.uniform1i(at.a, 0); gl.uniform1i(at.b, 1);
        gl.uniform1f(at.m, k * k * (3 - 2 * k)); gl.uniform1f(at.t, clock); gl.uniform1f(at.asp, W / H);
        gl.uniform1f(at.dim, dim); gl.uniform1f(at.sway, sway); gl.uniform3f(at.beat, b * pace, m * pace, h * pace);
        gl.uniform3fv(at.a1, from.pair[0]); gl.uniform3fv(at.a2, from.pair[1]); gl.uniform3fv(at.b1, now.pair[0]); gl.uniform3fv(at.b2, now.pair[1]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        if (k >= 1 && old) { gl.deleteTexture(old.tex); old = null; }
      }
    };
  }

  root.GocNhac = Object.assign(root.GocNhac || {}, { light });
})(self);
