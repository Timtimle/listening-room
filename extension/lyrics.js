// Reads lyric files (LRC, YRC) and picks the right song from search results. Touches neither network nor page.
(function (root) {
  const CREDIT = /^\s*(作词|作詞|作曲|编曲|編曲|词|詞|曲|歌|唄|演唱|制作人?|製作人?|监制|混音|母带|录音|吉他|贝斯|鼓|和声|出品|发行|OP|SP|lyrics?( by)?|music( by)?|composed?( by)?|arranged?( by)?|written by|produced by|vocals?)\s*[:：]/i;

  const parseLrc = (text) => {
    const out = [];
    for (const row of String(text || '').split(/\r?\n/)) {
      const tags = [...row.matchAll(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)];
      if (!tags.length) continue;
      const body = row.replace(/\[[^\]]*\]/g, '').replace(/<\d+:\d+(?:\.\d+)?>/g, '').trim();
      for (const m of tags) {
        const frac = m[3] ? Number('0.' + m[3]) : 0;
        out.push({ t: Number(m[1]) * 60 + Number(m[2]) + frac, text: body });
      }
    }
    return out.sort((a, b) => a.t - b.t);
  };

  // YRC: [start,length](start,length,0)word(…)word, in milliseconds
  const parseYrc = (text) => {
    const out = [];
    for (const row of String(text || '').split(/\r?\n/)) {
      const head = row.match(/^\[(\d+),(\d+)\]/);
      if (!head) continue;
      const words = [...row.slice(head[0].length).matchAll(/\((\d+),(\d+),\d+\)([^(]*)/g)]
        .map((m) => ({ t: m[1] / 1000, d: m[2] / 1000, s: m[3] }))
        .filter((w) => w.s);
      const line = words.map((w) => w.s).join('').trim();
      if (line) out.push({ t: head[1] / 1000, d: head[2] / 1000, text: line, words });
    }
    return out.sort((a, b) => a.t - b.t);
  };

  // Drops credit lines and blanks, and marks long instrumental gaps as rests
  const tidy = (lines, duration) => {
    const src = lines.filter((l) => !CREDIT.test(l.text) && !/^[♪♫\s]+$/.test(l.text));
    const sung = src.filter((l) => l.text);
    if (sung.length < 3) return null;
    const out = [];
    const gap = (from, to) => { if (to - from >= 5) out.push({ t: from, end: to, rest: true, text: '' }); };
    gap(0.5, sung[0].t);
    sung.forEach((l, i) => {
      const next = sung[i + 1];
      const blank = src.find((x) => !x.text && x.t > l.t && (!next || x.t < next.t));
      const stop = l.d ? l.t + l.d : blank ? blank.t : null;
      const limit = next ? next.t : (duration || l.t + 12);
      out.push({ ...l, end: Math.min(stop || limit, limit) });
      if (next && stop) gap(stop, next.t);
    });
    return out;
  };

  const strip = (s) => String(s || '').normalize('NFKC').toLowerCase()
    .replace(/[([{【〔「『〈《][^)\]}】〕」』〉》]*[)\]}】〕」』〉》]/g, ' ')
    .replace(/\b(feat|ft)\.?\s.*$/, ' ');
  const norm = (s) => {
    const a = strip(s).replace(/[^\p{L}\p{N}]+/gu, '');
    return a || String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  };
  const like = (a, b) => {
    a = norm(a); b = norm(b);
    if (!a || !b) return 0;
    if (a === b) return 1;
    const [s, l] = a.length < b.length ? [a, b] : [b, a];
    if (l.includes(s) && s.length / l.length > 0.5) return 0.85;
    const grams = (x) => { const g = new Map(); for (let i = 0; i < x.length - 1; i++) { const k = x.slice(i, i + 2); g.set(k, (g.get(k) || 0) + 1); } return g; };
    const ga = grams(a), gb = grams(b);
    let hit = 0;
    for (const [k, n] of ga) hit += Math.min(n, gb.get(k) || 0);
    return (2 * hit) / Math.max(1, a.length + b.length - 2);
  };

  // Adds the romanized reading to each line, matched by text first, then by time. Drops it all if too few match.
  const pairSub = (lines, base, roma) => {
    if (!roma.length) return lines;
    const near = (t) => { let best = null, d = 0.6; for (const r of roma) { const x = Math.abs(r.t - t); if (x < d && r.text) { d = x; best = r; } } return best; };
    const byText = new Map();
    for (const b of base) { const r = near(b.t); if (r && b.text) byText.set(norm(b.text), r.text); }
    let hit = 0, sung = 0;
    const out = lines.map((l) => {
      if (l.rest || !l.text) return l;
      sung++;
      const sub = byText.get(norm(l.text));
      if (!sub || norm(sub) === norm(l.text)) return l;
      hit++;
      return { ...l, sub };
    });
    return hit >= sung * 0.5 ? out : lines;
  };

  const cjk = (s) => /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(s || '');

  // Which language a text is in, as far as its letters can tell
  const langOf = (text) => {
    const n = (re) => (String(text).match(re) || []).length;
    const kana = n(/[\u3040-\u30ff]/g), hangul = n(/[\uac00-\ud7af]/g), han = n(/[\u3400-\u9fff]/g), latin = n(/[a-z]/gi);
    if (kana && kana + han > latin * 0.25) return 'ja';
    if (hangul > latin * 0.25 && hangul) return 'ko';
    if (han > latin * 0.25 && han) return 'zh';
    if (n(/[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/gi) > latin * 0.03) return 'vi';
    return 'latin';
  };

  // want: { tries: [{title, artist}], duration, lang }; cand: { title, artist, duration }
  // "weak" means title and length agree but the artist does not, as with covers
  const rate = (cand, want) => {
    let best = null;
    for (const w of want.tries) {
      const ts = like(cand.title, w.title);
      const as = like(cand.artist, w.artist);
      const dd = want.duration && cand.duration ? Math.abs(cand.duration - want.duration) : 99;
      // When the artist is written in another script on each side, trust the title and the length
      const otherScript = cjk(cand.artist) !== cjk(w.artist) && cjk(w.title);
      const rare = cjk(w.title) ? norm(w.title).length >= 3 : norm(w.title).length >= 10;
      const strong = (ts >= 0.8 && as >= 0.55 && dd <= 6) || (ts >= 0.95 && dd <= 2 && rare && otherScript);
      if (!strong && !(ts >= 0.95 && dd <= 2 && rare)) continue;
      const score = ts * 3 + as * 2 - dd * 0.4 + (strong ? 3 : 0);
      if (!best || score > best.score) best = { cand, score, weak: !strong };
    }
    return best;
  };
  const rank = (list, want) => list.map((c) => rate(c, want)).filter(Boolean).sort((a, b) => b.score - a.score);
  const pick = (list, want) => { const top = rank(list, want).find((r) => !r.weak); return top ? top.cand : null; };

  // YouTube captions (json3) to lines. Automatic captions carry a time for every word.
  const parseCaptions = (text, auto) => {
    let data;
    try { data = JSON.parse(text); } catch { return []; }
    const out = [];
    for (const e of data.events || []) {
      if (!e.segs || e.aAppend) continue;
      const rows = e.segs.map((x) => x.utf8 || '').join('').split('\n').map((r) => r.replace(/[♪♫♬]/g, '').trim()).filter((r) => r && !/^[[(（【].*[\])）】]$/.test(r));
      if (!rows.length) continue;
      const own = rows.filter(cjk), other = rows.filter((r) => !cjk(r));
      const split = own.length && other.length;
      const line = { t: e.tStartMs / 1000, d: (e.dDurationMs || 0) / 1000, text: (split ? own : rows).join(' ') };
      if (split) line.sub = other.join(' ');
      if (auto && e.segs.some((x) => x.tOffsetMs)) {
        const segs = e.segs.filter((x) => x.utf8 && x.utf8.trim());
        line.words = segs.map((x, i) => { const at = x.tOffsetMs || 0, to = segs[i + 1] ? segs[i + 1].tOffsetMs : Math.min(e.dDurationMs, at + 900); return { t: (e.tStartMs + at) / 1000, d: Math.max(0.08, (to - at) / 1000), s: x.utf8 }; });
      }
      const last = out[out.length - 1];
      if (last && last.text === line.text && line.t - last.t < 8) { last.d = line.t + line.d - last.t; continue; }
      if (last) last.d = Math.min(last.d, line.t - last.t);
      out.push(line);
    }
    return out;
  };

  // Splits a video title into song and artist; returns the possible readings, most likely first
  const readTitle = (title, author, media) => {
    const artist = String(author || '').replace(/\s*-\s*Topic$/i, '').replace(/\s*(VEVO|Official( Channel)?|公式(チャンネル)?)$/i, '').trim();
    const topic = /-\s*Topic$/i.test(author || '');
    const clean = String(title || '')
      .replace(/[([【［][^)\]】］]*(official|music ?video|m\/?v|p\/?v|lyrics?|audio|visuali[sz]er|full|hd|hq|4k|1080p|ost|op|ed|vietsub|engsub|歌詞|公式|主題歌|オープニング|エンディング)[^)\]】］]*[)\]】］]/gi, ' ')
      .replace(/\s*(official\s+)?(music\s+video|lyric\s+video|audio|m\/v|mv)\s*$/i, ' ')
      .replace(/\s{2,}/g, ' ').trim() || String(title || '');
    const tries = [];
    const add = (t, a) => { t = (t || '').trim(); a = (a || '').trim(); if (t && !tries.some((x) => x.title === t && x.artist === a)) tries.push({ title: t, artist: a }); };
    if (topic) add(clean, artist);
    if (!topic) {
      const q = clean.match(/[「『]([^」』]+)[」』]/);
      const cut = clean.split(/\s+[-–—|｜]\s+|\s*[／]\s*|\s+\/\s+/).filter(Boolean);
      if (cut.length >= 2) { add(cut[1], cut[0]); add(cut[0], cut[1]); add(cut[0], artist); }
      if (q) add(q[1], clean.slice(0, q.index).trim() || artist);
      if (media && media.artist) add(media.title, media.artist);
      add(clean, artist);
    }
    let show = { title: clean, artist };
    const quoted = !topic && clean.match(/[「『]([^」』]{2,})[」』]/);
    if (quoted) show = { title: quoted[1].trim(), artist: clean.slice(0, quoted.index).trim() || artist };
    else if (!topic) {
      const cut = clean.split(/\s+[-–—]\s+/);
      if (cut.length === 2 && like(cut[0], artist) > 0.5) show = { title: cut[1], artist };
    }
    return { tries, show };
  };

  root.GocNhac = Object.assign(root.GocNhac || {}, { parseLrc, parseYrc, parseCaptions, tidy, pairSub, like, langOf, rank, pick, readTitle });
  if (typeof module !== 'undefined') module.exports = root.GocNhac;
})(typeof self !== 'undefined' ? self : globalThis);
