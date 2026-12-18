import { query } from '../config/db.js';
import { AppError } from '../utils/AppError.js';
import { calculateLeadPriority } from './priorityService.js';

export async function listLeads(business, filters = {}) {
  const {
    search = '',
    status = 'all',
    source = '',
    archived = 'active',
    scope = 'all',
    page = 1,
    limit = 50,
  } = filters;

  const conditions = ['l.business_id = $1'];
  const params = [business.id];
  let idx = 2;

  if (archived === 'active') {
    conditions.push('l.archived_at IS NULL');
  } else if (archived === 'archived') {
    conditions.push('l.archived_at IS NOT NULL');
  }

  if (status && status !== 'all') {
    conditions.push(`l.status = $${idx}`);
    params.push(status);
    idx += 1;
  }

  if (source && source !== 'all') {
    conditions.push(`LOWER(l.source) = LOWER($${idx})`);
    params.push(source);
    idx += 1;
  }

  if (scope === 'real') {
    conditions.push('l.is_demo = FALSE');
  } else if (scope === 'demo') {
    conditions.push('l.is_demo = TRUE');
  }

  if (search && search.trim()) {
    conditions.push(
      `(l.name ILIKE $${idx} OR COALESCE(l.email, '') ILIKE $${idx} OR COALESCE(l.phone, '') ILIKE $${idx} OR l.interested_service ILIKE $${idx})`
    );
    params.push(`%${search.trim()}%`);
    idx += 1;
  }

  const whereSql = conditions.join(' AND ');
  const countRes = await query(`SELECT COUNT(*)::int AS total FROM leads l WHERE ${whereSql}`, params);
  const total = countRes.rows[0].total;

  const offset = (page - 1) * limit;
  const listParams = [...params, limit, offset];

  const leadsRes = await query(
    `SELECT l.*
     FROM leads l
     WHERE ${whereSql}
     ORDER BY l.created_at DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    listParams
  );

  const leads = leadsRes.rows;
  if (leads.length === 0) {
    return {
      leads: [],
      pagination: { page, limit, total, total_pages: Math.ceil(total / limit) || 1 },
    };
  }

  const leadIds = leads.map((l) => l.id);
  const [ixRes, fuRes, aiRes] = await Promise.all([
    query(
      `SELECT * FROM interactions
       WHERE business_id = $1 AND lead_id = ANY($2::uuid[])
       ORDER BY occurred_at DESC`,
      [business.id, leadIds]
    ),
    query(
      `SELECT * FROM follow_ups
       WHERE business_id = $1 AND lead_id = ANY($2::uuid[]) AND status = 'pending'
       ORDER BY scheduled_at ASC`,
      [business.id, leadIds]
    ),
    query(
      `SELECT DISTINCT ON (lead_id) *
       FROM ai_insights
       WHERE business_id = $1 AND lead_id = ANY($2::uuid[]) AND insight_type = 'lead_analysis'
       ORDER BY lead_id, created_at DESC`,
      [business.id, leadIds]
    ),
  ]);

  const ixMap = new Map();
  for (const ix of ixRes.rows) {
    if (!ixMap.has(ix.lead_id)) ixMap.set(ix.lead_id, []);
    ixMap.get(ix.lead_id).push(ix);
  }
  const fuMap = new Map();
  for (const fu of fuRes.rows) {
    if (!fuMap.has(fu.lead_id)) fuMap.set(fu.lead_id, []);
    fuMap.get(fu.lead_id).push(fu);
  }
  const aiMap = new Map();
  for (const ins of aiRes.rows) {
    aiMap.set(ins.lead_id, ins);
  }

  const enriched = leads.map((lead) => {
    const interactions = ixMap.get(lead.id) || [];
    const pendingFollowUps = fuMap.get(lead.id) || [];
    const latestInsight = aiMap.get(lead.id) || null;
    const priority = calculateLeadPriority({
      lead,
      business,
      interactions,
      pendingFollowUps,
      latestInsight,
    });

    return {
      ...lead,
      estimated_value: Number(lead.estimated_value),
      interaction_count: interactions.length,
      last_interaction: interactions[0] || null,
      next_follow_up: pendingFollowUps[0] || null,
      priority,
    };
  });

  return {
    leads: enriched,
    pagination: {
      page,
      limit,
      total,
      total_pages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function createLead(businessId, userId, payload) {
  const res = await query(
    `INSERT INTO leads (
      business_id, created_by, name, email, phone, source, interested_service, notes, status, estimated_value
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING *`,
    [
      businessId,
      userId,
      payload.name,
      payload.email,
      payload.phone,
      payload.source,
      payload.interested_service,
      payload.notes,
      payload.status,
      payload.estimated_value,
    ]
  );

  const lead = res.rows[0];
  return {
    ...lead,
    estimated_value: Number(lead.estimated_value),
  };
}

export async function getLeadDetail(business, leadId) {
  const leadRes = await query(
    'SELECT * FROM leads WHERE id = $1 AND business_id = $2',
    [leadId, business.id]
  );
  if (leadRes.rowCount === 0) {
    throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found.');
  }
  const lead = leadRes.rows[0];

  const [interactionsRes, followUpsRes, insightsRes] = await Promise.all([
    query(
      `SELECT i.*, u.full_name AS recorded_by_name
       FROM interactions i
       LEFT JOIN users u ON u.id = i.recorded_by
       WHERE i.business_id = $1 AND i.lead_id = $2
       ORDER BY i.occurred_at ASC, i.created_at ASC`,
      [business.id, leadId]
    ),
    query(
      `SELECT f.*, u.full_name AS created_by_name
       FROM follow_ups f
       LEFT JOIN users u ON u.id = f.created_by
       WHERE f.business_id = $1 AND f.lead_id = $2
       ORDER BY f.scheduled_at DESC`,
      [business.id, leadId]
    ),
    query(
      `SELECT *
       FROM ai_insights
       WHERE business_id = $1 AND lead_id = $2
       ORDER BY created_at DESC`,
      [business.id, leadId]
    ),
  ]);

  const pendingFollowUps = followUpsRes.rows.filter((f) => f.status === 'pending');
  const latestAnalysis = insightsRes.rows.find((i) => i.insight_type === 'lead_analysis') || null;
  const priority = calculateLeadPriority({
    lead,
    business,
    interactions: interactionsRes.rows,
    pendingFollowUps,
    latestInsight: latestAnalysis,
  });

  return {
    lead: {
      ...lead,
      estimated_value: Number(lead.estimated_value),
    },
    priority,
    interactions: interactionsRes.rows,
    follow_ups: followUpsRes.rows,
    ai_insights: insightsRes.rows,
  };
}

export async function updateLead(businessId, leadId, updates) {
  const allowed = [
    'name',
    'email',
    'phone',
    'source',
    'interested_service',
    'notes',
    'status',
    'estimated_value',
  ];

  const setClauses = [];
  const params = [];
  let idx = 1;

  for (const field of allowed) {
    if (updates[field] !== undefined) {
      setClauses.push(`${field} = $${idx}`);
      params.push(updates[field]);
      idx += 1;
    }
  }

  if (setClauses.length === 0) {
    throw new AppError(400, 'VALIDATION_ERROR', 'No fields provided to update.');
  }

  params.push(leadId, businessId);
  const res = await query(
    `UPDATE leads
     SET ${setClauses.join(', ')}
     WHERE id = $${idx} AND business_id = $${idx + 1}
     RETURNING *`,
    params
  );

  if (res.rowCount === 0) {
    throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found.');
  }

  return {
    ...res.rows[0],
    estimated_value: Number(res.rows[0].estimated_value),
  };
}

export async function setLeadArchived(businessId, leadId, archive = true) {
  const res = await query(
    `UPDATE leads
     SET archived_at = CASE WHEN $3::boolean THEN NOW() ELSE NULL END
     WHERE id = $1 AND business_id = $2
     RETURNING *`,
    [leadId, businessId, archive]
  );

  if (res.rowCount === 0) {
    throw new AppError(404, 'LEAD_NOT_FOUND', 'Lead not found.');
  }

  return {
    ...res.rows[0],
    estimated_value: Number(res.rows[0].estimated_value),
  };
}
