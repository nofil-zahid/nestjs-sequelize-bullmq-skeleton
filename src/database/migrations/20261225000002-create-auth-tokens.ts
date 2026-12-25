import { DataTypes, type QueryInterface } from 'sequelize';
import { withTransaction } from '../utils/transaction';

const schema = process.env.DB_DEFAULT_SCHEMA || 'public';
const tableRef = { tableName: 'auth_tokens', schema };
const usersTableRef = { tableName: 'users', schema };

export async function up(queryInterface: QueryInterface): Promise<void> {
  await withTransaction(queryInterface, async (transaction) => {
    await queryInterface.createTable(
      tableRef,
      {
        id: {
          type: DataTypes.UUID,
          primaryKey: true,
          allowNull: false,
          defaultValue: DataTypes.UUIDV4,
        },
        user_id: {
          type: DataTypes.UUID,
          allowNull: false,
          references: {
            model: usersTableRef,
            key: 'id',
          },
          onDelete: 'CASCADE',
          onUpdate: 'CASCADE',
        },
        type: {
          type: DataTypes.ENUM('EMAIL_VERIFICATION', 'INVITATION', 'RESET', 'REFRESH'),
          allowNull: false,
        },
        token_hash: {
          type: DataTypes.STRING(64),
          allowNull: false,
        },
        expires_at: {
          type: DataTypes.DATE,
          allowNull: false,
        },
        consumed_at: {
          type: DataTypes.DATE,
          allowNull: true,
        },
        revoked_at: {
          type: DataTypes.DATE,
          allowNull: true,
        },
        created_at: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: DataTypes.NOW,
        },
        updated_at: {
          type: DataTypes.DATE,
          allowNull: false,
          defaultValue: DataTypes.NOW,
        },
      },
      { transaction },
    );

    await queryInterface.addIndex(tableRef, ['user_id', 'type'], {
      name: 'auth_tokens_user_id_type_idx',
      transaction,
    });

    await queryInterface.addIndex(tableRef, ['token_hash'], {
      name: 'auth_tokens_token_hash_unique',
      unique: true,
      transaction,
    });
  });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await withTransaction(queryInterface, async (transaction) => {
    await queryInterface.dropTable(tableRef, { transaction });
    await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${schema}"."enum_auth_tokens_type";`, {
      transaction,
    });
  });
}
