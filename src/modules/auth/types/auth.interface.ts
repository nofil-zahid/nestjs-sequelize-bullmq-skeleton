import { Role } from '../../../common/constants/role.constant';
import { AuthTokenType } from '../../../database/models/auth-token.model';
import { UserResponse } from '../../users/types/user.interface';

export interface AccessJwtPayload {
  sub: string;
  id: string;
  email: string;
  role: Role;
  roles: Role[];
  iat?: number;
  exp?: number;
}

export interface RefreshJwtPayload {
  sub: string;
  id: string;
  type: 'refresh';
  jti: string;
  iat?: number;
  exp?: number;
}

export interface OneTimeJwtPayload {
  sub: string;
  id: string;
  email: string;
  role: Role;
  tokenId: string;
  type: Exclude<AuthTokenType, AuthTokenType.REFRESH>;
  iat?: number;
  exp?: number;
}

export interface SessionResponse {
  message: string;
  user: UserResponse;
  expiresIn: string;
}

export interface MessageResponse {
  message: string;
}

export interface ValidateTokenResponse {
  valid: true;
  type: Exclude<AuthTokenType, AuthTokenType.REFRESH>;
}
