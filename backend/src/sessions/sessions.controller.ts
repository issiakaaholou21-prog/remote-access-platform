import { Controller, Get, UseGuards, Req } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { TurnCredentialsService } from './turn-credentials.service';

@UseGuards(JwtAuthGuard)
@Controller('sessions')
export class SessionsController {
  constructor(private turnCredentials: TurnCredentialsService) {}

  @Get('turn-credentials')
  getTurnCredentials(@Req() req: any) {
    return this.turnCredentials.generate(req.userId);
  }
}
