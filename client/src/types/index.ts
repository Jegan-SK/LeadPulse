export type LeadStatus =
  | 'new'
  | 'contacted'
  | 'interested'
  | 'on_hold'
  | 'converted'
  | 'lost';

export type InteractionType = 'call' | 'email' | 'whatsapp' | 'meeting' | 'note' | 'other';
export type InteractionDirection = 'inbound' | 'outbound' | 'internal';
export type FollowUpChannel = 'call' | 'email' | 'whatsapp' | 'meeting' | 'other';
export type FollowUpStatus = 'pending' | 'completed' | 'cancelled';
export type CommunicationTone = 'professional' | 'friendly' | 'concise' | 'persuasive';
export type PriorityLevel = 'high' | 'medium' | 'low';
export type RadarCategory = 'overdue_follow_up' | 'stale_lead' | 'upcoming_follow_up';

export interface User {
  id: string;
  full_name: string;
  email: string;
  created_at: string;
}

export interface Business {
  id: string;
  name: string;
  industry: string;
  description: string;
  timezone: string;
  currency: string;
  preferred_tone: CommunicationTone;
  follow_up_interval_days: number;
  upcoming_window_days: number;
  demo_leads_count?: number;
  real_leads_count?: number;
  created_at: string;
  updated_at: string;
}

export interface PriorityReason {
  code: string;
  points: number;
  label: string;
  evidence: string;
}

export interface LeadPriority {
  score: number;
  level: PriorityLevel;
  reasons: PriorityReason[];
  disclaimer: string;
}

export interface Interaction {
  id: string;
  business_id: string;
  lead_id: string;
  recorded_by: string | null;
  recorded_by_name?: string | null;
  interaction_type: InteractionType;
  direction: InteractionDirection;
  summary: string;
  occurred_at: string;
  created_at: string;
}

export interface FollowUp {
  id: string;
  business_id: string;
  lead_id: string;
  lead_name?: string;
  lead_status?: LeadStatus;
  interested_service?: string;
  lead_is_demo?: boolean;
  created_by: string | null;
  created_by_name?: string | null;
  title: string;
  notes: string;
  channel: FollowUpChannel;
  scheduled_at: string;
  status: FollowUpStatus;
  outcome: string;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Lead {
  id: string;
  business_id: string;
  created_by: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  source: string;
  interested_service: string;
  notes: string;
  status: LeadStatus;
  estimated_value: number;
  is_demo: boolean;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  interaction_count?: number;
  last_interaction?: Interaction | null;
  next_follow_up?: FollowUp | null;
  priority?: LeadPriority;
}

export interface LeadDetailResponse {
  lead: Lead;
  priority: LeadPriority;
  interactions: Interaction[];
  follow_ups: FollowUp[];
  ai_insights: AiInsight[];
}

export interface AiAnalysisPayload {
  customer_summary: string;
  expressed_interest: string[];
  objections: string[];
  unresolved_questions: string[];
  interaction_patterns: string[];
  recommended_action: string;
  recommended_channel: FollowUpChannel;
  reason: string;
  message_draft: string;
  confidence_note: string;
}

export interface AiMessageDraftPayload {
  subject: string;
  message_draft: string;
  channel: FollowUpChannel;
  tone: CommunicationTone;
  rationale: string;
}

export interface AiInsight {
  id: string;
  business_id: string;
  lead_id: string;
  lead_name?: string;
  lead_status?: LeadStatus;
  interested_service?: string;
  lead_is_demo?: boolean;
  insight_type: 'lead_analysis' | 'message_draft';
  model_name: string;
  analysis_payload: AiAnalysisPayload | AiMessageDraftPayload;
  input_interaction_count: number;
  is_fallback: boolean;
  created_at: string;
}

export interface RadarEntry {
  lead_id: string;
  customer_name: string;
  email: string | null;
  phone: string | null;
  interested_service: string;
  estimated_value: number;
  is_demo: boolean;
  current_status: LeadStatus;
  category: RadarCategory;
  last_interaction: {
    id: string;
    interaction_type: InteractionType;
    direction: InteractionDirection;
    summary: string;
    occurred_at: string;
  } | null;
  follow_up: {
    id: string;
    title: string;
    channel: FollowUpChannel;
    scheduled_at: string;
  } | null;
  follow_up_deadline: string | null;
  waiting_hours: number;
  waiting_label: string;
  priority: LeadPriority;
  reason: string;
  available_action: string;
  has_ai_insight: boolean;
}

export interface RadarResponse {
  summary: {
    total: number;
    overdue_follow_up: number;
    stale_lead: number;
    upcoming_follow_up: number;
    needs_attention_today: number;
  };
  items: RadarEntry[];
}

export interface OverviewResponse {
  metrics: {
    total_active_leads: number;
    overdue_follow_ups: number;
    needs_attention_today: number;
    upcoming_follow_ups: number;
    stale_leads: number;
    total_converted: number;
  };
  data_composition: {
    demo_count: number;
    real_count: number;
  };
  status_distribution: Record<LeadStatus, number>;
  top_radar_items: RadarEntry[];
  recent_conversions: Array<{
    id: string;
    name: string;
    interested_service: string;
    estimated_value: number;
    updated_at: string;
    is_demo: boolean;
  }>;
  recent_activities: Array<{
    id: string;
    lead_id: string;
    lead_name: string;
    lead_is_demo: boolean;
    interaction_type: InteractionType;
    direction: InteractionDirection;
    summary: string;
    occurred_at: string;
  }>;
  ai_recommendations: Array<{
    id: string;
    lead_id: string;
    lead_name: string;
    lead_status: LeadStatus;
    lead_is_demo: boolean;
    model_name: string;
    is_fallback: boolean;
    analysis_payload: AiAnalysisPayload;
    created_at: string;
  }>;
}

export interface AnalyticsResponse {
  scope: 'all' | 'real' | 'demo';
  data_composition: {
    real_leads: number;
    demo_leads: number;
  };
  summary: {
    total_leads: number;
    converted_leads: number;
    conversion_rate: number;
    active_pipeline_value: number;
    converted_value: number;
    completed_follow_ups: number;
    cancelled_follow_ups: number;
    overdue_follow_ups: number;
    upcoming_follow_ups: number;
  };
  leads_by_status: Record<LeadStatus, number>;
  lead_sources: Array<{
    source: string;
    count: number;
    converted_count: number;
  }>;
  follow_up_trends: Array<{
    week_start: string;
    week_label: string;
    completed: number;
    scheduled: number;
  }>;
}
