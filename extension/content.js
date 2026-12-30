// Listening Room: a now-playing screen over YouTube's watch page. YouTube keeps playing; this only shows and steers it.
(() => {
  if (window.__gocnhac) return;
  window.__gocnhac = true;

  const { readTitle, tidy, langOf, parseCaptions, isRomaji, joinRomaji, el, icon, I, clock, crisp, light, pulse, spring, rays, motes, lift, mini: Mini } = self.GocNhac;
  const $ = (s, r = document) => r.querySelector(s);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const GLIDE = 'cubic-bezier(.22,1,.3,1)';
  const onWatch = () => location.pathname === '/watch';
  const video = () => $('#movie_player video.html5-main-video') || $('#movie_player video') || $('video');
  const adOn = () => !!$('#movie_player.ad-showing');
  const send = (cmd) => document.dispatchEvent(new CustomEvent('gocnhac:cmd', { detail: JSON.stringify(cmd) }));
  const ask = (m) => { try { return chrome.runtime.sendMessage(m).catch(() => null); } catch { return Promise.resolve(null); } };
  const store = {
    get: async (k) => { try { return (await chrome.storage.local.get(k))[k]; } catch { return undefined; } },
    set: (k, v) => { try { chrome.storage.local.set({ [k]: v }); } catch {} }
  };
  const text = (url) => fetch(chrome.runtime.getURL(url)).then((r) => r.text());

  // ---------- State ----------
  let ui = null, bg = null, mini = null, fonts = [];
  const beat = pulse();
  // Effects that follow the music: which one, how strong, or none
  const STYLES = [
    ['heartbeat', 'Heartbeat', 'The picture beats with the drum'],
    ['ripple', 'Ripple', 'Waves run out on every beat'],
    ['liquid', 'Liquid', 'The light flows and swells'],
    ['spectrum', 'Spectrum', 'Every note, drawn as fine rays'],
    ['particles', 'Particles', 'Dust that dances in the light']
  ];
  let fx = { on: true, style: 'liquid', power: 50 };
  const heart = spring();
  let rings = [], tints = [[0.8, 0.8, 0.85], [0.8, 0.8, 0.85]], sinceKick = 9, ray = null, mote = null;
  let open = false, raf = 0, poll = 0, idleTimer = 0, toastTimer = 0, cardTimer = 0, freeTimer = 0, dimmed = '';
  let look = 'poster';          // cover | poster
  let cinema = false, cinemaFull = false;
  let pref = 'lyrics';          // what the listener wants beside the art: lyrics | queue | solo
  let subs = false;             // romanized reading under each line
  let page = {};                // last answer from page.js
  let track = null;             // the song on screen
  let lines = [], active = -2, free = 0, dragging = false, volDrag = false, lastTick = 0;

  // ---------- Building the screen ----------
  async function build() {
    const host = el('div', { id: 'gocnhac' }), shadow = host.attachShadow({ mode: 'open' });
    const css = await text('overlay.css');
    const n = {};
    const btn = (key, label, hint, ic, fn, line) => (n[key] = el('button', { type: 'button', ariaLabel: label, data: hint ? { tip: label, key: hint } : {}, on: { click: fn } }, icon(ic, line)));
    const range = (key, label, max, input, change) => (n[key] = el('input', { type: 'range', min: 0, max, value: 0, ariaLabel: label, on: { input, change } }));

    n.bg = el('canvas', { class: 'bg' });
    n.grain = el('div', { class: 'grain' });
    n.poster = el('div', { class: 'poster' });
    n.motes = el('canvas', { class: 'motes', width: 1, height: 1 });
    n.rays = el('canvas', { class: 'rays', width: 1, height: 1 });
    n.halo = el('canvas', { class: 'halo', width: 128, height: 128 });
    n.plate = el('div', { class: 'plate' });
    n.art = el('div', { class: 'art' }, n.halo, n.plate);
    n.title = el('p', { class: 'title' });
    n.artist = el('p', { class: 'artist' });
    n.past = el('span', {}, '0:00');
    n.left = el('span', {}, '-0:00');
    n.peek = el('span', { class: 'peek' });
    range('seek', 'Seek', 1000, onSeekInput, onSeekDone);
    range('volume', 'Volume', 100, onVolume, () => { volDrag = false; });
    n.scrub = el('div', { class: 'scrub', on: { pointermove: onPeek, pointerleave: () => n.scrub.classList.remove('over') } }, n.peek, n.seek, el('div', { class: 'times' }, n.past, n.left));
    btn('prev', 'Previous', '', I.prev, goPrev);
    btn('play', 'Play', '', I.play, togglePlay);
    n.play.className = 'play';
    n.play.append(icon(I.pause));
    btn('next', 'Next', '', I.next, () => send({ do: 'next' }));
    const loud = icon(I.loud);
    loud.append(icon(I.waves, 1.8).firstChild);

    n.lyrics = el('div', { class: 'side lyrics', on: { wheel: onWheel } });
    n.rows = el('div', { class: 'rows', on: { scroll: () => fadeRows() } });
    n.queue = el('div', { class: 'side queue' }, el('h2', {}, 'Up next'), n.rows);
    n.caption = el('div', { class: 'caption' });
    n.cardTitle = el('h1');
    n.cardArtist = el('p');
    n.card = el('div', { class: 'card' }, n.cardTitle, n.cardArtist);
    n.toast = el('div', { class: 'toast', role: 'status' });
    n.now = el('div', { class: 'now' }, n.art, el('div', { class: 'info' }, n.title, n.artist), n.scrub,
      el('div', { class: 'transport' }, n.prev, n.play, n.next),
      el('div', { class: 'vol' }, el('i', {}, icon(I.quiet)), n.volume, el('i', {}, loud)));

    // Effects panel: one switch, five styles, one slider
    n.fxSwitch = el('button', { type: 'button', role: 'switch', class: 'switch', on: { click: toggleFx } }, el('span', {}, 'Follow the music'), el('i'));
    n.picks = el('div', { class: 'picks', role: 'radiogroup', ariaLabel: 'Style' }, ...STYLES.map(([k, name, about]) => el('button', { type: 'button', role: 'radio', data: { fx: k }, on: { click: () => pickFx(k) } }, el('b', {}, name), el('small', {}, about))));
    range('power', 'Strength', 100, () => { fx.power = Number(n.power.value); n.power.style.setProperty('--p', fx.power + '%'); }, saveFx);
    n.panel = el('div', { class: 'panel', role: 'group', ariaLabel: 'Music effects' }, n.fxSwitch, n.picks, el('div', { class: 'strength' }, el('span', {}, 'Strength'), n.power), n.fxNote = el('p', { class: 'note' }, 'This video gives no sound to follow. The light moves on its own.'));

    n.root = el('div', { class: 'root', tabIndex: -1, role: 'dialog', ariaLabel: 'Listening Room', data: { view: 'solo', look }, on: { pointermove: wake, pointerdown: (e) => { wake(); if (n.panel.classList.contains('on') && !e.composedPath().some((x) => x === n.panel || x === n.fxBtn)) togglePanel(false); } } },
      n.bg, n.poster, n.motes, n.grain, n.card, n.caption, n.lyrics, n.queue, n.now,
      el('div', { class: 'corner top' },
        btn('miniBtn', 'Mini player', 'I', I.mini, toggleMini, 1.8),
        btn('cinemaBtn', 'Cinema', 'C', I.cinema, toggleCinema, 1.8),
        btn('closeBtn', 'Close', 'Esc', I.close, hide, 1.9)),
      el('div', { class: 'corner dock' },
        btn('lookBtn', 'Cover or poster', 'V', I.look, switchLook, 1.8),
        btn('fxBtn', 'Music effects', 'E', I.effects, togglePanel, 1.9),
        btn('repeat', 'Repeat', 'R', I.repeat, toggleRepeat, 1.8),
        btn('roman', 'Romanized', 'T', I.roman, toggleSubs, 1.7),
        btn('lyricsBtn', 'Lyrics', 'L', I.lyrics, () => setView('lyrics'), 1.8),
        btn('queueBtn', 'Up next', 'Q', I.queue, () => setView('queue'), 2)),
      n.panel, n.toast);
    if (!Mini.supported && !document.pictureInPictureEnabled) n.miniBtn.hidden = true;
    shadow.append(el('style', {}, css), n.root);
    n.host = host;
    ui = n;
    bg = light(n.bg);
    ray = rays(n.rays);
    mote = motes(n.motes);
    showFx();
    const g = el('canvas', { width: 128, height: 128 }), x = g.getContext('2d'), d = x.createImageData(128, 128);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
    n.grain.style.backgroundImage = `url(${g.toDataURL()})`;
    loadFonts();
  }

  function loadFonts() {
    for (const [family, weight, file] of [['GN Display', '700', 'InterDisplay-Bold'], ['GN Display', '600', 'InterDisplay-SemiBold'], ['GN Inter', '500', 'Inter-Medium']]) {
      fetch(chrome.runtime.getURL(`fonts/${file}.woff`)).then((r) => r.arrayBuffer()).then((data) => {
        fonts.push({ family, weight, data });
        return new FontFace(family, data, { weight }).load();
      }).then((f) => { document.fonts.add(f); if (open) relayout(); }).catch(() => {});
    }
  }

  // ---------- Opening and closing ----------
  let building = false;
  async function show() {
    if (open || building || !onWatch() || !video()) return;
    if (!ui) { building = true; await build(); building = false; }
    if (document.fullscreenElement) { try { await document.exitFullscreen(); } catch {} }
    open = true;
    document.documentElement.append(ui.host);
    dimmed = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    ui.root.focus({ preventScroll: true });
    addEventListener('resize', onResize);
    const from = video().getBoundingClientRect();
    send({ do: 'state' });
    startPoll();
    if (track) applyView();
    if (fx.on && !beat.live) beat.attach(video());
    raf = requestAnimationFrame(frame);
    syncPlay();
    wake();
    requestAnimationFrame(() => { ui.root.classList.add('show'); fly(from, false); });
  }

  function hide() {
    if (!open) return;
    if (cinema) leaveCinema();
    open = false;
    cancelAnimationFrame(raf);
    beat.close();
    for (const t of [idleTimer, freeTimer, cardTimer, toastTimer, sharpTimer]) clearTimeout(t);
    removeEventListener('resize', onResize);
    if (!mini) stopPoll();
    togglePanel(false);
    rings = []; ray.clear(); mote.clear();
    ui.root.classList.remove('show', 'idle');
    document.documentElement.style.overflow = dimmed;
    if (document.fullscreenElement === ui.host) document.exitFullscreen().catch(() => {});
    if (video()) fly(video().getBoundingClientRect(), true);
    setTimeout(() => { if (!open) ui.host.remove(); }, 300);
  }
  const toggle = () => (open ? hide() : show());
  const startPoll = () => { if (!poll) poll = setInterval(() => send({ do: 'state' }), 500); };
  const stopPoll = () => { clearInterval(poll); poll = 0; };

  // The picture travels from YouTube's player to its place here, and back again
  function fly(box, back) {
    if (calm.matches || !box.width || box.bottom < 0) return;
    const n = ui.root.dataset.look === 'cover' ? ui.art : ui.poster, to = n.getBoundingClientRect();
    if (!to.width) return;
    const k = Math.min(box.width / to.width, box.height / to.height);
    const away = { transform: `translate(${box.left + box.width / 2 - to.left - to.width / 2}px, ${box.top + box.height / 2 - to.top - to.height / 2}px) scale(${k})` };
    const home = { transform: 'translate(0px, 0px) scale(1)' };
    n.animate(back ? [home, away] : [away, home], { duration: back ? 280 : 740, easing: back ? 'ease-in' : GLIDE, composite: 'add' });
  }

  function wake() {
    ui.root.classList.remove('idle');
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => open && !dragging && !ui.panel.classList.contains('on') && ui.root.classList.add('idle'), cinema ? 2200 : 3600);
  }
  function toast(t) {
    ui.toast.textContent = t;
    ui.toast.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('on'), 1700);
  }
  let resizing = 0;
  const onResize = () => { clearTimeout(resizing); resizing = setTimeout(() => open && relayout(), 90); };

  // ---------- The song ----------
  document.addEventListener('gocnhac:state', (e) => {
    try { page = JSON.parse(e.detail); } catch { return; }
    if (!open && !mini) return;
    if (open && !onWatch()) hide();
    const ad = adOn();
    // During an ad the screen goes back to YouTube, and returns on its own afterwards
    if (open) ui.root.style.display = ad ? 'none' : '';
    const v = video();
    if (ad || !v) return;
    if (open) {
      if (!volDrag) fill(ui.volume, page.muted ? 0 : page.volume, 100);
      ui.repeat.setAttribute('aria-pressed', String(!!v.loop));
    }
    if (page.vid && (!track || track.vid !== page.vid) && v.readyState >= 1) setTrack(v);
  });

  async function setTrack(v) {
    const vid = page.vid, first = !track, ratio = v.videoWidth / v.videoHeight || 16 / 9;
    const { tries, show: name } = readTitle(page.title, page.author, page.media);
    const mine = track = { vid, natural: ratio, crop: null, sources: [], title: name.title, artist: name.artist, wide: !(/-\s*Topic$/i.test(page.author) || Math.abs(ratio - 1) < 0.08), ratio, lyrics: null, offset: 0, looking: true, made: new Map() };

    if (!first) { fadeOld(ui.plate); fadeOld(ui.poster); }
    for (const [i, [n, t]] of [[ui.title, name.title], [ui.artist, name.artist]].entries()) {
      n.textContent = n.title = t;
      if (!first && open) n.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 120 + i * 60, easing: GLIDE, fill: 'backwards' });
    }
    if (mini) mini.song(name.title, name.artist);
    shape();
    ui.root.classList.toggle('seeking', true);
    setLines(null);
    fillQueue();
    // Hold the layout a moment: if the next song has lyrics too, nothing should jump
    if (first) applyView(); else setTimeout(() => mine === track && applyView(), 2200);
    if (cinema) showCard();

    ask({ ask: 'cover', vid }).then(async (url) => {
      const img = url ? await loadImage(url) : null;
      if (mine !== track) return;
      mine.img = img;
      mine.made.clear();
      const src = img || video(), look = bg.set(src, square(src));
      mine.back = look.picture;
      tints = look.tints.map((c) => lift(c));
      ui.root.style.setProperty('--tint', `rgb(${lift(look.tints[0], 0.12).map((c) => Math.round(c * 205))})`);
      const h = ui.halo.getContext('2d'), g = h.createRadialGradient(64, 64, 30, 64, 64, 64);
      for (const [at, a] of EASE) g.addColorStop(at, `rgba(0,0,0,${a})`);
      h.globalCompositeOperation = 'copy';
      h.drawImage(look.picture, 0, 0);
      h.globalCompositeOperation = 'destination-in';
      h.fillStyle = g;
      h.fillRect(0, 0, 128, 128);
      applyView();
      if (mini) mini.art(miniArt(), mine.back);
    });

    if (open && fx.on) beat.attach(v);
    rings = [];
    const [offset, chosen] = await Promise.all([store.get('off:' + vid), store.get('from:' + vid)]);
    if (mine !== track) return;
    mine.offset = offset || 0;
    const cc = page.captions || [], lang = songLanguage(cc, tries);
    const wanted = pickCaptions(cc, lang);
    let data = null;
    if (chosen && chosen !== 'match') { const c = wanted.find((x) => id(x) === chosen); if (c) data = await captions(mine, c); }
    if (!data && !page.live) data = await ask({ ask: 'lyrics', vid, want: { tries, lang, duration: isFinite(v.duration) ? v.duration : 0 } });
    if (data && data.lines && !data.id) data = { ...data, id: 'match' };
    // Nothing found, or only words without timing: the video's own captions are better
    if (mine === track && (!data || !data.lines || !data.synced)) for (const c of wanted) { const own = await captions(mine, c); if (own || mine !== track) { data = own || data; break; } }
    if (mine !== track) return;
    mine.sources = [...(chosen && chosen !== 'match' ? [{ id: 'match' }] : data && data.id === 'match' ? [{ id: 'match', data }] : []), ...wanted.map((c) => ({ id: id(c), cc: c }))];
    mine.want = { tries, lang, duration: isFinite(v.duration) ? v.duration : 0 };
    useLyrics(mine, data);
  }

  function useLyrics(mine, data) {
    mine.looking = false;
    mine.lyrics = data && data.lines ? data : null;
    ui.root.classList.remove('seeking');
    setLines(mine.lyrics);
    applyView();
  }

  // ---------- Which words ----------
  const id = (c) => 'cc:' + c.lang + (c.kind ? ':' + c.kind : '');
  const base = (l) => String(l || '').split('-')[0].toLowerCase();
  // YouTube labels automatic captions with the language it hears, which is the best hint there is
  function songLanguage(cc, tries) {
    const heard = cc.find((c) => c.kind === 'asr');
    if (heard) return base(heard.lang);
    const title = tries.map((t) => t.title).join(' '), has = langOf(title);
    if (has !== 'latin') return has;
    return isRomaji(tries[0].title) && /\b(no|wa|ga|wo|ni|de|mo|kara|made)\b/i.test(tries[0].title) ? 'ja' : '';
  }
  // The song's own language first, then languages the listener reads, then what YouTube heard
  function pickCaptions(cc, lang) {
    const mine = [...new Set([...navigator.languages.map(base), 'vi', 'en'])], made = cc.filter((c) => c.kind !== 'asr');
    const out = made.filter((c) => base(c.lang) === lang);
    for (const l of mine) out.push(...made.filter((c) => base(c.lang) === l && !out.includes(c)));
    if (!lang && made.length === 1 && !out.length) out.push(made[0]);
    return [...out, ...cc.filter((c) => c.kind === 'asr')].slice(0, 5);
  }
  function captions(mine, c) {
    return new Promise((done) => {
      const end = (r) => { clearTimeout(timer); document.removeEventListener('gocnhac:caption', hear); done(r); };
      const timer = setTimeout(() => end(null), 6500);
      const hear = (e) => {
        let m; try { m = JSON.parse(e.detail); } catch { return; }
        if (m.vid !== mine.vid || m.lang !== c.lang || (m.kind || '') !== (c.kind || '')) return;
        const v = video(), lines = tidy(parseCaptions(m.body, c.kind === 'asr'), v ? v.duration : 0);
        end(lines && { lines, synced: true, from: 'YouTube', id: id(c) });
      };
      document.addEventListener('gocnhac:caption', hear);
      send({ do: 'caption', vid: mine.vid, lang: c.lang, kind: c.kind });
    });
  }
  const sourceName = (k) => {
    if (k === 'match') return 'Synced lyrics';
    const [, l, auto] = k.split(':');
    let n = l; try { n = new Intl.DisplayNames(['en'], { type: 'language' }).of(l); } catch {}
    return `YouTube captions, ${n}${auto ? ' (automatic)' : ''}`;
  };
  // S: when the words are wrong, try the next source and remember the choice for this video
  async function nextSource() {
    const mine = track;
    if (!mine || mine.looking) return;
    if (mine.sources.length < 2) return toast('No other lyrics for this song');
    const at = mine.sources.findIndex((x) => mine.lyrics && x.id === mine.lyrics.id);
    mine.looking = true;
    ui.root.classList.add('seeking');
    for (let i = 1; i <= mine.sources.length; i++) {
      const x = mine.sources[(at + i + mine.sources.length) % mine.sources.length];
      let data = x.data || (x.cc ? await captions(mine, x.cc) : await ask({ ask: 'lyrics', vid: mine.vid, want: mine.want }));
      if (mine !== track) return;
      if (data && data.lines) {
        x.data = data = { ...data, id: x.id };
        store.set('from:' + mine.vid, x.id);
        useLyrics(mine, data);
        return toast(sourceName(x.id));
      }
    }
    useLyrics(mine, mine.lyrics);
  }

  const loadImage = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  // ---------- Artwork ----------
  const sizeOf = (s) => [s.videoWidth || s.naturalWidth || s.width, s.videoHeight || s.naturalHeight || s.height];
  // The middle square: album covers sit centred in YouTube's wide thumbnails
  const square = (src) => { const [w, h] = sizeOf(src), s = Math.min(w, h); return [(w - s) / 2, (h - s) / 2, s, s]; };
  const dpr = () => Math.min(devicePixelRatio || 1, 2);

  // The sharpest picture at hand: usually the thumbnail, sometimes the video itself
  function still() {
    const v = video(), i = track.img;
    if (!i) return v && v.readyState >= 2 ? v : null;
    return v && v.readyState >= 2 && Math.abs(v.videoWidth / v.videoHeight - 1) < 0.08 && v.videoHeight > square(i)[2] * 1.3 ? v : i;
  }
  // Shows a plain enlargement at once, then swaps in the sharpened one when the browser is free.
  // Sharpening happens once per size; skipping through songs never triggers it.
  let sharpTimer = 0, wanted = new Map();
  function sharp(px) {
    const src = still(), mine = track;
    if (!src) return null;
    const key = (src === track.img ? 'i' : 'v') + px;
    if (mine.made.has(key)) return mine.made.get(key);
    const box = square(src), quick = el('canvas', { width: px, height: px }), x = quick.getContext('2d');
    x.imageSmoothingQuality = 'high';
    try { x.drawImage(src, ...box, 0, 0, px, px); } catch { return null; }
    if (mine.made.size > 3) mine.made.clear();
    if (px <= box[2] * 1.05) { mine.made.set(key, quick); return quick; }
    if (wanted.mine !== mine) { wanted = new Map(); wanted.mine = mine; }
    wanted.set(key, [src, box, px]);
    clearTimeout(sharpTimer);
    sharpTimer = setTimeout(() => requestIdleCallback(() => {
      if (mine !== track) return;
      for (const [k, [from, cut, size]] of wanted) mine.made.set(k, crisp(from, cut, size, size));
      wanted.clear();
      drawArt();
    }, { timeout: 800 }), 350);
    return quick;
  }
  const miniArt = () => {
    if (!track.wide) return sharp(264) || track.back;
    const c = el('canvas', { width: Math.round(264 * clamp(track.ratio, 0.6, 1.8)), height: 264 }), v = video();
    try { c.getContext('2d').drawImage(track.img || v, 0, 0, c.width, c.height); } catch {}
    return c;
  };

  const EASE = [[0, 1], [0.2, 0.92], [0.45, 0.66], [0.7, 0.3], [0.88, 0.07], [1, 0]];
  // Fades an edge away inside the canvas itself, which costs nothing afterwards
  function melt(x, x0, y0, x1, y1, w, h) {
    const g = x.createLinearGradient(x0, y0, x1, y1);
    for (const [at, a] of EASE) g.addColorStop(at, `rgba(0,0,0,${a})`);
    x.globalCompositeOperation = 'destination-in';
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'source-over';
  }

  const beside = () => !cinema && ui.root.dataset.view !== 'solo';
  // The part of the video that is picture, without black bars baked into it
  const frameOf = (v) => { const w = v.videoWidth, h = v.videoHeight, c = track.crop; return c ? [c[0] * w, c[1] * h, c[2] * w, c[3] * h] : [0, 0, w, h]; };
  const fills = () => track.wide && track.ratio >= (innerWidth / innerHeight) * 0.86;
  // How large the poster may be: never stretched further than its pixels can bear
  function posterBox() {
    const W = innerWidth, H = innerHeight, r = dpr(), v = video();
    let w, px;
    if (track.wide) {
      w = fills() ? Math.max(W, H * track.ratio) : H * track.ratio;
      px = Math.max(v.videoWidth || 0, track.img ? track.img.naturalWidth : 1280) * (track.crop ? track.crop[2] : 1) * 2.1;
    } else { w = H; const src = still(); px = (src ? square(src)[2] : 720) * 1.75; }
    const k = clamp(px / (w * r), 0.5, 1), h = (w * k) / (track.wide ? track.ratio : 1);
    w *= k;
    // Beside the lyrics, the middle of the picture moves to the middle of the free half
    return { w, h, k, x: beside() ? Math.min(0, W * 0.285 - w / 2) : (W - w) / 2, y: beside() ? 0 : (H - h) * 0.3 };
  }

  // Covers too small to fill the screen cleanly stay in the square frame, whatever the setting
  const shown = () => (cinema ? 'cinema' : look === 'poster' && track && posterBox().k >= 0.7 ? 'poster' : 'cover');

  function drawPoster(live) {
    const b = posterBox(), s = ui.poster.style, v = video();
    let c = ui.poster.lastElementChild;
    if (!c || c.dataset.old) { c = el('canvas'); ui.poster.append(c); }
    const w = Math.round(track.wide ? Math.min(b.w * dpr(), frameOf(v)[2] || 1280, 1600) : b.w * dpr()), h = Math.round((w * b.h) / b.w);
    if (!live) { s.width = b.w + 'px'; s.height = b.h + 'px'; s.transform = `translate(${b.x}px, ${b.y}px)`; }
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext('2d'), pic = track.wide ? v : sharp(w);
    if (!pic || (pic === v && v.readyState < 2)) return;
    x.globalCompositeOperation = 'copy';
    try { if (pic === v) x.drawImage(v, ...frameOf(v), 0, 0, w, h); else x.drawImage(pic, 0, 0, w, h); } catch { return; }
    x.globalCompositeOperation = 'source-over';
    const at = (vw) => ((innerWidth * vw - b.x) / b.w) * w;
    const down = innerHeight / b.h;
    melt(x, 0, h * down * (cinema ? 0.4 : 0.32), 0, h * Math.min(1, down * (cinema ? 0.8 : 0.84)), w, h);
    if (beside()) melt(x, at(0.3), 0, Math.min(w, at(0.6)), 0, w, h);
    else if (!fills() || b.k < 1) { melt(x, w * 0.6, 0, w, 0, w, h); melt(x, w * 0.4, 0, 0, 0, w, h); if (b.y > 4) melt(x, 0, h * 0.2, 0, 0, w, h); }
  }

  function drawCover() {
    let c = ui.plate.lastElementChild;
    if (!c || c.dataset.old) { c = el('canvas'); ui.plate.append(c); }
    const v = video(), box = ui.plate.clientWidth;
    if (!box) return;
    const full = Math.round(box * dpr()), w = track.wide ? Math.min(full, frameOf(v)[2] || 1280) : full, h = Math.round((w * ui.plate.clientHeight) / box);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const pic = track.wide ? v : sharp(w);
    if (!pic || (pic === v && v.readyState < 2)) return;
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    try { if (pic === v) x.drawImage(v, ...frameOf(v), 0, 0, w, h); else x.drawImage(pic, 0, 0, w, h); } catch {}
  }
  function drawArt(live) {
    if (!track || !open) return;
    if (ui.root.dataset.look === 'cover') drawCover(); else drawPoster(live);
  }

  function shape() {
    ui.root.style.setProperty('--ar', track.wide ? clamp(track.ratio, 0.6, 2.4) : 1);
    ui.root.classList.toggle('wide', track.wide && track.ratio > 1.1);
  }

  // Leaves the old picture on top and lets it fade
  function fadeOld(box) {
    for (const n of box.querySelectorAll('[data-old]')) n.remove();
    const c = box.lastElementChild;
    if (!c || !open) { box.replaceChildren(); return; }
    c.dataset.old = 1;
    c.style.zIndex = 1;
    c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 800, delay: 180, easing: 'ease', fill: 'both' }).onfinish = () => c.remove();
  }

  // Once a second, a tiny copy of the frame answers two questions:
  // is this video only a still picture, and does it have black bars baked in?
  const PW = 96, PH = 54;
  let probe = null, lastLook = null, sameFor = 0, lastLive = 0, lastProbe = 0, bars = '', barsFor = 0;
  function drawLive(now, v, away) {
    if (!track.wide || v.paused || v.readyState < 2) return;
    if (now - lastProbe > 900) {
      lastProbe = now;
      probe = probe || el('canvas', { width: PW, height: PH }).getContext('2d', { willReadFrequently: true });
      try {
        probe.drawImage(v, 0, 0, PW, PH);
        const d = probe.getImageData(0, 0, PW, PH).data;
        let change = 99;
        if (lastLook) { change = 0; for (let i = 0; i < d.length; i += 16) change += Math.abs(d[i] - lastLook[i]); change /= d.length / 16; }
        sameFor = change < 0.8 ? sameFor + 1 : 0;
        lastLook = d;
        findBars(d);
      } catch { sameFor = 0; }
    }
    if (now - lastLive < (sameFor > 3 ? 1000 : away ? 64 : 32)) return;
    lastLive = now;
    drawArt(true);
  }
  function findBars(d) {
    const lit = (x, y) => { const i = (y * PW + x) * 4; return Math.max(d[i], d[i + 1], d[i + 2]) > 26; };
    const column = (x) => { for (let y = 4; y < PH - 4; y++) if (lit(x, y)) return true; return false; };
    const row = (y) => { for (let x = 4; x < PW - 4; x++) if (lit(x, y)) return true; return false; };
    let l = 0, r = 0, t = 0, b = 0;
    while (l < PW / 3 && !column(l)) l++;
    while (r < PW / 3 && !column(PW - 1 - r)) r++;
    while (t < PH / 3 && !row(t)) t++;
    while (b < PH / 3 && !row(PH - 1 - b)) b++;
    if (l >= PW / 3 || t >= PH / 3) return;           // a dark scene says nothing
    const sides = l >= 4 && Math.abs(l - r) <= 2 ? Math.max(l, r) : 0, ends = t >= 3 && Math.abs(t - b) <= 1 ? Math.max(t, b) : 0;
    const found = sides + ',' + ends, c = track.crop;
    // Picture where a bar was: drop the crop at once. A new bar has to stay for three looks.
    if (c && (sides < c.sides - 1 || ends < c.ends - 1)) return cropTo(null);
    barsFor = found === bars ? barsFor + 1 : 0;
    bars = found;
    if (barsFor === 2 && (sides || ends) && (!c || c.sides !== sides || c.ends !== ends)) {
      const crop = [sides / PW, ends / PH, 1 - (2 * sides) / PW, 1 - (2 * ends) / PH];
      cropTo(Object.assign(crop, { sides, ends }));
    }
  }
  function cropTo(crop) {
    fadeOld(ui.root.dataset.look === 'cover' ? ui.plate : ui.poster);
    track.crop = crop;
    track.ratio = track.natural * (crop ? crop[2] / crop[3] : 1);
    shape();
    applyView();
  }

  // ---------- Layout ----------
  function applyView() {
    if (!track || !open) return;
    const has = !!(track.lyrics && lines.length);
    const view = cinema ? 'solo' : pref === 'queue' ? 'queue' : pref === 'lyrics' && has ? 'lyrics' : 'solo';
    const moved = ui.root.dataset.view !== view || ui.root.dataset.look !== shown();
    if (moved && ui.root.classList.contains('show')) fadeOld(ui.poster);
    ui.root.dataset.look = shown();
    ui.root.dataset.view = view;
    if (ui.root.dataset.look !== shown()) ui.root.dataset.look = shown();
    ui.root.classList.toggle('subs', subs);
    ui.lyricsBtn.setAttribute('aria-pressed', String(pref === 'lyrics'));
    ui.lyricsBtn.classList.toggle('off', !has);
    ui.queueBtn.setAttribute('aria-pressed', String(pref === 'queue'));
    ui.roman.hidden = !lines.some((l) => l.sub);
    ui.roman.setAttribute('aria-pressed', String(subs));
    ui.cinemaBtn.setAttribute('aria-pressed', String(cinema));
    placeRays();
    if (view === 'lyrics') place(true);
    requestAnimationFrame(() => drawArt());
  }
  function relayout() {
    if (ui.root.dataset.view === 'queue') fadeRows();
    for (const l of lines) l.h = 0;
    if (track && ui.root.dataset.look !== shown()) return applyView();
    drawArt();
    if (ui.root.dataset.view === 'lyrics') place(true);
  }

  function setView(name) {
    if (name === 'lyrics' && track && !track.lyrics) {
      toast(track.looking ? 'Looking for lyrics' : 'No lyrics for this song');
      if (pref === 'queue') { pref = 'lyrics'; applyView(); }
      return;
    }
    if (name === 'queue' && cinema) leaveCinema();
    pref = pref === name ? 'solo' : name;
    store.set('view', pref);
    if (pref === 'queue') fillQueue();
    if (cinema) { active = -2; if (pref !== 'lyrics') setCaption(null); }
    applyView();
  }
  function switchLook() {
    if (cinema) return leaveCinema();
    look = look === 'cover' ? 'poster' : 'cover';
    store.set('look', look);
    applyView();
    if (look !== shown()) toast('This cover is too small for a poster');
  }
  // ---------- Effects that follow the music ----------
  function togglePanel(on) {
    const show = typeof on === 'boolean' ? on : !ui.panel.classList.contains('on');
    ui.panel.classList.toggle('on', show);
    ui.fxBtn.setAttribute('aria-expanded', String(show));
    wake();
  }
  const saveFx = () => store.set('fx', fx);
  function toggleFx() {
    fx.on = !fx.on;
    saveFx();
    if (fx.on) beat.attach(video()); else beat.close();
    showFx();
    toast(fx.on ? 'Following the music' : 'Effects off');
  }
  function pickFx(style) {
    const was = fx.on;
    fx = { ...fx, style, on: true };
    saveFx();
    if (!was) beat.attach(video());
    rings = [];
    showFx();
  }
  function showFx() {
    if (!ui) return;
    ui.fxSwitch.setAttribute('aria-checked', String(fx.on));
    ui.fxBtn.setAttribute('aria-pressed', String(fx.on));
    ui.panel.classList.toggle('off', !fx.on);
    for (const b of ui.picks.children) b.setAttribute('aria-checked', String(fx.on && b.dataset.fx === fx.style));
    ui.power.value = fx.power;
    ui.power.style.setProperty('--p', fx.power + '%');
    ui.root.dataset.fx = fx.on && !calm.matches ? fx.style : 'off';
    ray.clear(); mote.clear();
    placeRays();
    ui.art.style.scale = '';
    ui.plate.style.scale = '';
  }
  // The spectrum stands around the cover, on the progress line, or at the foot of the cinema
  function placeRays() {
    const at = cinema ? ui.root : ui.root.dataset.look === 'cover' ? ui.art : ui.scrub;
    if (ui.rays.parentNode !== at) at.prepend(ui.rays);
  }
  // One step of the chosen effect. Everything here answers to the sound itself.
  function perform(ear, gap, now) {
    const dt = gap / 1000, style = ui.root.dataset.fx, power = 0.3 + (fx.power / 100) * 1.4, d = dpr();
    const strike = ear.kick || (sinceKick > 2.5 ? ear.beat * 0.7 : 0);
    sinceKick = ear.kick ? 0 : sinceKick + dt;
    const pic = ui.root.dataset.look === 'cover' ? ui.plate : ui.poster;
    if (style === 'heartbeat') {
      // Quiet music without a drum beats with its notes instead
      if (strike) heart.kick(strike);
      const x = heart.step(dt) * power;
      if (pic === ui.plate) { ui.plate.style.scale = (1 + 0.026 * x).toFixed(4); ui.halo.style.scale = (1 + 0.12 * x).toFixed(4); } else ui.poster.style.scale = (1 + 0.014 * x).toFixed(5);
    } else if (style === 'ripple') {
      rings = rings.map((r) => [r[0], r[1], r[2] + dt, r[3], r[4]]).filter((r) => r[2] < 2.7);
      if (ear.beat) {
        const r = pic.getBoundingClientRect(), y = r.top + r.height * (pic === ui.plate ? 0.5 : 0.42);
        rings = [[((r.left + r.width / 2) / innerWidth - 0.5) * (innerWidth / innerHeight), y / innerHeight - 0.5, 0, 0, ear.beat], ...rings].slice(0, 3);
      }
      for (const r of rings) r[3] = r[4] * Math.min(1.3, power) * smooth(0, 0.12, r[2]) * (1 - r[2] / 2.7) ** 1.6;
    } else if (style === 'spectrum') {
      const u = Math.min(innerWidth / 100, (innerHeight * 1.7778) / 100);
      if (ui.rays.parentNode === ui.art) ray.ring(ear.rays, { w: ui.plate.offsetWidth, h: ui.plate.offsetHeight, corner: u * 0.7, u, pad: u * 5.4, d }, tints, power);
      else ray.line(ear.rays, { w: ui.rays.clientWidth, h: ui.rays.clientHeight, u, d }, tints, power);
    } else if (style === 'particles') {
      const r = pic.getBoundingClientRect(), u = Math.min(innerWidth / 100, (innerHeight * 1.7778) / 100);
      mote.draw(dt, now, ear, { w: innerWidth, h: innerHeight, u, centre: [(r.left + r.width / 2) / innerWidth, (r.top + r.height * 0.45) / innerHeight], quiet: ui.root.dataset.view === 'solo' ? 2 : 0.49 }, tints, power);
    }
    return { ear, liquid: style === 'liquid' ? Math.min(1.5, power) * ear.presence : 0, rings };
  }

  function toggleSubs() {
    if (!lines.some((l) => l.sub)) return toast('No romanized reading for this song');
    subs = !subs;
    store.set('subs', subs);
    ui.root.classList.toggle('subs', subs);
    ui.roman.setAttribute('aria-pressed', String(subs));
    active = -2;
    relayout();
  }

  // ---------- Cinema ----------
  const toggleCinema = () => (cinema ? leaveCinema() : enterCinema());
  function enterCinema() {
    if (!track) return;
    cinema = true;
    active = -2;
    if (!document.fullscreenElement) ui.host.requestFullscreen().then(() => { cinemaFull = true; }, () => {});
    applyView();
    showCard();
    wake();
  }
  function leaveCinema() {
    cinema = false;
    clearTimeout(cardTimer);
    ui.card.classList.remove('on');
    ui.root.classList.remove('titles');
    setCaption(null);
    if (cinemaFull && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    cinemaFull = false;
    active = -2;
    applyView();
  }
  document.addEventListener('fullscreenchange', () => {
    if (!open) return;
    if (!document.fullscreenElement && cinema && cinemaFull) leaveCinema();
    setTimeout(() => open && relayout(), 60);
  });
  // The song's title, like a film's
  function showCard() {
    ui.cardTitle.textContent = track.title;
    ui.cardArtist.textContent = track.artist;
    ui.root.classList.add('titles');
    ui.card.classList.remove('on');
    requestAnimationFrame(() => ui.card.classList.add('on'));
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => { ui.card.classList.remove('on'); ui.root.classList.remove('titles'); }, 4600);
  }
  function setCaption(l) {
    for (const n of ui.caption.children) {
      if (n.dataset.old) continue;
      n.dataset.old = 1;
      n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 360, easing: 'ease', fill: 'both' }).onfinish = () => n.remove();
    }
    if (!l || l.rest || !l.text) return;
    const n = el('p', { lang: track.lang }, l.text, l.sub && subs ? el('small', {}, l.sub) : null);
    ui.caption.append(n);
    n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 620, delay: 90, easing: 'ease', fill: 'backwards' });
  }

  // ---------- Lyrics ----------
  // Marks that must not start a line, and Latin syllables of one word, stay with what comes before them
  const CLINGS = /^[\s、。，．・！？!?,.;:)\]」』】〉》…ー～〜ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ]/;
  function wordNodes(words) {
    const out = [];
    let group = null, before = '';
    for (const w of words) {
      const joined = group && (CLINGS.test(w.s) || (/[\p{Script=Latin}'’-]$/u.test(before) && /^[\p{Script=Latin}'’-]/u.test(w.s)) || (/\p{Script=Hangul}$/u.test(before) && /^\p{Script=Hangul}/u.test(w.s)));
      if (!joined) { group = el('span', { class: 'g' }); out.push(group); }
      group.append(w.node);
      before = w.s;
    }
    return out;
  }

  function setLines(data) {
    lines = []; active = -2; free = 0;
    ui.lyrics.className = 'side lyrics' + (data && !data.synced ? ' plain' : '');
    ui.lyrics.scrollTop = 0;
    setCaption(null);
    if (!data) { ui.lyrics.replaceChildren(); return; }
    const all = data.lines.map((l) => l.text).join('');
    const lang = track.lang = /[\u3040-\u30ff]/.test(all) ? 'ja' : /[\uac00-\ud7af]/.test(all) ? 'ko' : /[\u3400-\u9fff]/.test(all) ? 'zh' : /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(all) ? 'vi' : '';
    lines = data.lines.map((l) => {
      if (l.sub && lang === 'ja') l = { ...l, sub: joinRomaji(l.text, l.sub) };
      if (l.rest) return { ...l, node: el('div', { class: 'line rest' }, el('b'), el('b'), el('b')) };
      const words = (l.words || []).map((w) => ({ ...w, p: -1, node: el('span', { class: 'w' }, w.s) }));
      const node = el(data.synced ? 'button' : 'p', { class: 'line', lang }, ...(words.length ? wordNodes(words) : [l.text]), l.sub ? el('small', {}, l.sub) : null);
      if (data.synced) { node.tabIndex = -1; node.addEventListener('click', () => { endFree(); seekTo(l.t - track.offset + 0.01); }); }
      return { ...l, words, node };
    });
    ui.lyrics.replaceChildren(...lines.map((l) => l.node));
  }

  const NEAR = [1, 0.5, 0.42, 0.35, 0.29, 0.24];
  // Moves every line with one transform and one opacity each, so scrolling stays cheap.
  // Lines further down start a little later, which makes the page flow instead of jump.
  function place(jump) {
    if (!lines.length || !lines[0].node.isConnected || ui.lyrics.classList.contains('plain')) return;
    const H = ui.lyrics.clientHeight, focus = Math.max(0, active);
    let y = 0;
    for (const l of lines) l.h = l.h || l.node.offsetHeight;
    lines.forEach((l, i) => { l.y = y; if (!l.rest || i === active) y += l.h; });
    free = clamp(free, -lines[focus].y, y - lines[focus].y - lines[focus].h);
    const base = lines[focus].y - H * 0.35 + free;
    lines.forEach((l, i) => {
      const at = l.y - base, s = l.node.style, mid = (at + l.h / 2) / H, far = mid < -0.25 || mid > 1.25, on = i === active;
      const edge = smooth(0.02, 0.2, mid) * (1 - smooth(0.74, 0.98, mid));
      s.setProperty('--lag', jump || free ? '0s' : clamp(i - focus + 1, 0, 9) * 0.034 + 's');
      s.transform = `translate3d(0,${at.toFixed(1)}px,0) scale(${on ? 1 : 0.965})`;
      s.opacity = l.rest ? (on ? 1 : 0) : ((on ? 1 : free ? 0.55 : NEAR[Math.min(5, Math.abs(i - focus))]) * edge).toFixed(3);
      if (l.far !== far) { l.far = far; l.node.classList.toggle('far', far); }
      if (l.on !== on) { l.on = on; l.node.classList.toggle('on', on); }
    });
  }

  function onWheel(e) {
    if (ui.lyrics.classList.contains('plain')) return;
    e.preventDefault();
    free += e.deltaMode ? e.deltaY * 40 : e.deltaY;
    ui.lyrics.classList.add('free');
    place(true);
    clearTimeout(freeTimer);
    freeTimer = setTimeout(() => { endFree(); place(); }, 3200);
  }
  function endFree() { free = 0; clearTimeout(freeTimer); ui.lyrics.classList.remove('free'); }

  const indexAt = (now) => {
    let i = -1;
    while (i + 1 < lines.length && lines[i + 1].t <= now + (lines[i + 1].words && lines[i + 1].words.length ? 0.05 : 0.18)) i++;
    return i;
  };
  const synced = () => lines.length && lines[0].t != null;

  function followLyrics(time) {
    if (!synced()) return;
    const inView = ui.root.dataset.view === 'lyrics';
    if (!inView && !(cinema && pref === 'lyrics')) return;
    const now = time + track.offset, i = indexAt(now);
    if (i !== active) {
      const jump = Math.abs(i - active) > 3;
      active = i;
      if (inView) place(jump); else setCaption(lines[i]);
    }
    const l = lines[i];
    if (!l || !inView) return;
    if (l.rest) {
      const k = clamp((now - l.t) / (l.end - l.t), 0, 1) * 3;
      [...l.node.children].forEach((b, n) => { const o = (0.26 + 0.74 * clamp(k - n, 0, 1)).toFixed(2); if (b.style.opacity !== o) b.style.opacity = o; });
      l.node.classList.toggle('ending', l.end - now < 0.55);
    } else if (!ui.away) for (const w of l.words || []) {
      const p = Math.round(clamp((now - w.t) / Math.max(0.05, w.d), 0, 1) * 100);
      if (p === w.p) continue;
      w.p = p;
      w.node.style.setProperty('--p', p);
      w.node.classList.toggle('up', p > 0);
      w.node.classList.toggle('held', w.d >= 1 && p > 8 && p < 100);
    }
  }

  // ---------- Up next ----------
  function readQueue() {
    const out = [], seen = new Set([page.vid]);
    const add = (a, title, by, all) => {
      let id;
      try { const u = new URL(a.href).searchParams; id = u.get('start_radio') ? '' : u.get('v'); } catch { return; }
      title = (title || '').trim();
      if (!id || !title || seen.has(id)) return;
      seen.add(id);
      out.push({ a, id, title, album: /-\s*Topic\s*$/.test(by || ''), by: (by || '').trim().replace(/\s*-\s*Topic$/, ''), time: (all.match(/(?:\d{1,2}:)?\d{1,2}:\d{2}(?!\d)/) || [''])[0] });
    };
    const read = (r, s) => { const n = r && $(s, r); return n ? n.textContent : ''; };
    const panel = [...document.querySelectorAll('ytd-watch-flexy ytd-playlist-panel-video-renderer')];
    if (page.listSize && panel.length) {
      const here = panel.findIndex((x) => x.hasAttribute('selected'));
      for (const r of panel.slice(here + 1)) { const a = $('a[href*="/watch"]', r); if (a) add(a, read(r, '#video-title'), read(r, '#byline'), r.textContent); }
    }
    for (const a of document.querySelectorAll('#secondary a[href*="/watch?v="], #related a[href*="/watch?v="]')) {
      const r = a.closest('yt-lockup-view-model, ytd-compact-video-renderer');
      if (r) add(a, read(r, 'h3') || read(r, '#video-title'), read(r, '[class*="metadata-text"]') || read(r, '#channel-name #text'), r.textContent);
    }
    return out.slice(0, 30);
  }
  const picture = (q) => el('span', { class: q.album ? 'pic album' : 'pic' }, el('img', { src: `https://i.ytimg.com/vi/${q.id}/mqdefault.jpg`, alt: '', loading: 'lazy', decoding: 'async' }), icon(I.play));
  function fillQueue() {
    if (pref !== 'queue') { ui.rows.replaceChildren(); return; }
    const items = readQueue();
    if (!items.length) { ui.rows.replaceChildren(el('p', { class: 'empty' }, 'YouTube has no suggestions yet. Open this list again in a few seconds.')); return; }
    ui.rows.replaceChildren(...items.map((q, i) => {
      const row = el('button', { type: 'button', class: i ? 'row' : 'row first', on: { click: () => q.a.click() } }, picture(q), el('span', { class: 'what' }, el('b', {}, q.title), el('small', {}, q.by)), el('time', {}, q.time));
      if (i < 12 && !calm.matches) row.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 60 + i * 34, easing: GLIDE, fill: 'backwards' });
      return row;
    }));
    ui.rows.scrollTop = 0;
    requestAnimationFrame(fadeRows);
  }
  // Rows dim towards the edges of the list; set only while it scrolls
  function fadeRows() {
    const H = ui.rows.clientHeight, top = ui.rows.scrollTop;
    for (const r of ui.rows.children) {
      const mid = r.offsetTop - top + r.offsetHeight / 2;
      r.style.setProperty('--o', (top > 4 ? smooth(-10, H * 0.1, mid) : 1) * (1 - smooth(H * 0.8, H * 1.02, mid)));
    }
  }

  // ---------- Controls ----------
  const fill = (input, value, max) => { if (Number(input.value) === Number(value) && input.style.length) return; input.value = value; input.style.setProperty('--p', (100 * value) / max + '%'); };
  const seekTo = (s) => send({ do: 'seek', to: Math.max(0, s) });
  const togglePlay = () => { const v = video(); if (v) v.paused ? v.play().catch(() => {}) : v.pause(); };
  const toggleRepeat = () => { const v = video(); if (!v) return; v.loop = !v.loop; ui.repeat.setAttribute('aria-pressed', String(v.loop)); toast(v.loop ? 'Repeating this song' : 'Repeat is off'); };
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : ui.host.requestFullscreen()).catch(() => {});
  function goPrev() {
    const v = video();
    if (v && (v.currentTime > 4 || page.listIndex <= 0)) seekTo(0); else send({ do: 'prev' });
  }
  function onSeekInput() {
    dragging = true;
    const v = video(), t = (ui.seek.value / 1000) * (v.duration || 0);
    ui.seek.style.setProperty('--p', ui.seek.value / 10 + '%');
    ui.past.textContent = clock(t);
    ui.left.textContent = '-' + clock(v.duration - t);
  }
  function onSeekDone() { const v = video(); seekTo((ui.seek.value / 1000) * (v.duration || 0)); setTimeout(() => { dragging = false; }, 200); }
  function onPeek(e) {
    const v = video(), r = ui.seek.getBoundingClientRect(), k = clamp((e.clientX - r.left) / r.width, 0, 1);
    if (!v || !v.duration || e.clientY > r.bottom + 4) return ui.scrub.classList.remove('over');
    ui.scrub.classList.add('over');
    ui.peek.textContent = clock(k * v.duration);
    ui.peek.style.transform = `translateX(${(k * r.width).toFixed(1)}px) translateX(-50%)`;
  }
  function onVolume() { volDrag = true; ui.volume.style.setProperty('--p', ui.volume.value + '%'); send({ do: 'volume', to: ui.volume.value }); }

  function syncPlay() {
    const v = video();
    if (!ui || !v) return;
    ui.root.classList.toggle('paused', v.paused);
    ui.play.ariaLabel = v.paused ? 'Play' : 'Pause';
  }
  for (const type of ['play', 'pause', 'seeked', 'loadeddata']) document.addEventListener(type, (e) => {
    if (!open || e.target !== video()) return;
    if (type === 'play' || type === 'pause') syncPlay();
    if (track && track.wide) drawArt(true);
  }, true);

  // ---------- Mini player ----------
  async function toggleMini() {
    if (mini) return mini.close();
    const v = video();
    if (!Mini.supported) return v && v.requestPictureInPicture ? v.requestPictureInPicture().catch(() => toast('Mini player is not available here')) : toast('Mini player is not available here');
    try {
      const css = ui.miniCss || (ui.miniCss = await text('mini.css'));
      mini = await Mini.open({
        css, fonts,
        act: { play: togglePlay, prev: goPrev, next: () => send({ do: 'next' }), back: () => seekTo(video().currentTime - 5), ahead: () => seekTo(video().currentTime + 5), seek: (k) => seekTo(k * (video().duration || 0)) },
        onTick: miniTick,
        onClose: () => { mini = null; if (!open) stopPoll(); }
      });
    } catch { mini = null; return toast('Mini player could not open'); }
    startPoll();
    if (track) { mini.song(track.title, track.artist); mini.art(miniArt(), track.back); }
    miniTick();
    hide();
  }
  function miniTick() {
    const v = video();
    if (!mini || !v) return;
    const l = track && synced() ? lines[indexAt(v.currentTime + track.offset)] : null;
    mini.tick(v.duration ? v.currentTime / v.duration : 0, v.paused, l && l.text ? l.text : '');
  }

  // ---------- Every frame ----------
  // Three gears. In front of you: 30 frames a second, moving with the music.
  // Another window in front, a game for instance: lyrics and video go on, the light stands still.
  // Hidden or minimised: the browser stops calling this at all.
  function frame(now) {
    if (!open) return;
    raf = requestAnimationFrame(frame);
    const away = !document.hasFocus(), gap = now - lastTick;
    if (gap < (away ? (track && track.wide ? 62 : 150) : 30)) return;
    lastTick = now;
    const v = video();
    if (!v || ui.root.style.display === 'none') return;
    const dance = fx.on && !away && !v.paused && !calm.matches;
    // Asked every frame: Chrome does not reliably announce a change here
    if (calm.matches !== ui.calm) { ui.calm = calm.matches; showFx(); }
    if (away !== ui.away) { ui.away = away; ui.root.classList.toggle('away', away); }
    slow += gap;
    if (!away) {
      beat.rest(!dance);
      const ear = beat.read(gap / 1000), busy = fx.on && !calm.matches && (dance || ear.presence > 0 || rings.length);
      const show = busy ? perform(ear, gap, now) : {};
      // The background needs every frame only when it is the one that dances
      if (slow > (busy && (show.liquid || rings.length) ? 0 : 46)) { slow = 0; bg.draw(now, !v.paused, calm.matches, { level: cinema ? 0.62 : 1, ...show }); breathe(now, v.paused); }
      const mute = fx.on && dance && !beat.live && v.currentTime > 6;
      if (mute !== ui.mute) { ui.mute = mute; ui.panel.classList.toggle('mute', mute); }
    } else beat.rest(true);
    if (track) { drawLive(now, v, away); followLyrics(v.currentTime); }
    if (!dragging && v.duration && isFinite(v.duration)) {
      fill(ui.seek, Math.round((v.currentTime / v.duration) * 1000), 1000);
      const a = clock(v.currentTime), b = '-' + clock(v.duration - v.currentTime);
      if (ui.past.textContent !== a) ui.past.textContent = a;
      if (ui.left.textContent !== b) ui.left.textContent = b;
    }
  }
  let slow = 0, lung = 0;
  // Almost nothing: the poster swells by under one percent, or the glow behind the cover widens a little
  function breathe(now, paused) {
    if (calm.matches) return;
    lung += ((paused ? 0 : 1) - lung) * 0.06;
    if (lung < 0.004) return;
    if (ui.root.dataset.fx === 'heartbeat' && beat.live) return;
    const k = lung * (0.5 - 0.5 * Math.cos(now / 1400));
    if (ui.root.dataset.look !== 'cover') ui.poster.style.scale = (1 + 0.009 * k).toFixed(5);
    else ui.halo.style.scale = (1 + 0.06 * k).toFixed(4);
  }

  function nudge(d) {
    if (!track || !track.lyrics || !track.lyrics.synced) return;
    track.offset = Math.round((track.offset + d) * 10) / 10;
    store.set('off:' + track.vid, track.offset);
    toast(track.offset ? `Lyrics ${Math.abs(track.offset)} s ${track.offset > 0 ? 'earlier' : 'later'}` : 'Lyrics at original timing');
  }

  addEventListener('keydown', (e) => {
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyM') { e.preventDefault(); e.stopImmediatePropagation(); toggle(); return; }
    if (!open || e.ctrlKey || e.metaKey || e.altKey || ui.root.style.display === 'none') return;
    if (e.key === 'Tab') { wake(); return; }
    const v = video(), at = ui.host.shadowRoot.activeElement;
    if ((e.key === ' ' || e.key === 'Enter') && at && at.tagName === 'BUTTON' && at.matches(':focus-visible')) { e.stopImmediatePropagation(); return; }
    // Arrow keys on a slider belong to the slider
    if (at && at.type === 'range' && /^(Arrow|Home|End|Page)/.test(e.key)) { e.stopImmediatePropagation(); return; }
    const act = {
      ' ': togglePlay, k: togglePlay, Escape: () => (ui.panel.classList.contains('on') ? togglePanel(false) : cinema ? leaveCinema() : hide()), f: toggleFull, n: () => send({ do: 'next' }), p: goPrev,
      l: () => setView('lyrics'), q: () => setView('queue'), r: toggleRepeat, s: nextSource, b: toggleFx, e: togglePanel, v: switchLook, c: toggleCinema, i: toggleMini, t: toggleSubs,
      m: () => send({ do: 'volume', to: page.volume && !page.muted ? 0 : 60 }),
      ArrowLeft: () => seekTo(v.currentTime - 5), ArrowRight: () => seekTo(v.currentTime + 5),
      ArrowUp: () => send({ do: 'volume', to: page.volume + 5 }), ArrowDown: () => send({ do: 'volume', to: page.volume - 5 }),
      '[': () => nudge(-0.5), ']': () => nudge(0.5), ...Object.fromEntries(STYLES.map(([k, name], i) => [i + 1, () => { pickFx(k); toast(name); }]))
    }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    e.stopImmediatePropagation();
    if (act) { e.preventDefault(); act(); }
  }, true);

  // ---------- The button in YouTube's player ----------
  function addButton() {
    if (!onWatch()) return;
    const box = $('#movie_player .ytp-right-controls-left') || $('#movie_player .ytp-right-controls');
    if (!box || $('.gocnhac-btn', box)) return;
    document.querySelectorAll('.gocnhac-btn').forEach((b) => b.remove());
    const b = el('button', { type: 'button', class: 'ytp-button gocnhac-btn', title: 'Listening Room (Alt+M)', ariaLabel: 'Open Listening Room' }, icon(I.note, 2));
    b.addEventListener('click', (e) => { e.stopPropagation(); show(); });
    box.prepend(b);
  }

  chrome.runtime.onMessage.addListener((m) => { if (m.ask === 'toggle') toggle(); });
  for (const [k, set] of [['view', (v) => { pref = v; }], ['look', (v) => { look = v; }], ['subs', (v) => { subs = v; }], ['fx', (v) => { fx = { ...fx, ...v }; if (ui) showFx(); }]]) store.get(k).then((v) => { if (v != null) set(v); });
  document.addEventListener('yt-navigate-finish', () => { addButton(); if (open && !onWatch()) hide(); });
  setInterval(addButton, 2000);
  addButton();
})();
