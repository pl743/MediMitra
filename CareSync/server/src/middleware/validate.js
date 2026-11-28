/**
 * validate.js — Request validation middleware using plain JavaScript validators.
 */

import { AppError } from '../utils/AppError.js';

export function validate(validator) {
  return (req, res, next) => {
    const result = validator(req.body);

    if (!result.success) {
      return next(new AppError(result.errors.join('; '), 400));
    }

    req.validatedData = result.data;
    next();
  };
}

export function validateQuery(validator) {
  return (req, res, next) => {
    const result = validator(req.query);

    if (!result.success) {
      return next(new AppError(result.errors.join('; '), 400));
    }

    req.validatedQuery = result.data;
    next();
  };
}
