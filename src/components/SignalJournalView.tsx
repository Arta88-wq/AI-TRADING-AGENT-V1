import React, { useMemo, useState } from 'react';
import { Download, Trash2, Code2, Copy, Check } from 'lucide-react';
import type { JournalEntry, SymbolCode } from '../types/trading';
import { formatPrice } from '../lib/indicators';

interface SignalJournalViewProps {
  entries: JournalEntry[];
  onUpdateStatus: (id: string, status: JournalEntry['status']) => void;
  onDelete: (id: string) => void;
}

const KOTLIN_INDICATOR_SNIPPET = `// Tambahan Engine Indikator & ATR untuk MainActivity.kt (Kotlin)
data class TechnicalSummary(
    val ema20: Double?,
    val ema50: Double?,
    val rsi14: Double?,
    val atr14: Double?,
    val signal: String
)

fun computeEma(values: List<Double>, period: Int): Double? {
    if (values.size < period) return null
    var ema = values.take(period).average()
    val k = 2.0 / (period + 1)
    for (i in period until values.size) {
        ema = values[i] * k + ema * (1.0 - k)
    }
    return ema
}

fun computeRsi(closes: List<Double>, period: Int = 14): Double? {
    if (closes.size <= period) return null
    var gainSum = 0.0
    var lossSum = 0.0
    for (i in 1..period) {
        val diff = closes[i] - closes[i - 1]
        if (diff >= 0) gainSum += diff else lossSum += kotlin.math.abs(diff)
    }
    var avgGain = gainSum / period
    var avgLoss = lossSum / period
    for (i in (period + 1) until closes.size) {
        val diff = closes[i] - closes[i - 1]
        avgGain = (avgGain * (period - 1) + if (diff > 0) diff else 0.0) / period
        avgLoss = (avgLoss * (period - 1) + if (diff < 0) -diff else 0.0) / period
    }
    return if (avgLoss == 0.0) 100.0 else 100.0 - (100.0 / (1.0 + avgGain / avgLoss))
}`;

