package com.aitradingagent

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

private val NavyBg = Color(0xFF071426)
private val NavyPanel = Color(0xFF0D1E36)
private val NavyPanelAlt = Color(0xFF163354)
private val NavyBorder = Color(0xFF2D5585)
private val CyanAccent = Color(0xFF38BDF8)
private val BlueCta = Color(0xFF1677F8)
private val MintGreen = Color(0xFF20D6A0)
private val CoralRed = Color(0xFFFF647C)
private val GoldAccent = Color(0xFFF5C451)
private val TextPrimary = Color(0xFFF4F7FC)
private val TextMuted = Color(0xFF9BB8DC)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        @Suppress("DEPRECATION")
        window.statusBarColor = android.graphics.Color.rgb(7, 20, 38)
        @Suppress("DEPRECATION")
        window.navigationBarColor = android.graphics.Color.rgb(7, 20, 38)
        setContent { TradingAgentApp() }
    }
}

private enum class AppTab(val title: String) {
    DASHBOARD("Dashboard"),
    MARKETS("Markets"),
    SIGNALS("AI Signals"),
    HISTORY("History"),
    SETTINGS("Settings")
}

@Composable
fun TradingAgentApp() {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences("ai_trading_prefs", Context.MODE_PRIVATE) }
    val scope = rememberCoroutineScope()

    var currentTab by remember { mutableStateOf(AppTab.DASHBOARD) }
    var apiKey by remember { mutableStateOf(prefs.getString("td_api_key", "") ?: "") }
    var selectedTf by remember {
        val saved = prefs.getString("selected_tf", TimeframeOption.M15.name)
        mutableStateOf(TimeframeOption.entries.firstOrNull { it.name == saved } ?: TimeframeOption.M15)
    }
    var selectedSymbol by remember { mutableStateOf("XAU/USD") }
    var instruments by remember { mutableStateOf<List<AnalyzedInstrument>>(emptyList()) }
    var isLoading by remember { mutableStateOf(false) }
    var statusText by remember { mutableStateOf("Live Market") }
    var bgAlertEnabled by remember { mutableStateOf(prefs.getBoolean("bg_alerts", false)) }
    val journal = remember {
        mutableStateListOf<JournalItem>().apply {
            addAll(loadJournalFromPrefs(prefs))
        }
    }

    val notifLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            bgAlertEnabled = true
            prefs.edit().putBoolean("bg_alerts", true).apply()
            scheduleWorker(context, true)
        }
    }

    fun scanAll(tf: TimeframeOption) {
        scope.launch {
            isLoading = true
            statusText = "Memindai ${tf.label}..."
            val deferred = MarketDataClient.symbols.map { sym ->
                async { MarketDataClient.fetchInstrument(sym, tf, apiKey) }
            }
            val collected = deferred.awaitAll()
            instruments = collected
            val okCount = collected.count { it.error == null }
            statusText = if (okCount > 0) "Live Market · $okCount/4" else "Koneksi tertunda"
            isLoading = false
        }
    }

    LaunchedEffect(selectedTf) {
        prefs.edit().putString("selected_tf", selectedTf.name).apply()
        scanAll(selectedTf)
    }

    val activeItem = instruments.firstOrNull { it.symbol == selectedSymbol }
        ?: instruments.firstOrNull()
        ?: AnalyzedInstrument(selectedSymbol, selectedTf.label, "-")

    val activeSignalCount = instruments.count {
        val act = it.signal?.action
        act == SignalAction.BUY || act == SignalAction.SELL
    }

    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = CyanAccent,
            secondary = MintGreen,
            background = NavyBg,
            surface = NavyPanel,
            surfaceVariant = NavyPanelAlt,
            onBackground = TextPrimary,
            onSurface = TextPrimary,
            error = CoralRed
        )
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Brush.verticalGradient(listOf(Color(0xFF0A2245), NavyBg, Color(0xFF030A16))))
                .statusBarsPadding()
        ) {
            // Top-right digital globe ambient backdrop matching reference screenshot
            DigitalGlobeBackdrop(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .size(240.dp)
            )

            when (currentTab) {
                AppTab.DASHBOARD -> DashboardScreen(
                    instruments = instruments,
                    activeItem = activeItem,
                    selectedSymbol = selectedSymbol,
                    selectedTf = selectedTf,
                    isLoading = isLoading,
                    statusText = statusText,
                    activeSignalCount = activeSignalCount,
                    onRefresh = { scanAll(selectedTf) },
                    onSelectSymbol = { selectedSymbol = it },
                    onSelectTf = { selectedTf = it },
                    onOpenMarkets = { currentTab = AppTab.MARKETS },
                    onOpenSignals = { currentTab = AppTab.SIGNALS },
                    onOpenSettings = { currentTab = AppTab.SETTINGS }
                )

                AppTab.MARKETS -> MarketsScreen(
                    instruments = instruments,
                    selectedSymbol = selectedSymbol,
                    selectedTf = selectedTf,
                    isLoading = isLoading,
                    statusText = statusText,
                    onRefresh = { scanAll(selectedTf) },
                    onSelectTf = { selectedTf = it },
                    onSelectSymbol = {
                        selectedSymbol = it
                        currentTab = AppTab.SIGNALS
                    }
                )

                AppTab.SIGNALS -> SignalsAndRiskScreen(
                    instrument = activeItem,
                    selectedTf = selectedTf,
                    onSelectTf = { selectedTf = it },
                    onSelectSymbol = { selectedSymbol = it },
                    onSaveJournal = { item ->
                        journal.add(0, item)
                        saveJournalToPrefs(prefs, journal)
                    }
                )

                AppTab.HISTORY -> HistoryScreen(
                    journal = journal,
                    onUpdateStatus = { id, newStatus ->
                        val idx = journal.indexOfFirst { it.id == id }
                        if (idx >= 0) {
                            journal[idx] = journal[idx].copy(status = newStatus)
                            saveJournalToPrefs(prefs, journal)
                        }
                    },
                    onDeleteItem = { id ->
                        journal.removeAll { it.id == id }
                        saveJournalToPrefs(prefs, journal)
                    }
                )

                AppTab.SETTINGS -> SettingsScreen(
                    apiKey = apiKey,
                    onApiKeyChange = {
                        apiKey = it
                        prefs.edit().putString("td_api_key", it).apply()
                    },
                    bgAlertEnabled = bgAlertEnabled,
                    onToggleAlerts = { enable ->
                        if (enable && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                        } else {
                            bgAlertEnabled = enable
                            prefs.edit().putBoolean("bg_alerts", enable).apply()
                            scheduleWorker(context, enable)
                        }
                    },
                    selectedTf = selectedTf,
                    onSelectTf = { selectedTf = it },
                    onScanNow = { scanAll(selectedTf) }
                )
            }

            BottomNavigationBar(
                selected = currentTab,
                onSelect = { currentTab = it },
                modifier = Modifier.align(Alignment.BottomCenter)
            )
        }
    }
}

