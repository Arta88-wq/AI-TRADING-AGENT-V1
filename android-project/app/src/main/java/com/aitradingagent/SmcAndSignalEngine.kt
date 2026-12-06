package com.aitradingagent

import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

object SmcAndSignalEngine {

    fun analyzeSmc(candles: List<Candle>, latestAtr: Double?): SmcAnalysis {
        val len = candles.size
        if (len < 15) {
            val lastClose = candles.lastOrNull()?.close ?: 0.0
            return SmcAnalysis(
                bias = SmcBias.NETRAL,
                swings = emptyList(),
                events = emptyList(),
                lastEvent = null,
                orderBlocks = emptyList(),
                fvgs = emptyList(),
                equilibrium = lastClose,
                dealingHigh = lastClose,
                dealingLow = lastClose,
                zonePosition = ZonePosition.EQUILIBRIUM
            )
        }

        val pivotLen = 3
        val swings = mutableListOf<SwingPoint>()
        for (i in pivotLen until (len - pivotLen)) {
            val curr = candles[i]
            var isHigh = true
            var isLow = true
            for (j in (i - pivotLen)..(i + pivotLen)) {
                if (j == i) continue
                if (candles[j].high >= curr.high) isHigh = false
                if (candles[j].low <= curr.low) isLow = false
            }
            if (isHigh) swings.add(SwingPoint(i, curr.time, curr.high, true))
            if (isLow) swings.add(SwingPoint(i, curr.time, curr.low, false))
        }

        val events = mutableListOf<StructureEvent>()
        val orderBlocks = mutableListOf<OrderBlock>()
        var trend = SmcBias.NETRAL
        var activeHigh: SwingPoint? = null
        var activeLow: SwingPoint? = null
        var brokenHighIdx = -1
        var brokenLowIdx = -1

        for (i in candles.indices) {
            swings.filter { it.index == i }.forEach { s ->
                if (s.isHigh) activeHigh = s else activeLow = s
            }
            val c = candles[i]
            val ah = activeHigh
            if (ah != null && ah.index != brokenHighIdx && i > ah.index && c.close > ah.price) {
                val type = if (trend == SmcBias.BEARISH) "CHoCH" else "BOS"
                events.add(StructureEvent(i, type, SmcBias.BULLISH, ah.price))
                trend = SmcBias.BULLISH
                brokenHighIdx = ah.index

                for (k in (i - 1) downTo max(0, ah.index - 2)) {
                    if (candles[k].close < candles[k].open) {
                        val obTop = candles[k].high
                        val obBot = candles[k].low
                        val mitigated = ((i + 1) until len).any { candles[it].close < obBot }
                        orderBlocks.add(OrderBlock(true, k, obTop, obBot, mitigated))
                        break
                    }
                }
            }

            val al = activeLow
            if (al != null && al.index != brokenLowIdx && i > al.index && c.close < al.price) {
                val type = if (trend == SmcBias.BULLISH) "CHoCH" else "BOS"
                events.add(StructureEvent(i, type, SmcBias.BEARISH, al.price))
                trend = SmcBias.BEARISH
                brokenLowIdx = al.index

                for (k in (i - 1) downTo max(0, al.index - 2)) {
                    if (candles[k].close > candles[k].open) {
                        val obTop = candles[k].high
                        val obBot = candles[k].low
                        val mitigated = ((i + 1) until len).any { candles[it].close > obTop }
                        orderBlocks.add(OrderBlock(false, k, obTop, obBot, mitigated))
                        break
                    }
                }
            }
        }

        val fvgs = mutableListOf<FairValueGap>()
        val fvgStart = max(2, len - 100)
        val minGap = (latestAtr ?: 0.0) * 0.15
        for (i in fvgStart until len) {
            val prev2 = candles[i - 2]
            val curr = candles[i]
            if (curr.low > prev2.high && (curr.low - prev2.high) >= minGap) {
                val filled = ((i + 1) until len).any { candles[it].low <= prev2.high }
                fvgs.add(FairValueGap(true, i - 1, curr.low, prev2.high, filled))
            }
            if (curr.high < prev2.low && (prev2.low - curr.high) >= minGap) {
                val filled = ((i + 1) until len).any { candles[it].high >= prev2.low }
                fvgs.add(FairValueGap(false, i - 1, prev2.low, curr.high, filled))
            }
        }

        val rangeSlice = candles.takeLast(50)
        val dealingHigh = rangeSlice.maxOf { it.high }
        val dealingLow = rangeSlice.minOf { it.low }
        val eq = (dealingHigh + dealingLow) / 2.0
        val ratio = (candles.last().close - dealingLow) / max(dealingHigh - dealingLow, 1e-9)
        val zonePos = when {
            ratio >= 0.58 -> ZonePosition.PREMIUM
            ratio <= 0.42 -> ZonePosition.DISCOUNT
            else -> ZonePosition.EQUILIBRIUM
        }

        val activeObs = orderBlocks.filter { !it.mitigated }.takeLast(4).ifEmpty { orderBlocks.takeLast(3) }
        val activeFvgs = fvgs.filter { !it.filled }.takeLast(5).ifEmpty { fvgs.takeLast(4) }

        return SmcAnalysis(
            bias = trend,
            swings = swings.takeLast(14),
            events = events.takeLast(6),
            lastEvent = events.lastOrNull(),
            orderBlocks = activeObs,
            fvgs = activeFvgs,
            equilibrium = eq,
            dealingHigh = dealingHigh,
            dealingLow = dealingLow,
            zonePosition = zonePos
        )
    }

