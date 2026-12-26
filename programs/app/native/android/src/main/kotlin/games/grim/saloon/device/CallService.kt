package games.grim.saloon.device

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/** Says "In a call" in the notifications, which lets the microphone go on behind other apps. */
class CallService : Service() {
    private var awake: PowerManager.WakeLock? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(CHANNEL, getString(R.string.calls), NotificationManager.IMPORTANCE_LOW)
        )
        val back = packageManager.getLaunchIntentForPackage(packageName)
        val note = NotificationCompat.Builder(this, CHANNEL)
            .setContentTitle(getString(R.string.in_a_call))
            .setContentText(getString(R.string.still_heard))
            .setSmallIcon(android.R.drawable.stat_sys_phone_call)
            .setOngoing(true)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(back?.let { PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE) })
            .build()
        var types = 0
        if (Build.VERSION.SDK_INT >= 30) {
            types = ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            if (intent?.getBooleanExtra(CAMERA, false) == true)
                types = types or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
        }
        ServiceCompat.startForeground(this, 1, note, types)
        if (awake == null)
            awake = getSystemService(PowerManager::class.java)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "saloon:call")
                .apply { acquire(LONGEST_CALL) }
        return START_NOT_STICKY
    }

    override fun onTaskRemoved(root: Intent?) = stopSelf()

    override fun onDestroy() {
        awake?.takeIf { it.isHeld }?.release()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val CAMERA = "camera"
        private const val CHANNEL = "call"
        private const val LONGEST_CALL = 12 * 60 * 60 * 1000L
    }
}
