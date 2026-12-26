package games.grim.saloon.device

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.view.View
import android.webkit.WebView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin

@InvokeArg
class CallArgs {
    var voice = false
    var camera = false
}

@TauriPlugin
class SaloonPlugin(private val activity: Activity) : Plugin(activity) {
    private var page: WebView? = null
    private var inCall = false

    override fun load(webView: WebView) {
        page = webView
        // Behind other apps too, or Android ends the page and the call with it.
        webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
        keepClearOfBars()
    }

    /**
     * Android draws an app under its clock, its bottom bar and the keyboard, and older web engines
     * don't tell the page where those are. So the page gets the space between them.
     */
    private fun keepClearOfBars() {
        val around = activity.findViewById<View>(android.R.id.content)
        around.setBackgroundColor(ContextCompat.getColor(activity, R.color.saloon_bars))
        ViewCompat.setOnApplyWindowInsetsListener(around) { view, insets ->
            val taken = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                    WindowInsetsCompat.Type.displayCutout() or
                    WindowInsetsCompat.Type.ime()
            )
            view.setPadding(taken.left, taken.top, taken.right, taken.bottom)
            WindowInsetsCompat.CONSUMED
        }
        ViewCompat.requestApplyInsets(around)
        WindowCompat.getInsetsController(activity.window, around).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
    }

    /** The page's microphone or camera went on or off. While one is on, CallService keeps the call. */
    @Command
    fun call(invoke: Invoke) {
        val args = invoke.parseArgs(CallArgs::class.java)
        inCall = args.voice
        val service = Intent(activity, CallService::class.java)
        if (!inCall) {
            activity.stopService(service)
            invoke.resolve()
            return
        }
        askForNotifications()
        try {
            ContextCompat.startForegroundService(
                activity, service.putExtra(CallService.CAMERA, args.camera)
            )
            invoke.resolve()
        } catch (refused: IllegalStateException) {
            // Android won't start it behind other apps; a call it already keeps goes on.
            invoke.reject("Android refused to keep the call: ${refused.message}")
        } catch (refused: SecurityException) {
            invoke.reject("Android refused to keep the call: ${refused.message}")
        }
    }

    /** For "In a call". A no changes nothing else: the call still goes on. */
    private fun askForNotifications() {
        val notes = Manifest.permission.POST_NOTIFICATIONS
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(activity, notes) != PackageManager.PERMISSION_GRANTED
        ) ActivityCompat.requestPermissions(activity, arrayOf(notes), 0)
    }

    /** Tauri has just paused the page, as it does behind other apps. A call can't have that. */
    override fun onPause(activity: AppCompatActivity) {
        if (inCall) page?.onResume()
    }

    override fun onDestroy(activity: AppCompatActivity) {
        activity.stopService(Intent(activity, CallService::class.java))
    }
}
