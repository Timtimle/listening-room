// Artwork: enlarges small covers without the usual blur. Runs once per picture, then frees the GPU.
(function (root) {
  const VERT = 'attribute vec2 p; varying vec2 u; void main() { u = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
  // Pass 1: bicubic resampling. Pass 2: contrast-adaptive sharpening, which leaves flat areas alone.
  const SCALE = `precision highp float; uniform sampler2D s; uniform vec2 size; varying vec2 u;
float k(float x) { x = abs(x); const float a = -0.6; return x < 1.0 ? ((a + 2.0) * x - (a + 3.0)) * x * x + 1.0 : x < 2.0 ? ((a * x - 5.0 * a) * x + 8.0 * a) * x - 4.0 * a : 0.0; }
void main() {
  vec2 p = u * size - 0.5, f = fract(p), b = floor(p); vec3 c = vec3(0.0);
  for (int j = -1; j < 3; j++) for (int i = -1; i < 3; i++) {
    vec2 o = vec2(float(i), float(j));
    c += texture2D(s, (b + o + 0.5) / size).rgb * k(o.x - f.x) * k(o.y - f.y);
  }
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;
  const SHARPEN = `precision highp float; uniform sampler2D s; uniform vec2 size; varying vec2 u;
void main() {
  vec3 e = texture2D(s, u).rgb, n = texture2D(s, u + vec2(0.0, size.y)).rgb, d = texture2D(s, u - vec2(0.0, size.y)).rgb,
       l = texture2D(s, u - vec2(size.x, 0.0)).rgb, r = texture2D(s, u + vec2(size.x, 0.0)).rgb;
  vec3 lo = min(e, min(min(n, d), min(l, r))), hi = max(e, max(max(n, d), max(l, r)));
  vec3 w = sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 0.004), 0.0, 1.0)) * -0.185;
  gl_FragColor = vec4(clamp((n * w + d * w + l * w + r * w + e) / (1.0 + 4.0 * w), 0.0, 1.0), 1.0);
}`;

  let broken = false;
  function start() {
    const c = document.createElement('canvas');
    const g = c.getContext('webgl', { antialias: false, premultipliedAlpha: false });
    if (!g) return null;
    const program = (code) => {
      const p = g.createProgram();
      for (const [t, src] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, code]]) { const s = g.createShader(t); g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); }
      g.bindAttribLocation(p, 0, 'p');
      g.linkProgram(p);
      return g.getProgramParameter(p, g.LINK_STATUS) ? { p, size: g.getUniformLocation(p, 'size') } : null;
    };
    const scale = program(SCALE), sharpen = program(SHARPEN);
    if (!scale || !sharpen) return null;
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0);
    g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    return { c, g, scale, sharpen };
  }
  function tex(g, src, w, h) {
    const t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
    if (src) g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, src);
    else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    return t;
  }

  // Draws src (cropped to box) into a w x h canvas. Returns the canvas.
  function crisp(src, box, w, h) {
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    const x = out.getContext('2d');
    x.imageSmoothingQuality = 'high';
    const grow = w / box[2];
    if (grow > 1.05 && Math.max(w, h) <= 4096 && !broken) {
      try {
        const kit = start();
        if (!kit) throw 0;
        const { c, g, scale, sharpen } = kit;
        const cut = document.createElement('canvas');
        cut.width = Math.round(box[2]); cut.height = Math.round(box[3]);
        cut.getContext('2d').drawImage(src, ...box, 0, 0, cut.width, cut.height);
        c.width = w; c.height = h;
        g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
        const a = tex(g, cut);
        g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
        const b = tex(g, null, w, h), f = g.createFramebuffer();
        g.viewport(0, 0, w, h);
        g.bindFramebuffer(g.FRAMEBUFFER, f);
        g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, b, 0);
        g.useProgram(scale.p);
        g.uniform2f(scale.size, cut.width, cut.height);
        g.bindTexture(g.TEXTURE_2D, a);
        g.drawArrays(g.TRIANGLES, 0, 3);
        g.bindFramebuffer(g.FRAMEBUFFER, null);
        g.useProgram(sharpen.p);
        const reach = Math.max(1, grow * 0.8);
        g.uniform2f(sharpen.size, reach / w, reach / h);
        g.bindTexture(g.TEXTURE_2D, b);
        g.drawArrays(g.TRIANGLES, 0, 3);
        x.drawImage(c, 0, 0);
        const drop = g.getExtension('WEBGL_lose_context');
        if (drop) drop.loseContext();
        return out;
      } catch { broken = true; }
    }
    x.drawImage(src, ...box, 0, 0, w, h);
    return out;
  }

  root.GocNhac = Object.assign(root.GocNhac || {}, { crisp });
})(self);
