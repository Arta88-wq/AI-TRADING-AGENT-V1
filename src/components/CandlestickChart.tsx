import React, { useMemo, useState } from 'react';
import { ChevronDown, Maximize2 } from 'lucide-react';
import type { AnalyzedInstrument, SymbolCode, TimeframeCode } from '../types/trading';
import { formatPrice } from '../lib/indicators';
import { InstrumentBadge } from './TradingIcons';

interface CandlestickChartProps {
  instrument: AnalyzedInstrument;
  selectedTf?: TimeframeCode;
  onSelectTf?: (tf: TimeframeCode) => void;
  onSelectSymbol?: (sym: SymbolCode) => void;
  onExpandChart?: () => void;
  compactMode?: boolean;
}

type SubIndicator = 'RSI' | 'MACD';
type CandleZoom = 50 | 90 | 140;

const SYMBOL_LABELS: Record<SymbolCode, string> = {
  'XAU/USD': 'Gold Spot',
  'EUR/USD': 'Euro / US Dollar',
  'GBP/USD': 'Pound / US Dollar',
  'USD/JPY': 'US Dollar / Yen',
};

const TIMEFRAMES: TimeframeCode[] = ['M5', 'M15', 'H1', 'H4', 'D1'];
const SYMBOLS: SymbolCode[] = ['XAU/USD', 'EUR/USD', 'GBP/USD', 'USD/JPY'];

