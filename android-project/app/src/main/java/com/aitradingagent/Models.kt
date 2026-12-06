package com.aitradingagent

enum class TimeframeOption(
    val label: String,
    val twelveDataInterval: String,
    val yahooInterval: String,
    val yahooRange: String,
    val aggregate4h: Boolean = false
) {
    M5("M5", "5min", "5m", "5d"),
    M15("M15", "15min", "15m", "1mo"),
    H1("H1", "1h", "1h", "3mo"),
    H4("H4", "4h", "1h", "6mo", true),
    D1("D1", "1day", "1d", "2y")
}

data class Candle(
    val time: String,
    val timestamp: Long,
    val open: Double,
    val high: Double,
    val low: Double,
    val close: Double,
    val volume: Double = 0.0
)

data class IndicatorSeries(
    val ema20: List<Double?>,
    val ema50: List<Double?>,
    val ema200: List<Double?>,
    val rsi14: List<Double?>,
    val macdLine: List<Double?>,
    val macdSignal: List<Double?>,
    val macdHist: List<Double?>,
    val atr14: List<Double?>,
    val latestEma20: Double?,
    val latestEma50: Double?,
    val latestEma200: Double?,
    val latestRsi14: Double?,
    val latestMacdHist: Double?,
    val latestAtr14: Double?
)

enum class SmcBias { BULLISH, BEARISH, NETRAL }
enum class ZonePosition { PREMIUM, DISCOUNT, EQUILIBRIUM }

data class SwingPoint(
    val index: Int,
    val time: String,
    val price: Double,
    val isHigh: Boolean
)

data class StructureEvent(
    val index: Int,
    val type: String, // "BOS" or "CHoCH"
    val direction: SmcBias,
    val level: Double
)

data class OrderBlock(
    val isBullish: Boolean,
    val startIndex: Int,
    val top: Double,
    val bottom: Double,
    val mitigated: Boolean
)

data class FairValueGap(
    val isBullish: Boolean,
    val index: Int,
    val top: Double,
    val bottom: Double,
    val filled: Boolean
)

data class SmcAnalysis(
    val bias: SmcBias,
    val swings: List<SwingPoint>,
    val events: List<StructureEvent>,
    val lastEvent: StructureEvent?,
    val orderBlocks: List<OrderBlock>,
    val fvgs: List<FairValueGap>,
    val equilibrium: Double,
    val dealingHigh: Double,
    val dealingLow: Double,
    val zonePosition: ZonePosition
)

enum class SignalAction { BUY, SELL, WAIT }

data class ConfluenceFactor(
    val name: String,
    val bias: SmcBias,
    val detail: String
)

data class TradingSignal(
    val symbol: String,
    val timeframe: String,
    val action: SignalAction,
    val conviction: String,
    val entry: Double,
    val sl: Double?,
    val tp1: Double?,
    val tp2: Double?,
    val slDistancePips: Double?,
    val bullishScore: Int,
    val bearishScore: Int,
    val summary: String,
    val factors: List<ConfluenceFactor>
)

data class AnalyzedInstrument(
    val symbol: String,
    val interval: String,
    val source: String,
    val candles: List<Candle> = emptyList(),
    val indicators: IndicatorSeries? = null,
    val smc: SmcAnalysis? = null,
    val signal: TradingSignal? = null,
    val error: String? = null
)

data class RiskResult(
    val slPips: Double,
    val recommendedLot: Double,
    val actualRiskUsd: Double,
    val potentialTp1Usd: Double,
    val potentialTp2Usd: Double,
    val estimatedMarginUsd: Double,
    val rr1: Double,
    val rr2: Double
)

data class JournalItem(
    val id: String,
    val time: String,
    val symbol: String,
    val timeframe: String,
    val action: String,
    val entry: String,
    val sl: String,
    val tp1: String,
    val lot: String,
    val status: String = "Menunggu"
)
