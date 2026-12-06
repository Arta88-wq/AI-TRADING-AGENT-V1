package com.example.aitradingagent

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.max
import kotlin.random.Random

private val Bg = Color(0xFF071426)
private val Panel = Color(0xFF102541)
private val Panel2 = Color(0xFF163354)
private val Cyan = Color(0xFF38BDF8)
private val Blue = Color(0xFF1677F8)
private val Green = Color(0xFF20D6A0)
private val Red = Color(0xFFFF647C)
private val Gold = Color(0xFFF5C451)
private val MainText = Color(0xFFF4F7FC)
private val Muted = Color(0xFFA5B4CA)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.statusBarColor = android.graphics.Color.rgb(7, 20, 38)
        window.navigationBarColor = android.graphics.Color.rgb(7, 20, 38)
        setContent { TradingAgentApp() }
    }
}

@Composable
fun TradingAgentApp() {
    var selectedTab by remember { mutableIntStateOf(0) }
    var selectedTimeframe by remember { mutableStateOf("M5") }

    MaterialTheme(
        colorScheme = darkColorScheme(
            background = Bg,
            surface = Panel,
            primary = Cyan,
            secondary = Green,
            onBackground = MainText,
            onSurface = MainText
        )
    ) {
        Box(
            Modifier
                .fillMaxSize()
                .background(Brush.verticalGradient(listOf(Color(0xFF0A1D37), Bg, Color(0xFF030B17))))
        ) {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 110.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                item { Header() }
                item { ConnectionPanel() }
                item { MarketWatch() }
                item { ChartPanel(selectedTimeframe) { selectedTimeframe = it } }
                item { SignalPanel() }
            }

            BottomNavigationBar(
                selected = selectedTab,
                onSelect = { selectedTab = it },
                modifier = Modifier.align(Alignment.BottomCenter)
            )
        }
    }
}

@Composable
private fun Header() {
    Row(
        Modifier.fillMaxWidth().padding(top = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("AI Trading ", color = MainText, fontSize = 25.sp, fontWeight = FontWeight.Bold)
                Text("Agent", color = Cyan, fontSize = 25.sp, fontWeight = FontWeight.Bold)
            }
            Text("Smart Analysis • Better Decision", color = Muted, fontSize = 12.sp)
        }
        Box {
            CircleIcon(Icons.Default.Notifications)
            Box(
                Modifier.align(Alignment.TopEnd).size(17.dp).clip(CircleShape).background(Red),
                contentAlignment = Alignment.Center
            ) { Text("3", fontSize = 10.sp, color = Color.White, fontWeight = FontWeight.Bold) }
        }
        Spacer(Modifier.width(10.dp))
        CircleIcon(Icons.Default.Settings)
    }
}

@Composable
private fun CircleIcon(icon: androidx.compose.ui.graphics.vector.ImageVector) {
    Box(
        Modifier.size(44.dp).shadow(8.dp, CircleShape)
            .background(Brush.linearGradient(listOf(Panel2, Color(0xFF08172B))), CircleShape)
            .border(1.dp, Color(0xFF42658E), CircleShape),
        contentAlignment = Alignment.Center
    ) { Icon(icon, null, tint = MainText, modifier = Modifier.size(21.dp)) }
}

@Composable
private fun GlassCard(
    modifier: Modifier = Modifier,
    contentPadding: PaddingValues = PaddingValues(14.dp),
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier
            .shadow(12.dp, RoundedCornerShape(22.dp))
            .clip(RoundedCornerShape(22.dp))
            .background(Brush.linearGradient(listOf(Color(0xFF1A385D), Color(0xFF0C1D35), Color(0xFF102A4B))))
            .border(1.dp, Color(0xFF426A99), RoundedCornerShape(22.dp))
            .padding(contentPadding),
        content = content
    )
}

@Composable
private fun ConnectionPanel() {
    GlassCard(Modifier.fillMaxWidth(), PaddingValues(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(10.dp).clip(CircleShape).background(Green))
                    Spacer(Modifier.width(8.dp))
                    Text("Connected", color = Green, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                }
                Spacer(Modifier.height(5.dp))
                Text("Live Market  ▮▮▮", color = Muted, fontSize = 12.sp)
            }
            Box(Modifier.width(1.dp).height(42.dp).background(Color(0xFF456386)))
            Spacer(Modifier.width(18.dp))
            Column(Modifier.weight(1.1f)) {
                Text("Account Mode", color = Muted, fontSize = 11.sp)
                Text("Signal Only  ⌄", color = MainText, fontSize = 17.sp, fontWeight = FontWeight.Bold)
            }
        }
    }
}

private data class MarketItem(
    val symbol: String, val flag: String, val price: String, val change: String, val positive: Boolean, val accent: Color
)

