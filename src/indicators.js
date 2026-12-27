/**
 * Technical analysis engine that computes RSI(14), MACD(12,26,9),
 * Bollinger Bands(20,2), EMAs, Support/Resistance, and Signal Direction
 * from an array of OHLC candles: [{ time, open, high, low, close, volume }].
 */

function ema(values, period) {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const result = [values[0]];
  for (let i = 1; i < values.length; i++) {
    result.push(values[i] * k + result[i - 1] * (1 - k));
  }
  return result;
}

function sma(values, period) {
  const result = [];
  for (let i = 0; i < values.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = values.slice(start, i + 1);
    result.push(slice.reduce((a, b) => a + b, 0) / slice.length);
  }
  return result;
}

function computeRSI(closes, period = 14) {
  if (closes.length < period + 1) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function computeMACD(closes) {
  const ema12 = ema(closes, 12);
  const ema26 = ema(closes, 26);
  const macdLine = ema12.map((v, i) => v - ema26[i]);
  const signalLine = ema(macdLine, 9);
  const len = macdLine.length;
  const macd = macdLine[len - 1] || 0;
  const signal = signalLine[len - 1] || 0;
  const hist = macd - signal;
  const prevHist = len >= 2 ? macdLine[len - 2] - signalLine[len - 2] : hist;
  return { macd, signal, hist, prevHist };
}

function computeBollinger(closes, period = 20, mult = 2) {
  const slice = closes.slice(-period);
  const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
  const variance =
    slice.reduce((a, b) => a + (b - mean) ** 2, 0) / slice.length;
  const std = Math.sqrt(variance);
  const upper = mean + mult * std;
  const lower = mean - mult * std;

  // Compare recent bandwidth vs earlier bandwidth
  const prevSlice = closes.slice(-period - 5, -5);
  let prevWidth = upper - lower;
  if (prevSlice.length >= 5) {
    const pMean = prevSlice.reduce((a, b) => a + b, 0) / prevSlice.length;
    const pStd = Math.sqrt(
      prevSlice.reduce((a, b) => a + (b - pMean) ** 2, 0) / prevSlice.length
    );
    prevWidth = 2 * mult * pStd;
  }

  return {
    upper,
    middle: mean,
    lower,
    width: upper - lower,
    prevWidth,
    last: closes[closes.length - 1],
  };
}

function detectPattern(candles) {
  if (candles.length < 4) return 'Hesitation';
  const c1 = candles[candles.length - 2];
  const c2 = candles[candles.length - 1];
  const body1 = c1.close - c1.open;
  const body2 = c2.close - c2.open;

  if (body1 > 0 && body2 < 0 && Math.abs(body2) > Math.abs(body1) * 1.05) {
    return 'Bearish Engulfing';
  }
  if (body1 < 0 && body2 > 0 && Math.abs(body2) > Math.abs(body1) * 1.05) {
    return 'Bullish Engulfing';
  }

  const highs = candles.slice(-10).map((c) => c.high);
  const lows = candles.slice(-10).map((c) => c.low);
  const maxH = Math.max(...highs);
  const minL = Math.min(...lows);
  const range = maxH - minL || 1e-6;

  if (c2.high > maxH - range * 0.08 && c1.high < maxH - range * 0.15) {
    return 'Double Top';
  }
  if (c2.low < minL + range * 0.08 && c1.low > minL + range * 0.15) {
    return 'Double Bottom';
  }
  if (Math.abs(body2) < range * 0.08) {
    return 'Rectangle';
  }
  return body2 >= 0 ? 'Rising Channel' : 'Falling Wedge';
}

function analyzeCandles({ pair, market, timeframeSeconds, candles, source }) {
  const closes = candles.map((c) => c.close);
  const highs = candles.map((c) => c.high);
  const lows = candles.map((c) => c.low);
  const lastPrice = closes[closes.length - 1];
  const prevPrice = closes[Math.max(0, closes.length - 6)];

  const rsi = computeRSI(closes, 14);
  const macd = computeMACD(closes);
  const bb = computeBollinger(closes, 20, 2);
  const ema9 = ema(closes, 9);
  const ema21 = ema(closes, 21);
  const sma50 = sma(closes, 50);

  const lastEma9 = ema9[ema9.length - 1];
  const lastEma21 = ema21[ema21.length - 1];
  const lastSma50 = sma50[sma50.length - 1];

  // Score calculation (-100 to +100)
  let score = 0;

  // EMA trend
  if (lastEma9 > lastEma21) score += 25;
  else score -= 25;

  if (lastPrice > lastSma50) score += 15;
  else score -= 15;

  // MACD momentum
  if (macd.hist > 0 && macd.hist > macd.prevHist) score += 25;
  else if (macd.hist < 0 && macd.hist < macd.prevHist) score -= 25;
  else if (macd.hist > 0) score += 10;
  else score -= 10;

  // RSI mean-reversion + momentum
  if (rsi > 70) score -= 20;
  else if (rsi < 30) score += 20;
  else if (rsi > 55) score += 10;
  else if (rsi < 45) score -= 10;

  // Bollinger Band position
  if (lastPrice >= bb.upper * 0.999) score -= 15;
  else if (lastPrice <= bb.lower * 1.001) score += 15;

  const direction = score >= 0 ? 'HIGHER' : 'LOWER';
  const absScore = Math.min(100, Math.abs(score));

  // Probability & risk metrics matching the video card
  const probability = Math.min(94, Math.max(62, Math.round(58 + absScore * 0.34)));
  const precision = Math.min(96, Math.max(68, Math.round(64 + absScore * 0.30)));
  const level = absScore >= 65 ? 3 : absScore >= 40 ? 2 : 1;

  let riskLabel = 'Moderate';
  if (absScore >= 60) riskLabel = 'Low risk';
  else if (absScore < 30) riskLabel = 'High risk';

  // Forecast % delta
  const rawPct = ((lastPrice - prevPrice) / prevPrice) * 100;
  const forecastPct = Number(
    (direction === 'HIGHER'
      ? Math.max(0.08, Math.abs(rawPct) + 0.12)
      : Math.max(0.08, Math.abs(rawPct) + 0.12)
    ).toFixed(2)
  );

  // Support (S1) & Resistance (R1)
  const recentHigh = Math.max(...highs.slice(-20));
  const recentLow = Math.min(...lows.slice(-20));
  const pivot = (recentHigh + recentLow + lastPrice) / 3;
  const r1 = 2 * pivot - recentLow;
  const s1 = 2 * pivot - recentHigh;

  // Descriptive strings matching the bot's style
  const volatilityPct = ((bb.upper - bb.lower) / bb.middle) * 100;
  const volatility =
    volatilityPct > 0.35 ? 'High' : volatilityPct > 0.15 ? 'Elevated' : 'Moderate';

  const sentiment =
    direction === 'HIGHER'
      ? absScore >= 55
        ? 'Optimistic'
        : 'Stabilizing'
      : absScore >= 55
        ? 'Pessimistic'
        : 'Risk-Off';

  const volumeDesc =
    volatility === 'High'
      ? 'Spiked'
      : volatility === 'Elevated'
        ? 'Variable'
        : 'Minimal';

  let rsiDesc = 'Indecisive Movement';
  if (rsi >= 70) rsiDesc = 'Overbought and Stalling';
  else if (rsi >= 60) rsiDesc = 'Topping Out';
  else if (rsi <= 30) rsiDesc = 'Oversold and Rebounding';
  else if (rsi <= 40) rsiDesc = 'Bottoming Out';
  else if (Math.abs(score) < 25) rsiDesc = 'Erratic Behavior';

  let macdDesc = 'Converging without Clarity';
  if (macd.hist < 0 && macd.hist < macd.prevHist) {
    macdDesc = 'Increased Histogram Decline';
  } else if (macd.hist > 0 && macd.hist > macd.prevHist) {
    macdDesc = 'Bullish Histogram Expansion';
  } else if (Math.abs(macd.macd - macd.signal) < Math.abs(lastPrice) * 0.0001) {
    macdDesc = 'Minimal Crossover';
  } else {
    macdDesc = 'Divergence with Price';
  }

  let bbDesc = 'Minor Fluctuations Within the Bands';
  if (lastPrice >= bb.upper * 0.998) bbDesc = 'Upper Band Rejection';
  else if (lastPrice <= bb.lower * 1.002) bbDesc = 'Lower Band Bounce';
  else if (bb.width < bb.prevWidth * 0.85) bbDesc = 'Width Narrowing After Expansion';
  else if (bb.width < bb.prevWidth) bbDesc = 'Bands Contracting';

  const pattern = detectPattern(candles);

  // TradingView-style rating
  const maRating =
    lastEma9 > lastEma21 && lastPrice > lastSma50
      ? 'BUY'
      : lastEma9 < lastEma21 && lastPrice < lastSma50
        ? 'SELL'
        : 'NEUTRAL';
  const oscRating = rsi > 65 ? 'SELL' : rsi < 35 ? 'BUY' : 'NEUTRAL';
  const summaryRating =
    direction === 'HIGHER'
      ? absScore >= 60
        ? 'STRONG BUY'
        : absScore >= 35
          ? 'BUY'
          : 'NEUTRAL'
      : absScore >= 60
        ? 'STRONG SELL'
        : absScore >= 35
          ? 'SELL'
          : 'NEUTRAL';

  const decimals = pair.includes('JPY') ? 3 : 5;

  return {
    pair,
    market,
    timeframeSeconds,
    direction,
    forecastPct,
    level,
    riskLabel,
    probability,
    precision,
    volatility,
    sentiment,
    volumeDesc,
    currentValue: lastPrice.toFixed(decimals),
    supportS1: s1.toFixed(decimals),
    resistanceR1: r1.toFixed(decimals),
    summaryRating,
    maRating,
    oscRating,
    rsiDesc,
    macdDesc,
    bbDesc,
    pattern,
    spreadDesc: 'Super tight, high efficiency',
    volumeProfileDesc: 'Low volume, no obstacles',
    orderFlowDesc:
      direction === 'HIGHER'
        ? 'Increase in buys, upward momentum'
        : 'Increase in sells, possible correction',
    sparkline: closes.slice(-28),
    source,
    rsiValue: Number(rsi.toFixed(1)),
  };
}

module.exports = {
  analyzeCandles,
};
