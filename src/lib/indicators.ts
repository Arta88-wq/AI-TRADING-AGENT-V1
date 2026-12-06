import type { Candle, IndicatorSeries, SymbolCode } from '../types/trading';

export function getDigits(symbol: SymbolCode): number {
  if (symbol === 'XAU/USD') return 2;
  if (symbol === 'USD/JPY') return 3;
  return 5;
}

export function getPipSize(symbol: SymbolCode): number {
  if (symbol === 'XAU/USD') return 0.1;
  if (symbol === 'USD/JPY') return 0.01;
  return 0.0001;
}

export function formatPrice(symbol: SymbolCode, value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-';
  return value.toFixed(getDigits(symbol));
}

export function computeEma(values: number[], period: number): Array<number | null> {
  const result: Array<number | null> = new Array(values.length).fill(null);
  if (values.length < period) return result;

  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += values[i];
  }
  let prevEma = sum / period;
  result[period - 1] = prevEma;

  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    prevEma = values[i] * k + prevEma * (1 - k);
    result[i] = prevEma;
  }
  return result;
}

export function computeRsi(closes: number[], period = 14): Array<number | null> {
  const result: Array<number | null> = new Array(closes.length).fill(null);
  if (closes.length <= period) return result;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;
  result[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return result;
}

export function computeMacd(
  closes: number[],
  fast = 12,
  slow = 26,
  signalPeriod = 9
): {
  macdLine: Array<number | null>;
  macdSignal: Array<number | null>;
  macdHist: Array<number | null>;
} {
  const emaFast = computeEma(closes, fast);
  const emaSlow = computeEma(closes, slow);

  const macdLine: Array<number | null> = new Array(closes.length).fill(null);
  const validMacdValues: number[] = [];
  const validMacdIndices: number[] = [];

  for (let i = 0; i < closes.length; i++) {
    const f = emaFast[i];
    const s = emaSlow[i];
    if (f !== null && s !== null) {
      const val = f - s;
      macdLine[i] = val;
      validMacdValues.push(val);
      validMacdIndices.push(i);
    }
  }

  const macdSignal: Array<number | null> = new Array(closes.length).fill(null);
  const macdHist: Array<number | null> = new Array(closes.length).fill(null);
  const rawSignal = computeEma(validMacdValues, signalPeriod);

  for (let j = 0; j < validMacdIndices.length; j++) {
    const origIdx = validMacdIndices[j];
    const sig = rawSignal[j];
    const m = macdLine[origIdx];
    if (sig !== null && m !== null) {
      macdSignal[origIdx] = sig;
      macdHist[origIdx] = m - sig;
    }
  }

  return { macdLine, macdSignal, macdHist };
}

export function computeAtr(candles: Candle[], period = 14): Array<number | null> {
  const result: Array<number | null> = new Array(candles.length).fill(null);
  if (candles.length <= period) return result;

  const trs: number[] = [candles[0].high - candles[0].low];
  for (let i = 1; i < candles.length; i++) {
    const curr = candles[i];
    const prevClose = candles[i - 1].close;
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prevClose),
      Math.abs(curr.low - prevClose)
    );
    trs.push(tr);
  }

  let atrSum = 0;
  for (let i = 1; i <= period; i++) {
    atrSum += trs[i];
  }
  let prevAtr = atrSum / period;
  result[period] = prevAtr;

  for (let i = period + 1; i < candles.length; i++) {
    prevAtr = (prevAtr * (period - 1) + trs[i]) / period;
    result[i] = prevAtr;
  }

  return result;
}

function lastNonNull(arr: Array<number | null>): number | null {
  for (let i = arr.length - 1; i >= 0; i--) {
    const v = arr[i];
    if (v !== null && Number.isFinite(v)) return v;
  }
  return null;
}

export function calculateAllIndicators(candles: Candle[]): IndicatorSeries {
  const closes = candles.map((c) => c.close);
  const ema20 = computeEma(closes, 20);
  const ema50 = computeEma(closes, 50);
  const ema200 = computeEma(closes, 200);
  const rsi14 = computeRsi(closes, 14);
  const { macdLine, macdSignal, macdHist } = computeMacd(closes, 12, 26, 9);
  const atr14 = computeAtr(candles, 14);

  return {
    ema20,
    ema50,
    ema200,
    rsi14,
    macdLine,
    macdSignal,
    macdHist,
    atr14,
    latest: {
      ema20: lastNonNull(ema20),
      ema50: lastNonNull(ema50),
      ema200: lastNonNull(ema200),
      rsi14: lastNonNull(rsi14),
      macdLine: lastNonNull(macdLine),
      macdSignal: lastNonNull(macdSignal),
      macdHist: lastNonNull(macdHist),
      atr14: lastNonNull(atr14),
    },
  };
}
