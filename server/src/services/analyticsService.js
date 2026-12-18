import { query } from '../config/db.js';

export async function getAnalytics(businessId, scope = 'all') {
  const leadScopeFilter =
    scope === 'real'
      ? 'AND l.is_demo = FALSE'
      : scope === 'demo'
        ? 'AND l.is_demo = TRUE'
        : '';

  const [compositionRes, leadMetricsRes, sourceRes, followUpMetricsRes, trendsRes] =
    await Promise.all([
      query(
        `SELECT
           COUNT(*) FILTER (WHERE is_demo = FALSE AND archived_at IS NULL)::int AS real_leads,
           COUNT(*) FILTER (WHERE is_demo = TRUE AND archived_at IS NULL)::int AS demo_leads
         FROM leads
         WHERE business_id = $1`,
        [businessId]
      ),
      query(
        `SELECT l.status, COUNT(*)::int AS count, COALESCE(SUM(l.estimated_value), 0)::numeric AS total_value
         FROM leads l
         WHERE l.business_id = $1 AND l.archived_at IS NULL ${leadScopeFilter}
         GROUP BY l.status`,
        [businessId]
      ),
      query(
        `SELECT l.source, COUNT(*)::int AS count,
                COUNT(*) FILTER (WHERE l.status = 'converted')::int AS converted_count
         FROM leads l
         WHERE l.business_id = $1 AND l.archived_at IS NULL ${leadScopeFilter}
         GROUP BY l.source
         ORDER BY count DESC`,
        [businessId]
      ),
      query(
        `SELECT
           COUNT(*) FILTER (WHERE f.status = 'completed')::int AS completed_follow_ups,
           COUNT(*) FILTER (WHERE f.status = 'cancelled')::int AS cancelled_follow_ups,
           COUNT(*) FILTER (WHERE f.status = 'pending' AND f.scheduled_at < NOW())::int AS overdue_follow_ups,
           COUNT(*) FILTER (WHERE f.status = 'pending' AND f.scheduled_at >= NOW())::int AS upcoming_follow_ups
         FROM follow_ups f
         JOIN leads l ON l.id = f.lead_id
         WHERE f.business_id = $1 AND l.archived_at IS NULL ${leadScopeFilter}`,
        [businessId]
      ),
      query(
        `WITH weeks AS (
           SELECT generate_series(
             date_trunc('week', NOW() - INTERVAL '5 weeks'),
             date_trunc('week', NOW()),
             INTERVAL '1 week'
           ) AS week_start
         ),
         scoped_follow_ups AS (
           SELECT f.*
           FROM follow_ups f
           JOIN leads l ON l.id = f.lead_id
           WHERE f.business_id = $1 AND l.archived_at IS NULL ${leadScopeFilter}
         )
         SELECT
           TO_CHAR(w.week_start, 'YYYY-MM-DD') AS week_start,
           TO_CHAR(w.week_start, 'Mon DD') AS week_label,
           COUNT(f.id) FILTER (WHERE f.status = 'completed' AND date_trunc('week', f.completed_at) = w.week_start)::int AS completed,
           COUNT(f.id) FILTER (WHERE date_trunc('week', f.scheduled_at) = w.week_start)::int AS scheduled
         FROM weeks w
         LEFT JOIN scoped_follow_ups f
           ON date_trunc('week', f.scheduled_at) = w.week_start
           OR (f.completed_at IS NOT NULL AND date_trunc('week', f.completed_at) = w.week_start)
         GROUP BY w.week_start
         ORDER BY w.week_start ASC`,
        [businessId]
      ),
    ]);

  const byStatus = {
    new: 0,
    contacted: 0,
    interested: 0,
    on_hold: 0,
    converted: 0,
    lost: 0,
  };
  let totalLeads = 0;
  let totalPipelineValue = 0;
  let convertedValue = 0;

  for (const row of leadMetricsRes.rows) {
    byStatus[row.status] = row.count;
    totalLeads += row.count;
    const val = Number(row.total_value || 0);
    if (row.status === 'converted') {
      convertedValue += val;
    } else if (row.status !== 'lost') {
      totalPipelineValue += val;
    }
  }

  const conversionRate =
    totalLeads > 0 ? Math.round((byStatus.converted / totalLeads) * 1000) / 10 : 0;

  const followUpSummary = followUpMetricsRes.rows[0] || {
    completed_follow_ups: 0,
    cancelled_follow_ups: 0,
    overdue_follow_ups: 0,
    upcoming_follow_ups: 0,
  };

  return {
    scope,
    data_composition: compositionRes.rows[0] || { real_leads: 0, demo_leads: 0 },
    summary: {
      total_leads: totalLeads,
      converted_leads: byStatus.converted,
      conversion_rate: conversionRate,
      active_pipeline_value: totalPipelineValue,
      converted_value: convertedValue,
      completed_follow_ups: followUpSummary.completed_follow_ups,
      cancelled_follow_ups: followUpSummary.cancelled_follow_ups,
      overdue_follow_ups: followUpSummary.overdue_follow_ups,
      upcoming_follow_ups: followUpSummary.upcoming_follow_ups,
    },
    leads_by_status: byStatus,
    lead_sources: sourceRes.rows,
    follow_up_trends: trendsRes.rows,
  };
}
