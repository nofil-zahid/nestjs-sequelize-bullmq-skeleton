import { z } from 'zod';
import { Role } from '../../../common/constants/role.constant';
import { newPasswordSchema } from '../../../common/utils/password';

export const updateUserSchema = z.object({
  email: z.email('Invalid email address').optional(),
  password: newPasswordSchema.optional(),
  fullName: z.string().trim().min(1, 'Full name cannot be empty').max(255).optional(),
  role: z.nativeEnum(Role).optional(),
  isEmailVerified: z.boolean().optional(),
  isBlocked: z.boolean().optional(),
});

export class UpdateUserDto {
  static schema = updateUserSchema;
  email?: string;
  password?: string;
  fullName?: string;
  role?: Role;
  isEmailVerified?: boolean;
  isBlocked?: boolean;
}
