import React, { useEffect, useMemo, useState } from 'react';
import { Check, ClipboardCopy, BookmarkPlus, RotateCcw, TrendingUp, TrendingDown, Clock } from 'lucide-react';
import type { AnalyzedInstrument, JournalEntry } from '../types/trading';
import { formatPrice, getDigits } from '../lib/indicators';
import { calculateExnessPositionRisk, type ExnessAccountType } from '../lib/risk';

interface RiskCalculatorPanelProps {
  instrument: AnalyzedInstrument;
  onSaveToJournal: (entry: Omit<JournalEntry, 'id' | 'timestamp' | 'status'>) => void;
}

export const RiskCalculatorPanel: React.FC<RiskCalculatorPanelProps> = ({
  instrument,
  onSaveToJournal,
}) => {
  const { symbol, timeframe, signal, bbo } = instrument;
  const digits = getDigits(symbol);

  const [accountBalance, setAccountBalance] = useState<string>('1000');
  const [riskPercent, setRiskPercent] = useState<string>('1.0');
  const [accountType, setAccountType] = useState<ExnessAccountType>('Standard');
  const [leverage, setLeverage] = useState<number>(500);

  const [entryStr, setEntryStr] = useState<string>('');
  const [slStr, setSlStr] = useState<string>('');
  const [tp1Str, setTp1Str] = useState<string>('');
  const [tp2Str, setTp2Str] = useState<string>('');
  const [copiedTicket, setCopiedTicket] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const syncFromSignal = () => {
    if (!signal) return;
    const baseEntry = signal.entry;
    const atr = instrument.indicators?.latest.atr14 ?? baseEntry * 0.002;
    const preferBear =
      signal.action === 'SELL' ||
      (signal.action === 'WAIT' && signal.bearishScore > signal.bullishScore);
    const defaultSl = signal.sl ?? (preferBear ? baseEntry + atr * 1.5 : baseEntry - atr * 1.5);
    const defaultTp1 = signal.tp1 ?? (preferBear ? baseEntry - atr * 2.25 : baseEntry + atr * 2.25);
    const defaultTp2 = signal.tp2 ?? (preferBear ? baseEntry - atr * 4.2 : baseEntry + atr * 4.2);

    setEntryStr(baseEntry.toFixed(digits));
    setSlStr(defaultSl.toFixed(digits));
    setTp1Str(defaultTp1.toFixed(digits));
    setTp2Str(defaultTp2.toFixed(digits));
  };

  useEffect(() => {
    syncFromSignal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, timeframe, Boolean(signal)]);

  const calc = useMemo(() => {
    const balance = Math.max(0, Number(accountBalance) || 0);
    const risk = Math.max(0.1, Math.min(20, Number(riskPercent) || 1));
    const entry = Number(entryStr) || 0;
    const sl = Number(slStr) || 0;
    const tp1 = Number(tp1Str) || 0;
    const tp2 = Number(tp2Str) || 0;

    return calculateExnessPositionRisk({
      symbol,
      accountBalanceUsd: balance,
      riskPercent: risk,
      entryPrice: entry,
      stopLossPrice: sl,
      tp1Price: tp1,
      tp2Price: tp2,
      leverage,
      accountType,
    });
  }, [symbol, accountBalance, riskPercent, entryStr, slStr, tp1Str, tp2Str, leverage, accountType]);

  const isBearish = Number(slStr) > Number(entryStr);
  const effectiveDirection: 'BUY' | 'SELL' =
    signal?.action === 'BUY' || signal?.action === 'SELL' ? signal.action : isBearish ? 'SELL' : 'BUY';

  const handleCopyTicket = async () => {
    const text = [
      `EXNESS MT5 ORDER TICKET`,
      `Instrumen: ${symbol} (${timeframe})`,
      `Arah: ${effectiveDirection}`,
      `Lot: ${calc.recommendedLot.toFixed(2)} (${accountType})`,
      `Entry: ${entryStr}`,
      `Stop Loss: ${slStr} (${calc.slPips} pips)`,
      `TP1: ${tp1Str} (1:${calc.rr1})`,
      `TP2: ${tp2Str} (1:${calc.rr2})`,
      `Risiko: $${calc.actualRiskUsd.toFixed(2)}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopiedTicket(true);
      setTimeout(() => setCopiedTicket(false), 2000);
    } catch {
      // Clipboard blocked fallback ignored safely
    }
  };

  const handleSave = () => {
    onSaveToJournal({
      symbol,
      timeframe,
      action: effectiveDirection,
      entry: Number(entryStr) || 0,
      sl: Number(slStr) || 0,
      tp1: Number(tp1Str) || 0,
      tp2: Number(tp2Str) || 0,
      lotSize: calc.recommendedLot,
      riskUsd: calc.actualRiskUsd,
      notes: signal?.summary ?? `Setup manual ${symbol} ${timeframe}`,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Left Column: Signal Engine & Confluence Matrix */}
      <div className="xl:col-span-6 border border-slate-200 dark:border-[#1E3B61] bg-white dark:bg-[#0D1E36] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E3B61] flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Mesin Sinyal & Konfluensi
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#8FB0D9] mt-0.5">
              {symbol} · {timeframe} · Strategi Balanced Selective
            </p>
          </div>
          {signal && (
            <div className="flex items-center gap-2 font-mono text-sm font-semibold">
              {signal.action === 'BUY' && (
                <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-[#20D6A0]">
                  <TrendingUp className="w-4 h-4" />
                  BUY ({signal.conviction})
                </span>
              )}
              {signal.action === 'SELL' && (
                <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-[#FF647C]">
                  <TrendingDown className="w-4 h-4" />
                  SELL ({signal.conviction})
                </span>
              )}
              {signal.action === 'WAIT' && (
                <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-[#F5C451]">
                  <Clock className="w-4 h-4" />
                  WAIT
                </span>
              )}
            </div>
          )}
        </div>

        {signal ? (
          <div className="p-5 space-y-5">
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {signal.summary}
            </p>

            {/* Key Levels Table */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-y border-slate-200 dark:border-[#1E3B61] font-mono tabular-nums">
              <div>
                <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Entry Referensi</div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatPrice(symbol, signal.entry)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Stop Loss</div>
                <div className="text-sm font-semibold text-rose-600 dark:text-[#FF647C] mt-0.5">
                  {signal.sl !== null ? formatPrice(symbol, signal.sl) : '-'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Take Profit 1</div>
                <div className="text-sm font-semibold text-emerald-600 dark:text-[#20D6A0] mt-0.5">
                  {signal.tp1 !== null ? formatPrice(symbol, signal.tp1) : '-'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Take Profit 2</div>
                <div className="text-sm font-semibold text-emerald-600 dark:text-[#20D6A0] mt-0.5">
                  {signal.tp2 !== null ? formatPrice(symbol, signal.tp2) : '-'}
                </div>
              </div>
            </div>

            {/* 5 Confluence Factors */}
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-[#8FB0D9] mb-2">
                Rincian Faktor Konfluensi ({signal.bullishScore} Bullish / {signal.bearishScore} Bearish)
              </div>
              <div className="divide-y divide-slate-100 dark:divide-[#1E3B61]/70">
                {signal.factors.map((f, idx) => (
                  <div key={idx} className="py-2.5 flex items-start justify-between gap-4 text-sm">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-slate-100">{f.name}</div>
                      <div className="text-xs text-slate-500 dark:text-[#8FB0D9] mt-0.5">{f.detail}</div>
                    </div>
                    <span
                      className={`font-mono text-xs font-semibold shrink-0 ${
                        f.status === 'BULLISH'
                          ? 'text-emerald-600 dark:text-[#20D6A0]'
                          : f.status === 'BEARISH'
                            ? 'text-rose-600 dark:text-[#FF647C]'
                            : 'text-slate-500 dark:text-[#8FB0D9]'
                      }`}
                    >
                      {f.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {bbo && (
              <div className="text-xs text-slate-500 dark:text-[#8FB0D9] pt-2 border-t border-slate-100 dark:border-[#1E3B61] font-mono tabular-nums">
                Quote Spot ({bbo.source}): Bid {formatPrice(symbol, bbo.bid)} · Ask {formatPrice(symbol, bbo.ask)} · Spread {bbo.spread}
              </div>
            )}
          </div>
        ) : (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-[#8FB0D9]">
            Jalankan pemindaian untuk menghitung konfluensi sinyal.
          </div>
        )}
      </div>

      {/* Right Column: Exness MT5 Lot & Risk Calculator */}
      <div className="xl:col-span-6 border border-slate-200 dark:border-[#1E3B61] bg-white dark:bg-[#0D1E36] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E3B61] flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Kalkulator Lot & Risiko Exness MT5
            </h3>
            <p className="text-xs text-slate-500 dark:text-[#8FB0D9] mt-0.5">
              Eksekusi manual · Pembulatan konservatif per 0.01 lot
            </p>
          </div>
          <button
            type="button"
            onClick={syncFromSignal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1E3B61] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#152C4E] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Muat Ulang Level
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Account Parameters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 dark:text-[#8FB0D9] mb-1.5">
                Modal Akun (USD)
              </span>
              <input
                type="number"
                min="10"
                step="50"
                value={accountBalance}
                onChange={(e) => setAccountBalance(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-[#1E3B61] bg-slate-50 dark:bg-[#091628] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              />
            </label>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 dark:text-[#8FB0D9] mb-1.5">
                Risiko per Trade (%)
              </span>
              <input
                type="number"
                min="0.1"
                max="10"
                step="0.25"
                value={riskPercent}
                onChange={(e) => setRiskPercent(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-[#1E3B61] bg-slate-50 dark:bg-[#091628] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              />
            </label>

            <div>
              <span className="block text-xs font-medium text-slate-600 dark:text-[#8FB0D9] mb-1.5">
                Tipe Akun Exness
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#091628] border border-slate-200 dark:border-[#1E3B61] rounded-lg">
                {(['Standard', 'Raw Spread', 'Pro'] as ExnessAccountType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setAccountType(t)}
                    className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                      accountType === t
                        ? 'bg-white dark:bg-[#1677F8] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-[#8FB0D9] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 dark:text-[#8FB0D9] mb-1.5">
                Leverage Akun
              </span>
              <select
                value={leverage}
                onChange={(e) => setLeverage(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-[#1E3B61] bg-slate-50 dark:bg-[#091628] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#38BDF8]"
              >
                <option value={200}>1 : 200</option>
                <option value={500}>1 : 500</option>
                <option value={1000}>1 : 1000</option>
                <option value={2000}>1 : 2000</option>
              </select>
            </label>
          </div>

          {/* Editable Price Levels */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="block">
              <span className="block text-xs text-slate-500 dark:text-[#8FB0D9] mb-1">Entry</span>
              <input
                type="number"
                step="any"
                value={entryStr}
                onChange={(e) => setEntryStr(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-[#1E3B61] bg-slate-50 dark:bg-[#091628] text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-slate-500 dark:text-[#8FB0D9] mb-1">Stop Loss</span>
              <input
                type="number"
                step="any"
                value={slStr}
                onChange={(e) => setSlStr(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-[#1E3B61] bg-slate-50 dark:bg-[#091628] text-rose-600 dark:text-[#FF647C]"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-slate-500 dark:text-[#8FB0D9] mb-1">TP 1</span>
              <input
                type="number"
                step="any"
                value={tp1Str}
                onChange={(e) => setTp1Str(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-[#1E3B61] bg-slate-50 dark:bg-[#091628] text-emerald-600 dark:text-[#20D6A0]"
              />
            </label>
            <label className="block">
              <span className="block text-xs text-slate-500 dark:text-[#8FB0D9] mb-1">TP 2</span>
              <input
                type="number"
                step="any"
                value={tp2Str}
                onChange={(e) => setTp2Str(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 dark:border-[#1E3B61] bg-slate-50 dark:bg-[#091628] text-emerald-600 dark:text-[#20D6A0]"
              />
            </label>
          </div>

          {/* Calculated Output Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 py-4 border-y border-slate-200 dark:border-[#1E3B61] font-mono tabular-nums">
            <div>
              <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Ukuran Lot MT5</div>
              <div className="text-xl font-bold text-sky-600 dark:text-[#38BDF8] mt-0.5">
                {calc.recommendedLot.toFixed(2)} lot
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Risiko Aktual</div>
              <div className="text-base font-semibold text-rose-600 dark:text-[#FF647C] mt-1">
                -${calc.actualRiskUsd.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Jarak SL</div>
              <div className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-1">
                {calc.slPips} pips
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Potensi TP1 (1:{calc.rr1})</div>
              <div className="text-sm font-semibold text-emerald-600 dark:text-[#20D6A0] mt-0.5">
                +${calc.potentialTp1Usd.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Potensi TP2 (1:{calc.rr2})</div>
              <div className="text-sm font-semibold text-emerald-600 dark:text-[#20D6A0] mt-0.5">
                +${calc.potentialTp2Usd.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Margin & Komisi</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                ${calc.estimatedMarginUsd.toFixed(2)} · ${calc.estimatedCommissionUsd.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleCopyTicket}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-[#1677F8] dark:text-white dark:hover:bg-[#1264D6] transition-colors whitespace-nowrap shrink-0"
            >
              {copiedTicket ? <Check className="w-4 h-4" /> : <ClipboardCopy className="w-4 h-4" />}
              {copiedTicket ? 'Parameter Disalin' : 'Salin Parameter MT5'}
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1E3B61] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#152C4E] transition-colors whitespace-nowrap shrink-0"
            >
              {savedNotice ? <Check className="w-4 h-4 text-emerald-500 dark:text-[#20D6A0]" /> : <BookmarkPlus className="w-4 h-4" />}
              {savedNotice ? 'Tersimpan di Jurnal' : 'Simpan ke Jurnal'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
