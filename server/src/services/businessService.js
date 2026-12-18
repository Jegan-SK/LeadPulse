import { query, withTransaction } from '../config/db.js';
import { AppError } from '../utils/AppError.js';

export async function getBusinessWithCounts(businessId) {
  const res = await query(
    `SELECT b.*,
      (SELECT COUNT(*)::int FROM leads l WHERE l.business_id = b.id AND l.is_demo = TRUE AND l.archived_at IS NULL) AS demo_leads_count,
      (SELECT COUNT(*)::int FROM leads l WHERE l.business_id = b.id AND l.is_demo = FALSE AND l.archived_at IS NULL) AS real_leads_count
     FROM businesses b
     WHERE b.id = $1`,
    [businessId]
  );
  if (res.rowCount === 0) {
    throw new AppError(404, 'BUSINESS_NOT_FOUND', 'Business profile not found.');
  }
  return res.rows[0];
}

export async function createBusinessForUser(userId, payload) {
  return withTransaction(async (client) => {
    const bizRes = await client.query(
      `INSERT INTO businesses (
        name, industry, description, timezone, currency, preferred_tone, follow_up_interval_days, upcoming_window_days
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *`,
      [
        payload.name,
        payload.industry,
        payload.description,
        payload.timezone,
        payload.currency.toUpperCase(),
        payload.preferred_tone,
        payload.follow_up_interval_days,
        payload.upcoming_window_days,
      ]
    );
    const business = bizRes.rows[0];
    await client.query(
      `INSERT INTO business_memberships (business_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [business.id, userId]
    );
    return business;
  });
}

export async function updateBusinessProfile(businessId, updates) {
  const allowedFields = [
    'name',
    'industry',
    'description',
    'timezone',
    'currency',
    'preferred_tone',
    'follow_up_interval_days',
    'upcoming_window_days',
  ];

  const setClauses = [];
  const params = [];
  let idx = 1;

  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      const value = field === 'currency' ? String(updates[field]).toUpperCase() : updates[field];
      setClauses.push(`${field} = $${idx}`);
      params.push(value);
      idx += 1;
    }
  }

  if (setClauses.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'No valid fields provided for update.');
  }

  params.push(businessId);
  const res = await query(
    `UPDATE businesses
     SET ${setClauses.join(', ')}
     WHERE id = $${idx}
     RETURNING *`,
    params
  );

  if (res.rowCount === 0) {
    throw new AppError(404, 'BUSINESS_NOT_FOUND', 'Business profile not found.');
  }

  return getBusinessWithCounts(businessId);
}

export async function deleteDemoDataForBusiness(businessId) {
  const res = await query(
    `DELETE FROM leads
     WHERE business_id = $1 AND is_demo = TRUE
     RETURNING id`,
    [businessId]
  );

  return {
    deleted_leads_count: res.rowCount,
  };
}
