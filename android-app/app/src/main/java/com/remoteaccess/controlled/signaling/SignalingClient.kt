package com.remoteaccess.controlled.signaling

import okhttp3.*
import org.json.JSONObject
import java.util.concurrent.TimeUnit

interface SignalingListener {
    fun onRegistered() {}
    fun onIncomingConnectionRequest(sessionId: String, clientKey: String, requesterLabel: String) {}
    fun onSignal(sessionId: String, payload: JSONObject) {}
    fun onSessionEnded(sessionId: String) {}
    fun onError(message: String) {}
    fun onConnectionLost() {}
}

/**
 * Connexion WebSocket persistante vers /signaling. Reste ouverte tant que
 * l'app est active en arrière-plan (via le foreground service quand une
 * capture est en cours, ou en tâche de fond légère sinon).
 */
class SignalingClient(
    private val serverUrl: String, // ex: wss://backend.example.com/signaling
    private val listener: SignalingListener,
) {
    private var webSocket: WebSocket? = null
    private val client = OkHttpClient.Builder()
        .pingInterval(20, TimeUnit.SECONDS) // garde la connexion vivante derrière les NAT/proxys
        .build()

    fun connect() {
        val request = Request.Builder().url(serverUrl).build()
        webSocket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) = handleMessage(text)

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                listener.onConnectionLost()
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                listener.onConnectionLost()
            }
        })
    }

    fun registerDevice(deviceId: String, deviceToken: String) {
        send(JSONObject().apply {
            put("type", "register_device")
            put("deviceId", deviceId)
            put("deviceToken", deviceToken)
        })
    }

    fun respondToConnection(
        sessionId: String,
        clientKey: String,
        deviceId: String,
        accepted: Boolean,
        allowTouchControl: Boolean,
    ) {
        send(JSONObject().apply {
            put("type", "respond_connection")
            put("sessionId", sessionId)
            put("clientKey", clientKey)
            put("deviceId", deviceId)
            put("accepted", accepted)
            put("allowTouchControl", allowTouchControl)
        })
    }

    fun sendSignal(sessionId: String, payload: JSONObject) {
        send(JSONObject().apply {
            put("type", "signal")
            put("sessionId", sessionId)
            put("payload", payload)
        })
    }

    fun endSession(sessionId: String) {
        send(JSONObject().apply {
            put("type", "end_session")
            put("sessionId", sessionId)
        })
    }

    fun disconnect() {
        webSocket?.close(1000, "Fermeture normale")
        webSocket = null
    }

    private fun send(json: JSONObject) {
        webSocket?.send(json.toString())
    }

    private fun handleMessage(text: String) {
        val json = JSONObject(text)
        when (json.optString("type")) {
            "registered" -> listener.onRegistered()

            "incoming_connection_request" -> listener.onIncomingConnectionRequest(
                json.getString("sessionId"),
                json.getString("clientKey"),
                json.optString("requesterLabel", "Un utilisateur"),
            )

            "signal" -> listener.onSignal(json.getString("sessionId"), json.getJSONObject("payload"))

            "session_ended" -> listener.onSessionEnded(json.getString("sessionId"))

            "error" -> listener.onError(json.optString("message", "Erreur inconnue"))
        }
    }
}