@Composable
private fun DigitalGlobeBackdrop(modifier: Modifier = Modifier) {
    Canvas(modifier = modifier) {
        val center = Offset(size.width * 0.72f, size.height * 0.34f)
        val r = size.minDimension * 0.48f
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(CyanAccent.copy(alpha = 0.25f), BlueCta.copy(alpha = 0.08f), Color.Transparent),
                center = center,
                radius = r * 1.35f
            ),
            radius = r * 1.35f,
            center = center
        )
        val dash = PathEffect.dashPathEffect(floatArrayOf(4f, 8f), 0f)
        drawCircle(
            color = CyanAccent.copy(alpha = 0.22f),
            radius = r,
            center = center,
            style = Stroke(width = 1.5f, pathEffect = dash)
        )
        drawOval(
            color = CyanAccent.copy(alpha = 0.16f),
            topLeft = Offset(center.x - r * 0.52f, center.y - r),
            size = Size(r * 1.04f, r * 2f),
            style = Stroke(width = 1.2f, pathEffect = dash)
        )
        drawOval(
            color = CyanAccent.copy(alpha = 0.16f),
            topLeft = Offset(center.x - r, center.y - r * 0.38f),
            size = Size(r * 2f, r * 0.76f),
            style = Stroke(width = 1.2f, pathEffect = dash)
        )
    }
}

@Composable
private fun InstrumentBadgeIcon(symbol: String, size: Dp = 32.dp) {
    Canvas(modifier = Modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val c = Offset(w / 2f, h / 2f)
        val radius = w * 0.46f

        when (symbol) {
            "XAU/USD" -> {
                val goldTop = Brush.linearGradient(listOf(Color(0xFFFFF0A8), Color(0xFFF5C451), Color(0xFFD18E19)))
                val goldSide = Brush.verticalGradient(listOf(Color(0xFFD99B26), Color(0xFF8E5B08)))
                fun drawBar(cx: Float, topY: Float, barW: Float, barH: Float) {
                    val pTop = Path().apply {
                        moveTo(cx - barW * 0.36f, topY)
                        lineTo(cx + barW * 0.36f, topY)
                        lineTo(cx + barW * 0.50f, topY + barH * 0.6f)
                        lineTo(cx - barW * 0.50f, topY + barH * 0.6f)
                        close()
                    }
                    val pFront = Path().apply {
                        moveTo(cx - barW * 0.50f, topY + barH * 0.6f)
                        lineTo(cx + barW * 0.50f, topY + barH * 0.6f)
                        lineTo(cx + barW * 0.46f, topY + barH)
                        lineTo(cx - barW * 0.46f, topY + barH)
                        close()
                    }
                    drawPath(pTop, brush = goldTop)
                    drawPath(pFront, brush = goldSide)
                }
                drawBar(w * 0.50f, h * 0.16f, w * 0.52f, h * 0.28f)
                drawBar(w * 0.30f, h * 0.52f, w * 0.46f, h * 0.28f)
                drawBar(w * 0.70f, h * 0.52f, w * 0.46f, h * 0.28f)
            }

            "EUR/USD" -> {
                drawCircle(Color(0xFF1345A3), radius = radius, center = c)
                drawCircle(Color(0xFF60A5FA), radius = radius, center = c, style = Stroke(width = 1.5f))
                for (i in 0 until 12) {
                    val ang = Math.toRadians(i * 30.0)
                    val sx = c.x + (radius * 0.58f * cos(ang)).toFloat()
                    val sy = c.y + (radius * 0.58f * sin(ang)).toFloat()
                    drawCircle(Color(0xFFFCD34D), radius = radius * 0.08f, center = Offset(sx, sy))
                }
            }

            "GBP/USD" -> {
                val clipCircle = Path().apply {
                    addOval(androidx.compose.ui.geometry.Rect(c.x - radius, c.y - radius, c.x + radius, c.y + radius))
                }
                clipPath(clipCircle) {
                    drawRect(Color(0xFF0B2E78), topLeft = Offset(c.x - radius, c.y - radius), size = Size(radius * 2f, radius * 2f))
                    drawLine(Color.White, Offset(c.x - radius, c.y - radius), Offset(c.x + radius, c.y + radius), strokeWidth = radius * 0.34f)
                    drawLine(Color.White, Offset(c.x + radius, c.y - radius), Offset(c.x - radius, c.y + radius), strokeWidth = radius * 0.34f)
                    drawLine(Color(0xFFDC2626), Offset(c.x - radius, c.y - radius), Offset(c.x + radius, c.y + radius), strokeWidth = radius * 0.17f)
                    drawLine(Color(0xFFDC2626), Offset(c.x + radius, c.y - radius), Offset(c.x - radius, c.y + radius), strokeWidth = radius * 0.17f)
                    drawLine(Color.White, Offset(c.x, c.y - radius), Offset(c.x, c.y + radius), strokeWidth = radius * 0.48f)
                    drawLine(Color.White, Offset(c.x - radius, c.y), Offset(c.x + radius, c.y), strokeWidth = radius * 0.48f)
                    drawLine(Color(0xFFDC2626), Offset(c.x, c.y - radius), Offset(c.x, c.y + radius), strokeWidth = radius * 0.27f)
                    drawLine(Color(0xFFDC2626), Offset(c.x - radius, c.y), Offset(c.x + radius, c.y), strokeWidth = radius * 0.27f)
                }
                drawCircle(Color(0xFF93C5FD), radius = radius, center = c, style = Stroke(width = 1.5f))
            }

            else -> {
                drawCircle(Color(0xFFF8FAFC), radius = radius, center = c)
                drawCircle(Color(0xFFE11D48), radius = radius * 0.45f, center = c)
                drawCircle(Color(0xFFFDA4AF), radius = radius, center = c, style = Stroke(width = 1.5f))
            }
        }
    }
}

