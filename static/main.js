/* ─── main.js ─── MA Crossover Live Simulator ─── */

let priceChart = null;
let portfolioChart = null;

// ─── Slider display update ───
const fastSlider = document.getElementById('fast');
const slowSlider = document.getElementById('slow');
document.getElementById('fast-val').textContent = fastSlider.value;
document.getElementById('slow-val').textContent = slowSlider.value;
fastSlider.addEventListener('input', () => { document.getElementById('fast-val').textContent = fastSlider.value; });
slowSlider.addEventListener('input', () => { document.getElementById('slow-val').textContent = slowSlider.value; });

// ─── Run button ───
document.getElementById('run-btn').addEventListener('click', runSimulation);
document.getElementById('ticker').addEventListener('keydown', e => { if (e.key === 'Enter') runSimulation(); });

function setLoading(on) {
  const btn = document.getElementById('run-btn');
  btn.disabled = on;
  document.getElementById('btn-text').classList.toggle('hidden', on);
  document.getElementById('btn-spinner').classList.toggle('hidden', !on);
}

function showError(msg) {
  const box = document.getElementById('error-box');
  box.textContent = '⚠️  ' + msg;
  box.classList.remove('hidden');
  document.getElementById('results').classList.add('hidden');
}

function hideError() {
  document.getElementById('error-box').classList.add('hidden');
}

async function runSimulation() {
  const ticker   = document.getElementById('ticker').value.trim();
  const period   = document.getElementById('period').value;
  const ma_type  = document.getElementById('ma_type').value;
  const fast     = fastSlider.value;
  const slow     = slowSlider.value;
  const capital  = document.getElementById('capital').value;

  if (!ticker) { showError('Please enter a ticker symbol.'); return; }
  if (parseInt(fast) >= parseInt(slow)) {
    showError('Fast MA window must be smaller than Slow MA window.');
    return;
  }

  hideError();
  setLoading(true);

  try {
    const params = new URLSearchParams({ ticker, period, fast, slow, ma_type, capital });
    const res = await fetch('/api/run?' + params.toString());
    const data = await res.json();

    if (!res.ok) { showError(data.error || 'Unknown error.'); return; }
    renderResults(data);
  } catch (err) {
    showError('Network error: ' + err.message);
  } finally {
    setLoading(false);
  }
}

