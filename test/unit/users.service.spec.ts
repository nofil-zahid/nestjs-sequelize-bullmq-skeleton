import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/sequelize';
import { UsersService } from '../../src/modules/users/users.service';
import { User } from '../../src/database/models/user.model';
import { Role } from '../../src/common/constants/role.constant';
import { ConflictResourceException, ResourceNotFoundException } from '../../src/common/exceptions/app.exception';

function createMockUserInstance(data: Record<string, any>) {
  const instance: any = {
    ...data,
    get: jest.fn().mockImplementation(() => ({ ...instance })),
    save: jest.fn().mockImplementation(async () => instance),
    destroy: jest.fn().mockResolvedValue(undefined),
  };
  return instance;
}

describe('UsersService (Unit)', () => {
  let usersService: UsersService;
  let userModelMock: any;

  beforeEach(async () => {
    userModelMock = {
      findOne: jest.fn(),
      findByPk: jest.fn(),
      findAndCountAll: jest.fn(),
      create: jest.fn(),
      scope: jest.fn().mockReturnThis(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getModelToken(User),
          useValue: userModelMock,
        },
      ],
    }).compile();

    usersService = module.get<UsersService>(UsersService);
  });

  it('should be defined', () => {
    expect(usersService).toBeDefined();
  });

  describe('findAll', () => {
    it('should return sanitized paginated users without passwordHash', async () => {
      const now = new Date();
      userModelMock.findAndCountAll.mockResolvedValue({
        count: 1,
        rows: [
          createMockUserInstance({
            id: '11111111-1111-1111-1111-111111111111',
            email: 'admin@example.com',
            fullName: 'System Administrator',
            passwordHash: 'secret-hash',
            role: Role.ADMIN,
            isEmailVerified: true,
            isBlocked: false,
            invitationAccepted: true,
            createdAt: now,
            updatedAt: now,
          }),
        ],
      });

      const result = await usersService.findAll({ page: 1, limit: 10 });
      expect(result.total).toBe(1);
      expect(result.items[0].email).toBe('admin@example.com');
      expect((result.items[0] as any).passwordHash).toBeUndefined();
      expect(result.items[0].roles).toEqual([Role.ADMIN]);
    });
  });

  describe('findById', () => {
    it('should return user by ID without passwordHash', async () => {
      const now = new Date();
      userModelMock.findByPk.mockResolvedValue(
        createMockUserInstance({
          id: '11111111-1111-1111-1111-111111111111',
          email: 'admin@example.com',
          fullName: 'System Administrator',
          passwordHash: 'secret-hash',
          role: Role.ADMIN,
          isEmailVerified: true,
          isBlocked: false,
          invitationAccepted: true,
          createdAt: now,
          updatedAt: now,
        }),
      );

      const user = await usersService.findById('11111111-1111-1111-1111-111111111111');
      expect(user.id).toBe('11111111-1111-1111-1111-111111111111');
      expect((user as any).passwordHash).toBeUndefined();
    });

    it('should throw ResourceNotFoundException when user does not exist', async () => {
      userModelMock.findByPk.mockResolvedValue(null);
      await expect(usersService.findById('missing-id')).rejects.toThrow(ResourceNotFoundException);
    });
  });

  describe('create and update', () => {
    it('should create user with normalized email and hashed password', async () => {
      const now = new Date();
      userModelMock.findOne.mockResolvedValue(null);
      userModelMock.create.mockImplementation(async (data: any) =>
        createMockUserInstance({
          id: '22222222-2222-2222-2222-222222222222',
          ...data,
          createdAt: now,
          updatedAt: now,
        }),
      );

      const created = await usersService.create({
        fullName: 'Jane Doe',
        email: '  Jane@Example.COM ',
        password: 'Password123!',
        role: Role.USER,
      });

      expect(created.email).toBe('jane@example.com');
      expect((created as any).passwordHash).toBeUndefined();
      expect(userModelMock.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'jane@example.com',
          fullName: 'Jane Doe',
          role: Role.USER,
        }),
        expect.any(Object),
      );
    });

    it('should throw ConflictResourceException on duplicate email', async () => {
      userModelMock.findOne.mockResolvedValue({ id: 'existing' });
      await expect(
        usersService.create({
          fullName: 'Jane Doe',
          email: 'jane@example.com',
          password: 'Password123!',
        }),
      ).rejects.toThrow(ConflictResourceException);
    });

    it('should update full name only via updateFullName', async () => {
      const now = new Date();
      const instance = createMockUserInstance({
        id: '22222222-2222-2222-2222-222222222222',
        email: 'jane@example.com',
        fullName: 'Jane Doe',
        role: Role.USER,
        isEmailVerified: true,
        isBlocked: false,
        invitationAccepted: true,
        createdAt: now,
        updatedAt: now,
      });
      userModelMock.findByPk.mockResolvedValue(instance);

      const updated = await usersService.updateFullName(instance.id, '  Jane Smith  ');
      expect(updated.fullName).toBe('Jane Smith');
      expect(instance.save).toHaveBeenCalled();
    });
  });
});
