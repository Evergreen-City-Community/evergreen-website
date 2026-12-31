(() => {
  const YEAR = 2027, KEY = 'ecc-scripture-2027', URL_ = 'https://evergreencitycommunity.com/2027';
  const $ = s => document.querySelector(s), body = document.body, stage = $('.stage'), deck = $('.deck');
  const quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = ms => new Promise(r => setTimeout(r, quick ? Math.min(ms, 30) : ms));
  const rand = n => { try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; } catch { return Math.floor(Math.random() * n); } };
  const byId = id => VERSES.find(v => v.id === id);
  let word = null; // { id, template, variant, year, date }
  const files = {}; // finished PNGs, prepared before they are asked for

  const load = () => { try { const w = JSON.parse(localStorage.getItem(KEY)); return w && w.year === YEAR && byId(w.id) && Card.VARIANTS[w.template] > w.variant ? w : null; } catch { return null; } };
  const save = w => { try { localStorage.setItem(KEY, JSON.stringify(w)); } catch { /* private mode: the card still works for this visit */ } };

  /* ---------- helpers ---------- */
  let tt; function toast(t, ms = 3200) { const e = $('.toast'); e.textContent = t; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), ms); }
  function copyOf(c, w = 760) { const k = document.createElement('canvas'); k.width = w; k.height = w * c.height / c.width; const x = k.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, k.width, k.height); return k; }
  async function paint(w, fmt) { // if a photograph cannot load, fall back to a plain design
    try { return await Card.draw(byId(w.id), w.template, w.variant, fmt); }
    catch (e) { if (w.template !== 'cinematic') throw e; w.template = 'editorial'; w.variant = 0; save(w); return Card.draw(byId(w.id), 'editorial', 0, fmt); }
  }
  const png = c => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('export')), 'image/png'));
  const nameOf = fmt => `${byId(word.id).ref.replace(/[: ]/g, '-')}-2027-${fmt === 'wall' ? 'wallpaper' : 'card'}.png`;
  const make = fmt => files[fmt] || (files[fmt] = paint(word, fmt).then(async c => { const b = await png(c); c.width = 0; return new File([b], nameOf(fmt), { type: 'image/png' }); }).catch(e => { delete files[fmt]; throw e; }));

  /* ---------- choosing ---------- */
  function shell(backCanvas) {
    const b = document.createElement('button'), i = document.createElement('span'); b.className = 'card pick shadow'; i.className = 'inner';
    if (backCanvas) { const k = copyOf(backCanvas, 760); k.className = 'back'; i.append(k); } b.append(i); return b;
  }
  async function choose() {
    await Card.fonts().catch(() => {});
    $('.invite').hidden = true; deck.hidden = false; body.dataset.view = 'deck'; deck.dataset.dealt = 1; scrollTo(0, 0);
    const bk = Card.back(0), P = [[-.44, .13, -14], [-.225, .025, -7], [0, -.01, 0], [.225, .025, 7], [.44, .13, 14]];
    P.forEach(([x, y, r], n) => { const b = shell(bk); b.setAttribute('aria-label', `Card ${n + 1} of 5`); b.style.cssText = `--x:${x};--y:${y};--r:${r}deg;--d:${n * .08}s`; b.onclick = () => pick(b); stage.append(b); });
    $('#deck-title').focus({ preventScroll: true });
  }
  async function pick(b) {
    if (word) return;
    const v = VERSES[rand(VERSES.length)], template = v.templates[rand(v.templates.length)];
    word = { id: v.id, template, variant: rand(Card.VARIANTS[template]), year: YEAR, date: new Date().toISOString() };
    stage.classList.add('chosen'); b.classList.add('on', 'lift'); $('.prompt').style.opacity = 0;
    try {
      const [c] = await Promise.all([paint(word, 'card'), wait(620)]);
      const f = copyOf(c, 1000); f.className = 'front'; b.firstChild.append(f);
      b.classList.replace('lift', 'centre'); await wait(850); b.classList.add('flip'); await wait(1250);
      save(word); reveal(b); $('#word').focus({ preventScroll: true });
    } catch (e) {
      console.error(e); word = null; stage.classList.remove('chosen'); b.classList.remove('on', 'lift', 'centre'); $('.prompt').style.opacity = 1;
      toast('That did not load. Please check your connection and pick again.', 5000);
    }
  }

  /* ---------- the word ---------- */
  function reveal(b) {
    const v = byId(word.id), from = stage.getBoundingClientRect().top; body.dataset.view = 'word';
    const shift = from - stage.getBoundingClientRect().top; // the card glides up to make room for the words
    if (shift && !quick && stage.animate && deck.dataset.dealt) stage.animate([{ transform: `translateY(${shift}px)` }, { transform: 'none' }], { duration: 800, easing: 'cubic-bezier(.22,.8,.24,1)' }); b.setAttribute('aria-label', `Your card: ${v.ref}`); b.tabIndex = -1;
    [...stage.children].forEach(c => c !== b && c.remove()); $('#verse-text').textContent = `${v.text} ${v.ref}`;
    setTimeout(() => make('wall').then(() => make('post')).catch(() => {}), 500);
  }
  async function returning() {
    $('.invite').hidden = true; deck.hidden = false; body.dataset.view = 'word';
    const c = copyOf(await paint(word, 'card'), 1000), b = shell(null); c.className = 'front'; c.style.transform = 'none'; b.firstChild.append(c);
    b.classList.add('on', 'centre'); stage.classList.add('chosen'); stage.append(b); reveal(b);
  }

  /* ---------- saving and sharing ---------- */
  const ua = navigator.userAgent, ios = /iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|; wv\)/.test(ua);
  const canShare = f => { try { return !!(navigator.canShare && navigator.canShare({ files: [f] })); } catch { return false; } };
  function show(f) { const d = $('.sheet'), i = d.querySelector('img'), u = URL.createObjectURL(f); i.src = u; i.alt = byId(word.id).ref; d.addEventListener('close', () => URL.revokeObjectURL(u), { once: true }); d.showModal ? d.showModal() : d.setAttribute('open', ''); }
  $('.sheet button').onclick = () => { const d = $('.sheet'); d.close ? d.close() : d.removeAttribute('open'); };
  async function keep(f) {
    if (ios && canShare(f)) { // the share sheet's "Save Image" is the way into Photos on iPhone
      try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    if (ios || inApp) return show(f);
    const a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
    toast('Saved to your downloads.');
  }
  async function copy(t, msg) {
    try { await navigator.clipboard.writeText(t); } catch {
      const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* handled below */ } a.remove(); if (!ok) return toast('Copying is not available in this browser.');
    } toast(msg);
  }
  const quote = () => { const v = byId(word.id); return `${/^[“‘]/.test(v.text) ? v.text : `“${v.text}”`}\n${v.ref} (WEB)`; };
  const DO = {
    wall: async () => keep(await make('wall')),
    post: async () => keep(await make('post')),
    share: async () => {
      const f = await make('post');
      if (navigator.share) try { await navigator.share(canShare(f) ? { files: [f], text: `${quote()}\n\nPick your card: ${URL_}` } : { text: quote(), url: URL_ }); return; } catch (e) { if (e.name === 'AbortError') return; }
      if (inApp) return show(f);
      await copy(`${quote()}\n\n${URL_}`, 'Scripture and link copied, ready to paste.');
    },
    copy: () => copy(quote(), 'Scripture copied.'),
    link: () => copy(URL_, 'Link copied.')
  };
  document.querySelectorAll('[data-do]').forEach(b => b.onclick = async () => {
    if (!word || b.getAttribute('aria-busy')) return; const slow = setTimeout(() => toast('Preparing your picture…', 9000), 350); b.setAttribute('aria-busy', 'true');
    try { const p = DO[b.dataset.do](); await p; } catch (e) { console.error(e); toast('That did not work. Please try again.'); }
    finally { clearTimeout(slow); b.removeAttribute('aria-busy'); const t = $('.toast'); if (t.textContent.startsWith('Preparing')) t.classList.remove('show'); }
  });

  $('#start').onclick = choose;
  word = load();
  if (word) returning().catch(e => { console.error(e); toast('Your card could not load. Please refresh the page.', 8000); });
  else Card.fonts().catch(() => {});
})();
