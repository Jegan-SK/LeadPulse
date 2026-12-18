import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { query } from '../config/db.js';
import { AppError } from '../utils/AppError.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required.'));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required.'));
    }

    const env = getEnv();
    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    } catch {
      return next(new AppError(401, 'INVALID_TOKEN', 'Authentication token is invalid or expired.'));
    }

    const userRes = await query(
      'SELECT id, full_name, email, created_at FROM users WHERE id = $1',
      [payload.sub]
    );
    if (userRes.rowCount === 0) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authenticated user no longer exists.'));
    }

    const user = userRes.rows[0];
    const requestedBusinessId = req.headers['x-business-id'];

    if (requestedBusinessId !== undefined) {
      const bizIdStr = String(requestedBusinessId).trim();
      if (!UUID_REGEX.test(bizIdStr)) {
        return next(new AppError(403, 'FORBIDDEN_BUSINESS', 'Access denied for the requested business.'));
      }
      const membershipRes = await query(
        `SELECT bm.role, b.*
         FROM business_memberships bm
         JOIN businesses b ON b.id = bm.business_id
         WHERE bm.user_id = $1 AND bm.business_id = $2`,
        [user.id, bizIdStr]
      );
      if (membershipRes.rowCount === 0) {
        return next(new AppError(403, 'FORBIDDEN_BUSINESS', 'You do not have access to this business.'));
      }
      const { role, ...business } = membershipRes.rows[0];
      req.user = user;
      req.business = business;
      req.membershipRole = role;
      return next();
    }

    const defaultMembershipRes = await query(
      `SELECT bm.role, b.*
       FROM business_memberships bm
       JOIN businesses b ON b.id = bm.business_id
       WHERE bm.user_id = $1
       ORDER BY bm.created_at ASC
       LIMIT 1`,
      [user.id]
    );

    req.user = user;
    if (defaultMembershipRes.rowCount > 0) {
      const { role, ...business } = defaultMembershipRes.rows[0];
      req.business = business;
      req.membershipRole = role;
    } else {
      req.business = null;
      req.membershipRole = null;
    }

    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireBusiness(req, _res, next) {
  if (!req.business) {
    return next(new AppError(403, 'BUSINESS_REQUIRED', 'Please create or select a business profile first.'));
  }
  return next();
}

export function requireOwner(req, _res, next) {
  if (req.membershipRole !== 'owner') {
    return next(new AppError(403, 'OWNER_REQUIRED', 'Only workspace owners can perform this action.'));
  }
  return next();
}