@Composable
private fun SignalMeterBars(active: Boolean) {
    Canvas(modifier = Modifier.size(width = 18.dp, height = 14.dp)) {
        val col = if (active) MintGreen else TextMuted
        val w = size.width
        val h = size.height
        drawRoundRect(col, Offset(0f, h * 0.56f), Size(w * 0.22f, h * 0.44f), CornerRadius(2f, 2f))
        drawRoundRect(col, Offset(w * 0.38f, h * 0.34f), Size(w * 0.22f, h * 0.66f), CornerRadius(2f, 2f))
        drawRoundRect(col, Offset(w * 0.76f, h * 0.10f), Size(w * 0.22f, h * 0.90f), CornerRadius(2f, 2f))
    }
}

@Composable
private fun ConfidenceArcGauge(percent: Int, accent: Color) {
    val clamped = percent.coerceIn(0, 100)
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(16.dp))
            .background(Color(0xFF102A4B))
            .border(1.dp, NavyBorder, RoundedCornerShape(16.dp))
            .padding(horizontal = 10.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center
    ) {
        Box(modifier = Modifier.size(64.dp), contentAlignment = Alignment.Center) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val stroke = 5.dp.toPx()
                drawArc(
                    color = CyanAccent.copy(alpha = 0.18f),
                    startAngle = -90f,
                    sweepAngle = 360f,
                    useCenter = false,
                    style = Stroke(width = stroke, cap = StrokeCap.Round)
                )
                drawArc(
                    brush = Brush.sweepGradient(listOf(CyanAccent, accent)),
                    startAngle = -90f,
                    sweepAngle = 360f * (clamped / 100f),
                    useCenter = false,
                    style = Stroke(width = stroke, cap = StrokeCap.Round)
                )
            }
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("Konfluensi", color = TextMuted, fontSize = 8.sp)
                Text(
                    "$clamped%",
                    color = TextPrimary,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace
                )
            }
        }
    }
}

@Composable
private fun GlassCard(
    modifier: Modifier = Modifier,
    contentPadding: PaddingValues = PaddingValues(14.dp),
    borderColor: Color = NavyBorder,
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier = modifier
            .shadow(12.dp, RoundedCornerShape(22.dp))
            .clip(RoundedCornerShape(22.dp))
            .background(Brush.linearGradient(listOf(Color(0xFF17365C), Color(0xFF0C1D35), Color(0xFF0F2848))))
            .border(1.dp, borderColor, RoundedCornerShape(22.dp))
            .padding(contentPadding),
        content = content
    )
}

