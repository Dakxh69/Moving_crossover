# 📈 MA Crossover Strategy — Live Simulator

A **live web-based simulator** for the Moving Average Crossover trading strategy, built on top of `MA_strategy.ipynb`. Fetches real-time stock data from **Yahoo Finance** and tells you whether the strategy **works** on any given stock.

![App Screenshot](docs/screenshot.png)

---

## 🚀 Features

- 🔍 **Any stock ticker** — US (AAPL, TSLA) or international (RELIANCE.NS, TCS.NS)
- 📡 **Real Yahoo Finance data** via `yfinance` — no mock data
- ⚙️ **Fully configurable** — SMA or EMA, fast/slow windows, time period, initial capital
- 📈 **Price + MA chart** with color-coded **BUY (🟢)** and **SELL (🔴)** signal markers
- 📊 **Portfolio chart** — Strategy equity curve vs Buy & Hold benchmark side-by-side
- 🏆 **Clear verdict** — WORKS / PARTIAL / FAILS / NO SIGNALS
- 📋 **Trade log** — exact dates, prices, shares, commissions for every trade
- 6 **KPI cards** — Return %, Sharpe Ratio, Max Drawdown, Win Rate, and more

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Python · Flask |
| Data | yfinance (Yahoo Finance) |
| Frontend | Vanilla HTML + CSS + JavaScript |
| Charts | Chart.js v4 |
| Fonts | Google Fonts (Inter + JetBrains Mono) |

---

## 📁 Project Structure

```
moving_crossover/
│
├── app.py                  # Flask backend — strategy logic + API
├── MA_strategy.ipynb       # Original strategy notebook
├── requirements.txt        # Python dependencies
│
└── static/
    ├── index.html          # Main UI
    ├── style.css           # Dark theme styles
    └── main.js             # Chart rendering + API calls
```

---

## ⚡ Quick Start

### 1. Install dependencies

```bash
pip install -r requirements.txt
```

### 2. Run the server

```bash
python app.py
```

### 3. Open in your browser

```
http://localhost:5000
```

---

## 🧠 Strategy Logic (from `MA_strategy.ipynb`)

The app implements the exact same logic as the notebook:

| Step | What it does |
|------|-------------|
| `calculate_sma()` | Simple Moving Average (no look-ahead bias) |
| `calculate_ema()` | Exponential Moving Average |
| `detect_crossovers()` | Golden Cross (BUY=1) / Death Cross (SELL=-1) |
| `backtest_strategy()` | Simulates trades with capital management & commission |
| `calculate_performance_metrics()` | Sharpe Ratio, Max Drawdown, Win Rate |
| `calculate_buy_and_hold()` | Benchmark comparison |

**Crossover Logic:**
- **Golden Cross** → Fast MA crosses **above** Slow MA → **BUY** all-in
- **Death Cross** → Fast MA crosses **below** Slow MA → **SELL** all shares

---

## 🔌 API Reference

```
GET /api/run?ticker=AAPL&period=1y&ma_type=SMA&fast=10&slow=30&capital=100000
```

| Parameter | Default | Description |
|-----------|---------|-------------|
| `ticker` | `AAPL` | Stock symbol |
| `period` | `1y` | `3mo`, `6mo`, `1y`, `2y`, `5y` |
| `ma_type` | `SMA` | `SMA` or `EMA` |
| `fast` | `10` | Fast MA window (days) |
| `slow` | `30` | Slow MA window (days) |
| `capital` | `100000` | Initial capital in USD |
| `commission` | `0.01` | Commission per share |

---

## 📊 Example Results

**AAPL — SMA 10/30 — 1 Year:**

| Metric | Value |
|--------|-------|
| Strategy Return | +12.00% |
| Buy & Hold Return | +14.64% |
| Sharpe Ratio | 0.779 |
| Max Drawdown | 12.12% |
| Win Rate | 66.67% |
| Verdict | ⚡ PARTIAL |

---

## 📦 Requirements

```
flask
yfinance
```

---

## 📄 License

MIT License — free to use and modify.
