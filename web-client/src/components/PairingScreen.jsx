import { useState } from 'react';

export default function PairingScreen({ onConnect }) {
  const [deviceId, setDeviceId] = useState('');

  return (
    <div style={{ maxWidth: 360, margin: '80px auto', textAlign: 'center', fontFamily: 'sans-serif' }}>
      <h2>Assistance distante</h2>
      <p>Entrez l'identifiant de l'appareil à assister</p>
      <input
        value={deviceId}
        onChange={(e) => setDeviceId(e.target.value)}
        placeholder="123456789"
        style={{ fontSize: 20, padding: 8, width: '100%', textAlign: 'center' }}
      />
      <button
        onClick={() => onConnect(deviceId)}
        disabled={deviceId.length < 6}
        style={{ marginTop: 16, padding: '10px 24px', fontSize: 16 }}
      >
        Se connecter
      </button>
    </div>
  );
}
