const SIGNALING_URL = import.meta.env.VITE_SIGNALING_URL ?? 'wss://backend.example.com/signaling';

/**
 * Client de signalisation côté navigateur (rôle A : demande une connexion
 * vers l'appareil B identifié par son code de pairing).
 */
export class SignalingClient {
  constructor(handlers) {
    this.handlers = handlers;
    this.socket = null;
  }

  connect() {
    this.socket = new WebSocket(SIGNALING_URL);
    this.socket.onmessage = (event) => this.handleMessage(event.data);
    this.socket.onclose = () => this.handlers.onConnectionLost?.();
    return new Promise((resolve, reject) => {
      this.socket.onopen = () => resolve();
      this.socket.onerror = (err) => reject(err);
    });
  }

  requestConnection(deviceId, clientKey, requesterLabel) {
    this.send({ type: 'request_connection', deviceId, clientKey, requesterLabel });
  }

  sendSignal(sessionId, payload) {
    this.send({ type: 'signal', sessionId, payload });
  }

  endSession(sessionId) {
    this.send({ type: 'end_session', sessionId });
  }

  disconnect() {
    this.socket?.close(1000, 'Fermeture normale');
  }

  send(obj) {
    this.socket?.send(JSON.stringify(obj));
  }

  handleMessage(raw) {
    const msg = JSON.parse(raw);
    switch (msg.type) {
      case 'request_sent':
        this.handlers.onRequestSent?.(msg.sessionId);
        break;
      case 'connection_response':
        this.handlers.onConnectionResponse?.(msg.sessionId, msg.accepted, msg.allowTouchControl);
        break;
      case 'signal':
        this.handlers.onSignal?.(msg.sessionId, msg.payload);
        break;
      case 'session_ended':
        this.handlers.onSessionEnded?.(msg.sessionId);
        break;
      case 'error':
        this.handlers.onError?.(msg.message);
        break;
      default:
        break;
    }
  }
}
