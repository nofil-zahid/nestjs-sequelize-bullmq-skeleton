import { z } from 'zod';
import { Role } from '../../../common/constants/role.constant';

export const userQuerySchema = z.object({
  role: z.nativeEnum(Role).optional(),
  isBlocked: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
  search: z.string().optional(),
  page: z.coerce.number().min(1).optional().default(1),
  limit: z.coerce.number().min(1).max(100).optional().default(10),
});

export class UserQueryDto {
  static schema = userQuerySchema;
  role?: Role;
  isBlocked?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}
