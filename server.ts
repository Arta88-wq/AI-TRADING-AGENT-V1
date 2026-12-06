import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface Candle {
  time: string;
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface BboQuote {
  bid: number;
  ask: number;
  spread: number;
  source: string;
}

const SYMBOLS = ['XAU/USD', 'EUR/USD', 'GBP/USD', 'USD/JPY'] as const;
type SymbolCode = (typeof SYMBOLS)[number];
type TimeframeCode = 'M5' | 'M15' | 'H1' | 'H4' | 'D1';

const YAHOO_MAP: Record<SymbolCode, string> = {
  'XAU/USD': 'GC=F',
  'EUR/USD': 'EURUSD=X',
  'GBP/USD': 'GBPUSD=X',
  'USD/JPY': 'USDJPY=X',
};

const TWELVEDATA_TF: Record<TimeframeCode, string> = {
  M5: '5min',
  M15: '15min',
  H1: '1h',
  H4: '4h',
  D1: '1day',
};

const YAHOO_TF: Record<TimeframeCode, { interval: string; range: string; aggregate4h?: boolean }> = {
  M5: { interval: '5m', range: '5d' },
  M15: { interval: '15m', range: '1mo' },
  H1: { interval: '1h', range: '3mo' },
  H4: { interval: '1h', range: '6mo', aggregate4h: true },
  D1: { interval: '1d', range: '2y' },
};

function isSymbolCode(val: string): val is SymbolCode {
  return (SYMBOLS as readonly string[]).includes(val);
}

function isTimeframeCode(val: string): val is TimeframeCode {
  return ['M5', 'M15', 'H1', 'H4', 'D1'].includes(val);
}

function formatUtcIso(tsSeconds: number): string {
  return new Date(tsSeconds * 1000).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

function aggregateTo4H(candles: Candle[]): Candle[] {
  const buckets = new Map<number, Candle[]>();
  for (const c of candles) {
    const bucketTs = Math.floor(c.timestamp / 14400) * 14400;
    const arr = buckets.get(bucketTs);
    if (arr) {
      arr.push(c);
    } else {
      buckets.set(bucketTs, [c]);
    }
  }
  const merged: Candle[] = [];
  const sortedKeys = Array.from(buckets.keys()).sort((a, b) => a - b);
  for (const key of sortedKeys) {
    const group = buckets.get(key)!;
    if (group.length === 0) continue;
    const open = group[0].open;
    const close = group[group.length - 1].close;
    let high = -Infinity;
    let low = Infinity;
    let volume = 0;
    for (const g of group) {
      if (g.high > high) high = g.high;
      if (g.low < low) low = g.low;
      volume += g.volume;
    }
    merged.push({
      time: formatUtcIso(key),
      timestamp: key,
      open,
      high,
      low,
      close,
      volume,
    });
  }
  return merged;
}

async function fetchSwissquoteBbo(symbol: SymbolCode): Promise<BboQuote | null> {
  const [base, quote] = symbol.split('/');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/${base}/${quote}`,
      { signal: controller.signal }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{
      spreadProfilePrices?: Array<{ spreadProfile?: string; bid?: number; ask?: number }>;
    }>;
    if (!Array.isArray(data) || data.length === 0) return null;
    const prices = data[0]?.spreadProfilePrices;
    if (!Array.isArray(prices) || prices.length === 0) return null;
    const standard = prices.find((p) => p.spreadProfile === 'standard') ?? prices[0];
    if (typeof standard.bid !== 'number' || typeof standard.ask !== 'number') return null;
    return {
      bid: standard.bid,
      ask: standard.ask,
      spread: Number((standard.ask - standard.bid).toFixed(symbol === 'USD/JPY' ? 3 : symbol === 'XAU/USD' ? 2 : 5)),
      source: 'Swissquote Spot BBO',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchTwelveDataCandles(
  symbol: SymbolCode,
  tf: TimeframeCode,
  apiKey: string
): Promise<{ candles: Candle[]; source: string }> {
  const interval = TWELVEDATA_TF[tf];
  const url =
    `https://api.twelvedata.com/time_series` +
    `?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(interval)}&outputsize=240&apikey=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url);
  const rawBody = await res.text();
  let json: {
    status?: string;
    message?: string;
    values?: Array<{
      datetime: string;
      open: string;
      high: string;
      low: string;
      close: string;
      volume?: string;
    }>;
  };
  try {
    json = JSON.parse(rawBody);
  } catch {
    throw new Error(`Respons Twelve Data tidak valid (HTTP ${res.status})`);
  }

  if (!res.ok || json.status === 'error' || !Array.isArray(json.values)) {
    throw new Error(json.message || `Twelve Data HTTP ${res.status}`);
  }

  const parsed: Candle[] = [];
  for (const row of json.values) {
    const open = Number(row.open);
    const high = Number(row.high);
    const low = Number(row.low);
    const close = Number(row.close);
    const volume = Number(row.volume ?? 0);
    if ([open, high, low, close].some((n) => !Number.isFinite(n))) continue;
    const isoStr = row.datetime.includes(' ')
      ? row.datetime.replace(' ', 'T') + 'Z'
      : row.datetime.includes('T')
        ? row.datetime
        : row.datetime + 'T00:00:00Z';
    const ts = Math.floor(Date.parse(isoStr) / 1000);
    parsed.push({
      time: row.datetime,
      timestamp: Number.isFinite(ts) ? ts : 0,
      open,
      high: Math.max(high, open, close),
      low: Math.min(low, open, close),
      close,
      volume: Number.isFinite(volume) ? volume : 0,
    });
  }

  parsed.sort((a, b) => a.timestamp - b.timestamp);
  if (parsed.length === 0) {
    throw new Error(`Data candle kosong untuk ${symbol} (${tf})`);
  }

  return { candles: parsed.slice(-240), source: 'Twelve Data' };
}

async function fetchYahooCandles(
  symbol: SymbolCode,
  tf: TimeframeCode
): Promise<{ candles: Candle[]; source: string }> {
  const yahooSymbol = YAHOO_MAP[symbol];
  const cfg = YAHOO_TF[tf];
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  let res: Response | null = null;
  for (const host of hosts) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=${cfg.interval}&range=${cfg.range}`;
      const attempt = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; AITradingAgent/2.0)',
        },
      });
      if (attempt.ok) {
        res = attempt;
        break;
      }
      res = attempt;
    } catch {
      // try next host
    }
  }
  if (!res || !res.ok) {
    throw new Error(`Market feed HTTP ${res?.status ?? 'network error'} untuk ${symbol}`);
  }
  const json = (await res.json()) as {
    chart?: {
      error?: { description?: string };
      result?: Array<{
        timestamp?: number[];
        indicators?: {
          quote?: Array<{
            open?: Array<number | null>;
            high?: Array<number | null>;
            low?: Array<number | null>;
            close?: Array<number | null>;
            volume?: Array<number | null>;
          }>;
        };
      }>;
    };
  };

  if (json.chart?.error) {
    throw new Error(json.chart.error.description || `Error market feed untuk ${symbol}`);
  }

  const result = json.chart?.result?.[0];
  const timestamps = result?.timestamp ?? [];
  const quote = result?.indicators?.quote?.[0];
  if (!quote || timestamps.length === 0) {
    throw new Error(`Data OHLCV tidak tersedia untuk ${symbol} (${tf})`);
  }

  let candles: Candle[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const ts = timestamps[i];
    const open = quote.open?.[i];
    const high = quote.high?.[i];
    const low = quote.low?.[i];
    const close = quote.close?.[i];
    const volume = quote.volume?.[i] ?? 0;
    if (
      typeof ts !== 'number' ||
      typeof open !== 'number' ||
      typeof high !== 'number' ||
      typeof low !== 'number' ||
      typeof close !== 'number'
    ) {
      continue;
    }
    if ([open, high, low, close].some((v) => !Number.isFinite(v) || v <= 0)) continue;
    candles.push({
      time: formatUtcIso(ts),
      timestamp: ts,
      open,
      high: Math.max(high, open, close),
      low: Math.min(low, open, close),
      close,
      volume: typeof volume === 'number' && Number.isFinite(volume) ? volume : 0,
    });
  }

  if (cfg.aggregate4h) {
    candles = aggregateTo4H(candles);
  }

  if (candles.length === 0) {
    throw new Error(`Semua candle tidak valid untuk ${symbol} (${tf})`);
  }

  const label = symbol === 'XAU/USD' ? 'Yahoo Finance (COMEX GC=F)' : 'Yahoo Finance FX';
  return { candles: candles.slice(-240), source: label };
}

