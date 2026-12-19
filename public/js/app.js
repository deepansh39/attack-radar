// Attack Radar — app controller. Fetches /api/dashboard and renders everything.
import {
  $, $$, escapeHtml, el, fmtPct, fmtSignedPct, fmtTime, fmtTimeAgo,
  cssVar, toast, showOverlay, hideOverlay
} from './ui.js';
import { getState, setState, initTheme, toggleTheme, isFirstVisit, markSeen } from './state.js';
import { initMap, updateMap, focusCountry, countryName, hasCountry } from './map.js';
import { initCharts, renderTrend, renderHistory, renderSpark, exportChartsPng, updateChartTheme } from './charts.js';

const REFRESH_MS = 5 * 60 * 1000;
const LAYER_LABEL = { l7: 'Web attacks', l3: 'Network DDoS' };
const LAYER_PHRASE = { l7: 'web attacks', l3: 'network DDoS' };

let data = null;
let state = getState();
let firstLoad = true;
let paused = false;
let comparePending = false;
let countdown = REFRESH_MS;
let tickTimer = null;

init();

async function init() {
  initTheme();
  wireEvents();
  applyUrlStateToUi();
  try { await initMap(selectCountry); } catch { /* map will retry on render */ }
  initCharts();
  if (isFirstVisit()) showOverlay('#howto');
  await load();
  startCountdown();
}

function wireEvents() {
  $$('.layer-btn').forEach((b) => b.addEventListener('click', () => setLayer(b.dataset.layer)));
  $$('input[name="direction"]').forEach((r) => r.addEventListener('change', () => setDirection(r.value)));
  $$('.range-btn').forEach((b) => b.addEventListener('click', () => setRange(b.dataset.range)));
  $('#theme-toggle').addEventListener('click', () => { toggleTheme(); });
  window.addEventListener('themechange', () => {
    updateChartTheme();
    if (data) updateMap(currentCountries());
  });
  $('#refresh-btn').addEventListener('click', togglePause);
  $('#country-search').addEventListener('change', onSearch);
  $('#compare-btn').addEventListener('click', startCompare);
  $('#panel-close').addEventListener('click', () => selectCountry(null));
  $('#export-csv').addEventListener('click', exportCsv);
  $('#export-png').addEventListener('click', () => exportChartsPng('attack-radar'));
  $('#howto-close').addEventListener('click', () => { hideOverlay('#howto'); markSeen(); });
  $('#error-retry').addEventListener('click', () => { hideOverlay('#error'); load(); });
  document.addEventListener('keydown', onKeydown);
}

