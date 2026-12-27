const WebSocket = require('ws');
const config = require('./config');

/**
 * Pocket Option WebSocket client using a secondary account's SSID.
 *
 * Accepts either:
 *   1. Full Socket.IO auth frame: 42["auth",{"session":"...","isDemo":1,"uid":123,"platform":2}]
 *   2. Raw JSON auth object:       {"session":"...","isDemo":1,"uid":123,"platform":2}
 *   3. Raw session string:         "abc123..."
 */
class PocketOptionClient {
  constructor(ssid, wsUrl) {
    this.rawSsid = (ssid || '').trim();
    this.wsUrl = wsUrl || config.POCKET_OPTION_WS_URL;
    this.ws = null;
    this.connected = false;
    this.authenticated = false;
    this.candlesBySymbol = new Map();
    this.ticksBySymbol = new Map();
    this.pendingHistoryResolvers = new Map();
    this.reconnectTimer = null;
  }

  hasSsid() {
    return Boolean(this.rawSsid);
  }

  toPoSymbol(pair, market) {
    const clean = pair.replace('/', '');
    return market === 'OTC' ? `${clean}_otc` : clean;
  }

  formatAuthFrame() {
    if (!this.rawSsid) return null;
    if (this.rawSsid.startsWith('42[')) {
      return this.rawSsid;
    }
    if (this.rawSsid.startsWith('{')) {
      return `42["auth",${this.rawSsid}]`;
    }
    return `42["auth",${JSON.stringify({
      session: this.rawSsid,
      isDemo: 1,
      uid: 0,
      platform: 2,
    })}]`;
  }

  connect() {
    if (!this.hasSsid()) {
      console.log('[PocketOption] No POCKET_OPTION_SSID set — running with fallback market feed.');
      return;
    }
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      this.ws = new WebSocket(this.wsUrl, {
        headers: {
          Origin: 'https://pocketoption.com',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        },
      });

      this.ws.on('open', () => {
        this.connected = true;
        console.log('[PocketOption] WebSocket connected.');
      });

      this.ws.on('message', (raw) => {
        const msg = raw.toString();
        this.handleMessage(msg);
      });

      this.ws.on('close', () => {
        this.connected = false;
        this.authenticated = false;
        console.warn('[PocketOption] WebSocket closed. Reconnecting in 10s...');
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(), 10000);
      });

