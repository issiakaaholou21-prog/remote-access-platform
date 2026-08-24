/**
 * Côté client A : accepte l'offre SDP émise par B, affiche le flux vidéo
 * reçu, et ouvre un DataChannel pour envoyer des commandes de contrôle
 * tactile SI la session a été acceptée avec allowTouchControl=true.
 */
export class WebRtcViewer {
  constructor({ turnCredentials, onRemoteStream, onSignal }) {
    this.onSignal = onSignal;
    this.dataChannel = null;

    const iceServers = [
      { urls: turnCredentials.urls[1] }, // STUN
      {
        urls: turnCredentials.urls[0], // TURN
        username: turnCredentials.username,
        credential: turnCredentials.credential,
      },
    ];

    this.pc = new RTCPeerConnection({ iceServers });

    this.pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.onSignal({
          kind: 'ice_candidate',
          sdpMid: event.candidate.sdpMid,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
          candidate: event.candidate.candidate,
        });
      }
    };

    this.pc.ontrack = (event) => onRemoteStream(event.streams[0]);
  }

  /** Ouvre le DataChannel pour le contrôle tactile ; à appeler seulement si autorisé. */
  enableTouchControl() {
    this.dataChannel = this.pc.createDataChannel('touch_control');
  }

  sendGesture(gesture) {
    if (this.dataChannel?.readyState === 'open') {
      this.dataChannel.send(JSON.stringify(gesture));
    }
  }

  async onRemoteSignal(payload) {
    if (payload.kind === 'sdp_offer') {
      await this.pc.setRemoteDescription({ type: 'offer', sdp: payload.sdp });
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      this.onSignal({ kind: 'sdp_answer', sdp: answer.sdp });
    } else if (payload.kind === 'ice_candidate') {
      await this.pc.addIceCandidate({
        sdpMid: payload.sdpMid,
        sdpMLineIndex: payload.sdpMLineIndex,
        candidate: payload.candidate,
      });
    }
  }

  close() {
    this.dataChannel?.close();
    this.pc.close();
  }
}
