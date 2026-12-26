package games.grim.saloon.device

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.text.format.DateUtils
import androidx.core.app.NotificationCompat
import app.tauri.plugin.JSObject
import org.json.JSONException
import org.json.JSONObject
import org.unifiedpush.android.connector.FailedReason
import org.unifiedpush.android.connector.PushService
import org.unifiedpush.android.connector.data.PushEndpoint
import org.unifiedpush.android.connector.data.PushMessage

/** What this device keeps for its notifications. */
internal object News {
    /** Told once an address came, or why none did. */
    var waiting: ((failed: String?) -> Unit)? = null

    fun kept(context: Context) = context.getSharedPreferences("news", Context.MODE_PRIVATE)

    fun address(context: Context): JSObject? = kept(context).getString("address", null)?.let { JSObject(it) }

    fun forget(context: Context) = kept(context).edit().remove("address").apply()

    fun sayInstead(context: Context, title: String?, body: String?) =
        kept(context).edit().putString("title", title).putString("body", body).apply()

    fun answer(failed: String?) {
        waiting?.invoke(failed)
        waiting = null
    }
}

/** Shows what the site's Worker sends (appPush in src/lib/features/push/shown.ts). */
class NewsService : PushService() {
    override fun onNewEndpoint(endpoint: PushEndpoint, instance: String) {
        val keys = endpoint.pubKeySet ?: return News.answer("The address came without keys")
        val address = JSONObject()
            .put("endpoint", endpoint.url)
            .put("keys", JSONObject().put("p256dh", keys.pubKey).put("auth", keys.auth))
        News.kept(this).edit().putString("address", address.toString()).apply()
        News.answer(null)
    }

    override fun onRegistrationFailed(reason: FailedReason, instance: String) =
        News.answer("Google's services gave no address: $reason")

    override fun onUnregistered(instance: String) = News.forget(this)

    override fun onMessage(message: PushMessage, instance: String) {
        if (!message.decrypted) return
        val news = try {
            JSONObject(String(message.content))
        } catch (unreadable: JSONException) {
            return
        }
        show(news)
    }

    // Without the permission, Android shows nothing.
    @SuppressLint("MissingPermission")
    private fun show(news: JSONObject) {
        val notes = getSystemService(NotificationManager::class.java)
        notes.createNotificationChannel(
            NotificationChannel(CHANNEL, getString(R.string.news), NotificationManager.IMPORTANCE_HIGH)
        )
        val kept = News.kept(this)
        val body = kept.getString("body", null) ?: withTime(news)
        val note = NotificationCompat.Builder(this, CHANNEL)
            .setContentTitle(kept.getString("title", null) ?: news.optString("title"))
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setSmallIcon(R.drawable.moon)
            .setAutoCancel(true)
            .setContentIntent(opens(news))
            .build()
        // One with the same tag takes the place of the last.
        notes.notify(news.optString("tag"), 0, note)
    }

    private fun withTime(news: JSONObject): String {
        val at = DateUtils.formatDateTime(
            this, news.optLong("at"),
            DateUtils.FORMAT_SHOW_TIME or DateUtils.FORMAT_SHOW_DATE or
                DateUtils.FORMAT_SHOW_WEEKDAY or DateUtils.FORMAT_ABBREV_ALL
        )
        return news.optString("body").replace("{when}", at)
    }

    /** A link of the app's own (src/lib.rs): the page, and the account the news is for. */
    private fun opens(news: JSONObject): PendingIntent {
        val page = news.optString("open").takeIf { it.startsWith("/") } ?: "/"
        val link = Uri.parse("$packageName://${news.optString("to").ifEmpty { "open" }}$page")
        val open = Intent(Intent.ACTION_VIEW, link).setPackage(packageName)
        return PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE)
    }

    private companion object {
        const val CHANNEL = "news"
    }
}
