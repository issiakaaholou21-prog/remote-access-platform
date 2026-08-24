package com.remoteaccess.controlled.webrtc

import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjection
import org.json.JSONObject
import org.webrtc.*

interface WebRtcSignalSender {
    fun sendSignal(payload: JSONObject)
}

/**
 * Encapsule la PeerConnection WebRTC côté appareil contrôlé (B).
 * B est toujours l'offreur de la piste vidéo : c'est son écran qui est
 * diffusé, jamais l'inverse.
 */
class WebRtcClient(
    private val context: Context,
    private val turnUsername: String,
    private val turnCredential: String,
    private val turnUrl: String,
    private val stunUrl: String,
    private val signalSender: WebRtcSignalSender,
) {
    private lateinit var factory: PeerConnectionFactory
    private var peerConnection: PeerConnection? = null
    private var videoSource: VideoSource? = null
    private var videoTrack: VideoTrack? = null
    private var surfaceTextureHelper: SurfaceTextureHelper? = null
    private var screenCapturer: VideoCapturer? = null

    fun initialize() {
        PeerConnectionFactory.initialize(
            PeerConnectionFactory.InitializationOptions.builder(context)
                .createInitializationOptions(),
        )
        factory = PeerConnectionFactory.builder().createPeerConnectionFactory()
    }

    /**
     * Démarre la capture d'écran à partir de l'Intent de résultat renvoyé par le
     * dialogue système MediaProjection (obtenu dans onActivityResult, jamais
     * généré par l'app elle-même) et l'attache à WebRTC.
     */
    fun startScreenShare(mediaProjectionPermissionIntent: Intent, width: Int, height: Int, dpi: Int) {
        val iceServers = listOf(
            PeerConnection.IceServer.builder(stunUrl).createIceServer(),
            PeerConnection.IceServer.builder(turnUrl)
                .setUsername(turnUsername)
                .setPassword(turnCredential)
                .createIceServer(),
        )

        val rtcConfig = PeerConnection.RTCConfiguration(iceServers).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
        }

        peerConnection = factory.createPeerConnection(rtcConfig, object : PeerConnection.Observer {
            override fun onIceCandidate(candidate: IceCandidate) {
                signalSender.sendSignal(JSONObject().apply {
                    put("kind", "ice_candidate")
                    put("sdpMid", candidate.sdpMid)
                    put("sdpMLineIndex", candidate.sdpMLineIndex)
                    put("candidate", candidate.sdp)
                })
            }

            // Callbacks requis par l'interface, sans action nécessaire côté B
            override fun onSignalingChange(p0: PeerConnection.SignalingState?) {}
            override fun onIceConnectionChange(p0: PeerConnection.IceConnectionState?) {}
            override fun onIceConnectionReceivingChange(p0: Boolean) {}
            override fun onIceGatheringChange(p0: PeerConnection.IceGatheringState?) {}
            override fun onIceCandidatesRemoved(p0: Array<out IceCandidate>?) {}
            override fun onAddStream(p0: MediaStream?) {}
            override fun onRemoveStream(p0: MediaStream?) {}
            override fun onDataChannel(channel: DataChannel?) {
                // Le DataChannel pour le contrôle tactile est créé côté A (l'offreur des
                // gestes) ; B l'accepte ici et transmet les événements reçus au
                // AccessibilityControlService pour exécution (voir onDataChannel handler).
                channel?.registerObserver(RemoteControlDataChannelObserver(context, channel))
            }
            override fun onRenegotiationNeeded() {}
        })

        val eglBase = EglBase.create()
        surfaceTextureHelper = SurfaceTextureHelper.create("CaptureThread", eglBase.eglBaseContext)

        screenCapturer = ScreenCapturerAndroid(
            mediaProjectionPermissionIntent,
            object : MediaProjection.Callback() {
                override fun onStop() {
                    // Déclenché si l'utilisateur coupe le partage depuis les contrôles
                    // système Android (bannière de capture d'écran).
                    stop()
                }
            },
        )

        videoSource = factory.createVideoSource(false)
        screenCapturer?.initialize(surfaceTextureHelper, context, videoSource!!.capturerObserver)
        screenCapturer?.startCapture(width, height, dpi)

        videoTrack = factory.createVideoTrack("screen_share_track", videoSource)
        val stream = factory.createLocalMediaStream("screen_share_stream")
        stream.addTrack(videoTrack)
        peerConnection?.addStream(stream)

        createOffer()
    }

    private fun createOffer() {
        val constraints = MediaConstraints()
        peerConnection?.createOffer(object : SdpObserverAdapter() {
            override fun onCreateSuccess(sdp: SessionDescription) {
                peerConnection?.setLocalDescription(SdpObserverAdapter(), sdp)
                signalSender.sendSignal(JSONObject().apply {
                    put("kind", "sdp_offer")
                    put("sdp", sdp.description)
                })
            }
        }, constraints)
    }

    /** Traite une réponse SDP ou un candidat ICE reçu de A via le canal de signalisation. */
    fun onRemoteSignal(payload: JSONObject) {
        when (payload.optString("kind")) {
            "sdp_answer" -> {
                val sdp = SessionDescription(SessionDescription.Type.ANSWER, payload.getString("sdp"))
                peerConnection?.setRemoteDescription(SdpObserverAdapter(), sdp)
            }
            "ice_candidate" -> {
                peerConnection?.addIceCandidate(
                    IceCandidate(
                        payload.getString("sdpMid"),
                        payload.getInt("sdpMLineIndex"),
                        payload.getString("candidate"),
                    ),
                )
            }
        }
    }

    fun stop() {
        screenCapturer?.stopCapture()
        peerConnection?.close()
        videoSource?.dispose()
        surfaceTextureHelper?.dispose()
        peerConnection = null
    }
}

/** Implémentation par défaut pour n'écraser que les callbacks utiles. */
open class SdpObserverAdapter : SdpObserver {
    override fun onCreateSuccess(sdp: SessionDescription?) {}
    override fun onSetSuccess() {}
    override fun onCreateFailure(error: String?) {}
    override fun onSetFailure(error: String?) {}
}
