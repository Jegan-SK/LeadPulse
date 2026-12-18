import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { query, withTransaction } from '../config/db.js';
import { AppError } from '../utils/AppError.js';

function signToken(user) {
  const env = getEnv();
  return jwt.sign(
    { sub: user.id, email: user.email },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn, algorithm: 'HS256' }
  );
}

export async function registerUser(input) {
  const email = input.email.trim().toLowerCase();
  const fullName = input.full_name.trim();
  const passwordHash = await bcrypt.hash(input.password, 10);

  const existing = await query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [email]);
  if (existing.rowCount > 0) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
  }

  const result = await withTransaction(async (client) => {
    const userRes = await client.query(
      `INSERT INTO users (full_name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, full_name, email, created_at`,
      [fullName, email, passwordHash]
    );
    const user = userRes.rows[0];

    let business = null;
    const businessName = input.business_name?.trim() || `${fullName}'s Business`;
    const bizRes = await client.query(
      `INSERT INTO businesses (name, industry, timezone, currency)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [
        businessName,
        input.industry?.trim() || '',
        input.timezone?.trim() || 'UTC',
        input.currency?.trim().toUpperCase() || 'USD',
      ]
    );
    business = bizRes.rows[0];

    await client.query(
      `INSERT INTO business_memberships (business_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [business.id, user.id]
    );

    return { user, business };
  });

  const token = signToken(result.user);
  return {
    token,
    user: result.user,
    business: result.business,
  };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const userRes = await query(
    'SELECT id, full_name, email, password_hash, created_at FROM users WHERE LOWER(email) = LOWER($1)',
    [normalizedEmail]
  );

  if (userRes.rowCount === 0) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const userRow = userRes.rows[0];
  const valid = await bcrypt.compare(password, userRow.password_hash);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
  }

  const membershipsRes = await query(
    `SELECT bm.role, b.*
     FROM business_memberships bm
     JOIN businesses b ON b.id = bm.business_id
     WHERE bm.user_id = $1
     ORDER BY bm.created_at ASC`,
    [userRow.id]
  );

  const user = {
    id: userRow.id,
    full_name: userRow.full_name,
    email: userRow.email,
    created_at: userRow.created_at,
  };

  const businesses = membershipsRes.rows.map(({ role, ...biz }) => ({
    ...biz,
    membership_role: role,
  }));

  const token = signToken(user);
  return {
    token,
    user,
    business: businesses[0] || null,
    businesses,
  };
}

export async function getCurrentUserContext(userId, activeBusiness) {
  const userRes = await query(
    'SELECT id, full_name, email, created_at FROM users WHERE id = $1',
    [userId]
  );
  if (userRes.rowCount === 0) {
    throw new AppError(401, 'UNAUTHORIZED', 'User not found.');
  }

  const membershipsRes = await query(
    `SELECT bm.role, b.*
     FROM business_memberships bm
     JOIN businesses b ON b.id = bm.business_id
     WHERE bm.user_id = $1
     ORDER BY bm.created_at ASC`,
    [userId]
  );

  const businesses = membershipsRes.rows.map(({ role, ...biz }) => ({
    ...biz,
    membership_role: role,
  }));

  return {
    user: userRes.rows[0],
    business: activeBusiness || businesses[0] || null,
    businesses,
  };
}
