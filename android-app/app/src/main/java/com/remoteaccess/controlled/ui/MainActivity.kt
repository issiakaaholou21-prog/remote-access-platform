package com.remoteaccess.controlled.ui

import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import androidx.appcompat.app.AppCompatActivity
import com.remoteaccess.controlled.ControlledApp
import com.remoteaccess.controlled.R
import com.remoteaccess.controlled.databinding.ActivityMainBinding
import com.remoteaccess.controlled.signaling.SignalingClient
import com.remoteaccess.controlled.signaling.SignalingListener

/**
 * Écran de statut de l'appareil contrôlé :
 *  - affiche l'identifiant public (ex: 123 456 789)
 *  - affiche le statut (Connecté / Déconnecté)
 *  - reçoit les demandes de connexion entrantes et ouvre l'écran de
 *    confirmation explicite (ConnectionRequestActivity) — jamais d'acceptation
 *    silencieuse.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var signalingClient: SignalingClient

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        val app = application as ControlledApp
        val publicId = app.deviceStore.publicId ?: getString(R.string.not_registered_yet)
        binding.deviceIdText.text = formatPublicId(publicId)
        binding.statusText.text = getString(R.string.status_disconnected)

        signalingClient = SignalingClient(getString(R.string.signaling_url), object : SignalingListener {
            override fun onRegistered() {
                runOnUiThread { binding.statusText.text = getString(R.string.status_connected) }
            }

            override fun onIncomingConnectionRequest(sessionId: String, clientKey: String, requesterLabel: String) {
                // Ouvre systématiquement l'écran de confirmation — aucune branche
                // du code n'accepte une connexion sans cette étape.
                runOnUiThread {
                    startActivity(Intent(this@MainActivity, ConnectionRequestActivity::class.java).apply {
                        putExtra(ConnectionRequestActivity.EXTRA_SESSION_ID, sessionId)
                        putExtra(ConnectionRequestActivity.EXTRA_CLIENT_KEY, clientKey)
                        putExtra(ConnectionRequestActivity.EXTRA_REQUESTER_LABEL, requesterLabel)
                    })
                }
            }
        })

        app.deviceStore.deviceId?.let { deviceId ->
            signalingClient.connect()
            signalingClient.registerDevice(deviceId, app.deviceStore.deviceToken ?: "")
        }

        binding.accessibilitySettingsButton.setOnClickListener {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
        }
    }

    private fun formatPublicId(id: String) =
        if (id.length == 9) "${id.substring(0, 3)} ${id.substring(3, 6)} ${id.substring(6, 9)}" else id
}
