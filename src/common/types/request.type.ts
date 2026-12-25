import { Request } from 'express';
import { Role } from '../constants/role.constant';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: Role;
  roles: Role[];
  fullName: string;
  [key: string]: any;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
}