export const SignalJournalView: React.FC<SignalJournalViewProps> = ({
  entries,
  onUpdateStatus,
  onDelete,
}) => {
  const [filterSymbol, setFilterSymbol] = useState<'ALL' | SymbolCode>('ALL');
  const [showKotlinCode, setShowKotlinCode] = useState(false);
  const [copiedKotlin, setCopiedKotlin] = useState(false);

  const filtered = useMemo(() => {
    if (filterSymbol === 'ALL') return entries;
    return entries.filter((e) => e.symbol === filterSymbol);
  }, [entries, filterSymbol]);

  const stats = useMemo(() => {
    const closed = entries.filter((e) => e.status === 'TP1 Hit' || e.status === 'TP2 Hit' || e.status === 'SL Hit');
    const wins = closed.filter((e) => e.status === 'TP1 Hit' || e.status === 'TP2 Hit');
    const winrate = closed.length > 0 ? (wins.length / closed.length) * 100 : 0;
    const netR = closed.reduce((acc, item) => {
      if (item.status === 'TP1 Hit') return acc + 1.5;
      if (item.status === 'TP2 Hit') return acc + 2.8;
      if (item.status === 'SL Hit') return acc - 1.0;
      return acc;
    }, 0);
    const activeCount = entries.filter((e) => e.status === 'Menunggu').length;
    return {
      total: entries.length,
      winrate,
      netR,
      activeCount,
    };
  }, [entries]);

  const handleExportCsv = () => {
    const header = ['Waktu', 'Instrumen', 'Timeframe', 'Arah', 'Entry', 'SL', 'TP1', 'TP2', 'Lot', 'Risiko USD', 'Status'];
    const rows = filtered.map((e) => [
      e.timestamp,
      e.symbol,
      e.timeframe,
      e.action,
      e.entry,
      e.sl,
      e.tp1,
      e.tp2,
      e.lotSize,
      e.riskUsd,
      e.status,
    ]);
    const csv = [header, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `jurnal-sinyal-mt5-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyKotlin = async () => {
    try {
      await navigator.clipboard.writeText(KOTLIN_INDICATOR_SNIPPET);
      setCopiedKotlin(true);
      setTimeout(() => setCopiedKotlin(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border border-slate-200 dark:border-[#1E3B61] bg-white dark:bg-[#0D1E36] rounded-xl p-5 font-mono tabular-nums">
        <div>
          <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Total Catatan Sinyal</div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">{stats.total}</div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Winrate Sinyal Selesai</div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-[#20D6A0] mt-1">
            {stats.winrate.toFixed(1)}%
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Akumulasi Expectancy</div>
          <div
            className={`text-2xl font-bold mt-1 ${
              stats.netR >= 0 ? 'text-emerald-600 dark:text-[#20D6A0]' : 'text-rose-600 dark:text-[#FF647C]'
            }`}
          >
            {stats.netR >= 0 ? `+${stats.netR.toFixed(1)}R` : `${stats.netR.toFixed(1)}R`}
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-500 dark:text-[#8FB0D9] font-sans">Menunggu Konfirmasi</div>
          <div className="text-2xl font-bold text-sky-600 dark:text-[#38BDF8] mt-1">{stats.activeCount}</div>
        </div>
      </div>

      {/* Journal Table */}
      <div className="border border-slate-200 dark:border-[#1E3B61] bg-white dark:bg-[#0D1E36] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#1E3B61] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mr-2">
              Jurnal Eksekusi Sinyal
            </h3>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#091628] border border-slate-200 dark:border-[#1E3B61] rounded-lg">
              {(['ALL', 'XAU/USD', 'EUR/USD', 'GBP/USD', 'USD/JPY'] as const).map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setFilterSymbol(sym)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    filterSymbol === sym
                      ? 'bg-white dark:bg-[#1677F8] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-[#8FB0D9] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {sym === 'ALL' ? 'Semua' : sym}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowKotlinCode((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1E3B61] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#152C4E] transition-colors whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5" />
              {showKotlinCode ? 'Tutup Kode Android' : 'Kode Kotlin Android'}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#1E3B61] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#152C4E] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh CSV
            </button>
          </div>
        </div>

        {showKotlinCode && (
          <div className="p-5 border-b border-slate-200 dark:border-[#1E3B61] bg-slate-50 dark:bg-[#091628]">
            <div className="flex items-center justify-between gap-4 mb-2">
              <div className="text-xs font-medium text-slate-600 dark:text-[#8FB0D9]">
                Modul Kalkulasi Indikator untuk Proyek Android Studio (MainActivity.kt)
              </div>
              <button
                type="button"
                onClick={handleCopyKotlin}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-[#1E3B61] bg-white dark:bg-[#102541] text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
              >
                {copiedKotlin ? <Check className="w-3.5 h-3.5 text-emerald-500 dark:text-[#20D6A0]" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedKotlin ? 'Disalin' : 'Salin Kotlin'}
              </button>
            </div>
            <pre className="text-xs font-mono overflow-x-auto p-3 rounded-lg bg-[#040D1B] border border-slate-800 dark:border-[#1E3B61] text-slate-200 leading-relaxed">
              {KOTLIN_INDICATOR_SNIPPET}
            </pre>
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-[#8FB0D9]">
            Belum ada sinyal tersimpan. Buka tab <strong>Sinyal & Risiko</strong> dan klik <strong>Simpan ke Jurnal</strong> untuk mencatat setup trading Anda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#1E3B61] text-slate-500 dark:text-[#8FB0D9] font-sans">
                  <th className="py-3 px-4 font-medium">Waktu</th>
                  <th className="py-3 px-4 font-medium">Pair / TF</th>
                  <th className="py-3 px-4 font-medium">Arah</th>
                  <th className="py-3 px-4 font-medium text-right">Entry</th>
                  <th className="py-3 px-4 font-medium text-right">SL</th>
                  <th className="py-3 px-4 font-medium text-right">TP1</th>
                  <th className="py-3 px-4 font-medium text-right">Lot</th>
                  <th className="py-3 px-4 font-medium text-right">Risiko</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-[#1E3B61]/70">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-[#132948]">
                    <td className="py-2.5 px-4 text-slate-500 dark:text-[#8FB0D9] whitespace-nowrap">
                      {new Date(item.timestamp).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {item.symbol} · {item.timeframe}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-semibold ${
                        item.action === 'BUY'
                          ? 'text-emerald-600 dark:text-[#20D6A0]'
                          : 'text-rose-600 dark:text-[#FF647C]'
                      }`}
                    >
                      {item.action}
                    </td>
                    <td className="py-2.5 px-4 text-right">{formatPrice(item.symbol, item.entry)}</td>
                    <td className="py-2.5 px-4 text-right text-rose-600 dark:text-[#FF647C]">
                      {formatPrice(item.symbol, item.sl)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-emerald-600 dark:text-[#20D6A0]">
                      {formatPrice(item.symbol, item.tp1)}
                    </td>
                    <td className="py-2.5 px-4 text-right">{item.lotSize.toFixed(2)}</td>
                    <td className="py-2.5 px-4 text-right">${item.riskUsd.toFixed(2)}</td>
                    <td className="py-2.5 px-4">
                      <select
                        value={item.status}
                        onChange={(e) => onUpdateStatus(item.id, e.target.value as JournalEntry['status'])}
                        className="px-2 py-1 text-xs font-sans rounded-md border border-slate-200 dark:border-[#1E3B61] bg-white dark:bg-[#091628] text-slate-800 dark:text-slate-200"
                      >
                        <option value="Menunggu">Menunggu</option>
                        <option value="TP1 Hit">TP1 Hit (+1.5R)</option>
                        <option value="TP2 Hit">TP2 Hit (+2.8R)</option>
                        <option value="SL Hit">SL Hit (-1R)</option>
                        <option value="Batal">Batal</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        aria-label="Hapus catatan"
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-[#FF647C] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