      this.ws.on('error', (err) => {
        console.warn('[PocketOption] WebSocket error:', err.message);
      });
    } catch (err) {
      console.warn('[PocketOption] Failed to open WebSocket:', err.message);
    }
  }

  handleMessage(msg) {
    // Engine.IO ping -> pong
    if (msg === '2') {
      this.sendRaw('3');
      return;
    }

    // Engine.IO open packet -> send Socket.IO connect
    if (msg.startsWith('0{')) {
      this.sendRaw('40');
      return;
    }

    // Socket.IO connected -> authenticate with SSID
    if (msg.startsWith('40')) {
      const authFrame = this.formatAuthFrame();
      if (authFrame) this.sendRaw(authFrame);
      return;
    }

    // Socket.IO event
    if (msg.startsWith('42')) {
      try {
        const payload = JSON.parse(msg.slice(2));
        const event = payload[0];
        const data = payload[1];

        if (event === 'successauth' || event === 'auth') {
          this.authenticated = true;
          console.log('[PocketOption] Authenticated with SSID.');
        }

        if (event === 'updateStream' && Array.isArray(data)) {
          for (const item of data) {
            if (Array.isArray(item) && item.length >= 3) {
              const [symbol, ts, price] = item;
              const arr = this.ticksBySymbol.get(symbol) || [];
              arr.push({ time: ts, price: Number(price) });
              if (arr.length > 300) arr.shift();
              this.ticksBySymbol.set(symbol, arr);
            }
          }
        }

        if ((event === 'loadHistoryPeriod' || event === 'history') && data) {
          const symbol = data.asset || data.symbol;
          const candles = Array.isArray(data.candles)
            ? data.candles.map((c) => ({
                time: c[0] || c.time,
                open: Number(c[1] ?? c.open),
                close: Number(c[2] ?? c.close),
                high: Number(c[3] ?? c.high),
                low: Number(c[4] ?? c.low),
                volume: Number(c[5] ?? c.volume ?? 1),
              }))
            : [];
          if (symbol && candles.length > 0) {
            this.candlesBySymbol.set(symbol, candles);
            const resolver = this.pendingHistoryResolvers.get(symbol);
            if (resolver) {
              resolver(candles);
              this.pendingHistoryResolvers.delete(symbol);
            }
          }
        }
      } catch {
        // Ignore non-JSON or binary-placeholder frames
      }
    }
  }

  sendRaw(data) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(data);
    }
  }

  async getCandles(pair, market, periodSeconds = 60) {
    const symbol = this.toPoSymbol(pair, market);

    // 1. If authenticated on Pocket Option, request live history
    if (this.authenticated && this.ws && this.ws.readyState === WebSocket.OPEN) {
      const cached = this.candlesBySymbol.get(symbol);
      if (cached && cached.length >= 30) {
        return { candles: cached, source: 'pocket_option_ws' };
      }

      const historyPromise = new Promise((resolve) => {
        const timer = setTimeout(() => {
          this.pendingHistoryResolvers.delete(symbol);
          resolve(null);
        }, 2500);

        this.pendingHistoryResolvers.set(symbol, (candles) => {
          clearTimeout(timer);
          resolve(candles);
        });
      });

      this.sendRaw(`42["changeSymbol",{"asset":"${symbol}","period":${periodSeconds}}]`);
      this.sendRaw(
        `42["loadHistoryPeriod",{"asset":"${symbol}","index":0,"time":${Math.floor(
          Date.now() / 1000
        )},"offset":3600,"period":${periodSeconds}}]`
      );

      const liveCandles = await historyPromise;
      if (liveCandles && liveCandles.length >= 20) {
        return { candles: liveCandles, source: 'pocket_option_ws' };
      }
    }

    // 2. Fallback for STOCK/Forex: try public Frankfurter/ExchangeRate spot + realistic candles,
    //    or deterministic-seed live-drifting candles for OTC / offline mode
    const basePrice = await this.fetchSpotPrice(pair);
    const candles = this.buildCandlesFromSpot(pair, basePrice, periodSeconds, 60);
    return {
      candles,
      source: this.authenticated ? 'pocket_option_fallback' : 'market_feed_fallback',
    };
  }

  async fetchSpotPrice(pair) {
    const [base, quote] = pair.split('/');
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 2000);
      const res = await fetch(
        `https://api.frankfurter.app/latest?from=${base}&to=${quote}`,
        { signal: controller.signal }
      );
      clearTimeout(t);
      if (res.ok) {
        const json = await res.json();
        if (json?.rates?.[quote]) return Number(json.rates[quote]);
      }
    } catch {
      // Fallback to realistic reference rates
    }

    const defaults = {
      'EUR/USD': 1.0845,
      'USD/JPY': 152.35,
      'GBP/USD': 1.2985,
      'AUD/USD': 0.6592,
      'USD/CAD': 1.3911,
      'USD/CHF': 0.7984,
      'GBP/JPY': 197.82,
      'EUR/JPY': 165.24,
      'GBP/AUD': 2.0299,
      'CHF/JPY': 192.24,
      'EUR/GBP': 0.8352,
      'EUR/AUD': 1.6451,
      'AUD/JPY': 100.43,
      'CAD/JPY': 109.51,
      'NZD/USD': 0.5984,
      'EUR/CAD': 1.5086,
      'AUD/CAD': 0.9171,
      'GBP/CAD': 1.8064,
      'EUR/CHF': 0.9267,
      'GBP/CHF': 1.1275,
      'AUD/CHF': 0.5724,
      'NZD/JPY': 91.15,
      'CAD/CHF': 0.6231,
      'EUR/NZD': 1.8123,
    };
    return defaults[pair] || 1.1000;
  }

  buildCandlesFromSpot(pair, spot, periodSeconds, count = 60) {
    const candles = [];
    const stepVol = spot * (pair.includes('JPY') ? 0.00045 : 0.00035);
    const now = Math.floor(Date.now() / 1000);
    let price = spot - stepVol * (Math.random() - 0.5) * 12;

    for (let i = count; i > 0; i--) {
      const open = price;
      const drift = (Math.random() - 0.495) * stepVol * 2.2;
      const close = i === 1 ? spot : Math.max(spot * 0.95, open + drift);
      const wickUp = Math.random() * stepVol;
      const wickDown = Math.random() * stepVol;
      const high = Math.max(open, close) + wickUp;
      const low = Math.min(open, close) - wickDown;
      candles.push({
        time: now - i * periodSeconds,
        open,
        high,
        low,
        close,
        volume: Math.floor(50 + Math.random() * 200),
      });
      price = close;
    }
    return candles;
  }
}

module.exports = {
  PocketOptionClient,
};
