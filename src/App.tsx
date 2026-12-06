import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  BellOff,
  ChevronRight,
  Clock,
  Home,
  Moon,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { CandlestickChart } from './components/CandlestickChart';
import { RiskCalculatorPanel } from './components/RiskCalculatorPanel';
import { AiAnalystPanel } from './components/AiAnalystPanel';
import { SignalJournalView } from './components/SignalJournalView';
import { AndroidProjectView } from './components/AndroidProjectView';
import {
  ConfidenceGauge,
  InstrumentBadge,
  SignalMeterBars,
  WorldDotBackdrop,
} from './components/TradingIcons';
import { calculateAllIndicators, formatPrice, getPipSize } from './lib/indicators';
import { analyzeSmcStructure } from './lib/smc';
import { generateTradingSignal } from './lib/signals';
import type {
  AnalyzedInstrument,
  JournalEntry,
  RawInstrumentFeed,
  SymbolCode,
  TimeframeCode,
} from './types/trading';

type NavTab = 'dashboard' | 'markets' | 'signals' | 'history' | 'settings';
type AutoScanMode = 0 | 60000 | 300000;

const SYMBOLS: SymbolCode[] = ['XAU/USD', 'EUR/USD', 'GBP/USD', 'USD/JPY'];
const TIMEFRAMES: TimeframeCode[] = ['M5', 'M15', 'H1', 'H4', 'D1'];
const JOURNAL_STORAGE_KEY = 'ai_trading_agent_journal_v1';

function getActiveSessionsUtc(date: Date): string[] {
  const h = date.getUTCHours();
  const active: string[] = [];
  if (h >= 22 || h < 7) active.push('Sydney');
  if (h >= 0 && h < 9) active.push('Tokyo');
  if (h >= 8 && h < 17) active.push('London');
  if (h >= 13 && h < 22) active.push('New York');
  return active.length > 0 ? active : ['Inter-Session'];
}

