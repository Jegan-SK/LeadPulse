import { query, withTransaction } from '../config/db.js';
import { AppError } from '../utils/AppError.js';

export async function listFollowUps(businessId, filters = {}) {
  const { status = 'all', channel = 'all', lead_id } = filters;

  const conditions = ['f.business_id = $1'];
  const params = [businessId];
  let idx = 2;

  if (lead_id) {
    conditions.push(`f.lead_id = $${idx}`);
    params.push(lead_id);
    idx += 1;
  }

  if (channel && channel !== 'all') {
    conditions.push(`f.channel = $${idx}`);
    params.push(channel);
    idx += 1;
  }

  if (status === 'overdue') {
    conditions.push("f.status = 'pending' AND f.scheduled_at < NOW()");
  } else if (status === 'upcoming') {
    conditions.push("f.status = 'pending' AND f.scheduled_at >= NOW()");
  } else if (status && status !== 'all') {
    conditions.push(`f.status = $${idx}`);
    params.push(status);
    idx += 1;
  }

  const res = await query(
    `SELECT f.*,
            l.name AS lead_name,
            l.status AS lead_status,
            l.interested_service,
            l.is_demo AS lead_is_demo,
            u.full_name AS created_by_name
     FROM follow_ups f
     JOIN leads l ON l.id = f.lead_id
     LEFT JOIN users u ON u.id = f.created_by
     WHERE ${conditions.join(' AND ')}
     ORDER BY
       CASE WHEN f.status = 'pending' THEN 0 ELSE 1 END ASC,
       f.scheduled_at ASC`,
    params
  );

  return res.rows;
}

export async function createFollowUp(businessId, userId, payload) {
  const leadRes = await query(
    'SELECT id FROM leads WHERE id = $1 AND business_id = $2',
    [payload.lead_id, businessId]
  );
  if (leadRes.rowCount === 0) {
    throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found in this business.');
  }

  const res = await query(
    `INSERT INTO follow_ups (
      business_id, lead_id, created_by, title, notes, channel, scheduled_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz)
    RETURNING *`,
    [
      businessId,
      payload.lead_id,
      userId,
      payload.title,
      payload.notes || '',
      payload.channel,
      payload.scheduled_at,
    ]
  );
  return res.rows[0];
}

export async function updateFollowUp(businessId, followUpId, updates) {
  const existing = await query(
    'SELECT * FROM follow_ups WHERE id = $1 AND business_id = $2',
    [followUpId, businessId]
  );
  if (existing.rowCount === 0) {
    throw new AppError(404, 'FOLLOW_UP_NOT_FOUND', 'Follow-up not found.');
  }
  if (existing.rows[0].status !== 'pending') {
    throw new AppError(409, 'FOLLOW_UP_CLOSED', 'Only pending follow-ups can be edited.');
  }

  const allowed = ['title', 'notes', 'channel', 'scheduled_at'];
  const setClauses = [];
  const params = [];
  let idx = 1;

  for (const field of allowed) {
    if (updates[field] !== undefined) {
      setClauses.push(field === 'scheduled_at' ? `${field} = $${idx}::timestamptz` : `${field} = $${idx}`);
      params.push(updates[field]);
      idx += 1;
    }
  }

  params.push(followUpId, businessId);
  const res = await query(
    `UPDATE follow_ups
     SET ${setClauses.join(', ')}
     WHERE id = $${idx} AND business_id = $${idx + 1}
     RETURNING *`,
    params
  );

  return res.rows[0];
}

export async function completeFollowUp(businessId, followUpId, userId, { outcome, log_interaction = true }) {
  return withTransaction(async (client) => {
    const existing = await client.query(
      'SELECT * FROM follow_ups WHERE id = $1 AND business_id = $2 FOR UPDATE',
      [followUpId, businessId]
    );
    if (existing.rowCount === 0) {
      throw new AppError(404, 'FOLLOW_UP_NOT_FOUND', 'Follow-up not found.');
    }
    const followUp = existing.rows[0];
    if (followUp.status !== 'pending') {
      throw new AppError(409, 'FOLLOW_UP_ALREADY_CLOSED', `Follow-up is already ${followUp.status}.`);
    }

    const updatedRes = await client.query(
      `UPDATE follow_ups
       SET status = 'completed', outcome = $1, completed_at = NOW()
       WHERE id = $2 AND business_id = $3
       RETURNING *`,
      [outcome, followUpId, businessId]
    );

    let interaction = null;
    if (log_interaction) {
      const ixRes = await client.query(
        `INSERT INTO interactions (
          business_id, lead_id, recorded_by, interaction_type, direction, summary, occurred_at
        ) VALUES ($1, $2, $3, $4, 'outbound', $5, NOW())
        RETURNING *`,
        [
          businessId,
          followUp.lead_id,
          userId,
          followUp.channel,
          `Completed follow-up "${followUp.title}": ${outcome}`,
        ]
      );
      interaction = ixRes.rows[0];
    }

    return {
      follow_up: updatedRes.rows[0],
      interaction,
    };
  });
}

export async function cancelFollowUp(businessId, followUpId, { outcome }) {
  const existing = await query(
    'SELECT * FROM follow_ups WHERE id = $1 AND business_id = $2',
    [followUpId, businessId]
  );
  if (existing.rowCount === 0) {
    throw new AppError(404, 'FOLLOW_UP_NOT_FOUND', 'Follow-up not found.');
  }
  if (existing.rows[0].status !== 'pending') {
    throw new AppError(409, 'FOLLOW_UP_ALREADY_CLOSED', `Follow-up is already ${existing.rows[0].status}.`);
  }

  const res = await query(
    `UPDATE follow_ups
     SET status = 'cancelled', outcome = $1, cancelled_at = NOW()
     WHERE id = $2 AND business_id = $3
     RETURNING *`,
    [outcome || 'Cancelled by owner', followUpId, businessId]
  );

  return res.rows[0];
}