@Composable
private fun CircleActionIcon(
    icon: ImageVector,
    contentDescription: String,
    isSpinning: Boolean = false,
    onClick: () -> Unit
) {
    Box(
        modifier = Modifier
            .size(42.dp)
            .shadow(8.dp, CircleShape)
            .clip(CircleShape)
            .background(Brush.linearGradient(listOf(NavyPanelAlt, Color(0xFF08172B))))
            .border(1.dp, Color(0xFF3E6594), CircleShape)
            .clickable(enabled = !isSpinning, onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        if (isSpinning) {
            CircularProgressIndicator(
                modifier = Modifier.size(18.dp),
                strokeWidth = 2.dp,
                color = CyanAccent
            )
        } else {
            Icon(icon, contentDescription = contentDescription, tint = TextPrimary, modifier = Modifier.size(20.dp))
        }
    }
}

@Composable
private fun TopBrandHeader(
    isLoading: Boolean,
    activeSignalCount: Int,
    onRefresh: () -> Unit,
    onOpenSignals: () -> Unit,
    onOpenSettings: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("AI Trading ", color = TextPrimary, fontSize = 24.sp, fontWeight = FontWeight.Bold)
                Text("Agent", color = CyanAccent, fontSize = 24.sp, fontWeight = FontWeight.Bold)
            }
            Text("Smart Analysis • Better Decision", color = TextMuted, fontSize = 11.sp)
        }

        CircleActionIcon(
            icon = Icons.Rounded.Refresh,
            contentDescription = "Pindai ulang",
            isSpinning = isLoading,
            onClick = onRefresh
        )
        Spacer(Modifier.width(8.dp))
        Box {
            CircleActionIcon(
                icon = Icons.Rounded.Notifications,
                contentDescription = "Lihat sinyal aktif",
                onClick = onOpenSignals
            )
            if (activeSignalCount > 0) {
                Box(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .size(17.dp)
                        .clip(CircleShape)
                        .background(CoralRed),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        activeSignalCount.toString(),
                        fontSize = 10.sp,
                        color = Color.White,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
        Spacer(Modifier.width(8.dp))
        CircleActionIcon(
            icon = Icons.Rounded.Settings,
            contentDescription = "Pengaturan",
            onClick = onOpenSettings
        )
    }
}

@Composable
private fun DashboardScreen(
    instruments: List<AnalyzedInstrument>,
    activeItem: AnalyzedInstrument,
    selectedSymbol: String,
    selectedTf: TimeframeOption,
    isLoading: Boolean,
    statusText: String,
    activeSignalCount: Int,
    onRefresh: () -> Unit,
    onSelectSymbol: (String) -> Unit,
    onSelectTf: (TimeframeOption) -> Unit,
    onOpenMarkets: () -> Unit,
    onOpenSignals: () -> Unit,
    onOpenSettings: () -> Unit
) {
    var pairDropdownExpanded by remember { mutableStateOf(false) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 112.dp),
        verticalArrangement = Arrangement.spacedBy(13.dp)
    ) {
        item {
            TopBrandHeader(
                isLoading = isLoading,
                activeSignalCount = activeSignalCount,
                onRefresh = onRefresh,
                onOpenSignals = onOpenSignals,
                onOpenSettings = onOpenSettings
            )
        }

        // Connection & Account Mode Card matching reference screenshot
        item {
            GlassCard(Modifier.fillMaxWidth()) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                Modifier
                                    .size(9.dp)
                                    .clip(CircleShape)
                                    .background(if (isLoading) GoldAccent else MintGreen)
                            )
                            Spacer(Modifier.width(8.dp))
                            Text(
                                text = if (isLoading) "Memindai..." else "Connected",
                                color = if (isLoading) GoldAccent else MintGreen,
                                fontWeight = FontWeight.Bold,
                                fontSize = 14.sp
                            )
                        }
                        Spacer(Modifier.height(5.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(statusText, color = TextMuted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Spacer(Modifier.width(8.dp))
                            SignalMeterBars(active = !isLoading)
                        }
                    }
                    Box(Modifier.width(1.dp).height(40.dp).background(Color(0xFF3A5E8A)))
                    Spacer(Modifier.width(16.dp))
                    Column(
                        Modifier
                            .weight(1.05f)
                            .clickable(onClick = onOpenSignals)
                    ) {
                        Text("Account Mode", color = TextMuted, fontSize = 11.sp)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("Signal Only", color = TextPrimary, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.width(4.dp))
                            Icon(Icons.Rounded.KeyboardArrowDown, contentDescription = null, tint = TextMuted, modifier = Modifier.size(18.dp))
                        }
                    }
                }
            }
        }

        // Horizontal Market Watch Cards with glowing colored borders
        item {
            GlassCard(Modifier.fillMaxWidth()) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.BarChart, contentDescription = null, tint = TextPrimary, modifier = Modifier.size(20.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Market Watch", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = TextPrimary)
                    Spacer(Modifier.weight(1f))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.clickable(onClick = onOpenMarkets)
                    ) {
                        Text("View All", color = TextMuted, fontSize = 11.sp)
                        Icon(Icons.Rounded.ChevronRight, contentDescription = null, tint = TextMuted, modifier = Modifier.size(16.dp))
                    }
                }
                Spacer(Modifier.height(12.dp))
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    val listToShow = if (instruments.isNotEmpty()) {
                        instruments
                    } else {
                        MarketDataClient.symbols.map { AnalyzedInstrument(it, selectedTf.label, "-") }
                    }
                    listToShow.forEach { item ->
                        val isSelected = item.symbol == selectedSymbol
                        val candles = item.candles
                        val lastClose = candles.lastOrNull()?.close
                        val prevClose = if (candles.size > 1) candles[candles.size - 2].close else candles.firstOrNull()?.open
                        val pct = if (lastClose != null && prevClose != null && prevClose > 0.0) {
                            ((lastClose - prevClose) / prevClose) * 100.0
                        } else null
                        val positive = (pct ?: 0.0) >= 0.0
                        val accent = when (item.symbol) {
                            "XAU/USD" -> GoldAccent
                            "EUR/USD" -> CyanAccent
                            "GBP/USD" -> BlueCta
                            else -> CoralRed
                        }

                        Column(
                            modifier = Modifier
                                .width(108.dp)
                                .clip(RoundedCornerShape(17.dp))
                                .background(
                                    Brush.verticalGradient(
                                        listOf(
                                            accent.copy(alpha = if (isSelected) 0.28f else 0.16f),
                                            Color(0xFF0A192F)
                                        )
                                    )
                                )
                                .border(
                                    width = if (isSelected) 1.6.dp else 1.dp,
                                    color = if (isSelected) accent else accent.copy(alpha = 0.65f),
                                    shape = RoundedCornerShape(17.dp)
                                )
                                .clickable { onSelectSymbol(item.symbol) }
                                .padding(vertical = 11.dp, horizontal = 7.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            InstrumentBadgeIcon(symbol = item.symbol, size = 30.dp)
                            Spacer(Modifier.height(6.dp))
                            Text(
                                text = item.symbol,
                                color = TextPrimary,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                            Spacer(Modifier.height(3.dp))
                            Text(
                                text = IndicatorEngine.formatPrice(item.symbol, lastClose),
                                color = TextPrimary,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace
                            )
                            Spacer(Modifier.height(2.dp))
                            Text(
                                text = if (pct != null) {
                                    "${if (positive) "▲ +" else "▼ "}${String.format(Locale.US, "%.2f", pct)}%"
                                } else {
                                    "Memuat..."
                                },
                                color = if (positive) MintGreen else CoralRed,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                    }
                }
            }
        }

        // Featured Chart Card matching reference screenshot
        item {
            val candles = activeItem.candles
            val lastClose = candles.lastOrNull()?.close
            val prevClose = if (candles.size > 1) candles[candles.size - 2].close else candles.firstOrNull()?.open
            val diff = if (lastClose != null && prevClose != null) lastClose - prevClose else null
            val pct = if (diff != null && prevClose != null && prevClose > 0.0) (diff / prevClose) * 100.0 else null
            val positive = (diff ?: 0.0) >= 0.0
            val pairSubtitle = when (activeItem.symbol) {
                "XAU/USD" -> "Gold"
                "EUR/USD" -> "Euro / US Dollar"
                "GBP/USD" -> "Pound / US Dollar"
                else -> "US Dollar / Yen"
            }

            GlassCard(Modifier.fillMaxWidth()) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.clickable { pairDropdownExpanded = true }
                        ) {
                            InstrumentBadgeIcon(symbol = activeItem.symbol, size = 32.dp)
                            Spacer(Modifier.width(8.dp))
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(activeItem.symbol, fontWeight = FontWeight.Bold, fontSize = 16.sp, color = TextPrimary)
                                    Icon(Icons.Rounded.KeyboardArrowDown, contentDescription = null, tint = TextMuted, modifier = Modifier.size(18.dp))
                                }
                                Text(pairSubtitle, color = TextMuted, fontSize = 11.sp)
                            }
                        }
                        DropdownMenu(
                            expanded = pairDropdownExpanded,
                            onDismissRequest = { pairDropdownExpanded = false }
                        ) {
                            MarketDataClient.symbols.forEach { sym ->
                                DropdownMenuItem(
                                    text = { Text(sym, fontWeight = FontWeight.SemiBold) },
                                    onClick = {
                                        onSelectSymbol(sym)
                                        pairDropdownExpanded = false
                                    }
                                )
                            }
                        }
                    }

                    Spacer(Modifier.weight(1f))

                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(24.dp))
                            .background(Color(0xFF09182D))
                            .border(1.dp, Color(0xFF315784), RoundedCornerShape(24.dp))
                            .padding(3.dp),
                        horizontalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        TimeframeOption.entries.forEach { tf ->
                            val active = selectedTf == tf
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(18.dp))
                                    .background(if (active) BlueCta else Color.Transparent)
                                    .clickable { onSelectTf(tf) }
                                    .padding(horizontal = 8.dp, vertical = 5.dp)
                            ) {
                                Text(
                                    tf.label,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (active) Color.White else TextMuted
                                )
                            }
                        }
                    }
                }

                Spacer(Modifier.height(8.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            IndicatorEngine.formatPrice(activeItem.symbol, lastClose),
                            fontSize = 24.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = FontFamily.Monospace,
                            color = TextPrimary
                        )
                        if (diff != null && pct != null) {
                            Spacer(Modifier.width(8.dp))
                            Text(
                                "${if (positive) "▲ +" else "▼ "}${String.format(Locale.US, "%.2f", diff)} (${if (positive) "+" else ""}${String.format(Locale.US, "%.2f", pct)}%)",
                                color = if (positive) MintGreen else CoralRed,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                    }
                    IconButton(
                        onClick = onOpenSignals,
                        modifier = Modifier.size(30.dp)
                    ) {
                        Icon(Icons.Rounded.OpenInFull, contentDescription = "Perluas chart", tint = TextMuted, modifier = Modifier.size(18.dp))
                    }
                }

                Spacer(Modifier.height(6.dp))

                CandlestickCanvas(
                    instrument = activeItem,
                    showEma = true,
                    showOb = false,
                    showFvg = false,
                    showLevels = true,
                    candleCount = 46,
                    chartHeightDp = 215
                )
            }
        }

        // Featured AI Signal Spotlight Card with Circular Confluence Gauge
        item {
            val sig = activeItem.signal
            val sigColor = when (sig?.action) {
                SignalAction.BUY -> MintGreen
                SignalAction.SELL -> CoralRed
                else -> GoldAccent
            }
            val scoreCount = if (sig == null) 0 else maxOf(sig.bullishScore, sig.bearishScore)
            val confluencePct = ((scoreCount / 7.0) * 100.0).roundToInt().coerceIn(0, 100)

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .shadow(14.dp, RoundedCornerShape(22.dp))
                    .clip(RoundedCornerShape(22.dp))
                    .background(
                        Brush.horizontalGradient(
                            listOf(
                                sigColor.copy(alpha = 0.22f),
                                Color(0xFF0E2A4B),
                                Color(0xFF0D1E36)
                            )
                        )
                    )
                    .border(1.dp, sigColor.copy(alpha = 0.8f), RoundedCornerShape(22.dp))
                    .clickable(onClick = onOpenSignals)
                    .padding(14.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(50.dp)
                        .clip(CircleShape)
                        .background(sigColor.copy(alpha = 0.18f))
                        .border(1.5.dp, sigColor, CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = when (sig?.action) {
                            SignalAction.SELL -> Icons.Rounded.TrendingDown
                            SignalAction.BUY -> Icons.Rounded.TrendingUp
                            else -> Icons.Rounded.Schedule
                        },
                        contentDescription = null,
                        tint = sigColor,
                        modifier = Modifier.size(28.dp)
                    )
                }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text("AI Signal", color = TextPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Spacer(Modifier.width(7.dp))
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(20.dp))
                                .background(sigColor.copy(alpha = 0.16f))
                                .border(1.dp, sigColor.copy(alpha = 0.55f), RoundedCornerShape(20.dp))
                                .padding(horizontal = 7.dp, vertical = 2.dp)
                        ) {
                            Text(
                                text = sig?.conviction ?: "Menunggu",
                                color = sigColor,
                                fontSize = 9.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                    Spacer(Modifier.height(2.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            sig?.action?.name ?: "WAIT",
                            color = sigColor,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 22.sp,
                            fontFamily = FontFamily.Monospace
                        )
                        Text(
                            "  •  ${activeItem.symbol}",
                            color = TextPrimary,
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp
                        )
                    }
                    Text(
                        text = if (sig != null) {
                            "Entry: ${IndicatorEngine.formatPrice(activeItem.symbol, sig.entry)}  |  SL: ${IndicatorEngine.formatPrice(activeItem.symbol, sig.sl)}"
                        } else {
                            "Menghitung level entry & SL..."
                        },
                        color = TextMuted,
                        fontSize = 9.5.sp,
                        fontFamily = FontFamily.Monospace
                    )
                    if (sig?.tp1 != null) {
                        Text(
                            "TP1: ${IndicatorEngine.formatPrice(activeItem.symbol, sig.tp1)}  |  TP2: ${IndicatorEngine.formatPrice(activeItem.symbol, sig.tp2)}",
                            color = TextMuted,
                            fontSize = 9.5.sp,
                            fontFamily = FontFamily.Monospace
                        )
                    }
                }
                Spacer(Modifier.width(8.dp))
                ConfidenceArcGauge(percent = confluencePct, accent = sigColor)
                Spacer(Modifier.width(4.dp))
                Icon(Icons.Rounded.ChevronRight, contentDescription = null, tint = TextMuted, modifier = Modifier.size(18.dp))
            }
        }
    }
}

