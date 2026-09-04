import { z } from 'zod';
import { Role } from '../../../common/constants/role.constant';
import { UserStatus } from '../../../common/constants/status.constant';

export const updateUserSchema = z.object({
  email: z.string().email('Invalid email address').optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
  name: z.string().min(1, 'Name cannot be empty').optional(),
  roles: z.array(z.nativeEnum(Role)).optional(),
  status: z.nativeEnum(UserStatus).optional(),
});

export class UpdateUserDto {
  static schema = updateUserSchema;
  email?: string;
  password?: string;
  name?: string;
  roles?: Role[];
  status?: UserStatus;
}
