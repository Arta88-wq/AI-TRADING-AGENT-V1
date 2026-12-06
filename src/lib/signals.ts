import type {
  BboQuote,
  Candle,
  ConfluenceFactor,
  IndicatorSeries,
  SmcAnalysis,
  SymbolCode,
  TimeframeCode,
  TradingSignal,
} from '../types/trading';
import { formatPrice, getPipSize } from './indicators';

export function generateTradingSignal(
  symbol: SymbolCode,
  timeframe: TimeframeCode,
  candles: Candle[],
  indicators: IndicatorSeries,
  smc: SmcAnalysis,
  bbo: BboQuote | null
): TradingSignal {
  const latest = candles[candles.length - 1];
  const price = latest.close;
  const { ema20, ema50, ema200, rsi14, macdHist, atr14 } = indicators.latest;
  const bboMid = bbo ? (bbo.bid + bbo.ask) / 2 : null;
  const basisTolerance = (atr14 ?? price * 0.002) * 0.5;
  const referenceEntry =
    bboMid !== null && Math.abs(bboMid - price) <= basisTolerance ? bboMid : price;

  let bullishScore = 0;
  let bearishScore = 0;
  const factors: ConfluenceFactor[] = [];

  // 1. Trend EMA Alignment
  if (ema20 !== null && ema50 !== null) {
    if (price > ema20 && ema20 > ema50 && (ema200 === null || ema50 > ema200)) {
      bullishScore += 2;
      factors.push({
        name: 'Tren EMA (20/50/200)',
        status: 'BULLISH',
        detail: `Harga (${formatPrice(symbol, price)}) di atas struktur EMA naik`,
      });
    } else if (price < ema20 && ema20 < ema50 && (ema200 === null || ema50 < ema200)) {
      bearishScore += 2;
      factors.push({
        name: 'Tren EMA (20/50/200)',
        status: 'BEARISH',
        detail: `Harga (${formatPrice(symbol, price)}) di bawah struktur EMA turun`,
      });
    } else if (price > ema50) {
      bullishScore += 1;
      factors.push({
        name: 'Tren EMA (20/50/200)',
        status: 'BULLISH',
        detail: `Harga bertahan di atas EMA 50 (${formatPrice(symbol, ema50)})`,
      });
    } else if (price < ema50) {
      bearishScore += 1;
      factors.push({
        name: 'Tren EMA (20/50/200)',
        status: 'BEARISH',
        detail: `Harga tertahan di bawah EMA 50 (${formatPrice(symbol, ema50)})`,
      });
    } else {
      factors.push({
        name: 'Tren EMA (20/50/200)',
        status: 'NETRAL',
        detail: 'EMA masih mendatar / konsolidasi',
      });
    }
  }

  // 2. SMC Market Structure (BOS / CHoCH)
  if (smc.bias === 'BULLISH') {
    bullishScore += 2;
    factors.push({
      name: 'Struktur SMC/ICT',
      status: 'BULLISH',
      detail: smc.lastEvent
        ? `${smc.lastEvent.type} Bullish terkonfirmasi di ${formatPrice(symbol, smc.lastEvent.level)}`
        : 'Bias struktur mengarah naik',
    });
  } else if (smc.bias === 'BEARISH') {
    bearishScore += 2;
    factors.push({
      name: 'Struktur SMC/ICT',
      status: 'BEARISH',
      detail: smc.lastEvent
        ? `${smc.lastEvent.type} Bearish terkonfirmasi di ${formatPrice(symbol, smc.lastEvent.level)}`
        : 'Bias struktur mengarah turun',
    });
  } else {
    factors.push({
      name: 'Struktur SMC/ICT',
      status: 'NETRAL',
      detail: 'Belum ada BOS/CHoCH dominan pada rentang terbaru',
    });
  }

  // 3. RSI (14) Momentum
  if (rsi14 !== null) {
    if (rsi14 >= 50 && rsi14 <= 68) {
      bullishScore += 1;
      factors.push({
        name: 'Momentum RSI (14)',
        status: 'BULLISH',
        detail: `RSI ${rsi14.toFixed(1)} menunjukkan momentum naik sehat`,
      });
    } else if (rsi14 <= 50 && rsi14 >= 32) {
      bearishScore += 1;
      factors.push({
        name: 'Momentum RSI (14)',
        status: 'BEARISH',
        detail: `RSI ${rsi14.toFixed(1)} menunjukkan tekanan jual sehat`,
      });
    } else if (rsi14 > 70) {
      bearishScore += 1;
      factors.push({
        name: 'Momentum RSI (14)',
        status: 'BEARISH',
        detail: `RSI ${rsi14.toFixed(1)} overbought (waspada pullback)`,
      });
    } else if (rsi14 < 30) {
      bullishScore += 1;
      factors.push({
        name: 'Momentum RSI (14)',
        status: 'BULLISH',
        detail: `RSI ${rsi14.toFixed(1)} oversold (potensi pantulan)`,
      });
    }
  }

  // 4. MACD (12, 26, 9) Histogram
  if (macdHist !== null) {
    if (macdHist > 0) {
      bullishScore += 1;
      factors.push({
        name: 'MACD (12, 26, 9)',
        status: 'BULLISH',
        detail: `Histogram positif (${macdHist.toFixed(symbol === 'USD/JPY' ? 3 : 5)})`,
      });
    } else if (macdHist < 0) {
      bearishScore += 1;
      factors.push({
        name: 'MACD (12, 26, 9)',
        status: 'BEARISH',
        detail: `Histogram negatif (${macdHist.toFixed(symbol === 'USD/JPY' ? 3 : 5)})`,
      });
    } else {
      factors.push({
        name: 'MACD (12, 26, 9)',
        status: 'NETRAL',
        detail: 'Histogram tepat di garis nol',
      });
    }
  }

  // 5. Order Block & Fair Value Gap Proximity + Discount/Premium
  const atr = atr14 ?? Math.abs(latest.high - latest.low);
  const nearBullZone =
    smc.orderBlocks.some((ob) => ob.type === 'BULLISH' && !ob.mitigated && price >= ob.bottom - atr && price <= ob.top + atr * 1.5) ||
    smc.fvgs.some((f) => f.type === 'BULLISH' && !f.filled && price >= f.bottom - atr && price <= f.top + atr * 1.5);
  const nearBearZone =
    smc.orderBlocks.some((ob) => ob.type === 'BEARISH' && !ob.mitigated && price <= ob.top + atr && price >= ob.bottom - atr * 1.5) ||
    smc.fvgs.some((f) => f.type === 'BEARISH' && !f.filled && price <= f.top + atr && price >= f.bottom - atr * 1.5);

  if (nearBullZone || smc.zonePosition === 'DISCOUNT') {
    bullishScore += 1;
    factors.push({
      name: 'Zona OB / FVG & Equilibrium',
      status: 'BULLISH',
      detail: nearBullZone
        ? 'Harga berada di sekitar Bullish OB/FVG'
        : `Harga di area Discount (< ${formatPrice(symbol, smc.equilibrium)})`,
    });
  } else if (nearBearZone || smc.zonePosition === 'PREMIUM') {
    bearishScore += 1;
    factors.push({
      name: 'Zona OB / FVG & Equilibrium',
      status: 'BEARISH',
      detail: nearBearZone
        ? 'Harga berada di sekitar Bearish OB/FVG'
        : `Harga di area Premium (> ${formatPrice(symbol, smc.equilibrium)})`,
    });
  } else {
    factors.push({
      name: 'Zona OB / FVG & Equilibrium',
      status: 'NETRAL',
      detail: `Harga di sekitar titik Equilibrium (${formatPrice(symbol, smc.equilibrium)})`,
    });
  }

  // Decide Action (Selective / Balanced style matching starter strategy)
  let action: 'BUY' | 'SELL' | 'WAIT' = 'WAIT';
  if (bullishScore >= 4 && bullishScore - bearishScore >= 2 && (rsi14 === null || rsi14 < 72)) {
    action = 'BUY';
  } else if (bearishScore >= 4 && bearishScore - bullishScore >= 2 && (rsi14 === null || rsi14 > 28)) {
    action = 'SELL';
  }

  const maxScore = Math.max(bullishScore, bearishScore);
  const conviction: 'Tinggi' | 'Sedang' | 'Rendah' =
    action !== 'WAIT' && maxScore >= 6 ? 'Tinggi' : action !== 'WAIT' ? 'Sedang' : 'Rendah';

  const pipSize = getPipSize(symbol);
  let sl: number | null = null;
  let tp1: number | null = null;
  let tp2: number | null = null;
  let rr1: number | null = null;
  let rr2: number | null = null;
  let slDistancePips: number | null = null;

  if (action === 'BUY') {
    const recentLow = smc.swings.filter((s) => s.type === 'LOW').slice(-1)[0]?.price;
    const rawSl = recentLow && recentLow < referenceEntry
      ? recentLow - atr * 0.6
      : referenceEntry - atr * 1.6;
    const minDist = atr * 1.1;
    const maxDist = atr * 2.8;
    const clampedDist = Math.min(maxDist, Math.max(minDist, referenceEntry - rawSl));
    sl = referenceEntry - clampedDist;
    tp1 = referenceEntry + clampedDist * 1.5;
    tp2 = referenceEntry + clampedDist * 2.8;
    rr1 = 1.5;
    rr2 = 2.8;
    slDistancePips = Number((clampedDist / pipSize).toFixed(1));
  } else if (action === 'SELL') {
    const recentHigh = smc.swings.filter((s) => s.type === 'HIGH').slice(-1)[0]?.price;
    const rawSl = recentHigh && recentHigh > referenceEntry
      ? recentHigh + atr * 0.6
      : referenceEntry + atr * 1.6;
    const minDist = atr * 1.1;
    const maxDist = atr * 2.8;
    const clampedDist = Math.min(maxDist, Math.max(minDist, rawSl - referenceEntry));
    sl = referenceEntry + clampedDist;
    tp1 = referenceEntry - clampedDist * 1.5;
    tp2 = referenceEntry - clampedDist * 2.8;
    rr1 = 1.5;
    rr2 = 2.8;
    slDistancePips = Number((clampedDist / pipSize).toFixed(1));
  }

  const summary =
    action === 'BUY'
      ? `Konfluensi BUY (${bullishScore}/7 poin): Struktur & momentum mendukung kelanjutan naik. Validasi spread sebelum eksekusi manual di MT5.`
      : action === 'SELL'
        ? `Konfluensi SELL (${bearishScore}/7 poin): Struktur & momentum mendukung penurunan. Tunggu konfirmasi candle di MT5.`
        : `WAIT / Observasi: Konfluensi belum searah (Bull ${bullishScore} vs Bear ${bearishScore}). Tunggu breakout/retest struktur di ${formatPrice(symbol, smc.equilibrium)}.`;

  return {
    symbol,
    timeframe,
    action,
    conviction,
    entry: referenceEntry,
    sl,
    tp1,
    tp2,
    rr1,
    rr2,
    slDistancePips,
    bullishScore,
    bearishScore,
    summary,
    factors,
    generatedAt: new Date().toISOString(),
  };
}
