package ai.elefante.maestro.mobile

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.os.IBinder
import java.io.File
import java.util.concurrent.Executors

class MaestroRuntimeService : Service() {
    private val worker = Executors.newSingleThreadExecutor()
    private var engine: ChatEngine? = null
    private var server: LoopbackOpenAiServer? = null

    override fun onCreate() {
        super.onCreate()
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "MAESTRO local runtime", NotificationManager.IMPORTANCE_LOW),
        )
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        val path = intent?.getStringExtra(EXTRA_MODEL_PATH)
        if (path.isNullOrBlank()) {
            status = getString(R.string.status_model_path_missing)
            stopSelf()
            return START_NOT_STICKY
        }
        startForeground(NOTIFICATION_ID, notification(getString(R.string.status_loading)))
        worker.execute { startRuntime(File(path)) }
        return START_NOT_STICKY
    }

    private fun startRuntime(modelFile: File) {
        if (engine != null) return
        try {
            val loadedEngine = LiteRtLmChatEngine.initialize(this, modelFile)
            val telemetry = DeviceTelemetry(this, modelFile, loadedEngine.backendName)
            val localServer = LoopbackOpenAiServer(loadedEngine, telemetry)
            localServer.start()
            engine = loadedEngine
            server = localServer
            status = getString(R.string.status_ready, MAESTRO_PORT, loadedEngine.backendName)
            getSystemService(NotificationManager::class.java)
                .notify(NOTIFICATION_ID, notification(status))
        } catch (failure: Throwable) {
            status = getString(R.string.status_failed, failure.message ?: failure.javaClass.simpleName)
            stopSelf()
        }
    }

    private fun notification(text: String): Notification {
        val activityIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        return Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle(getString(R.string.notification_title))
            .setContentText(text)
            .setContentIntent(activityIntent)
            .setOngoing(true)
            .build()
    }

    override fun onDestroy() {
        status = getString(R.string.status_stopped)
        server?.close()
        engine?.close()
        server = null
        engine = null
        worker.shutdownNow()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_START = "ai.elefante.maestro.mobile.START"
        const val ACTION_STOP = "ai.elefante.maestro.mobile.STOP"
        const val EXTRA_MODEL_PATH = "model_path"
        private const val CHANNEL_ID = "maestro-local-runtime"
        private const val NOTIFICATION_ID = 731
        @Volatile var status: String = "Stopped"
            private set
    }
}
