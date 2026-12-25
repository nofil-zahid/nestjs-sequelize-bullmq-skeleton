import { randomUUID } from 'crypto';
import { QueryTypes, type QueryInterface } from 'sequelize';
import { hashPassword, normalizeEmail } from '../../common/utils/password';

const schema = process.env.DB_DEFAULT_SCHEMA || 'public';
const tableRef = { tableName: 'users', schema };
const DEMO_EMAIL = 'user@example.com';
const DEMO_PASSWORD = 'User123!';

export async function up(queryInterface: QueryInterface): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    return;
  }

  const email = normalizeEmail(DEMO_EMAIL);
  const existing = await queryInterface.sequelize.query<{ id: string }>(
    `SELECT id FROM "${schema}"."users" WHERE email = :email LIMIT 1`,
    { replacements: { email }, type: QueryTypes.SELECT },
  );

  if (existing.length > 0) {
    return;
  }

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const now = new Date();

  await queryInterface.bulkInsert(tableRef, [
    {
      id: randomUUID(),
      email,
      full_name: 'Standard User',
      password_hash: passwordHash,
      role: 'user',
      is_email_verified: true,
      is_blocked: false,
      invitation_accepted: true,
      created_at: now,
      updated_at: now,
    },
  ]);
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  await queryInterface.bulkDelete(tableRef, { email: normalizeEmail(DEMO_EMAIL) });
}
