package com.aitradingagent

import java.util.Locale
import kotlin.math.abs

object IndicatorEngine {

    fun digitsFor(symbol: String): Int = when (symbol) {
        "XAU/USD" -> 2
        "USD/JPY" -> 3
        else -> 5
    }

    fun pipSizeFor(symbol: String): Double = when (symbol) {
        "XAU/USD" -> 0.1
        "USD/JPY" -> 0.01
        else -> 0.0001
    }

    fun formatPrice(symbol: String, value: Double?): String {
        if (value == null || value.isNaN() || value.isInfinite()) return "-"
        return String.format(Locale.US, "%.${digitsFor(symbol)}f", value)
    }

    fun computeEma(values: List<Double>, period: Int): List<Double?> {
        val result = MutableList<Double?>(values.size) { null }
        if (values.size < period) return result

        var ema = values.take(period).average()
        result[period - 1] = ema
        val k = 2.0 / (period + 1)
        for (i in period until values.size) {
            ema = values[i] * k + ema * (1.0 - k)
            result[i] = ema
        }
        return result
    }

    fun computeRsi(closes: List<Double>, period: Int = 14): List<Double?> {
        val result = MutableList<Double?>(closes.size) { null }
        if (closes.size <= period) return result

        var gainSum = 0.0
        var lossSum = 0.0
        for (i in 1..period) {
            val diff = closes[i] - closes[i - 1]
            if (diff >= 0.0) gainSum += diff else lossSum += abs(diff)
        }
        var avgGain = gainSum / period
        var avgLoss = lossSum / period
        result[period] = if (avgLoss == 0.0) 100.0 else 100.0 - (100.0 / (1.0 + avgGain / avgLoss))

        for (i in (period + 1) until closes.size) {
            val diff = closes[i] - closes[i - 1]
            val gain = if (diff > 0.0) diff else 0.0
            val loss = if (diff < 0.0) abs(diff) else 0.0
            avgGain = (avgGain * (period - 1) + gain) / period
            avgLoss = (avgLoss * (period - 1) + loss) / period
            result[i] = if (avgLoss == 0.0) 100.0 else 100.0 - (100.0 / (1.0 + avgGain / avgLoss))
        }
        return result
    }

    fun computeMacd(
        closes: List<Double>,
        fast: Int = 12,
        slow: Int = 26,
        signalPeriod: Int = 9
    ): Triple<List<Double?>, List<Double?>, List<Double?>> {
        val emaFast = computeEma(closes, fast)
        val emaSlow = computeEma(closes, slow)
        val macdLine = MutableList<Double?>(closes.size) { null }
        val validVals = mutableListOf<Double>()
        val validIndices = mutableListOf<Int>()

        for (i in closes.indices) {
            val f = emaFast[i]
            val s = emaSlow[i]
            if (f != null && s != null) {
                val m = f - s
                macdLine[i] = m
                validVals.add(m)
                validIndices.add(i)
            }
        }

        val macdSignal = MutableList<Double?>(closes.size) { null }
        val macdHist = MutableList<Double?>(closes.size) { null }
        val rawSignal = computeEma(validVals, signalPeriod)

        for (j in validIndices.indices) {
            val idx = validIndices[j]
            val sig = rawSignal[j]
            val m = macdLine[idx]
            if (sig != null && m != null) {
                macdSignal[idx] = sig
                macdHist[idx] = m - sig
            }
        }
        return Triple(macdLine, macdSignal, macdHist)
    }

    fun computeAtr(candles: List<Candle>, period: Int = 14): List<Double?> {
        val result = MutableList<Double?>(candles.size) { null }
        if (candles.size <= period) return result

        val trs = mutableListOf(candles[0].high - candles[0].low)
        for (i in 1 until candles.size) {
            val curr = candles[i]
            val prevClose = candles[i - 1].close
            val tr = maxOf(
                curr.high - curr.low,
                abs(curr.high - prevClose),
                abs(curr.low - prevClose)
            )
            trs.add(tr)
        }

        var prevAtr = (1..period).sumOf { trs[it] } / period
        result[period] = prevAtr
        for (i in (period + 1) until candles.size) {
            prevAtr = (prevAtr * (period - 1) + trs[i]) / period
            result[i] = prevAtr
        }
        return result
    }

    fun calculateAll(candles: List<Candle>): IndicatorSeries {
        val closes = candles.map { it.close }
        val ema20 = computeEma(closes, 20)
        val ema50 = computeEma(closes, 50)
        val ema200 = computeEma(closes, 200)
        val rsi14 = computeRsi(closes, 14)
        val (macdLine, macdSignal, macdHist) = computeMacd(closes)
        val atr14 = computeAtr(candles, 14)

        return IndicatorSeries(
            ema20 = ema20,
            ema50 = ema50,
            ema200 = ema200,
            rsi14 = rsi14,
            macdLine = macdLine,
            macdSignal = macdSignal,
            macdHist = macdHist,
            atr14 = atr14,
            latestEma20 = ema20.lastOrNull { it != null },
            latestEma50 = ema50.lastOrNull { it != null },
            latestEma200 = ema200.lastOrNull { it != null },
            latestRsi14 = rsi14.lastOrNull { it != null },
            latestMacdHist = macdHist.lastOrNull { it != null },
            latestAtr14 = atr14.lastOrNull { it != null }
        )
    }
}