async function fetchInstrumentMarketData(symbol: SymbolCode, tf: TimeframeCode) {
  const tdKey = process.env.TWELVEDATA_API_KEY?.trim();
  const [candleResult, bboResult] = await Promise.allSettled([
    tdKey ? fetchTwelveDataCandles(symbol, tf, tdKey) : fetchYahooCandles(symbol, tf),
    fetchSwissquoteBbo(symbol),
  ]);

  if (candleResult.status === 'rejected') {
    return {
      symbol,
      timeframe: tf,
      candles: [] as Candle[],
      bbo: bboResult.status === 'fulfilled' ? bboResult.value : null,
      source: tdKey ? 'Twelve Data' : 'Yahoo Finance',
      error: candleResult.reason instanceof Error ? candleResult.reason.message : 'Gagal mengambil data market',
    };
  }

  return {
    symbol,
    timeframe: tf,
    candles: candleResult.value.candles,
    bbo: bboResult.status === 'fulfilled' ? bboResult.value : null,
    source: candleResult.value.source,
    error: null as string | null,
  };
}

function collectAndroidFiles(baseDir: string, currentDir = baseDir): Array<{ path: string; content: string; size: number }> {
  if (!fs.existsSync(currentDir)) return [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const results: Array<{ path: string; content: string; size: number }> = [];
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectAndroidFiles(baseDir, fullPath));
    } else if (entry.isFile()) {
      const relPath = path.relative(baseDir, fullPath).replace(/\\/g, '/');
      const content = fs.readFileSync(fullPath, 'utf-8');
      results.push({ path: relPath, content, size: Buffer.byteLength(content, 'utf-8') });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
      hasTwelveDataKey: Boolean(process.env.TWELVEDATA_API_KEY),
      serverTimeUtc: new Date().toISOString(),
    });
  });

  app.get('/api/android/files', (_req, res) => {
    const androidDir = path.resolve(process.cwd(), 'android-project');
    const files = collectAndroidFiles(androidDir);
    res.json({ files });
  });

  app.get('/api/android/download-zip', async (_req, res) => {
    try {
      const androidDir = path.resolve(process.cwd(), 'android-project');
      const files = collectAndroidFiles(androidDir);
      if (files.length === 0) {
        res.status(404).json({ error: 'Proyek Android tidak ditemukan.' });
        return;
      }

      const zip = new JSZip();
      const rootFolder = zip.folder('AITradingAgent');
      for (const f of files) {
        rootFolder?.file(f.path, f.content);
      }

      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="AITradingAgent-Android-v2.0.zip"');
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal membuat file ZIP Android.',
      });
    }
  });

  app.get('/api/market/scan', async (req, res) => {
    const rawTf = String(req.query.tf || 'M15').toUpperCase();
    const tf: TimeframeCode = isTimeframeCode(rawTf) ? rawTf : 'M15';

    try {
      const results = await Promise.all(SYMBOLS.map((sym) => fetchInstrumentMarketData(sym, tf)));
      res.json({
        timeframe: tf,
        scannedAt: new Date().toISOString(),
        instruments: results,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Gagal memindai instrumen market.',
      });
    }
  });

  app.get('/api/market/candles', async (req, res) => {
    const rawSymbol = String(req.query.symbol || 'XAU/USD').toUpperCase();
    const rawTf = String(req.query.tf || 'M15').toUpperCase();
    if (!isSymbolCode(rawSymbol)) {
      res.status(400).json({ error: `Instrumen tidak didukung: ${rawSymbol}` });
      return;
    }
    const tf: TimeframeCode = isTimeframeCode(rawTf) ? rawTf : 'M15';

    const data = await fetchInstrumentMarketData(rawSymbol, tf);
    if (data.error) {
      res.status(502).json({ error: data.error, symbol: rawSymbol, timeframe: tf });
      return;
    }
    res.json(data);
  });

  app.post('/api/ai/analyze', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(500).json({
        error: 'GEMINI_API_KEY belum tersedia di konfigurasi server (Settings > Secrets).',
      });
      return;
    }

    const payload = req.body;
    if (!payload || !payload.symbol || !payload.timeframe) {
      res.status(400).json({ error: 'Payload analisis tidak lengkap.' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = `Analisis data market berikut untuk trader manual Exness MT5 dalam Bahasa Indonesia yang ringkas, objektif, dan profesional. Jangan mengarang angka di luar data yang diberikan.

Data Instrumen:
${JSON.stringify(payload, null, 2)}

Tugas:
1. Jelaskan ringkasan kondisi tren dan momentum saat ini (EMA 20/50/200, RSI, MACD, ATR).
2. Validasi struktur Smart Money Concepts (SMC/ICT): BOS/CHoCH, zona Order Block, Fair Value Gap (FVG), dan posisi harga terhadap zona Premium/Discount.
3. Berikan rencana eksekusi manual yang hati-hati di Exness MT5 (konfirmasi candle apa yang ditunggu di area entry, di mana invalidasi/SL, dan pengelolaan TP1/TP2). Jika sinyal WAIT, jelaskan level harga yang harus ditembus atau diretest sebelum entry.
4. Sebutkan risiko utama (volatilitas ATR, potensi fakeout/sweep likuiditas, atau selisih harga spot vs futures/spread).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Anda adalah analis teknikal & Smart Money Concepts (SMC/ICT) senior untuk pasar Forex dan Gold (XAU/USD). Gaya bahasa: lugas, terstruktur, anti-hype, fokus pada manajemen risiko dan konfirmasi harga.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              ringkasan: {
                type: Type.STRING,
                description: 'Ringkasan kondisi teknikal dan konfluensi pasar saat ini dalam 2-3 kalimat.',
              },
              validasiSmc: {
                type: Type.STRING,
                description: 'Analisis struktur SMC/ICT (BOS/CHoCH, OB, FVG, Premium/Discount).',
              },
              skenarioEksekusi: {
                type: Type.STRING,
                description: 'Panduan konfirmasi entry manual di Exness MT5 dan pengelolaan SL/TP.',
              },
              risikoUtama: {
                type: Type.STRING,
                description: 'Risiko volatilitas, likuiditas, atau spread yang perlu diwaspadai.',
              },
              tingkatKeyakinan: {
                type: Type.STRING,
                description: 'Klasifikasi konfluensi: Tinggi, Sedang, atau Rendah.',
              },
            },
            required: ['ringkasan', 'validasiSmc', 'skenarioEksekusi', 'risikoUtama', 'tingkatKeyakinan'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Respons model AI kosong.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({
        ...parsed,
        generatedAt: new Date().toISOString(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi Gemini AI.';
      res.status(500).json({ error: msg });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Trading Agent server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
