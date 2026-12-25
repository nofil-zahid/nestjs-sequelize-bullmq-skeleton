import { randomUUID } from 'crypto';
import { QueryTypes, type QueryInterface } from 'sequelize';
import { hashPassword, normalizeEmail } from '../../common/utils/password';

const schema = process.env.DB_DEFAULT_SCHEMA || 'public';
const tableRef = { tableName: 'users', schema };
const DEFAULT_DEV_EMAIL = 'admin@example.com';
const DEFAULT_DEV_PASSWORD = 'Admin123!';
const DEFAULT_FULL_NAME = 'System Administrator';

function resolveAdminCredentials(): { email: string; password: string; fullName: string } {
  const isProduction = process.env.NODE_ENV === 'production';
  const rawEmail = process.env.ADMIN_EMAIL?.trim() || '';
  const rawPassword = process.env.ADMIN_PASSWORD || '';
  const fullName = process.env.ADMIN_FULL_NAME?.trim() || DEFAULT_FULL_NAME;

  if (isProduction) {
    if (!rawEmail || !rawPassword) {
      throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD are required to seed the admin user in production.');
    }
    if (rawPassword.length < 12) {
      throw new Error('ADMIN_PASSWORD must be at least 12 characters in production.');
    }
    if (rawPassword === DEFAULT_DEV_PASSWORD) {
      throw new Error('Refusing to seed production admin with the default local password.');
    }
    return { email: normalizeEmail(rawEmail), password: rawPassword, fullName };
  }

  return {
    email: normalizeEmail(rawEmail || DEFAULT_DEV_EMAIL),
    password: rawPassword || DEFAULT_DEV_PASSWORD,
    fullName,
  };
}

export async function up(queryInterface: QueryInterface): Promise<void> {
  const existingAdmins = await queryInterface.sequelize.query<{ id: string }>(
    `SELECT id FROM "${schema}"."users" WHERE role = 'admin' LIMIT 1`,
    { type: QueryTypes.SELECT },
  );

  if (existingAdmins.length > 0) {
    return;
  }

  const { email, password, fullName } = resolveAdminCredentials();

  const existingByEmail = await queryInterface.sequelize.query<{ id: string }>(
    `SELECT id FROM "${schema}"."users" WHERE email = :email LIMIT 1`,
    { replacements: { email }, type: QueryTypes.SELECT },
  );

  if (existingByEmail.length > 0) {
    return;
  }

  const passwordHash = await hashPassword(password);
  const now = new Date();

  await queryInterface.bulkInsert(tableRef, [
    {
      id: randomUUID(),
      email,
      full_name: fullName,
      password_hash: passwordHash,
      role: 'admin',
      is_email_verified: true,
      is_blocked: false,
      invitation_accepted: true,
      created_at: now,
      updated_at: now,
    },
  ]);
}

export async function down(queryInterface: QueryInterface): Promise<void> {
  const email = normalizeEmail(process.env.ADMIN_EMAIL?.trim() || DEFAULT_DEV_EMAIL);
  await queryInterface.bulkDelete(tableRef, { email });
}
