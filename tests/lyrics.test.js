const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../extension/lyrics.js');

test('LRC: several time tags on a line, sorted by time', () => {
  const lines = L.parseLrc('[00:12.50]one\n[00:20.123][00:40.00]two\n[00:15]three');
  assert.deepEqual(lines.map((l) => [l.t, l.text]), [[12.5, 'one'], [15, 'three'], [20.123, 'two'], [40, 'two']]);
});

test('YRC: words keep their own timing', () => {
  const [line] = L.parseYrc('{"t":0}\n[1000,2000](1000,500,0)Hel(1500,700,0)lo (2200,300,0)you');
  assert.equal(line.text, 'Hello you');
  assert.deepEqual(line.words.map((w) => w.t), [1, 1.5, 2.2]);
});

test('tidy: removes credits and marks long instrumental gaps', () => {
  const out = L.tidy(L.parseLrc('[00:01]作词 : Someone\n[00:12]a\n[00:15]b\n[00:20]c\n[00:23]\n[00:40]d'), 60);
  assert.ok(out[0].rest && out[0].end === 12);
  assert.ok(!out.some((l) => /作词/.test(l.text)));
  assert.ok(out.some((l) => l.rest && l.t === 23 && l.end === 40));
});

test('tidy: too few lines means no lyrics', () => {
  assert.equal(L.tidy(L.parseLrc('[00:01]a\n[00:02]b'), 60), null);
});

test('romanized lines are matched by text, and dropped when they do not fit', () => {
  const base = L.parseLrc('[00:10]終電の窓\n[00:15]君の声\n[00:20]言葉を');
  const roma = L.parseLrc('[00:10.1]shūden no mado\n[00:15]kimi no koe\n[00:20]kotoba wo');
  const lines = L.tidy(L.parseLrc('[00:11]終電の窓\n[00:16]君の声\n[00:21]言葉を'), 60);
  assert.deepEqual(L.pairSub(lines, base, roma).filter((l) => !l.rest).map((l) => l.sub), ['shūden no mado', 'kimi no koe', 'kotoba wo']);
  const other = L.parseLrc('[00:10]別の歌詞\n[00:15]ちがう\n[00:20]うた');
  assert.ok(!L.pairSub(lines, other, roma).some((l) => l.sub));
});

test('video titles are split into song and artist', () => {
  const first = (title, author) => { const t = L.readTitle(title, author).tries[0]; return [t.title, t.artist]; };
  assert.deepEqual(first('Night Train', 'Some Band - Topic'), ['Night Train', 'Some Band']);
  assert.deepEqual(first('Some Band - Night Train (Official Video) (4K Remaster)', 'Some Band'), ['Night Train', 'Some Band']);
  assert.deepEqual(first('Some Band「夜汽車」 Official Music Video', 'Label'), ['夜汽車', 'Some Band']);
});

test('song matching: right song in, same-titled songs out', () => {
  const want = (title, artist, duration) => ({ tries: [{ title, artist }], duration });
  assert.ok(L.pick([{ title: '海沿いの終電', artist: '汐見ユイ', duration: 251.6 }], want('海沿いの終電', 'Yui Shiomi', 252)));
  assert.equal(L.pick([{ title: '海沿いの終電', artist: '別の人', duration: 230 }], want('海沿いの終電', 'Yui Shiomi', 252)), null);
  assert.equal(L.pick([{ title: 'Hello', artist: 'Red Kites', duration: 295 }], want('Hello', 'North Harbour', 296)), null);
});
