// Lyric sources give romanized Japanese one syllable at a time ("sa e na i hi to").
// This lines the syllables up with the Japanese line and joins them into words ("saenai hito").
(function (root) {
  const TABLE = {};
  const add = (kana, romaji) => kana.split(' ').forEach((k, i) => { TABLE[k] = romaji.split(' ')[i].split('/'); });
  add('あ い う え お か き く け こ が ぎ ぐ げ ご', 'a i u e o ka ki ku ke ko ga gi gu ge go');
  add('さ し す せ そ ざ じ ず ぜ ぞ', 'sa shi/si su se so za ji/zi zu ze zo');
  add('た ち つ て と だ ぢ づ で ど', 'ta chi/ti tsu/tu te to da ji/di zu/du/dzu de do');
  add('な に ぬ ね の は ひ ふ へ ほ', 'na ni nu ne no ha/wa hi fu/hu he/e ho');
  add('ば び ぶ べ ぼ ぱ ぴ ぷ ぺ ぽ ま み む め も', 'ba bi bu be bo pa pi pu pe po ma mi mu me mo');
  add('や ゆ よ ら り る れ ろ わ を ん ゔ', "ya yu yo ra ri ru re ro wa wo/o n/m/nn vu");
  const SMALL = { ゃ: 'a', ゅ: 'u', ょ: 'o', ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' };
  const hira = (s) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  // Endings that belong to the word before them
  const ENDING = /^(て|た|てる|てた|ている|ます|まし|ました|ません|ない|なく|なかっ|なかった|たい|たく|たかっ|れ|られ|れる|られる|せ|せる|させる|ば|ちゃ|ちゃう|ちゃっ)$/;

  // Words that stand alone even though they are short
  const PARTICLE = /^(は|が|を|に|へ|と|で|も|の|や|か|ね|よ|な|だ|さ|ぞ|わ|し|から|まで|だけ|など|なら|より|です|でも|ほど|しか|こそ|くらい|ぐらい|たち|さえ|ながら|まま|よう|ように|ような|みたい|そう)$/;

  // One item per thing that is sung: a kana (one syllable) or a run of kanji (some syllables)
  function items(segments) {
    const out = [];
    let double = false;
    segments.forEach((word, w) => {
      const chars = [...hira(word)];
      for (let i = 0; i < chars.length; i++) {
        const c = chars[i], last = out[out.length - 1];
        if (/[\u3400-\u9fff々〆ヶ]/.test(c)) {
          if (last && last.kanji && last.w === w && i) last.kanji++; else out.push({ w, kanji: 1, double });
          double = false;
        } else if (SMALL[c] && last && last.say) {
          last.say = null; last.end = SMALL[c];
        } else if (c === 'っ') double = true;
        else if (c === 'ー') out.push({ w, long: true });
        else if (TABLE[c]) { out.push({ w, say: TABLE[c], double }); double = false; }
      }
    });
    return out;
  }
  const single = (s) => s.replace(/^(tch|cch)/, 'ch').replace(/^([bcdfghjkmpqrstvwyz])\1/, '$1');
  const says = (item, syl) => {
    const s = single(syl);
    return item.end ? s.length > 1 && s.endsWith(item.end) : item.say.includes(s);
  };

  function join(line, reading) {
    const syl = String(reading || '').toLowerCase().replace(/[^a-zāīūēō' -]/g, ' ').split(/\s+/).filter(Boolean);
    if (syl.length < 2 || syl.reduce((a, s) => a + s.length, 0) / syl.length > 2.9 || typeof Intl.Segmenter !== 'function') return reading;
    const words = [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(line)].map((s) => s.segment);
    const it = items(words), memo = new Map();
    // Cheapest way to share syllables j… among items i…; a kanji is usually read with about two
    const solve = (i, j) => {
      if (i === it.length) return { cost: (syl.length - j) * 5 };
      const key = i * 1000 + j;
      if (memo.has(key)) return memo.get(key);
      let best = { cost: Infinity };
      const tryTake = (n, cost) => { const r = solve(i + 1, j + n); if (r.cost + cost < best.cost) best = { cost: r.cost + cost, take: n }; };
      const a = it[i];
      if (a.kanji) for (let n = 1; n <= a.kanji * 4 + 1 && j + n <= syl.length; n++) tryTake(n, 0.6 * (n - 1.9 * a.kanji) ** 2);
      else if (a.long) { tryTake(0, 0); if (/^[aiueo-]$/.test(syl[j] || '')) tryTake(1, 0); }
      else { if (j < syl.length) tryTake(1, says(a, syl[j]) ? 0 : 5); tryTake(0, 6); }
      memo.set(key, best);
      return best;
    };
    if (solve(0, 0).cost > 4 + it.length * 0.9) return reading;
    const parts = words.map(() => '');
    let j = 0;
    it.forEach((a, i) => { const n = solve(i, j).take || 0; parts[a.w] += syl.slice(j, j + n).join(''); j += n; });
    let out = '', before = '';
    parts.forEach((p, w) => {
      if (!p) return;
      const word = words[w], kana = /^[\u3041-\u309f]+$/.test(word);
      const glue = out && (ENDING.test(word) || /^[っん]/.test(word) || /[っッ]$/.test(before) || (/ん$/.test(before) && /^[でだ]/.test(word))
        || (kana && !PARTICLE.test(word) && (word.length === 1 || /[\u3400-\u9fff]$/.test(before))));
      out += (out && !glue ? ' ' : '') + p;
      before = words[w];
    });
    return out || reading;
  }

  // Is this Latin text Japanese written in romaji?
  const MORA = /^(?:(?:[kgnhbpmr]y|sh|ch|ts|[kgsztdnhbpmyrwfj])?[aiueoāīūēō]|n(?![aiueo])|([kstpc])(?=\1|ch))+$/;
  const isRomaji = (text) => {
    const w = String(text || '').toLowerCase().match(/[a-zāīūēō']{2,}/g) || [];
    if (w.length < 2 || /[^\u0000-\u024f\s\u2018-\u201f…]/.test(String(text).replace(/[「」『』【】、。]/g, ''))) return false;
    return w.filter((x) => MORA.test(x)).length / w.length >= 0.8;
  };

  root.GocNhac = Object.assign(root.GocNhac || {}, { joinRomaji: join, isRomaji });
  if (typeof module !== 'undefined') module.exports = root.GocNhac;
})(typeof self !== 'undefined' ? self : globalThis);
