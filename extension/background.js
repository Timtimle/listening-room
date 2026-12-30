// Finds lyrics on LRCLIB and NetEase and loads the cover. Only the song title and artist leave the browser.
importScripts('lyrics.js', 'romaji.js');
const L = self.GocNhac;

const get = async (url, init, ms = 9000) => {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    const r = await fetch(url, { credentials: 'omit', signal: stop.signal, ...init });
    return r.ok ? r : null;
  } catch { return null; } finally { clearTimeout(timer); }
};
const json = async (...a) => { const r = await get(...a); try { return r ? await r.json() : null; } catch { return null; } };

// Is this text in the language the song is sung in?
async function inLanguage(text, lang) {
  const has = L.langOf(text);
  if (['ja', 'ko', 'zh', 'vi'].includes(lang)) return has === lang || (lang === 'ja' && has === 'latin' && L.isRomaji(text));
  if (has !== 'latin') return false;
  const guess = await chrome.i18n.detectLanguage(text).catch(() => null);
  const top = guess && guess.languages && guess.languages[0];
  return !top || top.language.split('-')[0] === lang;
}
// Best match first. A song by somebody else only counts when its language is right.
async function choose(ranked, want, textOf) {
  let spare = null;
  for (const r of ranked.slice(0, 6)) {
    const text = await textOf(r.cand);
    if (!text) continue;
    if (!want.lang) { if (!r.weak) return r.cand; continue; }
    if (await inLanguage(text, want.lang)) return r.cand;
    if (!r.weak && !spare) spare = r.cand;
  }
  return spare;
}
const bare = (lrc) => String(lrc || '').replace(/\[[^\]]*\]/g, '');

async function fromLrclib(want) {
  const seen = new Map();
  for (const w of want.tries.slice(0, 3)) {
    for (const q of [{ track_name: w.title, artist_name: w.artist }, { track_name: w.title }]) {
      for (const r of (await json('https://lrclib.net/api/search?' + new URLSearchParams(q))) || []) {
        if (r.syncedLyrics || r.plainLyrics) seen.set(r.id, { title: r.trackName, artist: r.artistName, duration: r.duration, synced: r.syncedLyrics, plain: r.plainLyrics });
      }
      const hit = await choose(L.rank([...seen.values()].filter((c) => c.synced), want), want, (c) => bare(c.synced));
      const lines = hit && L.tidy(L.parseLrc(hit.synced), want.duration);
      if (lines) return { from: 'LRCLIB', synced: true, rank: 2, lines };
    }
  }
  const plain = await choose(L.rank([...seen.values()].filter((c) => c.plain), want), want, (c) => c.plain);
  if (!plain) return null;
  const lines = plain.plain.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).map((text) => ({ text }));
  return lines.length > 3 ? { from: 'LRCLIB', synced: false, rank: 0, lines } : null;
}

async function fromNetease(want) {
  const files = new Map();
  const file = async (id) => {
    if (!files.has(id)) files.set(id, await json(`https://music.163.com/api/song/lyric/v1?id=${encodeURIComponent(id)}&cp=false&lv=0&kv=0&tv=0&rv=0&yv=0&ytv=0&yrv=0`));
    return files.get(id);
  };
  for (const w of want.tries.slice(0, 3)) {
    const body = new URLSearchParams({ s: `${w.title} ${w.artist}`.trim(), type: '1', limit: '15', offset: '0' });
    const found = await json('https://music.163.com/api/cloudsearch/pc', { method: 'POST', body });
    const cands = ((found && found.result && found.result.songs) || []).flatMap((s) => {
      const artist = (s.ar || []).map((x) => x.name).filter(Boolean).join(' ');
      return [s.name, ...(s.alia || [])].map((title) => ({ id: s.id, title, artist, duration: s.dt / 1000 }));
    });
    const hit = await choose(L.rank(cands, want).slice(0, 3), want, async (c) => { const d = await file(c.id); return bare(d && d.lrc && d.lrc.lyric); });
    if (!hit) continue;
    const d = await file(hit.id);
    const roma = { base: L.parseLrc(d.lrc && d.lrc.lyric), sub: L.parseLrc(d.romalrc && d.romalrc.lyric) };
    const words = d.yrc && d.yrc.lyric && L.tidy(L.parseYrc(d.yrc.lyric), want.duration);
    if (words) return { from: 'NetEase', synced: true, rank: 3, lines: words, roma };
    const lines = d.lrc && d.lrc.lyric && L.tidy(L.parseLrc(d.lrc.lyric), want.duration);
    if (lines) return { from: 'NetEase', synced: true, rank: 1, lines, roma };
  }
  return null;
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function findLyrics(vid, want) {
  const key = 'words:' + vid;
  const old = (await chrome.storage.local.get(key))[key];
  if (old && (old.lines || Date.now() - old.at < 864e5)) return old;
  const jobs = [fromLrclib(want), fromNetease(want)];
  const got = [];
  jobs.forEach((j) => j.then((r) => r && got.push(r)).catch(() => {}));
  const all = Promise.allSettled(jobs);
  // Once one source answers, give the other a moment longer
  const first = Promise.any(jobs.map((j) => j.then((r) => r || Promise.reject()))).then(() => wait(2500), () => {});
  await Promise.race([all, first]);
  const best = got.sort((a, b) => b.rank - a.rank)[0] || null;
  const reading = got.find((g) => g.roma && g.roma.sub.length);
  if (best && best.synced && reading) best.lines = L.pairSub(best.lines, reading.roma.base, reading.roma.sub);
  const value = { at: Date.now(), from: best && best.from, synced: !!(best && best.synced), lines: best ? best.lines : null };
  await chrome.storage.local.set({ [key]: value });
  trim();
  return value;
}

async function trim() {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter((k) => k.startsWith('words:'));
  if (keys.length > 300) await chrome.storage.local.remove(keys.sort((a, b) => all[a].at - all[b].at).slice(0, 100));
}

async function cover(vid) {
  for (const name of ['maxresdefault', 'sddefault', 'hqdefault']) {
    const r = await get(`https://i.ytimg.com/vi/${encodeURIComponent(vid)}/${name}.jpg`);
    if (!r) continue;
    const bytes = new Uint8Array(await r.arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return 'data:image/jpeg;base64,' + btoa(bin);
  }
  return null;
}

chrome.runtime.onMessage.addListener((m, _s, reply) => {
  if (m.ask === 'lyrics') { findLyrics(m.vid, m.want).then(reply, () => reply(null)); return true; }
  if (m.ask === 'cover') { cover(m.vid).then(reply, () => reply(null)); return true; }
});

chrome.action.onClicked.addListener((tab) => {
  if (tab.id) chrome.tabs.sendMessage(tab.id, { ask: 'toggle' }).catch(() => {});
});

// Lyrics saved by earlier versions were matched less carefully
chrome.runtime.onInstalled.addListener(async () => {
  const all = await chrome.storage.local.get(null);
  await chrome.storage.local.remove(Object.keys(all).filter((k) => /^(lyr|lyrics):/.test(k)));
});
