package com.aitradingagent

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

private val symbols = listOf("XAU/USD", "EUR/USD", "GBP/USD", "USD/JPY")
private val intervals = linkedMapOf(
    "M5" to "5min",
    "M15" to "15min",
    "H1" to "1h",
    "H4" to "4h",
    "D1" to "1day"
)

data class MarketSnapshot(
    val symbol: String,
    val interval: String,
    val close: String? = null,
    val candleTime: String? = null,
    val candleCount: Int = 0,
    val error: String? = null
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { TradingAgentApp() }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TradingAgentApp() {
    var apiKey by remember { mutableStateOf("") }
    var selectedTf by remember { mutableStateOf("M15") }
    var snapshots by remember { mutableStateOf<List<MarketSnapshot>>(emptyList()) }
    var isLoading by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("Masukkan API Key Twelve Data untuk memulai.") }
    val scope = rememberCoroutineScope()

    MaterialTheme(
        colorScheme = darkColorScheme(
            primary = androidx.compose.ui.graphics.Color(0xFF73B9FF),
            secondary = androidx.compose.ui.graphics.Color(0xFF55C99A),
            background = androidx.compose.ui.graphics.Color(0xFF0D1420),
            surface = androidx.compose.ui.graphics.Color(0xFF172235)
        )
    ) {
        Scaffold(
            topBar = {
                TopAppBar(
                    title = {
                        Column {
                            Text("AI TRADING AGENT")
                            Text("EXNESS MT5 • SIGNAL ONLY", style = MaterialTheme.typography.labelSmall)
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = MaterialTheme.colorScheme.surface
                    )
                )
            }
        ) { padding ->
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .padding(horizontal = 16.dp),
                contentPadding = PaddingValues(vertical = 16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                item {
                    Card(shape = RoundedCornerShape(18.dp)) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("Koneksi market data", style = MaterialTheme.typography.titleMedium)
                            OutlinedTextField(
                                value = apiKey,
                                onValueChange = { apiKey = it },
                                modifier = Modifier.fillMaxWidth(),
                                label = { Text("Twelve Data API Key") },
                                singleLine = true,
                                visualTransformation = PasswordVisualTransformation()
                            )
                            Text(
                                "API Key hanya disimpan di memori selama aplikasi terbuka. Jangan bagikan key ini.",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                }

                item {
                    Card(shape = RoundedCornerShape(18.dp)) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("Timeframe pemindaian", style = MaterialTheme.typography.titleMedium)
                            Row(
                                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                intervals.keys.forEach { tf ->
                                    FilterChip(
                                        selected = selectedTf == tf,
                                        onClick = { selectedTf = tf },
                                        label = { Text(tf) }
                                    )
                                }
                            }
                            Button(
                                onClick = {
                                    if (apiKey.isBlank()) {
                                        status = "API Key belum diisi."
                                    } else {
                                        scope.launch {
                                            isLoading = true
                                            snapshots = emptyList()
                                            status = "Mengambil data $selectedTf untuk 4 instrumen..."
                                            val collected = mutableListOf<MarketSnapshot>()
                                            for (symbol in symbols) {
                                                collected += fetchMarket(symbol, intervals.getValue(selectedTf), selectedTf, apiKey.trim())
                                            }
                                            snapshots = collected
                                            val good = collected.count { it.error == null }
                                            status = "Selesai: $good dari 4 instrumen berhasil dibaca."
                                            isLoading = false
                                        }
                                    }
                                },
                                enabled = !isLoading,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                if (isLoading) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(18.dp),
                                        strokeWidth = 2.dp
                                    )
                                    Spacer(Modifier.width(8.dp))
                                }
                                Text(if (isLoading) "MEMINDAI..." else "SCAN 4 INSTRUMEN")
                            }
                            Text(status, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }

                item {
                    Text("Market Watch", style = MaterialTheme.typography.titleLarge)
                    Text("Data candle dari Twelve Data • bukan harga eksekusi Exness", style = MaterialTheme.typography.bodySmall)
                }

                if (snapshots.isEmpty()) {
                    item {
                        Card(shape = RoundedCornerShape(18.dp)) {
                            Box(Modifier.fillMaxWidth().padding(22.dp), contentAlignment = Alignment.Center) {
                                Text("Belum ada data. Masukkan API Key lalu tekan SCAN.")
                            }
                        }
                    }
                } else {
                    items(snapshots) { item ->
                        Card(shape = RoundedCornerShape(18.dp)) {
                            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(5.dp)) {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(item.symbol, style = MaterialTheme.typography.titleMedium)
                                    Text(item.interval, color = MaterialTheme.colorScheme.primary)
                                }
                                if (item.error != null) {
                                    Text("Gagal: ${item.error}", color = MaterialTheme.colorScheme.error)
                                } else {
                                    Text("Close terakhir: ${item.close ?: "-"}")
                                    Text("Waktu candle: ${item.candleTime ?: "-"}", style = MaterialTheme.typography.bodySmall)
                                    Text("Candle diterima: ${item.candleCount}", style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                }

                item {
                    Card(shape = RoundedCornerShape(18.dp)) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("Status strategi", style = MaterialTheme.typography.titleMedium)
                            Text("Gaya: Balanced • Frekuensi: Selective")
                            Text("Timeframe: M5 / M15 / H1 / H4 / D1")
                            Text("Risiko: Diatur manual • Eksekusi: Manual di MT5")
                            Text(
                                "Versi ini hanya menguji koneksi dan membaca candle. Belum menghasilkan sinyal BUY/SELL atau menempatkan order.",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                }
            }
        }
    }
}

private suspend fun fetchMarket(
    symbol: String,
    interval: String,
    label: String,
    apiKey: String
): MarketSnapshot = withContext(Dispatchers.IO) {
    var connection: HttpURLConnection? = null
    try {
        val encodedSymbol = URLEncoder.encode(symbol, "UTF-8")
        val encodedKey = URLEncoder.encode(apiKey, "UTF-8")
        val url = URL(
            "https://api.twelvedata.com/time_series" +
                "?symbol=$encodedSymbol&interval=$interval&outputsize=30&apikey=$encodedKey"
        )
        connection = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 15000
            readTimeout = 15000
        }

        val code = connection.responseCode
        val stream = if (code in 200..299) connection.inputStream else connection.errorStream
        val body = stream.bufferedReader().use { it.readText() }
        val json = JSONObject(body)

        if (code !in 200..299 || json.has("status") && json.optString("status") == "error") {
            val message = json.optString("message", "HTTP $code")
            return@withContext MarketSnapshot(symbol, label, error = message)
        }

        val values = json.optJSONArray("values")
            ?: return@withContext MarketSnapshot(symbol, label, error = "Respons tidak memiliki data candle: $body")

        if (values.length() == 0) {
            return@withContext MarketSnapshot(symbol, label, error = "Data candle kosong")
        }

        val latest = values.getJSONObject(0)
        MarketSnapshot(
            symbol = symbol,
            interval = label,
            close = latest.optString("close"),
            candleTime = latest.optString("datetime"),
            candleCount = values.length()
        )
    } catch (e: Exception) {
        MarketSnapshot(symbol, label, error = e.message ?: "Koneksi gagal")
    } finally {
        connection?.disconnect()
    }
}