@Composable
private fun MarketsScreen(
    instruments: List<AnalyzedInstrument>,
    selectedSymbol: String,
    selectedTf: TimeframeOption,
    isLoading: Boolean,
    statusText: String,
    onRefresh: () -> Unit,
    onSelectTf: (TimeframeOption) -> Unit,
    onSelectSymbol: (String) -> Unit
) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
        contentPadding = PaddingValues(top = 14.dp, bottom = 112.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            GlassCard(Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("Pemindai 4 Instrumen", fontWeight = FontWeight.Bold, fontSize = 17.sp, color = TextPrimary)
                        Text(statusText, fontSize = 11.sp, color = TextMuted)
                    }
                    Button(
                        onClick = onRefresh,
                        enabled = !isLoading,
                        colors = ButtonDefaults.buttonColors(containerColor = BlueCta, contentColor = Color.White),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Text(if (isLoading) "Memindai..." else "Pindai", fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
                Spacer(Modifier.height(10.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    TimeframeOption.entries.forEach { tf ->
                        FilterChip(
                            selected = selectedTf == tf,
                            onClick = { onSelectTf(tf) },
                            label = { Text(tf.label, fontFamily = FontFamily.Monospace) }
                        )
                    }
                }
            }
        }

        items(instruments) { item ->
            val sig = item.signal
            val sigColor = when (sig?.action) {
                SignalAction.BUY -> MintGreen
                SignalAction.SELL -> CoralRed
                else -> GoldAccent
            }
            val isSelected = item.symbol == selectedSymbol
            GlassCard(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onSelectSymbol(item.symbol) },
                borderColor = if (isSelected) CyanAccent else NavyBorder
            ) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        InstrumentBadgeIcon(symbol = item.symbol, size = 26.dp)
                        Spacer(Modifier.width(8.dp))
                        Text(item.symbol, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = TextPrimary)
                    }
                    Text(
                        sig?.action?.name ?: "-",
                        color = sigColor,
                        fontWeight = FontWeight.ExtraBold,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 15.sp
                    )
                }
                Spacer(Modifier.height(6.dp))
                if (item.error != null) {
                    Text("Gagal: ${item.error}", color = CoralRed, fontSize = 12.sp)
                } else {
                    val lastClose = item.candles.lastOrNull()?.close
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(
                            "Harga: ${IndicatorEngine.formatPrice(item.symbol, lastClose)}",
                            fontFamily = FontFamily.Monospace,
                            color = TextPrimary,
                            fontSize = 13.sp
                        )
                        Text(
                            "RSI(14): ${item.indicators?.latestRsi14?.let { String.format(Locale.US, "%.1f", it) } ?: "-"}",
                            fontFamily = FontFamily.Monospace,
                            color = CyanAccent,
                            fontSize = 12.sp
                        )
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Bias SMC: ${item.smc?.bias?.name ?: "-"} · Zona: ${item.smc?.zonePosition?.name ?: "-"} · ${item.source}",
                        fontSize = 11.sp,
                        color = TextMuted
                    )
                }
            }
        }
    }
}

