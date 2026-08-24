package com.remoteaccess.controlled.service

import android.app.*
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import com.remoteaccess.controlled.ControlledApp
import com.remoteaccess.controlled.R
import com.remoteaccess.controlled.signaling.SignalingClient
import com.remoteaccess.controlled.webrtc.WebRtcClient
import com.remoteaccess.controlled.webrtc.WebRtcSignalSender
import org.json.JSONObject

/**
 * Foreground Service obligatoire (Android 10+) pour maintenir la capture
 * d'écran active. Affiche une notification persistante non masquable tant
 * que le partage est actif — c'est une exigence système, pas une option :
 * l'utilisateur sait toujours que son écran est partagé.
 */
class ScreenCaptureService : Service() {

    private lateinit var webRtcClient: WebRtcClient
    private var sessionId: String? = null
    private var signalingClient: SignalingClient? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val resultCode = intent?.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED) ?: Activity.RESULT_CANCELED
        val resultData = intent?.getParcelableExtra<Intent>(EXTRA_RESULT_DATA)
        sessionId = intent?.getStringExtra(EXTRA_SESSION_ID)
        val turnUsername = intent?.getStringExtra(EXTRA_TURN_USERNAME) ?: ""
        val turnCredential = intent?.getStringExtra(EXTRA_TURN_CREDENTIAL) ?: ""
        val turnUrl = intent?.getStringExtra(EXTRA_TURN_URL) ?: ""
        val stunUrl = intent?.getStringExtra(EXTRA_STUN_URL) ?: ""

        startForeground(NOTIFICATION_ID, buildNotification())

        if (resultData == null || sessionId == null) {
            stopSelf()
            return START_NOT_STICKY
        }

        val app = application as ControlledApp
        signalingClient = SignalingClient(getString(R.string.signaling_url), object :
            com.remoteaccess.controlled.signaling.SignalingListener {
            override fun onSignal(sessionId: String, payload: JSONObject) {
                webRtcClient.onRemoteSignal(payload)
            }
            override fun onSessionEnded(sessionId: String) = stopSelf()
        }).apply { connect() }

        webRtcClient = WebRtcClient(
            context = this,
            turnUsername = turnUsername,
            turnCredential = turnCredential,
            turnUrl = turnUrl,
            stunUrl = stunUrl,
            signalSender = object : WebRtcSignalSender {
                override fun sendSignal(payload: JSONObject) {
                    signalingClient?.sendSignal(sessionId!!, payload)
                }
            },
        )
        webRtcClient.initialize()

        val metrics = resources.displayMetrics
        webRtcClient.startScreenShare(resultData, metrics.widthPixels, metrics.heightPixels, metrics.densityDpi)

        return START_NOT_STICKY
    }

    override fun onDestroy() {
        super.onDestroy()
        AccessibilityControlService.touchControlAuthorizedForCurrentSession = false
        if (::webRtcClient.isInitialized) webRtcClient.stop()
        sessionId?.let { signalingClient?.endSession(it) }
        signalingClient?.disconnect()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun buildNotification(): Notification {
        val channelId = "screen_capture_channel"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId, getString(R.string.notification_channel_name),
                NotificationManager.IMPORTANCE_HIGH, // priorité haute : l'utilisateur doit voir que son écran est partagé
            )
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }

        val stopIntent = Intent(this, ScreenCaptureService::class.java).setAction(ACTION_STOP)
        val stopPendingIntent = PendingIntent.getService(
            this, 0, stopIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

        return NotificationCompat.Builder(this, channelId)
            .setContentTitle(getString(R.string.screen_sharing_active_title))
            .setContentText(getString(R.string.screen_sharing_active_text))
            .setSmallIcon(R.drawable.ic_screen_share)
            .setOngoing(true)
            .addAction(0, getString(R.string.stop_sharing), stopPendingIntent)
            .build()
    }

    companion object {
        const val EXTRA_RESULT_CODE = "result_code"
        const val EXTRA_RESULT_DATA = "result_data"
        const val EXTRA_SESSION_ID = "session_id"
        const val EXTRA_TURN_USERNAME = "turn_username"
        const val EXTRA_TURN_CREDENTIAL = "turn_credential"
        const val EXTRA_TURN_URL = "turn_url"
        const val EXTRA_STUN_URL = "stun_url"
        const val ACTION_STOP = "com.remoteaccess.controlled.STOP_SHARING"
        private const val NOTIFICATION_ID = 42

        fun start(
            context: Context,
            resultCode: Int,
            resultData: Intent,
            sessionId: String,
            turnUsername: String,
            turnCredential: String,
            turnUrl: String,
            stunUrl: String,
        ) {
            val intent = Intent(context, ScreenCaptureService::class.java).apply {
                putExtra(EXTRA_RESULT_CODE, resultCode)
                putExtra(EXTRA_RESULT_DATA, resultData)
                putExtra(EXTRA_SESSION_ID, sessionId)
                putExtra(EXTRA_TURN_USERNAME, turnUsername)
                putExtra(EXTRA_TURN_CREDENTIAL, turnCredential)
                putExtra(EXTRA_TURN_URL, turnUrl)
                putExtra(EXTRA_STUN_URL, stunUrl)
            }
            context.startForegroundService(intent)
        }
    }
}
