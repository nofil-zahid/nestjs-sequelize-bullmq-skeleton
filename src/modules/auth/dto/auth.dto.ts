import { z } from 'zod';

export const registerSchema = z.object({
  email: z.email('Valid email address is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().min(1, 'Name is required'),
});

export class RegisterDto {
  static schema = registerSchema;
  email!: string;
  password!: string;
  name!: string;
}

export const loginSchema = z.object({
  email: z.email('Valid email address is required'),
  password: z.string().min(1, 'Password is required'),
});

export class LoginDto {
  static schema = loginSchema;
  email!: string;
  password!: string;
}

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export class RefreshTokenDto {
  static schema = refreshTokenSchema;
  refreshToken!: string;
}
