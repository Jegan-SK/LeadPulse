import bcrypt from 'bcryptjs';
import { getEnv } from '../config/env.js';
import { withTransaction, closePool } from '../config/db.js';
import { runMigrations } from './migrate.js';

const daysAgo = (days, extraHours = 0) =>
  new Date(Date.now() - (days * 24 + extraHours) * 3600 * 1000).toISOString();

const hoursFromNow = (hours) =>
  new Date(Date.now() + hours * 3600 * 1000).toISOString();

async function seedDemoData() {
  const env = getEnv();
  if (env.isProduction) {
    throw new Error('Refusing to run demo seed script in production environment.');
  }

  await runMigrations(env.databaseUrl);

  const demoEmail = 'demo@leadpulse.local';
  const passwordHash = await bcrypt.hash('DemoPass123!', 10);

  await withTransaction(async (client) => {
    const existingUser = await client.query(
      'SELECT id FROM users WHERE LOWER(email) = LOWER($1)',
      [demoEmail]
    );

    if (existingUser.rowCount > 0) {
      const userId = existingUser.rows[0].id;
      const membership = await client.query(
        'SELECT business_id FROM business_memberships WHERE user_id = $1 LIMIT 1',
        [userId]
      );
      if (membership.rowCount > 0) {
        const businessId = membership.rows[0].business_id;
        await client.query('DELETE FROM leads WHERE business_id = $1 AND is_demo = TRUE', [businessId]);
        await insertDemoRecords(client, businessId, userId);
        console.log(`[seed] Refreshed 20 fictional demo leads for ${demoEmail} (business ${businessId}).`);
        return;
      }
    }

    const userRes = await client.query(
      `INSERT INTO users (full_name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id`,
      ['Meera Nair (Demo Owner)', demoEmail, passwordHash]
    );
    const userId = userRes.rows[0].id;

    const bizRes = await client.query(
      `INSERT INTO businesses (
        name, industry, description, timezone, currency, preferred_tone, follow_up_interval_days, upcoming_window_days
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id`,
      [
        'Apex Craft Advisory',
        'Digital Consulting & Training',
        'Fictional sample business helping SMB teams adopt workflow automation, cloud bookkeeping, and staff training.',
        'Asia/Kolkata',
        'INR',
        'friendly',
        3,
        3,
      ]
    );
    const businessId = bizRes.rows[0].id;

    await client.query(
      `INSERT INTO business_memberships (business_id, user_id, role)
       VALUES ($1, $2, 'owner')`,
      [businessId, userId]
    );

    await insertDemoRecords(client, businessId, userId);
    console.log(`[seed] Created demo user (${demoEmail} / DemoPass123!) and 20 fictional demo leads.`);
  });
}

