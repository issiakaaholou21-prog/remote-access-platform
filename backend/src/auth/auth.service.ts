import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { User } from './user.entity';
import { RegisterDto, LoginDto } from './dto/auth.dto';
import { RedisService } from '../common/redis.service';

const SALT_ROUNDS = 12;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private users: Repository<User>,
    private jwt: JwtService,
    private redis: RedisService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.users.findOne({ where: { email: dto.email } });
    if (existing) throw new ConflictException('Un compte existe déjà avec cet email');

    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);
    const user = this.users.create({ email: dto.email, passwordHash });
    await this.users.save(user);
    return this.issueTokens(user.id);
  }

  async login(dto: LoginDto) {
    const user = await this.users.findOne({ where: { email: dto.email } });
    if (!user) throw new UnauthorizedException('Identifiants invalides');

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Identifiants invalides');

    return this.issueTokens(user.id);
  }

  async refresh(refreshToken: string) {
    let payload: { sub: string; jti: string };
    try {
      payload = this.jwt.verify(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET,
      });
    } catch {
      throw new UnauthorizedException('Refresh token invalide ou expiré');
    }

    // Vérifie que ce refresh token n'a pas été révoqué (liste blanche par jti dans Redis)
    const stillValid = await this.redis.exists(`refresh:${payload.sub}:${payload.jti}`);
    if (!stillValid) throw new UnauthorizedException('Session révoquée');

    // Rotation : on invalide l'ancien et on en émet un nouveau
    await this.redis.del(`refresh:${payload.sub}:${payload.jti}`);
    return this.issueTokens(payload.sub);
  }

  async revokeAllSessions(userId: string) {
    await this.redis.delByPrefix(`refresh:${userId}:`);
  }

  private async issueTokens(userId: string) {
    const jti = crypto.randomUUID();

    const accessToken = this.jwt.sign(
      { sub: userId },
      {
        secret: process.env.JWT_ACCESS_SECRET,
        expiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
      },
    );

    const refreshToken = this.jwt.sign(
      { sub: userId, jti },
      {
        secret: process.env.JWT_REFRESH_SECRET,
        expiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '7d',
      },
    );

    // On stocke le jti dans Redis pour pouvoir révoquer individuellement une session
    const ttlSeconds = 7 * 24 * 3600;
    await this.redis.setex(`refresh:${userId}:${jti}`, ttlSeconds, '1');

    return { accessToken, refreshToken };
  }
}
