/* Home page: decides between the 3D film and the stills, and runs the words, the clocks and the file drawer. */
const q = new URLSearchParams(location.search), $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches; let pref = null; try { pref = localStorage.getItem('assetra-motion'); } catch {}
const motion = q.has('motion') || (!q.has('still') && (!still || pref === 'on'));
const jr = $('#journey'), dw = $('#services');

/* ---- journey */
const gl2 = () => { try { const c = document.createElement('canvas'); return !!c.getContext('webgl2', { failIfMajorPerformanceCaveat: true }) || (q.has('motion') && !!document.createElement('canvas').getContext('webgl2')); } catch { return false; } };
const fmt = h => { h = ((h % 24) + 24) % 24; let H = Math.floor(h), m = Math.round((h - H) * 60); if (m === 60) { m = 0; H = (H + 1) % 24; } return `${H % 12 || 12}:${String(m).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; };
const seek = p => { const r = jr.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + p * (r.height - $('.jr-stage').clientHeight), behavior: 'smooth' }); };

async function film() {
  jr.classList.add('jr--film');
  try {
    const { start, clockAt } = await import('./journey/journey.js');
    const beats = $$('.jr-beat', jr).map(el => ({ el, a: +el.dataset.in, b: +el.dataset.out })), ny = $$('.jr-ny', jr), amd = $$('.jr-amd', jr), bar = $('.jr-bar i', jr), stops = $$('.jr-bar button', jr).map(el => ({ el, p: +el.dataset.p })); let shown = '';
    const handle = start(jr, {
      onProgress(p) {
        for (const { el, a, b } of beats) { el.classList.toggle('on', p >= a && p < b); el.classList.toggle('gone', p >= b); }
        const h = clockAt(p), t = fmt(h); if (t !== shown) { shown = t; ny.forEach(e => e.textContent = t); amd.forEach(e => e.textContent = fmt(h + 10.5)); }
        const n = stops.length - 1; let k = 0; while (k < n - 1 && p > stops[k + 1].p) k++;
        bar.style.transform = `scaleX(${((k + Math.min(1, (p - stops[k].p) / (stops[k + 1].p - stops[k].p))) / n).toFixed(4)})`;
        let near = 0; stops.forEach((s, i) => { if (p >= s.p - .06) near = i; }); stops.forEach((s, i) => s.el.classList.toggle('on', i === near));
      },
    });
    stops.forEach(s => s.el.addEventListener('click', () => seek(s.p))); $('.jr-go', jr).addEventListener('click', () => seek(.35));
    window.__journey = handle; await handle.ready;
  } catch (e) { console.error(e); if (!jr.classList.contains('jr--ready')) jr.classList.remove('jr--film'); }
}
if (motion && gl2()) film();
else if (gl2()) { const b = $('.jr-play', jr); b.hidden = false; b.addEventListener('click', () => { b.hidden = true; try { localStorage.setItem('assetra-motion', 'on'); } catch {} scrollTo({ top: 0, behavior: 'instant' }); film(); if (innerHeight > 560) drawer(); }); }

/* ---- the file drawer: each folder tips forward as you scroll */
function drawer() {
  const files = $$('.dw-f', dw), list = $('.dw-list', dw), n = files.length, tabs = ['Bookkeeping', 'Cleanup', 'Close', 'Tax prep', 'Payroll, AP, AR', 'CFO support'], cols = ['#ffffff', '#f6d291', '#ffffff', '#f5a623', '#ffffff', '#f6d291'];
  dw.classList.add('dw--film');
  const items = files.map((f, i) => { f.dataset.tab = tabs[i]; f.style.setProperty('--c', cols[i]); f.style.zIndex = n - i; const li = document.createElement('li'); li.textContent = $('h3', f).textContent; list.append(li); return li; });
  let queued = false;
  const place = () => {
    queued = false; const r = dw.getBoundingClientRect(); if (r.bottom < -200 || r.top > innerHeight + 200) return;
    const p = Math.max(0, Math.min(1, -r.top / (r.height - innerHeight))) * (n - 1 + .35), narrow = innerWidth < 900;
    files.forEach((f, i) => { const d = i - p, over = Math.max(0, Math.min(1, -d)), e = over * over * (3 - 2 * over), k = Math.max(0, d);
      f.style.setProperty('--tx', narrow ? `${(i % 3) * 33}%` : `${i * 15.6}%`);
      f.style.transform = `translate3d(0,${(-k * (narrow ? 25 : 23)).toFixed(1)}px,${(-k * 74).toFixed(1)}px) rotateX(${(-e * 112 - 3).toFixed(2)}deg)`; f.style.visibility = over >= 1 ? 'hidden' : 'visible'; });
    const on = Math.min(n - 1, Math.round(p)); items.forEach((li, i) => li.classList.toggle('on', i === on));
  };
  const ask = () => { if (!queued) { queued = true; requestAnimationFrame(place); } };
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); place();
}
if (motion && innerHeight > 560) drawer();
