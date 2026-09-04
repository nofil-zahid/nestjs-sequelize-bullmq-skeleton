import { z } from 'zod';
import { Role } from '../../../common/constants/role.constant';
import { UserStatus } from '../../../common/constants/status.constant';

export const userQuerySchema = z.object({
  role: z.nativeEnum(Role).optional(),
  status: z.nativeEnum(UserStatus).optional(),
  search: z.string().optional(),
  page: z.coerce.number().min(1).optional().default(1),
  limit: z.coerce.number().min(1).max(100).optional().default(10),
});

export class UserQueryDto {
  static schema = userQuerySchema;
  role?: Role;
  status?: UserStatus;
  search?: string;
  page?: number;
  limit?: number;
}
