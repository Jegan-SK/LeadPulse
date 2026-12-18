import { query } from '../config/db.js';
import { getRadarEntries } from './radarService.js';

export async function getDashboardOverview(business) {
  const [
    statusRes,
    recentConversionsRes,
    recentActivitiesRes,
    aiRecommendationsRes,
    demoCountsRes,
    radarData,
  ] = await Promise.all([
    query(
      `SELECT status, COUNT(*)::int AS count
       FROM leads
       WHERE business_id = $1 AND archived_at IS NULL
       GROUP BY status`,
      [business.id]
    ),
    query(
      `SELECT id, name, interested_service, estimated_value, updated_at, is_demo
       FROM leads
       WHERE business_id = $1 AND archived_at IS NULL AND status = 'converted'
       ORDER BY updated_at DESC
       LIMIT 5`,
      [business.id]
    ),
    query(
      `SELECT i.id, i.lead_id, l.name AS lead_name, l.is_demo AS lead_is_demo,
              i.interaction_type, i.direction, i.summary, i.occurred_at
       FROM interactions i
       JOIN leads l ON l.id = i.lead_id
       WHERE i.business_id = $1 AND l.archived_at IS NULL
       ORDER BY i.occurred_at DESC
       LIMIT 8`,
      [business.id]
    ),
    query(
      `SELECT DISTINCT ON (a.lead_id)
              a.id, a.lead_id, l.name AS lead_name, l.status AS lead_status,
              l.is_demo AS lead_is_demo, a.model_name, a.is_fallback,
              a.analysis_payload, a.created_at
       FROM ai_insights a
       JOIN leads l ON l.id = a.lead_id
       WHERE a.business_id = $1
         AND l.archived_at IS NULL
         AND l.status NOT IN ('converted', 'lost')
         AND a.insight_type = 'lead_analysis'
       ORDER BY a.lead_id, a.created_at DESC`,
      [business.id]
    ),
    query(
      `SELECT
         COUNT(*) FILTER (WHERE is_demo = TRUE)::int AS demo_count,
         COUNT(*) FILTER (WHERE is_demo = FALSE)::int AS real_count
       FROM leads
       WHERE business_id = $1 AND archived_at IS NULL`,
      [business.id]
    ),
    getRadarEntries(business),
  ]);

  const statusDistribution = {
    new: 0,
    contacted: 0,
    interested: 0,
    on_hold: 0,
    converted: 0,
    lost: 0,
  };
  for (const row of statusRes.rows) {
    statusDistribution[row.status] = row.count;
  }

  const totalActiveLeads =
    statusDistribution.new +
    statusDistribution.contacted +
    statusDistribution.interested +
    statusDistribution.on_hold;

  return {
    metrics: {
      total_active_leads: totalActiveLeads,
      overdue_follow_ups: radarData.summary.overdue_follow_up,
      needs_attention_today: radarData.summary.needs_attention_today,
      upcoming_follow_ups: radarData.summary.upcoming_follow_up,
      stale_leads: radarData.summary.stale_lead,
      total_converted: statusDistribution.converted,
    },
    data_composition: demoCountsRes.rows[0] || { demo_count: 0, real_count: 0 },
    status_distribution: statusDistribution,
    top_radar_items: radarData.items.slice(0, 6),
    recent_conversions: recentConversionsRes.rows.map((r) => ({
      ...r,
      estimated_value: Number(r.estimated_value),
    })),
    recent_activities: recentActivitiesRes.rows,
    ai_recommendations: aiRecommendationsRes.rows
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 5),
  };
}
