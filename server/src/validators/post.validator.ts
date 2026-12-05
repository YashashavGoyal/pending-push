import { z } from 'zod';

export const safeHttpUrlSchema = z
  .string()
  .trim()
  .url({ message: 'Invalid URL format' })
  .refine(
    (val) => {
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'URL must use http or https protocol' }
  );

export const postFormatEnumSchema = z.enum(['article', 'dev_log', 'tutorial', 'confession']);
export const postStatusEnumSchema = z.enum(['draft', 'published', 'archived']);

export const createPostSchema = z.object({
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(3, { message: 'Title must be at least 3 characters' })
    .max(200, { message: 'Title cannot exceed 200 characters' }),
  content: z
    .string({ required_error: 'Content is required' })
    .min(10, { message: 'Content must be at least 10 characters' }),
  summary: z.string().max(500).optional(),
  coverImage: safeHttpUrlSchema.optional().or(z.literal('')),
  format: postFormatEnumSchema.optional().default('article'),
  isAnonymous: z.boolean().optional().default(false),
  published: z.boolean().optional().default(true),
  status: postStatusEnumSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(10).optional(),
  config: z.record(z.unknown()).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const updatePostSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  content: z.string().min(10).optional(),
  summary: z.string().max(500).optional(),
  coverImage: safeHttpUrlSchema.optional().or(z.literal('')),
  format: postFormatEnumSchema.optional(),
  isAnonymous: z.boolean().optional(),
  published: z.boolean().optional(),
  status: postStatusEnumSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(10).optional(),
  config: z.record(z.unknown()).optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const postIdParamSchema = z.object({
  id: z.string().uuid({ message: 'Post ID must be a valid UUID' }),
});

export const uuidIdParamSchema = z.object({
  id: z.string().uuid({ message: 'ID must be a valid UUID' }),
});

export const paginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
  cursor: z.string().uuid({ message: 'Cursor must be a valid UUID' }).optional(),
});

export const feedQuerySchema = z.object({
  format: postFormatEnumSchema.optional(),
  authorId: z.string().uuid({ message: 'authorId must be a valid UUID' }).optional(),
  tag: z.string().trim().min(1).max(60).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
  cursor: z.string().uuid({ message: 'Cursor must be a valid UUID' }).optional(),
});

export const randomQuerySchema = z.object({
  format: postFormatEnumSchema.optional(),
});

export const reportPostSchema = z.object({
  reason: z
    .string({ required_error: 'Reason is required' })
    .trim()
    .min(5, { message: 'Please provide a brief reason (at least 5 characters)' })
    .max(500, { message: 'Reason cannot exceed 500 characters' }),
});

export const resolveReportSchema = z.object({
  action: z.enum(['dismiss', 'redact']),
});

export type CreatePostInput = z.infer<typeof createPostSchema>;
export type UpdatePostInput = z.infer<typeof updatePostSchema>;
export type FeedQueryInput = z.infer<typeof feedQuerySchema>;
export type PostIdParamInput = z.infer<typeof postIdParamSchema>;
export type ReportPostInput = z.infer<typeof reportPostSchema>;
export type ResolveReportInput = z.infer<typeof resolveReportSchema>;
