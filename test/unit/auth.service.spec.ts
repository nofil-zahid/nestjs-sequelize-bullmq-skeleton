import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../../src/modules/auth/auth.service';
import { UsersService } from '../../src/modules/users/users.service';
import { DatabaseService } from '../../src/database/database.service';
import { Role } from '../../src/common/constants/role.constant';

describe('AuthService (Unit)', () => {
  let authService: AuthService;
  let dbService: DatabaseService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        UsersService,
        DatabaseService,
        {
          provide: JwtService,
          useValue: {
            signAsync: jest.fn().mockResolvedValue('mock_jwt_token'),
            verifyAsync: jest.fn().mockResolvedValue({
              id: 'usr_admin_001',
              email: 'admin@example.com',
              roles: [Role.ADMIN],
            }),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockImplementation((key: string) => {
              if (key === 'jwtSecret') return 'test_secret';
              if (key === 'jwtExpiresIn') return '1d';
              return null;
            }),
          },
        },
      ],
    }).compile();

    authService = module.get<AuthService>(AuthService);
    dbService = module.get<DatabaseService>(DatabaseService);
    await dbService.onModuleInit();
  });

  it('should be defined', () => {
    expect(authService).toBeDefined();
  });

  describe('login', () => {
    it('should login successfully with valid admin credentials', async () => {
      const result = await authService.login({
        email: 'admin@example.com',
        password: 'Admin123!',
      });

      expect(result).toHaveProperty('user');
      expect(result.user.email).toBe('admin@example.com');
      expect(result.tokens).toHaveProperty('accessToken');
    });

    it('should throw UnauthorizedAppException with wrong password', async () => {
      await expect(
        authService.login({
          email: 'admin@example.com',
          password: 'WrongPassword!',
        }),
      ).rejects.toThrow();
    });
  });

  describe('register', () => {
    it('should register a new user successfully', async () => {
      const uniqueEmail = `test_${Date.now()}@example.com`;
      const result = await authService.register({
        name: 'John Doe',
        email: uniqueEmail,
        password: 'Password123!',
      });

      expect(result.user.email).toBe(uniqueEmail);
      expect(result.user.roles).toContain(Role.USER);
    });
  });
});
