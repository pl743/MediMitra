import { User } from '../models/User.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { AppError } from '../utils/AppError.js';

export async function authenticate(req, res, next) {
  const token = req.cookies?.accessToken;

  if (!token) {
    return next(new AppError('You must be logged in to access this resource', 401));
  }

  try {
    const decoded = verifyAccessToken(token);
    const user = await User.findById(decoded.id).select('_id role email isActive');
    if (!user) {
      return next(new AppError('User account was not found', 401));
    }
    if (!user.isActive) {
      return next(new AppError('Your account has been deactivated', 401));
    }

    req.user = {
      id: user._id.toString(),
      role: user.role,
      email: user.email,
    };
    return next();
  } catch (error) {
    return next(error);
  }
}

export function optionalAuthenticate(req, res, next) {
  if (!req.cookies?.accessToken) return next();
  return authenticate(req, res, next);
}
