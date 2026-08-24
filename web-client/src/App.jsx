import { useRef, useState } from 'react';
import PairingScreen from './components/PairingScreen.jsx';
import RemoteScreenViewer from './components/RemoteScreenViewer.jsx';
import { SignalingClient } from './webrtc/SignalingClient.js';
import { WebRtcViewer } from './webrtc/WebRtcViewer.js';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL ?? 'https://backend.example.com';

// 'pairing' | 'waiting' | 'connected' | 'refused'
export default function App() {
  const [phase, setPhase] = useState('pairing');
  const [allowTouchControl, setAllowTouchControl] = useState(false);
  const signalingRef = useRef(null);
  const viewerRef = useRef(null);
  const sessionIdRef = useRef(null);

  async function handleConnect(deviceId) {
    setPhase('waiting');

    const clientKey = crypto.randomUUID();
    const signaling = new SignalingClient({
      onConnectionResponse: async (sessionId, accepted, touchAllowed) => {
        if (!accepted) {
          setPhase('refused');
          return;
        }
        sessionIdRef.current = sessionId;
        setAllowTouchControl(touchAllowed);
        await startViewer(sessionId, touchAllowed);
        setPhase('connected');
      },
      onSignal: (sessionId, payload) => viewerRef.current?.onRemoteSignal(payload),
      onSessionEnded: () => {
        viewerRef.current?.close();
        setPhase('pairing');
      },
      onError: () => setPhase('refused'),
    });

    await signaling.connect();
    signalingRef.current = signaling;
    signaling.requestConnection(deviceId, clientKey, 'Client Web');
  }

  async function startViewer(sessionId, touchAllowed) {
    // Le token de compte doit être disponible ici (flux de login web omis pour la
    // concision du MVP) ; il permet d'obtenir des identifiants TURN temporaires.
    const token = localStorage.getItem('accessToken');
    const res = await fetch(`${BACKEND_URL}/sessions/turn-credentials`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const turnCredentials = await res.json();

    const viewer = new WebRtcViewer({
      turnCredentials,
      onRemoteStream: (stream) => {
        viewer.remoteStream = stream;
        forceRerender();
      },
      onSignal: (payload) => signalingRef.current.sendSignal(sessionId, payload),
    });

    if (touchAllowed) viewer.enableTouchControl();
    viewerRef.current = viewer;
  }

  const [, setTick] = useState(0);
  function forceRerender() {
    setTick((t) => t + 1);
  }

  function handleEndSession() {
    signalingRef.current?.endSession(sessionIdRef.current);
    viewerRef.current?.close();
    setPhase('pairing');
  }

  if (phase === 'pairing') return <PairingScreen onConnect={handleConnect} />;
  if (phase === 'waiting') return <p style={{ textAlign: 'center' }}>En attente d'acceptation…</p>;
  if (phase === 'refused') return <p style={{ textAlign: 'center' }}>Connexion refusée ou expirée.</p>;

  return (
    <RemoteScreenViewer
      webRtcViewer={viewerRef.current}
      allowTouchControl={allowTouchControl}
      onEndSession={handleEndSession}
    />
  );
}
