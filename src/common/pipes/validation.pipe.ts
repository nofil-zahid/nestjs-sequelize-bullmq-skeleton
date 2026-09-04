import { PipeTransform, Injectable, ArgumentMetadata, BadRequestException } from '@nestjs/common';
import type { ZodSchema, ZodError } from 'zod';

@Injectable()
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema?: ZodSchema<any>) {}

  transform(value: unknown, metadata: ArgumentMetadata) {
    const targetSchema = this.schema || (metadata.metatype && (metadata.metatype as any).schema);

    if (targetSchema) {
      const result = targetSchema.safeParse(value);
      if (!result.success) {
        const zodError = result as { error: ZodError };
        const formattedErrors = zodError.error.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
          code: issue.code,
        }));

        throw new BadRequestException({
          message: 'Validation failed',
          errors: formattedErrors,
        });
      }
      return result.data;
    }

    return value;
  }
}

export { ZodValidationPipe as ValidationPipe };
