-- =============================================================
-- DPO Pay Integration — Database Schema
-- Run: supabase db push
-- =============================================================

-- TRANSACTIONS TABLE
-- Stores every payment attempt, successful or not.
-- We create the record BEFORE redirecting to DPO — this way
-- we have a record even if the user closes the browser mid-payment.
CREATE TABLE IF NOT EXISTS transactions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Link to the authenticated user (nullable for guest checkout)
  user_id      UUID REFERENCES auth.users(id) ON DELETE SET NULL,

  -- Your internal reference (must be unique per transaction)
  company_ref  TEXT NOT NULL UNIQUE,

  -- The token DPO gives us after createToken
  -- NULL until DPO responds successfully
  dpo_token    TEXT,

  -- Payment details
  amount       NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  currency     TEXT NOT NULL DEFAULT 'BWP',
  description  TEXT,
  service_type TEXT NOT NULL,  -- e.g. 'service' or 'product'

  -- Customer info (stored for receipts / support)
  customer_name  TEXT,
  customer_email TEXT,
  customer_phone TEXT,

  -- Status lifecycle:
  --   pending    → token created, user not yet redirected
  --   processing → user was redirected to DPO
  --   paid       → verifyToken confirmed payment
  --   failed     → verifyToken returned failure
  --   cancelled  → user clicked Back / cancelled
  --   refunded   → refund processed
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','processing','paid','failed','cancelled','refunded')),

  -- Raw response from DPO's verifyToken (for debugging)
  dpo_result_code TEXT,
  dpo_result_explanation TEXT,

  -- Timestamps
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at     TIMESTAMPTZ  -- set when status becomes 'paid'
);

-- Auto-update updated_at on every row change
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER transactions_updated_at
  BEFORE UPDATE ON transactions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- INDEX: fast lookups by dpo_token (used on payment return)
CREATE INDEX idx_transactions_dpo_token ON transactions(dpo_token);

-- INDEX: fast lookups by user for the dashboard
CREATE INDEX idx_transactions_user_id ON transactions(user_id);

-- INDEX: fast lookups by company_ref (DPO sends this back)
CREATE INDEX idx_transactions_company_ref ON transactions(company_ref);

-- =============================================================
-- ROW LEVEL SECURITY (RLS)
-- Users can only read/write their OWN transactions.
-- Admins (service_role) bypass RLS and see everything.
-- =============================================================

ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;

-- Allow users to see their own transactions
CREATE POLICY "Users see own transactions"
  ON transactions FOR SELECT
  USING (auth.uid() = user_id);

-- Allow users to insert a transaction (they provide their own user_id)
CREATE POLICY "Users insert own transactions"
  ON transactions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- The Edge Function (using service_role key) can update any transaction
-- No UPDATE policy needed for anon/user roles — only Edge Functions update status

-- Grant select/insert to authenticated users
GRANT SELECT, INSERT ON transactions TO authenticated;

-- =============================================================
-- HELPFUL VIEW: Recent transactions with formatted amounts
-- =============================================================
CREATE OR REPLACE VIEW transaction_summary AS
SELECT
  id,
  company_ref,
  dpo_token,
  amount,
  currency,
  amount || ' ' || currency AS display_amount,
  description,
  service_type,
  customer_name,
  customer_email,
  status,
  dpo_result_code,
  created_at,
  paid_at,
  EXTRACT(EPOCH FROM (updated_at - created_at))::INT AS processing_seconds
FROM transactions
ORDER BY created_at DESC;
