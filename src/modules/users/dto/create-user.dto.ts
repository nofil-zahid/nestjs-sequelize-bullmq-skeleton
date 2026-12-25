import { z } from 'zod';
import { Role } from '../../../common/constants/role.constant';
import { newPasswordSchema } from '../../../common/utils/password';

export const createUserSchema = z.object({
  email: z.email('Invalid email address'),
  password: newPasswordSchema,
  fullName: z.string().trim().min(1, 'Full name is required').max(255),
  role: z.nativeEnum(Role).optional().default(Role.USER),
  isEmailVerified: z.boolean().optional().default(false),
  isBlocked: z.boolean().optional().default(false),
});

export class CreateUserDto {
  static schema = createUserSchema;
  email!: string;
  password!: string;
  fullName!: string;
  role?: Role;
  isEmailVerified?: boolean;
  isBlocked?: boolean;
}