    fun generateSignal(
        symbol: String,
        tfLabel: String,
        candles: List<Candle>,
        ind: IndicatorSeries,
        smc: SmcAnalysis
    ): TradingSignal {
        val latest = candles.last()
        val price = latest.close
        val ema20 = ind.latestEma20
        val ema50 = ind.latestEma50
        val ema200 = ind.latestEma200
        val rsi = ind.latestRsi14
        val macdHist = ind.latestMacdHist
        val atr = ind.latestAtr14 ?: max(latest.high - latest.low, price * 0.002)

        var bull = 0
        var bear = 0
        val factors = mutableListOf<ConfluenceFactor>()

        if (ema20 != null && ema50 != null) {
            when {
                price > ema20 && ema20 > ema50 && (ema200 == null || ema50 > ema200) -> {
                    bull += 2
                    factors.add(ConfluenceFactor("Tren EMA (20/50/200)", SmcBias.BULLISH, "Harga di atas struktur EMA naik"))
                }
                price < ema20 && ema20 < ema50 && (ema200 == null || ema50 < ema200) -> {
                    bear += 2
                    factors.add(ConfluenceFactor("Tren EMA (20/50/200)", SmcBias.BEARISH, "Harga di bawah struktur EMA turun"))
                }
                price > ema50 -> {
                    bull += 1
                    factors.add(ConfluenceFactor("Tren EMA (20/50/200)", SmcBias.BULLISH, "Bertahan di atas EMA 50"))
                }
                else -> {
                    bear += 1
                    factors.add(ConfluenceFactor("Tren EMA (20/50/200)", SmcBias.BEARISH, "Tertahan di bawah EMA 50"))
                }
            }
        }

        when (smc.bias) {
            SmcBias.BULLISH -> {
                bull += 2
                factors.add(ConfluenceFactor("Struktur SMC/ICT", SmcBias.BULLISH, "${smc.lastEvent?.type ?: "Bias"} Bullish"))
            }
            SmcBias.BEARISH -> {
                bear += 2
                factors.add(ConfluenceFactor("Struktur SMC/ICT", SmcBias.BEARISH, "${smc.lastEvent?.type ?: "Bias"} Bearish"))
            }
            SmcBias.NETRAL -> {
                factors.add(ConfluenceFactor("Struktur SMC/ICT", SmcBias.NETRAL, "Konsolidasi tanpa BOS/CHoCH dominan"))
            }
        }

        if (rsi != null) {
            when {
                rsi in 50.0..68.0 -> {
                    bull += 1
                    factors.add(ConfluenceFactor("Momentum RSI (14)", SmcBias.BULLISH, "RSI %.1f positif".format(rsi)))
                }
                rsi in 32.0..50.0 -> {
                    bear += 1
                    factors.add(ConfluenceFactor("Momentum RSI (14)", SmcBias.BEARISH, "RSI %.1f negatif".format(rsi)))
                }
                rsi > 70.0 -> {
                    bear += 1
                    factors.add(ConfluenceFactor("Momentum RSI (14)", SmcBias.BEARISH, "Overbought (%.1f)".format(rsi)))
                }
                else -> {
                    bull += 1
                    factors.add(ConfluenceFactor("Momentum RSI (14)", SmcBias.BULLISH, "Oversold (%.1f)".format(rsi)))
                }
            }
        }

        if (macdHist != null) {
            if (macdHist > 0.0) {
                bull += 1
                factors.add(ConfluenceFactor("MACD (12,26,9)", SmcBias.BULLISH, "Histogram positif"))
            } else {
                bear += 1
                factors.add(ConfluenceFactor("MACD (12,26,9)", SmcBias.BEARISH, "Histogram negatif"))
            }
        }

        val nearBullZone = smc.orderBlocks.any { it.isBullish && price in (it.bottom - atr)..(it.top + atr * 1.5) } ||
            smc.fvgs.any { it.isBullish && price in (it.bottom - atr)..(it.top + atr * 1.5) }
        val nearBearZone = smc.orderBlocks.any { !it.isBullish && price in (it.bottom - atr * 1.5)..(it.top + atr) } ||
            smc.fvgs.any { !it.isBullish && price in (it.bottom - atr * 1.5)..(it.top + atr) }

        when {
            nearBullZone || smc.zonePosition == ZonePosition.DISCOUNT -> {
                bull += 1
                factors.add(ConfluenceFactor("Zona OB/FVG & Equilibrium", SmcBias.BULLISH, "Zona Discount / Bullish OB-FVG"))
            }
            nearBearZone || smc.zonePosition == ZonePosition.PREMIUM -> {
                bear += 1
                factors.add(ConfluenceFactor("Zona OB/FVG & Equilibrium", SmcBias.BEARISH, "Zona Premium / Bearish OB-FVG"))
            }
            else -> {
                factors.add(ConfluenceFactor("Zona OB/FVG & Equilibrium", SmcBias.NETRAL, "Di sekitar Equilibrium 50%"))
            }
        }

        val action = when {
            bull >= 4 && bull - bear >= 2 && (rsi == null || rsi < 72.0) -> SignalAction.BUY
            bear >= 4 && bear - bull >= 2 && (rsi == null || rsi > 28.0) -> SignalAction.SELL
            else -> SignalAction.WAIT
        }

        val conviction = when {
            action != SignalAction.WAIT && max(bull, bear) >= 6 -> "Tinggi"
            action != SignalAction.WAIT -> "Sedang"
            else -> "Rendah"
        }

        val pipSize = IndicatorEngine.pipSizeFor(symbol)
        var sl: Double? = null
        var tp1: Double? = null
        var tp2: Double? = null
        var slPips: Double? = null

        if (action == SignalAction.BUY) {
            val swingLow = smc.swings.lastOrNull { !it.isHigh }?.price
            val rawDist = if (swingLow != null && swingLow < price) price - (swingLow - atr * 0.6) else atr * 1.6
            val dist = min(atr * 2.8, max(atr * 1.1, rawDist))
            sl = price - dist
            tp1 = price + dist * 1.5
            tp2 = price + dist * 2.8
            slPips = (dist / pipSize)
        } else if (action == SignalAction.SELL) {
            val swingHigh = smc.swings.lastOrNull { it.isHigh }?.price
            val rawDist = if (swingHigh != null && swingHigh > price) (swingHigh + atr * 0.6) - price else atr * 1.6
            val dist = min(atr * 2.8, max(atr * 1.1, rawDist))
            sl = price + dist
            tp1 = price - dist * 1.5
            tp2 = price - dist * 2.8
            slPips = (dist / pipSize)
        }

        val summary = when (action) {
            SignalAction.BUY -> "Konfluensi BUY ($bull/7 poin): Struktur & momentum mendukung kenaikan. Cek spread di MT5."
            SignalAction.SELL -> "Konfluensi SELL ($bear/7 poin): Struktur & momentum mendukung penurunan. Tunggu konfirmasi candle."
            SignalAction.WAIT -> "WAIT: Konfluensi belum searah (Bull $bull vs Bear $bear). Pantau level Equilibrium ${IndicatorEngine.formatPrice(symbol, smc.equilibrium)}."
        }

        return TradingSignal(
            symbol = symbol,
            timeframe = tfLabel,
            action = action,
            conviction = conviction,
            entry = price,
            sl = sl,
            tp1 = tp1,
            tp2 = tp2,
            slDistancePips = slPips,
            bullishScore = bull,
            bearishScore = bear,
            summary = summary,
            factors = factors
        )
    }

