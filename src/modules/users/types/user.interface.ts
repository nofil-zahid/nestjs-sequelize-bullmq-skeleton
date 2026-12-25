import { Role } from '../../../common/constants/role.constant';

export interface UserResponse {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  roles: Role[];
  isEmailVerified: boolean;
  isBlocked: boolean;
  invitationAccepted: boolean;
  createdAt: Date;
  updatedAt: Date;
}
