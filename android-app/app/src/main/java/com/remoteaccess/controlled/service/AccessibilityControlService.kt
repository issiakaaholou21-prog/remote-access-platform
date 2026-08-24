package com.remoteaccess.controlled.service

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Path
import android.view.accessibility.AccessibilityEvent

/**
 * Exécute UNIQUEMENT des gestes (tap, swipe) transmis par le contrôleur
 * distant, et seulement quand une session a été explicitement acceptée avec
 * l'option "contrôle tactile" activée par le propriétaire de l'appareil.
 *
 * Ce service NE LIT PAS le contenu de l'écran (canRetrieveWindowContent=false
 * dans accessibility_service_config.xml) : son unique rôle est de dispatcher
 * des gestes, pas d'inspecter l'interface.
 */
class AccessibilityControlService : AccessibilityService() {

    companion object {
        const val ACTION_REMOTE_GESTURE = "com.remoteaccess.controlled.REMOTE_GESTURE"
        const val EXTRA_GESTURE_TYPE = "gesture_type" // "tap" ou "swipe"
        const val EXTRA_X = "x"
        const val EXTRA_Y = "y"
        const val EXTRA_X2 = "x2"
        const val EXTRA_Y2 = "y2"

        /** Contrôlé par le service au moment de l'acceptation de session (voir onRespondConnection côté UI). */
        @Volatile
        var touchControlAuthorizedForCurrentSession: Boolean = false
    }

    private val receiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (!touchControlAuthorizedForCurrentSession) return // garde-fou : rejet silencieux si non autorisé

            when (intent.getStringExtra(EXTRA_GESTURE_TYPE)) {
                "tap" -> dispatchTap(
                    intent.getFloatExtra(EXTRA_X, -1f),
                    intent.getFloatExtra(EXTRA_Y, -1f),
                )
                "swipe" -> dispatchSwipe(
                    intent.getFloatExtra(EXTRA_X, -1f),
                    intent.getFloatExtra(EXTRA_Y, -1f),
                    intent.getFloatExtra(EXTRA_X2, -1f),
                    intent.getFloatExtra(EXTRA_Y2, -1f),
                )
            }
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        registerReceiver(receiver, IntentFilter(ACTION_REMOTE_GESTURE), Context.RECEIVER_NOT_EXPORTED)
    }

    override fun onDestroy() {
        super.onDestroy()
        runCatching { unregisterReceiver(receiver) }
    }

    private fun dispatchTap(x: Float, y: Float) {
        if (x < 0 || y < 0) return
        val path = Path().apply { moveTo(x, y) }
        val gesture = GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, 50))
            .build()
        dispatchGesture(gesture, null, null)
    }

    private fun dispatchSwipe(x1: Float, y1: Float, x2: Float, y2: Float) {
        if (x1 < 0 || y1 < 0 || x2 < 0 || y2 < 0) return
        val path = Path().apply {
            moveTo(x1, y1)
            lineTo(x2, y2)
        }
        val gesture = GestureDescription.Builder()
            .addStroke(GestureDescription.StrokeDescription(path, 0, 300))
            .build()
        dispatchGesture(gesture, null, null)
    }

    // Requis par la classe abstraite, mais inutilisé : le service ne réagit pas
    // aux événements d'accessibilité, seulement aux commandes distantes.
    override fun onAccessibilityEvent(event: AccessibilityEvent?) {}
    override fun onInterrupt() {}
}
