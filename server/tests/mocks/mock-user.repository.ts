import { randomUUID } from 'node:crypto';
import {
  IUserRepository,
  CreateUserData,
  UpdateUserData,
  PasswordResetTokenRecord,
} from '../../src/repositories/interfaces/user.repository.interface.js';
import { User, DEFAULT_USER_CONFIG, PaginatedQuery, PaginatedResult } from '../../src/types/index.js';

export class MockUserRepository implements IUserRepository {
  public users: Map<string, User> = new Map();
  public resetTokens: Map<string, PasswordResetTokenRecord> = new Map();

  public async create(data: CreateUserData): Promise<User> {
    const id = randomUUID();
    const now = new Date();
    const normalizedUsername = data.username.trim().toLowerCase();
    const normalizedEmail = data.email.trim().toLowerCase();

    const user: User = {
      id,
      username: normalizedUsername,
      email: normalizedEmail,
      name: data.name || data.username,
      passwordHash: data.passwordHash,
      role: data.role || 'user',
      config: data.config || DEFAULT_USER_CONFIG,
      createdAt: now,
      updatedAt: now,
    };

    this.users.set(id, user);
    return user;
  }

  public async findById(id: string): Promise<User | null> {
    return this.users.get(id) || null;
  }

  public async findByEmail(email: string): Promise<User | null> {
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === email.toLowerCase()) {
        return u;
      }
    }
    return null;
  }

  public async findByUsername(username: string): Promise<User | null> {
    for (const u of this.users.values()) {
      if (u.username.toLowerCase() === username.toLowerCase()) {
        return u;
      }
    }
    return null;
  }

  public async findAll(pagination?: PaginatedQuery): Promise<PaginatedResult<User>> {
    const items = Array.from(this.users.values());
    return {
      items,
      hasMore: false,
      nextCursor: null,
    };
  }

  public async update(id: string, data: UpdateUserData): Promise<User | null> {
    const user = this.users.get(id);
    if (!user) return null;

    const updated: User = {
      ...user,
      ...data,
      config: data.config || user.config,
      updatedAt: new Date(),
    };

    this.users.set(id, updated);
    return updated;
  }

  public async updatePassword(id: string, passwordHash: string): Promise<boolean> {
    const user = this.users.get(id);
    if (!user) return false;
    this.users.set(id, { ...user, passwordHash, updatedAt: new Date() });
    return true;
  }

  public async createPasswordResetToken(
    userId: string,
    tokenHash: string,
    expiresAt: Date
  ): Promise<PasswordResetTokenRecord> {
    const record: PasswordResetTokenRecord = {
      id: randomUUID(),
      userId,
      tokenHash,
      expiresAt,
      usedAt: null,
      createdAt: new Date(),
    };
    this.resetTokens.set(record.id, record);
    return record;
  }

  public async findValidPasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null> {
    const now = Date.now();
    for (const record of this.resetTokens.values()) {
      if (record.tokenHash === tokenHash && !record.usedAt && record.expiresAt.getTime() > now) {
        return record;
      }
    }
    return null;
  }

  public async markPasswordResetTokenUsed(tokenId: string): Promise<void> {
    const record = this.resetTokens.get(tokenId);
    if (record) {
      this.resetTokens.set(tokenId, { ...record, usedAt: new Date() });
    }
  }

  public async deleteById(id: string): Promise<boolean> {
    return this.users.delete(id);
  }
}