@Composable
private fun MarketWatch() {
    val markets = listOf(
        MarketItem("XAU/USD", "🟨", "2,348.75", "+0.42%", true, Gold),
        MarketItem("EUR/USD", "🇪🇺", "1.0876", "+0.21%", true, Cyan),
        MarketItem("GBP/USD", "🇬🇧", "1.2713", "+0.18%", true, Blue),
        MarketItem("USD/JPY", "🇯🇵", "149.32", "-0.12%", false, Red)
    )
    GlassCard(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Default.BarChart, null, tint = MainText)
            Spacer(Modifier.width(8.dp))
            Text("Market Watch", fontWeight = FontWeight.Bold, fontSize = 17.sp)
            Spacer(Modifier.weight(1f))
            Text("View All  ›", color = Muted, fontSize = 11.sp)
        }
        Spacer(Modifier.height(12.dp))
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            markets.forEach { item ->
                Column(
                    Modifier.width(105.dp).clip(RoundedCornerShape(17.dp))
                        .background(Brush.verticalGradient(listOf(item.accent.copy(alpha = .22f), Color(0xFF0B1A30))))
                        .border(1.dp, item.accent.copy(alpha = .75f), RoundedCornerShape(17.dp))
                        .padding(vertical = 11.dp, horizontal = 7.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(item.flag, fontSize = 21.sp)
                    Text(item.symbol, color = MainText, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                    Spacer(Modifier.height(4.dp))
                    Text(item.price, color = MainText, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                    Text("${if (item.positive) "▲" else "▼"} ${item.change}", color = if (item.positive) Green else Red, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun ChartPanel(timeframe: String, onTimeframe: (String) -> Unit) {
    val periods = listOf("M5", "M15", "H1", "H4", "D1")
    GlassCard(Modifier.fillMaxWidth(), PaddingValues(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("🟨", fontSize = 26.sp)
            Spacer(Modifier.width(8.dp))
            Column(Modifier.weight(1f)) {
                Text("XAU/USD  ⌄", fontWeight = FontWeight.Bold, fontSize = 17.sp)
                Text("Gold", color = Muted, fontSize = 11.sp)
            }
            Row(
                Modifier.clip(RoundedCornerShape(30.dp)).background(Color(0xFF0A1B32))
                    .border(1.dp, Color(0xFF355B86), RoundedCornerShape(30.dp)).padding(3.dp)
            ) {
                periods.forEach { p ->
                    TextButton(
                        onClick = { onTimeframe(p) },
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 4.dp),
                        colors = ButtonDefaults.textButtonColors(
                            containerColor = if (timeframe == p) Blue else Color.Transparent,
                            contentColor = MainText
                        )
                    ) { Text(p, fontSize = 10.sp) }
                }
            }
        }
        Spacer(Modifier.height(6.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("2,348.75", fontSize = 25.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.width(9.dp))
            Text("▲ +9.82 (+0.42%)", color = Green, fontSize = 12.sp, fontWeight = FontWeight.Bold)
        }
        Spacer(Modifier.height(8.dp))
        CandlestickChart(Modifier.fillMaxWidth().height(220.dp))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            listOf("06:00", "07:00", "08:00", "09:00").forEach {
                Text(it, color = Muted, fontSize = 10.sp)
            }
        }
    }
}

@Composable
private fun CandlestickChart(modifier: Modifier = Modifier) {
    val candles = remember {
        val random = Random(18)
        var value = .52f
        List(42) {
            val open = value
            value = (value + random.nextFloat() * .18f - .075f).coerceIn(.12f, .88f)
            val close = value
            val high = max(open, close) + random.nextFloat() * .10f
            val low = (minOf(open, close) - random.nextFloat() * .10f).coerceAtLeast(.05f)
            listOf(open, close, high.coerceAtMost(.98f), low)
        }
    }
    Canvas(modifier.clip(RoundedCornerShape(12.dp)).background(Color(0xFF07172B))) {
        val w = size.width
        val h = size.height
        val left = 4f
        val right = w - 5f
        val top = 8f
        val bottom = h - 22f
        for (i in 0..4) {
            val y = top + (bottom - top) * i / 4f
            drawLine(Color(0xFF294461).copy(alpha = .55f), Offset(left, y), Offset(right, y), 1f)
        }
        for (i in 0..6) {
            val x = left + (right - left) * i / 6f
            drawLine(Color(0xFF294461).copy(alpha = .35f), Offset(x, top), Offset(x, bottom), 1f)
        }
        val slot = (right - left) / candles.size
        candles.forEachIndexed { index, c ->
            val x = left + slot * (index + .5f)
            fun y(v: Float) = bottom - v * (bottom - top)
            val up = c[1] >= c[0]
            val color = if (up) Green else Red
            drawLine(color, Offset(x, y(c[2])), Offset(x, y(c[3])), 2f)
            val bodyTop = minOf(y(c[0]), y(c[1]))
            val bodyBottom = maxOf(y(c[0]), y(c[1]))
            drawRect(color, Offset(x - slot * .29f, bodyTop), Size(slot * .58f, max(3f, bodyBottom - bodyTop)))
        }
        // Moving-average overlays
        val ma1 = Path()
        val ma2 = Path()
        for (i in 0 until candles.size) {
            val x = left + slot * (i + .5f)
            val avg1 = candles[i][1]
            val avg2 = candles.take(i + 1).takeLast(8).map { it[1] }.average().toFloat()
            if (i == 0) { ma1.moveTo(x, y(avg1)); ma2.moveTo(x, y(avg2)) }
            else { ma1.lineTo(x, y(avg1)); ma2.lineTo(x, y(avg2)) }
        }
        drawPath(ma1, Cyan, style = Stroke(width = 2f, cap = StrokeCap.Round))
        drawPath(ma2, Color(0xFFFFB020), style = Stroke(width = 2f, cap = StrokeCap.Round))
        // Volume bars
        candles.forEachIndexed { index, c ->
            val x = left + slot * (index + .5f)
            val volumeHeight = (index * 17 % 29 + 8).toFloat()
            drawRect(
                if (c[1] >= c[0]) Green.copy(alpha = .65f) else Red.copy(alpha = .65f),
                Offset(x - slot * .30f, bottom - volumeHeight),
                Size(slot * .60f, volumeHeight)
            )
        }
    }
}

@Composable
private fun SignalPanel() {
    Row(
        Modifier.fillMaxWidth().shadow(12.dp, RoundedCornerShape(22.dp))
            .clip(RoundedCornerShape(22.dp))
            .background(Brush.horizontalGradient(listOf(Color(0xFF063D43), Color(0xFF102C4C), Color(0xFF102541))))
            .border(1.dp, Green.copy(alpha = .8f), RoundedCornerShape(22.dp))
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            Modifier.size(54.dp).clip(CircleShape).background(Color(0xFF064A45))
                .border(1.dp, Green, CircleShape),
            contentAlignment = Alignment.Center
        ) { Icon(Icons.Default.TrendingUp, null, tint = Green, modifier = Modifier.size(30.dp)) }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("AI Signal", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                Spacer(Modifier.width(7.dp))
                Text("High Confidence", color = Green, fontSize = 9.sp)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("BUY", color = Green, fontWeight = FontWeight.ExtraBold, fontSize = 23.sp)
                Text("  •  XAU/USD", color = MainText, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            }
            Text("Entry: 2,347.50  |  SL: 2,345.00", color = Muted, fontSize = 9.sp)
            Text("TP: 2,353.00", color = Muted, fontSize = 9.sp)
        }
        Column(
            Modifier.clip(RoundedCornerShape(16.dp)).background(Color(0xFF18385E))
                .border(1.dp, Color(0xFF426A99), RoundedCornerShape(16.dp))
                .padding(horizontal = 12.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text("Confidence", color = Muted, fontSize = 9.sp)
            Text("87%", color = MainText, fontSize = 23.sp, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun BottomNavigationBar(selected: Int, onSelect: (Int) -> Unit, modifier: Modifier = Modifier) {
    val labels = listOf("Dashboard", "Markets", "AI Signals", "History", "Settings")
    val icons = listOf(Icons.Default.Home, Icons.Default.BarChart, Icons.Default.AutoAwesome, Icons.Default.Schedule, Icons.Default.Tune)
    Row(
        modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 12.dp)
            .shadow(16.dp, RoundedCornerShape(24.dp))
            .clip(RoundedCornerShape(24.dp))
            .background(Brush.verticalGradient(listOf(Color(0xFF18395F), Color(0xFF0A1B31))))
            .border(1.dp, Color(0xFF3B628E), RoundedCornerShape(24.dp))
            .navigationBarsPadding()
            .padding(horizontal = 3.dp, vertical = 7.dp),
        horizontalArrangement = Arrangement.SpaceEvenly
    ) {
        labels.forEachIndexed { index, label ->
            val active = selected == index
            Column(
                Modifier.weight(1f).clip(RoundedCornerShape(17.dp))
                    .background(if (active) Brush.verticalGradient(listOf(Color(0xFF087BEA), Color(0xFF063C85))) else Brush.verticalGradient(listOf(Color.Transparent, Color.Transparent)))
                    .clickableNoRipple { onSelect(index) }
                    .padding(vertical = 7.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(icons[index], null, tint = if (active) Cyan else Muted, modifier = Modifier.size(22.dp))
                Spacer(Modifier.height(3.dp))
                Text(label, color = if (active) MainText else Muted, fontSize = 9.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

@Composable
private fun Modifier.clickableNoRipple(onClick: () -> Unit): Modifier =
    this.then(Modifier) .let { androidx.compose.ui.composed {
        androidx.compose.foundation.clickable(
            interactionSource = remember { androidx.compose.foundation.interaction.MutableInteractionSource() },
            indication = null,
            onClick = onClick
        )
    } }
