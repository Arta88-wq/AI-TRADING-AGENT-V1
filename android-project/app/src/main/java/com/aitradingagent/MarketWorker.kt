package com.aitradingagent

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters

class MarketWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val prefs = applicationContext.getSharedPreferences("ai_trading_prefs", Context.MODE_PRIVATE)
        val tfName = prefs.getString("selected_tf", TimeframeOption.M15.name) ?: TimeframeOption.M15.name
        val tf = TimeframeOption.entries.firstOrNull { it.name == tfName } ?: TimeframeOption.M15

        val alerts = mutableListOf<String>()
        for (symbol in MarketDataClient.symbols) {
            val item = MarketDataClient.fetchInstrument(symbol, tf, "")
            val sig = item.signal
            if (item.error == null && sig != null && sig.action != SignalAction.WAIT) {
                val entryStr = IndicatorEngine.formatPrice(symbol, sig.entry)
                val slStr = IndicatorEngine.formatPrice(symbol, sig.sl)
                val tpStr = IndicatorEngine.formatPrice(symbol, sig.tp1)
                alerts.add("${sig.action.name} $symbol (${tf.label}): E $entryStr · SL $slStr · TP1 $tpStr")
            }
        }

        if (alerts.isNotEmpty()) {
            sendSignalNotification(alerts.joinToString("\n"))
        }

        return Result.success()
    }

    private fun sendSignalNotification(message: String) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                applicationContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }

        val manager = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channelId = "trading_signals"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "Sinyal Trading MT5",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Notifikasi sinyal BUY/SELL dari pemindai latar belakang"
            }
            manager.createNotificationChannel(channel)
        }

        val notification = NotificationCompat.Builder(applicationContext, channelId)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("Sinyal Terdeteksi — AI Trading Agent")
            .setContentText(message.lines().firstOrNull() ?: message)
            .setStyle(NotificationCompat.BigTextStyle().bigText(message))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()

        manager.notify(1001, notification)
    }
}
