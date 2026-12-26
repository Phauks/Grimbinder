package games.grim.saloon.device

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.webkit.WebView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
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
