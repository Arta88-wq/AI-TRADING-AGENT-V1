package com.aitradingagent

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

@Composable
fun CandlestickCanvas(
    instrument: AnalyzedInstrument,
    showEma: Boolean,
    showOb: Boolean,
    showFvg: Boolean,
    showLevels: Boolean,
    candleCount: Int = 55,
    chartHeightDp: Int = 230,
    modifier: Modifier = Modifier
) {
    val candles = instrument.candles
    val start = max(0, candles.size - candleCount)
    val slice = candles.drop(start)
    val textMeasurer = rememberTextMeasurer()

    if (slice.isEmpty()) {
        Box(
            modifier = modifier
                .fillMaxWidth()
                .height(chartHeightDp.dp)
                .clip(RoundedCornerShape(14.dp))
                .background(Color(0xFF07172B))
                .border(1.dp, Color(0xFF224064), RoundedCornerShape(14.dp)),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = instrument.error ?: "Memuat data candle untuk ${instrument.symbol}...",
                style = MaterialTheme.typography.bodySmall,
                color = Color(0xFFA5B4CA)
            )
        }
        return
    }

    val highPrice = slice.maxOf { it.high }
    val lowPrice = slice.minOf { it.low }
    val lastCandle = slice.last()
    val lastClose = lastCandle.close
    val lastBullish = lastCandle.close >= lastCandle.open

    val firstLabel = formatTimeShort(slice.first().time)
    val t2 = formatTimeShort(slice[(slice.size * 1) / 3].time)
    val t3 = formatTimeShort(slice[(slice.size * 2) / 3].time)
    val lastLabel = formatTimeShort(lastCandle.time)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(Color(0xFF07172B))
            .border(1.dp, Color(0xFF224064), RoundedCornerShape(14.dp))
            .padding(horizontal = 8.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(chartHeightDp.dp)
                .clipToBounds()
        ) {
            val padLeft = 4f
            val rightAxisW = 148f
            val padTop = 10f
            val padBottom = 10f
            val plotW = (size.width - padLeft - rightAxisW).coerceAtLeast(80f)
            val plotH = (size.height - padTop - padBottom).coerceAtLeast(80f)
            val volHeight = plotH * 0.18f
            val pricePlotH = plotH - volHeight

            val ema20Slice = instrument.indicators?.ema20?.drop(start).orEmpty()
            val ema50Slice = instrument.indicators?.ema50?.drop(start).orEmpty()
            val ema200Slice = instrument.indicators?.ema200?.drop(start).orEmpty()

            var minPrice = lowPrice
            var maxPrice = highPrice

            if (showEma) {
                listOf(ema20Slice, ema50Slice, ema200Slice).forEach { series ->
                    series.filterNotNull().forEach { v ->
                        minPrice = min(minPrice, v)
                        maxPrice = max(maxPrice, v)
                    }
                }
            }
            if (showLevels && instrument.signal != null && instrument.signal.action != SignalAction.WAIT) {
                instrument.signal.sl?.let {
                    minPrice = min(minPrice, it)
                    maxPrice = max(maxPrice, it)
                }
                instrument.signal.tp1?.let {
                    minPrice = min(minPrice, it)
                    maxPrice = max(maxPrice, it)
                }
            }

            val span = max(maxPrice - minPrice, 1e-6)
            minPrice -= span * 0.06
            maxPrice += span * 0.06

            fun priceToY(p: Double): Float {
                val ratio = ((p - minPrice) / (maxPrice - minPrice)).toFloat()
                return padTop + pricePlotH - ratio * pricePlotH
            }

            val stepX = plotW / slice.size
            val bodyW = (stepX * 0.60f).coerceIn(3f, 14f)
            fun idxToX(localIdx: Int): Float = padLeft + localIdx * stepX + stepX / 2f

            val axisTextStyle = TextStyle(
                color = Color(0xFF9BB8DC),
                fontSize = 9.sp,
                fontFamily = FontFamily.Monospace
            )

            // Horizontal grid lines + Right Y-Axis tick labels
            for (i in 0..4) {
                val ratio = i / 4f
                val y = padTop + pricePlotH * ratio
                val tickPrice = maxPrice - (maxPrice - minPrice) * ratio
                drawLine(
                    color = Color(0xFF254162).copy(alpha = 0.6f),
                    start = Offset(padLeft, y),
                    end = Offset(padLeft + plotW, y),
                    strokeWidth = 1f
                )
                val label = IndicatorEngine.formatPrice(instrument.symbol, tickPrice)
                val measured = textMeasurer.measure(label, axisTextStyle)
                drawText(
                    textLayoutResult = measured,
                    topLeft = Offset(
                        padLeft + plotW + 10f,
                        (y - measured.size.height / 2f).coerceIn(0f, size.height - measured.size.height)
                    )
                )
            }

            // Vertical grid lines
            for (i in 0..5) {
                val x = padLeft + (plotW * i / 5f)
                drawLine(
                    color = Color(0xFF254162).copy(alpha = 0.35f),
                    start = Offset(x, padTop),
                    end = Offset(x, padTop + plotH),
                    strokeWidth = 1f
                )
            }

            // Fair Value Gaps
            if (showFvg) {
                instrument.smc?.fvgs?.forEach { fvg ->
                    val localIdx = max(0, fvg.index - start)
                    if (localIdx < slice.size && fvg.top >= minPrice && fvg.bottom <= maxPrice) {
                        val x1 = idxToX(localIdx)
                        val yTop = priceToY(fvg.top)
                        val yBot = priceToY(fvg.bottom)
                        val col = if (fvg.isBullish) Color(0x2820D6A0) else Color(0x28FF647C)
                        drawRect(
                            color = col,
                            topLeft = Offset(x1, yTop),
                            size = Size(max(0f, padLeft + plotW - x1), max(3f, yBot - yTop))
                        )
                    }
                }
            }

            // Order Blocks
            if (showOb) {
                instrument.smc?.orderBlocks?.forEach { ob ->
                    val localIdx = max(0, ob.startIndex - start)
                    if (localIdx < slice.size && ob.top >= minPrice && ob.bottom <= maxPrice) {
                        val x1 = idxToX(localIdx)
                        val yTop = priceToY(ob.top)
                        val yBot = priceToY(ob.bottom)
                        val col = if (ob.isBullish) Color(0x2A38BDF8) else Color(0x2AF5C451)
                        drawRect(
                            color = col,
                            topLeft = Offset(x1, yTop),
                            size = Size(max(0f, padLeft + plotW - x1), max(4f, yBot - yTop))
                        )
                    }
                }
            }

            // Volume histogram along bottom zone
            val maxVol = slice.maxOf { if (it.volume > 0.0) it.volume else (it.high - it.low) }.coerceAtLeast(1e-9)
            val volBaselineY = padTop + plotH
            slice.forEachIndexed { idx, c ->
                val x = idxToX(idx)
                val v = if (c.volume > 0.0) c.volume else (c.high - c.low)
                val barH = ((v / maxVol).toFloat() * volHeight * 0.92f).coerceAtLeast(4f)
                val isUp = c.close >= c.open
                drawRect(
                    color = if (isUp) Color(0x9920D6A0) else Color(0x99FF647C),
                    topLeft = Offset(x - bodyW / 2f, volBaselineY - barH),
                    size = Size(bodyW, barH)
                )
            }

            // Candlesticks
            slice.forEachIndexed { idx, c ->
                val x = idxToX(idx)
                val isUp = c.close >= c.open
                val color = if (isUp) Color(0xFF20D6A0) else Color(0xFFFF647C)
                val yHigh = priceToY(c.high)
                val yLow = priceToY(c.low)
                val yOpen = priceToY(c.open)
                val yClose = priceToY(c.close)
                drawLine(color = color, start = Offset(x, yHigh), end = Offset(x, yLow), strokeWidth = 2f)
                drawRect(
                    color = color,
                    topLeft = Offset(x - bodyW / 2f, min(yOpen, yClose)),
                    size = Size(bodyW, max(2.5f, abs(yClose - yOpen)))
                )
            }

            // EMAs
            if (showEma) {
                fun drawEmaPath(series: List<Double?>, color: Color) {
                    val path = Path()
                    var started = false
                    series.forEachIndexed { i, v ->
                        if (v != null && i < slice.size) {
                            val pt = Offset(idxToX(i), priceToY(v))
                            if (!started) {
                                path.moveTo(pt.x, pt.y)
                                started = true
                            } else {
                                path.lineTo(pt.x, pt.y)
                            }
                        }
                    }
                    if (started) {
                        drawPath(path = path, color = color, style = Stroke(width = 2.4f, cap = StrokeCap.Round))
                    }
                }
                drawEmaPath(ema200Slice, Color(0xFFA855F7))
                drawEmaPath(ema50Slice, Color(0xFF38BDF8))
                drawEmaPath(ema20Slice, Color(0xFFF5C451))
            }

            // Entry / SL / TP dashed lines
            if (showLevels && instrument.signal != null && instrument.signal.action != SignalAction.WAIT) {
                val dash = PathEffect.dashPathEffect(floatArrayOf(10f, 7f), 0f)
                val sig = instrument.signal
                drawLine(
                    color = Color(0xFF38BDF8),
                    start = Offset(padLeft, priceToY(sig.entry)),
                    end = Offset(padLeft + plotW, priceToY(sig.entry)),
                    strokeWidth = 1.8f,
                    pathEffect = dash
                )
                sig.sl?.let {
                    drawLine(
                        color = Color(0xFFFF647C),
                        start = Offset(padLeft, priceToY(it)),
                        end = Offset(padLeft + plotW, priceToY(it)),
                        strokeWidth = 1.8f,
                        pathEffect = dash
                    )
                }
                sig.tp1?.let {
                    drawLine(
                        color = Color(0xFF20D6A0),
                        start = Offset(padLeft, priceToY(it)),
                        end = Offset(padLeft + plotW, priceToY(it)),
                        strokeWidth = 1.8f,
                        pathEffect = dash
                    )
                }
            }

            // Highlighted Current Price Pill Tag on Right Y-Axis
            val currentY = priceToY(lastClose).coerceIn(padTop + 12f, padTop + pricePlotH - 12f)
            val pillColor = if (lastBullish) Color(0xFF20D6A0) else Color(0xFFFF647C)
            drawLine(
                color = pillColor.copy(alpha = 0.7f),
                start = Offset(padLeft, currentY),
                end = Offset(padLeft + plotW, currentY),
                strokeWidth = 1.4f,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 6f), 0f)
            )
            val badgeStyle = TextStyle(
                color = Color(0xFF04121B),
                fontSize = 9.5.sp,
                fontWeight = FontWeight.Bold,
                fontFamily = FontFamily.Monospace
            )
            val priceStr = IndicatorEngine.formatPrice(instrument.symbol, lastClose)
            val priceMeasured = textMeasurer.measure(priceStr, badgeStyle)
            val pillW = (rightAxisW - 8f).coerceAtLeast(priceMeasured.size.width + 14f)
            val pillH = priceMeasured.size.height + 10f
            drawRoundRect(
                color = pillColor,
                topLeft = Offset(padLeft + plotW + 4f, currentY - pillH / 2f),
                size = Size(pillW, pillH),
                cornerRadius = CornerRadius(8f, 8f)
            )
            drawText(
                textLayoutResult = priceMeasured,
                topLeft = Offset(
                    padLeft + plotW + 4f + (pillW - priceMeasured.size.width) / 2f,
                    currentY - priceMeasured.size.height / 2f
                )
            )
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(end = 52.dp),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(firstLabel, color = Color(0xFF8FB0D9), fontSize = 10.sp, fontFamily = FontFamily.Monospace)
            Text(t2, color = Color(0xFF8FB0D9), fontSize = 10.sp, fontFamily = FontFamily.Monospace)
            Text(t3, color = Color(0xFF8FB0D9), fontSize = 10.sp, fontFamily = FontFamily.Monospace)
            Text(lastLabel, color = Color(0xFF8FB0D9), fontSize = 10.sp, fontFamily = FontFamily.Monospace)
        }
    }
}

private fun formatTimeShort(raw: String): String {
    if (raw.length >= 16 && raw[10] == ' ') {
        return raw.substring(11, 16)
    }
    if (raw.length >= 10) {
        return raw.substring(5, 10)
    }
    return raw
}
