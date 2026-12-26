import { z } from 'zod';

export const loginRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
  /** Which app is signing in. A crew account cannot sign in to the client app, and so on. */
  app: z.enum(['client', 'crew', 'ops']),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;
