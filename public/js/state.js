// Shareable URL state (layer, country, range, direction, compare) + theme.
import { $ } from './ui.js';

const VALID_LAYERS = ['l7', 'l3'];
const VALID_RANGES = ['24h', '3d', '7d'];
const VALID_DIRS = ['target', 'origin'];

export function getState() {
  const p = new URLSearchParams(location.search);
  return {
    layer: VALID_LAYERS.includes(p.get('layer')) ? p.get('layer') : 'l7',
    country: p.get('country') || null,
    range: VALID_RANGES.includes(p.get('range')) ? p.get('range') : '24h',
    direction: VALID_DIRS.includes(p.get('direction')) ? p.get('direction') : 'target',
    compare: p.get('compare') || null
  };
}

export function setState(patch) {
  const next = { ...getState(), ...patch };
  const p = new URLSearchParams();
  p.set('layer', next.layer);
  p.set('range', next.range);
  p.set('direction', next.direction);
  if (next.country) p.set('country', next.country);
  if (next.compare) p.set('compare', next.compare);
  history.replaceState(null, '', `${location.pathname}?${p.toString()}`);
}

export function initTheme() {
  const saved = localStorage.getItem('ar-theme');
  const prefersLight = matchMedia('(prefers-color-scheme: light)').matches;
  const theme = saved || (prefersLight ? 'light' : 'dark');
  applyTheme(theme);
}

export function toggleTheme() {
  const cur = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  applyTheme(cur);
  localStorage.setItem('ar-theme', cur);
  window.dispatchEvent(new CustomEvent('themechange', { detail: cur }));
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const label = $('[data-theme-label]');
  if (label) label.textContent = theme === 'light' ? 'Dark' : 'Light';
}

export function isFirstVisit() { return !localStorage.getItem('ar-seen'); }
export function markSeen() { localStorage.setItem('ar-seen', '1'); }