function loadJournal(): JournalEntry[] {
  try {
    const raw = localStorage.getItem(JOURNAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [selectedTf, setSelectedTf] = useState<TimeframeCode>('M15');
  const [selectedSymbol, setSelectedSymbol] = useState<SymbolCode>('XAU/USD');
  const [instruments, setInstruments] = useState<AnalyzedInstrument[]>([]);
  const [isScanning, setIsScanning] = useState<boolean>(true);
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastScannedAt, setLastScannedAt] = useState<string | null>(null);
  const [autoScanMs, setAutoScanMs] = useState<AutoScanMode>(0);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean>(false);
  const [isDark, setIsDark] = useState<boolean>(true);
  const [journal, setJournal] = useState<JournalEntry[]>(loadJournal);

  const lastAlertKeysRef = useRef<Set<string>>(new Set());
  const scanRequestIdRef = useRef<number>(0);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(JOURNAL_STORAGE_KEY, JSON.stringify(journal));
    } catch {
      // ignore storage quota errors
    }
  }, [journal]);

  const runScan = useCallback(
    async (tf: TimeframeCode) => {
      const reqId = ++scanRequestIdRef.current;
      setIsScanning(true);
      setScanError(null);
      try {
        const res = await fetch(`/api/market/scan?tf=${encodeURIComponent(tf)}`);
        const json = (await res.json()) as {
          timeframe: TimeframeCode;
          scannedAt: string;
          instruments: RawInstrumentFeed[];
          error?: string;
        };
        if (reqId !== scanRequestIdRef.current) return;
        if (!res.ok) {
          throw new Error(json.error || `HTTP ${res.status}`);
        }

        const analyzed: AnalyzedInstrument[] = json.instruments.map((raw) => {
          if (raw.error || raw.candles.length === 0) {
            return {
              symbol: raw.symbol,
              timeframe: raw.timeframe,
              candles: [],
              bbo: raw.bbo,
              source: raw.source,
              error: raw.error || 'Data candle kosong',
              latestClose: null,
              prevClose: null,
              changePct: null,
              latestTime: null,
              indicators: null,
              smc: null,
              signal: null,
            };
          }

          const indicators = calculateAllIndicators(raw.candles);
          const smc = analyzeSmcStructure(raw.candles, indicators.latest.atr14);
          const signal = generateTradingSignal(
            raw.symbol,
            raw.timeframe,
            raw.candles,
            indicators,
            smc,
            raw.bbo
          );

          const latestCandle = raw.candles[raw.candles.length - 1];
          const prevCandle = raw.candles.length > 1 ? raw.candles[raw.candles.length - 2] : latestCandle;
          const changePct =
            prevCandle.close > 0
              ? ((latestCandle.close - prevCandle.close) / prevCandle.close) * 100
              : 0;

          return {
            symbol: raw.symbol,
            timeframe: raw.timeframe,
            candles: raw.candles,
            bbo: raw.bbo,
            source: raw.source,
            error: null,
            latestClose: latestCandle.close,
            prevClose: prevCandle.close,
            changePct,
            latestTime: latestCandle.time,
            indicators,
            smc,
            signal,
          };
        });

        setInstruments(analyzed);
        setLastScannedAt(json.scannedAt);

        if (alertsEnabled && 'Notification' in window && Notification.permission === 'granted') {
          for (const item of analyzed) {
            if (item.signal && (item.signal.action === 'BUY' || item.signal.action === 'SELL')) {
              const key = `${item.symbol}-${item.timeframe}-${item.signal.action}-${item.latestTime}`;
              if (!lastAlertKeysRef.current.has(key)) {
                lastAlertKeysRef.current.add(key);
                new Notification(`${item.signal.action} ${item.symbol} (${item.timeframe})`, {
                  body: `Entry ${formatPrice(item.symbol, item.signal.entry)} · SL ${formatPrice(item.symbol, item.signal.sl)} · TP1 ${formatPrice(item.symbol, item.signal.tp1)}`,
                });
              }
            }
          }
        }
      } catch (err) {
        if (reqId !== scanRequestIdRef.current) return;
        setScanError(err instanceof Error ? err.message : 'Gagal memindai data market.');
      } finally {
        if (reqId === scanRequestIdRef.current) {
          setIsScanning(false);
        }
      }
    },
    [alertsEnabled]
  );

  useEffect(() => {
    runScan(selectedTf);
  }, [selectedTf, runScan]);

  useEffect(() => {
    if (autoScanMs === 0) return;
    const timer = setInterval(() => {
      runScan(selectedTf);
    }, autoScanMs);
    return () => clearInterval(timer);
  }, [autoScanMs, selectedTf, runScan]);

  const handleToggleAlerts = async () => {
    if (!alertsEnabled && 'Notification' in window && Notification.permission !== 'granted') {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return;
    }
    setAlertsEnabled((v) => !v);
  };

  const activeInstrument = useMemo(() => {
    return (
      instruments.find((i) => i.symbol === selectedSymbol) ??
      instruments[0] ?? {
        symbol: selectedSymbol,
        timeframe: selectedTf,
        candles: [],
        bbo: null,
        source: '-',
        error: null,
        latestClose: null,
        prevClose: null,
        changePct: null,
        latestTime: null,
        indicators: null,
        smc: null,
        signal: null,
      }
    );
  }, [instruments, selectedSymbol, selectedTf]);

  const activeSessions = useMemo(
    () => getActiveSessionsUtc(lastScannedAt ? new Date(lastScannedAt) : new Date()),
    [lastScannedAt]
  );

  const actionableSignalCount = useMemo(
    () =>
      instruments.filter(
        (i) => i.signal?.action === 'BUY' || i.signal?.action === 'SELL'
      ).length,
    [instruments]
  );

  const handleSaveToJournal = (entry: Omit<JournalEntry, 'id' | 'timestamp' | 'status'>) => {
    const newEntry: JournalEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      status: 'Menunggu',
    };
    setJournal((prev) => [newEntry, ...prev]);
  };

  const handleUpdateJournalStatus = (id: string, status: JournalEntry['status']) => {
    setJournal((prev) => prev.map((e) => (e.id === id ? { ...e, status } : e)));
  };

  const handleDeleteJournal = (id: string) => {
    setJournal((prev) => prev.filter((e) => e.id !== id));
  };

  const activeSignal = activeInstrument.signal;
  const signalScore = activeSignal
    ? Math.max(activeSignal.bullishScore, activeSignal.bearishScore)
    : 0;
  const confluencePct = Math.min(100, Math.round((signalScore / 7) * 100));

  const signalAccent =
    activeSignal?.action === 'BUY'
      ? '#20D6A0'
      : activeSignal?.action === 'SELL'
        ? '#FF647C'
        : '#F5C451';

  return (
    <div
      id="top"
      className="relative min-h-screen overflow-x-hidden bg-slate-50 text-slate-900 dark:bg-gradient-to-b dark:from-[#081C3A] dark:via-[#071426] dark:to-[#030A16] dark:text-[#F4F7FC]"
    >
      {/* Ambient top-right cobalt halo + dotted globe backdrop */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden dark:block hidden">
        <div className="absolute -top-24 -right-24 w-[420px] h-[420px] rounded-full bg-[#1677F8]/20 blur-3xl" />
        <div className="absolute top-1/3 -left-32 w-[340px] h-[340px] rounded-full bg-[#38BDF8]/10 blur-3xl" />
      </div>

      <div className="relative max-w-[1080px] mx-auto px-4 sm:px-6 pt-5 pb-32 space-y-4">
        <WorldDotBackdrop />

        {/* Top Brand Header matching reference screenshot */}
        <header className="relative z-10 flex items-center justify-between gap-4">
          <div>
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab('dashboard');
              }}
              className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-[#F4F7FC] whitespace-nowrap"
            >
              AI Trading <span className="text-sky-600 dark:text-[#38BDF8]">Agent</span>
            </a>
            <p className="text-xs text-slate-500 dark:text-[#9BB8DC] mt-0.5">
              Smart Analysis · Better Decision · Exness MT5
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => runScan(selectedTf)}
              disabled={isScanning}
              aria-label="Pindai ulang market"
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-slate-200 dark:border-[#395D89] bg-white dark:bg-gradient-to-br dark:from-[#163354] dark:to-[#08172B] flex items-center justify-center text-slate-700 dark:text-[#F4F7FC] hover:border-sky-400 transition-colors shadow-sm"
            >
              <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin text-[#38BDF8]' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('signals')}
              aria-label="Lihat sinyal aktif"
              className="relative w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-slate-200 dark:border-[#395D89] bg-white dark:bg-gradient-to-br dark:from-[#163354] dark:to-[#08172B] flex items-center justify-center text-slate-700 dark:text-[#F4F7FC] hover:border-sky-400 transition-colors shadow-sm"
            >
              <Bell className="w-4 h-4" />
              {actionableSignalCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#FF647C] text-[10px] font-bold text-white flex items-center justify-center">
                  {actionableSignalCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              aria-label="Pengaturan & Proyek Android"
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full border border-slate-200 dark:border-[#395D89] bg-white dark:bg-gradient-to-br dark:from-[#163354] dark:to-[#08172B] flex items-center justify-center text-slate-700 dark:text-[#F4F7FC] hover:border-sky-400 transition-colors shadow-sm"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Connection & Account Mode Glass Card */}
        <section className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-[#2E5584] bg-white dark:bg-gradient-to-r dark:from-[#142F52]/95 dark:via-[#0D213D]/95 dark:to-[#112A4C]/95 px-4 sm:px-6 py-3.5 shadow-md shadow-slate-900/5 dark:shadow-[0_10px_30px_rgba(3,10,22,0.6)]">
          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-6 items-center">
            <div className="flex items-center justify-between sm:justify-start gap-5 sm:border-r sm:border-slate-200 dark:sm:border-[#2F5582] sm:pr-6">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      isScanning ? 'bg-[#F5C451]' : 'bg-[#20D6A0]'
                    }`}
                    style={{
                      boxShadow: isScanning ? '0 0 8px #F5C451' : '0 0 8px #20D6A0',
                    }}
                  />
                  <span
                    className={`text-sm font-bold ${
                      isScanning
                        ? 'text-amber-600 dark:text-[#F5C451]'
                        : 'text-emerald-600 dark:text-[#20D6A0]'
                    }`}
                  >
                    {isScanning ? 'Memindai...' : 'Connected'}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 mt-1">
                  <span className="text-xs text-slate-500 dark:text-[#9BB8DC]">
                    Live Market ({activeSessions[0]})
                  </span>
                  <SignalMeterBars active={!isScanning} />
                </div>
              </div>
              {lastScannedAt && (
                <span className="text-[11px] font-mono text-slate-400 dark:text-[#8FB0D9] tabular-nums sm:hidden">
                  {new Date(lastScannedAt).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-[#9BB8DC]">Account Mode</div>
                <button
                  type="button"
                  onClick={() => setActiveTab('signals')}
                  className="text-base sm:text-lg font-bold text-slate-900 dark:text-[#F4F7FC] hover:text-sky-600 dark:hover:text-[#38BDF8] transition-colors"
                >
                  Signal Only · {selectedTf}
                </button>
              </div>
              <div className="text-right hidden sm:block">
                <div className="text-[11px] text-slate-500 dark:text-[#9BB8DC]">Pembaruan</div>
                <div className="text-xs font-mono text-slate-700 dark:text-[#F4F7FC] tabular-nums mt-0.5">
                  {lastScannedAt
                    ? new Date(lastScannedAt).toLocaleTimeString('id-ID')
                    : 'Menunggu...'}
                </div>
              </div>
            </div>
          </div>
        </section>

        {scanError && (
          <div className="p-4 rounded-2xl border border-rose-200 dark:border-[#FF647C]/50 bg-rose-50 dark:bg-[#FF647C]/10 text-sm text-rose-700 dark:text-[#FF647C] flex items-center justify-between gap-4">
            <span>Gagal mengambil data market: {scanError}</span>
            <button
              type="button"
              onClick={() => runScan(selectedTf)}
              className="text-xs font-semibold underline shrink-0"
            >
              Scan Ulang
            </button>
          </div>
        )}

        {/* TAB 1: DASHBOARD (Matches reference screenshot 1:1) */}
        {activeTab === 'dashboard' && (
          <div className="space-y-4">
            {/* Market Watch 4-Card Row */}
            <section className="rounded-2xl border border-slate-200 dark:border-[#2E5584] bg-white dark:bg-gradient-to-br dark:from-[#132B4C]/95 dark:via-[#0B1C34]/95 dark:to-[#0E2442]/95 p-4 sm:p-5 shadow-md shadow-slate-900/5 dark:shadow-[0_12px_32px_rgba(3,10,22,0.55)]">
              <div className="flex items-center justify-between mb-3.5">
                <div className="flex items-center gap-2.5">
                  <BarChart3 className="w-5 h-5 text-sky-600 dark:text-[#38BDF8]" />
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-[#F4F7FC]">
                    Market Watch
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('markets')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-[#9BB8DC] hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <span>View All</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                {SYMBOLS.map((sym) => {
                  const item = instruments.find((i) => i.symbol === sym);
                  const isSelected = selectedSymbol === sym;
                  const delta = item?.changePct ?? null;
                  const up = (delta ?? 0) >= 0;

                  const cardTheme =
                    sym === 'XAU/USD'
                      ? 'border-[#F5C451]/75 dark:from-[#F5C451]/20 dark:to-[#09182E]'
                      : sym === 'EUR/USD'
                        ? 'border-[#38BDF8]/75 dark:from-[#38BDF8]/20 dark:to-[#09182E]'
                        : sym === 'GBP/USD'
                          ? 'border-[#1677F8]/80 dark:from-[#1677F8]/22 dark:to-[#09182E]'
                          : 'border-[#FF647C]/75 dark:from-[#FF647C]/18 dark:to-[#09182E]';

                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => setSelectedSymbol(sym)}
                      className={`rounded-2xl border p-3.5 text-center transition-all bg-slate-50/70 dark:bg-gradient-to-b ${cardTheme} ${
                        isSelected
                          ? 'ring-2 ring-[#38BDF8]/60 shadow-md dark:shadow-[0_0_20px_rgba(56,189,248,0.22)]'
                          : 'hover:brightness-110'
                      }`}
                    >
                      <div className="flex justify-center mb-2">
                        <InstrumentBadge symbol={sym} size={34} />
                      </div>
                      <div className="text-xs font-semibold text-slate-600 dark:text-[#E2ECFA]">
                        {sym}
                      </div>
                      <div className="mt-1 font-mono text-base sm:text-lg font-bold text-slate-900 dark:text-[#F4F7FC] tabular-nums">
                        {item?.latestClose !== null && item?.latestClose !== undefined
                          ? formatPrice(sym, item.latestClose)
                          : '-'}
                      </div>
                      <div
                        className={`mt-1 font-mono text-xs font-bold tabular-nums ${
                          up ? 'text-emerald-600 dark:text-[#20D6A0]' : 'text-rose-600 dark:text-[#FF647C]'
                        }`}
                      >
                        {delta !== null
                          ? `${up ? '▲ +' : '▼ '}${delta.toFixed(2)}%`
                          : 'Memuat...'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Featured Candlestick + Volume Card */}
            <CandlestickChart
              instrument={activeInstrument}
              selectedTf={selectedTf}
              onSelectTf={setSelectedTf}
              onSelectSymbol={setSelectedSymbol}
              onExpandChart={() => setActiveTab('signals')}
              compactMode
            />

            {/* Featured AI Signal Spotlight Card with Circular Confluence Gauge */}
            <section
              onClick={() => setActiveTab('signals')}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setActiveTab('signals');
              }}
              className="cursor-pointer rounded-2xl border p-4 sm:p-5 flex items-center justify-between gap-4 transition-transform hover:scale-[1.005] bg-white dark:bg-gradient-to-r dark:from-[#083A44] dark:via-[#0F2A4A] dark:to-[#0D1E36] shadow-lg"
              style={{
                borderColor: `${signalAccent}B3`,
                boxShadow: `0 0 24px ${signalAccent}22`,
              }}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center shrink-0 border"
                  style={{
                    backgroundColor: `${signalAccent}22`,
                    borderColor: signalAccent,
                    boxShadow: `0 0 18px ${signalAccent}44`,
                  }}
                >
                  {activeSignal?.action === 'SELL' ? (
                    <TrendingDown className="w-6 h-6" style={{ color: signalAccent }} />
                  ) : activeSignal?.action === 'BUY' ? (
                    <TrendingUp className="w-6 h-6" style={{ color: signalAccent }} />
                  ) : (
                    <Clock className="w-6 h-6" style={{ color: signalAccent }} />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-[#F4F7FC]">
                      AI Signal
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                      style={{
                        color: signalAccent,
                        borderColor: `${signalAccent}66`,
                        backgroundColor: `${signalAccent}1A`,
                      }}
                    >
                      {activeSignal ? `Konfluensi ${activeSignal.conviction}` : 'Memindai'}
                    </span>
                  </div>

                  <div className="mt-0.5 flex items-baseline gap-2">
                    <span
                      className="font-display text-2xl font-extrabold tracking-tight"
                      style={{ color: signalAccent }}
                    >
                      {activeSignal?.action ?? 'WAIT'}
                    </span>
                    <span className="text-sm sm:text-base font-bold text-slate-800 dark:text-[#F4F7FC]">
                      · {activeInstrument.symbol}
                    </span>
                  </div>

                  <div className="text-[11px] sm:text-xs font-mono text-slate-600 dark:text-[#A5B4CA] tabular-nums truncate mt-0.5">
                    {activeSignal
                      ? `Entry: ${formatPrice(activeInstrument.symbol, activeSignal.entry)} | SL: ${formatPrice(activeInstrument.symbol, activeSignal.sl)} | TP1: ${formatPrice(activeInstrument.symbol, activeSignal.tp1)}`
                      : 'Menghitung struktur SMC & level entry...'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <ConfidenceGauge percent={confluencePct} accentColor={signalAccent} />
                <ChevronRight className="w-4 h-4 text-slate-400 dark:text-[#8FB0D9] hidden sm:block" />
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: MARKETS (4-Instrument Matrix + Timeframe Switcher) */}
        {activeTab === 'markets' && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 dark:border-[#2E5584] bg-white dark:bg-[#0D1E36] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-[#F4F7FC]">
                  Matriks Pemindaian 4 Instrumen
                </h2>
                <p className="text-xs text-slate-500 dark:text-[#9BB8DC] mt-0.5">
                  Sesi aktif: {activeSessions.join(' · ')} · Klik baris untuk membuka analisis & chart
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-[#081629] border border-slate-200 dark:border-[#2B4D78]">
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setSelectedTf(tf)}
                    className={`px-3 py-1 text-xs font-mono font-semibold rounded-full transition-colors ${
                      selectedTf === tf
                        ? 'bg-slate-900 text-white dark:bg-[#1677F8]'
                        : 'text-slate-600 dark:text-[#9BB8DC]'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-[#2E5584] bg-white dark:bg-[#0D1E36] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1E3B61] text-slate-500 dark:text-[#9BB8DC] font-sans">
                      <th className="py-3 px-4 font-medium">Instrumen</th>
                      <th className="py-3 px-4 font-medium text-right">Harga</th>
                      <th className="py-3 px-4 font-medium text-right">ATR (14)</th>
                      <th className="py-3 px-4 font-medium text-right">RSI (14)</th>
                      <th className="py-3 px-4 font-medium">Bias SMC</th>
                      <th className="py-3 px-4 font-medium">Sinyal</th>
                      <th className="py-3 px-4 font-medium text-right">SL</th>
                      <th className="py-3 px-4 font-medium text-right">TP1</th>
                      <th className="py-3 px-4 font-medium text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1E3B61]/70">
                    {instruments.map((item) => {
                      const sig = item.signal;
                      const rsi = item.indicators?.latest.rsi14 ?? null;
                      const atr = item.indicators?.latest.atr14 ?? null;
                      const pipSize = getPipSize(item.symbol);
                      const atrPips = atr !== null ? (atr / pipSize).toFixed(1) : '-';

                      return (
                        <tr
                          key={item.symbol}
                          onClick={() => {
                            setSelectedSymbol(item.symbol);
                            setActiveTab('signals');
                          }}
                          className={`cursor-pointer transition-colors ${
                            selectedSymbol === item.symbol
                              ? 'bg-sky-500/10 dark:bg-[#152E50]'
                              : 'hover:bg-slate-50 dark:hover:bg-[#112540]'
                          }`}
                        >
                          <td className="py-3 px-4 font-sans font-semibold text-slate-900 dark:text-[#F4F7FC] whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <InstrumentBadge symbol={item.symbol} size={22} />
                              <span>{item.symbol}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-[#F4F7FC]">
                            {item.error ? 'Error' : formatPrice(item.symbol, item.latestClose)}
                          </td>
                          <td className="py-3 px-4 text-right text-slate-600 dark:text-[#9BB8DC]">
                            {atrPips !== '-' ? `${atrPips} pips` : '-'}
                          </td>
                          <td className="py-3 px-4 text-right text-slate-700 dark:text-[#F4F7FC]">
                            {rsi !== null ? rsi.toFixed(1) : '-'}
                          </td>
                          <td className="py-3 px-4 font-sans">
                            <span
                              className={
                                item.smc?.bias === 'BULLISH'
                                  ? 'text-emerald-600 dark:text-[#20D6A0] font-medium'
                                  : item.smc?.bias === 'BEARISH'
                                    ? 'text-rose-600 dark:text-[#FF647C] font-medium'
                                    : 'text-slate-500 dark:text-[#9BB8DC]'
                              }
                            >
                              {item.smc?.bias ?? '-'}
                              {item.smc?.lastEvent ? ` (${item.smc.lastEvent.type})` : ''}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-semibold">
                            {sig?.action === 'BUY' && (
                              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-[#20D6A0]">
                                <TrendingUp className="w-3.5 h-3.5" /> BUY
                              </span>
                            )}
                            {sig?.action === 'SELL' && (
                              <span className="inline-flex items-center gap-1 text-rose-600 dark:text-[#FF647C]">
                                <TrendingDown className="w-3.5 h-3.5" /> SELL
                              </span>
                            )}
                            {(!sig || sig.action === 'WAIT') && (
                              <span className="inline-flex items-center gap-1 text-amber-600 dark:text-[#F5C451]">
                                <Clock className="w-3.5 h-3.5" /> WAIT
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right text-rose-600 dark:text-[#FF647C]">
                            {sig?.sl ? formatPrice(item.symbol, sig.sl) : '-'}
                          </td>
                          <td className="py-3 px-4 text-right text-emerald-600 dark:text-[#20D6A0]">
                            {sig?.tp1 ? formatPrice(item.symbol, sig.tp1) : '-'}
                          </td>
                          <td className="py-3 px-4 text-right font-sans">
                            <span className="text-sky-600 dark:text-[#38BDF8] font-medium">
                              Detail ›
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <AiAnalystPanel instrument={activeInstrument} />
          </div>
        )}

        {/* TAB 3: AI SIGNALS (Full Chart + SMC + Risk Calculator + AI Brief) */}
        {activeTab === 'signals' && (
          <div className="space-y-6">
            <CandlestickChart
              instrument={activeInstrument}
              selectedTf={selectedTf}
              onSelectTf={setSelectedTf}
              onSelectSymbol={setSelectedSymbol}
            />

            <RiskCalculatorPanel
              instrument={activeInstrument}
              onSaveToJournal={handleSaveToJournal}
            />

            <AiAnalystPanel instrument={activeInstrument} />
          </div>
        )}

        {/* TAB 4: HISTORY (Signal Journal + MT5 Execution Checklist) */}
        {activeTab === 'history' && (
          <div className="space-y-6">
            <SignalJournalView
              entries={journal}
              onUpdateStatus={handleUpdateJournalStatus}
              onDelete={handleDeleteJournal}
            />

            <div className="border border-slate-200 dark:border-[#1E3B61] bg-white dark:bg-[#0D1E36] rounded-2xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-[#F4F7FC] mb-3">
                Daftar Periksa Sebelum Eksekusi Manual di Exness MT5
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600 dark:text-[#A5B4CA] leading-relaxed">
                <div className="pt-2 border-t border-slate-100 dark:border-[#1B3354]">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                    01. Cek Selisih Harga & Spread
                  </div>
                  Bandingkan harga Bid/Ask aktual di terminal MT5 Exness Anda dengan harga referensi sebelum menempatkan order.
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-[#1B3354]">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                    02. Tunggu Konfirmasi Candle Close
                  </div>
                  Untuk entry di area Order Block atau FVG, pastikan candle menutup dengan penolakan (rejection wick / engulfing).
                </div>
                <div className="pt-2 border-t border-slate-100 dark:border-[#1B3354]">
                  <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                    03. Disiplin Risiko & Rilis Berita
                  </div>
                  Hindari membuka posisi 15 menit menjelang rilis CPI, NFP, atau FOMC; patuhi batas risiko lot akun Anda.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: SETTINGS & ANDROID EXPORT */}
        {activeTab === 'settings' && (
          <div className="space-y-6">
            <div className="border border-slate-200 dark:border-[#2E5584] bg-white dark:bg-[#0D1E36] rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
              <div>
                <div className="text-slate-500 dark:text-[#9BB8DC] mb-2 font-medium">
                  Interval Auto-Scan Web
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-[#081629] border border-slate-200 dark:border-[#1E3B61] rounded-lg">
                  {(
                    [
                      [0, 'Manual'],
                      [60000, '1m'],
                      [300000, '5m'],
                    ] as Array<[AutoScanMode, string]>
                  ).map(([ms, lbl]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setAutoScanMs(ms)}
                      className={`py-1.5 font-medium rounded-md transition-colors ${
                        autoScanMs === ms
                          ? 'bg-white dark:bg-[#1677F8] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-[#9BB8DC]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-slate-500 dark:text-[#9BB8DC] mb-2 font-medium">
                  Notifikasi Sinyal Browser
                </div>
                <button
                  type="button"
                  onClick={handleToggleAlerts}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#244269] text-slate-700 dark:text-[#F4F7FC] hover:bg-slate-100 dark:hover:bg-[#142B4A] transition-colors font-medium"
                >
                  {alertsEnabled ? (
                    <Bell className="w-4 h-4 text-[#20D6A0]" />
                  ) : (
                    <BellOff className="w-4 h-4 text-[#9BB8DC]" />
                  )}
                  {alertsEnabled ? 'Notifikasi Browser Aktif' : 'Aktifkan Notifikasi Browser'}
                </button>
              </div>

              <div>
                <div className="text-slate-500 dark:text-[#9BB8DC] mb-2 font-medium">
                  Tema Tampilan
                </div>
                <button
                  type="button"
                  onClick={() => setIsDark((d) => !d)}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#244269] text-slate-700 dark:text-[#F4F7FC] hover:bg-slate-100 dark:hover:bg-[#142B4A] transition-colors font-medium"
                >
                  {isDark ? (
                    <Sun className="w-4 h-4 text-[#F5C451]" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#1677F8]" />
                  )}
                  {isDark ? 'Mode Gelap (Navy)' : 'Mode Terang'}
                </button>
              </div>
            </div>

            <AndroidProjectView />
          </div>
        )}
      </div>

      {/* Floating 5-Tab Bottom Navigation Bar matching reference screenshot */}
      <nav
        aria-label="Navigasi Utama"
        className="fixed bottom-3 inset-x-0 z-40 px-3 pointer-events-none"
      >
        <div className="max-w-[680px] mx-auto pointer-events-auto rounded-3xl border border-slate-200 dark:border-[#365D8B] bg-white/95 dark:bg-gradient-to-b dark:from-[#17355B]/95 dark:to-[#0A1A30]/98 backdrop-blur-md p-1.5 shadow-xl shadow-slate-900/15 dark:shadow-[0_14px_36px_rgba(2,8,20,0.85)] grid grid-cols-5 gap-1">
          {(
            [
              ['dashboard', 'Dashboard', Home],
              ['markets', 'Markets', BarChart3],
              ['signals', 'AI Signals', Sparkles],
              ['history', 'History', Clock],
              ['settings', 'Settings', SlidersHorizontal],
            ] as Array<[NavTab, string, React.ComponentType<{ className?: string }>]>
          ).map(([id, label, Icon]) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center py-2 px-1 rounded-2xl transition-all ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-gradient-to-b dark:from-[#1677F8] dark:to-[#084499] dark:text-white dark:shadow-[0_0_16px_rgba(22,119,248,0.45)]'
                    : 'text-slate-500 dark:text-[#9BB8DC] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium mt-1 whitespace-nowrap truncate max-w-full">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
