import { DataTypes, type QueryInterface } from 'sequelize';
import { withTransaction } from '../utils/transaction';

const schema = process.env.DB_DEFAULT_SCHEMA || 'public';
const tableRef = { tableName: 'users', schema };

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
        email: {
          type: DataTypes.STRING(255),
          allowNull: false,
        },
        full_name: {
          type: DataTypes.STRING(255),
          allowNull: false,
        },
        password_hash: {
          type: DataTypes.STRING(255),
          allowNull: true,
        },
        role: {
          type: DataTypes.ENUM('user', 'admin', 'manager'),
          allowNull: false,
          defaultValue: 'user',
        },
        is_email_verified: {
          type: DataTypes.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        },
        is_blocked: {
          type: DataTypes.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        },
        invitation_accepted: {
          type: DataTypes.BOOLEAN,
          allowNull: false,
          defaultValue: true,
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

    await queryInterface.addIndex(tableRef, ['email'], {
      name: 'users_email_unique',
      unique: true,
      transaction,
    });
  });
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await withTransaction(queryInterface, async (transaction) => {
    await queryInterface.dropTable(tableRef, { transaction });
    await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${schema}"."enum_users_role";`, {
      transaction,
    });
  });
}
