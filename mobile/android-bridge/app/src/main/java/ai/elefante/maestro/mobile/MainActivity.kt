package ai.elefante.maestro.mobile

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import java.io.File
import java.io.FileOutputStream
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private val worker = Executors.newSingleThreadExecutor()
    private val handler = Handler(Looper.getMainLooper())
    private lateinit var statusView: TextView
    private lateinit var startButton: Button
    private val modelFile by lazy { File(filesDir, "models/gemma-3n-E2B-it.litertlm") }
    private val refreshStatus = object : Runnable {
        override fun run() {
            statusView.text = MaestroRuntimeService.status
            handler.postDelayed(this, 1000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 10)
        }
        setContentView(buildUi())
        startButton.isEnabled = modelFile.isFile
    }

    private fun buildUi(): LinearLayout {
        val padding = (24 * resources.displayMetrics.density).toInt()
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(padding, padding * 2, padding, padding)
            addView(TextView(context).apply {
                text = getString(R.string.app_name)
                textSize = 24f
                typeface = Typeface.DEFAULT_BOLD
            })
            addView(TextView(context).apply {
                text = getString(R.string.app_intro)
                textSize = 16f
                setPadding(0, padding, 0, padding)
            })
            addView(Button(context).apply {
                text = getString(R.string.select_model)
                setOnClickListener { selectModel() }
            }, fullWidth())
            addView(Button(context).also {
                startButton = it
                it.text = getString(R.string.start_endpoint)
                it.setOnClickListener { startRuntime() }
            }, fullWidth())
            addView(Button(context).apply {
                text = getString(R.string.stop_endpoint)
                setOnClickListener {
                    startService(Intent(context, MaestroRuntimeService::class.java).setAction(MaestroRuntimeService.ACTION_STOP))
                }
            }, fullWidth())
            addView(TextView(context).also {
                statusView = it
                it.text = MaestroRuntimeService.status
                it.textSize = 16f
                it.setPadding(0, padding, 0, 0)
            })
            addView(TextView(context).apply {
                text = getString(R.string.usb_command, MAESTRO_PORT)
                setTextIsSelectable(true)
                textSize = 14f
                setPadding(0, padding, 0, 0)
            })
        }
    }

    private fun fullWidth() = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)

    private fun selectModel() {
        startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "application/octet-stream"
        }, REQUEST_MODEL)
    }

    @Deprecated("Deprecated in Android API; retained to keep this no-AndroidX bridge minimal.")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQUEST_MODEL || resultCode != RESULT_OK) return
        val uri = data?.data ?: return
        statusView.text = getString(R.string.copying_model)
        startButton.isEnabled = false
        worker.execute { copyModel(uri) }
    }

    private fun copyModel(uri: Uri) {
        try {
            modelFile.parentFile?.mkdirs()
            val temporary = File(modelFile.parentFile, "${modelFile.name}.partial")
            contentResolver.openInputStream(uri).use { input ->
                requireNotNull(input) { "Unable to open selected model." }
                FileOutputStream(temporary).use(input::copyTo)
            }
            require(temporary.length() > 1_000_000_000L) { "Selected file is too small to be Gemma 3n E2B." }
            Files.move(
                temporary.toPath(),
                modelFile.toPath(),
                StandardCopyOption.ATOMIC_MOVE,
                StandardCopyOption.REPLACE_EXISTING,
            )
            handler.post {
                startButton.isEnabled = true
                statusView.text = getString(R.string.model_ready, modelFile.length() / 1_000_000)
            }
        } catch (failure: Throwable) {
            handler.post { statusView.text = getString(R.string.model_copy_failed, failure.message) }
        }
    }

    private fun startRuntime() {
        require(modelFile.isFile) { "Select the model first." }
        val intent = Intent(this, MaestroRuntimeService::class.java)
            .setAction(MaestroRuntimeService.ACTION_START)
            .putExtra(MaestroRuntimeService.EXTRA_MODEL_PATH, modelFile.absolutePath)
        startForegroundService(intent)
    }

    override fun onStart() {
        super.onStart()
        handler.post(refreshStatus)
    }

    override fun onStop() {
        handler.removeCallbacks(refreshStatus)
        super.onStop()
    }

    override fun onDestroy() {
        worker.shutdownNow()
        super.onDestroy()
    }

    companion object {
        private const val REQUEST_MODEL = 20
    }
}
