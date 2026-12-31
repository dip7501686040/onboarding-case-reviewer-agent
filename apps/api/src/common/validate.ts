import { BadRequestException } from '@nestjs/common';
import type { z } from 'zod';

/** Returns the checked value, or a 400 that names each wrong field. */
export function validate<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (parsed.success) return parsed.data;
  throw new BadRequestException({
    message: 'Invalid request',
    errors: parsed.error.issues.map((issue) => ({
      field: issue.path.join('.') || '(body)',
      message: issue.message,
    })),
  });
}
