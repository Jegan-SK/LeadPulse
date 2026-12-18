import { formatDurationFromMs } from '../utils/timezone.js';

export const PRIORITY_DISCLAIMER =
  'Rule-based attention score from initial product weights (not a statistical conversion probability).';

const PRICING_DEMO_REGEX = /\b(pric(e|ing)|quote|cost|fee|fees|rate|rates|package|discount|installment|payment\s+option|demo|trial|walkthrough|availability|available|slot|slots)\b/i;
const STRONG_INTEREST_REGEX = /\b(ready\s+to\s+(proceed|start|sign|buy)|contract|agreement|invoice|wants?\s+to\s+start|confirmed|board\s+sign-off|enthusiastic|strong\s+(purchase\s+)?interest)\b/i;
const QUESTION_REGEX = /(\?|\b(asked|question|whether|wondering|clarif(y|ication)|how\s+(much|long|soon)|does\s+it|do\s+you|can\s+we)\b)/i;

/**
 * Dynamically calculates an explainable priority score for a lead.
 * Provisional rule weights:
 * - Scheduled follow-up overdue: +30
 * - No meaningful interaction within configured follow-up interval: +20
 * - Strong purchase interest supported by recorded evidence: +15
 * - Asked about pricing, demo, or availability: +10
 * - Relevant unresolved question: +10
 * Capped at 100. High: 70-100, Medium: 40-69, Low: 0-39.
 */
