import { Role } from '../../../common/constants/role.constant';
import { UserStatus } from '../../../common/constants/status.constant';

export interface UserResponse {
  id: string;
  email: string;
  name: string;
  roles: Role[];
  status: UserStatus;
  createdAt: Date;
  updatedAt: Date;
}
