import { WebSocketGateway, OnGatewayConnection, OnGatewayDisconnect } from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { WebSocket } from 'ws';
import { randomUUID } from 'crypto';
import { ConnectionRegistry } from './connection-registry';
import { DevicesService } from '../devices/devices.service';
import { SessionsService } from '../sessions/sessions.service';
import { IncomingMessage } from './signaling.types';

/**
 * Gateway WebSocket unique pour toute la signalisation :
 *  - enregistrement de l'appareil contrôlé (B)
 *  - résolution d'un code de pairing en demande de connexion vers B
 *  - acceptation/refus explicite par B (jamais automatique)
 *  - relais opaque des messages SDP/ICE WebRTC entre A et B
 *  - fin de session, à tout moment, initiée par B ou A
 *
 * Le backend ne voit jamais le contenu du flux vidéo : il relaie uniquement
 * les messages de signalisation nécessaires à l'établissement de la connexion
 * WebRTC pair-à-pair (ou via TURN si nécessaire).
 */
@WebSocketGateway({ path: '/signaling' })
export class SignalingGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(SignalingGateway.name);

  // Association socket -> deviceId (si c'est l'appareil B) ou clientKey (si c'est le client A)
  private socketOwners = new Map<WebSocket, { kind: 'device' | 'client'; key: string }>();

  constructor(
    private registry: ConnectionRegistry,
    private devicesService: DevicesService,
    private sessionsService: SessionsService,
  ) {}

  handleConnection(socket: WebSocket) {
    socket.on('message', (raw) => this.handleMessage(socket, raw.toString()));
  }

  handleDisconnect(socket: WebSocket) {
    const owner = this.socketOwners.get(socket);
    if (!owner) return;

    if (owner.kind === 'device') {
      this.registry.unregisterDevice(owner.key);
      this.logger.log(`Appareil déconnecté: ${owner.key}`);
    } else {
      this.registry.unregisterClient(owner.key);
    }
    this.socketOwners.delete(socket);
  }

  private async handleMessage(socket: WebSocket, raw: string) {
    let message: IncomingMessage;
    try {
      message = JSON.parse(raw);
    } catch {
      return this.sendError(socket, 'Message JSON invalide');
    }

    switch (message.type) {
      case 'register_device':
        return this.onRegisterDevice(socket, message.deviceId);

      case 'request_connection':
        return this.onRequestConnection(socket, message);

      case 'respond_connection':
        return this.onRespondConnection(message);

      case 'signal':
        return this.relaySignal(message);

      case 'end_session':
        return this.onEndSession(message.sessionId);

      default:
        return this.sendError(socket, 'Type de message inconnu');
    }
  }

  private onRegisterDevice(socket: WebSocket, deviceId: string) {
    // NOTE SÉCURITÉ : en production, valider ici deviceToken (JWT court signé
    // par le backend lors du login de l'app Android) avant d'enregistrer le
    // socket, pour empêcher qu'un tiers s'enregistre sous un deviceId qui
    // n'est pas le sien.
    this.registry.registerDevice(deviceId, socket);
    this.socketOwners.set(socket, { kind: 'device', key: deviceId });
    this.send(socket, { type: 'registered', deviceId });
  }

  private async onRequestConnection(
    socket: WebSocket,
    message: { deviceId: string; clientKey: string; requesterLabel: string },
  ) {
    this.registry.registerClient(message.clientKey, socket);
    this.socketOwners.set(socket, { kind: 'client', key: message.clientKey });

    const deviceSocket = this.registry.getDeviceSocket(message.deviceId);
    if (!deviceSocket) {
      return this.sendError(socket, "L'appareil demandé n'est pas connecté actuellement");
    }

    const sessionId = randomUUID();

    // La demande est transmise à B, qui doit explicitement accepter ou refuser.
    // Aucune connexion n'est établie sans cette action humaine.
    this.send(deviceSocket, {
      type: 'incoming_connection_request',
      sessionId,
      clientKey: message.clientKey,
      requesterLabel: message.requesterLabel,
    });

    this.send(socket, { type: 'request_sent', sessionId });
  }

  private async onRespondConnection(message: {
    sessionId: string;
    accepted: boolean;
    allowTouchControl: boolean;
    clientKey?: string;
    deviceId?: string;
  }) {
    // Dans ce MVP le clientKey/deviceId sont retrouvés via le message d'origine
    // conservé côté client A (renvoyés dans le payload). En production,
    // préférer stocker sessionId -> {clientKey, deviceId} côté serveur (Redis)
    // au moment de request_connection pour ne pas faire confiance au client.
    if (!message.clientKey || !message.deviceId) {
      return;
    }

    const clientSocket = this.registry.getClientSocket(message.clientKey);
    if (!clientSocket) return;

    if (message.accepted) {
      await this.sessionsService.createSession({
        sessionId: message.sessionId,
        controllerDeviceOrUserId: message.clientKey,
        controlledDeviceId: message.deviceId,
        touchControlEnabled: message.allowTouchControl,
      });
    }

    this.send(clientSocket, {
      type: 'connection_response',
      sessionId: message.sessionId,
      accepted: message.accepted,
      allowTouchControl: message.allowTouchControl,
    });
  }

  private async relaySignal(message: { sessionId: string; payload: unknown }) {
    const session = await this.sessionsService.getSession(message.sessionId);
    if (!session) return;

    // Relais bidirectionnel opaque : le backend ne comprend pas le contenu SDP/ICE
    const deviceSocket = this.registry.getDeviceSocket(session.controlledDeviceId);
    const clientSocket = this.registry.getClientSocket(session.controllerDeviceOrUserId);

    const forward = { type: 'signal', sessionId: message.sessionId, payload: message.payload };
    if (deviceSocket) this.send(deviceSocket, forward);
    if (clientSocket) this.send(clientSocket, forward);
  }

  private async onEndSession(sessionId: string) {
    const session = await this.sessionsService.getSession(sessionId);
    if (!session) return;

    const deviceSocket = this.registry.getDeviceSocket(session.controlledDeviceId);
    const clientSocket = this.registry.getClientSocket(session.controllerDeviceOrUserId);
    const endMsg = { type: 'session_ended', sessionId };

    if (deviceSocket) this.send(deviceSocket, endMsg);
    if (clientSocket) this.send(clientSocket, endMsg);

    await this.sessionsService.endSession(sessionId);
  }

  private send(socket: WebSocket, data: unknown) {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data));
  }

  private sendError(socket: WebSocket, message: string) {
    this.send(socket, { type: 'error', message });
  }
}
