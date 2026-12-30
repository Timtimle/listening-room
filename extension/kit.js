// Small shared helpers: elements, icons, time.
(function (root) {
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'on') for (const [e, f] of Object.entries(v)) n.addEventListener(e, f);
      else if (k === 'class') n.className = v;
      else if (k === 'data') Object.assign(n.dataset, v);
      else if (k in n) n[k] = v;
      else n.setAttribute(k, v);
    }
    n.append(...kids.filter((x) => x != null));
    return n;
  };

  const NS = 'http://www.w3.org/2000/svg';
  // Filled icons get a thin outline so their corners round; line icons pass a stroke width
  const icon = (d, line) => {
    const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    for (const [k, v] of Object.entries({ d, fill: line ? 'none' : 'currentColor', stroke: 'currentColor', 'stroke-width': line || 1.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })) p.setAttribute(k, v);
    s.append(p);
    return s;
  };

  const I = {
    prev: 'M11.6 12 21 6.200v11.600zM2.200 12l9.400-5.800v11.600z',
    next: 'M12.400 12 3 6.200v11.600zM21.800 12l-9.400-5.800v11.600z',
    play: 'M7.600 4.800v14.400L19.400 12z',
    pause: 'M6.600 5h3.300v14H6.600zM14.100 5h3.300v14h-3.300z',
    quiet: 'M5.500 9.600h3L13 6v12l-4.500-3.600h-3z',
    loud: 'M3 9.600h3L10.500 6v12L6 14.400H3z',
    waves: 'M14 9.200a4 4 0 0 1 0 5.600M16.800 6.600a7.700 7.700 0 0 1 0 10.800',
    lyrics: 'M5.500 4.500h13a2.500 2.500 0 0 1 2.500 2.500v7.500a2.500 2.500 0 0 1-2.500 2.500H12l-4.500 3.500V17h-2A2.500 2.500 0 0 1 3 14.500V7a2.500 2.500 0 0 1 2.500-2.500zM7.500 9h9M7.500 12.700h5.500',
    queue: 'M8.500 6.500H20M8.500 12H20M8.500 17.500H20M4 6.500h.01M4 12h.01M4 17.500h.01',
    repeat: 'M17 3l3.500 3.500L17 10M20 6.500H8A4.500 4.500 0 0 0 3.500 11M7 21l-3.500-3.500L7 14M4 17.500h12a4.500 4.500 0 0 0 4.500-4.500',
    effects: 'M4 10.500v3M8 7.500v9M12 4v16M16 8.500v7M20 10.500v3',
    look: 'M5.500 4.500h13a1.500 1.500 0 0 1 1.500 1.500v12a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18V6a1.500 1.500 0 0 1 1.500-1.500zM12.500 4.500v15',
    roman: 'M4 18.500 8.800 6h.4L14 18.500M5.700 14.200h6.600M20 11.500v7M20 15a2.700 3.300 0 1 1-5.400 0A2.700 3.300 0 0 1 20 15z',
    cinema: 'M4 6.500h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM9 14.700h6',
    mini: 'M10.500 18.500H5A1.500 1.500 0 0 1 3.500 17V7A1.500 1.500 0 0 1 5 5.500h14A1.500 1.500 0 0 1 20.500 7v4M14.500 14h5a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1z',
    close: 'M6 6l12 12M18 6 6 18',
    note: 'M9 17.500V6l10-2v11.500M9 17.500a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 15.500a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z'
  };

  const clock = (s) => {
    s = Math.max(0, Math.floor(s || 0));
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
  };

  root.GocNhac = Object.assign(root.GocNhac || {}, { el, icon, I, clock });
})(self);
