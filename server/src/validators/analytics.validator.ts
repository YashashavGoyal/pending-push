import { z } from 'zod';

export const updateUserRoleSchema = z.object({
  role: z.enum(['user', 'admin'], {
    required_error: 'Role is required and must be either "user" or "admin"',
  }),
});

export const userIdParamSchema = z.object({
  id: z.string().uuid({ message: 'User ID must be a valid UUID' }),
});

export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
export type UserIdParamInput = z.infer<typeof userIdParamSchema>;