async function load() {
  if (firstLoad) showSkeletons();
  try {
    const res = await fetch('/api/dashboard', { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('http');
    data = await res.json();
    firstLoad = false;
    hideSkeletons();
    hideOverlay('#error');
    render();
  } catch {
    hideSkeletons();
    if (firstLoad) showOverlay('#error');
    else toast('Refresh failed — showing the last good data.');
  }
}

function render() {
  if (!data) return;
  renderBanner();
  renderKpis();
  updateMap(currentCountries());
  populateSearch();
  renderTrend(currentSeries(), LAYER_LABEL[state.layer], seriesUnitLabel());
  renderHistoryForSelection();
  renderTypes();
  renderSpikes();
  renderDatatable();
  if (state.country) renderPanel(state.country); else clearPanel();
  applyUrlStateToUi();
}

// ---------- derived data ----------
function currentCountries() {
  if (!data) return [];
  return state.direction === 'origin' ? (data[state.layer].originCountries || []) : (data[state.layer].countries || []);
}
function currentSeries() { return data ? data[state.layer].series : { points: [] }; }
function seriesUnitLabel() {
  const s = currentSeries();
  if (!s) return '';
  if (s.normalization === 'MIN0_MAX') return 'Normalised activity score (0–1)';
  if (s.normalization === 'PERCENTAGE') return 'Share (%)';
  return s.unit || '';
}
function historyPointsFor(code, layer) {
  const hist = (data && data.history) || [];
  const limit = state.range === '24h' ? 24 : state.range === '3d' ? 72 : 168;
  return hist.filter((h) => h && h[layer]).slice(-limit).map((h) => {
    const found = (h[layer] || []).find((x) => x.code === code);
    return { ts: h.ts, value: found ? found.value : 0 };
  });
}

// ---------- banner + kpis ----------
function renderBanner() {
  const layer = state.layer;
  const top = (data[layer].countries || [])[0];
  const spike = (data.spikes || [])[0];
  const recent = data[layer].recent;
  const bits = [];
  if (top) bits.push(`the most targeted country is ${top.name} (${fmtPct(top.value)} of ${LAYER_PHRASE[layer]})`);
  if (spike) bits.push(`attacks on ${spike.name} are up ${spike.pct === null ? 'sharply' : Math.round(spike.pct) + '%'}`);
  else if (recent && recent.change1h !== null && Number.isFinite(recent.change1h)) {
    const ch = recent.change1h;
    bits.push(`${LAYER_PHRASE[layer]} activity is ${ch >= 0 ? 'up' : 'down'} ${Math.abs(ch).toFixed(1)}% over the last hour`);
  }
  $('#banner').textContent = bits.length ? `Right now ${bits.join(', and ')}.` : 'Right now there is no attack data to show.';
}

function renderKpis() {
  const layer = state.layer;
  const top = (data[layer].countries || [])[0];
  setKpi('country', top ? top.name : '—', top ? `${fmtPct(top.value)} of activity` : 'no data');
  const spike = (data.spikes || [])[0];
  setKpi('spike', spike ? spike.name : 'None yet', spike ? (spike.pct === null ? 'newly appeared' : `up ${Math.round(spike.pct)}%`) : '—');
  const types = layer === 'l7' ? (data.l7.types.categories || []) : (data.l3.types.items || []);
  const topType = types[0];
  const topTypeVal = topType ? (layer === 'l7' ? fmtPct(topType.mean) : fmtPct(topType.value)) : '—';
  setKpi('type', topType ? topType.name : '—', topTypeVal);
  setKpi('updated', data.updated ? fmtTime(data.updated) : '—', data.updated ? fmtTimeAgo(data.updated) : '—');
}
function setKpi(key, value, sub) {
  const v = $(`[data-kpi="${key}"]`);
  const s = $(`[data-kpi="${key}-sub"]`);
  if (v) v.textContent = value;
  if (s) s.textContent = sub;
}

// ---------- types ----------
function renderTypes() {
  const host = $('#types-body');
  host.replaceChildren();
  const layer = state.layer;
  if (layer === 'l7') {
    const cats = data.l7.types.categories || [];
    if (!cats.length) { host.append(emptyNote('No attack-type breakdown available right now.')); return; }
    const max = Math.max(...cats.map((c) => c.mean || 0), 1);
    for (const c of cats) {
      const row = el('div', { class: 'type-row', tabindex: '0', role: 'button', 'aria-expanded': 'false' });
      const head = el('div', { class: 'type-row-head' });
      head.append(el('span', { class: 'type-row-name' }, c.name), el('span', { class: 'type-row-val' }, fmtPct(c.mean)));
      const bar = el('div', { class: 'type-bar' });
      const fill = el('div', { class: 'type-bar-fill' });
      fill.style.width = `${((c.mean || 0) / max * 100).toFixed(1)}%`;
      bar.append(fill);
      const detail = el('div', { class: 'type-detail' });
      detail.append(el('div', { class: 'owasp' }, c.owasp), el('div', {}, c.explanation));
      row.append(head, bar, detail);
      row.addEventListener('click', () => toggleTypeRow(row));
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleTypeRow(row); } });
      host.append(row);
    }
  } else {
    const items = data.l3.types.items || [];
    if (!items.length) { host.append(emptyNote('No network vector breakdown available right now.')); return; }
    const max = Math.max(...items.map((i) => i.value || 0), 1);
    for (const it of items) {
      const row = el('div', { class: 'type-row' });
      const head = el('div', { class: 'type-row-head' });
      head.append(el('span', { class: 'type-row-name' }, it.name), el('span', { class: 'type-row-val' }, fmtPct(it.value)));
      const bar = el('div', { class: 'type-bar' });
      const fill = el('div', { class: 'type-bar-fill' });
      fill.style.width = `${((it.value || 0) / max * 100).toFixed(1)}%`;
      bar.append(fill);
      row.append(head, bar);
      host.append(row);
    }
  }
}
function toggleTypeRow(row) {
  const open = row.classList.toggle('is-open');
  row.setAttribute('aria-expanded', open ? 'true' : 'false');
}

