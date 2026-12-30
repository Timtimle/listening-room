// Runs inside the YouTube page to use its own player: next, previous, seek, volume.
// Talks to content.js through custom events that carry JSON strings.
(() => {
  const player = () => document.getElementById('movie_player');
  const call = (name, ...args) => {
    const p = player();
    try { return p && typeof p[name] === 'function' ? p[name](...args) : undefined; } catch { return undefined; }
  };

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
      media: m ? { title: m.title || '', artist: m.artist || '', album: m.album || '' } : null
    };
  };

  document.addEventListener('gocnhac:cmd', (e) => {
    let c;
    try { c = JSON.parse(e.detail); } catch { return; }
    if (c.do === 'next') call('nextVideo');
    else if (c.do === 'prev') call('previousVideo');
    else if (c.do === 'seek') call('seekTo', Number(c.to) || 0, true);
    else if (c.do === 'volume') { call('unMute'); call('setVolume', Math.max(0, Math.min(100, Number(c.to) || 0))); }
    document.dispatchEvent(new CustomEvent('gocnhac:state', { detail: JSON.stringify(state()) }));
  });
})();
