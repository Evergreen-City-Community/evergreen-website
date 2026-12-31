/* The Scripture Collection / 2027 — one drawing system for the preview and every download.
   Card.draw(verse, template, variant, format) returns a canvas at full export size. */
(() => {
  const SIZE = { card: [1080, 1512], post: [1080, 1350], wall: [1080, 1920] };
  const ANTON = 'Anton', SANS = 'Manrope';
  const C = { ivory: '#F0EFE9', stone: '#D0D0C8', olive: '#858778', taupe: '#8B8173', char: '#222321', teal: '#075B5D', blue: '#BCCBD0', coral: '#DF735E', clay: '#B88A77', burg: '#602D3A' };
  const BASE = '/2027/';
  const VARIANTS = { editorial: 4, statement: 4, mono: 3, cinematic: 5, numerical: 4, colour: 4, material: 4, abstract: 4 };
  const PHOTOS = ['clouds', 'ridges', 'sea', 'night', 'storm'];

  /* ---------- assets ---------- */
  let fontsP;
  const fonts = () => fontsP || (fontsP = Promise.all(
    [[ANTON, 'anton', '400'], [SANS, 'manrope', '200 800']].map(([f, u, w]) =>
      new FontFace(f, `url(${BASE}fonts/${u}.woff2)`, { weight: w }).load().then(x => document.fonts.add(x))))
    .catch(e => { fontsP = null; throw e; }));
  const imgs = {};
  const image = n => imgs[n] || (imgs[n] = new Promise((ok, no) => {
    const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete imgs[n]; no(new Error('image ' + n)); }; i.src = `${BASE}img/${n}.jpg`;
  }));

  /* ---------- texture ---------- */
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const tiles = {};
  function tile(kind) {
    if (tiles[kind]) return tiles[kind];
    const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
    const x = c.getContext('2d'), d = x.createImageData(n, n), r = rng(kind.length * 97);
    const run = () => { // threads: noise that is long in one direction
      const a = new Float32Array(n * n);
      for (let i = 0; i < n; i++) { let v = r() - .5; const b = (r() - .5) * .9; for (let j = 0; j < n; j++) { if (r() < .035) v = r() - .5; a[i * n + j] = v + b; } }
      return a;
    };
    const h = kind === 'linen' ? run() : 0, v = kind === 'linen' ? run() : 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      let g = r() - .5;
      if (kind === 'linen') g = (h[(i >> 1) * n + j] * (i & 2 ? 1 : .35) + v[(j >> 1) * n + i] * (j & 2 ? 1 : .35)) * .62 + g * .3 + ((i & 3) === 0 ? -.13 : 0) + ((j & 3) === 0 ? -.13 : 0);
      const k = (i * n + j) * 4, p = g > 0 ? 255 : 0;
      d.data[k] = d.data[k + 1] = d.data[k + 2] = p; d.data[k + 3] = Math.min(255, Math.abs(g) * 255);
    }
    x.putImageData(d, 0, 0); return tiles[kind] = c;
  }
  function texture(x, W, H, kind, a) { x.save(); x.globalAlpha = a; x.fillStyle = x.createPattern(tile(kind), 'repeat'); x.fillRect(0, 0, W, H); x.restore(); }

  /* ---------- type ---------- */
  const setFont = (x, f, s, w) => { x.font = `${w || 400} ${s}px ${f}`; };
  const LS = 'letterSpacing' in CanvasRenderingContext2D.prototype; // older Safari cannot track canvas text
  if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
  const track = (x, em, s) => { if ('letterSpacing' in x) x.letterSpacing = (em * s).toFixed(2) + 'px'; };
  // Balanced wrap: fewest lines that fit, then the most even set of breaks. No orphans.
  function wrap(x, text, maxW, lines) {
    const w = text.split(' '), n = w.length, sp = x.measureText(' ').width, ws = w.map(t => x.measureText(t).width);
    if (Math.max(...ws) > maxW) return null;
    const cost = Array(n + 1).fill(Infinity), cnt = Array(n + 1).fill(Infinity), prev = Array(n + 1).fill(0);
    let g = 1, a = 0; for (const q of ws) { if (a && a + sp + q > maxW) { g++; a = q; } else a += (a ? sp : 0) + q; }
    const L = Math.max(g, lines || 0);
    const best = Array.from({ length: L + 1 }, () => Array(n + 1).fill(Infinity)), from = Array.from({ length: L + 1 }, () => Array(n + 1).fill(0));
    best[0][0] = 0;
    const target = Math.min(maxW, (ws.reduce((p, c) => p + c, 0) + sp * (n - L)) / L * 1.04);
    for (let l = 1; l <= L; l++) for (let j = 1; j <= n; j++) {
      let s = -sp;
      for (let i = j - 1; i >= 0; i--) {
        s += ws[i] + sp; if (s > maxW) break;
        let c = ((target - s) / maxW) ** 2;
        if (j === n && j - i === 1 && n > 3) c += .25;                 // single last word
        if (j < n && /^(a|an|the|of|to|and|in|I|my|is|for|O|his|your|but)$/i.test(w[j - 1])) c += .012; // weak line endings
        if (j < n && /[.;:!?,”]$/.test(w[j - 1])) c -= .01;            // breathe at punctuation
        if (best[l - 1][i] + c < best[l][j]) { best[l][j] = best[l - 1][i] + c; from[l][j] = i; }
      }
    }
    if (best[L][n] === Infinity) return null;
    const out = []; for (let l = L, j = n; l > 0; l--) { out.unshift(w.slice(from[l][j], j).join(' ')); j = from[l][j]; }
    return out;
  }
  // Largest size that fits the box.
  function fit(x, text, o) {
    let lo = o.min, hi = o.max, r = null;
    const at = s => { setFont(x, o.font, s, o.weight); track(x, o.track || 0, s); const l = wrap(x, text, o.w); return l && l.length * s * o.lead <= o.h ? { s, l } : null; };
    while (hi - lo > .5) { const m = (lo + hi) / 2, q = at(m); if (q) { r = q; lo = m; } else hi = m; }
    r = r || at(o.min); if (!r) { window.__nofit = (window.__nofit || 0) + 1; console.warn('No fit', text.slice(0, 30), o); setFont(x, o.font, o.min, o.weight); r = { s: o.min, l: wrap(x, text, o.w) || [text], over: true }; }
    r.h = r.l.length * r.s * o.lead; r.lead = o.lead; return r;
  }
  // Draws a fitted block; y is the top of the capitals of line one.
  function block(x, r, o, px, y, col, align) {
    setFont(x, o.font, r.s, o.weight); track(x, o.track || 0, r.s); x.fillStyle = col; x.textBaseline = 'alphabetic';
    const cap = r.s * (o.font === ANTON ? .86 : .72);
    r.l.forEach((t, i) => {
      let X = px; const hang = align !== 'center' && /^[“‘]/.test(t) ? x.measureText(t[0]).width : 0; // hang opening quotes
      x.textAlign = align || 'left'; x.fillText(t, X - hang, y + cap + i * r.s * r.lead);
    });
    x.textAlign = 'left'; return y + cap + (r.l.length - 1) * r.s * r.lead;
  }
  const blockH = (r, o) => r.s * (o.font === ANTON ? .86 : .72) + (r.l.length - 1) * r.s * r.lead;
  function line(x, t, px, y, s, o) { // one line of small or display type, y = baseline
    setFont(x, o.font || SANS, s, o.weight || 600); track(x, o.track || 0, s); x.fillStyle = o.col; x.globalAlpha = o.a || 1; x.textBaseline = 'alphabetic';
    const ls = (o.track || 0) * s; x.textAlign = o.align || 'left';
    if (!LS && ls > 0) { // set wide-tracked labels letter by letter
      const ws = [...t].map(c => x.measureText(c).width + ls), sum = ws.reduce((p, q) => p + q, 0) - ls; x.textAlign = 'left';
      let X = px - (o.align === 'right' ? sum : o.align === 'center' ? sum / 2 : 0); [...t].forEach((c, i) => { x.fillText(c, X, y); X += ws[i]; }); x.globalAlpha = 1; return sum;
    }
    x.fillText(t, px + (o.align === 'right' ? ls : o.align === 'center' ? ls / 2 : 0), y);
    const w = x.measureText(t).width; x.textAlign = 'left'; x.globalAlpha = 1; return w;
  }
  function fitLine(x, t, w, max, f, wt, tr) { setFont(x, f, 100, wt); track(x, tr || 0, 100); return Math.min(max, 100 * w / x.measureText(t).width); }

  /* ---------- frame ----------
     A phone crops the sides of a 9:16 picture and covers its top with the clock,
     so the wallpaper keeps everything essential inside a tighter box. */
  function frame(fmt) {
    const [W, H] = SIZE[fmt];
    if (fmt === 'wall') return { W, H, x: 162, y: 600, w: 756, h: 1010, r: 918, b: 1610, wall: true };
    const m = 92; return { W, H, x: m, y: m, w: W - 2 * m, h: H - 2 * m, r: W - m, b: H - m };
  }
  const META = 23;
  const small = (col, align, a) => ({ font: SANS, weight: 700, track: .13, col, align, a });
  // The church logo, from /images/logo.svg, drawn in the card's own ink. h is its height, y its top.
  const LOGO = new Path2D('M 39.999 3.295 L 39.999 5.296 C 39.286 5.803 38.4 5.789 37.386 5.497 C 29.134 1.196 19.077 3.087 13.076 10.069 C 7.053 16.836 6.453 26.716 11.509 34.438 C 16.369 41.71 25.971 45.252 34.516 42.218 C 35.595 41.862 36.448 42.357 36.746 43.195 C 37.04 43.974 36.64 44.651 35.902 45.247 C 22.553 49.987 8.292 41.799 5.324 28.192 C 2.315 14.441 12.208 1.003 26.366 0.012 C 31.409 -0.095 36.132 0.475 40 3.295 Z M 29.219 51.308 L 23.63 51.308 C 10.874 48.754 0.969 38.686 0.035 25.341 C -0.172 19.966 0.489 14.968 3.152 10.387 C 3.754 9.549 4.822 9.481 5.651 9.888 C 6.439 10.303 6.697 11.246 6.229 12.343 C 2.423 19.972 2.712 29.116 7.515 36.553 C 11.6 42.969 18.977 47.554 27.241 47.757 C 28.379 47.436 29.201 48.047 29.821 48.911 C 30.341 49.623 29.608 50.505 29.219 51.308 Z M 13.353 17.638 C 12.265 19.525 12.199 21.578 11.994 23.646 C 11.849 24.406 11.242 24.876 10.654 24.914 C 9.887 24.862 9.374 24.196 9.182 23.286 C 9.226 16.837 12.653 10.878 17.588 7.637 C 23.409 3.773 30.399 3.43 36.456 6.377 C 37.623 7.077 37.933 8.193 37.254 9.331 C 32.49 17.706 22.64 21.303 13.356 17.638 Z M 34.332 8.648 C 27.392 5.589 18.828 7.988 14.518 14.98 C 21.887 17.918 30.042 15.246 34.332 8.648 Z');
  function logo(x, px, y, h, col, a) { x.save(); x.shadowColor = 'transparent'; x.translate(px, y); x.scale(h / 51.308, h / 51.308); x.globalAlpha = a || 1; x.fillStyle = col; x.fill(LOGO); x.restore(); return h * 40 / 51.308; }
  // Foot line shared by all pieces: church, theme, year.
  function foot(x, F, col, a, mid) {
    const y = F.b;
    if (F.wall && mid) { line(x, 'EVERGREEN CITY COMMUNITY', F.W / 2, y, 20, small(col, 'center', a)); line(x, 'A YEAR OF FORMATION  2027', F.W / 2, y + 32, 20, small(col, 'center', a)); logo(x, F.W / 2 - 23, y + 58, 60, col, .95); return; }
    const lh = F.wall ? 56 : 42, off = logo(x, F.x, F.wall ? y - 20 : y - 29, lh, col, .95) + 14;
    line(x, 'EVERGREEN CITY COMMUNITY', F.x + off, y, 20, small(col, 'left', a));
    F.wall ? line(x, 'A YEAR OF FORMATION  2027', F.x + off, y + 32, 20, small(col, 'left', a)) : line(x, 'A YEAR OF FORMATION  2027', F.r, y, 20, small(col, 'right', a));
  }
  const split = ref => { const m = ref.match(/^(.*) (\d+):([\d-]+)$/); return { book: m[1], ch: m[2], v: m[3].replace('-', '–'), num: m[2] + ':' + m[3].replace('-', '–'), full: ref.replace(/(\d)-(\d)/, '$1–$2') }; };
  const caps = v => v.text.length <= 165;
  const say = v => caps(v) ? v.text.toUpperCase() : v.text;
  const sans = (v, w, h, max) => ({ font: SANS, weight: caps(v) ? 600 : 500, w, h, max: max * (caps(v) ? (v.text.length < 60 ? 1.42 : v.text.length < 90 ? 1.16 : 1) : .88), min: 26, lead: caps(v) ? 1.16 : 1.34, track: caps(v) ? -.022 : -.018 });

  /* ---------- the eight designs ---------- */
  const T = {};

  // 01 Editorial: a plain field, book and number at the head, the verse set wide.
  T.editorial = (x, v, k, F, R) => {
    const [bg, ink] = [[C.ivory, C.char], [C.blue, '#1C2A2E'], [C.stone, '#2B2C28'], ['#D9CEC2', '#3B2A24']][k];
    x.fillStyle = bg; x.fillRect(0, 0, F.W, F.H); texture(x, F.W, F.H, 'paper', .16);
    const t = F.y + 20; line(x, R.book.toUpperCase(), F.x, t, 27, small(ink)); line(x, R.num, F.r, t, 27, small(ink, 'right'));
    const top = t + (F.wall ? 90 : 150), o = sans(v, F.w, F.b - 190 - top, F.wall ? 72 : 88), r = fit(x, say(v), o);
    block(x, r, o, F.x, top, ink);
    line(x, v.theme.toUpperCase(), F.x, F.b - 74, META, small(ink)); foot(x, F, ink, .76);
  };

  // 02 Statement: every line set to the full measure.
  T.statement = (x, v, k, F, R) => {
    const [bg, ink, hi] = [[C.coral, '#2A1310', '#FBEDE3'], [C.teal, '#E9E4D4', '#F2B8A2'], [C.burg, '#F0DCD2', '#E58F78'], ['#D8C9A3', '#26241C', '#7A3527']][k];
    x.fillStyle = bg; x.fillRect(0, 0, F.W, F.H); texture(x, F.W, F.H, 'paper', .2);
    const words = v.text.toUpperCase().split(' '), top = F.y, H = F.b - 150 - top, gap = 20; let best = null;
    setFont(x, ANTON, 100); track(x, 0, 100); const total = x.measureText(words.join(' ')).width;
    for (let n = 1; n <= Math.min(words.length, 14); n++) {
      const l = wrap(x, words.join(' '), total / n * 1.45 + 1, n); if (!l) continue;
      const s = l.map(t => Math.min(330, 100 * F.w / x.measureText(t).width)); setFont(x, ANTON, 100);
      const h = s.reduce((p, q) => p + q * .87, 0) + gap * (l.length - 1), z = Math.min(1, H / h);
      const ratio = Math.max(...s) / Math.min(...s), score = z * F.w * Math.min(h * z, H) / (1 + Math.max(0, ratio - 2) * .5);
      if (!best || score > best.score) best = { l, s, z, h, score };
    }
    let y = top + Math.max(0, F.wall ? 0 : 0);
    best.l.forEach((t, i) => { const s = best.s[i] * best.z; y += s * .87; line(x, t, F.x - s * .02, y, s, { font: ANTON, weight: 400, col: ink }); y += gap * best.z; });
    line(x, R.full.toUpperCase(), F.x, F.b - 66, 44, { font: ANTON, weight: 400, col: hi, track: .01 }); foot(x, F, ink, .75);
  };

  // 03 Monochrome: the reference stands up the edge like a spine.
  T.mono = (x, v, k, F, R) => {
    const [bg, ink, sp] = [['#161615', '#EDEBE4', '#EDEBE4'], ['#E9E7E0', '#1A1A19', '#1A1A19'], ['#3A3B39', '#E6E4DC', '#A9AAA3']][k];
    x.fillStyle = bg; x.fillRect(0, 0, F.W, F.H); texture(x, F.W, F.H, 'linen', k === 1 ? .16 : .13);
    const H = F.b - 74 - F.y, ref = R.full.toUpperCase(), s = fitLine(x, ref, H, F.wall ? 178 : 236, ANTON), cw = s * .865;
    x.save(); x.translate(F.r - cw, F.y); x.rotate(Math.PI / 2); line(x, ref, -s * .03, 0, s, { font: ANTON, weight: 400, col: sp }); x.restore();
    const w = F.w - cw - (F.wall ? 46 : 70), o = sans(v, w, H - 120, F.wall ? 58 : 70), r = fit(x, say(v), o);
    line(x, v.theme.toUpperCase(), F.x, F.y + 17, META, small(ink));
    block(x, r, o, F.x, F.b - 82 - blockH(r, o), ink); foot(x, F, ink, .76);
  };

  // 04 Cinematic: one quiet image, the verse centred in its open air.
  T.cinematic = (x, v, k, F, R, im) => {
    const s = Math.max(F.W / im.width, F.H / im.height) * 1.001; x.drawImage(im, (F.W - im.width * s) / 2, (F.H - im.height * s) / 2, im.width * s, im.height * s);
    const dark = k === 0, ink = dark ? '#1D1F20' : '#F7F3EA';
    const g = x.createLinearGradient(0, 0, 0, F.H), a = dark ? '236,236,232' : ['', '4,25,29', '30,14,22', '6,9,12', '5,14,17'][k], m = dark ? .5 : [0, .62, .56, .42, .5][k];
    g.addColorStop(0, `rgba(${a},${m * .6})`); g.addColorStop(.5, `rgba(${a},${m})`); g.addColorStop(1, `rgba(${a},${m * 1.15})`); x.fillStyle = g; x.fillRect(0, 0, F.W, F.H);
    texture(x, F.W, F.H, 'paper', .1);
    const o = sans(v, F.w - (F.wall ? 0 : 60), F.h - 330, F.wall ? 62 : 72), r = fit(x, say(v), o), h = blockH(r, o), mid = F.W / 2;
    const y = F.wall ? F.y + 90 + (F.h - 330 - h) * .3 : F.y + 100 + (F.h - 290 - h) * .44;
    line(x, R.full.toUpperCase(), mid, y - 62, 29, small(ink, 'center')); block(x, r, o, mid, y, ink, 'center');
    line(x, v.theme.toUpperCase(), mid, F.b - 74, META, small(ink, 'center')); foot(x, F, ink, .8, true);
  };

  // 05 Numerical: chapter and verse as architecture.
  T.numerical = (x, v, k, F, R) => {
    const [bg, num, pan, ink, hi] = [['#DAD9D2', '#9DB4AE', '#06403F', '#EFEDE4', '#EFEDE4'], ['#E4D8CC', '#D3A794', C.burg, '#F3E6DC', '#F0B49F'], ['#C9D3D5', '#93A9B0', '#1E2D33', '#E9EEEE', '#E9EEEE'], ['#5E6155', '#7B7E6F', '#E9E6DA', '#2A2B25', '#2A2B25']][k];
    x.fillStyle = bg; x.fillRect(0, 0, F.W, F.H); texture(x, F.W, F.H, 'paper', .2);
    const pw = F.wall ? 700 : 800, px = F.r - pw, pad = F.wall ? 50 : 62, pb = F.b - 74;
    const o = { font: SANS, weight: 600, w: pw - pad * 2, h: F.wall ? 560 : F.H * .43, max: (F.wall ? 48 : 54) * (v.text.length < 90 ? 1.18 : 1), min: 27, lead: 1.32, track: -.018 }, r = fit(x, v.text, o), bh = blockH(r, o);
    const rs = fitLine(x, R.full, pw - pad * 2, F.wall ? 82 : 98, ANTON), ph = pad + rs * .86 + 54 + bh + 92 + pad, py = pb - ph;
    // numerals: chapter over the top edge of the panel, bleeding left
    const nTop = F.wall ? 520 : F.y - 20, nh = Math.max(py - nTop + 150, 380); let ns = nh / .86; const n = R.ch; const nw = (F.wall ? 900 : 1040); ns = Math.min(ns, fitLine(x, n, nw, 1400, ANTON));
    line(x, n, F.wall ? 128 : 40, py + 150, ns, { font: ANTON, weight: 400, col: num });
    if (!F.wall || ns > 0) { const vs = R.v; setFont(x, ANTON, ns); track(x, 0, ns); const cw = x.measureText(n).width, left = (F.wall ? 128 : 40) + cw + 36, s2 = fitLine(x, vs, F.r - left, 250, ANTON); if (F.r - left > 110) line(x, vs, F.r, py - 40, s2, { font: ANTON, weight: 400, col: num, align: 'right' }); }
    x.save(); x.shadowColor = 'rgba(20,20,18,.28)'; x.shadowBlur = 60; x.shadowOffsetY = 26; x.fillStyle = pan; x.beginPath(); x.roundRect(px, py, pw, ph, 34); x.fill(); x.restore();
    x.save(); x.beginPath(); x.roundRect(px, py, pw, ph, 34); x.clip(); texture(x, F.W, F.H, 'paper', .16); x.restore();
    line(x, R.full, px + pad, py + pad + rs * .86, rs, { font: ANTON, weight: 400, col: hi });
    block(x, r, o, px + pad, py + pad + rs * .86 + 54, ink);
    const ly = py + ph - pad; const lw = line(x, v.theme, px + pad, ly, 24, { font: SANS, weight: 600, col: ink }); x.fillStyle = ink; x.globalAlpha = .45; x.fillRect(px + pad + lw + 24, ly - 9, pw - pad * 2 - lw - 24, 2); x.globalAlpha = 1;
    foot(x, F, k === 3 ? '#E9E6DA' : pan, .8);
  };

  // 06 Colour study: flat fields that divide the sheet.
  T.colour = (x, v, k, F, R) => {
    const P = [[C.coral, C.ivory, C.teal, '#17302F'], [C.teal, C.blue, C.coral, '#0E2A2C'], [C.clay, '#EFE3D6', C.burg, '#3E1D26'], ['#6F8C94', '#E7E6DF', '#D9A441', '#1E2B30']][k];
    const cut = F.wall ? 930 : Math.round(F.H * .36), side = F.wall ? 0 : 0; x.fillStyle = P[1]; x.fillRect(0, 0, F.W, F.H); x.fillStyle = P[0]; x.fillRect(0, 0, F.W, cut);
    const bx = F.W * .64; x.fillStyle = P[2]; x.fillRect(bx, F.wall ? 0 : 0, F.W - bx, F.wall ? 560 : cut * .5);
    x.beginPath(); const rr = (F.W - bx) / 2; x.fillStyle = P[1]; if (F.wall) { x.arc(bx, 560, F.W - bx, Math.PI, Math.PI * 1.5); x.lineTo(bx, 560); } else { x.arc(F.W, cut * .5, cut * .5, Math.PI / 2, Math.PI); x.lineTo(F.W, cut * .5); } x.fill();
    texture(x, F.W, F.H, 'paper', .22);
    const s = fitLine(x, R.num, F.wall ? 520 : 560, F.wall ? 250 : 270, ANTON), base = cut - 44, on = k === 0 ? '#2A1310' : '#F6F0E4';
    line(x, R.num, F.x - s * .03, base, s, { font: ANTON, weight: 400, col: on }); line(x, R.book.toUpperCase(), F.x, base - s * .86 - 30, 30, small(on));
    const top = cut + (F.wall ? 62 : 84), o = sans(v, F.w, F.b - 150 - top, F.wall ? 58 : 74), r = fit(x, say(v), o); block(x, r, o, F.x, top, P[3]);
    line(x, v.theme.toUpperCase(), F.x, F.b - 62, META, small(P[3])); foot(x, F, P[3], .78);
  };

  // 07 Material: pressed into linen.
  T.material = (x, v, k, F, R) => {
    const [bg, ink] = [['#C6C6BF', '#54483A'], ['#7F7667', '#EFEBE1'], ['#5E6156', '#DDDACB'], ['#E6E1D6', '#7A4A3A']][k];
    x.fillStyle = bg; x.fillRect(0, 0, F.W, F.H); texture(x, F.W, F.H, 'linen', .23);
    const g = x.createLinearGradient(0, 0, F.W, F.H); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(0,0,0,.10)'); x.fillStyle = g; x.fillRect(0, 0, F.W, F.H);
    const mid = F.W / 2; x.shadowColor = k === 1 || k === 2 ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.55)'; x.shadowOffsetY = 2; x.shadowBlur = 1;
    const o = { ...sans(v, F.w - (F.wall ? 40 : 190), F.h - 480, F.wall ? 50 : 50), lead: 1.3, track: .005 }; const r = fit(x, say(v), o), h = blockH(r, o), y = F.y + (F.wall ? 40 : 90) + (F.h - 480 - h) * (F.wall ? .3 : .42);
    block(x, r, o, mid, y, ink, 'center');
    const s = fitLine(x, R.full.toUpperCase(), F.w, F.wall ? 100 : 122, SANS, 600, -.03); line(x, R.full.toUpperCase(), mid, F.b - 190, s, { font: SANS, weight: 600, track: -.03, col: ink, align: 'center' });
    line(x, v.theme.toUpperCase(), mid, F.b - 100, META, small(ink, 'center')); foot(x, F, ink, .8, true); x.shadowColor = 'transparent';
  };

  // 08 Abstract: forms that open, rise and settle.
  T.abstract = (x, v, k, F, R) => {
    const [bg, a, b, ink] = [['#E8E4DA', C.teal, C.coral, '#1D2B2B'], ['#2A3532', '#C9B48E', '#8FA39B', '#EFEADD'], ['#D9B9A8', C.burg, '#F2E4D6', '#3A1822'], [C.blue, '#1F3F46', '#F0EFE9', '#16292E']][k];
    x.fillStyle = bg; x.fillRect(0, 0, F.W, F.H);
    const top = F.wall ? 470 : 0, h = F.wall ? 560 : F.H * .47, W = F.W;
    if (k === 0) { // arches, each growing out of the last
      const cx = W / 2; for (let i = 0; i < 6; i++) { const r = W * .40 - i * W * .064, rise = h * .96 - W * .40 - i * h * .03; x.fillStyle = i % 2 ? bg : a; x.beginPath(); x.arc(cx, top + h - rise, r, Math.PI, 0); x.lineTo(cx + r, top + h); x.lineTo(cx - r, top + h); x.fill(); }
    } else if (k === 1) { formation(x, W / 2, top + h * .54, h * .8, a, F.wall ? 7 : 8); }
    else if (k === 2) { // rising discs
      let X = F.wall ? 162 : 92; for (let i = 0; i < 4; i++) { const r = (F.wall ? 34 : 38) * 1.62 ** i; X += r; x.fillStyle = i === 2 ? b : a; x.beginPath(); x.arc(X, top + h - r, r, 0, 7); x.fill(); X += r + 14; }
    } else { // furrows
      x.save(); x.beginPath(); x.rect(0, top, W, h); x.clip(); x.lineWidth = 9; x.strokeStyle = a;
      for (let i = 0; i < 17; i++) { x.beginPath(); for (let X = 0; X <= W; X += 12) { const q = Math.exp(-(((X - W * .62) / 210) ** 2)), Y = top + h - 12 - i * h * .058 - q * h * .3 * Math.sin(Math.min(1, i / 9) * Math.PI / 2) * (1 - i / 22); X ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke(); }
      x.restore(); x.fillStyle = b; x.beginPath(); x.arc(W * .24, top + h * .2, 62, 0, 7); x.fill();
    }
    texture(x, F.W, F.H, 'paper', .2);
    const y = top + h + (F.wall ? 56 : 74), o = sans(v, F.w, F.b - 172 - y, F.wall ? 54 : 68), r = fit(x, say(v), o);
    x.fillStyle = ink; block(x, r, o, F.x, y, ink);
    line(x, R.full.toUpperCase(), F.x, F.b - 72, 27, small(ink)); line(x, v.theme.toUpperCase(), F.r, F.b - 72, META, small(ink, 'right', .8)); foot(x, F, ink, .76);
  };

  /* The mark: a plain square, turned and worked inward until it becomes a circle. */
  function formation(x, cx, cy, size, col, lw, n = 7) {
    x.save(); x.translate(cx, cy); x.strokeStyle = col; x.lineWidth = lw; x.lineJoin = 'round';
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), R = size / 2 * (1 - t * .8), p = 2 + 10 * (1 - t) ** 2.4, rot = t * Math.PI / 4; x.beginPath();
      for (let j = 0; j <= 180; j++) { const a = j / 180 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = R * .86 / Math.pow(Math.abs(c) ** p + Math.abs(s) ** p, 1 / p), A = a + rot; j ? x.lineTo(q * Math.cos(A), q * Math.sin(A)) : x.moveTo(q * Math.cos(A), q * Math.sin(A)); }
      x.closePath(); x.stroke();
    }
    x.restore();
  }

  function canvas(W, H) { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }
  function back(k = 0) {
    const [W, H] = SIZE.card, c = canvas(W, H), x = c.getContext('2d'), [bg, ink] = [['#81786A', '#F1EDE3'], ['#2A2B28', '#E4E0D4'], ['#C9C9C1', '#5F5546']][k];
    x.fillStyle = bg; x.fillRect(0, 0, W, H); texture(x, W, H, 'linen', .24);
    const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(0,0,0,.14)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    formation(x, W / 2, H * .505, 800, ink, 17);
    logo(x, W / 2 - 39, 84, 100, ink); line(x, 'EVERGREEN CITY COMMUNITY', W / 2, 236, 27, small(ink, 'center'));
    line(x, 'THE SCRIPTURE COLLECTION', 92, H - 128, 27, small(ink)); line(x, 'A YEAR OF FORMATION', 92, H - 86, 27, small(ink, 'left', .75));
    line(x, '2027', W - 92, H - 86, 92, { font: ANTON, weight: 400, col: ink, align: 'right' }); return c;
  }
  async function draw(v, tpl, k, fmt) {
    await fonts(); const im = tpl === 'cinematic' ? await image(PHOTOS[k]) : null;
    const F = frame(fmt), c = canvas(F.W, F.H), x = c.getContext('2d'); T[tpl](x, v, k, F, split(v.ref), im); return c;
  }
  window.Card = { draw, back, fonts, image, formation, VARIANTS, SIZE, C, split };
})();
