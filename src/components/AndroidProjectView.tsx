import React, { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2, Smartphone } from 'lucide-react';

interface AndroidFileItem {
  path: string;
  content: string;
  size: number;
}

export const AndroidProjectView: React.FC = () => {
  const [files, setFiles] = useState<AndroidFileItem[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('app/src/main/java/com/aitradingagent/MainActivity.kt');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/android/files')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: { files?: AndroidFileItem[] }) => {
        if (!active) return;
        const list = json.files ?? [];
        setFiles(list);
        if (list.length > 0 && !list.some((f) => f.path === selectedPath)) {
          setSelectedPath(list[0].path);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat file proyek Android.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0] ?? null;

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Download Banner */}
      <div className="border border-slate-200 dark:border-[#1E3B61] bg-white dark:bg-[#0D1E36] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-sky-600 dark:text-[#38BDF8]">
            <Smartphone className="w-4 h-4" />
            Proyek Android Studio Lengkap (Kotlin + Jetpack Compose)
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white text-balance">
            Unduh Proyek AITradingAgent untuk Dibangun Menjadi APK
          </h2>
          <p className="text-sm text-slate-600 dark:text-[#A4BFE0] leading-relaxed">
            Preview di layar ini berjalan sebagai aplikasi web agar dapat dijalankan langsung di browser, sedangkan seluruh kode sumber Android Studio Anda sudah diperbarui dengan antarmuka Deep Navy Trading Terminal, grafik Candlestick + Volume bar Compose, indikator EMA/RSI/MACD/ATR, analisis SMC/ICT, kalkulator lot Exness MT5, dan WorkManager notifikasi latar belakang.
          </p>
        </div>

        <div className="shrink-0">
          <a
            href="/api/android/download-zip"
            download="AITradingAgent-Android-v2.0.zip"
            className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-[#1677F8] dark:text-white dark:hover:bg-[#1264D6] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Unduh Proyek Android (.zip)
          </a>
        </div>
      </div>

      {/* Build Steps Guide */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border border-slate-200 dark:border-[#1E3B61] bg-white dark:bg-[#0D1E36] rounded-xl p-5 text-xs text-slate-600 dark:text-[#A4BFE0]">
        <div>
          <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">01. Ekstrak & Buka di Android Studio</div>
          Ekstrak file <span className="font-mono">AITradingAgent-Android-v2.0.zip</span>, lalu pilih <strong>File &gt; Open</strong> pada folder <span className="font-mono">AITradingAgent</span> yang berisi <span className="font-mono">settings.gradle.kts</span>.
        </div>
        <div>
          <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">02. Gradle Sync (SDK 35 & JDK 17)</div>
          Tunggu Gradle mengunduh Compose BOM, Material Icons, dan WorkManager. Aplikasi mendukung Twelve Data API Key maupun mode publik gratis tanpa API key.
        </div>
        <div>
          <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">03. Build APK untuk HP Android</div>
          Pilih <strong>Build &gt; Build Bundle(s) / APK(s) &gt; Build APK(s)</strong>, lalu instal <span className="font-mono">app-debug.apk</span> ke perangkat Android Anda.
        </div>
      </div>

      {/* Interactive File Explorer */}
      <div className="border border-slate-200 dark:border-[#1E3B61] bg-white dark:bg-[#0D1E36] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-[#1E3B61]">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#1E3B61] text-xs font-semibold text-slate-900 dark:text-slate-100">
            Struktur File Proyek ({files.length} file)
          </div>
          {loading ? (
            <div className="p-4 text-xs text-slate-400">Memuat daftar file Kotlin...</div>
          ) : error ? (
            <div className="p-4 text-xs text-[#FF647C]">{error}</div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-[#1E3B61]/70 max-h-[520px] overflow-y-auto">
              {files.map((f) => {
                const shortName = f.path.split('/').pop() ?? f.path;
                const isSelected = activeFile?.path === f.path;
                return (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => setSelectedPath(f.path)}
                    className={`w-full text-left px-4 py-2.5 transition-colors flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-sky-500/10 dark:bg-[#1677F8]/15 text-sky-600 dark:text-[#38BDF8]'
                        : 'hover:bg-slate-50 dark:hover:bg-[#132948] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{shortName}</div>
                        <div className="text-[11px] font-mono text-slate-400 dark:text-[#6E8EB8] truncate">{f.path}</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 dark:text-[#6E8EB8] shrink-0 tabular-nums">
                      {(f.size / 1024).toFixed(1)} KB
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 flex flex-col min-w-0">
          <div className="px-4 py-3 border-b border-slate-200 dark:border-[#1E3B61] flex items-center justify-between gap-4">
            <span className="text-xs font-mono text-slate-600 dark:text-[#A4BFE0] truncate">
              {activeFile?.path ?? '-'}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!activeFile}
              className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-[#1E3B61] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#152C4E] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500 dark:text-[#20D6A0]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Disalin' : 'Salin File'}
            </button>
          </div>
          <pre className="p-4 text-xs font-mono overflow-auto max-h-[520px] bg-[#040D1B] text-slate-200 leading-relaxed">
            {activeFile?.content ?? 'Pilih file di sebelah kiri untuk melihat kode sumber.'}
          </pre>
        </div>
      </div>
    </div>
  );
};
