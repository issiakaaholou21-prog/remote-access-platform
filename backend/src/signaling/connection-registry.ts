import { Injectable } from '@nestjs/common';
import { WebSocket } from 'ws';

/**
 * Registre en mémoire des sockets connectés, indexés par deviceId (appareil B)
 * ou par une clé de session client (client A, web ou mobile).
 *
 * Limite volontaire du MVP : ce registre est local à l'instance du process.
 * Pour un déploiement multi-instances, remplacer par un pub/sub Redis
 * (canal par deviceId) afin que la signalisation traverse plusieurs pods.
 */
@Injectable()
export class ConnectionRegistry {
  private byDeviceId = new Map<string, WebSocket>();
  private byClientKey = new Map<string, WebSocket>();

  registerDevice(deviceId: string, socket: WebSocket) {
    this.byDeviceId.set(deviceId, socket);
  }

  unregisterDevice(deviceId: string) {
    this.byDeviceId.delete(deviceId);
  }

  getDeviceSocket(deviceId: string) {
    return this.byDeviceId.get(deviceId);
  }

  registerClient(clientKey: string, socket: WebSocket) {
    this.byClientKey.set(clientKey, socket);
  }

  unregisterClient(clientKey: string) {
    this.byClientKey.delete(clientKey);
  }

  getClientSocket(clientKey: string) {
    return this.byClientKey.get(clientKey);
  }
}
