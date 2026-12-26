package games.grim.saloon.device

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Base64
import android.view.View
import android.webkit.WebView
import androidx.activity.result.ActivityResult
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import app.tauri.PermissionState
import app.tauri.annotation.ActivityCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.Permission
import app.tauri.annotation.PermissionCallback
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.IOException
import java.io.OutputStream
import org.unifiedpush.android.connector.UnifiedPush

@InvokeArg
class CallArgs {
    var voice = false
    var camera = false
}

@InvokeArg
class FileArgs {
    var name = ""
    var type = "application/octet-stream"
}

@InvokeArg
class PartArgs {
    /** The next piece of the file, in base64. */
    var data = ""
}

@InvokeArg
class ShareArgs {
    var title: String? = null
    var text = ""
}

@InvokeArg
class PushArgs {
    /** The key the site's Worker signs its pushes with. */
    var key = ""
}

@InvokeArg
class WordsArgs {
    /** Said in every notification instead of its own words (Streamer mode). */
    var title: String? = null
    var body: String? = null
}

@TauriPlugin(permissions = [Permission(strings = [Manifest.permission.POST_NOTIFICATIONS], alias = "notes")])
class SaloonPlugin(private val activity: Activity) : Plugin(activity) {
    private var page: WebView? = null
    private var inCall = false
    private var saving: OutputStream? = null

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

    /** Asks where to save a file. The page then sends it with savePart, and ends with saveEnd. */
    @Command
    fun saveStart(invoke: Invoke) {
        val args = invoke.parseArgs(FileArgs::class.java)
        val ask = Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(args.type)
            .putExtra(Intent.EXTRA_TITLE, args.name)
        startActivityForResult(invoke, ask, "savePlace")
    }

    /** Says whether a place was chosen: closing the question isn't a failure. */
    @ActivityCallback
    fun savePlace(invoke: Invoke, result: ActivityResult) {
        saving?.close()
        saving = result.data?.data?.let { activity.contentResolver.openOutputStream(it, "wt") }
        invoke.resolve(JSObject().put("chosen", saving != null))
    }

    @Command
    fun savePart(invoke: Invoke) {
        val file = saving ?: return invoke.reject("No file is being saved")
        try {
            file.write(Base64.decode(invoke.parseArgs(PartArgs::class.java).data, Base64.DEFAULT))
            invoke.resolve()
        } catch (full: IOException) {
            invoke.reject("The file couldn't be written: ${full.message}")
        }
    }

    @Command
    fun saveEnd(invoke: Invoke) {
        try {
            saving?.close()
            invoke.resolve()
        } catch (full: IOException) {
            invoke.reject("The file couldn't be written: ${full.message}")
        } finally {
            saving = null
        }
    }

    /** Android's own Share, for text and links. */
    @Command
    fun share(invoke: Invoke) {
        val args = invoke.parseArgs(ShareArgs::class.java)
        val send = Intent(Intent.ACTION_SEND)
            .setType("text/plain")
            .putExtra(Intent.EXTRA_TEXT, args.text)
            .putExtra(Intent.EXTRA_SUBJECT, args.title)
        activity.startActivity(Intent.createChooser(send, args.title))
        invoke.resolve()
    }

    /** Whether notifications may show, and the address they are sent to, if any. */
    @Command
    fun pushState(invoke: Invoke) = invoke.resolve(pushState())

    private fun pushState(): JSObject {
        val state = JSObject()
        state.put(
            "permission",
            when {
                NotificationManagerCompat.from(activity).areNotificationsEnabled() -> "granted"
                getPermissionState("notes") == PermissionState.DENIED -> "denied"
                else -> "default"
            }
        )
        News.address(activity)?.let { state.put("address", it) }
        return state
    }

    @Command
    fun pushAsk(invoke: Invoke) {
        val asks = Build.VERSION.SDK_INT >= 33 && getPermissionState("notes") != PermissionState.GRANTED
        if (asks) requestPermissionForAlias("notes", invoke, "pushAsked") else pushAsked(invoke)
    }

    @PermissionCallback
    fun pushAsked(invoke: Invoke) = invoke.resolve(pushState())

    /** Gets an address from Google's services. NewsService hears it. */
    @Command
    fun pushOn(invoke: Invoke) {
        News.waiting = { failed -> if (failed == null) invoke.resolve(pushState()) else invoke.reject(failed) }
        // This app itself, never another push app the person may have: the site sends only to Google's.
        UnifiedPush.saveDistributor(activity, activity.packageName)
        UnifiedPush.register(activity, vapid = invoke.parseArgs(PushArgs::class.java).key)
    }

    @Command
    fun pushOff(invoke: Invoke) {
        UnifiedPush.unregister(activity)
        News.forget(activity)
        invoke.resolve()
    }

    @Command
    fun pushWords(invoke: Invoke) {
        val args = invoke.parseArgs(WordsArgs::class.java)
        News.sayInstead(activity, args.title, args.body)
        invoke.resolve()
    }

    override fun onDestroy(activity: AppCompatActivity) {
        activity.stopService(Intent(activity, CallService::class.java))
    }
}
