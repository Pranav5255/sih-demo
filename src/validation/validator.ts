import Joi from 'joi';

export class ValidationError extends Error {
  public details: Joi.ValidationErrorItem[];

  constructor(message: string, details: Joi.ValidationErrorItem[]) {
    super(message);
    this.name = 'ValidationError';
    this.details = details;
  }
}

/**
 * Validate data against a Joi schema
 */
export function validate<T>(
  data: any,
  schema: Joi.ObjectSchema<T>,
  options?: Joi.ValidationOptions
): T {
  const defaultOptions: Joi.ValidationOptions = {
    abortEarly: false,
    stripUnknown: true,
    ...options,
  };

  const { error, value } = schema.validate(data, defaultOptions);

  if (error) {
    throw new ValidationError(
      `Validation failed: ${error.details.map(d => d.message).join(', ')}`,
      error.details
    );
  }

  return value;
}

/**
 * Validate data against a Joi schema and return result with error
 */
export function validateSafe<T>(
  data: any,
  schema: Joi.ObjectSchema<T>,
  options?: Joi.ValidationOptions
): { value?: T; error?: ValidationError } {
  try {
    const value = validate(data, schema, options);
    return { value };
  } catch (error) {
    if (error instanceof ValidationError) {
      return { error };
    }
    throw error;
  }
}

/**
 * Express middleware for request validation
 */
export function validateRequest(
  schema: {
    body?: Joi.ObjectSchema;
    query?: Joi.ObjectSchema;
    params?: Joi.ObjectSchema;
  }
) {
  return (req: any, res: any, next: any) => {
    try {
      if (schema.body) {
        req.body = validate(req.body, schema.body);
      }
      
      if (schema.query) {
        req.query = validate(req.query, schema.query);
      }
      
      if (schema.params) {
        req.params = validate(req.params, schema.params);
      }
      
      next();
    } catch (error) {
      if (error instanceof ValidationError) {
        return res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: error.message,
            details: error.details.map(detail => ({
              field: detail.path.join('.'),
              message: detail.message,
              value: detail.context?.value,
            })),
          },
        });
      }
      
      next(error);
    }
  };
}