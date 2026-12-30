// Mini player: a small always-on-top window that mirrors the player in the tab. It plays nothing itself.
(function (root) {
  const { el, icon, I } = root.GocNhac;
  const supported = 'documentPictureInPicture' in window;

  async function openMini({ css, fonts, act, onTick, onClose }) {
    const w = await window.documentPictureInPicture.requestWindow({ width: 400, height: 132 });
    const n = {};
    n.art = el('canvas', { class: 'art' });
    n.back = el('canvas', { class: 'back' });
    n.title = el('p', { class: 'title' });
    n.artist = el('p', { class: 'artist' });
    n.line = el('p', { class: 'line' });
    n.bar = el('i');
    n.play = el('button', { type: 'button', ariaLabel: 'Play or pause', on: { click: act.play } }, icon(I.play), icon(I.pause));
    const button = (label, ic, fn) => el('button', { type: 'button', ariaLabel: label, on: { click: fn } }, icon(ic));
    n.track = el('button', { type: 'button', class: 'progress', ariaLabel: 'Seek', on: { click: (e) => { const r = n.track.getBoundingClientRect(); act.seek((e.clientX - r.left) / r.width); } } }, n.bar);
    n.root = el('main', {}, n.back, n.art,
      el('section', {}, n.title, n.artist, n.line),
      el('nav', {}, button('Previous', I.prev, act.prev), n.play, button('Next', I.next, act.next)),
      n.track);
    w.document.head.append(el('style', {}, css));
    w.document.title = 'Listening Room';
    w.document.body.append(n.root);
    for (const f of fonts) new w.FontFace(f.family, f.data, { weight: f.weight }).load().then((x) => w.document.fonts.add(x)).catch(() => {});
    w.addEventListener('keydown', (e) => {
      const f = { ' ': act.play, ArrowLeft: act.back, ArrowRight: act.ahead, n: act.next, p: act.prev }[e.key];
      if (f) { e.preventDefault(); f(); }
    });
    // Its own timer keeps going while the YouTube tab is in the background
    const timer = w.setInterval(onTick, 250);
    w.addEventListener('pagehide', () => { w.clearInterval(timer); onClose(); }, { once: true });

    let shown = '';
    return {
      close: () => w.close(),
      song(title, artist) { n.title.textContent = title; n.artist.textContent = artist; n.line.textContent = shown = ''; n.root.classList.remove('sung'); },
      art(pic, back) {
        n.art.width = pic.width; n.art.height = pic.height;
        n.art.getContext('2d').drawImage(pic, 0, 0);
        n.root.style.setProperty('--ar', pic.width / pic.height);
        if (back) { n.back.width = n.back.height = 128; n.back.getContext('2d').drawImage(back, 0, 0); }
      },
      tick(part, paused, line) {
        n.bar.style.transform = `scaleX(${part || 0})`;
        n.root.classList.toggle('paused', paused);
        if (line !== shown) {
          shown = line;
          n.root.classList.toggle('sung', !!line);
          if (line) { n.line.textContent = line; n.line.animate([{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22,1,.3,1)' }); }
        }
      }
    };
  }

  Object.assign(root.GocNhac, { mini: { supported, open: openMini } });
})(self);
