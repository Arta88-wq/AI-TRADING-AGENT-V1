export type SymbolCode = 'XAU/USD' | 'EUR/USD' | 'GBP/USD' | 'USD/JPY';
export type TimeframeCode = 'M5' | 'M15' | 'H1' | 'H4' | 'D1';

export interface Candle {
  time: string;
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface BboQuote {
  bid: number;
  ask: number;
  spread: number;
  source: string;
}

export interface RawInstrumentFeed {
  symbol: SymbolCode;
  timeframe: TimeframeCode;
  candles: Candle[];
  bbo: BboQuote | null;
  source: string;
  error: string | null;
}

export interface IndicatorSeries {
  ema20: Array<number | null>;
  ema50: Array<number | null>;
  ema200: Array<number | null>;
  rsi14: Array<number | null>;
  macdLine: Array<number | null>;
  macdSignal: Array<number | null>;
  macdHist: Array<number | null>;
  atr14: Array<number | null>;
  latest: {
    ema20: number | null;
    ema50: number | null;
    ema200: number | null;
    rsi14: number | null;
    macdLine: number | null;
    macdSignal: number | null;
    macdHist: number | null;
    atr14: number | null;
  };
}

export interface SwingPoint {
  index: number;
  time: string;
  price: number;
  type: 'HIGH' | 'LOW';
}

export interface StructureEvent {
  index: number;
  time: string;
  type: 'BOS' | 'CHoCH';
  direction: 'BULLISH' | 'BEARISH';
  level: number;
}

export interface OrderBlock {
  id: string;
  type: 'BULLISH' | 'BEARISH';
  startIndex: number;
  time: string;
  top: number;
  bottom: number;
  mitigated: boolean;
}

export interface FairValueGap {
  id: string;
  type: 'BULLISH' | 'BEARISH';
  index: number;
  time: string;
  top: number;
  bottom: number;
  filled: boolean;
}

export interface LiquidityPool {
  type: 'EQH' | 'EQL';
  level: number;
  swept: boolean;
  time: string;
}

export interface SmcAnalysis {
  bias: 'BULLISH' | 'BEARISH' | 'NETRAL';
  swings: SwingPoint[];
  events: StructureEvent[];
  lastEvent: StructureEvent | null;
  orderBlocks: OrderBlock[];
  fvgs: FairValueGap[];
  liquidityPools: LiquidityPool[];
  dealingRangeHigh: number;
  dealingRangeLow: number;
  equilibrium: number;
  zonePosition: 'PREMIUM' | 'DISCOUNT' | 'EQUILIBRIUM';
}

export interface ConfluenceFactor {
  name: string;
  status: 'BULLISH' | 'BEARISH' | 'NETRAL';
  detail: string;
}

export interface TradingSignal {
  symbol: SymbolCode;
  timeframe: TimeframeCode;
  action: 'BUY' | 'SELL' | 'WAIT';
  conviction: 'Tinggi' | 'Sedang' | 'Rendah';
  entry: number;
  sl: number | null;
  tp1: number | null;
  tp2: number | null;
  rr1: number | null;
  rr2: number | null;
  slDistancePips: number | null;
  bullishScore: number;
  bearishScore: number;
  summary: string;
  factors: ConfluenceFactor[];
  generatedAt: string;
}

export interface AnalyzedInstrument {
  symbol: SymbolCode;
  timeframe: TimeframeCode;
  candles: Candle[];
  bbo: BboQuote | null;
  source: string;
  error: string | null;
  latestClose: number | null;
  prevClose: number | null;
  changePct: number | null;
  latestTime: string | null;
  indicators: IndicatorSeries | null;
  smc: SmcAnalysis | null;
  signal: TradingSignal | null;
}

export interface AiAnalysisResult {
  ringkasan: string;
  validasiSmc: string;
  skenarioEksekusi: string;
  risikoUtama: string;
  tingkatKeyakinan: string;
  generatedAt: string;
}

export interface JournalEntry {
  id: string;
  timestamp: string;
  symbol: SymbolCode;
  timeframe: TimeframeCode;
  action: 'BUY' | 'SELL';
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  lotSize: number;
  riskUsd: number;
  status: 'Menunggu' | 'TP1 Hit' | 'TP2 Hit' | 'SL Hit' | 'Batal';
  notes: string;
}
