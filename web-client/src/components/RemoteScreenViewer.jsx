import { useEffect, useRef, useState } from 'react';

export default function RemoteScreenViewer({ webRtcViewer, allowTouchControl, onEndSession }) {
  const videoRef = useRef(null);
  const [dragStart, setDragStart] = useState(null);

  useEffect(() => {
    if (webRtcViewer.remoteStream && videoRef.current) {
      videoRef.current.srcObject = webRtcViewer.remoteStream;
    }
  }, [webRtcViewer.remoteStream]);

  const relativeCoords = (e) => {
    const rect = videoRef.current.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * videoRef.current.videoWidth,
      y: ((e.clientY - rect.top) / rect.height) * videoRef.current.videoHeight,
    };
  };

  const handleMouseDown = (e) => {
    if (!allowTouchControl) return;
    setDragStart(relativeCoords(e));
  };

  const handleMouseUp = (e) => {
    if (!allowTouchControl || !dragStart) return;
    const end = relativeCoords(e);
    const distance = Math.hypot(end.x - dragStart.x, end.y - dragStart.y);

    if (distance < 10) {
      webRtcViewer.sendGesture({ gesture: 'tap', x: dragStart.x, y: dragStart.y });
    } else {
      webRtcViewer.sendGesture({
        gesture: 'swipe',
        x: dragStart.x,
        y: dragStart.y,
        x2: end.x,
        y2: end.y,
      });
    }
    setDragStart(null);
  };

  return (
    <div style={{ textAlign: 'center', fontFamily: 'sans-serif' }}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        style={{ width: '100%', maxWidth: 480, cursor: allowTouchControl ? 'pointer' : 'default' }}
      />
      <p>{allowTouchControl ? 'Contrôle tactile activé — cliquez/glissez sur l\'écran' : 'Lecture seule'}</p>
      <button onClick={onEndSession} style={{ padding: '8px 20px' }}>
        Arrêter la connexion
      </button>
    </div>
  );
}
