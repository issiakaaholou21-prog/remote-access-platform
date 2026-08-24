import { Injectable } from '@nestjs/common';
import { createHmac } from 'crypto';

/**
 * Génère des identifiants TURN temporaires selon la convention REST API
 * supportée par coturn (username = timestamp:label, credential = HMAC-SHA1
 * en base64 du username avec le secret partagé). Évite de distribuer un
 * identifiant TURN statique et réutilisable indéfiniment.
 */
@Injectable()
export class TurnCredentialsService {
  generate(label: string) {
    const ttl = Number(process.env.TURN_CREDENTIAL_TTL_SECONDS ?? 3600);
    const expiry = Math.floor(Date.now() / 1000) + ttl;
    const username = `${expiry}:${label}`;

    const hmac = createHmac('sha1', process.env.TURN_SECRET ?? '');
    hmac.update(username);
    const credential = hmac.digest('base64');

    return {
      username,
      credential,
      ttl,
      urls: [process.env.TURN_URL, process.env.STUN_URL].filter(Boolean),
    };
  }
}
