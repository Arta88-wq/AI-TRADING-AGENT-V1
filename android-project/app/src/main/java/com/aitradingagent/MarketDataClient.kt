package com.aitradingagent

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

object MarketDataClient {
    val symbols = listOf("XAU/USD", "EUR/USD", "GBP/USD", "USD/JPY")

    private val yahooMap = mapOf(
        "XAU/USD" to "GC=F",
        "EUR/USD" to "EURUSD=X",
        "GBP/USD" to "GBPUSD=X",
        "USD/JPY" to "USDJPY=X"
    )

    private val utcFormatter = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(ZoneOffset.UTC)

    suspend fun fetchInstrument(
        symbol: String,
        tf: TimeframeOption,
        apiKey: String
    ): AnalyzedInstrument = withContext(Dispatchers.IO) {
        try {
            val (candles, source) = if (apiKey.isNotBlank()) {
                fetchTwelveData(symbol, tf, apiKey.trim()) to "Twelve Data"
            } else {
                fetchYahooFinance(symbol, tf) to if (symbol == "XAU/USD") "Yahoo Finance (GC=F)" else "Yahoo Finance FX"
            }

            if (candles.isEmpty()) {
                return@withContext AnalyzedInstrument(
                    symbol = symbol,
                    interval = tf.label,
                    source = source,
                    error = "Data candle kosong"
                )
            }

            val indicators = IndicatorEngine.calculateAll(candles)
            val smc = SmcAndSignalEngine.analyzeSmc(candles, indicators.latestAtr14)
            val signal = SmcAndSignalEngine.generateSignal(symbol, tf.label, candles, indicators, smc)

            AnalyzedInstrument(
                symbol = symbol,
                interval = tf.label,
                source = source,
                candles = candles,
                indicators = indicators,
                smc = smc,
                signal = signal,
                error = null
            )
        } catch (e: Exception) {
            AnalyzedInstrument(
                symbol = symbol,
                interval = tf.label,
                source = if (apiKey.isNotBlank()) "Twelve Data" else "Yahoo Finance",
                error = e.message ?: "Koneksi gagal"
            )
        }
    }

