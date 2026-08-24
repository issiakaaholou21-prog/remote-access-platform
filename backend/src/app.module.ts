import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { DevicesModule } from './devices/devices.module';
import { SessionsModule } from './sessions/sessions.module';
import { SignalingModule } from './signaling/signaling.module';
import { User } from './auth/user.entity';
import { Device } from './devices/device.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot({
      type: 'postgres',
      url: process.env.DATABASE_URL,
      entities: [User, Device],
      synchronize: process.env.NODE_ENV !== 'production', // migrations réelles en prod
    }),
    AuthModule,
    DevicesModule,
    SessionsModule,
    SignalingModule,
  ],
})
export class AppModule {}
