import { Injectable, Logger } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { DatabaseService, UserRecord } from '../../database/database.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserQueryDto } from './dto/user-query.dto';
import { UserResponse } from './types/user.interface';
import { UserStatus } from '../../common/constants/status.constant';
import { ConflictResourceException, ResourceNotFoundException } from '../../common/exceptions/app.exception';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(private readonly db: DatabaseService) {}

  sanitizeUser(user: UserRecord): UserResponse {
    const { passwordHash: _passwordHash, ...sanitized } = user;
    return sanitized;
  }

  async create(createUserDto: CreateUserDto): Promise<UserResponse> {
    const existing = await this.db.findUserByEmail(createUserDto.email);
    if (existing) {
      throw new ConflictResourceException(`User with email '${createUserDto.email}' already exists`);
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(createUserDto.password, salt);

    const user = await this.db.createUser({
      email: createUserDto.email,
      passwordHash,
      name: createUserDto.name,
      roles: createUserDto.roles || [],
      status: createUserDto.status || UserStatus.ACTIVE,
    });

    this.logger.log(`Created new user with id: ${user.id}`);
    return this.sanitizeUser(user);
  }

  async findAll(query: UserQueryDto): Promise<{
    items: UserResponse[];
    total: number;
    page: number;
    limit: number;
  }> {
    const { items, total, page, limit } = await this.db.listUsers(query);
    return {
      items: items.map((u) => this.sanitizeUser(u)),
      total,
      page,
      limit,
    };
  }

  async findById(id: string): Promise<UserResponse> {
    const user = await this.db.findUserById(id);
    if (!user) {
      throw new ResourceNotFoundException('User', id);
    }
    return this.sanitizeUser(user);
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.db.findUserByEmail(email);
  }

  private async getExistingUser(id: string): Promise<UserRecord> {
    const user = await this.db.findUserById(id);
    if (!user) {
      throw new ResourceNotFoundException('User', id);
    }
    return user;
  }

  private async ensureUniqueEmail(user: UserRecord, email?: string): Promise<void> {
    if (!email || email.toLowerCase() === user.email.toLowerCase()) {
      return;
    }

    const conflict = await this.db.findUserByEmail(email);
    if (conflict && conflict.id !== user.id) {
      throw new ConflictResourceException(`User with email '${email}' already exists`);
    }
  }

  private async hashPassword(password: string): Promise<string> {
    const salt = await bcrypt.genSalt(10);
    return bcrypt.hash(password, salt);
  }

  private buildUpdatePayload(updateUserDto: UpdateUserDto, passwordHash?: string): Partial<UserRecord> {
    const payload: Partial<UserRecord> = {};

    if (updateUserDto.email) {
      payload.email = updateUserDto.email;
    }
    if (updateUserDto.name) {
      payload.name = updateUserDto.name;
    }
    if (updateUserDto.roles) {
      payload.roles = updateUserDto.roles;
    }
    if (updateUserDto.status) {
      payload.status = updateUserDto.status;
    }
    if (updateUserDto.password && passwordHash) {
      payload.passwordHash = passwordHash;
    }

    return payload;
  }

  async update(id: string, updateUserDto: UpdateUserDto): Promise<UserResponse> {
    const user = await this.getExistingUser(id);
    await this.ensureUniqueEmail(user, updateUserDto.email);

    const passwordHash = updateUserDto.password ? await this.hashPassword(updateUserDto.password) : undefined;
    const updated = await this.db.updateUser(id, this.buildUpdatePayload(updateUserDto, passwordHash));

    return this.sanitizeUser(updated!);
  }

  async remove(id: string): Promise<{ success: boolean; message: string }> {
    const existing = await this.db.findUserById(id);
    if (!existing) {
      throw new ResourceNotFoundException('User', id);
    }

    await this.db.deleteUser(id);
    return { success: true, message: `User '${id}' successfully deleted` };
  }
}
