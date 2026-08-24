import { IsOptional, IsString, MaxLength } from 'class-validator';

export class RegisterDeviceDto {
  @IsOptional()
  @IsString()
  @MaxLength(64)
  name?: string;
}
