import { Injectable } from '@nestjs/common';
import { RedisService } from '../common/redis.service';

interface SessionMeta {
  sessionId: string;
  controllerDeviceOrUserId: string;
  controlledDeviceId: string;
  createdAt: number;
  touchControlEnabled: boolean;
}

const SESSION_TTL_SECONDS = 12 * 3600; // limite haute de sécurité ; la session réelle
// se termine bien avant via l'action explicite de l'utilisateur ou la coupure WebRTC

@Injectable()
export class SessionsService {
  constructor(private redis: RedisService) {}

  async createSession(meta: Omit<SessionMeta, 'createdAt'>) {
    const session: SessionMeta = { ...meta, createdAt: Date.now() };
    await this.redis.setex(`session:${meta.sessionId}`, SESSION_TTL_SECONDS, JSON.stringify(session));
    return session;
  }

  async endSession(sessionId: string) {
    await this.redis.del(`session:${sessionId}`);
  }

  async getSession(sessionId: string): Promise<SessionMeta | null> {
    const raw = await this.redis.get(`session:${sessionId}`);
    return raw ? JSON.parse(raw) : null;
  }
}