@Composable
private fun SignalsAndRiskScreen(
    instrument: AnalyzedInstrument,
    selectedTf: TimeframeOption,
    onSelectTf: (TimeframeOption) -> Unit,
    onSelectSymbol: (String) -> Unit,
    onSaveJournal: (JournalItem) -> Unit
) {
    val context = LocalContext.current
    val sig = instrument.signal
    var showEma by remember { mutableStateOf(true) }
    var showOb by remember { mutableStateOf(true) }
    var showFvg by remember { mutableStateOf(true) }
    var showLevels by remember { mutableStateOf(true) }

    var balanceStr by remember { mutableStateOf("1000") }
    var riskPctStr by remember { mutableStateOf("1.0") }
    var leverage by remember { mutableIntStateOf(500) }
    var copied by remember { mutableStateOf(false) }
    var saved by remember { mutableStateOf(false) }

    LaunchedEffect(copied) {
        if (copied) {
            delay(2000)
            copied = false
        }
    }
    LaunchedEffect(saved) {
        if (saved) {
            delay(2000)
            saved = false
        }
    }

    val entryVal = sig?.entry ?: 0.0
    val slVal = sig?.sl ?: (entryVal - (instrument.indicators?.latestAtr14 ?: 1.0))
    val tp1Val = sig?.tp1 ?: (entryVal + (instrument.indicators?.latestAtr14 ?: 1.0) * 1.5)
    val tp2Val = sig?.tp2 ?: (entryVal + (instrument.indicators?.latestAtr14 ?: 1.0) * 2.8)

    val riskCalc = remember(instrument.symbol, balanceStr, riskPctStr, entryVal, slVal, tp1Val, tp2Val, leverage) {
        SmcAndSignalEngine.calculateRisk(
            symbol = instrument.symbol,
            balanceUsd = balanceStr.toDoubleOrNull() ?: 1000.0,
            riskPct = riskPctStr.toDoubleOrNull() ?: 1.0,
            entry = entryVal,
            sl = slVal,
            tp1 = tp1Val,
            tp2 = tp2Val,
            leverage = leverage
        )
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
        contentPadding = PaddingValues(top = 14.dp, bottom = 112.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            GlassCard(Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    MarketDataClient.symbols.forEach { sym ->
                        FilterChip(
                            selected = instrument.symbol == sym,
                            onClick = { onSelectSymbol(sym) },
                            label = { Text(sym, fontSize = 11.sp) }
                        )
                    }
                }
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    TimeframeOption.entries.forEach { tf ->
                        FilterChip(
                            selected = selectedTf == tf,
                            onClick = { onSelectTf(tf) },
                            label = { Text(tf.label, fontFamily = FontFamily.Monospace, fontSize = 11.sp) }
                        )
                    }
                }
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    FilterChip(selected = showEma, onClick = { showEma = !showEma }, label = { Text("EMA") })
                    FilterChip(selected = showOb, onClick = { showOb = !showOb }, label = { Text("Order Block") })
                    FilterChip(selected = showFvg, onClick = { showFvg = !showFvg }, label = { Text("FVG") })
                    FilterChip(selected = showLevels, onClick = { showLevels = !showLevels }, label = { Text("SL/TP") })
                }
            }
        }

        item {
            CandlestickCanvas(
                instrument = instrument,
                showEma = showEma,
                showOb = showOb,
                showFvg = showFvg,
                showLevels = showLevels,
                candleCount = 70,
                chartHeightDp = 240
            )
        }

        item {
            GlassCard(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        "Konfluensi Sinyal (${instrument.symbol} · ${instrument.interval})",
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp,
                        color = TextPrimary
                    )
                    if (sig == null) {
                        Text("Belum ada data sinyal.", color = TextMuted)
                    } else {
                        Text(sig.summary, fontSize = 12.sp, color = TextPrimary)
                        HorizontalDivider(color = NavyBorder)
                        sig.factors.forEach { f ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(f.name, fontSize = 12.sp, color = TextPrimary)
                                Text(
                                    f.bias.name,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = FontFamily.Monospace,
                                    color = when (f.bias) {
                                        SmcBias.BULLISH -> MintGreen
                                        SmcBias.BEARISH -> CoralRed
                                        SmcBias.NETRAL -> TextMuted
                                    }
                                )
                            }
                        }
                    }
                }
            }
        }

        item {
            GlassCard(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Kalkulator Lot Exness MT5", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = TextPrimary)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = balanceStr,
                            onValueChange = { balanceStr = it },
                            label = { Text("Modal ($)") },
                            modifier = Modifier.weight(1f),
                            singleLine = true
                        )
                        OutlinedTextField(
                            value = riskPctStr,
                            onValueChange = { riskPctStr = it },
                            label = { Text("Risiko (%)") },
                            modifier = Modifier.weight(1f),
                            singleLine = true
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(200, 500, 1000).forEach { lev ->
                            FilterChip(
                                selected = leverage == lev,
                                onClick = { leverage = lev },
                                label = { Text("1:$lev", fontFamily = FontFamily.Monospace) }
                            )
                        }
                    }
                    Text(
                        "Lot MT5: ${String.format(Locale.US, "%.2f", riskCalc.recommendedLot)} lot · " +
                            "SL: ${String.format(Locale.US, "%.1f", riskCalc.slPips)} pips (-$${String.format(Locale.US, "%.2f", riskCalc.actualRiskUsd)})",
                        fontWeight = FontWeight.Bold,
                        color = CyanAccent,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 13.sp
                    )
                    Text(
                        "Entry: ${IndicatorEngine.formatPrice(instrument.symbol, entryVal)} · " +
                            "SL: ${IndicatorEngine.formatPrice(instrument.symbol, slVal)} · " +
                            "TP1: ${IndicatorEngine.formatPrice(instrument.symbol, tp1Val)}",
                        fontSize = 12.sp,
                        fontFamily = FontFamily.Monospace,
                        color = TextMuted
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                                val ticket = "${sig?.action?.name ?: "SETUP"} ${instrument.symbol} (${instrument.interval})\n" +
                                    "Lot: ${String.format(Locale.US, "%.2f", riskCalc.recommendedLot)}\n" +
                                    "Entry: ${IndicatorEngine.formatPrice(instrument.symbol, entryVal)}\n" +
                                    "SL: ${IndicatorEngine.formatPrice(instrument.symbol, slVal)}\n" +
                                    "TP1: ${IndicatorEngine.formatPrice(instrument.symbol, tp1Val)}"
                                cm.setPrimaryClip(ClipData.newPlainText("MT5 Ticket", ticket))
                                copied = true
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = BlueCta, contentColor = Color.White),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(if (copied) "Disalin" else "Salin MT5", fontWeight = FontWeight.SemiBold)
                        }
                        OutlinedButton(
                            onClick = {
                                if (entryVal <= 0.0) return@OutlinedButton
                                val fmt = DateTimeFormatter.ofPattern("dd/MM HH:mm").withZone(ZoneId.systemDefault())
                                onSaveJournal(
                                    JournalItem(
                                        id = System.currentTimeMillis().toString(),
                                        time = fmt.format(Instant.now()),
                                        symbol = instrument.symbol,
                                        timeframe = instrument.interval,
                                        action = sig?.action?.name ?: "WAIT",
                                        entry = IndicatorEngine.formatPrice(instrument.symbol, entryVal),
                                        sl = IndicatorEngine.formatPrice(instrument.symbol, slVal),
                                        tp1 = IndicatorEngine.formatPrice(instrument.symbol, tp1Val),
                                        lot = String.format(Locale.US, "%.2f", riskCalc.recommendedLot)
                                    )
                                )
                                saved = true
                            },
                            enabled = entryVal > 0.0,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text(if (saved) "Tersimpan" else "Simpan Jurnal", color = TextPrimary)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HistoryScreen(
    journal: List<JournalItem>,
    onUpdateStatus: (String, String) -> Unit,
    onDeleteItem: (String) -> Unit
) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
        contentPadding = PaddingValues(top = 14.dp, bottom = 112.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            GlassCard(Modifier.fillMaxWidth()) {
                Text("Riwayat & Jurnal Sinyal MT5", fontWeight = FontWeight.Bold, fontSize = 17.sp, color = TextPrimary)
                Spacer(Modifier.height(4.dp))
                Text(
                    "Total tersimpan: ${journal.size} sinyal · Diperbarui secara lokal di perangkat",
                    fontSize = 11.sp,
                    color = TextMuted
                )
            }
        }

        if (journal.isEmpty()) {
            item {
                GlassCard(Modifier.fillMaxWidth()) {
                    Box(Modifier.fillMaxWidth().padding(20.dp), contentAlignment = Alignment.Center) {
                        Text("Belum ada sinyal tersimpan. Simpan dari tab AI Signals.", color = TextMuted, fontSize = 13.sp)
                    }
                }
            }
        } else {
            items(journal, key = { it.id }) { item ->
                GlassCard(Modifier.fillMaxWidth()) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                "${item.action} ${item.symbol} (${item.timeframe})",
                                fontWeight = FontWeight.Bold,
                                color = when (item.action) {
                                    "BUY" -> MintGreen
                                    "SELL" -> CoralRed
                                    else -> GoldAccent
                                }
                            )
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(item.time, fontSize = 11.sp, color = TextMuted, fontFamily = FontFamily.Monospace)
                                IconButton(onClick = { onDeleteItem(item.id) }, modifier = Modifier.size(28.dp)) {
                                    Icon(Icons.Rounded.Delete, contentDescription = "Hapus", tint = TextMuted, modifier = Modifier.size(16.dp))
                                }
                            }
                        }
                        Text(
                            "Lot ${item.lot} · E ${item.entry} · SL ${item.sl} · TP1 ${item.tp1}",
                            fontSize = 12.sp,
                            fontFamily = FontFamily.Monospace,
                            color = TextPrimary
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            listOf("Menunggu", "TP1 Hit", "SL Hit").forEach { st ->
                                FilterChip(
                                    selected = item.status == st,
                                    onClick = { onUpdateStatus(item.id, st) },
                                    label = { Text(st) }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SettingsScreen(
    apiKey: String,
    onApiKeyChange: (String) -> Unit,
    bgAlertEnabled: Boolean,
    onToggleAlerts: (Boolean) -> Unit,
    selectedTf: TimeframeOption,
    onSelectTf: (TimeframeOption) -> Unit,
    onScanNow: () -> Unit
) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 16.dp),
        contentPadding = PaddingValues(top = 14.dp, bottom = 112.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            GlassCard(Modifier.fillMaxWidth()) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("Pengaturan Feed & API", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = TextPrimary)
                    OutlinedTextField(
                        value = apiKey,
                        onValueChange = onApiKeyChange,
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text("Twelve Data API Key (Opsional)") },
                        placeholder = { Text("Kosongkan untuk feed publik gratis") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation()
                    )
                    Text("Timeframe Default", fontSize = 12.sp, color = TextMuted)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        TimeframeOption.entries.forEach { tf ->
                            FilterChip(
                                selected = selectedTf == tf,
                                onClick = { onSelectTf(tf) },
                                label = { Text(tf.label, fontFamily = FontFamily.Monospace) }
                            )
                        }
                    }
                    Button(
                        onClick = onScanNow,
                        colors = ButtonDefaults.buttonColors(containerColor = BlueCta, contentColor = Color.White),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("Terapkan & Pindai Sekarang", fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }

        item {
            GlassCard(Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(Modifier.weight(1f)) {
                        Text("Notifikasi Latar Belakang", fontWeight = FontWeight.SemiBold, fontSize = 15.sp, color = TextPrimary)
                        Spacer(Modifier.height(3.dp))
                        Text(
                            "Pindai otomatis tiap 15 menit via WorkManager dan kirim notifikasi saat sinyal BUY/SELL muncul.",
                            fontSize = 11.sp,
                            color = TextMuted
                        )
                    }
                    Switch(checked = bgAlertEnabled, onCheckedChange = onToggleAlerts)
                }
            }
        }
    }
}