export function calculateLeadPriority({
  lead,
  business,
  interactions = [],
  pendingFollowUps = [],
  latestInsight = null,
  now = new Date(),
}) {
  const inactiveStatuses = new Set(['converted', 'lost', 'on_hold']);
  if (lead.archived_at || inactiveStatuses.has(lead.status)) {
    return {
      score: 0,
      level: 'low',
      reasons: [
        {
          code: 'inactive_status',
          points: 0,
          label: `Lead is ${lead.archived_at ? 'archived' : lead.status.replace('_', ' ')}`,
          evidence: 'Excluded from active follow-up queue.',
        },
      ],
      disclaimer: PRIORITY_DISCLAIMER,
    };
  }

  const nowMs = now.getTime();
  const intervalDays = Number(business?.follow_up_interval_days || 3);
  const intervalMs = intervalDays * 24 * 3600 * 1000;

  const reasons = [];
  let rawScore = 0;

  // 1. Scheduled follow-up overdue (+30)
  const overdueFollowUps = pendingFollowUps.filter(
    (fu) => new Date(fu.scheduled_at).getTime() < nowMs
  );
  if (overdueFollowUps.length > 0) {
    const earliest = overdueFollowUps.reduce((min, cur) =>
      new Date(cur.scheduled_at) < new Date(min.scheduled_at) ? cur : min
    );
    const overdueDuration = formatDurationFromMs(
      nowMs - new Date(earliest.scheduled_at).getTime()
    );
    rawScore += 30;
    reasons.push({
      code: 'overdue_follow_up',
      points: 30,
      label: 'Scheduled follow-up overdue',
      evidence: `"${earliest.title}" was due ${overdueDuration} ago.`,
    });
  }

  // 2. No meaningful interaction within configured follow-up interval (+20)
  const meaningfulInteractions = interactions.filter(
    (ix) => ix.interaction_type !== 'note' && ix.direction !== 'internal'
  );
  const latestMeaningful = meaningfulInteractions.reduce((latest, cur) => {
    if (!latest) return cur;
    return new Date(cur.occurred_at) > new Date(latest.occurred_at) ? cur : latest;
  }, null);

  const referenceTimeMs = latestMeaningful
    ? new Date(latestMeaningful.occurred_at).getTime()
    : new Date(lead.created_at).getTime();

  const elapsedMs = Math.max(0, nowMs - referenceTimeMs);
  if (elapsedMs >= intervalMs) {
    rawScore += 20;
    reasons.push({
      code: 'no_recent_meaningful_interaction',
      points: 20,
      label: `No meaningful interaction within ${intervalDays}d interval`,
      evidence: latestMeaningful
        ? `Last ${latestMeaningful.interaction_type} was ${formatDurationFromMs(elapsedMs)} ago.`
        : `Lead created ${formatDurationFromMs(elapsedMs)} ago with no customer interaction recorded.`,
    });
  }

  // Gather textual evidence strictly from recorded interactions & lead notes
  const recordedTexts = [
    ...interactions.map((ix) => ix.summary || ''),
    lead.notes || '',
  ];
  const combinedText = recordedTexts.join('\n');
  const aiPayload = latestInsight?.analysis_payload || null;

  // 3. Strong purchase interest supported by recorded evidence (+15)
  const hasStrongEvidence =
    lead.status === 'interested' &&
    (interactions.length > 0 || STRONG_INTEREST_REGEX.test(combinedText) ||
      (Array.isArray(aiPayload?.expressed_interest) && aiPayload.expressed_interest.length > 0));
  const hasTextualStrongInterest = STRONG_INTEREST_REGEX.test(combinedText);

  if (hasStrongEvidence || hasTextualStrongInterest) {
    rawScore += 15;
    reasons.push({
      code: 'strong_purchase_interest',
      points: 15,
      label: 'Strong purchase interest supported by evidence',
      evidence:
        aiPayload?.expressed_interest?.[0] ||
        (lead.status === 'interested'
          ? 'Lead status is Interested with recorded enquiry evidence.'
          : 'Recorded notes/interactions indicate readiness to proceed.'),
    });
  }

  // 4. Asked about pricing, demo, or availability (+10)
  const pricingMatch = combinedText.match(PRICING_DEMO_REGEX);
  const aiInterestSignals = Array.isArray(aiPayload?.expressed_interest)
    ? aiPayload.expressed_interest.join(' ')
    : '';
  const aiPricingMatch = aiInterestSignals.match(PRICING_DEMO_REGEX);

  if (pricingMatch || aiPricingMatch) {
    const keyword = (pricingMatch || aiPricingMatch)[0];
    rawScore += 10;
    reasons.push({
      code: 'pricing_demo_availability',
      points: 10,
      label: 'Asked about pricing, demo, or availability',
      evidence: `Recorded evidence mentions "${keyword}".`,
    });
  }

  // 5. Relevant unresolved question (+10)
  const aiUnresolved = Array.isArray(aiPayload?.unresolved_questions)
    ? aiPayload.unresolved_questions.filter(
        (q) => q && !/^(none|unknown|insufficient information)$/i.test(q.trim())
      )
    : [];

  const lastInbound = interactions
    .filter((ix) => ix.direction === 'inbound')
    .sort((a, b) => new Date(b.occurred_at) - new Date(a.occurred_at))[0];

  const lastOutbound = interactions
    .filter((ix) => ix.direction === 'outbound')
    .sort((a, b) => new Date(b.occurred_at) - new Date(a.occurred_at))[0];

  const hasUnansweredInboundQuestion =
    lastInbound &&
    QUESTION_REGEX.test(lastInbound.summary) &&
    (!lastOutbound || new Date(lastInbound.occurred_at) > new Date(lastOutbound.occurred_at));

  if (aiUnresolved.length > 0 || hasUnansweredInboundQuestion) {
    rawScore += 10;
    reasons.push({
      code: 'unresolved_question',
      points: 10,
      label: 'Relevant unresolved question',
      evidence:
        aiUnresolved[0] ||
        `Inbound ${lastInbound.interaction_type} asked a question awaiting an outbound reply.`,
    });
  }

  const score = Math.min(100, rawScore);
  const level = score >= 70 ? 'high' : score >= 40 ? 'medium' : 'low';

  if (reasons.length === 0) {
    reasons.push({
      code: 'baseline_active',
      points: 0,
      label: 'Active lead within normal follow-up window',
      evidence: 'No overdue follow-up or stale gap detected right now.',
    });
  }

  return {
    score,
    level,
    reasons,
    disclaimer: PRIORITY_DISCLAIMER,
  };
}
