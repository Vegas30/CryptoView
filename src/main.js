/**
 * CryptoView — Main Application
 * Orchestrates all components and manages state
 */

import './index.css';
import { fetchPairs, fetchCandles, getSymbolForExchange } from './api/exchanges.js';
import { WebSocketManager } from './api/websocket.js';
import { Sidebar } from './components/sidebar.js';
import { Header } from './components/header.js';
import { ChartComponent } from './components/chart.js';

class App {
  constructor() {
    // State
    this.exchange = 'binance';
    this.currentPair = { base: 'BTC', quote: 'USDT', displayName: 'BTC/USDT' };
    this.currentSymbol = null;
    this.timeframe = '1h';
    this.pairsCache = {}; // { binance: [...], okx: [...] }
    this.isLoading = false;

    // WebSocket
    this.wsManager = new WebSocketManager();

    // Components
    this.header = new Header({
      onTimeframeChange: (tf) => this._onTimeframeChange(tf),
      onExchangeChange: (ex) => this._onExchangeChange(ex),
    });

    this.sidebar = new Sidebar({
      onPairSelect: (pair) => this._onPairSelect(pair),
      getExchange: () => this.exchange,
    });

    // Chart component
    this.chart = this._initChart();
    if (!this.chart) {
      console.error('Chart component initialization failed');
    }

    // Loading element
    this.chartLoading = document.getElementById('chart-loading');

    // Init
    this._init();
  }

  _initChart() {
    try {
      return new ChartComponent('chart-container');
    } catch (err) {
      console.error('Failed to initialize chart component:', err);
      return null;
    }
  }

  async _init() {
    // Load pairs for default exchange
    await this._loadPairs(this.exchange);

    // Load chart for default pair
    this.currentSymbol = getSymbolForExchange(this.exchange, this.currentPair.base, this.currentPair.quote);
    this.sidebar.setActive(this.currentSymbol);
    this.header.setPair(this.currentPair.displayName, this.exchange);

    await this._loadChart();
  }

  async _loadPairs(exchange) {
    if (this.pairsCache[exchange]) {
      this.sidebar.setPairs(this.pairsCache[exchange]);
      return;
    }

    try {
      const pairs = await fetchPairs(exchange);
      this.pairsCache[exchange] = pairs;
      this.sidebar.setPairs(pairs);
    } catch (err) {
      console.error('Failed to load pairs:', err);
      this._showToast('Ошибка загрузки списка пар. Попробуйте обновить страницу.');
    }
  }

  async _loadChart() {
    if (this.isLoading) return;
    this.isLoading = true;
    this._showChartLoading(true);

    try {
      if (!this.chart) {
        throw new Error('Chart component not initialized');
      }
      const candles = await fetchCandles(this.exchange, this.currentSymbol, this.timeframe);
      this.chart.setData(candles);

      // Save first close for change calculation
      if (candles.length > 0) {
        this._firstClose = candles[0].close;
      } else {
        this._firstClose = null;
      }

      // Update price info from last candle
      if (candles.length > 0) {
        const last = candles[candles.length - 1];
        const first = candles[0];
        const changePercent = candles.length >= 2
          ? ((last.close - first.close) / first.close) * 100
          : 0;
        this.header.updatePrice(last.close, changePercent);
      }

      // Subscribe to WebSocket for live updates
      this.wsManager.subscribe(this.exchange, this.currentSymbol, this.timeframe, (candle) => {
        this.chart.updateCandle(candle);
        // Update header price
        const change = this._calcChange(candle.close);
        this.header.updatePrice(candle.close, change);
      });

    } catch (err) {
      console.error('=== CHART LOAD ERROR ===');
      console.error('Exchange:', this.exchange);
      console.error('Symbol:', this.currentSymbol);
      console.error('Timeframe:', this.timeframe);
      console.error('Error name:', err.name);
      console.error('Error message:', err.message);
      console.error('Error stack:', err.stack);
      this._showToast('Ошибка загрузки данных графика: ' + err.message);
    } finally {
      this.isLoading = false;
      this._showChartLoading(false);
    }
  }

  _calcChange(currentClose) {
    // Compare to first visible candle's close for approximate session change
    try {
      if (!this.chart || !this._firstClose) return null;
      if (!this._firstClose || this._firstClose === 0) return null;
      return ((currentClose - this._firstClose) / this._firstClose) * 100;
    } catch {
      return null;
    }
  }

  _onPairSelect(pair) {
    this.currentPair = pair;
    this.currentSymbol = getSymbolForExchange(this.exchange, pair.base, pair.quote);
    this.header.setPair(pair.displayName, this.exchange);
    this.sidebar.setActive(this.currentSymbol);
    this._loadChart();
  }

  async _onExchangeChange(exchange) {
    this.exchange = exchange;

    // Load pairs for new exchange
    await this._loadPairs(exchange);

    // Try to find the same pair on the new exchange
    const pairs = this.pairsCache[exchange] || [];
    const found = pairs.find(p => p.base === this.currentPair.base && p.quote === this.currentPair.quote);

    if (found) {
      this.currentSymbol = found.symbol;
      this.sidebar.setActive(found.symbol);
      this.header.setPair(found.displayName, exchange);
    } else {
      // Fallback to first USDT pair
      const fallback = pairs.find(p => p.quote === 'USDT') || pairs[0];
      if (fallback) {
        this.currentPair = fallback;
        this.currentSymbol = fallback.symbol;
        this.sidebar.setActive(fallback.symbol);
        this.header.setPair(fallback.displayName, exchange);
      }
    }

    await this._loadChart();
  }

  _onTimeframeChange(tf) {
    this.timeframe = tf;
    this._loadChart();
  }

  _showChartLoading(show) {
    if (this.chartLoading) {
      this.chartLoading.classList.toggle('hidden', !show);
    }
  }

  _showToast(message) {
    const existing = document.querySelector('.toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('toast-out');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }
}

// Bootstrap — ES modules are deferred, DOM is already ready
new App();
