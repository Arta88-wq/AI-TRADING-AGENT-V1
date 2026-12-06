import React, { useState } from 'react';
import { Sparkles, RefreshCw, AlertTriangle } from 'lucide-react';
import type { AiAnalysisResult, AnalyzedInstrument } from '../types/trading';
import { formatPrice } from '../lib/indicators';

interface AiAnalystPanelProps {
  instrument: AnalyzedInstrument;
}

export const AiAnalystPanel: React.FC<AiAnalystPanelProps> = ({ instrument }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysisMap, setAnalysisMap] = useState<Record<string, AiAnalysisResult>>({});

  const cacheKey = `${instrument.symbol}-${instrument.timeframe}-${instrument.latestTime ?? 'none'}`;
  const currentAnalysis = analysisMap[cacheKey] ?? null;

  const handleAnalyze = async () => {
    if (!instrument.indicators || !instrument.smc || !instrument.signal) return;
    setLoading(true);
    setError(null);

    try {
      const payload = {
        symbol: instrument.symbol,
        timeframe: instrument.timeframe,
        source: instrument.source,
        latestClose: instrument.latestClose,
        latestTime: instrument.latestTime,
        bbo: instrument.bbo,
        indicators: instrument.indicators.latest,
        smc: {
          bias: instrument.smc.bias,
          lastEvent: instrument.smc.lastEvent,
          zonePosition: instrument.smc.zonePosition,
          equilibrium: instrument.smc.equilibrium,
          dealingRangeHigh: instrument.smc.dealingRangeHigh,
          dealingRangeLow: instrument.smc.dealingRangeLow,
          activeOrderBlocks: instrument.smc.orderBlocks.map((ob) => ({
            type: ob.type,
            top: formatPrice(instrument.symbol, ob.top),
            bottom: formatPrice(instrument.symbol, ob.bottom),
            mitigated: ob.mitigated,
          })),
          activeFvgs: instrument.smc.fvgs.map((f) => ({
            type: f.type,
            top: formatPrice(instrument.symbol, f.top),
            bottom: formatPrice(instrument.symbol, f.bottom),
            filled: f.filled,
          })),
          liquidityPools: instrument.smc.liquidityPools,
        },
        signal: {
          action: instrument.signal.action,
          conviction: instrument.signal.conviction,
          entry: formatPrice(instrument.symbol, instrument.signal.entry),
          sl: formatPrice(instrument.symbol, instrument.signal.sl),
          tp1: formatPrice(instrument.symbol, instrument.signal.tp1),
          tp2: formatPrice(instrument.symbol, instrument.signal.tp2),
          slDistancePips: instrument.signal.slDistancePips,
          factors: instrument.signal.factors,
        },
      };

      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setAnalysisMap((prev) => ({ ...prev, [cacheKey]: json as AiAnalysisResult }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan analisis AI.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="border border-slate-200 dark:border-[#1E3B61] bg-white dark:bg-[#0D1E36] rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E3B61] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Ringkasan Analis AI ({instrument.symbol} · {instrument.timeframe})
          </h3>
          <p className="text-xs text-slate-500 dark:text-[#8FB0D9] mt-0.5">
            Sintesis teknikal, struktur SMC/ICT, dan rencana eksekusi manual MT5
          </p>
        </div>

        <button
          type="button"
          onClick={handleAnalyze}
          disabled={loading || !instrument.signal}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-[#1677F8] dark:text-white dark:hover:bg-[#1264D6] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          {loading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
          {loading ? 'Menganalisis...' : currentAnalysis ? 'Perbarui Analisis AI' : 'Analisis AI'}
        </button>
      </div>

      <div className="p-5">
        {error && (
          <div className="flex items-start justify-between gap-4 p-4 rounded-lg border border-rose-200 dark:border-[#FF647C]/40 bg-rose-50/70 dark:bg-[#FF647C]/10 text-sm text-rose-700 dark:text-[#FF647C]">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={handleAnalyze}
              className="text-xs font-semibold underline shrink-0"
            >
              Coba Lagi
            </button>
          </div>
        )}

        {loading && !currentAnalysis && (
          <div className="space-y-3">
            <div className="h-4 bg-slate-200 dark:bg-[#163354] rounded w-3/4" />
            <div className="h-4 bg-slate-200 dark:bg-[#163354] rounded w-full" />
            <div className="h-4 bg-slate-200 dark:bg-[#163354] rounded w-5/6" />
          </div>
        )}

        {!loading && !error && !currentAnalysis && (
          <p className="text-sm text-slate-500 dark:text-[#8FB0D9]">
            Klik tombol <strong>Analisis AI</strong> untuk memperoleh ringkasan konteks struktur SMC/ICT, skenario konfirmasi candle di Exness MT5, dan risiko volatilitas terbaru untuk {instrument.symbol}.
          </p>
        )}

        {currentAnalysis && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-[#38BDF8]">
                  Ringkasan & Konfluensi · Keyakinan {currentAnalysis.tingkatKeyakinan}
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-200 mt-1 leading-relaxed">
                  {currentAnalysis.ringkasan}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100 dark:border-[#1E3B61]">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8FB0D9]">
                  Validasi SMC / ICT
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-200 mt-1 leading-relaxed">
                  {currentAnalysis.validasiSmc}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-[#8FB0D9]">
                  Skenario Eksekusi Manual MT5
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-200 mt-1 leading-relaxed">
                  {currentAnalysis.skenarioEksekusi}
                </p>
              </div>
              <div className="pt-3 border-t border-slate-100 dark:border-[#1E3B61]">
                <div className="text-xs font-medium text-slate-500 dark:text-[#8FB0D9]">
                  Risiko Utama
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-200 mt-1 leading-relaxed">
                  {currentAnalysis.risikoUtama}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
