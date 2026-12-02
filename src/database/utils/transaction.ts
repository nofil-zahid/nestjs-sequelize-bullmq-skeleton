import type { QueryInterface, Transaction } from 'sequelize';

export async function withTransaction<T>(
  { sequelize }: QueryInterface,
  callback: (transaction: Transaction) => Promise<T>,
): Promise<T> {
  return sequelize.transaction(async (transaction) => callback(transaction));
}
