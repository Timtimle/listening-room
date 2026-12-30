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

test('covers by somebody else are marked weak and never picked on their own', () => {
  const want = { tries: [{ title: 'Umibe no Shuuden', artist: 'Anime Channel' }], duration: 252 };
  const cover = { title: 'Umibe no Shuuden', artist: 'Red Kites', duration: 252 };
  assert.equal(L.rank([cover], want)[0].weak, true);
  assert.equal(L.pick([cover], want), null);
});

test('language is read from the letters', () => {
  assert.equal(L.langOf('終電の窓に海が映る'), 'ja');
  assert.equal(L.langOf('Chuyến tàu cuối ven biển'), 'vi');
  assert.equal(L.langOf('막차 창문에 바다가 비친다'), 'ko');
  assert.equal(L.langOf('The last train'), 'latin');
});

test('YouTube captions: sound notes dropped, second language kept apart, words timed', () => {
  const file = (events) => JSON.stringify({ events });
  const made = L.parseCaptions(file([
    { tStartMs: 0, dDurationMs: 900, segs: [{ utf8: '[音楽]' }] },
    { tStartMs: 1000, dDurationMs: 9000, segs: [{ utf8: '♪ 海が映る\numi ga utsuru' }] },
    { tStartMs: 5000, dDurationMs: 2000, segs: [{ utf8: '君の声' }] }
  ]), false);
  assert.deepEqual(made.map((l) => [l.t, l.d, l.text, l.sub]), [[1, 4, '海が映る', 'umi ga utsuru'], [5, 2, '君の声', undefined]]);
  const heard = L.parseCaptions(file([{ tStartMs: 2000, dDurationMs: 1500, segs: [{ utf8: 'last' }, { utf8: ' train', tOffsetMs: 600 }] }]), true);
  assert.deepEqual(heard[0].words.map((w) => w.t), [2, 2.6]);
});
