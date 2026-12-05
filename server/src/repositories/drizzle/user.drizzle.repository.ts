import { eq, desc, isNull, and, gt, sql } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { users, passwordResetTokens } from '../../db/schema/index.js';
import {
  IUserRepository,
  CreateUserData,
  UpdateUserData,
  PasswordResetTokenRecord,
} from '../interfaces/user.repository.interface.js';
import { BadRequestError } from '../../errors/app-error.js';
import { User, UserConfig, DEFAULT_USER_CONFIG, PaginatedQuery, PaginatedResult } from '../../types/index.js';

export class UserDrizzleRepository implements IUserRepository {
  public async create(data: CreateUserData): Promise<User> {
    const config = data.config || DEFAULT_USER_CONFIG;
    const normalizedUsername = data.username.trim().toLowerCase();
    const normalizedEmail = data.email.trim().toLowerCase();

    try {
      const [created] = await db
        .insert(users)
        .values({
          username: normalizedUsername,
          email: normalizedEmail,
          passwordHash: data.passwordHash,
          name: data.name || normalizedUsername,
          role: data.role || 'user',
          config,
        })
        .returning();

      return this.mapToDomain(created);
    } catch (error: any) {
      if (error?.code === '23505') {
        throw new BadRequestError('An account with this email or username already exists');
      }
      throw error;
    }
  }

  public async findById(id: string): Promise<User | null> {
    const [user] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .limit(1);

    return user ? this.mapToDomain(user) : null;
  }

  public async findByEmail(email: string): Promise<User | null> {
    const [user] = await db
      .select()
      .from(users)
      .where(and(eq(users.email, email.toLowerCase()), isNull(users.deletedAt)))
      .limit(1);

    return user ? this.mapToDomain(user) : null;
  }

  public async findByUsername(username: string): Promise<User | null> {
    const [user] = await db
      .select()
      .from(users)
      .where(and(eq(users.username, username.toLowerCase()), isNull(users.deletedAt)))
      .limit(1);

    return user ? this.mapToDomain(user) : null;
  }

  public async findAll(pagination?: PaginatedQuery): Promise<PaginatedResult<User>> {
    const limit = Math.min(50, Math.max(1, pagination?.limit || 50));
    const conditions = [isNull(users.deletedAt)];

    if (pagination?.cursor) {
      const [cursorRow] = await db
        .select({ createdAt: users.createdAt, id: users.id })
        .from(users)
        .where(eq(users.id, pagination.cursor))
        .limit(1);
      if (cursorRow) {
        conditions.push(sql`(${users.createdAt}, ${users.id}) < (${cursorRow.createdAt}, ${cursorRow.id})`);
      }
    }

    const rows = await db
      .select()
      .from(users)
      .where(and(...conditions))
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;
    const mapped = items.map((u) => this.mapToDomain(u));

    return {
      items: mapped,
      hasMore,
      nextCursor: hasMore && mapped.length > 0 ? mapped[mapped.length - 1].id : null,
    };
  }

  public async update(id: string, data: UpdateUserData): Promise<User | null> {
    const updateValues: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (data.name !== undefined) updateValues.name = data.name;
    if (data.bio !== undefined) updateValues.bio = data.bio;
    if (data.avatarUrl !== undefined) updateValues.avatarUrl = data.avatarUrl;
    if (data.config !== undefined) updateValues.config = data.config;

    const [updated] = await db
      .update(users)
      .set(updateValues)
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .returning();

    return updated ? this.mapToDomain(updated) : null;
  }

  public async updatePassword(id: string, passwordHash: string): Promise<boolean> {
    const [updated] = await db
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .returning({ id: users.id });

    return !!updated;
  }

  public async createPasswordResetToken(
    userId: string,
    tokenHash: string,
    expiresAt: Date
  ): Promise<PasswordResetTokenRecord> {
    const [created] = await db
      .insert(passwordResetTokens)
      .values({ userId, tokenHash, expiresAt })
      .returning();

    return {
      id: created.id,
      userId: created.userId,
      tokenHash: created.tokenHash,
      expiresAt: created.expiresAt,
      usedAt: created.usedAt ?? null,
      createdAt: created.createdAt,
    };
  }

  public async findValidPasswordResetToken(tokenHash: string): Promise<PasswordResetTokenRecord | null> {
    const [row] = await db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, tokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, new Date())
        )
      )
      .limit(1);

    if (!row) return null;
    return {
      id: row.id,
      userId: row.userId,
      tokenHash: row.tokenHash,
      expiresAt: row.expiresAt,
      usedAt: row.usedAt ?? null,
      createdAt: row.createdAt,
    };
  }

  public async markPasswordResetTokenUsed(tokenId: string): Promise<void> {
    await db
      .update(passwordResetTokens)
      .set({ usedAt: new Date() })
      .where(eq(passwordResetTokens.id, tokenId));
  }

  public async deleteById(id: string): Promise<boolean> {
    // Soft delete: sets deletedAt timestamp
    const [updated] = await db
      .update(users)
      .set({ deletedAt: new Date() })
      .where(eq(users.id, id))
      .returning();

    return !!updated;
  }

  private mapToDomain(row: typeof users.$inferSelect): User {
    const rawConfig = (row.config as Record<string, any>) || {};
    const config: UserConfig = {
      privacy: {
        ...DEFAULT_USER_CONFIG.privacy,
        ...(rawConfig.privacy || {}),
      },
      appearance: {
        ...DEFAULT_USER_CONFIG.appearance,
        ...(rawConfig.appearance || {}),
      },
      notifications: {
        ...DEFAULT_USER_CONFIG.notifications,
        ...(rawConfig.notifications || {}),
      },
    };

    return {
      id: row.id,
      username: row.username,
      email: row.email,
      passwordHash: row.passwordHash,
      name: row.name || row.username,
      role: row.role as 'user' | 'admin',
      bio: row.bio,
      avatarUrl: row.avatarUrl,
      config,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
