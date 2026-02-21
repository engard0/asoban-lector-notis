import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';
import { ValidationError } from '../utils/errors';

export function validate(schema: Joi.ObjectSchema, source: 'body' | 'query' | 'params' = 'body') {
  return (req: Request, _res: Response, next: NextFunction) => {
    const data = req[source];
    const { error, value } = schema.validate(data, { abortEarly: false, stripUnknown: true });

    if (error) {
      const details: Record<string, string> = {};
      error.details.forEach((d) => {
        details[d.path.join('.')] = d.message;
      });
      return next(new ValidationError('Validation failed', details));
    }

    req[source] = value;
    next();
  };
}
