from flask import Flask, jsonify, request, send_from_directory
import yfinance as yf
import math
import os

app = Flask(__name__, static_folder='static')

# ─────────────────────────────────────────────
# MA Strategy logic (ported from MA_strategy.ipynb)
# ─────────────────────────────────────────────

def calculate_sma(prices, window):
    sma = []
    for i in range(len(prices)):
        if i < window - 1:
            sma.append(None)
        else:
            window_prices = prices[i - window + 1: i + 1]
            sma.append(sum(window_prices) / window)
    return sma


def calculate_ema(prices, window):
    ema = []
    multiplier = 2 / (window + 1)
    for i in range(len(prices)):
        if i < window - 1:
            ema.append(None)
        elif i == window - 1:
            ema.append(sum(prices[0:window]) / window)
        else:
            ema.append((prices[i] * multiplier) + (ema[i - 1] * (1 - multiplier)))
    return ema


def detect_crossovers(fast_ma, slow_ma):
    signals = []
    for i in range(len(fast_ma)):
        if i == 0 or fast_ma[i] is None or slow_ma[i] is None:
            signals.append(0)
            continue
        if fast_ma[i - 1] is None or slow_ma[i - 1] is None:
            signals.append(0)
            continue
        if fast_ma[i - 1] <= slow_ma[i - 1] and fast_ma[i] > slow_ma[i]:
            signals.append(1)   # Golden cross - BUY
        elif fast_ma[i - 1] >= slow_ma[i - 1] and fast_ma[i] < slow_ma[i]:
            signals.append(-1)  # Death cross - SELL
        else:
            signals.append(0)
    return signals


def backtest_strategy(prices, signals, initial_capital=100000, commission_per_share=0.01):
    cash = initial_capital
    position = 0
    portfolio_values = []
    trades = []

    for i in range(len(prices)):
        price = prices[i]
        signal = signals[i]
        portfolio_value = cash + (position * price)
        portfolio_values.append(portfolio_value)

        if signal == 1:  # BUY
            max_shares = int(cash / (price + commission_per_share))
            if max_shares > 0:
                cost = (price * max_shares) + (commission_per_share * max_shares)
                cash -= cost
                position += max_shares
                trades.append({
                    'index': i,
                    'type': 'BUY',
                    'price': round(price, 2),
                    'shares': max_shares,
                    'commission': round(commission_per_share * max_shares, 2),
                    'cash_after': round(cash, 2),
                })

        elif signal == -1:  # SELL
            if position > 0:
                revenue = (price * position) - (commission_per_share * position)
                cash += revenue
                trades.append({
                    'index': i,
                    'type': 'SELL',
                    'price': round(price, 2),
                    'shares': position,
                    'commission': round(commission_per_share * position, 2),
                    'cash_after': round(cash, 2),
                })
                position = 0

    final_value = cash + (position * prices[-1])
    total_return = (final_value - initial_capital) / initial_capital * 100

    return {
        'final_value': round(final_value, 2),
        'portfolio_values': [round(v, 2) for v in portfolio_values],
        'trades': trades,
        'total_return': round(total_return, 2),
        'open_position': position > 0,
    }


def calculate_performance_metrics(portfolio_values, trades, initial_capital):
    final_value = portfolio_values[-1]
    total_return = (final_value - initial_capital) / initial_capital * 100

    daily_returns = []
    for i in range(1, len(portfolio_values)):
        dr = (portfolio_values[i] - portfolio_values[i - 1]) / portfolio_values[i - 1]
        daily_returns.append(dr)

    if len(daily_returns) > 1:
        avg = sum(daily_returns) / len(daily_returns)
        variance = sum((r - avg) ** 2 for r in daily_returns) / len(daily_returns)
        std = variance ** 0.5
        sharpe = (avg / std) * (252 ** 0.5) if std > 0 else 0
    else:
        sharpe = 0

    peak = portfolio_values[0]
    max_drawdown = 0
    for v in portfolio_values:
        if v > peak:
            peak = v
        dd = (peak - v) / peak
        if dd > max_drawdown:
            max_drawdown = dd

    winning_trades = 0
    total_completed = 0
    buy_price = None
    for t in trades:
        if t['type'] == 'BUY':
            buy_price = t['price']
        elif t['type'] == 'SELL' and buy_price is not None:
            total_completed += 1
            if t['price'] > buy_price:
                winning_trades += 1
            buy_price = None

    win_rate = (winning_trades / total_completed * 100) if total_completed > 0 else 0

    return {
        'total_return_pct': round(total_return, 2),
        'sharpe_ratio': round(sharpe, 3),
        'max_drawdown_pct': round(max_drawdown * 100, 2),
        'win_rate_pct': round(win_rate, 2),
        'total_trades': total_completed,
    }


