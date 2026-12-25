import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, type Transaction, type WhereOptions } from 'sequelize';
import { User, type UserAttributes } from '../../database/models/user.model';
import { Role } from '../../common/constants/role.constant';
import { hashPassword, normalizeEmail } from '../../common/utils/password';
import { ConflictResourceException, ResourceNotFoundException } from '../../common/exceptions/app.exception';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserQueryDto } from './dto/user-query.dto';
import { UserResponse } from './types/user.interface';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(@InjectModel(User) private readonly userModel: typeof User) {}

  sanitizeUser(user: User | UserAttributes): UserResponse {
    const raw = typeof (user as User).get === 'function' ? (user as User).get({ plain: true }) : user;

    return {
      id: raw.id,
      email: raw.email,
      fullName: raw.fullName,
      role: raw.role,
      roles: [raw.role],
      isEmailVerified: raw.isEmailVerified,
      isBlocked: raw.isBlocked,
      invitationAccepted: raw.invitationAccepted,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    };
  }

  async create(createUserDto: CreateUserDto, transaction?: Transaction): Promise<UserResponse> {
    const email = normalizeEmail(createUserDto.email);
    const existing = await this.userModel.findOne({ where: { email }, transaction });
    if (existing) {
      throw new ConflictResourceException(`User with email '${email}' already exists`);
    }

    const passwordHash = await hashPassword(createUserDto.password);
    const user = await this.userModel.create(
      {
        email,
        fullName: createUserDto.fullName.trim(),
        passwordHash,
        role: createUserDto.role || Role.USER,
        isEmailVerified: createUserDto.isEmailVerified ?? false,
        isBlocked: createUserDto.isBlocked ?? false,
        invitationAccepted: true,
      },
      { transaction },
    );

    this.logger.log(`Created new user with id: ${user.id}`);
    return this.sanitizeUser(user);
  }

  async createUserRecord(
    data: {
      email: string;
      fullName: string;
      passwordHash: string | null;
      role: Role;
      isEmailVerified: boolean;
      isBlocked: boolean;
      invitationAccepted: boolean;
    },
    transaction?: Transaction,
  ): Promise<User> {
    return this.userModel.create(
      {
        email: normalizeEmail(data.email),
        fullName: data.fullName.trim(),
        passwordHash: data.passwordHash,
        role: data.role,
        isEmailVerified: data.isEmailVerified,
        isBlocked: data.isBlocked,
        invitationAccepted: data.invitationAccepted,
      },
      { transaction },
    );
  }

  async findAll(query: UserQueryDto): Promise<{
    items: UserResponse[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = Number(query.page) > 0 ? Number(query.page) : 1;
    const limit = Number(query.limit) > 0 ? Math.min(Number(query.limit), 100) : 10;
    const offset = (page - 1) * limit;

    const where: WhereOptions<UserAttributes> = {};
    if (query.role) {
      where.role = query.role;
    }
    if (typeof query.isBlocked === 'boolean') {
      where.isBlocked = query.isBlocked;
    }
    if (query.search && query.search.trim().length > 0) {
      const pattern = `%${query.search.trim()}%`;
      Object.assign(where, {
        [Op.or]: [{ fullName: { [Op.iLike]: pattern } }, { email: { [Op.iLike]: pattern } }],
      });
    }

    const { rows, count } = await this.userModel.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit,
      offset,
    });

    return {
      items: rows.map((u) => this.sanitizeUser(u)),
      total: count,
      page,
      limit,
    };
  }

  async findById(id: string): Promise<UserResponse> {
    const user = await this.userModel.findByPk(id);
    if (!user) {
      throw new ResourceNotFoundException('User', id);
    }
    return this.sanitizeUser(user);
  }

  async findEntityById(id: string, includePassword = false, transaction?: Transaction): Promise<User | null> {
    const model = includePassword ? this.userModel.scope('withPassword') : this.userModel;
    return model.findByPk(id, { transaction });
  }

  async findByEmail(email: string, includePassword = false, transaction?: Transaction): Promise<User | null> {
    const normalized = normalizeEmail(email);
    const model = includePassword ? this.userModel.scope('withPassword') : this.userModel;
    return model.findOne({ where: { email: normalized }, transaction });
  }

  async updateFullName(id: string, fullName: string, transaction?: Transaction): Promise<UserResponse> {
    const user = await this.userModel.findByPk(id, { transaction });
    if (!user) {
      throw new ResourceNotFoundException('User', id);
    }

    user.fullName = fullName.trim();
    await user.save({ transaction });
    return this.sanitizeUser(user);
  }

  async update(id: string, updateUserDto: UpdateUserDto): Promise<UserResponse> {
    const user = await this.userModel.findByPk(id);
    if (!user) {
      throw new ResourceNotFoundException('User', id);
    }

    if (updateUserDto.email) {
      const normalized = normalizeEmail(updateUserDto.email);
      if (normalized !== user.email) {
        const conflict = await this.userModel.findOne({ where: { email: normalized } });
        if (conflict && conflict.id !== user.id) {
          throw new ConflictResourceException(`User with email '${normalized}' already exists`);
        }
        user.email = normalized;
      }
    }

    if (updateUserDto.fullName !== undefined) {
      user.fullName = updateUserDto.fullName.trim();
    }
    if (updateUserDto.role !== undefined) {
      user.role = updateUserDto.role;
    }
    if (updateUserDto.isEmailVerified !== undefined) {
      user.isEmailVerified = updateUserDto.isEmailVerified;
    }
    if (updateUserDto.isBlocked !== undefined) {
      user.isBlocked = updateUserDto.isBlocked;
    }
    if (updateUserDto.password) {
      user.passwordHash = await hashPassword(updateUserDto.password);
    }

    await user.save();
    return this.sanitizeUser(user);
  }

  async remove(id: string): Promise<{ success: boolean; message: string }> {
    const user = await this.userModel.findByPk(id);
    if (!user) {
      throw new ResourceNotFoundException('User', id);
    }

    await user.destroy();
    return { success: true, message: `User '${id}' successfully deleted` };
  }
}
