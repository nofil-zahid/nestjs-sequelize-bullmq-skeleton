import {
  Table,
  Column,
  Model,
  DataType,
  PrimaryKey,
  Default,
  Unique,
  AllowNull,
  HasMany,
  CreatedAt,
  UpdatedAt,
  DefaultScope,
  Scopes,
} from 'sequelize-typescript';
import type { Optional } from 'sequelize';
import { Role } from '../../common/constants/role.constant';
import { AuthToken } from './auth-token.model';

export interface UserAttributes {
  id: string;
  email: string;
  fullName: string;
  passwordHash: string | null;
  role: Role;
  isEmailVerified: boolean;
  isBlocked: boolean;
  invitationAccepted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type UserCreationAttributes = Optional<
  UserAttributes,
  'id' | 'passwordHash' | 'role' | 'isEmailVerified' | 'isBlocked' | 'invitationAccepted' | 'createdAt' | 'updatedAt'
>;

@DefaultScope(() => ({
  attributes: { exclude: ['passwordHash'] },
}))
@Scopes(() => ({
  withPassword: {
    attributes: { include: ['passwordHash'] },
  },
}))
@Table({
  tableName: 'users',
  underscored: true,
  timestamps: true,
  paranoid: false,
})
export class User extends Model<UserAttributes, UserCreationAttributes> {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @Unique
  @AllowNull(false)
  @Column(DataType.STRING(255))
  declare email: string;

  @AllowNull(false)
  @Column({ field: 'full_name', type: DataType.STRING(255) })
  declare fullName: string;

  @AllowNull(true)
  @Column({ field: 'password_hash', type: DataType.STRING(255) })
  declare passwordHash: string | null;

  @AllowNull(false)
  @Default(Role.USER)
  @Column(DataType.ENUM(...Object.values(Role)))
  declare role: Role;

  @AllowNull(false)
  @Default(false)
  @Column({ field: 'is_email_verified', type: DataType.BOOLEAN })
  declare isEmailVerified: boolean;

  @AllowNull(false)
  @Default(false)
  @Column({ field: 'is_blocked', type: DataType.BOOLEAN })
  declare isBlocked: boolean;

  @AllowNull(false)
  @Default(true)
  @Column({ field: 'invitation_accepted', type: DataType.BOOLEAN })
  declare invitationAccepted: boolean;

  @CreatedAt
  @Column({ field: 'created_at', type: DataType.DATE })
  declare createdAt: Date;

  @UpdatedAt
  @Column({ field: 'updated_at', type: DataType.DATE })
  declare updatedAt: Date;

  @HasMany(() => AuthToken, { foreignKey: 'userId', onDelete: 'CASCADE' })
  declare authTokens?: AuthToken[];

  override toJSON(): Record<string, any> {
    const values = { ...this.get() } as Record<string, any>;
    delete values.passwordHash;
    return values;
  }
}