def calculate_buy_and_hold(prices, initial_capital, commission_per_share=0.01):
    first_price = prices[0]
    shares = int(initial_capital / (first_price + commission_per_share))
    buy_cost = (shares * first_price) + (shares * commission_per_share)
    remaining_cash = initial_capital - buy_cost

    portfolio_values = [round(remaining_cash + (shares * p), 2) for p in prices]

    final_price = prices[-1]
    sell_revenue = (shares * final_price) - (shares * commission_per_share)
    final_value = remaining_cash + sell_revenue
    total_return = (final_value - initial_capital) / initial_capital * 100

    return {
        'final_value': round(final_value, 2),
        'portfolio_values': portfolio_values,
        'total_return_pct': round(total_return, 2),
    }


# ─────────────────────────────────────────────
# API Routes
# ─────────────────────────────────────────────

@app.route('/')
def index():
    return send_from_directory('static', 'index.html')


@app.route('/api/run', methods=['GET'])
def run_strategy():
    ticker = request.args.get('ticker', 'AAPL').upper().strip()
    period = request.args.get('period', '1y')
    fast_window = int(request.args.get('fast', 10))
    slow_window = int(request.args.get('slow', 30))
    ma_type = request.args.get('ma_type', 'SMA')
    initial_capital = float(request.args.get('capital', 100000))
    commission = float(request.args.get('commission', 0.01))

    if fast_window >= slow_window:
        return jsonify({'error': 'Fast MA window must be less than Slow MA window.'}), 400

    try:
        stock = yf.Ticker(ticker)
        hist = stock.history(period=period)
        if hist.empty:
            return jsonify({'error': f'No data found for ticker "{ticker}". Try a valid symbol like AAPL, TSLA, RELIANCE.NS'}), 404

        prices = [round(p, 2) for p in hist['Close'].tolist()]
        dates = [d.strftime('%Y-%m-%d') for d in hist.index]
        stock_info = stock.info
        company_name = stock_info.get('longName', ticker)
        currency = stock_info.get('currency', 'USD')

    except Exception as e:
        return jsonify({'error': f'Failed to fetch data: {str(e)}'}), 500

    # Calculate MAs
    if ma_type == 'EMA':
        fast_ma = calculate_ema(prices, fast_window)
        slow_ma = calculate_ema(prices, slow_window)
    else:
        fast_ma = calculate_sma(prices, fast_window)
        slow_ma = calculate_sma(prices, slow_window)

    signals = detect_crossovers(fast_ma, slow_ma)
    results = backtest_strategy(prices, signals, initial_capital, commission)
    metrics = calculate_performance_metrics(results['portfolio_values'], results['trades'], initial_capital)
    benchmark = calculate_buy_and_hold(prices, initial_capital, commission)

    # Verdict
    outperforms = metrics['total_return_pct'] > benchmark['total_return_pct']
    profitable = metrics['total_return_pct'] > 0
    has_trades = metrics['total_trades'] > 0

    if outperforms and profitable and has_trades:
        verdict = 'WORKS'
        verdict_detail = f'The {ma_type} {fast_window}/{slow_window} crossover strategy OUTPERFORMS buy & hold on {ticker}!'
    elif profitable and has_trades:
        verdict = 'PARTIAL'
        verdict_detail = f'The strategy is profitable but doesn\'t beat buy & hold on {ticker}.'
    elif not has_trades:
        verdict = 'NO_SIGNALS'
        verdict_detail = f'No crossover signals were generated. Try adjusting the MA windows.'
    else:
        verdict = 'FAILS'
        verdict_detail = f'The strategy loses money on {ticker}. Buy & hold wins here.'

    return jsonify({
        'ticker': ticker,
        'company_name': company_name,
        'currency': currency,
        'dates': dates,
        'prices': prices,
        'fast_ma': fast_ma,
        'slow_ma': slow_ma,
        'signals': signals,
        'strategy': metrics,
        'benchmark': benchmark,
        'trades': results['trades'],
        'portfolio_values': results['portfolio_values'],
        'final_value': results['final_value'],
        'verdict': verdict,
        'verdict_detail': verdict_detail,
        'params': {
            'fast_window': fast_window,
            'slow_window': slow_window,
            'ma_type': ma_type,
            'period': period,
            'initial_capital': initial_capital,
        }
    })


if __name__ == '__main__':
    app.run(debug=True, port=5000)
