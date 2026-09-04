import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from '../../src/modules/users/users.service';
import { DatabaseService } from '../../src/database/database.service';
import { Role } from '../../src/common/constants/role.constant';

describe('UsersService (Unit)', () => {
  let usersService: UsersService;
  let dbService: DatabaseService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [UsersService, DatabaseService],
    }).compile();

    usersService = module.get<UsersService>(UsersService);
    dbService = module.get<DatabaseService>(DatabaseService);
    await dbService.onModuleInit();
  });

  it('should be defined', () => {
    expect(usersService).toBeDefined();
  });

  describe('findAll', () => {
    it('should return list of seeded users', async () => {
      const result = await usersService.findAll({});
      expect(result.items.length).toBeGreaterThanOrEqual(2);
      expect(result.total).toBeGreaterThanOrEqual(2);
    });
  });

  describe('findById', () => {
    it('should return user by ID without passwordHash', async () => {
      const user = await usersService.findById('usr_admin_001');
      expect(user.id).toBe('usr_admin_001');
      expect(user.email).toBe('admin@example.com');
      expect((user as any).passwordHash).toBeUndefined();
    });
  });

  describe('create and update', () => {
    it('should create and update a user', async () => {
      const uniqueEmail = `user_${Date.now()}@example.com`;
      const created = await usersService.create({
        name: 'Jane Doe',
        email: uniqueEmail,
        password: 'Password123!',
        roles: [Role.USER],
      });

      expect(created.id).toBeDefined();
      expect(created.name).toBe('Jane Doe');

      const updated = await usersService.update(created.id, {
        name: 'Jane Smith',
      });
      expect(updated.name).toBe('Jane Smith');
    });
  });
});
