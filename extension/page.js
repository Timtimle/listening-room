// Runs inside the YouTube page to use its own player: next, previous, seek, volume.
// Talks to content.js through custom events that carry JSON strings.
(() => {
  const player = () => document.getElementById('movie_player');
  const call = (name, ...args) => {
    const p = player();
    try { return p && typeof p[name] === 'function' ? p[name](...args) : undefined; } catch { return undefined; }
  };

  // Captions. YouTube only serves them to its own player, so this keeps a copy of what the player loads.
  const loaded = new Map();
  const keep = (url, body) => {
    try {
      const u = new URL(url, location.href), q = u.searchParams;
      if (!body || q.get('tlang')) return;
      const key = [q.get('v'), q.get('lang'), q.get('kind') || ''].join('|');
      loaded.delete(key);
      loaded.set(key, body);
      if (loaded.size > 12) loaded.delete(loaded.keys().next().value);
    } catch {}
  };
  const isCaption = (url) => typeof url === 'string' && url.includes('/api/timedtext');
  const { open, send } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.open = function (method, url) { if (isCaption(String(url))) this.__gocnhac = String(url); return open.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    if (this.__gocnhac) this.addEventListener('load', () => { try { if (!this.responseType || this.responseType === 'text') keep(this.__gocnhac, this.responseText); } catch {} });
    return send.apply(this, arguments);
  };
  const realFetch = window.fetch;
  window.fetch = function (input) {
    const answer = realFetch.apply(this, arguments), url = typeof input === 'string' ? input : input && input.url;
    if (isCaption(url)) answer.then((r) => r.clone().text()).then((t) => keep(url, t)).catch(() => {});
    return answer;
  };

  const tracks = () => {
    const r = call('getPlayerResponse'), c = r && r.captions && r.captions.playerCaptionsTracklistRenderer;
    return ((c && c.captionTracks) || []).map((t) => ({ lang: t.languageCode || '', kind: t.kind || '' }));
  };
  // Asks the player for one caption track, then puts the CC button back the way it was
  let asking = 0;
  async function caption({ vid, lang, kind }) {
    const key = [vid, lang, kind || ''].join('|'), mine = ++asking;
    const tell = (body) => document.dispatchEvent(new CustomEvent('gocnhac:caption', { detail: JSON.stringify({ vid, lang, kind, body: body || '' }) }));
    if (loaded.has(key)) return tell(loaded.get(key));
    const button = document.querySelector('#movie_player .ytp-subtitles-button');
    const was = button && button.getAttribute('aria-pressed') === 'true', before = call('getOption', 'captions', 'track');
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    call('toggleSubtitlesOn');
    for (let i = 0; i < 24 && !loaded.has(key) && mine === asking; i++) {
      if (i % 6 === 0) {
        const list = call('getOption', 'captions', 'tracklist') || [];
        const t = list.find((x) => x.languageCode === lang && (x.kind || '') === (kind || ''));
        if (t) call('setOption', 'captions', 'track', t);
      }
      await pause(200);
    }
    if (mine !== asking) return tell('');
    if (was) { if (before && before.languageCode) call('setOption', 'captions', 'track', before); }
    else if (button && button.getAttribute('aria-pressed') === 'true') call('toggleSubtitles');
    tell(loaded.get(key));
  }

  const state = () => {
    const d = call('getVideoData') || {};
    const m = navigator.mediaSession && navigator.mediaSession.metadata;
    const list = call('getPlaylist');
    return {
      vid: d.video_id || '',
      title: d.title || '',
      author: d.author || '',
      live: !!d.isLive,
      volume: call('getVolume') ?? 100,
      muted: !!call('isMuted'),
      listSize: Array.isArray(list) ? list.length : 0,
      listIndex: call('getPlaylistIndex') ?? -1,
      captions: tracks(),
      media: m ? { title: m.title || '', artist: m.artist || '', album: m.album || '' } : null
    };
  };

  document.addEventListener('gocnhac:cmd', (e) => {
    let c;
    try { c = JSON.parse(e.detail); } catch { return; }
    if (c.do === 'caption') return void caption(c);
    if (c.do === 'next') call('nextVideo');
    else if (c.do === 'prev') call('previousVideo');
    else if (c.do === 'seek') call('seekTo', Number(c.to) || 0, true);
    else if (c.do === 'volume') { call('unMute'); call('setVolume', Math.max(0, Math.min(100, Number(c.to) || 0))); }
    document.dispatchEvent(new CustomEvent('gocnhac:state', { detail: JSON.stringify(state()) }));
  });
})();
