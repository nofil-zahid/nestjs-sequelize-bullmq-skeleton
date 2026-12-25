import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, type Transaction } from 'sequelize';
import { AuthToken, AuthTokenType } from '../../database/models/auth-token.model';
import { User } from '../../database/models/user.model';

export interface CreateAuthTokenInput {
  id?: string;
  userId: string;
  type: AuthTokenType;
  tokenHash: string;
  expiresAt: Date;
}

@Injectable()
export class AuthRepository {
  constructor(
    @InjectModel(AuthToken) private readonly authTokenModel: typeof AuthToken,
    @InjectModel(User) private readonly userModel: typeof User,
  ) {}

  async createToken(input: CreateAuthTokenInput, transaction?: Transaction): Promise<AuthToken> {
    return this.authTokenModel.create(
      {
        ...(input.id ? { id: input.id } : {}),
        userId: input.userId,
        type: input.type,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      },
      { transaction },
    );
  }

  async findTokenByIdAndHash(
    id: string,
    tokenHash: string,
    type: AuthTokenType,
    transaction?: Transaction,
  ): Promise<AuthToken | null> {
    return this.authTokenModel.scope('withTokenHash').findOne({
      where: {
        id,
        tokenHash,
        type,
      },
      transaction,
    });
  }

  async findActiveTokenByHash(tokenHash: string, type: AuthTokenType, transaction?: Transaction): Promise<AuthToken | null> {
    return this.authTokenModel.scope('withTokenHash').findOne({
      where: {
        tokenHash,
        type,
        consumedAt: null,
        revokedAt: null,
        expiresAt: { [Op.gt]: new Date() },
      },
      transaction,
    });
  }

  async consumeToken(id: string, transaction?: Transaction): Promise<void> {
    await this.authTokenModel.update(
      { consumedAt: new Date() },
      {
        where: {
          id,
          consumedAt: null,
          revokedAt: null,
        },
        transaction,
      },
    );
  }

  async revokeActiveTokensByUserAndType(
    userId: string,
    type: AuthTokenType,
    excludeTokenId?: string,
    transaction?: Transaction,
  ): Promise<void> {
    await this.authTokenModel.update(
      { revokedAt: new Date() },
      {
        where: {
          userId,
          type,
          consumedAt: null,
          revokedAt: null,
          ...(excludeTokenId ? { id: { [Op.ne]: excludeTokenId } } : {}),
        },
        transaction,
      },
    );
  }

  async revokeAllRefreshTokensForUser(userId: string, transaction?: Transaction): Promise<void> {
    await this.revokeActiveTokensByUserAndType(userId, AuthTokenType.REFRESH, undefined, transaction);
  }

  async revokeTokenByHash(tokenHash: string, type: AuthTokenType, transaction?: Transaction): Promise<void> {
    await this.authTokenModel.update(
      { revokedAt: new Date() },
      {
        where: {
          tokenHash,
          type,
          revokedAt: null,
        },
        transaction,
      },
    );
  }

  async findUserById(id: string, includePassword = false, transaction?: Transaction): Promise<User | null> {
    const model = includePassword ? this.userModel.scope('withPassword') : this.userModel;
    return model.findByPk(id, { transaction });
  }
}
