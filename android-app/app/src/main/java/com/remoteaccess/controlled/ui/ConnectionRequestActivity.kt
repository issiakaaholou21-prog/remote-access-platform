package com.remoteaccess.controlled.ui

import android.app.Activity
import android.media.projection.MediaProjectionManager
import android.os.Bundle
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import com.remoteaccess.controlled.ControlledApp
import com.remoteaccess.controlled.R
import com.remoteaccess.controlled.databinding.ActivityConnectionRequestBinding
import com.remoteaccess.controlled.service.AccessibilityControlService
import com.remoteaccess.controlled.service.ScreenCaptureService
import com.remoteaccess.controlled.signaling.SignalingClient
import com.remoteaccess.controlled.signaling.SignalingListener
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * "Une personne souhaite accéder à votre écran. [ACCEPTER] [REFUSER]"
 *
 * C'est la SEULE porte d'entrée vers un partage d'écran : aucun autre chemin
 * du code ne démarre ScreenCaptureService. Refuser ferme simplement l'écran,
 * sans aucune conséquence.
 */
class ConnectionRequestActivity : AppCompatActivity() {

    private lateinit var binding: ActivityConnectionRequestBinding
    private lateinit var signalingClient: SignalingClient
    private lateinit var sessionId: String
    private lateinit var clientKey: String
    private lateinit var deviceId: String

    private val mediaProjectionLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            startScreenCapture(result.resultCode, result.data!!)
        } else {
            finish() // l'utilisateur a refusé la permission système MediaProjection
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityConnectionRequestBinding.inflate(layoutInflater)
        setContentView(binding.root)

        sessionId = intent.getStringExtra(EXTRA_SESSION_ID)!!
        clientKey = intent.getStringExtra(EXTRA_CLIENT_KEY)!!
        val requesterLabel = intent.getStringExtra(EXTRA_REQUESTER_LABEL) ?: ""
        deviceId = (application as ControlledApp).deviceStore.deviceId!!

        binding.requesterText.text = getString(R.string.connection_request_message, requesterLabel)

        signalingClient = SignalingClient(getString(R.string.signaling_url), object : SignalingListener {}).apply {
            connect()
        }

        binding.refuseButton.setOnClickListener {
            respond(accepted = false, allowTouch = false)
            finish()
        }

        binding.acceptViewOnlyButton.setOnClickListener {
            respond(accepted = true, allowTouch = false)
        }

        binding.acceptWithControlButton.setOnClickListener {
            respond(accepted = true, allowTouch = true)
        }
    }

    private fun respond(accepted: Boolean, allowTouch: Boolean) {
        signalingClient.respondToConnection(sessionId, clientKey, deviceId, accepted, allowTouch)
        if (!accepted) return

        AccessibilityControlService.touchControlAuthorizedForCurrentSession = allowTouch
        fetchTurnCredentialsAndRequestCapture()
    }

    /**
     * Récupère des identifiants TURN temporaires via l'API REST du backend
     * (authentifiée par le token de compte associé à l'appareil), puis
     * déclenche la boîte de dialogue système MediaProjection — seule voie
     * possible pour démarrer une capture d'écran sur Android standard.
     */
    private fun fetchTurnCredentialsAndRequestCapture() {
        Thread {
            val creds = runCatching { fetchTurnCredentials() }.getOrNull()
            runOnUiThread {
                if (creds == null) {
                    finish()
                    return@runOnUiThread
                }
                pendingTurnCredentials = creds
                val manager = getSystemService(MediaProjectionManager::class.java)
                mediaProjectionLauncher.launch(manager.createScreenCaptureIntent())
            }
        }.start()
    }

    private fun fetchTurnCredentials(): JSONObject {
        val app = application as ControlledApp
        val url = URL("${getString(R.string.backend_base_url)}/sessions/turn-credentials")
        val connection = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            setRequestProperty("Authorization", "Bearer ${app.deviceStore.deviceToken}")
        }
        val body = connection.inputStream.bufferedReader().use { it.readText() }
        return JSONObject(body)
    }

    private fun startScreenCapture(resultCode: Int, resultData: android.content.Intent) {
        val creds = pendingTurnCredentials ?: return finish()
        val urls = creds.getJSONArray("urls")
        ScreenCaptureService.start(
            context = this,
            resultCode = resultCode,
            resultData = resultData,
            sessionId = sessionId,
            turnUsername = creds.getString("username"),
            turnCredential = creds.getString("credential"),
            turnUrl = urls.getString(0),
            stunUrl = if (urls.length() > 1) urls.getString(1) else "",
        )
        finish() // l'écran de confirmation se ferme ; le service persiste avec sa notification
    }

    private var pendingTurnCredentials: JSONObject? = null

    companion object {
        const val EXTRA_SESSION_ID = "session_id"
        const val EXTRA_CLIENT_KEY = "client_key"
        const val EXTRA_REQUESTER_LABEL = "requester_label"
    }
}