    fun calculateRisk(
        symbol: String,
        balanceUsd: Double,
        riskPct: Double,
        entry: Double,
        sl: Double,
        tp1: Double,
        tp2: Double,
        leverage: Int
    ): RiskResult {
        val pipSize = IndicatorEngine.pipSizeFor(symbol)
        val slPips = max(0.1, abs(entry - sl) / pipSize)
        val pipValuePerLot = if (symbol == "USD/JPY" && entry > 0.0) 1000.0 / entry else 10.0
        val targetRisk = max(0.0, balanceUsd * (riskPct / 100.0))
        val rawLot = targetRisk / (slPips * pipValuePerLot)
        val lot = max(0.01, floor(rawLot * 100.0) / 100.0)
        val actualRisk = lot * slPips * pipValuePerLot
        val tp1Pips = abs(tp1 - entry) / pipSize
        val tp2Pips = abs(tp2 - entry) / pipSize
        val notional = when (symbol) {
            "XAU/USD" -> entry * 100.0
            "EUR/USD", "GBP/USD" -> entry * 100000.0
            else -> 100000.0
        }
        return RiskResult(
            slPips = slPips,
            recommendedLot = lot,
            actualRiskUsd = actualRisk,
            potentialTp1Usd = lot * tp1Pips * pipValuePerLot,
            potentialTp2Usd = lot * tp2Pips * pipValuePerLot,
            estimatedMarginUsd = (notional * lot) / max(1, leverage),
            rr1 = tp1Pips / slPips,
            rr2 = tp2Pips / slPips
        )
    }
}