// ─── Render all results ───
function renderResults(data) {
  document.getElementById('results').classList.remove('hidden');

  renderVerdict(data);
  renderKPIs(data);
  renderPriceChart(data);
  renderPortfolioChart(data);
  renderTradesTable(data);

  document.getElementById('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ─── Verdict ───
function renderVerdict(data) {
  const icons = { WORKS: '🏆', PARTIAL: '⚡', FAILS: '📉', NO_SIGNALS: '😶' };
  const banner = document.getElementById('verdict-banner');
  const verdictClass = data.verdict.toLowerCase();
  banner.className = 'verdict-banner glass ' + verdictClass;
  document.getElementById('verdict-icon').textContent = icons[data.verdict] || '❓';

  const p = data.params;
  document.getElementById('verdict-title').textContent = `${data.verdict.replace('_', ' ')} — ${data.ticker}`;
  document.getElementById('verdict-detail').textContent = data.verdict_detail;
  document.getElementById('verdict-meta').textContent =
    `${data.company_name} · ${p.ma_type} ${p.fast_window}/${p.slow_window} · ${p.period} · Capital: $${p.initial_capital.toLocaleString()}`;
}

// ─── KPIs ───
function renderKPIs(data) {
  const s = data.strategy;
  const bh = data.benchmark;

  setKPI('kpi-strategy-return', s.total_return_pct, '%', true);
  setKPI('kpi-bh-return', bh.total_return_pct, '%', true);
  setKPI('kpi-sharpe', s.sharpe_ratio, '', false, 3);
  setKPI('kpi-drawdown', s.max_drawdown_pct, '%', true, 2, true);
  setKPI('kpi-winrate', s.win_rate_pct, '%', false);
  document.getElementById('kpi-trades').textContent = s.total_trades;
  document.getElementById('kpi-trades').className = 'kpi-value neutral';
}

function setKPI(id, value, suffix='', colorize=false, decimals=2, invertColor=false) {
  const el = document.getElementById(id);
  const str = (value >= 0 ? '+' : '') + value.toFixed(decimals) + suffix;
  el.textContent = str;
  if (colorize) {
    const pos = invertColor ? value <= 0 : value > 0;
    el.className = 'kpi-value ' + (pos ? 'positive' : 'negative');
  } else {
    el.className = 'kpi-value neutral';
  }
}

// ─── Chart helpers ───
const CHART_DEFAULTS = {
  color: 'rgba(255,255,255,0.7)',
  borderColor: 'rgba(255,255,255,0.1)',
};
Chart.defaults.color = CHART_DEFAULTS.color;
Chart.defaults.borderColor = CHART_DEFAULTS.borderColor;

function destroyChart(ref) { if (ref) { ref.destroy(); } }

function mkGradient(ctx, c1, c2) {
  const g = ctx.createLinearGradient(0, 0, 0, 320);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  return g;
}

// ─── Price + MA Chart ───
function renderPriceChart(data) {
  destroyChart(priceChart);
  const ctx = document.getElementById('price-chart').getContext('2d');

  // Build buy/sell annotation points on the price line
  const buyPoints = data.dates.map((d, i) => data.signals[i] === 1  ? data.prices[i] : null);
  const sellPoints = data.dates.map((d, i) => data.signals[i] === -1 ? data.prices[i] : null);

  const gradient = mkGradient(ctx, 'rgba(108,99,255,0.3)', 'rgba(108,99,255,0)');

  priceChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.dates,
      datasets: [
        {
          label: 'Price',
          data: data.prices,
          borderColor: '#6c63ff',
          borderWidth: 2,
          pointRadius: 0,
          fill: true,
          backgroundColor: gradient,
          tension: 0.3,
          order: 3,
        },
        {
          label: `Fast MA (${data.params.fast_window})`,
          data: data.fast_ma,
          borderColor: '#00d2ff',
          borderWidth: 1.5,
          borderDash: [],
          pointRadius: 0,
          fill: false,
          tension: 0.3,
          order: 2,
          spanGaps: true,
        },
        {
          label: `Slow MA (${data.params.slow_window})`,
          data: data.slow_ma,
          borderColor: '#ff9800',
          borderWidth: 1.5,
          pointRadius: 0,
          fill: false,
          tension: 0.3,
          order: 2,
          spanGaps: true,
        },
        {
          label: 'BUY Signal',
          data: buyPoints,
          type: 'scatter',
          pointStyle: 'triangle',
          pointRadius: 8,
          backgroundColor: '#00e676',
          borderColor: '#00e676',
          order: 1,
          spanGaps: false,
        },
        {
          label: 'SELL Signal',
          data: sellPoints,
          type: 'scatter',
          pointStyle: 'rectRot',
          pointRadius: 8,
          backgroundColor: '#ff5252',
          borderColor: '#ff5252',
          order: 1,
          spanGaps: false,
        },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { labels: { usePointStyle: true, padding: 16, font: { size: 12 } } },
        tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: $${ctx.parsed.y?.toFixed(2) ?? '—'}` } },
      },
      scales: {
        x: {
          grid: { color: 'rgba(255,255,255,0.04)' },
          ticks: { maxTicksLimit: 8, maxRotation: 0 },
        },
        y: {
          grid: { color: 'rgba(255,255,255,0.06)' },
          ticks: { callback: v => '$' + v.toFixed(0) },
        },
      },
    },
  });
}

// ─── Portfolio Chart ───
function renderPortfolioChart(data) {
  destroyChart(portfolioChart);
  const ctx = document.getElementById('portfolio-chart').getContext('2d');

  const gradStrategy = mkGradient(ctx, 'rgba(0,230,118,0.25)', 'rgba(0,230,118,0)');
  const gradBH       = mkGradient(ctx, 'rgba(255,152,0,0.15)',  'rgba(255,152,0,0)');

  portfolioChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.dates,
      datasets: [
        {
          label: 'Strategy',
          data: data.portfolio_values,
          borderColor: '#00e676',
          borderWidth: 2,
          fill: true,
          backgroundColor: gradStrategy,
          pointRadius: 0,
          tension: 0.3,
        },
        {
          label: 'Buy & Hold',
          data: data.benchmark.portfolio_values,
          borderColor: '#ff9800',
          borderWidth: 2,
          fill: true,
          backgroundColor: gradBH,
          pointRadius: 0,
          tension: 0.3,
        },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { labels: { usePointStyle: true, padding: 16, font: { size: 12 } } },
        tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: $${ctx.parsed.y?.toLocaleString(undefined, { maximumFractionDigits: 0 })}` } },
      },
      scales: {
        x: {
          grid: { color: 'rgba(255,255,255,0.04)' },
          ticks: { maxTicksLimit: 8, maxRotation: 0 },
        },
        y: {
          grid: { color: 'rgba(255,255,255,0.06)' },
          ticks: { callback: v => '$' + (v / 1000).toFixed(0) + 'k' },
        },
      },
    },
  });
}

// ─── Trades Table ───
function renderTradesTable(data) {
  const tbody = document.getElementById('trades-body');
  const table = document.getElementById('trades-table');
  const noMsg = document.getElementById('no-trades-msg');
  tbody.innerHTML = '';

  if (!data.trades || data.trades.length === 0) {
    noMsg.classList.remove('hidden');
    table.classList.add('hidden');
    return;
  }

  noMsg.classList.add('hidden');
  table.classList.remove('hidden');

  data.trades.forEach((t, idx) => {
    const date = data.dates[t.index] || `#${t.index}`;
    const row = document.createElement('tr');
    row.innerHTML = `
      <td>${idx + 1}</td>
      <td>${date}</td>
      <td><span class="tag ${t.type}">${t.type}</span></td>
      <td>$${t.price.toFixed(2)}</td>
      <td>${t.shares.toLocaleString()}</td>
      <td>$${t.commission.toFixed(2)}</td>
      <td>$${t.cash_after.toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
    `;
    tbody.appendChild(row);
  });
}