    private fun fetchTwelveData(symbol: String, tf: TimeframeOption, apiKey: String): List<Candle> {
        val encodedSymbol = URLEncoder.encode(symbol, "UTF-8")
        val encodedKey = URLEncoder.encode(apiKey, "UTF-8")
        val url = URL(
            "https://api.twelvedata.com/time_series" +
                "?symbol=$encodedSymbol&interval=${tf.twelveDataInterval}&outputsize=220&apikey=$encodedKey"
        )
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 15000
            readTimeout = 15000
        }
        try {
            val code = conn.responseCode
            val stream = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?: throw IllegalStateException("Respons server kosong (HTTP $code)")
            val body = stream.bufferedReader().use { it.readText() }
            val json = JSONObject(body)
            if (code !in 200..299 || json.optString("status") == "error") {
                throw IllegalStateException(json.optString("message", "HTTP $code"))
            }
            val values = json.optJSONArray("values")
                ?: throw IllegalStateException("Respons tidak memiliki data candle")

            val list = mutableListOf<Candle>()
            for (i in 0 until values.length()) {
                val obj = values.getJSONObject(i)
                val o = obj.optDouble("open", Double.NaN)
                val h = obj.optDouble("high", Double.NaN)
                val l = obj.optDouble("low", Double.NaN)
                val c = obj.optDouble("close", Double.NaN)
                val v = obj.optDouble("volume", 0.0)
                if (o.isNaN() || h.isNaN() || l.isNaN() || c.isNaN()) continue
                val dt = obj.optString("datetime")
                val ts = try {
                    when {
                        dt.contains(" ") -> Instant.parse(dt.replace(" ", "T") + "Z").epochSecond
                        dt.contains("T") -> Instant.parse(dt).epochSecond
                        else -> LocalDate.parse(dt).atStartOfDay(ZoneOffset.UTC).toEpochSecond()
                    }
                } catch (_: Exception) {
                    (values.length() - i).toLong()
                }
                list.add(
                    Candle(
                        time = dt,
                        timestamp = ts,
                        open = o,
                        high = maxOf(h, o, c),
                        low = minOf(l, o, c),
                        close = c,
                        volume = if (v.isNaN()) 0.0 else v
                    )
                )
            }
            list.sortBy { it.timestamp }
            return list.takeLast(220)
        } finally {
            conn.disconnect()
        }
    }

    private fun fetchYahooFinance(symbol: String, tf: TimeframeOption): List<Candle> {
        val yahooSym = yahooMap[symbol] ?: throw IllegalArgumentException("Symbol tidak dikenal: $symbol")
        val hosts = listOf("query1.finance.yahoo.com", "query2.finance.yahoo.com")
        var lastError: Exception? = null

        for (host in hosts) {
            val url = URL(
                "https://$host/v8/finance/chart/${URLEncoder.encode(yahooSym, "UTF-8")}" +
                    "?interval=${tf.yahooInterval}&range=${tf.yahooRange}"
            )
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14)")
                connectTimeout = 15000
                readTimeout = 15000
            }
            try {
                val code = conn.responseCode
                val stream = (if (code in 200..299) conn.inputStream else conn.errorStream)
                    ?: throw IllegalStateException("Respons kosong (HTTP $code)")
                val body = stream.bufferedReader().use { it.readText() }
                if (code !in 200..299) throw IllegalStateException("HTTP $code")

                val json = JSONObject(body)
                val result = json.optJSONObject("chart")?.optJSONArray("result")?.optJSONObject(0)
                    ?: throw IllegalStateException("Data chart tidak tersedia")
            val timestamps = result.optJSONArray("timestamp") ?: return emptyList()
            val quote = result.optJSONObject("indicators")?.optJSONArray("quote")?.optJSONObject(0)
                ?: return emptyList()

            val opens = quote.optJSONArray("open") ?: return emptyList()
            val highs = quote.optJSONArray("high") ?: return emptyList()
            val lows = quote.optJSONArray("low") ?: return emptyList()
            val closes = quote.optJSONArray("close") ?: return emptyList()
            val volumes = quote.optJSONArray("volume")

            val raw = mutableListOf<Candle>()
            for (i in 0 until timestamps.length()) {
                val ts = timestamps.optLong(i, -1L)
                val o = opens.optDouble(i, Double.NaN)
                val h = highs.optDouble(i, Double.NaN)
                val l = lows.optDouble(i, Double.NaN)
                val c = closes.optDouble(i, Double.NaN)
                val v = volumes?.optDouble(i, 0.0) ?: 0.0
                if (ts <= 0L || o.isNaN() || h.isNaN() || l.isNaN() || c.isNaN() || c <= 0.0) continue
                raw.add(
                    Candle(
                        time = utcFormatter.format(Instant.ofEpochSecond(ts)) + " UTC",
                        timestamp = ts,
                        open = o,
                        high = maxOf(h, o, c),
                        low = minOf(l, o, c),
                        close = c,
                        volume = if (v.isNaN()) 0.0 else v
                    )
                )
            }

                val finalCandles = if (tf.aggregate4h) aggregate4H(raw) else raw
                return finalCandles.takeLast(220)
            } catch (e: Exception) {
                lastError = e
            } finally {
                conn.disconnect()
            }
        }
        throw lastError ?: IllegalStateException("Gagal mengambil data market")
    }

    private fun aggregate4H(candles: List<Candle>): List<Candle> {
        val grouped = candles.groupBy { (it.timestamp / 14400L) * 14400L }
        return grouped.keys.sorted().mapNotNull { bucket ->
            val group = grouped[bucket] ?: return@mapNotNull null
            if (group.isEmpty()) return@mapNotNull null
            Candle(
                time = utcFormatter.format(Instant.ofEpochSecond(bucket)) + " UTC",
                timestamp = bucket,
                open = group.first().open,
                high = group.maxOf { it.high },
                low = group.minOf { it.low },
                close = group.last().close,
                volume = group.sumOf { it.volume }
            )
        }
    }
}
