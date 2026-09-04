import { Role } from '../../../common/constants/role.constant';
import { UserResponse } from '../../users/types/user.interface';

export interface JwtPayload {
  sub: string;
  id: string;
  email: string;
  roles: Role[];
  name?: string;
  iat?: number;
  exp?: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: string;
}

export interface AuthResponse {
  user: UserResponse;
  tokens: AuthTokens;
}
