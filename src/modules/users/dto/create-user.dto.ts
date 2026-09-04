import { z } from 'zod';
import { Role } from '../../../common/constants/role.constant';
import { UserStatus } from '../../../common/constants/status.constant';

export const createUserSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  name: z.string().min(1, 'Name is required'),
  roles: z.array(z.nativeEnum(Role)).optional().default([Role.USER]),
  status: z.nativeEnum(UserStatus).optional().default(UserStatus.ACTIVE),
});

export class CreateUserDto {
  static schema = createUserSchema;
  email!: string;
  password!: string;
  name!: string;
  roles?: Role[];
  status?: UserStatus;
}
