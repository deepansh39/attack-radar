// Chart.js trend + history + a small PNG exporter.
import { fmtTime, cssVar } from './ui.js';

let trendChart;
let historyChart;
const sparkCharts = new Map();

function themeColors() {
  return {
    text: cssVar('--text') || '#e6edf3',
    muted: cssVar('--muted') || '#93a4ba',
    grid: cssVar('--border-soft') || '#1a2536',
    accent: cssVar('--accent') || '#34d399',
    crit: cssVar('--crit') || '#f43f5e'
  };
}

function baseOpts() {
  const c = themeColors();
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: cssVar('--panel') || '#111722',
        borderColor: cssVar('--accent') || '#34d399',
        borderWidth: 1,
        titleColor: c.text,
        bodyColor: c.text,
        padding: 10
      }
    },
    scales: {
      x: { ticks: { color: c.muted, maxRotation: 0, autoSkipPadding: 20 }, grid: { color: c.grid } },
      y: { ticks: { color: c.muted }, grid: { color: c.grid }, beginAtZero: true }
    }
  };
}

export function initCharts() {
  trendChart = new Chart(document.getElementById('trend-chart'), {
    type: 'line',
    data: { labels: [], datasets: [{ data: [], borderColor: themeColors().accent, backgroundColor: 'rgba(52,211,153,0.12)', fill: true, tension: 0.3, pointRadius: 0, borderWidth: 2 }] },
    options: baseOpts()
  });
  historyChart = new Chart(document.getElementById('history-chart'), {
    type: 'line',
    data: { labels: [], datasets: [] },
    options: baseOpts()
  });
  // Safety net for viewport changes (desktop -> narrow resize).
  window.addEventListener('resize', resizeAllCharts, { passive: true });
}

function resizeAllCharts() {
  for (const c of [trendChart, historyChart, ...sparkCharts.values()]) {
    if (c && typeof c.resize === 'function') c.resize();
  }
}

export function updateChartTheme() {
  const c = themeColors();
  for (const chart of [trendChart, historyChart, ...sparkCharts.values()]) {
    if (!chart) continue;
    chart.options.scales.x.ticks.color = c.muted;
    chart.options.scales.x.grid.color = c.grid;
    chart.options.scales.y.ticks.color = c.muted;
    chart.options.scales.y.grid.color = c.grid;
    chart.options.plugins.tooltip.backgroundColor = cssVar('--panel') || '#111722';
    chart.options.plugins.tooltip.borderColor = c.accent;
    chart.update('none');
  }
}

export function renderTrend(series, layerLabel, unitLabel) {
  if (!trendChart) return;
  const pts = (series && series.points) || [];
  trendChart.data.labels = pts.map((p) => fmtTime(p.t));
  const ds = trendChart.data.datasets[0];
  ds.data = pts.map((p) => p.v);
  ds.borderColor = themeColors().accent;
  trendChart.options.plugins.legend.display = false;
  trendChart.options.scales.y.title = { display: !!unitLabel, text: unitLabel || '', color: themeColors().muted };
  const tu = document.querySelector('[data-trend-unit]');
  if (tu) tu.textContent = unitLabel || '';
  trendChart.update();
}

export function renderHistory(seriesList, rangeLabel) {
  if (!historyChart) return;
  // seriesList: [{ name, color, points:[{ts,value}] }]
  const all = seriesList.flatMap((s) => s.points);
  const labels = (seriesList[0] && seriesList[0].points) ? seriesList[0].points.map((p) => fmtTime(p.ts)) : [];
  historyChart.data.labels = labels;
  historyChart.data.datasets = seriesList.map((s) => ({
    label: s.name,
    data: s.points.map((p) => p.value),
    borderColor: s.color,
    backgroundColor: 'transparent',
    tension: 0.3,
    pointRadius: 2,
    borderWidth: 2,
    spanGaps: true
  }));
  historyChart.options.scales.y.title = { display: true, text: 'Share (%)', color: themeColors().muted };
  historyChart.update();
}

export function renderSpark(canvas, points, color) {
  let chart = sparkCharts.get(canvas);
  const data = points.map((p) => p.value);
  const labels = points.map((p) => fmtTime(p.ts));
  if (chart) {
    chart.data.labels = labels;
    chart.data.datasets[0].data = data;
    chart.data.datasets[0].borderColor = color;
    chart.update();
    return chart;
  }
  chart = new Chart(canvas, {
    type: 'line',
    data: { labels, datasets: [{ data, borderColor: color, backgroundColor: 'transparent', tension: 0.3, pointRadius: 0, borderWidth: 2 }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: false } }, scales: { x: { display: false }, y: { display: false } } }
  });
  sparkCharts.set(canvas, chart);
  return chart;
}

export function exportChartsPng(filename) {
  const make = (chart, name) => {
    if (!chart) return;
    const url = chart.toBase64Image('image/png', 1);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
  make(trendChart, `${filename}-trend.png`);
  make(historyChart, `${filename}-history.png`);
}
