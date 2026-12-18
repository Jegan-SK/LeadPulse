-- LeadPulse Initial Schema Migration
-- PostgreSQL 19 compatible (uses built-in gen_random_uuid())

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Users
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 1),
  email TEXT NOT NULL CHECK (char_length(trim(email)) >= 3),
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_users_email_lower ON users (LOWER(email));

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 2. Businesses
CREATE TABLE businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 1),
  industry TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (char_length(trim(currency)) BETWEEN 3 AND 10),
  preferred_tone TEXT NOT NULL DEFAULT 'professional'
    CHECK (preferred_tone IN ('professional', 'friendly', 'concise', 'persuasive')),
  follow_up_interval_days INTEGER NOT NULL DEFAULT 3
    CHECK (follow_up_interval_days BETWEEN 1 AND 90),
  upcoming_window_days INTEGER NOT NULL DEFAULT 3
    CHECK (upcoming_window_days BETWEEN 1 AND 30),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_businesses_updated_at
  BEFORE UPDATE ON businesses
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3. Business Memberships
CREATE TABLE business_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'member')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_id, user_id)
);

CREATE INDEX idx_memberships_user_id ON business_memberships (user_id);
CREATE INDEX idx_memberships_business_id ON business_memberships (business_id);

-- 4. Leads
CREATE TABLE leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 1),
  email TEXT,
  phone TEXT,
  source TEXT NOT NULL DEFAULT 'other',
  interested_service TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'contacted', 'interested', 'on_hold', 'converted', 'lost')),
  estimated_value NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (estimated_value >= 0),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_leads_business_active_status
  ON leads (business_id, status)
  WHERE archived_at IS NULL;

CREATE INDEX idx_leads_business_created_at
  ON leads (business_id, created_at DESC);

CREATE INDEX idx_leads_business_demo
  ON leads (business_id)
  WHERE is_demo = TRUE;

CREATE TRIGGER trg_leads_updated_at
  BEFORE UPDATE ON leads
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 5. Interactions (past events that already occurred)
CREATE TABLE interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  recorded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  interaction_type TEXT NOT NULL
    CHECK (interaction_type IN ('call', 'email', 'whatsapp', 'meeting', 'note', 'other')),
  direction TEXT NOT NULL DEFAULT 'outbound'
    CHECK (direction IN ('inbound', 'outbound', 'internal')),
  summary TEXT NOT NULL CHECK (char_length(trim(summary)) >= 1),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_interactions_lead_occurred
  ON interactions (business_id, lead_id, occurred_at DESC);

CREATE INDEX idx_interactions_business_occurred
  ON interactions (business_id, occurred_at DESC);

-- 6. Follow-ups (planned future actions)
CREATE TABLE follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 1),
  notes TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT 'whatsapp'
    CHECK (channel IN ('call', 'email', 'whatsapp', 'meeting', 'other')),
  scheduled_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'completed', 'cancelled')),
  outcome TEXT NOT NULL DEFAULT '',
  completed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_follow_ups_pending_schedule
  ON follow_ups (business_id, scheduled_at ASC)
  WHERE status = 'pending';

CREATE INDEX idx_follow_ups_lead_schedule
  ON follow_ups (business_id, lead_id, scheduled_at DESC);

CREATE TRIGGER trg_follow_ups_updated_at
  BEFORE UPDATE ON follow_ups
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 7. AI Insights (persisted structured Gemini / fallback outputs)
CREATE TABLE ai_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  requested_by UUID REFERENCES users(id) ON DELETE SET NULL,
  insight_type TEXT NOT NULL CHECK (insight_type IN ('lead_analysis', 'message_draft')),
  model_name TEXT NOT NULL,
  analysis_payload JSONB NOT NULL,
  input_interaction_count INTEGER NOT NULL DEFAULT 0 CHECK (input_interaction_count >= 0),
  is_fallback BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ai_insights_lead_created
  ON ai_insights (business_id, lead_id, created_at DESC);

CREATE INDEX idx_ai_insights_business_created
  ON ai_insights (business_id, created_at DESC);
