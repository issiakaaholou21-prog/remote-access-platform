package com.remoteaccess.controlled.webrtc

import android.content.Context
import android.content.Intent
import org.json.JSONObject
import org.webrtc.DataChannel
import java.nio.charset.StandardCharsets
import com.remoteaccess.controlled.service.AccessibilityControlService

/**
 * Reçoit les événements tactiles envoyés par le client A via le DataChannel
 * WebRTC et les transmet à l'AccessibilityControlService pour exécution.
 *
 * Ce canal n'est utilisé QUE si l'utilisateur a explicitement coché
 * "autoriser le contrôle tactile" lors de l'acceptation de la session ET
 * activé l'Accessibility Service dans les réglages. Sans ces deux
 * conditions, les événements reçus ici sont ignorés (voir
 * AccessibilityControlService.isReadyToReceiveCommands).
 */
class RemoteControlDataChannelObserver(
    private val context: Context,
    private val channel: DataChannel,
) : DataChannel.Observer {

    override fun onMessage(buffer: DataChannel.Buffer) {
        val bytes = ByteArray(buffer.data.remaining())
        buffer.data.get(bytes)
        val json = JSONObject(String(bytes, StandardCharsets.UTF_8))

        val intent = Intent(AccessibilityControlService.ACTION_REMOTE_GESTURE).apply {
            setPackage(context.packageName)
            putExtra(AccessibilityControlService.EXTRA_GESTURE_TYPE, json.optString("gesture"))
            putExtra(AccessibilityControlService.EXTRA_X, json.optDouble("x", -1.0).toFloat())
            putExtra(AccessibilityControlService.EXTRA_Y, json.optDouble("y", -1.0).toFloat())
            putExtra(AccessibilityControlService.EXTRA_X2, json.optDouble("x2", -1.0).toFloat())
            putExtra(AccessibilityControlService.EXTRA_Y2, json.optDouble("y2", -1.0).toFloat())
        }
        context.sendBroadcast(intent)
    }

    override fun onStateChange() {}
    override fun onBufferedAmountChange(amount: Long) {}
}
