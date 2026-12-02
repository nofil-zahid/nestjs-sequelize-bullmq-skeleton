import { Injectable, OnModuleInit, Logger, Optional } from '@nestjs/common';
import { Sequelize } from 'sequelize-typescript';
import * as bcrypt from 'bcryptjs';
import { Role } from '../common/constants/role.constant';
import { UserStatus, JobStatus } from '../common/constants/status.constant';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  roles: Role[];
  status: UserStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface JobRecord {
  id: string;
  name: string;
  data: any;
  status: JobStatus;
  result?: any;
  error?: string;
  progress: number;
  attempts: number;
  maxAttempts: number;
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
}

@Injectable()
export class DatabaseService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseService.name);

  private users = new Map<string, UserRecord>();
  private usersByEmail = new Map<string, string>(); // email (lower) -> id
  private jobs = new Map<string, JobRecord>();

  constructor(@Optional() private readonly sequelize?: Sequelize) {}

  async onModuleInit() {
    if (this.sequelize) {
      try {
        await this.sequelize.authenticate();
        this.logger.log('Database connection authenticated successfully');
      } catch (error) {
        this.logger.error('Failed to authenticate database connection', error instanceof Error ? error.stack : String(error));
      }
    }

    await this.seedInitialData();
  }

  private async seedInitialData() {
    if (this.users.size > 0) return;

    this.logger.log('Seeding initial in-memory database records...');

    const adminSalt = await bcrypt.genSalt(10);
    const adminPasswordHash = await bcrypt.hash('Admin123!', adminSalt);
    const adminId = 'usr_admin_001';
    const adminUser: UserRecord = {
      id: adminId,
      email: 'admin@example.com',
      passwordHash: adminPasswordHash,
      name: 'System Administrator',
      roles: [Role.ADMIN, Role.USER],
      status: UserStatus.ACTIVE,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.users.set(adminId, adminUser);
    this.usersByEmail.set(adminUser.email.toLowerCase(), adminId);

    const userSalt = await bcrypt.genSalt(10);
    const userPasswordHash = await bcrypt.hash('User123!', userSalt);
    const regularUserId = 'usr_user_001';
    const regularUser: UserRecord = {
      id: regularUserId,
      email: 'user@example.com',
      passwordHash: userPasswordHash,
      name: 'Standard User',
      roles: [Role.USER],
      status: UserStatus.ACTIVE,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.users.set(regularUserId, regularUser);
    this.usersByEmail.set(regularUser.email.toLowerCase(), regularUserId);

    this.logger.log('Database seeded with admin@example.com and user@example.com');
  }

  // --- Health Check ---
  async checkHealth(): Promise<{
    status: 'healthy' | 'unhealthy';
    userCount: number;
    jobCount: number;
  }> {
    return {
      status: 'healthy',
      userCount: this.users.size,
      jobCount: this.jobs.size,
    };
  }

  // --- Users Operations ---
  async findUserById(id: string): Promise<UserRecord | null> {
    return this.users.get(id) || null;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    const id = this.usersByEmail.get(email.toLowerCase());
    if (!id) return null;
    return this.users.get(id) || null;
  }

  async createUser(data: Omit<UserRecord, 'id' | 'createdAt' | 'updatedAt'>): Promise<UserRecord> {
    const id = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date();
    const newUser: UserRecord = {
      ...data,
      id,
      createdAt: now,
      updatedAt: now,
    };

    this.users.set(id, newUser);
    this.usersByEmail.set(newUser.email.toLowerCase(), id);
    return newUser;
  }

  async updateUser(id: string, data: Partial<Omit<UserRecord, 'id' | 'createdAt'>>): Promise<UserRecord | null> {
    const existing = this.users.get(id);
    if (!existing) return null;

    if (data.email && data.email.toLowerCase() !== existing.email.toLowerCase()) {
      this.usersByEmail.delete(existing.email.toLowerCase());
      this.usersByEmail.set(data.email.toLowerCase(), id);
    }

    const updated: UserRecord = {
      ...existing,
      ...data,
      updatedAt: new Date(),
    };

    this.users.set(id, updated);
    return updated;
  }

  async deleteUser(id: string): Promise<boolean> {
    const existing = this.users.get(id);
    if (!existing) return false;

    this.usersByEmail.delete(existing.email.toLowerCase());
    this.users.delete(id);
    return true;
  }

  async listUsers(options?: { role?: Role; status?: UserStatus; search?: string; page?: number; limit?: number }): Promise<{
    items: UserRecord[];
    total: number;
    page: number;
    limit: number;
  }> {
    const { page, limit, role, status, search } = this.normalizeUsersListOptions(options);
    const list = this.filterUsers(Array.from(this.users.values()), { role, status, search });

    return this.paginateList(list, page, limit);
  }

  private normalizeUsersListOptions(options?: {
    role?: Role;
    status?: UserStatus;
    search?: string;
    page?: number;
    limit?: number;
  }): {
    page: number;
    limit: number;
    role?: Role;
    status?: UserStatus;
    search?: string;
  } {
    const page = Number(options?.page) > 0 ? Number(options?.page) : 1;
    const limit = Number(options?.limit) > 0 ? Number(options?.limit) : 10;

    return {
      page,
      limit,
      role: options?.role,
      status: options?.status,
      search: options?.search,
    };
  }

  private filterUsers(list: UserRecord[], filters: { role?: Role; status?: UserStatus; search?: string }): UserRecord[] {
    const { role, status, search } = filters;
    let filtered = list;

    if (role) {
      filtered = filtered.filter((u) => u.roles.includes(role));
    }
    if (status) {
      filtered = filtered.filter((u) => u.status === status);
    }
    if (search) {
      const query = search.toLowerCase();
      filtered = filtered.filter((u) => u.name.toLowerCase().includes(query) || u.email.toLowerCase().includes(query));
    }

    return filtered;
  }

  private paginateList<T>(list: T[], page: number, limit: number): { items: T[]; total: number; page: number; limit: number } {
    const total = list.length;
    const startIndex = (page - 1) * limit;
    const items = list.slice(startIndex, startIndex + limit);

    return { items, total, page, limit };
  }

  // --- Jobs Operations ---
  async findJobById(id: string): Promise<JobRecord | null> {
    return this.jobs.get(id) || null;
  }

  async createJob(data: { name: string; data: any; maxAttempts?: number }): Promise<JobRecord> {
    const id = `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date();
    const newJob: JobRecord = {
      id,
      name: data.name,
      data: data.data,
      status: JobStatus.QUEUED,
      progress: 0,
      attempts: 0,
      maxAttempts: data.maxAttempts || 3,
      createdAt: now,
      updatedAt: now,
    };

    this.jobs.set(id, newJob);
    return newJob;
  }

  async updateJob(id: string, updates: Partial<JobRecord>): Promise<JobRecord | null> {
    const existing = this.jobs.get(id);
    if (!existing) return null;

    const updated: JobRecord = {
      ...existing,
      ...updates,
      updatedAt: new Date(),
    };

    this.jobs.set(id, updated);
    return updated;
  }

  async listJobs(options?: { status?: JobStatus; page?: number; limit?: number }): Promise<{
    items: JobRecord[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = options?.page || 1;
    const limit = options?.limit || 10;
    let list = Array.from(this.jobs.values()).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    if (options?.status) {
      list = list.filter((j) => j.status === options.status);
    }

    const total = list.length;
    const startIndex = (page - 1) * limit;
    const items = list.slice(startIndex, startIndex + limit);

    return { items, total, page, limit };
  }
}
