import {
  Table,
  Column,
  Model,
  DataType,
  PrimaryKey,
  Default,
  Unique,
  AllowNull,
  ForeignKey,
  BelongsTo,
  CreatedAt,
  UpdatedAt,
  Index,
  DefaultScope,
  Scopes,
} from 'sequelize-typescript';
import type { Optional } from 'sequelize';
import { User } from './user.model';

export enum AuthTokenType {
  EMAIL_VERIFICATION = 'EMAIL_VERIFICATION',
  INVITATION = 'INVITATION',
  RESET = 'RESET',
  REFRESH = 'REFRESH',
}

export interface AuthTokenAttributes {
  id: string;
  userId: string;
  type: AuthTokenType;
  tokenHash: string;
  expiresAt: Date;
  consumedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type AuthTokenCreationAttributes = Optional<
  AuthTokenAttributes,
  'id' | 'consumedAt' | 'revokedAt' | 'createdAt' | 'updatedAt'
>;

@DefaultScope(() => ({
  attributes: { exclude: ['tokenHash'] },
}))
@Scopes(() => ({
  withTokenHash: {
    attributes: { include: ['tokenHash'] },
  },
}))
@Table({
  tableName: 'auth_tokens',
  underscored: true,
  timestamps: true,
  paranoid: false,
})
export class AuthToken extends Model<AuthTokenAttributes, AuthTokenCreationAttributes> {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @ForeignKey(() => User)
  @AllowNull(false)
  @Index({ name: 'auth_tokens_user_id_type_idx' })
  @Column({ field: 'user_id', type: DataType.UUID })
  declare userId: string;

  @AllowNull(false)
  @Index({ name: 'auth_tokens_user_id_type_idx' })
  @Column(DataType.ENUM(...Object.values(AuthTokenType)))
  declare type: AuthTokenType;

  @Unique
  @AllowNull(false)
  @Column({ field: 'token_hash', type: DataType.STRING(64) })
  declare tokenHash: string;

  @AllowNull(false)
  @Column({ field: 'expires_at', type: DataType.DATE })
  declare expiresAt: Date;

  @AllowNull(true)
  @Column({ field: 'consumed_at', type: DataType.DATE })
  declare consumedAt: Date | null;

  @AllowNull(true)
  @Column({ field: 'revoked_at', type: DataType.DATE })
  declare revokedAt: Date | null;

  @CreatedAt
  @Column({ field: 'created_at', type: DataType.DATE })
  declare createdAt: Date;

  @UpdatedAt
  @Column({ field: 'updated_at', type: DataType.DATE })
  declare updatedAt: Date;

  @BelongsTo(() => User, { foreignKey: 'userId', onDelete: 'CASCADE' })
  declare user?: User;

  override toJSON(): Record<string, any> {
    const values = { ...this.get() } as Record<string, any>;
    delete values.tokenHash;
    return values;
  }
}
