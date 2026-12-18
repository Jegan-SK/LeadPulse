import { query } from '../config/db.js';
import { AppError } from '../utils/AppError.js';

async function assertLeadOwnedByBusiness(businessId, leadId) {
  const leadRes = await query(
    'SELECT id FROM leads WHERE id = $1 AND business_id = $2',
    [leadId, businessId]
  );
  if (leadRes.rowCount === 0) {
    throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found in this business.');
  }
}

export async function listInteractionsForLead(businessId, leadId) {
  await assertLeadOwnedByBusiness(businessId, leadId);
  const res = await query(
    `SELECT i.*, u.full_name AS recorded_by_name
     FROM interactions i
     LEFT JOIN users u ON u.id = i.recorded_by
     WHERE i.business_id = $1 AND i.lead_id = $2
     ORDER BY i.occurred_at ASC, i.created_at ASC`,
    [businessId, leadId]
  );
  return res.rows;
}

export async function createInteraction(businessId, leadId, userId, payload) {
  await assertLeadOwnedByBusiness(businessId, leadId);
  const res = await query(
    `INSERT INTO interactions (
      business_id, lead_id, recorded_by, interaction_type, direction, summary, occurred_at
    ) VALUES ($1, $2, $3, $4, $5, $6, COALESCE($7::timestamptz, NOW()))
    RETURNING *`,
    [
      businessId,
      leadId,
      userId,
      payload.interaction_type,
      payload.direction,
      payload.summary,
      payload.occurred_at || null,
    ]
  );
  return res.rows[0];
}

export async function deleteInteraction(businessId, interactionId) {
  const res = await query(
    `DELETE FROM interactions
     WHERE id = $1 AND business_id = $2
     RETURNING id`,
    [interactionId, businessId]
  );
  if (res.rowCount === 0) {
    throw new AppError(404, 'INTERACTION_NOT_FOUND', 'Interaction not found.');
  }
  return { deleted: true, id: interactionId };
}
