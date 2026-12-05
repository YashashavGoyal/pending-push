import crypto from 'node:crypto';
import { eq, sql, desc, and, isNull, inArray, or } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { tags, postTags, posts } from '../../db/schema/index.js';
import { ITagRepository } from '../interfaces/tag.repository.interface.js';
import { TagItem, PaginatedQuery, PaginatedResult } from '../../types/index.js';

export class TagDrizzleRepository implements ITagRepository {
  public async findAll(pagination?: PaginatedQuery): Promise<PaginatedResult<TagItem>> {
    const limit = Math.min(50, Math.max(1, pagination?.limit || 30));

    let havingClause: ReturnType<typeof sql> | undefined;
    if (pagination?.cursor) {
      const [cursorTag] = await db
        .select({
          id: tags.id,
          name: tags.name,
          postsCount: sql<number>`COUNT(${posts.id})::int`,
        })
        .from(tags)
        .leftJoin(postTags, eq(tags.id, postTags.tagId))
        .leftJoin(posts, and(eq(postTags.postId, posts.id), eq(posts.status, 'published'), isNull(posts.deletedAt)))
        .where(eq(tags.id, pagination.cursor))
        .groupBy(tags.id)
        .limit(1);

      if (cursorTag) {
        havingClause = sql`(COUNT(${posts.id}) < ${cursorTag.postsCount}) OR (COUNT(${posts.id}) = ${cursorTag.postsCount} AND ${tags.name} > ${cursorTag.name}) OR (COUNT(${posts.id}) = ${cursorTag.postsCount} AND ${tags.name} = ${cursorTag.name} AND ${tags.id} > ${cursorTag.id})`;
      }
    }

    const baseQuery = db
      .select({
        id: tags.id,
        name: tags.name,
        slug: tags.slug,
        postsCount: sql<number>`COUNT(${posts.id})::int`,
        createdAt: tags.createdAt,
      })
      .from(tags)
      .leftJoin(postTags, eq(tags.id, postTags.tagId))
      .leftJoin(posts, and(eq(postTags.postId, posts.id), eq(posts.status, 'published'), isNull(posts.deletedAt)))
      .groupBy(tags.id);

    const rows = havingClause
      ? await baseQuery.having(havingClause).orderBy(desc(sql`COUNT(${posts.id})`), tags.name, tags.id).limit(limit + 1)
      : await baseQuery.orderBy(desc(sql`COUNT(${posts.id})`), tags.name, tags.id).limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    return {
      items: items.map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        postsCount: Number(r.postsCount || 0),
        createdAt: r.createdAt,
      })),
      hasMore,
      nextCursor: hasMore && items.length > 0 ? items[items.length - 1].id : null,
    };
  }

  public async findBySlug(slug: string): Promise<TagItem | null> {
    const [row] = await db
      .select({
        id: tags.id,
        name: tags.name,
        slug: tags.slug,
        postsCount: sql<number>`COUNT(${posts.id})::int`,
        createdAt: tags.createdAt,
      })
      .from(tags)
      .leftJoin(postTags, eq(tags.id, postTags.tagId))
      .leftJoin(posts, and(eq(postTags.postId, posts.id), eq(posts.status, 'published'), isNull(posts.deletedAt)))
      .where(eq(tags.slug, slug.toLowerCase()))
      .groupBy(tags.id)
      .limit(1);

    if (!row) return null;

    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      postsCount: Number(row.postsCount || 0),
      createdAt: row.createdAt,
    };
  }

  private async upsertTag(executor: typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0], name: string): Promise<string | null> {
    const baseSlug = name
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const candidateSlug = baseSlug || name.toLowerCase();

    const [existing] = await executor
      .select({ id: tags.id, name: tags.name })
      .from(tags)
      .where(or(eq(tags.name, name), eq(tags.slug, candidateSlug)))
      .limit(1);

    if (existing && existing.name.toLowerCase() === name.toLowerCase()) {
      return existing.id;
    }

    const finalSlug = existing
      ? `${candidateSlug}-${crypto.createHash('sha1').update(name).digest('hex').slice(0, 4)}`
      : candidateSlug;

    const [inserted] = await executor
      .insert(tags)
      .values({ name, slug: finalSlug })
      .onConflictDoNothing()
      .returning({ id: tags.id });

    if (inserted) return inserted.id;

    const [resolved] = await executor
      .select({ id: tags.id })
      .from(tags)
      .where(or(eq(tags.name, name), eq(tags.slug, finalSlug)))
      .limit(1);

    return resolved?.id || null;
  }

  public async findOrCreateMany(tagNames: string[]): Promise<string[]> {
    if (tagNames.length === 0) return [];

    const cleaned = Array.from(
      new Set(tagNames.map((t) => t.trim()).filter((t) => t.length > 0))
    );

    const tagIds: string[] = [];
    for (const name of cleaned) {
      const id = await this.upsertTag(db, name);
      if (id) tagIds.push(id);
    }

    return tagIds;
  }

  public async syncPostTags(postId: string, tagNames: string[]): Promise<string[]> {
    const cleaned = Array.from(
      new Set(tagNames.map((t) => t.trim()).filter((t) => t.length > 0))
    );

    return db.transaction(async (tx) => {
      await tx.delete(postTags).where(eq(postTags.postId, postId));

      if (cleaned.length === 0) {
        return [];
      }

      const tagIds: string[] = [];
      for (const name of cleaned) {
        const id = await this.upsertTag(tx, name);
        if (id) tagIds.push(id);
      }

      if (tagIds.length > 0) {
        await tx
          .insert(postTags)
          .values(tagIds.map((tagId) => ({ postId, tagId })))
          .onConflictDoNothing();
      }

      return cleaned;
    });
  }

  public async getTagsForPost(postId: string): Promise<string[]> {
    const rows = await db
      .select({ name: tags.name })
      .from(tags)
      .innerJoin(postTags, eq(tags.id, postTags.tagId))
      .where(eq(postTags.postId, postId))
      .orderBy(tags.name);

    return rows.map((r) => r.name);
  }

  public async getTagsForPosts(postIds: string[]): Promise<Map<string, string[]>> {
    const tagMap = new Map<string, string[]>();
    if (postIds.length === 0) return tagMap;

    const rows = await db
      .select({ postId: postTags.postId, name: tags.name })
      .from(postTags)
      .innerJoin(tags, eq(tags.id, postTags.tagId))
      .where(inArray(postTags.postId, postIds))
      .orderBy(tags.name);

    for (const r of rows) {
      const list = tagMap.get(r.postId) || [];
      list.push(r.name);
      tagMap.set(r.postId, list);
    }
    return tagMap;
  }
}