// ---------- spikes ----------
function renderSpikes() {
  const list = $('#spikes-list');
  const empty = $('#spikes-empty');
  list.replaceChildren();
  const spikes = data.spikes || [];
  if (!spikes.length) { empty.hidden = false; return; }
  empty.hidden = true;
  for (const s of spikes) {
    const li = el('li', { class: 'spike-item' });
    const btn = el('button', { type: 'button', class: 'spike-btn' });
    const pctTxt = s.pct === null ? 'new' : `up ${Math.round(s.pct)}%`;
    btn.innerHTML =
      `<span class="spike-layer">${s.layer === 'l7' ? 'Web' : 'Network'} ·</span> ` +
      `<strong>${escapeHtml(s.name)}</strong> ` +
      `<span class="spike-pct">${escapeHtml(pctTxt)}</span> ` +
      `<span class="muted">(now ${escapeHtml(fmtPct(s.now))})</span>`;
    btn.addEventListener('click', () => { setLayer(s.layer); selectCountry(s.code); });
    li.append(btn);
    list.append(li);
  }
}

// ---------- datatable ----------
function renderDatatable() {
  const tb = $('#datatable tbody');
  tb.replaceChildren();
  for (const c of currentCountries()) {
    const tr = el('tr', { tabindex: '0' });
    tr.append(el('td', {}, String(c.rank ?? '—')), el('td', {}, c.code), el('td', {}, c.name), el('td', {}, fmtPct(c.value)));
    if (state.country === c.code) tr.classList.add('is-selected');
    tr.addEventListener('click', () => selectCountry(c.code));
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') selectCountry(c.code); });
    tb.append(tr);
  }
}

// ---------- country panel ----------
function renderPanel(code) {
  const body = $('#panel-body');
  $('#panel-close').hidden = false;
  body.replaceChildren();

  const layer = state.layer;
  const countries = currentCountries();
  const c = countries.find((x) => x.code === code);
  const name = c ? c.name : countryName(code);
  const share = c ? c.value : null;

  const stats = el('div', { class: 'panel-stats' });
  const rows = [
    ['Country', name],
    ['Code', code],
    ['Share', share !== null ? fmtPct(share) : 'no data in this window'],
    ['Rank', c && c.rank ? `#${c.rank}` : '—'],
    ['Layer', LAYER_LABEL[layer]]
  ];
  for (const [k, v] of rows) {
    const r = el('div', { class: 'stat-row' });
    r.append(el('span', { class: 'stat-k' }, k), el('span', { class: 'stat-v' }, String(v)));
    stats.append(r);
  }
  body.append(stats);

  const mySpikes = (data.spikes || []).filter((s) => s.code === code);
  if (mySpikes.length) {
    body.append(el('span', { class: 'spike-tag' }, `▲ Spiking: ${mySpikes.map((s) => (s.pct === null ? 'new' : `up ${Math.round(s.pct)}%`)).join(', ')}`));
  }

  body.append(el('div', { class: 'muted' }, 'Stored history (share over time)'));
  const wrap = el('div', { class: 'mini-canvas' });
  const canvas = document.createElement('canvas');
  wrap.append(canvas);
  body.append(wrap);

  const pts = historyPointsFor(code, layer);
  if (pts.length) {
    renderSpark(canvas, pts, cssVar('--accent') || '#34d399');
  } else {
    wrap.replaceChildren(el('p', { class: 'placeholder' }, 'No stored history for this country yet.'));
  }
}

function clearPanel() {
  $('#panel-close').hidden = true;
  $('#panel-body').replaceChildren(el('p', { class: 'placeholder' }, 'Click a country on the map, or search above, to see its share, rank, 24-hour trend and any spikes.'));
}

function renderHistoryForSelection() {
  const layer = state.layer;
  const list = [];
  const primary = state.country || ((data[layer].countries || [])[0] && (data[layer].countries || [])[0].code);
  if (primary) list.push({ name: countryName(primary), color: cssVar('--accent') || '#34d399', points: historyPointsFor(primary, layer) });
  if (state.compare) list.push({ name: countryName(state.compare), color: cssVar('--crit') || '#f43f5e', points: historyPointsFor(state.compare, layer) });
  renderHistory(list, state.range);
}

