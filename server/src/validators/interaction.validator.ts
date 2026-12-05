import { z } from 'zod';

export const clapSchema = z.object({
  increment: z.number().int().min(1).max(50).optional().default(1),
});

export const createCommentSchema = z.object({
  content: z
    .string({ required_error: 'Comment content is required' })
    .trim()
    .min(1, { message: 'Comment cannot be empty' })
    .max(2000, { message: 'Comment cannot exceed 2000 characters' }),
  parentId: z.string().uuid({ message: 'parentId must be a valid UUID' }).optional().nullable(),
});

export const interactionStatusQuerySchema = z.object({
  postIds: z
    .string()
    .optional()
    .transform((val) =>
      val
        ? val
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 50)
        : []
    )
    .refine((ids) => ids.every((id) => z.string().uuid().safeParse(id).success), {
      message: 'All postIds must be valid UUIDs',
    }),
  authorId: z.string().trim().min(1).max(100).optional(),
});

export type ClapInput = z.infer<typeof clapSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type InteractionStatusQuery = z.infer<typeof interactionStatusQuerySchema>;
