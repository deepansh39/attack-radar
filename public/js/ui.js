// DOM + formatting helpers. textContent is preferred everywhere;
// escapeHtml is the safety net for the few places that build HTML strings.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  if (attrs) {
    if (attrs.class) node.className = attrs.class;
    if (attrs.dataset) Object.assign(node.dataset, attrs.dataset);
    if (attrs.html !== undefined) node.innerHTML = attrs.html; // only with escaped values
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class' || k === 'dataset' || k === 'html') continue;
      node.setAttribute(k, String(v));
    }
  }
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

export function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function fmtPct(n, digits = 1) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return `${Number(n).toFixed(digits)}%`;
}

export function fmtSignedPct(n, digits = 1) {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  const sign = n >= 0 ? '+' : '';
  return `${sign}${n.toFixed(digits)}%`;
}

export function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function fmtTimeAgo(iso) {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '—';
  const mins = Math.round((Date.now() - t) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  return `${hrs} h ago`;
}

export function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

let toastTimer;
export function toast(msg) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
}

export function showOverlay(sel) { const o = $(sel); if (o) o.hidden = false; }
export function hideOverlay(sel) { const o = $(sel); if (o) o.hidden = true; }

// Trap focus simply inside an overlay while it is open.
export function focusFirst(sel) {
  const o = $(sel);
  if (!o) return;
  const target = o.querySelector('button, [href], input, [tabindex]:not([tabindex="-1"])');
  if (target) target.focus();
}
