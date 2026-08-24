// Messages envoyés par l'appareil contrôlé (B) pour s'enregistrer sur le canal
export interface RegisterDeviceMessage {
  type: 'register_device';
  deviceId: string;
  deviceToken: string; // token court prouvant la possession de l'appareil (voir note sécurité)
}

// Message envoyé par le client (A) pour demander une connexion via un code résolu côté REST
export interface RequestConnectionMessage {
  type: 'request_connection';
  deviceId: string;
  clientKey: string; // identifiant temporaire généré côté client pour cette tentative
  requesterLabel: string; // libellé affiché à B, ex. "Client Web - Paris"
}

// Réponse de B à une demande de connexion
export interface RespondConnectionMessage {
  type: 'respond_connection';
  sessionId: string;
  accepted: boolean;
  allowTouchControl: boolean;
}

// Relais SDP/ICE une fois la session acceptée
export interface SignalMessage {
  type: 'signal';
  sessionId: string;
  payload: unknown; // SDP offer/answer ou ICE candidate, opaque pour le backend
}

export interface EndSessionMessage {
  type: 'end_session';
  sessionId: string;
}

export type IncomingMessage =
  | RegisterDeviceMessage
  | RequestConnectionMessage
  | RespondConnectionMessage
  | SignalMessage
  | EndSessionMessage;
