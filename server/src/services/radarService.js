import { query } from '../config/db.js';
import { calculateLeadPriority } from './priorityService.js';
import { formatDurationFromMs, getCalendarDayDiff } from '../utils/timezone.js';

const LEVEL_RANK = { high: 3, medium: 2, low: 1 };

export async function getRadarEntries(business, filters = {}, now = new Date()) {
  const {
    category = 'all',
    priority = 'all',
    status = 'all',
    search = '',
    sort = 'priority',
  } = filters;

  const leadsRes = await query(
    `SELECT *
     FROM leads
     WHERE business_id = $1
       AND archived_at IS NULL
       AND status NOT IN ('converted', 'lost', 'on_hold')`,
    [business.id]
  );

  if (leadsRes.rowCount === 0) {
    return {
      summary: {
        total: 0,
        overdue_follow_up: 0,
        stale_lead: 0,
        upcoming_follow_up: 0,
        needs_attention_today: 0,
      },
      items: [],
    };
  }

  const leadIds = leadsRes.rows.map((l) => l.id);

  const [interactionsRes, followUpsRes, insightsRes] = await Promise.all([
    query(
      `SELECT *
       FROM interactions
       WHERE business_id = $1 AND lead_id = ANY($2::uuid[])
       ORDER BY occurred_at DESC`,
      [business.id, leadIds]
    ),
    query(
      `SELECT *
       FROM follow_ups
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

  const interactionsByLead = new Map();
  for (const ix of interactionsRes.rows) {
    if (!interactionsByLead.has(ix.lead_id)) interactionsByLead.set(ix.lead_id, []);
    interactionsByLead.get(ix.lead_id).push(ix);
  }

  const pendingByLead = new Map();
  for (const fu of followUpsRes.rows) {
    if (!pendingByLead.has(fu.lead_id)) pendingByLead.set(fu.lead_id, []);
    pendingByLead.get(fu.lead_id).push(fu);
  }

  const insightByLead = new Map();
  for (const ins of insightsRes.rows) {
    insightByLead.set(ins.lead_id, ins);
  }

  const nowMs = now.getTime();
  const intervalDays = Number(business.follow_up_interval_days || 3);
  const intervalMs = intervalDays * 24 * 3600 * 1000;
  const upcomingWindowDays = Number(business.upcoming_window_days || 3);
  const timezone = business.timezone || 'UTC';

  const summary = {
    total: 0,
    overdue_follow_up: 0,
    stale_lead: 0,
    upcoming_follow_up: 0,
    needs_attention_today: 0,
  };

  const classifiedItems = [];

  for (const lead of leadsRes.rows) {
    const leadInteractions = interactionsByLead.get(lead.id) || [];
    const leadPending = pendingByLead.get(lead.id) || [];
    const latestInsight = insightByLead.get(lead.id) || null;

    const meaningfulInteractions = leadInteractions.filter(
      (ix) => ix.interaction_type !== 'note' && ix.direction !== 'internal'
    );
    const lastInteraction = meaningfulInteractions[0] || leadInteractions[0] || null;
    const lastMeaningful = meaningfulInteractions[0] || null;

    const overdueList = leadPending.filter(
      (fu) => new Date(fu.scheduled_at).getTime() < nowMs
    );
    const futureList = leadPending.filter(
      (fu) => new Date(fu.scheduled_at).getTime() >= nowMs
    );

    let radarCategory = null;
    let followUp = null;
    let deadline = null;
    let waitingMs = 0;
    let reason = '';
    let availableAction = '';

    // Mutually exclusive classification per lead prevents duplicate alerts
    if (overdueList.length > 0) {
      radarCategory = 'overdue_follow_up';
      followUp = overdueList[0];
      deadline = followUp.scheduled_at;
      waitingMs = nowMs - new Date(followUp.scheduled_at).getTime();
      reason =
        overdueList.length > 1
          ? `Follow-up "${followUp.title}" is overdue by ${formatDurationFromMs(waitingMs)} (+${overdueList.length - 1} more overdue).`
          : `Scheduled ${followUp.channel} follow-up "${followUp.title}" is overdue by ${formatDurationFromMs(waitingMs)}.`;
      availableAction = 'complete_or_reschedule';
    } else if (leadPending.length === 0) {
      const refTime = lastMeaningful
        ? new Date(lastMeaningful.occurred_at).getTime()
        : new Date(lead.created_at).getTime();
      const gapMs = Math.max(0, nowMs - refTime);

      if (gapMs >= intervalMs) {
        radarCategory = 'stale_lead';
        waitingMs = gapMs;
        reason = lastMeaningful
          ? `No meaningful interaction for ${formatDurationFromMs(gapMs)} (exceeds ${intervalDays}-day interval) and no follow-up is scheduled.`
          : `Lead created ${formatDurationFromMs(gapMs)} ago with no recorded interaction or scheduled follow-up.`;
        availableAction = 'analyze_and_schedule';
      }
    } else if (futureList.length > 0) {
      const nextFollowUp = futureList[0];
      const daysUntil = getCalendarDayDiff(now, nextFollowUp.scheduled_at, timezone);
      if (daysUntil >= 0 && daysUntil <= upcomingWindowDays) {
        radarCategory = 'upcoming_follow_up';
        followUp = nextFollowUp;
        deadline = nextFollowUp.scheduled_at;
        const refTime = lastMeaningful
          ? new Date(lastMeaningful.occurred_at).getTime()
          : new Date(lead.created_at).getTime();
        waitingMs = Math.max(0, nowMs - refTime);
        reason =
          daysUntil === 0
            ? `${nextFollowUp.channel} follow-up "${nextFollowUp.title}" is scheduled for today (${timezone}).`
            : `${nextFollowUp.channel} follow-up "${nextFollowUp.title}" is scheduled in ${daysUntil} day${daysUntil === 1 ? '' : 's'}.`;
        availableAction = 'prepare_follow_up';
      }
    }

    if (!radarCategory) continue;

    const priorityData = calculateLeadPriority({
      lead,
      business,
      interactions: leadInteractions,
      pendingFollowUps: leadPending,
      latestInsight,
      now,
    });

    summary.total += 1;
    summary[radarCategory] += 1;

    const isDueToday =
      radarCategory === 'overdue_follow_up' ||
      radarCategory === 'stale_lead' ||
      (deadline && getCalendarDayDiff(now, deadline, timezone) === 0);

    if (isDueToday) {
      summary.needs_attention_today += 1;
    }

    classifiedItems.push({
      lead_id: lead.id,
      customer_name: lead.name,
      email: lead.email,
      phone: lead.phone,
      interested_service: lead.interested_service,
      estimated_value: Number(lead.estimated_value),
      is_demo: lead.is_demo,
      current_status: lead.status,
      category: radarCategory,
      last_interaction: lastInteraction
        ? {
            id: lastInteraction.id,
            interaction_type: lastInteraction.interaction_type,
            direction: lastInteraction.direction,
            summary: lastInteraction.summary,
            occurred_at: lastInteraction.occurred_at,
          }
        : null,
      follow_up: followUp
        ? {
            id: followUp.id,
            title: followUp.title,
            channel: followUp.channel,
            scheduled_at: followUp.scheduled_at,
          }
        : null,
      follow_up_deadline: deadline,
      waiting_hours: Math.round((waitingMs / 3600000) * 10) / 10,
      waiting_label: formatDurationFromMs(waitingMs),
      priority: priorityData,
      reason,
      available_action: availableAction,
      has_ai_insight: Boolean(latestInsight),
    });
  }

  let filtered = classifiedItems;
  if (category && category !== 'all') {
    filtered = filtered.filter((item) => item.category === category);
  }
  if (priority && priority !== 'all') {
    filtered = filtered.filter((item) => item.priority.level === priority);
  }
  if (status && status !== 'all') {
    filtered = filtered.filter((item) => item.current_status === status);
  }
  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter(
      (item) =>
        item.customer_name.toLowerCase().includes(q) ||
        (item.interested_service || '').toLowerCase().includes(q) ||
        item.reason.toLowerCase().includes(q)
    );
  }

  filtered.sort((a, b) => {
    if (sort === 'waiting') {
      return b.waiting_hours - a.waiting_hours;
    }
    if (sort === 'deadline') {
      const aTime = a.follow_up_deadline ? new Date(a.follow_up_deadline).getTime() : Number.MAX_SAFE_INTEGER;
      const bTime = b.follow_up_deadline ? new Date(b.follow_up_deadline).getTime() : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    }
    if (sort === 'name') {
      return a.customer_name.localeCompare(b.customer_name);
    }
    // Default: priority score descending, then category urgency, then waiting time
    if (b.priority.score !== a.priority.score) {
      return b.priority.score - a.priority.score;
    }
    if (LEVEL_RANK[b.priority.level] !== LEVEL_RANK[a.priority.level]) {
      return LEVEL_RANK[b.priority.level] - LEVEL_RANK[a.priority.level];
    }
    return b.waiting_hours - a.waiting_hours;
  });

  return {
    summary,
    items: filtered,
  };
}
