import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { customAlphabet } from 'nanoid';
import { Device } from './device.entity';
import { RedisService } from '../common/redis.service';

// Identifiant public numérique à 9 chiffres, façon "123 456 789"
const generatePublicId = customAlphabet('0123456789', 9);
// Code de pairing court, à usage unique, distinct de l'identifiant permanent de l'appareil
const generatePairingCode = customAlphabet('0123456789', 6);

const PAIRING_TTL = Number(process.env.PAIRING_CODE_TTL_SECONDS ?? 300);
const MAX_ATTEMPTS = Number(process.env.PAIRING_CODE_MAX_ATTEMPTS ?? 3);

@Injectable()
export class DevicesService {
  constructor(
    @InjectRepository(Device) private devices: Repository<Device>,
    private redis: RedisService,
  ) {}

  async registerDevice(userId: string, name?: string) {
    let publicId: string;
    // Évite (rarissime) les collisions d'identifiant public
    do {
      publicId = generatePublicId();
    } while (await this.devices.findOne({ where: { publicId } }));

    const device = this.devices.create({
      publicId,
      name,
      owner: { id: userId } as any,
    });
    await this.devices.save(device);
    return { deviceId: device.id, publicId: device.publicId };
  }

  async revokeDevice(userId: string, deviceId: string) {
    const device = await this.devices.findOne({ where: { id: deviceId }, relations: ['owner'] });
    if (!device) throw new NotFoundException('Appareil introuvable');
    if (device.owner.id !== userId) throw new ForbiddenException();
    device.revoked = true;
    await this.devices.save(device);
    // Toute session de pairing en cours pour cet appareil est invalidée
    await this.redis.delByPrefix(`pairing:device:${deviceId}:`);
  }

  async listDevices(userId: string) {
    return this.devices.find({ where: { owner: { id: userId } } });
  }

  /** Génère un code de pairing éphémère, appelé par l'appareil contrôlé (B). */
  async createPairingCode(deviceId: string) {
    const device = await this.devices.findOne({ where: { id: deviceId } });
    if (!device || device.revoked) throw new NotFoundException('Appareil introuvable ou révoqué');

    const code = generatePairingCode();
    await this.redis.setex(`pairing:code:${code}`, PAIRING_TTL, deviceId);
    return { code, expiresInSeconds: PAIRING_TTL };
  }

  /** Résout un code de pairing en deviceId, avec protection anti brute-force. */
  async resolvePairingCode(code: string) {
    const attemptsKey = `pairing:attempts:${code}`;
    const attempts = await this.redis.incr(attemptsKey, PAIRING_TTL);
    if (attempts > MAX_ATTEMPTS) {
      await this.redis.del(`pairing:code:${code}`);
      throw new BadRequestException('Code invalide ou expiré, veuillez en générer un nouveau');
    }

    const deviceId = await this.redis.get(`pairing:code:${code}`);
    if (!deviceId) throw new BadRequestException('Code invalide ou expiré');

    // Usage unique : le code est consommé dès résolution réussie
    await this.redis.del(`pairing:code:${code}`);
    return deviceId;
  }
}
