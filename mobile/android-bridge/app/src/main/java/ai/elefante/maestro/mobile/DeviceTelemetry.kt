package ai.elefante.maestro.mobile

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Build
import android.os.Debug
import android.os.PowerManager
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.Closeable
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

internal interface Telemetry : Closeable {
    fun reset()
    fun recordCompletion()
    fun snapshot(): JSONObject
    override fun close() = Unit
}

internal class DeviceTelemetry(
    private val context: Context,
    private val modelFile: File,
    private val backend: String,
) : Telemetry {
    private val requests = AtomicInteger()
    private val peakPssKb = AtomicLong()
    private val offlineThroughout = AtomicBoolean()
    private val sampler = Executors.newSingleThreadScheduledExecutor()
    private val modelSha256 by lazy { sha256(modelFile) }
    @Volatile private var batteryStart: Double? = batteryPercent()
    @Volatile private var offlineStart = isOffline()

    init {
        sampler.scheduleWithFixedDelay({ sampleEnvironment() }, 0, 250, TimeUnit.MILLISECONDS)
    }

    override fun reset() {
        requests.set(0)
        peakPssKb.set(currentPssKb())
        batteryStart = batteryPercent()
        offlineStart = isOffline()
        offlineThroughout.set(offlineStart)
    }

    override fun recordCompletion() {
        requests.incrementAndGet()
        sampleEnvironment()
    }

    override fun snapshot(): JSONObject {
        val requestCount = requests.get()
        val batteryEnd = batteryPercent()
        val batteryDrop = if (batteryStart != null && batteryEnd != null) {
            (batteryStart!! - batteryEnd!!).coerceAtLeast(0.0)
        } else null
        return JSONObject()
            .put("platform", "android")
            .put("device_model", "${Build.MANUFACTURER} ${Build.MODEL}".trim())
            .put("os_version", "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
            .put("runtime", "LiteRT-LM $LITERT_LM_VERSION Android $backend")
            .put("model_artifact", MAESTRO_MODEL)
            .put("model_sha256", modelSha256)
            .put("offline", offlineStart && offlineThroughout.get() && isOffline())
            .put("endpoint_local_to_device", true)
            .put("inference_requests", requestCount)
            .put("turns_measured", requestCount)
            .put("peak_memory_mb", peakPssKb.get().toDouble() / 1024.0)
            .put("battery_start_pct", batteryStart ?: JSONObject.NULL)
            .put("battery_end_pct", batteryEnd ?: JSONObject.NULL)
            .put("battery_delta_pct", batteryDrop ?: JSONObject.NULL)
            .put("battery_pct_per_100_turns", if (requestCount == 0 || batteryDrop == null) JSONObject.NULL else batteryDrop * 100.0 / requestCount)
            .put("thermal_end_state", thermalState())
            .put("measurement_notes", "Captured by the loopback Android bridge over one reset-to-snapshot interval; memory is process total PSS.")
    }

    private fun currentPssKb(): Long {
        val manager = context.getSystemService(ActivityManager::class.java)
        return manager.getProcessMemoryInfo(intArrayOf(android.os.Process.myPid())).firstOrNull()?.totalPss?.toLong()
            ?: Debug.getPss().toLong()
    }

    private fun sampleEnvironment() {
        val current = currentPssKb()
        peakPssKb.updateAndGet { previous -> maxOf(previous, current) }
        if (!isOffline()) offlineThroughout.set(false)
    }

    override fun close() {
        sampler.shutdownNow()
    }

    private fun batteryPercent(): Double? {
        val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) ?: return null
        val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, 0)
        val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100).coerceAtLeast(1)
        return level * 100.0 / scale
    }

    private fun isOffline(): Boolean {
        val manager = context.getSystemService(ConnectivityManager::class.java)
        val network = manager.activeNetwork ?: return true
        val capabilities = manager.getNetworkCapabilities(network) ?: return true
        return !capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    private fun thermalState(): String {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return "nominal"
        return when (context.getSystemService(PowerManager::class.java).currentThermalStatus) {
            PowerManager.THERMAL_STATUS_NONE -> "nominal"
            PowerManager.THERMAL_STATUS_LIGHT -> "fair"
            PowerManager.THERMAL_STATUS_MODERATE -> "serious"
            PowerManager.THERMAL_STATUS_SEVERE -> "serious"
            PowerManager.THERMAL_STATUS_CRITICAL -> "critical"
            PowerManager.THERMAL_STATUS_EMERGENCY -> "critical"
            PowerManager.THERMAL_STATUS_SHUTDOWN -> "critical"
            else -> "unknown"
        }
    }

    private fun sha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { input ->
            val buffer = ByteArray(1024 * 1024)
            while (true) {
                val read = input.read(buffer)
                if (read < 0) break
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }
}
