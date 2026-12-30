const test = require('node:test');
const assert = require('node:assert/strict');
const { follower } = require('../extension/pulse.js');

// A small synthesiser and Fourier transform, so the listener is tested on real sound
const RATE = 22050, SIZE = 1024;
const hann = Float64Array.from({ length: SIZE }, (_, i) => 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE) + 0.08 * Math.cos((4 * Math.PI * i) / SIZE));
function spectrum(x) {
  const n = SIZE, re = Float64Array.from(x, (v, i) => v * hann[i]), im = new Float64Array(n);
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) [re[i], re[j]] = [re[j], re[i]]; }
  for (let len = 2; len <= n; len <<= 1) for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
    const a = (-2 * Math.PI * k) / len, c = Math.cos(a), s = Math.sin(a), p = i + k, q = p + len / 2;
    const r = re[q] * c - im[q] * s, m = re[q] * s + im[q] * c;
    re[q] = re[p] - r; im[q] = im[p] - m; re[p] += r; im[p] += m;
  }
  return Uint8Array.from({ length: n / 2 }, (_, i) => { const db = 20 * Math.log10(Math.hypot(re[i], im[i]) / n + 1e-9); return Math.max(0, Math.min(255, ((db + 90) / 80) * 255)); });
}
function listen(sound, seconds, fps = 30) {
  const ears = follower(), log = [];
  for (let f = 1; f < seconds * fps; f++) {
    const end = Math.floor((f / fps) * RATE), x = Float64Array.from({ length: SIZE }, (_, i) => (end - SIZE + i < 0 ? 0 : sound((end - SIZE + i) / RATE)));
    const o = ears.step(spectrum(x), Math.sqrt(x.reduce((a, v) => a + v * v, 0) / SIZE), 1 / fps);
    log.push({ t: f / fps, ...o, rays: [...o.rays] });
  }
  return log;
}
const kick = (t, every) => 0.7 * Math.sin(2 * Math.PI * 58 * t) * Math.exp(-11 * (t % every));
const pad = (t, v = 0.05) => v * (Math.sin(2 * Math.PI * 330 * t) + Math.sin(2 * Math.PI * 495 * t));
// One soft struck note after another, no drums
const piano = (v) => (t) => { const n = Math.floor(t / 0.75), a = t % 0.75, f = [262, 330, 392, 523, 440, 349][n % 6]; return v * Math.exp(-3.2 * a) * Math.min(1, a * 200) * (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t) + 0.2 * Math.sin(6 * Math.PI * f * t)); };

test('a kick every half second is found, on time and once', () => {
  const log = listen((t) => kick(t, 0.5) + pad(t), 12).filter((o) => o.t > 2), hits = log.filter((o) => o.kick);
  assert.ok(Math.abs(hits.length - 20) <= 1, `found ${hits.length} of 20`);
  for (const h of hits) assert.ok(Math.min(h.t % 0.5, 0.5 - (h.t % 0.5)) < 0.09, `late by ${h.t % 0.5}`);
});

test('the pulse of the music is measured', () => {
  const last = listen((t) => kick(t, 0.6) + pad(t), 12).pop();
  assert.ok(Math.abs(last.bpm - 100) <= 4, `heard ${last.bpm}`);
  assert.ok(last.sure > 0.3, `sure ${last.sure}`);
});

test('a held chord has no beats', () => {
  assert.equal(listen((t) => pad(t, 0.2), 8).filter((o) => o.t > 1.5 && (o.kick || o.beat)).length, 0);
});

test('quiet piano moves as much as loud piano', () => {
  const move = (v) => { const log = listen(piano(v), 12).filter((o) => o.t > 4); return { beats: log.filter((o) => o.beat).length, mid: Math.max(...log.map((o) => o.mid)) - Math.min(...log.map((o) => o.mid)) }; };
  const soft = move(0.02), loud = move(0.4);
  assert.ok(Math.abs(soft.beats - loud.beats) <= 1 && soft.beats >= 9, `${soft.beats} and ${loud.beats} beats`);
  assert.ok(Math.abs(soft.mid - loud.mid) < 0.15 && soft.mid > 0.2, `${soft.mid} and ${loud.mid}`);
});

test('silence is still, and movement sinks away when the music stops', () => {
  assert.ok(listen(() => 0, 3).every((o) => !o.presence && !o.beat && !o.bass));
  const log = listen((t) => (t < 5 ? kick(t, 0.5) + pad(t) : 0), 10);
  assert.ok(log.find((o) => o.t > 4.5).presence > 0.9);
  assert.ok(log.pop().presence < 0.01);
});

test('results stay the same at another frame rate', () => {
  const count = (fps) => listen((t) => kick(t, 0.5) + pad(t), 10, fps).filter((o) => o.t > 2 && o.kick).length;
  assert.ok(Math.abs(count(24) - count(48)) <= 1);
});

test('the spectrum shows where the sound is', () => {
  const top = (hz) => { const r = listen((t) => 0.3 * Math.sin(2 * Math.PI * hz * t), 3).pop().rays; return r.indexOf(Math.max(...r)); };
  assert.ok(top(80) < top(500) && top(500) < top(4000));
});
