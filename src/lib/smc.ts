import type {
  Candle,
  FairValueGap,
  LiquidityPool,
  OrderBlock,
  SmcAnalysis,
  StructureEvent,
  SwingPoint,
} from '../types/trading';

export function analyzeSmcStructure(candles: Candle[], latestAtr: number | null): SmcAnalysis {
  const len = candles.length;
  if (len < 15) {
    const last = candles[len - 1];
    const price = last?.close ?? 0;
    return {
      bias: 'NETRAL',
      swings: [],
      events: [],
      lastEvent: null,
      orderBlocks: [],
      fvgs: [],
      liquidityPools: [],
      dealingRangeHigh: price,
      dealingRangeLow: price,
      equilibrium: price,
      zonePosition: 'EQUILIBRIUM',
    };
  }

  const pivotLen = 3;
  const swings: SwingPoint[] = [];

  for (let i = pivotLen; i < len - pivotLen; i++) {
    const curr = candles[i];
    let isSwingHigh = true;
    let isSwingLow = true;

    for (let j = i - pivotLen; j <= i + pivotLen; j++) {
      if (j === i) continue;
      if (candles[j].high >= curr.high) isSwingHigh = false;
      if (candles[j].low <= curr.low) isSwingLow = false;
    }

    if (isSwingHigh) {
      swings.push({ index: i, time: curr.time, price: curr.high, type: 'HIGH' });
    }
    if (isSwingLow) {
      swings.push({ index: i, time: curr.time, price: curr.low, type: 'LOW' });
    }
  }

  // Detect BOS & CHoCH chronologically
  const events: StructureEvent[] = [];
  const orderBlocks: OrderBlock[] = [];
  let trend: 'BULLISH' | 'BEARISH' | 'NETRAL' = 'NETRAL';
  let activeHigh: SwingPoint | null = null;
  let activeLow: SwingPoint | null = null;
  let brokenHighIdx = -1;
  let brokenLowIdx = -1;

  for (let i = 0; i < len; i++) {
    for (const s of swings) {
      if (s.index === i) {
        if (s.type === 'HIGH') activeHigh = s;
        else activeLow = s;
      }
    }

    const c = candles[i];
    if (activeHigh && activeHigh.index !== brokenHighIdx && i > activeHigh.index && c.close > activeHigh.price) {
      const eventType: 'BOS' | 'CHoCH' = trend === 'BEARISH' ? 'CHoCH' : 'BOS';
      events.push({
        index: i,
        time: c.time,
        type: eventType,
        direction: 'BULLISH',
        level: activeHigh.price,
      });
      trend = 'BULLISH';
      brokenHighIdx = activeHigh.index;

      // Find last bearish candle between activeHigh.index and i as Bullish Order Block
      for (let k = i - 1; k >= Math.max(0, activeHigh.index - 2); k--) {
        if (candles[k].close < candles[k].open) {
          const obTop = candles[k].high;
          const obBottom = candles[k].low;
          let mitigated = false;
          for (let m = i + 1; m < len; m++) {
            if (candles[m].close < obBottom) {
              mitigated = true;
              break;
            }
          }
          orderBlocks.push({
            id: `bull-ob-${k}`,
            type: 'BULLISH',
            startIndex: k,
            time: candles[k].time,
            top: obTop,
            bottom: obBottom,
            mitigated,
          });
          break;
        }
      }
    }

    if (activeLow && activeLow.index !== brokenLowIdx && i > activeLow.index && c.close < activeLow.price) {
      const eventType: 'BOS' | 'CHoCH' = trend === 'BULLISH' ? 'CHoCH' : 'BOS';
      events.push({
        index: i,
        time: c.time,
        type: eventType,
        direction: 'BEARISH',
        level: activeLow.price,
      });
      trend = 'BEARISH';
      brokenLowIdx = activeLow.index;

      // Find last bullish candle between activeLow.index and i as Bearish Order Block
      for (let k = i - 1; k >= Math.max(0, activeLow.index - 2); k--) {
        if (candles[k].close > candles[k].open) {
          const obTop = candles[k].high;
          const obBottom = candles[k].low;
          let mitigated = false;
          for (let m = i + 1; m < len; m++) {
            if (candles[m].close > obTop) {
              mitigated = true;
              break;
            }
          }
          orderBlocks.push({
            id: `bear-ob-${k}`,
            type: 'BEARISH',
            startIndex: k,
            time: candles[k].time,
            top: obTop,
            bottom: obBottom,
            mitigated,
          });
          break;
        }
      }
    }
  }

  // Detect Fair Value Gaps (FVG) over recent 100 candles
  const fvgs: FairValueGap[] = [];
  const fvgStart = Math.max(2, len - 100);
  const minGap = (latestAtr ?? 0) * 0.15;

  for (let i = fvgStart; i < len; i++) {
    const cPrev2 = candles[i - 2];
    const cCurr = candles[i];

    // Bullish FVG: cCurr.low > cPrev2.high
    if (cCurr.low > cPrev2.high && cCurr.low - cPrev2.high >= minGap) {
      const top = cCurr.low;
      const bottom = cPrev2.high;
      let filled = false;
      for (let m = i + 1; m < len; m++) {
        if (candles[m].low <= bottom) {
          filled = true;
          break;
        }
      }
      fvgs.push({
        id: `bull-fvg-${i}`,
        type: 'BULLISH',
        index: i - 1,
        time: candles[i - 1].time,
        top,
        bottom,
        filled,
      });
    }

    // Bearish FVG: cCurr.high < cPrev2.low
    if (cCurr.high < cPrev2.low && cPrev2.low - cCurr.high >= minGap) {
      const top = cPrev2.low;
      const bottom = cCurr.high;
      let filled = false;
      for (let m = i + 1; m < len; m++) {
        if (candles[m].high >= top) {
          filled = true;
          break;
        }
      }
      fvgs.push({
        id: `bear-fvg-${i}`,
        type: 'BEARISH',
        index: i - 1,
        time: candles[i - 1].time,
        top,
        bottom,
        filled,
      });
    }
  }

  // Liquidity Pools (EQH / EQL)
  const liquidityPools: LiquidityPool[] = [];
  const atrTolerance = (latestAtr ?? candles[len - 1].close * 0.002) * 0.4;
  const recentHighs = swings.filter((s) => s.type === 'HIGH').slice(-6);
  const recentLows = swings.filter((s) => s.type === 'LOW').slice(-6);

  for (let i = 0; i < recentHighs.length - 1; i++) {
    const a = recentHighs[i];
    const b = recentHighs[i + 1];
    if (Math.abs(a.price - b.price) <= atrTolerance) {
      const level = Math.max(a.price, b.price);
      const swept = candles.slice(b.index + 1).some((c) => c.high > level && c.close <= level);
      liquidityPools.push({ type: 'EQH', level, swept, time: b.time });
    }
  }

  for (let i = 0; i < recentLows.length - 1; i++) {
    const a = recentLows[i];
    const b = recentLows[i + 1];
    if (Math.abs(a.price - b.price) <= atrTolerance) {
      const level = Math.min(a.price, b.price);
      const swept = candles.slice(b.index + 1).some((c) => c.low < level && c.close >= level);
      liquidityPools.push({ type: 'EQL', level, swept, time: b.time });
    }
  }

  // Dealing Range (last 50 candles high/low or recent swings)
  const lookbackCandles = candles.slice(-50);
  let dealingRangeHigh = -Infinity;
  let dealingRangeLow = Infinity;
  for (const c of lookbackCandles) {
    if (c.high > dealingRangeHigh) dealingRangeHigh = c.high;
    if (c.low < dealingRangeLow) dealingRangeLow = c.low;
  }
  const equilibrium = (dealingRangeHigh + dealingRangeLow) / 2;
  const currentClose = candles[len - 1].close;
  const rangeSpan = Math.max(dealingRangeHigh - dealingRangeLow, 1e-9);
  const ratio = (currentClose - dealingRangeLow) / rangeSpan;

  let zonePosition: 'PREMIUM' | 'DISCOUNT' | 'EQUILIBRIUM' = 'EQUILIBRIUM';
  if (ratio >= 0.58) zonePosition = 'PREMIUM';
  else if (ratio <= 0.42) zonePosition = 'DISCOUNT';

  const activeObs = orderBlocks.filter((ob) => !ob.mitigated).slice(-4);
  const fallbackObs = activeObs.length > 0 ? activeObs : orderBlocks.slice(-3);

  const activeFvgs = fvgs.filter((f) => !f.filled).slice(-5);
  const fallbackFvgs = activeFvgs.length > 0 ? activeFvgs : fvgs.slice(-4);

  return {
    bias: trend,
    swings: swings.slice(-16),
    events: events.slice(-8),
    lastEvent: events.length > 0 ? events[events.length - 1] : null,
    orderBlocks: fallbackObs,
    fvgs: fallbackFvgs,
    liquidityPools: liquidityPools.slice(-4),
    dealingRangeHigh,
    dealingRangeLow,
    equilibrium,
    zonePosition,
  };
}
