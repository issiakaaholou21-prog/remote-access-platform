import { Body, Controller, Get, Post, Param, Delete, UseGuards, Req } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { DevicesService } from './devices.service';
import { RegisterDeviceDto } from './dto/devices.dto';

@UseGuards(JwtAuthGuard)
@Controller('devices')
export class DevicesController {
  constructor(private devicesService: DevicesService) {}

  @Post()
  register(@Req() req: any, @Body() dto: RegisterDeviceDto) {
    return this.devicesService.registerDevice(req.userId, dto.name);
  }

  @Get()
  list(@Req() req: any) {
    return this.devicesService.listDevices(req.userId);
  }

  @Delete(':id')
  revoke(@Req() req: any, @Param('id') id: string) {
    return this.devicesService.revokeDevice(req.userId, id);
  }

  @Post(':id/pairing-code')
  createPairingCode(@Param('id') id: string) {
    return this.devicesService.createPairingCode(id);
  }
}
