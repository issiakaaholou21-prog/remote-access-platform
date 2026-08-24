import { IsEmail, MinLength } from 'class-validator';

export class RegisterDto {
  @IsEmail()
  email: string;

  @MinLength(10)
  password: string;
}

export class LoginDto {
  @IsEmail()
  email: string;

  @MinLength(1)
  password: string;
}

export class RefreshDto {
  @MinLength(10)
  refreshToken: string;
}
