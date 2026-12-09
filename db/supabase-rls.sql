-- ==============================================================================
-- Optional Supabase Row-Level Security (RLS) Hardening
-- Run this in Supabase SQL Editor if hosting PostgreSQL on Supabase so direct
-- PostgREST anon/authenticated client keys can NEVER access private tables.
-- The Express backend connects via server-side DATABASE_URL (service/postgres role).
-- ==============================================================================

ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE queries ENABLE ROW LEVEL SECURITY;
ALTER TABLE replies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public_qna ENABLE ROW LEVEL SECURITY;

-- Deny all direct PostgREST access to private admin & visitor tables
REVOKE ALL ON admin_users FROM anon, authenticated;
REVOKE ALL ON admin_sessions FROM anon, authenticated;
REVOKE ALL ON queries FROM anon, authenticated;
REVOKE ALL ON replies FROM anon, authenticated;

-- Allow read-only access to published Q&A rows ONLY if ever queried via PostgREST
DROP POLICY IF EXISTS "Public can read published QnA only" ON public_qna;
CREATE POLICY "Public can read published QnA only"
  ON public_qna
  FOR SELECT
  TO anon, authenticated
  USING (is_published = TRUE);
