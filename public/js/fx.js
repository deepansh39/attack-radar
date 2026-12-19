// Visual effects layer. Isolated from app logic: nothing here can break the dashboard.
// CSP-safe: no inline styles or scripts. Effects can be switched off (button, or reduced motion).
const root = document.documentElement;
const KEY = 'attack-radar:fx';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let on = !reduced;
try { const s = localStorage.getItem(KEY); if (s) on = s === 'on'; } catch { /* storage blocked */ }
const apply = () => root.setAttribute('data-fx', on ? 'on' : 'off');
apply();

function addToggle() {
  const host = document.querySelector('.topbar-actions');
  if (!host) return;
  const b = document.createElement('button');
  b.type = 'button';
  b.id = 'fx-toggle';
  b.className = 'icon-btn';
  b.title = 'Turn visual effects on or off';
  const label = () => { b.textContent = on ? 'Effects: on' : 'Effects: off'; b.setAttribute('aria-pressed', String(on)); };
  label();
  b.addEventListener('click', () => {
    on = !on; apply(); label();
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* storage blocked */ }
  });
  host.prepend(b);
}

// Figures "decode" into place when a refresh changes them (monospace, so no layout jitter).
const GLYPHS = '01<>/|=+*#%&$';
function decode(el, finalText) {
  const start = performance.now();
  const dur = 600;
  el.dataset.fxBusy = '1';
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    const keep = Math.floor(t * finalText.length);
    el.textContent = finalText.slice(0, keep) +
      Array.from(finalText.slice(keep), (c) => (c === ' ' ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('');
    if (t < 1) { requestAnimationFrame(tick); return; }
    el.textContent = finalText;
    setTimeout(() => { delete el.dataset.fxBusy; }, 0); // after the observer's microtask, avoids a loop
  };
  requestAnimationFrame(tick);
}

function watchKpis() {
  const kpis = document.getElementById('kpis');
  if (!kpis) return;
  new MutationObserver((muts) => {
    for (const m of muts) {
      const node = m.target.nodeType === 3 ? m.target.parentElement : m.target;
      const v = node && node.closest ? node.closest('.kpi-value') : null;
      if (!v || v.dataset.fxBusy) continue;
      const txt = v.textContent;
      if (!txt || txt === '—' || v.dataset.fxLast === txt) continue;
      v.dataset.fxLast = txt;
      if (on) decode(v, txt);
    }
  }).observe(kpis, { childList: true, characterData: true, subtree: true });
}

try { addToggle(); watchKpis(); } catch { /* effects are optional */ }