async function insertDemoRecords(client, businessId, userId) {
  const demoLeads = [
    {
      name: 'Arun Verma',
      email: 'arun.verma@example.com',
      phone: '+91-98200-11201',
      source: 'WhatsApp',
      interested_service: 'Workflow Automation Retainer',
      notes: 'Runs a 14-person logistics firm in Pune. Asked about phased rollout and quarterly payment.',
      status: 'interested',
      estimated_value: 85000,
      created_at: daysAgo(9),
      interactions: [
        { type: 'whatsapp', direction: 'inbound', summary: 'Asked about pricing tiers for Workflow Automation Retainer and whether installment payment options exist.', occurred_at: daysAgo(6) },
        { type: 'whatsapp', direction: 'outbound', summary: 'Shared brochure PDF and promised a detailed quote with payment options.', occurred_at: daysAgo(5) },
      ],
      followUps: [
        { title: 'Send revised quote with payment options', notes: 'Include 2-part milestone payment terms.', channel: 'whatsapp', scheduled_at: hoursFromNow(-28), status: 'pending' },
      ],
      insight: {
        customer_summary: 'Customer enquired about the Workflow Automation Retainer, requested pricing, and asked about payment options.',
        expressed_interest: ['Enquired about Workflow Automation Retainer', 'Asked about pricing tiers'],
        objections: [],
        unresolved_questions: ['Whether installment payment options are available'],
        interaction_patterns: ['Responded quickly initially; waiting on payment breakdown since outbound brochure message 5 days ago.'],
        recommended_action: 'send_follow_up',
        recommended_channel: 'whatsapp',
        reason: 'Customer asked about pricing and payment options 6 days ago and has an overdue scheduled follow-up.',
        message_draft: 'Hi Arun, following up on the Workflow Automation Retainer brochure I shared. We can split the onboarding fee into two milestone installments. Would you like me to send the exact breakdown for your 14-person team?',
        confidence_note: 'Based strictly on recorded WhatsApp enquiries; no external objections recorded.',
      },
    },
    {
      name: 'Priya Deshmukh',
      email: 'priya.d@example.org',
      phone: '+91-98200-11202',
      source: 'Website Form',
      interested_service: 'Team Onboarding Workshop',
      notes: 'Requested a live 30-minute product demo for her coaching centre coordinators.',
      status: 'interested',
      estimated_value: 45000,
      created_at: daysAgo(5),
      interactions: [
        { type: 'email', direction: 'inbound', summary: 'Submitted website form requesting a live demo this week and availability for 8 staff members.', occurred_at: daysAgo(4) },
      ],
      followUps: [
        { title: 'Share calendar slots for live demo', notes: 'Offer Thursday and Friday afternoon slots.', channel: 'email', scheduled_at: hoursFromNow(-14), status: 'pending' },
      ],
      insight: {
        customer_summary: 'Customer requested a live demo and asked about availability for 8 staff members.',
        expressed_interest: ['Requested a live 30-minute demo for 8 staff members'],
        objections: [],
        unresolved_questions: ['Available demo dates/times this week'],
        interaction_patterns: ['Single inbound website enquiry 4 days ago; no reply logged yet.'],
        recommended_action: 'schedule_demo',
        recommended_channel: 'email',
        reason: 'Demo request is unanswered and the scheduled follow-up is overdue by 14 hours.',
        message_draft: 'Hi Priya, thank you for reaching out about the Team Onboarding Workshop for your 8 coordinators. I have openings for a 30-minute live demo tomorrow at 3:00 PM or Friday at 11:30 AM IST. Which works best for you?',
        confidence_note: 'Based on website enquiry summary.',
      },
    },
    {
      name: 'Rohan Kulkarni',
      email: 'rohan.k@example.net',
      phone: '+91-98200-11203',
      source: 'Referral',
      interested_service: 'Cloud Bookkeeping Setup',
      notes: 'Referred by an existing client. Pricing shared last week; no response since.',
      status: 'contacted',
      estimated_value: 32000,
      created_at: daysAgo(12),
      interactions: [
        { type: 'call', direction: 'outbound', summary: 'Introductory call went well; customer confirmed needing monthly GST-ready bookkeeping.', occurred_at: daysAgo(10) },
        { type: 'email', direction: 'outbound', summary: 'Sent pricing proposal of INR 32,000 for setup and first quarter.', occurred_at: daysAgo(7) },
      ],
      followUps: [],
    },
    {
      name: 'Sneha Iyer',
      email: 'sneha.iyer@example.com',
      phone: '+91-98200-11204',
      source: 'Instagram',
      interested_service: 'Operations Audit Package',
      notes: 'Asked whether weekend support is included in the audit.',
      status: 'contacted',
      estimated_value: 55000,
      created_at: daysAgo(8),
      interactions: [
        { type: 'whatsapp', direction: 'inbound', summary: 'Asked about pricing and whether weekend implementation support is included in the package.', occurred_at: daysAgo(5) },
        { type: 'note', direction: 'internal', summary: 'Need to confirm with operations lead if Saturday slot can be offered.', occurred_at: daysAgo(4) },
      ],
      followUps: [],
      insight: {
        customer_summary: 'Customer enquired about the Operations Audit Package and asked about pricing and weekend support.',
        expressed_interest: ['Asked about Operations Audit Package pricing'],
        objections: [],
        unresolved_questions: ['Whether weekend implementation support is included'],
        interaction_patterns: ['Inbound WhatsApp question 5 days ago; internal note added 4 days ago, no reply sent to customer.'],
        recommended_action: 'answer_question',
        recommended_channel: 'whatsapp',
        reason: 'Lead has been waiting 5 days without a reply to her weekend support question.',
        message_draft: 'Hi Sneha, checking back on your question about the Operations Audit Package. Let me confirm our Saturday support availability and share the exact pricing sheet—would a quick call today work?',
        confidence_note: 'Derived from WhatsApp enquiry and internal note.',
      },
    },
    {
      name: 'Vikramaditya Rao',
      email: 'vikram.rao@example.com',
      phone: '+91-98200-11205',
      source: 'LinkedIn',
      interested_service: 'CRM Migration & Cleanup',
      notes: 'Very enthusiastic during discovery call; wants to start before month-end.',
      status: 'interested',
      estimated_value: 110000,
      created_at: daysAgo(4),
      interactions: [
        { type: 'meeting', direction: 'inbound', summary: '30-minute video call. Strong purchase interest—wants migration completed before month-end and asked for final contract.', occurred_at: daysAgo(1) },
      ],
      followUps: [
        { title: 'Send final service agreement & kickoff checklist', notes: 'Deliver before 5 PM IST.', channel: 'email', scheduled_at: hoursFromNow(18), status: 'pending' },
      ],
    },
    {
      name: 'Neha Sharma',
      email: 'neha.sharma@example.com',
      phone: '+91-98200-11206',
      source: 'Google Search',
      interested_service: 'Coaching Center Lead Funnel',
      notes: 'New enquiry via contact form; needs initial outreach.',
      status: 'new',
      estimated_value: 40000,
      created_at: daysAgo(5),
      interactions: [],
      followUps: [],
    },
    {
      name: 'Karthik Menon',
      email: 'karthik.m@example.org',
      phone: '+91-98200-11207',
      source: 'WhatsApp',
      interested_service: 'Custom Reporting Setup',
      notes: 'Requested sample report templates and onboarding timeline.',
      status: 'contacted',
      estimated_value: 28000,
      created_at: daysAgo(7),
      interactions: [
        { type: 'whatsapp', direction: 'inbound', summary: 'Requested sample dashboard report and asked about typical onboarding timeline.', occurred_at: daysAgo(2) },
      ],
      followUps: [
        { title: 'Share sample report PDF & timeline', notes: 'Follow up on WhatsApp.', channel: 'whatsapp', scheduled_at: hoursFromNow(36), status: 'pending' },
      ],
    },
    {
      name: 'Ananya Chatterjee',
      email: 'ananya.c@example.com',
      phone: '+91-98200-11208',
      source: 'Referral',
      interested_service: 'Quarterly Advisory Plan',
      notes: 'Signed agreement after two clear follow-ups.',
      status: 'converted',
      estimated_value: 95000,
      created_at: daysAgo(22),
      interactions: [
        { type: 'call', direction: 'inbound', summary: 'Asked about advisory retainer scope and monthly check-in cadence.', occurred_at: daysAgo(20) },
        { type: 'email', direction: 'outbound', summary: 'Sent scope document and invoice.', occurred_at: daysAgo(15) },
        { type: 'email', direction: 'inbound', summary: 'Confirmed payment completed and signed agreement.', occurred_at: daysAgo(4) },
      ],
      followUps: [
        { title: 'Confirm proposal review', notes: 'Check if scope matches requirements.', channel: 'call', scheduled_at: daysAgo(12), status: 'completed', outcome: 'Client approved scope and requested invoice.', completed_at: daysAgo(12) },
      ],
    },
    {
      name: 'Deepak Malhotra',
      email: 'deepak.m@example.net',
      phone: '+91-98200-11209',
      source: 'Website Form',
      interested_service: 'Workflow Automation Retainer',
      notes: 'Selected an in-house freelancer due to lower budget.',
      status: 'lost',
      estimated_value: 60000,
      created_at: daysAgo(25),
      interactions: [
        { type: 'call', direction: 'outbound', summary: 'Discussed requirements; customer expressed concern about retainer price.', occurred_at: daysAgo(19) },
        { type: 'email', direction: 'inbound', summary: 'Informed us they hired an internal freelancer instead.', occurred_at: daysAgo(11) },
      ],
      followUps: [
        { title: 'Check budget approval', notes: 'Follow up after finance review.', channel: 'call', scheduled_at: daysAgo(14), status: 'cancelled', outcome: 'Lead chose in-house hire.', cancelled_at: daysAgo(11) },
      ],
    },
    {
      name: 'Farhan Siddiqui',
      email: 'farhan.s@example.com',
      phone: '+91-98200-11210',
      source: 'Walk-in / Event',
      interested_service: 'Team Onboarding Workshop',
      notes: 'Paused hiring until next quarter; asked us to reconnect in 60 days.',
      status: 'on_hold',
      estimated_value: 50000,
      created_at: daysAgo(18),
      interactions: [
        { type: 'meeting', direction: 'inbound', summary: 'Met at local SMB meetup. Interested in workshop after new hires join next quarter.', occurred_at: daysAgo(13) },
      ],
      followUps: [],
    },
    {
      name: 'Pooja Nair',
      email: 'pooja.nair@example.com',
      phone: '+91-98200-11211',
      source: 'Instagram',
      interested_service: 'Social Enquiry Automation',
      notes: 'Missed scheduled callback yesterday; needs prompt recovery.',
      status: 'contacted',
      estimated_value: 38000,
      created_at: daysAgo(11),
      interactions: [
        { type: 'call', direction: 'inbound', summary: 'Called to ask about pricing and availability for next Monday.', occurred_at: daysAgo(5) },
      ],
      followUps: [
        { title: 'Callback with availability & pricing sheet', notes: 'Customer prefers afternoon calls.', channel: 'call', scheduled_at: hoursFromNow(-40), status: 'pending' },
      ],
    },
    {
      name: 'Siddharth Joshi',
      email: 'siddharth.j@example.org',
      phone: '+91-98200-11212',
      source: 'LinkedIn',
      interested_service: 'CRM Migration & Cleanup',
      notes: 'Asked about data privacy and CSV export support.',
      status: 'interested',
      estimated_value: 72000,
      created_at: daysAgo(6),
      interactions: [
        { type: 'email', direction: 'inbound', summary: 'Requested demo and asked whether full CSV backup is available anytime.', occurred_at: daysAgo(4) },
        { type: 'email', direction: 'outbound', summary: 'Confirmed CSV backup support and asked for preferred demo time.', occurred_at: daysAgo(4) },
      ],
      followUps: [],
    },
    {
      name: 'Kavita Krishnan',
      email: 'kavita.k@example.com',
      phone: '+91-98200-11213',
      source: 'Referral',
      interested_service: 'Cloud Bookkeeping Setup',
      notes: 'Recently onboarded and paid setup fee.',
      status: 'converted',
      estimated_value: 42000,
      created_at: daysAgo(16),
      interactions: [
        { type: 'call', direction: 'outbound', summary: 'Walked through bookkeeping checklist.', occurred_at: daysAgo(12) },
        { type: 'whatsapp', direction: 'inbound', summary: 'Shared GST certificate and confirmed kickoff.', occurred_at: daysAgo(2) },
      ],
      followUps: [
        { title: 'Confirm GST docs receipt', notes: 'Check documents on WhatsApp.', channel: 'whatsapp', scheduled_at: daysAgo(3), status: 'completed', outcome: 'Documents received and kickoff started.', completed_at: daysAgo(2) },
      ],
    },
    {
      name: 'Nikhil Bansal',
      email: 'nikhil.b@example.net',
      phone: '+91-98200-11214',
      source: 'Google Search',
      interested_service: 'Operations Audit Package',
      notes: 'Only left phone number and brief name via ad form; insufficient history so far.',
      status: 'new',
      estimated_value: 25000,
      created_at: daysAgo(1),
      interactions: [],
      followUps: [
        { title: 'Initial discovery call', notes: 'Introduce Apex Craft Advisory and ask about team size.', channel: 'call', scheduled_at: hoursFromNow(24), status: 'pending' },
      ],
    },
    {
      name: 'Tanvi Kapoor',
      email: 'tanvi.kapoor@example.com',
      phone: '+91-98200-11215',
      source: 'WhatsApp',
      interested_service: 'Coaching Center Lead Funnel',
      notes: 'Asked for multi-branch discount pricing.',
      status: 'interested',
      estimated_value: 68000,
      created_at: daysAgo(10),
      interactions: [
        { type: 'whatsapp', direction: 'inbound', summary: 'Has 3 coaching branches; wants pricing for all 3 and asked about setup duration.', occurred_at: daysAgo(6) },
      ],
      followUps: [
        { title: 'Send 3-branch bundle quote', notes: 'Highlight 2-week rollout timeline.', channel: 'whatsapp', scheduled_at: hoursFromNow(-6), status: 'pending' },
      ],
    },
    {
      name: 'Rajeshwari Patel',
      email: 'rajeshwari.p@example.com',
      phone: '+91-98200-11216',
      source: 'Website Form',
      interested_service: 'Workflow Automation Retainer',
      notes: 'Went silent after initial quote.',
      status: 'contacted',
      estimated_value: 52000,
      created_at: daysAgo(14),
      interactions: [
        { type: 'email', direction: 'outbound', summary: 'Sent introductory proposal and pricing overview.', occurred_at: daysAgo(9) },
      ],
      followUps: [],
    },
    {
      name: 'Aditya Sengupta',
      email: 'aditya.s@example.org',
      phone: '+91-98200-11217',
      source: 'Referral',
      interested_service: 'Quarterly Advisory Plan',
      notes: 'Strong purchase intent; asked to review contract next week.',
      status: 'interested',
      estimated_value: 120000,
      created_at: daysAgo(7),
      interactions: [
        { type: 'meeting', direction: 'inbound', summary: 'Detailed strategy session; ready to proceed pending board sign-off.', occurred_at: daysAgo(2) },
      ],
      followUps: [
        { title: 'Follow up on board sign-off', notes: 'Send polite check-in email.', channel: 'email', scheduled_at: hoursFromNow(52), status: 'pending' },
      ],
    },
    {
      name: 'Maya Subramanian',
      email: 'maya.sub@example.com',
      phone: '+91-98200-11218',
      source: 'LinkedIn',
      interested_service: 'Custom Reporting Setup',
      notes: 'Project cancelled internally due to ERP change.',
      status: 'lost',
      estimated_value: 35000,
      created_at: daysAgo(29),
      interactions: [
        { type: 'call', direction: 'outbound', summary: 'Discussed ERP integration requirements.', occurred_at: daysAgo(21) },
        { type: 'email', direction: 'inbound', summary: 'ERP migration postponed indefinitely; closing enquiry.', occurred_at: daysAgo(15) },
      ],
      followUps: [],
    },
    {
      name: 'Harishankar Pillai',
      email: 'harish.pillai@example.com',
      phone: '+91-98200-11219',
      source: 'WhatsApp',
      interested_service: 'Team Onboarding Workshop',
      notes: 'Completed initial discovery call; waiting for next check-in.',
      status: 'contacted',
      estimated_value: 48000,
      created_at: daysAgo(6),
      interactions: [
        { type: 'call', direction: 'outbound', summary: 'Completed 15-minute discovery call; team has 12 people.', occurred_at: daysAgo(1) },
      ],
      followUps: [
        { title: 'Send workshop syllabus', notes: 'Include sample agenda.', channel: 'email', scheduled_at: hoursFromNow(28), status: 'pending' },
      ],
    },
    {
      name: 'Zoya Merchant',
      email: 'zoya.m@example.com',
      phone: '+91-98200-11220',
      source: 'Instagram',
      interested_service: 'Social Enquiry Automation',
      notes: 'Converted into annual retainer.',
      status: 'converted',
      estimated_value: 90000,
      created_at: daysAgo(20),
      interactions: [
        { type: 'whatsapp', direction: 'inbound', summary: 'Asked about Instagram DM & WhatsApp enquiry tracking.', occurred_at: daysAgo(18) },
        { type: 'meeting', direction: 'inbound', summary: 'Completed demo and approved annual plan.', occurred_at: daysAgo(6) },
      ],
      followUps: [
        { title: 'Send welcome kit & invoice', notes: 'Onboard account.', channel: 'email', scheduled_at: daysAgo(7), status: 'completed', outcome: 'Paid annual invoice.', completed_at: daysAgo(6) },
      ],
    },
  ];

  for (const item of demoLeads) {
    const leadRes = await client.query(
      `INSERT INTO leads (
        business_id, created_by, name, email, phone, source, interested_service, notes, status, estimated_value, is_demo, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, TRUE, $11)
      RETURNING id`,
      [
        businessId,
        userId,
        item.name,
        item.email,
        item.phone,
        item.source,
        item.interested_service,
        item.notes,
        item.status,
        item.estimated_value,
        item.created_at,
      ]
    );
    const leadId = leadRes.rows[0].id;

    for (const ix of item.interactions) {
      await client.query(
        `INSERT INTO interactions (business_id, lead_id, recorded_by, interaction_type, direction, summary, occurred_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [businessId, leadId, userId, ix.type, ix.direction, ix.summary, ix.occurred_at]
      );
    }

    for (const fu of item.followUps) {
      await client.query(
        `INSERT INTO follow_ups (
          business_id, lead_id, created_by, title, notes, channel, scheduled_at, status, outcome, completed_at, cancelled_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          businessId,
          leadId,
          userId,
          fu.title,
          fu.notes || '',
          fu.channel,
          fu.scheduled_at,
          fu.status,
          fu.outcome || '',
          fu.completed_at || null,
          fu.cancelled_at || null,
        ]
      );
    }

    if (item.insight) {
      await client.query(
        `INSERT INTO ai_insights (
          business_id, lead_id, requested_by, insight_type, model_name, analysis_payload, input_interaction_count, is_fallback
        ) VALUES ($1, $2, $3, 'lead_analysis', 'rule-based-seed-sample', $4::jsonb, $5, TRUE)`,
        [businessId, leadId, userId, JSON.stringify(item.insight), item.interactions.length]
      );
    }
  }
}

seedDemoData()
  .then(async () => {
    await closePool();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('[seed] Failed:', err);
    await closePool();
    process.exit(1);
  });
