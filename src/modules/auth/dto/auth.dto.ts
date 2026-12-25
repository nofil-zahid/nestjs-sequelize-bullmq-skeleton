import { z } from 'zod';
import { Role } from '../../../common/constants/role.constant';
import { loginPasswordSchema, newPasswordSchema } from '../../../common/utils/password';

export const signUpSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required').max(255, 'Full name must not exceed 255 characters'),
  email: z.email('Valid email address is required').max(255),
  password: newPasswordSchema,
});

export class SignUpDto {
  static schema = signUpSchema;
  fullName!: string;
  email!: string;
  password!: string;
}

export const signInSchema = z.object({
  email: z.email('Valid email address is required').max(255),
  password: loginPasswordSchema,
});

export class SignInDto {
  static schema = signInSchema;
  email!: string;
  password!: string;
}

export const refreshTokenSchema = z
  .object({
    refreshToken: z.string().min(1).optional(),
  })
  .optional()
  .default({});

export class RefreshTokenDto {
  static schema = refreshTokenSchema;
  refreshToken?: string;
}

export const signOutSchema = z
  .object({
    refreshToken: z.string().min(1).optional(),
  })
  .optional()
  .default({});

export class SignOutDto {
  static schema = signOutSchema;
  refreshToken?: string;
}

export const emailOnlySchema = z.object({
  email: z.email('Valid email address is required').max(255),
});

export class EmailOnlyDto {
  static schema = emailOnlySchema;
  email!: string;
}

export const verifyEmailSchema = z
  .object({
    accessToken: z.string().min(1).optional(),
  })
  .optional()
  .default({});

export class VerifyEmailDto {
  static schema = verifyEmailSchema;
  accessToken?: string;
}

export const tokenPasswordSchema = z.object({
  accessToken: z.string().min(1).optional(),
  password: newPasswordSchema,
});

export class TokenPasswordDto {
  static schema = tokenPasswordSchema;
  accessToken?: string;
  password!: string;
}

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required').max(255, 'Full name must not exceed 255 characters'),
});

export class UpdateProfileDto {
  static schema = updateProfileSchema;
  fullName!: string;
}

export const changePasswordSchema = z.object({
  currentPassword: loginPasswordSchema,
  newPassword: newPasswordSchema,
});

export class ChangePasswordDto {
  static schema = changePasswordSchema;
  currentPassword!: string;
  newPassword!: string;
}

export const inviteUserSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required').max(255, 'Full name must not exceed 255 characters'),
  email: z.email('Valid email address is required').max(255),
  role: z.nativeEnum(Role).optional().default(Role.USER),
});

export class InviteUserDto {
  static schema = inviteUserSchema;
  fullName!: string;
  email!: string;
  role?: Role;
}