// ---------- selection ----------
function selectCountry(code, name) {
  if (comparePending && code && code !== state.country) {
    comparePending = false;
    state.compare = code;
    setState({ compare: code });
    renderHistoryForSelection();
    toast(`Comparing ${countryName(state.country)} with ${countryName(code)}.`);
    return;
  }
  if (!code) {
    state.country = null;
    setState({ country: null });
    clearPanel();
    renderHistoryForSelection();
    renderDatatable();
    return;
  }
  state.country = code;
  setState({ country: code });
  if (hasCountry(code)) focusCountry(code);
  renderPanel(code);
  renderHistoryForSelection();
  renderDatatable();
  const panel = document.querySelector('.side-panel');
  if (panel && window.matchMedia('(max-width: 980px)').matches) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---------- controls ----------
function setLayer(layer) {
  if (!data || layer === state.layer) return;
  state.layer = layer;
  setState({ layer });
  render();
}
function setDirection(dir) {
  state.direction = dir;
  setState({ direction: dir });
  updateMap(currentCountries());
  renderDatatable();
  if (state.country) renderPanel(state.country);
}
function setRange(range) {
  state.range = range;
  setState({ range });
  applyUrlStateToUi();
  renderHistoryForSelection();
  if (state.country) renderPanel(state.country);
}

function applyUrlStateToUi() {
  $$('.layer-btn').forEach((b) => {
    const on = b.dataset.layer === state.layer;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  $$('input[name="direction"]').forEach((r) => { r.checked = r.value === state.direction; });
  $$('.range-btn').forEach((b) => {
    const on = b.dataset.range === state.range;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

function populateSearch() {
  const dl = $('#country-list');
  dl.replaceChildren();
  for (const c of currentCountries()) dl.append(el('option', { value: c.name }));
}

function onSearch(e) {
  const q = e.target.value.trim().toLowerCase();
  if (!q) return;
  const c = currentCountries().find((x) => x.name.toLowerCase() === q || x.code.toLowerCase() === q);
  if (c) selectCountry(c.code, c.name);
  else toast('No matching country in the current data. Try another layer or direction.');
}

function startCompare() {
  if (state.compare) {
    state.compare = null;
    setState({ compare: null });
    toast('Comparison cleared.');
    renderHistoryForSelection();
    return;
  }
  if (!state.country) { toast('Select a country first, then click Compare.'); return; }
  comparePending = true;
  toast(`Pick a second country to compare with ${countryName(state.country)}.`);
}

// ---------- export ----------
function exportCsv() {
  const rows = ['rank,code,country,share_percent'];
  for (const c of currentCountries()) {
    const safeName = String(c.name || '').replace(/"/g, '""');
    rows.push(`${c.rank ?? ''},${c.code},"${safeName}",${c.value ?? ''}`);
  }
  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `attack-radar-${state.layer}-${state.direction}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast('CSV downloaded.');
}

// ---------- refresh + countdown ----------
function startCountdown() {
  if (tickTimer) clearInterval(tickTimer);
  paused = false;
  countdown = REFRESH_MS;
  updateRefreshLabel();
  updateCountdown();
  tickTimer = setInterval(() => {
    if (paused) return;
    countdown -= 1000;
    if (countdown <= 0) {
      load();
      countdown = REFRESH_MS;
    }
    updateCountdown();
  }, 1000);
}
function updateCountdown() {
  const s = Math.max(0, Math.round(countdown / 1000));
  $('#countdown').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
function togglePause() {
  paused = !paused;
  updateRefreshLabel();
  toast(paused ? 'Auto-refresh paused.' : 'Auto-refresh resumed.');
}
function updateRefreshLabel() {
  $('[data-refresh-label]').textContent = paused ? 'Resume' : 'Pause';
  $('#refresh-btn').setAttribute('aria-label', paused ? 'Resume auto-refresh' : 'Pause auto-refresh');
}

// ---------- skeletons + misc ----------
function showSkeletons() {
  $('#kpis').querySelectorAll('.kpi-value, .kpi-sub').forEach((n) => { n.textContent = ''; n.classList.add('skel'); });
  $('#banner').textContent = 'Loading the latest attack picture…';
}
function hideSkeletons() {
  $('#kpis').querySelectorAll('.skel').forEach((n) => n.classList.remove('skel'));
}
function emptyNote(text) { return el('p', { class: 'placeholder' }, text); }

function onKeydown(e) {
  if (e.key === 'Escape') {
    if (!$('#howto').hidden) { hideOverlay('#howto'); markSeen(); return; }
    if (!$('#error').hidden) return;
    if (comparePending) { comparePending = false; toast('Compare cancelled.'); return; }
    if (state.country) selectCountry(null);
  }
}
