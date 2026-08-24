import { Module } from '@nestjs/common';
import { SessionsService } from './sessions.service';
import { SessionsController } from './sessions.controller';
import { TurnCredentialsService } from './turn-credentials.service';
import { CommonModule } from '../common/common.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [CommonModule, AuthModule],
  controllers: [SessionsController],
  providers: [SessionsService, TurnCredentialsService],
  exports: [SessionsService],
})
export class SessionsModule {}