@Composable
private fun BottomNavigationBar(
    selected: AppTab,
    onSelect: (AppTab) -> Unit,
    modifier: Modifier = Modifier
) {
    val tabs = listOf(
        Triple(AppTab.DASHBOARD, "Dashboard", Icons.Rounded.Home),
        Triple(AppTab.MARKETS, "Markets", Icons.Rounded.BarChart),
        Triple(AppTab.SIGNALS, "AI Signals", Icons.Rounded.AutoAwesome),
        Triple(AppTab.HISTORY, "History", Icons.Rounded.Schedule),
        Triple(AppTab.SETTINGS, "Settings", Icons.Rounded.Tune)
    )

    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp, vertical = 10.dp)
            .shadow(16.dp, RoundedCornerShape(24.dp))
            .clip(RoundedCornerShape(24.dp))
            .background(Brush.verticalGradient(listOf(Color(0xFF18395F), Color(0xFF0A1B31))))
            .border(1.dp, Color(0xFF3B628E), RoundedCornerShape(24.dp))
            .navigationBarsPadding()
            .padding(horizontal = 4.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.SpaceEvenly
    ) {
        tabs.forEach { (tab, label, icon) ->
            val active = selected == tab
            Column(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(17.dp))
                    .background(
                        if (active) Brush.verticalGradient(listOf(Color(0xFF087BEA), Color(0xFF063C85)))
                        else Brush.verticalGradient(listOf(Color.Transparent, Color.Transparent))
                    )
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        onClick = { onSelect(tab) }
                    )
                    .padding(vertical = 7.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(icon, contentDescription = label, tint = if (active) CyanAccent else TextMuted, modifier = Modifier.size(21.dp))
                Spacer(Modifier.height(3.dp))
                Text(
                    label,
                    color = if (active) TextPrimary else TextMuted,
                    fontSize = 10.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

private fun loadJournalFromPrefs(prefs: android.content.SharedPreferences): List<JournalItem> {
    val raw = prefs.getString("journal_json", null) ?: return emptyList()
    return try {
        val arr = JSONArray(raw)
        val out = mutableListOf<JournalItem>()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            out.add(
                JournalItem(
                    id = o.optString("id"),
                    time = o.optString("time"),
                    symbol = o.optString("symbol"),
                    timeframe = o.optString("timeframe"),
                    action = o.optString("action"),
                    entry = o.optString("entry"),
                    sl = o.optString("sl"),
                    tp1 = o.optString("tp1"),
                    lot = o.optString("lot"),
                    status = o.optString("status", "Menunggu")
                )
            )
        }
        out
    } catch (_: Exception) {
        emptyList()
    }
}

private fun saveJournalToPrefs(prefs: android.content.SharedPreferences, items: List<JournalItem>) {
    val arr = JSONArray()
    items.forEach { item ->
        arr.put(
            JSONObject().apply {
                put("id", item.id)
                put("time", item.time)
                put("symbol", item.symbol)
                put("timeframe", item.timeframe)
                put("action", item.action)
                put("entry", item.entry)
                put("sl", item.sl)
                put("tp1", item.tp1)
                put("lot", item.lot)
                put("status", item.status)
            }
        )
    }
    prefs.edit().putString("journal_json", arr.toString()).apply()
}

private fun scheduleWorker(context: Context, enable: Boolean) {
    val wm = WorkManager.getInstance(context)
    if (enable) {
        val req = PeriodicWorkRequestBuilder<MarketWorker>(15, TimeUnit.MINUTES).build()
        wm.enqueueUniquePeriodicWork("market_signal_scan", ExistingPeriodicWorkPolicy.UPDATE, req)
    } else {
        wm.cancelUniqueWork("market_signal_scan")
    }
}