export const CandlestickChart: React.FC<CandlestickChartProps> = ({
  instrument,
  selectedTf,
  onSelectTf,
  onSelectSymbol,
  onExpandChart,
  compactMode = false,
}) => {
  const [zoomCount, setZoomCount] = useState<CandleZoom>(compactMode ? 50 : 90);
  const [showEma, setShowEma] = useState(true);
  const [showOb, setShowOb] = useState(!compactMode);
  const [showFvg, setShowFvg] = useState(!compactMode);
  const [showStructure, setShowStructure] = useState(!compactMode);
  const [showSignalLevels, setShowSignalLevels] = useState(true);
  const [subIndicator, setSubIndicator] = useState<SubIndicator>('RSI');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [pairMenuOpen, setPairMenuOpen] = useState(false);

  const { symbol, candles, indicators, smc, signal, latestClose, prevClose, changePct } = instrument;

  const viewData = useMemo(() => {
    const total = candles.length;
    const start = Math.max(0, total - zoomCount);
    const slice = candles.slice(start);
    return {
      start,
      slice,
      ema20: indicators?.ema20.slice(start) ?? [],
      ema50: indicators?.ema50.slice(start) ?? [],
      ema200: indicators?.ema200.slice(start) ?? [],
      rsi14: indicators?.rsi14.slice(start) ?? [],
      macdLine: indicators?.macdLine.slice(start) ?? [],
      macdSignal: indicators?.macdSignal.slice(start) ?? [],
      macdHist: indicators?.macdHist.slice(start) ?? [],
    };
  }, [candles, indicators, zoomCount]);

  const width = 920;
  const mainHeight = compactMode ? 310 : 365;
  const subHeight = 112;
  const padLeft = 14;
  const padRight = 82;
  const padTop = 16;
  const padBottom = 24;
  const plotW = width - padLeft - padRight;
  const plotH = mainHeight - padTop - padBottom;
  const volZoneH = plotH * 0.18;
  const pricePlotH = plotH - volZoneH;

  const priceBounds = useMemo(() => {
    const slice = viewData.slice;
    if (slice.length === 0) return { min: 0, max: 1 };
    let min = Infinity;
    let max = -Infinity;

    for (let i = 0; i < slice.length; i++) {
      const c = slice[i];
      if (c.low < min) min = c.low;
      if (c.high > max) max = c.high;

      if (showEma) {
        const e20 = viewData.ema20[i];
        const e50 = viewData.ema50[i];
        const e200 = viewData.ema200[i];
        if (e20 !== null && e20 !== undefined) {
          min = Math.min(min, e20);
          max = Math.max(max, e20);
        }
        if (e50 !== null && e50 !== undefined) {
          min = Math.min(min, e50);
          max = Math.max(max, e50);
        }
        if (e200 !== null && e200 !== undefined && !compactMode) {
          min = Math.min(min, e200);
          max = Math.max(max, e200);
        }
      }
    }

    if (showSignalLevels && signal && signal.action !== 'WAIT') {
      if (signal.sl !== null) {
        min = Math.min(min, signal.sl);
        max = Math.max(max, signal.sl);
      }
      if (signal.tp1 !== null) {
        min = Math.min(min, signal.tp1);
        max = Math.max(max, signal.tp1);
      }
    }

    const span = Math.max(max - min, 1e-6);
    return {
      min: min - span * 0.06,
      max: max + span * 0.06,
    };
  }, [viewData, showEma, showSignalLevels, signal, compactMode]);

  const priceToY = (p: number) => {
    const ratio = (p - priceBounds.min) / Math.max(priceBounds.max - priceBounds.min, 1e-9);
    return padTop + pricePlotH - ratio * pricePlotH;
  };

  const count = Math.max(viewData.slice.length, 1);
  const stepX = plotW / count;
  const candleW = Math.max(2.5, Math.min(11, stepX * 0.62));
  const idxToX = (localIdx: number) => padLeft + localIdx * stepX + stepX / 2;

  const buildLinePath = (series: Array<number | null>) => {
    let d = '';
    for (let i = 0; i < series.length; i++) {
      const v = series[i];
      if (v === null || v === undefined || !Number.isFinite(v)) continue;
      const x = idxToX(i);
      const y = priceToY(v);
      d += d === '' ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return d;
  };

  const yTicks = useMemo(() => {
    const ticks: number[] = [];
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      ticks.push(priceBounds.min + ((priceBounds.max - priceBounds.min) * i) / steps);
    }
    return ticks;
  }, [priceBounds]);

  const macdBounds = useMemo(() => {
    let maxAbs = 1e-6;
    for (let i = 0; i < viewData.slice.length; i++) {
      const m = viewData.macdLine[i];
      const s = viewData.macdSignal[i];
      const h = viewData.macdHist[i];
      if (m !== null && m !== undefined) maxAbs = Math.max(maxAbs, Math.abs(m));
      if (s !== null && s !== undefined) maxAbs = Math.max(maxAbs, Math.abs(s));
      if (h !== null && h !== undefined) maxAbs = Math.max(maxAbs, Math.abs(h));
    }
    return maxAbs * 1.15;
  }, [viewData]);

  const activeIdx = hoverIdx !== null && hoverIdx < viewData.slice.length ? hoverIdx : viewData.slice.length - 1;
  const activeCandle = viewData.slice[activeIdx];
  const activeEma20 = viewData.ema20[activeIdx] ?? null;
  const activeEma50 = viewData.ema50[activeIdx] ?? null;
  const activeEma200 = viewData.ema200[activeIdx] ?? null;
  const activeRsi = viewData.rsi14[activeIdx] ?? null;

  const priceDelta =
    latestClose !== null && prevClose !== null ? latestClose - prevClose : null;
  const isPositive = (priceDelta ?? 0) >= 0;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * width;
    if (relX < padLeft || relX > padLeft + plotW) {
      setHoverIdx(null);
      return;
    }
    const idx = Math.floor((relX - padLeft) / stepX);
    if (idx >= 0 && idx < viewData.slice.length) {
      setHoverIdx(idx);
    }
  };

  if (candles.length === 0) {
    return (
      <div className="border border-slate-200 dark:border-[#2B4D78] bg-white dark:bg-[#0D1E36]/90 rounded-2xl p-10 text-center text-sm text-slate-500 dark:text-[#9BB8DC]">
        Memuat data candlestick untuk {symbol}...
      </div>
    );
  }

  const lastCandle = viewData.slice[viewData.slice.length - 1];
  const lastBullish = lastCandle ? lastCandle.close >= lastCandle.open : true;

  return (
    <div className="border border-slate-200 dark:border-[#2B4D78] bg-white dark:bg-gradient-to-br dark:from-[#132B4C]/95 dark:via-[#0B1C34]/95 dark:to-[#0E2442]/95 rounded-2xl overflow-hidden shadow-lg shadow-slate-900/5 dark:shadow-[0_12px_36px_rgba(4,12,24,0.65)]">
      {/* Top Card Header matching reference screenshot */}
      <div className="px-4 sm:px-5 pt-4 pb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex items-center gap-3">
          <InstrumentBadge symbol={symbol} size={34} />
          <div>
            <button
              type="button"
              onClick={() => onSelectSymbol && setPairMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-base sm:text-lg font-bold text-slate-900 dark:text-[#F4F7FC] hover:text-sky-600 dark:hover:text-[#38BDF8] transition-colors"
            >
              <span>{symbol}</span>
              {onSelectSymbol && <ChevronDown className="w-4 h-4 opacity-75" />}
            </button>
            <div className="text-xs text-slate-500 dark:text-[#8FB0D9]">
              {SYMBOL_LABELS[symbol]} · {instrument.source}
            </div>
          </div>

          {pairMenuOpen && onSelectSymbol && (
            <div className="absolute left-0 top-12 z-20 w-44 rounded-xl border border-slate-200 dark:border-[#2B4D78] bg-white dark:bg-[#0D1E36] shadow-xl py-1">
              {SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => {
                    onSelectSymbol(sym);
                    setPairMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-xs font-semibold flex items-center gap-2 hover:bg-slate-100 dark:hover:bg-[#163354] ${
                    sym === symbol ? 'text-sky-600 dark:text-[#38BDF8]' : 'text-slate-700 dark:text-[#F4F7FC]'
                  }`}
                >
                  <InstrumentBadge symbol={sym} size={18} />
                  <span>{sym}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Timeframe Capsule Switcher */}
        {selectedTf && onSelectTf && (
          <div className="flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-[#081629] border border-slate-200 dark:border-[#2B4D78]">
            {TIMEFRAMES.map((tf) => {
              const active = selectedTf === tf;
              return (
                <button
                  key={tf}
                  type="button"
                  onClick={() => onSelectTf(tf)}
                  className={`px-3 py-1 text-xs font-mono font-semibold rounded-full transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-[#1677F8] dark:text-white dark:shadow-[0_0_12px_rgba(22,119,248,0.6)]'
                      : 'text-slate-600 dark:text-[#9BB8DC] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tf}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Price Big Display & Expand Row */}
      <div className="px-4 sm:px-5 pb-3 flex items-center justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-3 font-mono tabular-nums">
          <span className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#F4F7FC] tracking-tight">
            {formatPrice(symbol, latestClose)}
          </span>
          {priceDelta !== null && changePct !== null && (
            <span
              className={`text-xs sm:text-sm font-semibold ${
                isPositive ? 'text-emerald-600 dark:text-[#20D6A0]' : 'text-rose-600 dark:text-[#FF647C]'
              }`}
            >
              {isPositive ? '▲ +' : '▼ '}
              {priceDelta.toFixed(symbol === 'XAU/USD' ? 2 : symbol === 'USD/JPY' ? 3 : 4)} (
              {isPositive ? '+' : ''}
              {changePct.toFixed(2)}%)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!compactMode && (
            <div className="hidden sm:flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-[#081629] border border-slate-200 dark:border-[#244269] rounded-lg">
              {([50, 90, 140] as CandleZoom[]).map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setZoomCount(z)}
                  className={`px-2 py-1 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    zoomCount === z
                      ? 'bg-white dark:bg-[#1677F8] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-[#A5B4CA] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {z}C
                </button>
              ))}
            </div>
          )}
          {onExpandChart && (
            <button
              type="button"
              onClick={onExpandChart}
              aria-label="Perluas grafik SMC"
              className="p-2 rounded-lg border border-slate-200 dark:border-[#2B4D78] bg-slate-50 dark:bg-[#0A1A30] text-slate-600 dark:text-[#9BB8DC] hover:text-slate-900 dark:hover:text-white transition-colors"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Overlay Controls (shown in full Chart view, or cleanly accessible) */}
      {!compactMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-2.5 border-y border-slate-200 dark:border-[#1E3B61] bg-slate-50/70 dark:bg-[#081629]/70">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['EMA 20/50/200', showEma, () => setShowEma((v) => !v)],
                ['Order Block', showOb, () => setShowOb((v) => !v)],
                ['FVG', showFvg, () => setShowFvg((v) => !v)],
                ['BOS / CHoCH', showStructure, () => setShowStructure((v) => !v)],
                ['Entry/SL/TP', showSignalLevels, () => setShowSignalLevels((v) => !v)],
              ] as Array<[string, boolean, () => void]>
            ).map(([label, active, toggle]) => (
              <button
                key={label}
                type="button"
                onClick={toggle}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-[#1677F8]/20 dark:text-[#38BDF8] dark:border-[#38BDF8]/50'
                    : 'text-slate-600 dark:text-[#9BB8DC] border-slate-200 dark:border-[#244269] hover:bg-slate-100 dark:hover:bg-[#142B4A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-[#091628] border border-slate-200 dark:border-[#1E3B61] rounded-lg">
            {(['RSI', 'MACD'] as SubIndicator[]).map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => setSubIndicator(sub)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  subIndicator === sub
                    ? 'bg-white dark:bg-[#1677F8] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-[#A5B4CA] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {sub}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Live OHLCV Crosshair Readout Strip */}
      {!compactMode && activeCandle && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 sm:px-5 py-2 text-xs font-mono border-b border-slate-100 dark:border-[#1B3354] bg-slate-50/70 dark:bg-[#081529] tabular-nums">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-slate-500 dark:text-[#A5B4CA]">{activeCandle.time}</span>
            <span>
              O <strong className="text-slate-900 dark:text-[#F4F7FC]">{formatPrice(symbol, activeCandle.open)}</strong>
            </span>
            <span>
              H <strong className="text-slate-900 dark:text-[#F4F7FC]">{formatPrice(symbol, activeCandle.high)}</strong>
            </span>
            <span>
              L <strong className="text-slate-900 dark:text-[#F4F7FC]">{formatPrice(symbol, activeCandle.low)}</strong>
            </span>
            <span>
              C{' '}
              <strong
                className={
                  activeCandle.close >= activeCandle.open
                    ? 'text-emerald-600 dark:text-[#20D6A0]'
                    : 'text-rose-600 dark:text-[#FF647C]'
                }
              >
                {formatPrice(symbol, activeCandle.close)}
              </strong>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-slate-600 dark:text-[#A5B4CA]">
            <span className="text-amber-600 dark:text-[#F5C451]">EMA20 {formatPrice(symbol, activeEma20)}</span>
            <span className="text-sky-600 dark:text-[#38BDF8]">EMA50 {formatPrice(symbol, activeEma50)}</span>
            <span className="text-violet-600 dark:text-violet-400">EMA200 {formatPrice(symbol, activeEma200)}</span>
            <span>RSI14 {activeRsi !== null ? activeRsi.toFixed(1) : '-'}</span>
          </div>
        </div>
      )}

      {/* Main SVG Candlestick Chart */}
      <div className="mx-3 sm:mx-4 mb-3 rounded-xl overflow-hidden border border-slate-200 dark:border-[#1E3B61] bg-slate-50 dark:bg-[#07172B] select-none">
        <svg
          viewBox={`0 0 ${width} ${mainHeight}`}
          className="w-full h-auto block cursor-crosshair"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <clipPath id="chart-plot-clip">
              <rect x={padLeft} y={padTop} width={plotW} height={plotH} />
            </clipPath>
          </defs>

          {/* Horizontal & Vertical Grid */}
          {yTicks.map((tick, idx) => {
            const y = priceToY(tick);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-[#213B5C]"
                  strokeWidth={1}
                />
                <text
                  x={padLeft + plotW + 8}
                  y={y + 3.5}
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                  className="fill-slate-500 dark:fill-[#8FB0D9]"
                >
                  {formatPrice(symbol, tick)}
                </text>
              </g>
            );
          })}
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const x = padLeft + (plotW * i) / 5;
            return (
              <line
                key={`vg-${i}`}
                x1={x}
                y1={padTop}
                x2={x}
                y2={padTop + plotH}
                stroke="currentColor"
                className="text-slate-200/70 dark:text-[#1A3150]"
                strokeWidth={1}
              />
            );
          })}

          <g clipPath="url(#chart-plot-clip)">
            {/* SMC Fair Value Gaps (FVG) */}
            {showFvg &&
              smc?.fvgs.map((fvg) => {
                const localStart = Math.max(0, fvg.index - viewData.start);
                if (localStart >= viewData.slice.length) return null;
                const x1 = idxToX(localStart);
                const x2 = padLeft + plotW;
                const yTop = priceToY(fvg.top);
                const yBot = priceToY(fvg.bottom);
                const rectH = Math.max(2, yBot - yTop);
                const isBull = fvg.type === 'BULLISH';
                return (
                  <g key={fvg.id}>
                    <rect
                      x={x1}
                      y={yTop}
                      width={Math.max(0, x2 - x1)}
                      height={rectH}
                      fill={isBull ? 'rgba(32, 214, 160, 0.12)' : 'rgba(255, 100, 124, 0.12)'}
                      stroke={isBull ? 'rgba(32, 214, 160, 0.38)' : 'rgba(255, 100, 124, 0.38)'}
                      strokeWidth={0.75}
                      strokeDasharray={fvg.filled ? '3 3' : undefined}
                    />
                    <text
                      x={x2 - 4}
                      y={yTop + 10}
                      textAnchor="end"
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                      fill={isBull ? '#20D6A0' : '#FF647C'}
                    >
                      {isBull ? 'Bull FVG' : 'Bear FVG'}
                    </text>
                  </g>
                );
              })}

            {/* SMC Order Blocks (OB) */}
            {showOb &&
              smc?.orderBlocks.map((ob) => {
                const localStart = Math.max(0, ob.startIndex - viewData.start);
                if (localStart >= viewData.slice.length) return null;
                const x1 = idxToX(localStart);
                const x2 = padLeft + plotW;
                const yTop = priceToY(ob.top);
                const yBot = priceToY(ob.bottom);
                const rectH = Math.max(3, yBot - yTop);
                const isBull = ob.type === 'BULLISH';
                return (
                  <g key={ob.id}>
                    <rect
                      x={x1}
                      y={yTop}
                      width={Math.max(0, x2 - x1)}
                      height={rectH}
                      fill={isBull ? 'rgba(56, 189, 248, 0.14)' : 'rgba(245, 196, 81, 0.14)'}
                      stroke={isBull ? 'rgba(56, 189, 248, 0.5)' : 'rgba(245, 196, 81, 0.5)'}
                      strokeWidth={1}
                    />
                    <text
                      x={x1 + 4}
                      y={yTop + 10}
                      fontSize="9"
                      fontFamily="JetBrains Mono, monospace"
                      fill={isBull ? '#38BDF8' : '#F5C451'}
                    >
                      {isBull ? 'Bull OB' : 'Bear OB'}
                    </text>
                  </g>
                );
              })}

            {/* SMC Structure BOS / CHoCH + Equilibrium */}
            {showStructure && smc && (
              <g>
                <line
                  x1={padLeft}
                  y1={priceToY(smc.equilibrium)}
                  x2={padLeft + plotW}
                  y2={priceToY(smc.equilibrium)}
                  stroke="rgba(148, 163, 184, 0.45)"
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
                <text
                  x={padLeft + 6}
                  y={priceToY(smc.equilibrium) - 4}
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                  className="fill-slate-400"
                >
                  EQ 50% ({formatPrice(symbol, smc.equilibrium)})
                </text>

                {smc.events.slice(-4).map((ev, i) => {
                  const localIdx = ev.index - viewData.start;
                  if (localIdx < 0 || localIdx >= viewData.slice.length) return null;
                  const x = idxToX(localIdx);
                  const y = priceToY(ev.level);
                  const isBull = ev.direction === 'BULLISH';
                  return (
                    <g key={`${ev.type}-${ev.index}-${i}`}>
                      <line
                        x1={Math.max(padLeft, x - stepX * 8)}
                        y1={y}
                        x2={x}
                        y2={y}
                        stroke={isBull ? '#20D6A0' : '#FF647C'}
                        strokeWidth={1.2}
                        strokeDasharray="3 2"
                      />
                      <text
                        x={x}
                        y={isBull ? y - 5 : y + 11}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                        fill={isBull ? '#20D6A0' : '#FF647C'}
                      >
                        {ev.type}
                      </text>
                    </g>
                  );
                })}
              </g>
            )}

            {/* Volume Histogram (bottom 18% of plot, range fallback if volume == 0) */}
            {(() => {
              const maxVol = viewData.slice.reduce(
                (m, c) => Math.max(m, c.volume > 0 ? c.volume : Math.abs(c.high - c.low)),
                0
              );
              if (maxVol <= 0) return null;
              const maxBarH = volZoneH * 0.92;
              return viewData.slice.map((c, idx) => {
                const v = c.volume > 0 ? c.volume : Math.abs(c.high - c.low);
                const barH = Math.max(2, (v / maxVol) * maxBarH);
                const x = idxToX(idx);
                const isUp = c.close >= c.open;
                return (
                  <rect
                    key={`vol-${idx}`}
                    x={x - candleW / 2}
                    y={padTop + plotH - barH}
                    width={candleW}
                    height={barH}
                    rx={0.5}
                    fill={isUp ? 'rgba(32, 214, 160, 0.55)' : 'rgba(255, 100, 124, 0.55)'}
                  />
                );
              });
            })()}

            {/* Candlesticks */}
            {viewData.slice.map((c, idx) => {
              const x = idxToX(idx);
              const isUp = c.close >= c.open;
              const yHigh = priceToY(c.high);
              const yLow = priceToY(c.low);
              const yOpen = priceToY(c.open);
              const yClose = priceToY(c.close);
              const bodyTop = Math.min(yOpen, yClose);
              const bodyH = Math.max(2, Math.abs(yClose - yOpen));
              const color = isUp ? '#20D6A0' : '#FF647C';

              return (
                <g key={c.timestamp + '-' + idx}>
                  <line x1={x} y1={yHigh} x2={x} y2={yLow} stroke={color} strokeWidth={1.3} />
                  <rect
                    x={x - candleW / 2}
                    y={bodyTop}
                    width={candleW}
                    height={bodyH}
                    fill={color}
                    rx={0.6}
                  />
                </g>
              );
            })}

            {/* EMA Overlays */}
            {showEma && (
              <g fill="none">
                {!compactMode && (
                  <path d={buildLinePath(viewData.ema200)} stroke="#A855F7" strokeWidth={1.5} opacity={0.85} />
                )}
                <path d={buildLinePath(viewData.ema50)} stroke="#38BDF8" strokeWidth={1.7} opacity={0.95} />
                <path d={buildLinePath(viewData.ema20)} stroke="#F5C451" strokeWidth={1.6} opacity={0.95} />
              </g>
            )}

            {/* Signal Entry / SL / TP Lines */}
            {showSignalLevels && signal && signal.action !== 'WAIT' && (
              <g>
                <line
                  x1={padLeft}
                  y1={priceToY(signal.entry)}
                  x2={padLeft + plotW}
                  y2={priceToY(signal.entry)}
                  stroke="#38BDF8"
                  strokeWidth={1.2}
                  strokeDasharray="5 3"
                />
                {signal.sl !== null && (
                  <line
                    x1={padLeft}
                    y1={priceToY(signal.sl)}
                    x2={padLeft + plotW}
                    y2={priceToY(signal.sl)}
                    stroke="#FF647C"
                    strokeWidth={1.2}
                    strokeDasharray="4 3"
                  />
                )}
                {signal.tp1 !== null && (
                  <line
                    x1={padLeft}
                    y1={priceToY(signal.tp1)}
                    x2={padLeft + plotW}
                    y2={priceToY(signal.tp1)}
                    stroke="#20D6A0"
                    strokeWidth={1.2}
                    strokeDasharray="4 3"
                  />
                )}
              </g>
            )}

            {/* Hover Crosshair */}
            {hoverIdx !== null && activeCandle && (
              <g>
                <line
                  x1={idxToX(hoverIdx)}
                  y1={padTop}
                  x2={idxToX(hoverIdx)}
                  y2={padTop + plotH}
                  stroke="currentColor"
                  className="text-slate-400/60"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                <line
                  x1={padLeft}
                  y1={priceToY(activeCandle.close)}
                  x2={padLeft + plotW}
                  y2={priceToY(activeCandle.close)}
                  stroke="currentColor"
                  className="text-slate-400/50"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
              </g>
            )}
          </g>

          {/* Highlighted Current Close Price Badge on Right Y-Axis */}
          {latestClose !== null && (
            <g>
              <line
                x1={padLeft}
                y1={priceToY(latestClose)}
                x2={padLeft + plotW}
                y2={priceToY(latestClose)}
                stroke={lastBullish ? '#20D6A0' : '#FF647C'}
                strokeWidth={1}
                strokeDasharray="3 3"
                opacity={0.75}
              />
              <rect
                x={padLeft + plotW + 3}
                y={priceToY(latestClose) - 9}
                width={76}
                height={18}
                rx={4}
                fill={lastBullish ? '#20D6A0' : '#FF647C'}
              />
              <text
                x={padLeft + plotW + 41}
                y={priceToY(latestClose) + 3.5}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
                fill="#04121B"
              >
                {formatPrice(symbol, latestClose)}
              </text>
            </g>
          )}

          {/* Bottom Time Axis Labels */}
          {viewData.slice.map((c, idx) => {
            const step = Math.max(1, Math.floor(viewData.slice.length / 5));
            if (idx % step !== 0 && idx !== viewData.slice.length - 1) return null;
            return (
              <text
                key={`t-${idx}`}
                x={idxToX(idx)}
                y={mainHeight - 6}
                textAnchor="middle"
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
                className="fill-slate-400 dark:fill-[#8FB0D9]"
              >
                {c.time.length >= 16 ? c.time.slice(11, 16) : c.time.slice(5, 10)}
              </text>
            );
          })}
        </svg>

        {/* Sub-Chart: RSI (14) or MACD (12, 26, 9) in Full Chart View */}
        {!compactMode && (
          <div className="border-t border-slate-200 dark:border-[#1E3B61] bg-slate-50/40 dark:bg-[#081629]">
            <svg viewBox={`0 0 ${width} ${subHeight}`} className="w-full h-auto block">
              {subIndicator === 'RSI' ? (
                <g>
                  {[70, 50, 30].map((lvl) => {
                    const y = 12 + ((100 - lvl) / 100) * (subHeight - 24);
                    return (
                      <g key={lvl}>
                        <line
                          x1={padLeft}
                          y1={y}
                          x2={padLeft + plotW}
                          y2={y}
                          stroke="currentColor"
                          className="text-slate-200 dark:text-[#1E3B61]"
                          strokeDasharray="2 3"
                        />
                        <text
                          x={padLeft + plotW + 8}
                          y={y + 3}
                          fontSize="9"
                          fontFamily="JetBrains Mono, monospace"
                          className="fill-slate-400 dark:fill-[#8FB0D9]"
                        >
                          {lvl}
                        </text>
                      </g>
                    );
                  })}
                  <path
                    d={viewData.rsi14.reduce((acc, v, i) => {
                      if (v === null || v === undefined) return acc;
                      const x = idxToX(i);
                      const y = 12 + ((100 - v) / 100) * (subHeight - 24);
                      return acc === '' ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : `${acc} L ${x.toFixed(1)} ${y.toFixed(1)}`;
                    }, '')}
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth={1.5}
                  />
                  <text
                    x={padLeft + 4}
                    y={16}
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                    className="fill-slate-500 dark:fill-[#8FB0D9]"
                  >
                    RSI (14):{' '}
                    {indicators?.latest.rsi14 !== null && indicators?.latest.rsi14 !== undefined
                      ? indicators.latest.rsi14.toFixed(2)
                      : '-'}
                  </text>
                </g>
              ) : (
                <g>
                  {(() => {
                    const zeroY = subHeight / 2;
                    const scale = (subHeight / 2 - 14) / macdBounds;
                    const mPath = viewData.macdLine.reduce((acc, v, i) => {
                      if (v === null || v === undefined) return acc;
                      const x = idxToX(i);
                      const y = zeroY - v * scale;
                      return acc === '' ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : `${acc} L ${x.toFixed(1)} ${y.toFixed(1)}`;
                    }, '');
                    const sPath = viewData.macdSignal.reduce((acc, v, i) => {
                      if (v === null || v === undefined) return acc;
                      const x = idxToX(i);
                      const y = zeroY - v * scale;
                      return acc === '' ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : `${acc} L ${x.toFixed(1)} ${y.toFixed(1)}`;
                    }, '');

                    return (
                      <>
                        <line
                          x1={padLeft}
                          y1={zeroY}
                          x2={padLeft + plotW}
                          y2={zeroY}
                          stroke="currentColor"
                          className="text-slate-300 dark:text-[#1E3B61]"
                          strokeDasharray="2 3"
                        />
                        {viewData.macdHist.map((h, i) => {
                          if (h === null || h === undefined) return null;
                          const x = idxToX(i);
                          const barH = Math.abs(h * scale);
                          const y = h >= 0 ? zeroY - barH : zeroY;
                          return (
                            <rect
                              key={`mh-${i}`}
                              x={x - candleW * 0.4}
                              y={y}
                              width={Math.max(1.5, candleW * 0.8)}
                              height={Math.max(1, barH)}
                              fill={h >= 0 ? 'rgba(32, 214, 160, 0.55)' : 'rgba(255, 100, 124, 0.55)'}
                            />
                          );
                        })}
                        <path d={mPath} fill="none" stroke="#38BDF8" strokeWidth={1.3} />
                        <path d={sPath} fill="none" stroke="#F5C451" strokeWidth={1.3} />
                        <text
                          x={padLeft + 4}
                          y={16}
                          fontSize="9.5"
                          fontFamily="JetBrains Mono, monospace"
                          className="fill-slate-500 dark:fill-[#8FB0D9]"
                        >
                          MACD (12,26,9) · Hist:{' '}
                          {indicators?.latest.macdHist !== null && indicators?.latest.macdHist !== undefined
                            ? indicators.latest.macdHist.toFixed(symbol === 'USD/JPY' ? 3 : 5)
                            : '-'}
                        </text>
                      </>
                    );
                  })()}
                </g>
              )}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
};
